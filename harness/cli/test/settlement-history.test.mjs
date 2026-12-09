import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openGame, serve } from '../lib/runtime.mjs';
import { workerBrowser } from './worker-browser.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const getBrowser = workerBrowser();

function generate(t, options = []) {
  const workspace = mkdtempSync(path.join(tmpdir(), 'ga-settlement-history-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const game = path.join(workspace, 'history-fixture');
  execFileSync(process.execPath, [cli, 'init', game, '--id', 'history-fixture', '--title', 'History Fixture', ...options],
    { cwd: workspace });
  return { workspace, game, pkg: loadPackage(game) };
}

function waitForGame(page) {
  return page.waitForFunction(() => window.__GA__ && window.__GA_READY__ !== false &&
    window.__GA__.status() === 'playing');
}

function finish(page, pkg, silent = false) {
  return page.evaluate(({ maxSteps, silent }) => {
    const api = window.__GA__;
    const run = () => {
      api.reset(37);
      for (let turn = 0; turn < maxSteps && api.status() === 'playing'; turn++) {
        if (!api.step(api.legalActions().find((action) => action.idle))) break;
      }
      return api.status();
    };
    if (!silent) return run();
    return api.withoutNotifications(() => {
      const snapshot = api.snapshot();
      const status = run();
      api.restore(snapshot);
      return status;
    });
  }, { maxSteps: pkg.playtest.maxSteps, silent });
}

const historyRows = (page) => page.locator('[data-ga-history] li:visible');
const readRows = (page) => historyRows(page).evaluateAll((items) => items.map((item) =>
  [item.dataset.outcome, Date.parse(item.querySelector('time').dateTime)]));
const readStorage = (page) => page.evaluate(() => Object.keys(localStorage)
  .filter((key) => key.startsWith('ga-history:'))
  .map((key) => JSON.parse(localStorage.getItem(key)))
  .sort((a, b) => (b.rank ?? b.at) - (a.rank ?? a.at) || b.order - a.order)
  .map(({ outcome, at }) => [outcome, at]));

for (const [name, options] of [
  ['default browser game', []],
  ['room management game', ['--template', 'room-management']],
]) {
  test(`a new ${name} shows the five most recent results and keeps them on reload`, async (t) => {
    const { game, pkg } = generate(t, options);
    const server = await serve(game);
    t.after(server.close);
    const opened = await openGame(await getBrowser(), pkg, server.base, {
      start: false, injectAgent: false, lang: 'zh-CN', viewport: { width: 390, height: 844 },
    });
    const { page, context, errors } = opened;
    try {
      assert.ok(opened.apiReady, opened.readinessError);
      assert.deepEqual(await readRows(page), []);
      assert.equal(await finish(page, pkg, true), 'lost');
      assert.deepEqual(await readStorage(page), []);
      assert.deepEqual(await readRows(page), []);

      const expected = [];
      for (let run = 0; run < 7; run++) {
        if (run === 6) {
          await page.reload();
          await waitForGame(page);
          assert.deepEqual(await readStorage(page), expected.slice(0, 5));
          assert.deepEqual(await readRows(page), []);
        }
        const at = Date.UTC(2025, 0, 1, 10, run);
        await page.clock.setFixedTime(new Date(at));
        const outcome = await finish(page, pkg);
        assert.equal(outcome, 'lost');
        expected.unshift([outcome, at]);
        await historyRows(page).first().waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-ga-history-label]:visible').innerText(), '最近五局');
        assert.deepEqual(await readRows(page), expected.slice(0, 5));
        assert.deepEqual(await readStorage(page), expected.slice(0, 5));
        await page.evaluate(() => window.__GA__.restore(window.__GA__.snapshot()));
        assert.deepEqual(await readStorage(page), expected.slice(0, 5));
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
}

test('two tabs retain both results when they settle concurrently', async (t) => {
  const { game, pkg } = generate(t);
  const server = await serve(game);
  t.after(server.close);
  const context = await (await getBrowser()).newContext();
  try {
    const pages = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all(pages.map(async (page) => {
      await page.goto(server.base + '/' + pkg.manifest.entry);
      await waitForGame(page);
    }));
    for (let run = 0; run < 8; run++) {
      const at = Date.UTC(2025, 0, 1, 10, run);
      // Playwright's virtual clock is shared by the two pages in this context.
      await Promise.all(pages.map((page) => page.evaluate((time) => { Date.now = () => time; }, at)));
      assert.deepEqual(await Promise.all(pages.map((page) => finish(page, pkg))), ['lost', 'lost']);
      const expected = Array.from({ length: run + 1 }, (_, index) => at - index * 60_000)
        .flatMap((time) => [['lost', time], ['lost', time]]).slice(0, 5);
      for (const page of pages) {
        await page.waitForFunction((times) => {
          const rows = [...document.querySelectorAll('[data-ga-history] time')];
          return rows.length === times.length && rows.every((row, index) => row.dateTime === times[index]);
        }, expected.map(([, time]) => new Date(time).toISOString()));
        assert.deepEqual(await readRows(page), expected);
        assert.deepEqual(await readStorage(page), expected);
      }
    }
  } finally {
    await context.close();
  }
});

test('results completed after a clock rollback are newest even across reloads', async (t) => {
  const { game, pkg } = generate(t);
  const server = await serve(game);
  t.after(server.close);
  const { page, context, apiReady, readinessError } = await openGame(await getBrowser(), pkg, server.base,
    { start: false, injectAgent: false });
  try {
    assert.ok(apiReady, readinessError);
    const start = Date.UTC(2025, 0, 1, 10);
    let expected = [];
    for (let run = 0; run < 5; run++) {
      const at = start + run * 60_000;
      await page.clock.setFixedTime(new Date(at));
      assert.equal(await finish(page, pkg), 'lost');
      expected.unshift(['lost', at]);
    }
    assert.deepEqual(await readStorage(page), expected);
    // Rows previously written by the kernel had timestamps and no persistent rank.
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage).filter((key) => key.startsWith('ga-history:'))) {
        const entry = JSON.parse(localStorage.getItem(key));
        delete entry.rank;
        localStorage.setItem(key, JSON.stringify(entry));
      }
    });

    for (const at of [start - 60_000, start - 120_000]) {
      await page.reload();
      await waitForGame(page);
      await page.clock.setFixedTime(new Date(at));
      assert.equal(await finish(page, pkg), 'lost');
      expected = [['lost', at], ...expected.slice(0, 4)];
      await historyRows(page).last().waitFor({ state: 'visible' });
      assert.deepEqual(await readRows(page), expected);
      assert.deepEqual(await readStorage(page), expected);
    }
  } finally {
    await context.close();
  }
});
