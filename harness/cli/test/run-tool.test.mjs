import assert from 'node:assert/strict';
import test from 'node:test';
import { runTool, toolCommand } from '../../../scripts/run-tool.mjs';

test('npm, npx and tar start directly outside Windows', () => {
  for (const tool of ['npm', 'npx', 'tar']) {
    assert.deepEqual(toolCommand(tool, ['a b'], 'linux'), { file: tool, args: ['a b'], shell: false });
  }
});

test('on Windows npm runs through the shell with every spaced argument kept whole', () => {
  const args = ['pack', '--pack-destination', 'C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\ga-npm-x', ''];
  assert.deepEqual(toolCommand('npm', args, 'win32'), {
    file: 'npm pack --pack-destination "C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\ga-npm-x" ""',
    args: [],
    shell: true,
  });
  assert.equal(toolCommand('npx', ['--no', 'ga', 'where'], 'win32').file, 'npx --no ga where');
});

test('on Windows tar is System32 bsdtar, not the GNU tar Git Bash puts first', () => {
  const { file, shell } = toolCommand('tar', ['-xzf', 'C:\\x.tgz'], 'win32', { SystemRoot: 'D:\\Win' });
  assert.match(file, /^D:\\Win[\\/]System32[\\/]tar\.exe$/);
  assert.equal(shell, false);
  assert.match(toolCommand('tar', [], 'win32', {}).file, /^C:\\Windows[\\/]System32[\\/]tar\.exe$/);
});

test('runTool runs the real npm without a deprecation warning', () => {
  assert.match(runTool('npm', ['--version'], { encoding: 'utf8' }), /^\d+\.\d+\.\d+/);
});
