#!/usr/bin/env node
// Copy the package skills into a workspace skill folder, for hosts that ignore links leaving that folder.
//   node scripts/copy-skills.mjs <package-root> <skill-folder>
// Relative Markdown links that leave harness/skills are rewritten to the same file inside the package.
// Folders this script wrote carry COPY_MARK and are refreshed on the next run; other folders are kept.
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const COPY_MARK = '.ga-copied-skill';
const LINK = /(\]\()([^)\s#]+)(#[^)\s]*)?\)/g;

// Node 20.10 lacks Dirent.parentPath, so walk by hand.
const markdownFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  if (entry.isDirectory()) return markdownFiles(file);
  return entry.isFile() && entry.name.endsWith('.md') ? [file] : [];
});

/**
 * Rewrites relative links in one copied Markdown file so they still reach the package files.
 *
 * Args:
 *   text: File contents.
 *   source: Absolute path of the original file under the package.
 *   copy: Absolute path of the copied file.
 *   skills: Absolute path of the package's harness/skills folder.
 *
 * Returns:
 *   The rewritten contents.
 */
export function rewriteLinks(text, source, copy, skills) {
  return text.replace(LINK, (whole, open, href, anchor = '') => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('/')) return whole;
    const target = path.resolve(path.dirname(source), href);
    const inside = path.relative(skills, target);
    if (!inside.startsWith('..') && !path.isAbsolute(inside)) return whole;
    const moved = path.relative(path.dirname(copy), target).split(path.sep).join('/');
    return `${open}${moved}${anchor})`;
  });
}

/**
 * Copies every folder of <package>/harness/skills into dest.
 *
 * Args:
 *   pkg: Package root.
 *   dest: Workspace skill folder.
 *   log: Progress printer.
 */
export function copySkills(pkg, dest, log = console.log) {
  const skills = path.join(pkg, 'harness', 'skills');
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(skills, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const from = path.join(skills, entry.name);
    const to = path.join(dest, entry.name);
    const link = isLink(to);
    if (link || existsSync(to)) {
      // Replace our own earlier copy, or a link the installer made to this package; keep anything else.
      const owned = link ? linksTo(to, from) : existsSync(path.join(to, COPY_MARK));
      if (!owned) { log(`kept existing skill: ${to}`); continue; }
      rmSync(to, { recursive: true, force: true });
    }
    cpSync(from, to, { recursive: true });
    for (const copy of markdownFiles(to)) {
      const source = path.join(from, path.relative(to, copy));
      const text = readFileSync(copy, 'utf8');
      const next = rewriteLinks(text, source, copy, skills);
      if (next !== text) writeFileSync(copy, next);
    }
    writeFileSync(path.join(to, COPY_MARK), 'Copied by Game-Anything scripts/install.sh; refreshed on reinstall.\n');
    log(`copied ${to}`);
  }
}

function isLink(file) {
  try { return lstatSync(file).isSymbolicLink(); } catch { return false; }
}

function linksTo(link, target) {
  try { return realpathSync(link) === realpathSync(target); } catch { return false; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [pkg, dest] = process.argv.slice(2);
  if (!pkg || !dest) {
    console.error('Usage: node scripts/copy-skills.mjs <package-root> <skill-folder>');
    process.exitCode = 2;
  } else copySkills(path.resolve(pkg), path.resolve(dest));
}
