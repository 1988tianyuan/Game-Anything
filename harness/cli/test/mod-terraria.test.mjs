import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTemplate } from '../lib/mod/catalog.mjs';
import * as adapter from '../lib/mod/adapters/tmodloader.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const { module, template } = await loadTemplate('tides');
const run = (cwd, ...args) => spawnSync(process.execPath, [cli, 'mod', ...args], { cwd, encoding: 'utf8' });
const json = (result, status = 0) => {
  assert.equal(result.status, status, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
};
const unzip = (zip, name) => execFileSync('unzip', ['-p', zip, name], { encoding: 'utf8' });

function workspace(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-tides-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'request.json'), JSON.stringify({
    schemaVersion: 1, entry: 'game', gameId: 'terraria', edition: 'tmodloader',
    locale: 'en', topic: 'semidiurnal ocean tides',
  }));
  return dir;
}

test('both high tides follow the Moon’s transit in all eight phases', () => {
  const highHours = [[0, 12], [3, 15], [6, 18], [9, 21], [0, 12], [3, 15], [6, 18], [9, 21]];
  const ticksAt = (hour) => (hour * 3600 - 16200 + 86400) % 86400;
  for (const [phase, hours] of highHours.entries()) {
    const day = Array.from({ length: 720 }, (_, index) => module.tideHeight(phase, index * 120, 4));
    const peak = Math.max(...day);
    const highs = hours.map((hour) => ticksAt(hour) / 120);
    const lows = hours.map((hour) => ticksAt(hour + 6) / 120);
    for (const [centers, height] of [[highs, peak], [lows, -peak]]) {
      const samples = day.flatMap((sample, index) => sample === height ? [index] : []);
      const offsets = centers.map((center) => samples
        .map((index) => (index - center + 1080) % 720 - 360)
        .filter((offset) => Math.abs(offset) < 90).sort((a, b) => a - b));
      assert.equal(offsets[0].length + offsets[1].length, samples.length);
      for (const aroundTransit of offsets) {
        assert.ok(aroundTransit.includes(0));
        assert.equal(aroundTransit[0], -aroundTransit.at(-1));
      }
    }
    for (const hour of hours) assert.equal(module.tideHeight(phase, ticksAt(hour + 3), 4), 0);
    assert.equal(module.tideHeight(phase, 86400, 4), day[0]);
  }
});

test('spring range peaks at the full and new moon and neap range bottoms at both quarters', () => {
  const ranges = [[8, 6, 2, 6, 8, 6, 2, 6], [10, 8, 4, 8, 10, 8, 4, 8], [12, 10, 4, 10, 12, 10, 4, 10]];
  for (const [offset, expected] of ranges.entries()) {
    const actual = expected.map((_, phase) => {
      const day = Array.from({ length: 720 }, (_, index) => module.tideHeight(phase, index * 120, 4 + offset));
      return Math.max(...day) - Math.min(...day);
    });
    assert.deepEqual(actual, expected);
  }
});

test('generated C# uses the tested tide schedule at every sample and range', () => {
  const source = module.content(template.defaults, 'en')['OceanTides.cs'];
  const rows = [...source.matchAll(/^\s+"([a-m]{360})"[,]?$/gm)].map(([, row]) => row);
  assert.equal(rows.length, 9);
  const phaseClass = source.match(/PhaseClass = \{ ([\d, ]+) \}/)[1].split(', ').map(Number);
  const highOffsets = source.match(/HighOffsets = \{ ([\d, ]+) \}/)[1].split(', ').map(Number);
  assert.deepEqual(phaseClass, [0, 1, 2, 1, 0, 1, 2, 1]);
  assert.deepEqual(highOffsets, [225, 315, 45, 135, 225, 315, 45, 135]);
  for (let range = 4; range <= 6; range++) {
    for (const [phase, profile] of phaseClass.entries()) {
      const row = rows[(range - 4) * 3 + profile];
      for (let clock = 0; clock < 720; clock++) {
        const sample = (clock + 360 - highOffsets[phase]) % 360;
        const height = row.charCodeAt(sample) - 97 - 6;
        assert.equal(height, module.tideHeight(phase, clock * 120, range));
        assert.ok(Math.abs(height) <= range);
      }
    }
  }
});

test('tides rejects unsafe strengths and malformed switches', () => {
  assert.deepEqual(module.checkParams(template.defaults), []);
  for (const springRange of [undefined, 0, 3, 7, 4.5, '4']) {
    assert.match(module.checkParams({ ...template.defaults, springRange }).join(), /springRange/);
  }
  assert.match(module.checkParams({ ...template.defaults, beachFinds: true, logSteps: 'yes' }).join(), /beachFinds.*logSteps/);
});

