#!/usr/bin/env node
// Install the skills and workspace instructions for the coding agents named on the command line.
//   node scripts/install-hosts.mjs --check [--<host> ...]
//   node scripts/install-hosts.mjs <workspace> [--<host> ...]
// scripts/install.sh installs the package first and then runs this from the installed package.
// Hosts and their folders come from integrations/hosts.json. Paths the workspace already owns are kept.
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findHost, HOST_IDS, instructionsText, ROOT } from '../harness/cli/lib/hosts.mjs';

export const COPY_MARK = '.ga-copied-skill';
const LINK = /(\]\()([^)\s#]+)(#[^)\s]*)?\)/g;

const isLink = (file) => { try { return lstatSync(file).isSymbolicLink(); } catch { return false; } };
const sameFolder = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

/** Parses `--<host>` flags. Throws on an unknown flag. */
export function parseHosts(flags) {
  return flags.map((flag) => {
    const id = flag.replace(/^--/, '');
    if (!flag.startsWith('--') || !HOST_IDS.includes(id)) {
      throw new Error(`unknown host ${flag} (use ${HOST_IDS.map((name) => `--${name}`).join(', ')})`);
    }
    return id;
  });
}

// Node 20.10 lacks Dirent.parentPath, so walk by hand.
const markdownFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  if (entry.isDirectory()) return markdownFiles(file);
  return entry.isFile() && entry.name.endsWith('.md') ? [file] : [];
});

/**
 * Rewrites relative links in a copied Markdown file so the ones leaving harness/skills still reach the package.
 *
 * Args:
 *   text: File contents.
 *   source: Absolute path of the original file.
 *   copy: Absolute path of the copy.
 *   skills: Absolute path of the package's harness/skills folder.
 */
export function rewriteLinks(text, source, copy, skills) {
  return text.replace(LINK, (whole, open, href, anchor = '') => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('/')) return whole;
    const target = path.resolve(path.dirname(source), href);
    const inside = path.relative(skills, target);
    if (!inside.startsWith('..') && !path.isAbsolute(inside)) return whole;
    return `${open}${path.relative(path.dirname(copy), target).split(path.sep).join('/')}${anchor})`;
  });
}

/**
 * Puts every package skill folder into dest, as links or as copies.
 *
 * Copies are for hosts that drop skills whose real path leaves dest. A later run refreshes its own copies and
 * replaces its own links with copies when asked; other folders already in dest are kept.
 */
export function installSkills(pkg, dest, { copy = false, log = console.log } = {}) {
  if (isLink(dest) || isLink(path.dirname(dest))) { log(`kept existing skill directory: ${dest}`); return; }
  const skills = path.join(pkg, 'harness', 'skills');
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(skills, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const from = path.join(skills, entry.name);
    const to = path.join(dest, entry.name);
    const link = isLink(to);
    if (link || existsSync(to)) {
      const ours = link ? sameFolder(to, from) : existsSync(path.join(to, COPY_MARK));
      if (!ours || (link && !copy)) { log(`kept existing skill: ${to}`); continue; }
      rmSync(to, { recursive: true, force: true });
    }
    if (!copy) {
      // Junctions need no extra privilege on Windows and must be absolute.
      if (process.platform === 'win32') symlinkSync(from, to, 'junction');
      else symlinkSync(path.relative(dest, from), to, 'dir');
      log(`linked ${to}`);
      continue;
    }
    cpSync(from, to, { recursive: true });
    for (const file of markdownFiles(to)) {
      const text = readFileSync(file, 'utf8');
      const next = rewriteLinks(text, path.join(from, path.relative(to, file)), file, skills);
      if (next !== text) writeFileSync(file, next);
    }
    writeFileSync(path.join(to, COPY_MARK), 'Copied by the Game-Anything installer; refreshed on reinstall.\n');
    log(`copied ${to}`);
  }
}

/** Writes an instructions file unless the workspace already has one or a parent folder is a link. */
export function writeInstructions(workspace, relative, text, log = console.log) {
  for (let parent = path.dirname(relative); parent !== '.'; parent = path.dirname(parent)) {
    if (isLink(path.join(workspace, parent))) { log(`kept existing adapter directory: ${path.join(workspace, parent)}`); return; }
  }
  const dest = path.join(workspace, relative);
  if (existsSync(dest) || isLink(dest)) { log(`kept existing instructions: ${dest} (Game-Anything entry: ga-start)`); return; }
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, text);
  log(`wrote ${dest}`);
}

/** Installs AGENTS.md plus the skills and instructions file of each selected host. */
export function installHosts(workspace, ids, { pkg = ROOT, log = console.log } = {}) {
  writeInstructions(workspace, 'AGENTS.md', instructionsText(), log);
  const folders = new Map();
  for (const entry of ids.map(findHost)) {
    const copy = Boolean(entry.skills.copy) || folders.get(entry.skills.dir) === true;
    folders.set(entry.skills.dir, copy);
  }
  for (const [dir, copy] of folders) installSkills(pkg, path.join(workspace, dir), { copy, log });
  for (const entry of ids.map(findHost)) {
    if (entry.instructions) writeInstructions(workspace, entry.instructions.path, instructionsText(entry), log);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [first, ...rest] = process.argv.slice(2);
  try {
    if (first === '--check') parseHosts(rest);
    else if (!first) throw new Error('usage: install-hosts.mjs <workspace> [--<host> ...]');
    else installHosts(path.resolve(first), parseHosts(rest));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
