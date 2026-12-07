import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const script = 'scripts/sync-hosts.mjs';

function sync(dir, ...args) {
  const run = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  if (run.error) throw run.error;
  return run;
}

test('generated host files match hosts.json and the package version', () => {
  const run = sync(root, '--check');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
});

test('check detects a hand edit without replacing it, and generation repairs it', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga-host-drift-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const item of [script, 'package.json', 'integrations', '.claude-plugin', '.codebuddy-plugin', '.codex-plugin',
    'gemini-extension.json', '.github/copilot-instructions.md', 'README.md', 'README_zh.md']) {
    cpSync(path.join(root, item), path.join(dir, item), { recursive: true });
  }
  const manifest = path.join(dir, '.codebuddy-plugin/plugin.json');
  const edit = JSON.parse(readFileSync(manifest, 'utf8'));
  edit.description = 'A manual edit';
  const edited = JSON.stringify(edit, null, 2) + '\n';
  writeFileSync(manifest, edited);

  const check = sync(dir, '--check');
  assert.equal(check.status, 1, check.stderr);
  assert.match(check.stderr, /Host file drift: \.codebuddy-plugin\/plugin\.json/u);
  assert.equal(readFileSync(manifest, 'utf8'), edited);

  const regenerate = sync(dir);
  assert.equal(regenerate.status, 0, regenerate.stderr);
  assert.equal(sync(dir, '--check').status, 0);
});

test('a hand edit to a generated host table is drift', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga-host-drift-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const item of [script, 'package.json', 'integrations', '.claude-plugin', '.codebuddy-plugin', '.codex-plugin',
    'gemini-extension.json', '.github/copilot-instructions.md', 'README.md', 'README_zh.md']) {
    cpSync(path.join(root, item), path.join(dir, item), { recursive: true });
  }
  const readme = path.join(dir, 'README_zh.md');
  writeFileSync(readme, readFileSync(readme, 'utf8').replace('| nanobot | `--nanobot` |', '| nanobot | `--nano` |'));
  const check = sync(dir, '--check');
  assert.equal(check.status, 1);
  assert.match(check.stderr, /Host file drift: README_zh\.md/u);
});

test('every review host has a session adapter and every model host an image adapter', async () => {
  const { REVIEW_HOSTS, MODEL_HOSTS } = await import('../lib/hosts.mjs');
  const { SESSION_ADAPTERS } = await import('../lib/session.mjs');
  for (const host of REVIEW_HOSTS) assert.ok(SESSION_ADAPTERS.includes(host), host);
  const source = readFileSync(path.join(root, 'harness/cli/lib/review-host.mjs'), 'utf8');
  for (const host of MODEL_HOSTS) assert.match(source, new RegExp(`^  ${host}: \\[`, 'm'), host);
});
