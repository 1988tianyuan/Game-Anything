import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { skillInventory } from '../lib/doctor.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

const adapters = [
  ['gemini', '.gemini/skills', 'GEMINI.md', 'GEMINI.md'],
  ['cursor', '.cursor/skills', 'game-anything.mdc', '.cursor/rules/game-anything.mdc'],
  ['opencode', '.opencode/skills', 'game-anything.md', '.opencode/commands/game-anything.md'],
  ['copilot', '.github/skills', 'copilot-instructions.md', '.github/copilot-instructions.md'],
];

for (const [host, skillRoot, template, workspaceFile] of adapters) {
  test(`doctor detects the ${host} workspace entry and shared skills`, (t) => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'ga-doctor-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const cwd = path.join(root, 'workspace');
    const home = path.join(root, 'profile');
    const before = skillInventory(cwd, home);
    assert.equal(before.adapters[host].ok, false);
    assert.ok(before.adapters[host].missing.includes(workspaceFile));

    const dest = path.join(cwd, skillRoot);
    mkdirSync(dest, { recursive: true });
    for (const skill of readdirSync(path.join(repo, 'harness/skills'), { withFileTypes: true })) {
      if (skill.isDirectory() && skill.name !== 'ga-start') {
        symlinkSync(path.join(repo, 'harness/skills', skill.name), path.join(dest, skill.name), 'dir');
      }
    }
    const entry = path.join(cwd, workspaceFile);
    mkdirSync(path.dirname(entry), { recursive: true });
    cpSync(path.join(repo, 'integrations/templates', template), entry);
    if (host === 'gemini') {
      const packageRoot = path.join(cwd, 'node_modules', 'game-anything');
      mkdirSync(packageRoot, { recursive: true });
      cpSync(path.join(repo, 'gemini-extension.json'), path.join(packageRoot, 'gemini-extension.json'));
      assert.equal(skillInventory(cwd, home).adapters.gemini.ok, false);
      const contextFile = path.join('integrations/templates', template);
      const contextDest = path.join(packageRoot, contextFile);
      mkdirSync(path.dirname(contextDest), { recursive: true });
      cpSync(path.join(repo, contextFile), contextDest);
      assert.equal(skillInventory(cwd, home).adapters.gemini.ok, true);
      writeFileSync(path.join(packageRoot, 'gemini-extension.json'), '{');
      assert.equal(skillInventory(cwd, home).adapters.gemini.ok, false);
      cpSync(path.join(repo, 'gemini-extension.json'), path.join(packageRoot, 'gemini-extension.json'));
    }

    const withoutEntry = skillInventory(cwd, home);
    assert.deepEqual(withoutEntry.skills[host].missing, ['ga-start']);
    assert.equal(withoutEntry.skills[host].workingEntry, false);
    symlinkSync(path.join(repo, 'harness/skills/ga-start'), path.join(dest, 'ga-start'), 'dir');
    const after = skillInventory(cwd, home);
    assert.equal(after.skills[host].workingEntry, true);
    assert.deepEqual(after.adapters[host], { ok: true, missing: [] });
    assert.equal(after.skills[host].found, after.source.count);
    assert.equal(after.skills[host].ok, true);
    assert.deepEqual(after.source, before.source);
  });
}

test('doctor counts nanobot skills only when they are copies inside the skill folder', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-doctor-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'workspace');
  const home = path.join(root, 'profile');
  const dest = path.join(cwd, '.agents/skills');
  mkdirSync(dest, { recursive: true });
  const names = readdirSync(path.join(repo, 'harness/skills'), { withFileTypes: true }).filter((skill) => skill.isDirectory()).map((skill) => skill.name);
  for (const name of names) symlinkSync(path.join(repo, 'harness/skills', name), path.join(dest, name), 'dir');
  const linked = skillInventory(cwd, home);
  assert.equal(linked.skills.codex.ok, true);
  assert.equal(linked.skills.nanobot.found, 0);
  assert.equal(linked.skills.nanobot.workingEntry, false);

  for (const name of names) {
    rmSync(path.join(dest, name));
    cpSync(path.join(repo, 'harness/skills', name), path.join(dest, name), { recursive: true });
  }
  const copied = skillInventory(cwd, home);
  assert.equal(copied.skills.nanobot.ok, true);
  assert.equal(copied.skills.nanobot.workingEntry, true);
});
