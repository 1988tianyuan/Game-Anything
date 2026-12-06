import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const entry = 'harness/skills/ga-start/SKILL.md';
const notes = 'integrations/HOSTS.md';
const layouts = [
  ['codex', '.agents', 'AGENTS.md'],
  ['claude', '.claude', 'CLAUDE.md'],
  ['workbuddy', '.codebuddy', 'CODEBUDDY.md'],
  ['gemini', '.gemini', 'GEMINI.md'],
  ['cursor', '.cursor', '.cursor/rules/game-anything.mdc'],
  ['opencode', '.opencode', '.opencode/commands/game-anything.md'],
  ['copilot', '.github', '.github/copilot-instructions.md'],
];

const read = (dir, file) => readFile(path.join(dir, file), 'utf8');
const readJSON = async (dir, file) => JSON.parse(await read(dir, file));

async function temp(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga install '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('source installation guides agree with the verified Node.js minimum', async () => {
  const { engines } = await readJSON(root, 'package.json');
  assert.equal(engines.node, '>=20.10.0');
  for (const file of ['README.md', 'README_zh.md', 'CONTRIBUTING.md', notes]) {
    const doc = await read(root, file);
    assert.match(doc, /Node\.js 20\.10\b/, file);
    assert.doesNotMatch(doc, /Node\.js 20\.9\b/, file);
  }
});

function install(workspace, ...hosts) {
  return execFileSync('bash', ['scripts/install.sh', workspace, ...hosts], {
    cwd: root, encoding: 'utf8', timeout: 120_000,
  });
}

for (const [host, hostDir, instructions] of layouts) {
  test(`installs and resolves the ${host} layout from the packed package`, async (t) => {
    const workspace = await temp(t);
    assert.match(install(workspace, `--${host}`), /entry: ga-start/);
    const pkg = path.join(workspace, 'node_modules/game-anything');
    assert.equal((await lstat(pkg)).isSymbolicLink(), false);
    for (const [name, target] of [
      ['ga-start', entry],
      ['game-anything', 'harness/skills/game-anything/SKILL.md'],
      ['ga-domain', 'harness/skills/ga-domain/SKILL.md'],
    ]) {
      assert.equal(await realpath(path.join(workspace, hostDir, 'skills', name, 'SKILL.md')),
        await realpath(path.join(pkg, target)));
    }
    for (const [other, dir] of layouts) {
      if (other !== host) await assert.rejects(lstat(path.join(workspace, dir)), { code: 'ENOENT' });
    }
    for (const file of new Set(['AGENTS.md', instructions])) {
      const prompt = await read(workspace, file);
      assert.ok(prompt.includes(entry), file);
      assert.ok(prompt.includes(notes), file);
    }
    if (host === 'gemini') {
      const manifest = await readJSON(pkg, 'gemini-extension.json');
      assert.equal(await read(workspace, 'GEMINI.md'), await read(pkg, manifest.contextFileName));
    }
    const guide = await read(pkg, entry);
    assert.match(guide, /\(\.\.\/game-anything\/SKILL\.md\)/);
    const workflow = await read(pkg, path.join(path.dirname(entry), '../game-anything/SKILL.md'));
    assert.match(workflow, /ga checkpoint <dir> style/);
    assert.match(workflow, /ga checkpoint <dir> greybox/);
    assert.match(await read(pkg, notes), /--host manual/);
    const where = execFileSync('npx', ['--no', 'ga', 'where'], { cwd: workspace, encoding: 'utf8' });
    assert.equal(await realpath(where.trim()), await realpath(pkg));

    if (host === 'codex') {
      const fixture = path.join(workspace, 'review game');
      await cp(path.join(root, 'harness/cli/test/fixtures/env-market'), fixture, { recursive: true });
      const out = execFileSync('npx', ['--no', 'ga', 'session', 'review', fixture,
        '--host', 'manual', '--builder', 'install-smoke-builder'], { cwd: workspace, encoding: 'utf8' });
      const ticket = out.match(/^ticket:\s+(.+)$/m)?.[1];
      assert.ok(ticket, out);
      assert.equal((await readJSON(path.dirname(ticket), path.basename(ticket))).builder, 'install-smoke-builder');
    }
  });
}

test('native plugin manifests and the nested context point to the shared entry', async () => {
  for (const host of ['codex', 'claude', 'codebuddy']) {
    const manifest = await readJSON(root, `.${host}-plugin/plugin.json`);
    const entries = [manifest.skills].flat();
    assert.match(manifest.description, /ga-start/);
    assert.ok(entries.some((dir) => path.join(dir, 'ga-start/SKILL.md') === entry));
    for (const dir of entries) assert.ok((await readdir(path.join(root, dir))).length);
  }
  const gemini = await readJSON(root, 'gemini-extension.json');
  assert.match(await read(root, gemini.contextFileName), /harness\/skills\/ga-start\/SKILL\.md/);
});

test('preserves instructions and skill paths owned by the workspace', async (t) => {
  const workspace = await temp(t);
  const instructions = 'Existing workspace instructions\n';
  const localSkill = path.join(workspace, '.claude/skills/ga-start');
  await mkdir(localSkill, { recursive: true });
  await writeFile(path.join(localSkill, 'SKILL.md'), instructions);
  await writeFile(path.join(workspace, 'AGENTS.md'), instructions);
  await writeFile(path.join(workspace, 'CLAUDE.md'), instructions);
  const external = await temp(t);
  await symlink(external, path.join(workspace, '.cursor'));

  const result = install(workspace, '--claude', '--cursor');
  assert.match(result, /kept existing skill: .*ga-start/);
  assert.match(result, /kept existing adapter directory: .*\.cursor/);
  assert.equal(await read(workspace, 'AGENTS.md'), instructions);
  assert.equal(await read(workspace, 'CLAUDE.md'), instructions);
  assert.equal(await read(localSkill, 'SKILL.md'), instructions);
  assert.deepEqual(await readdir(external), []);
});