test('Terraria request builds byte-identical ZIPs and preserves pending host evidence', (t) => {
  const dir = workspace(t);
  const matched = json(run(dir, 'match', 'request.json', '--json'));
  assert.equal(matched.candidates[0].templateId, 'tides');
  for (const out of ['first', 'second']) {
    assert.equal(json(run(dir, 'init', 'request.json', out, '--json')).templateId, 'tides');
  }
  const first = json(run(dir, 'build', 'first', '--json'));
  const second = json(run(dir, 'build', 'second', '--json'));
  assert.equal(first.status, 'pass');
  assert.equal(second.status, 'pass');
  assert.equal(first.sha256, second.sha256);
  assert.deepEqual(readFileSync(first.zip), readFileSync(second.zip));
  assert.deepEqual(json(run(dir, 'verify', 'first', '--json'), 1).checks.map((check) => check.status),
    ['pass', 'pass', 'not_run']);
  assert.match(unzip(first.zip, 'INSTALL.md'), /visit either coast/i);
  for (const [culture, format] of [['en-US', '{0} · Next low {1}'], ['zh-Hans', '{0} · 下次低潮 {1}']]) {
    const labels = JSON.parse(unzip(first.zip, `GameAnythingTides/Localization/OceanTides/${culture}_Mods.GameAnythingTides.hjson`));
    assert.equal(labels.InfoDisplays.OceanTide.NextLow, format);
  }
});

test('adapter catches missing tide code and incomplete locales', () => {
  const plan = { templateId: 'tides' };
  const { files, root } = adapter.files({ plan, content: module.content(template.defaults, 'en') });
  assert.deepEqual(adapter.check(files, plan, root), []);
  const lang = `${root}/Localization/OceanTides/en-US_Mods.${root}.hjson`;
  const labels = JSON.parse(files.get(lang));
  delete labels.InfoDisplays.OceanTide.Low;
  labels.InfoDisplays.OceanTide.NextLow = '{0} · Next low';
  files.set(lang, JSON.stringify(labels));
  files.delete(`${root}/OceanTides.cs`);
  const problems = adapter.check(files, plan, root);
  assert.ok(problems.some((problem) => /no Low label/.test(problem)));
  assert.ok(problems.some((problem) => /NextLow needs both the tide state and the time/.test(problem)));
  assert.ok(problems.some((problem) => /missing NetSendLiquid/.test(problem)));
});

test('Terraria remix keeps the existing Mod class and scopes strings to the base mod', (t) => {
  const dir = workspace(t);
  const base = path.join(dir, 'OreBits');
  mkdirSync(base);
  const input = {
    'build.txt': 'displayName = Ore Bits\nversion = 0.1\n',
    'OreBits.csproj': '<Project Sdk="Microsoft.NET.Sdk"><Import Project="..\\tModLoader.targets" /></Project>\n',
    'OreBits.cs': 'using Terraria.ModLoader;\nnamespace OreBits;\npublic class OreBits : Mod { }\n',
  };
  for (const [name, body] of Object.entries(input)) writeFileSync(path.join(base, name), body);
  assert.equal(json(run(dir, 'remix', 'request.json', 'OreBits', 'combined', '--json')).templateId, 'tides');
  const build = json(run(dir, 'build', 'combined', '--json'));
  assert.equal(build.status, 'pass');
  assert.deepEqual(json(run(dir, 'verify', 'combined', '--json'), 1).checks.map((check) => check.status),
    ['pass', 'pass', 'not_run']);
  for (const [name, body] of Object.entries(input)) assert.equal(unzip(build.zip, `OreBits/${name}`), body);
  assert.match(unzip(build.zip, 'OreBits/GameAnything/OceanTides.cs'), /class TideWorld : ModSystem/);
  assert.match(unzip(build.zip, 'OreBits/Localization/OceanTides/en-US_Mods.OreBits.hjson'), /Tide forecast/);
  const plan = { templateId: 'tides' };
  const ours = adapter.files({ plan, content: module.content(template.defaults, 'en', { baseName: 'OreBits' }) });
  assert.throws(() => adapter.merge({ base: new Map([['GameAnything/OceanTides.cs', 'existing']]), ours, baseName: 'OreBits' }),
    /already contains/);
});
