import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const script = 'scripts/sync-host-manifests.mjs';

function sync(dir, ...args) {
  const run = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  if (run.error) throw run.error;
  return run;
}

test('the host manifests match their source and package version', () => {
  const run = sync(root, '--check');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
});

test('check detects a hand edit without replacing it, and generation repairs it', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga-host-drift-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const item of [script, 'package.json', 'integrations/manifest.json', '.claude-plugin',
    '.codebuddy-plugin', '.codex-plugin', 'gemini-extension.json']) {
    cpSync(path.join(root, item), path.join(dir, item), { recursive: true });
  }
  const manifest = path.join(dir, '.codebuddy-plugin/plugin.json');
  const edit = JSON.parse(readFileSync(manifest, 'utf8'));
  edit.description = 'A manual edit';
  const edited = JSON.stringify(edit, null, 2) + '\n';
  writeFileSync(manifest, edited);

  const check = sync(dir, '--check');
  assert.equal(check.status, 1, check.stderr);
  assert.match(check.stderr, /Host manifest drift: \.codebuddy-plugin\/plugin\.json/u);
  assert.equal(readFileSync(manifest, 'utf8'), edited);

  const regenerate = sync(dir);
  assert.equal(regenerate.status, 0, regenerate.stderr);
  assert.equal(sync(dir, '--check').status, 0);
});
