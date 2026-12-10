#!/usr/bin/env node
// Create a game from a genre template, untouched, and check that `ga verify` passes it.
//   node scripts/check-template-verify.mjs <template> [--theme <id>] [--all-themes]
// Only checks that need a person may stay open: the newcomer playtest, policy trust, the
// first-look reviewer and requirements waiting for a reviewer verdict.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const ga = path.join(root, 'harness/cli/ga.mjs');

/**
 * Returns why a suite result is not acceptable for an untouched template, or null when it is.
 *
 * Args:
 *   name: Suite name from qa/verification.json.
 *   suite: The suite's { status, summary }.
 */
export function problem(name, { status, summary = '' }) {
  if (status === 'PASS') return null;
  if (name === 'blind' && status === 'NOT_RUN') return null;
  if (name === 'firstlook' && status === 'NOT_RUN') return null;
  if (name === 'mastery' && status === 'NOT_RUN' && /run ga trust/.test(summary)) return null;
  if (name === 'spec' && /\b0 missing, 0 broken\b/.test(summary)) {
    const [, ...items] = summary.split(';').map((part) => part.trim()).filter(Boolean);
    if (items.length && items.every((item) => /not assessed \(no reviewer verdict\)$/.test(item))) return null;
  }
  return `${name} ${status} · ${summary.slice(0, 300)}`;
}

function themes(template) {
  const manifest = JSON.parse(readFileSync(path.join(root, 'harness/kits/genre-templates', template, 'template.json'), 'utf8'));
  return { all: manifest.themes.map(({ id }) => id), fallback: manifest.defaultTheme };
}

function check(template, theme) {
  const dir = mkdtempSync(path.join(os.tmpdir(), `ga-tpl-${template}-`));
  const game = path.join(dir, 'game');
  try {
    execFileSync(process.execPath, [ga, 'init', game, '--id', `tpl-${theme}`, '--title', 'Template check',
      '--template', template, '--theme', theme], { stdio: 'inherit' });
    spawnSync(process.execPath, [ga, 'verify', game], { stdio: 'inherit' });
    const { suites } = JSON.parse(readFileSync(path.join(game, 'qa/verification.json'), 'utf8'));
    return Object.entries(suites).map(([name, suite]) => problem(name, suite)).filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [template, ...rest] = process.argv.slice(2);
  if (!template) {
    console.error('usage: check-template-verify.mjs <template> [--theme <id>] [--all-themes]');
    process.exit(2);
  }
  const { all, fallback } = themes(template);
  const at = rest.indexOf('--theme');
  const list = rest.includes('--all-themes') ? all : [at >= 0 ? rest[at + 1] : fallback];
  let failed = false;
  for (const theme of list) {
    const problems = check(template, theme);
    console.log(`\n${template}/${theme}: ${problems.length ? 'FAIL' : 'PASS'}`);
    for (const line of problems) console.log(`  ${line}`);
    failed ||= problems.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
