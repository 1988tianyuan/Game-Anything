// Scripted run for `ga pack games/monetary --skip-covers --gif store/play-steps.mjs --from 0 --to 9`.
// Chairs the bank like a careful governor through real clicks: stamps the rate the Taylor rule asks for
// (rules.js taylor), never breaking the last promise, then answers the press in line with what comes next.
// mark() starts the clip at the first rate stamp.
export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const choose = () => page.evaluate(() => {
    const G = window.__GA__, R = window.GAME_RULES, S = G.state();
    if (G.status() !== 'playing') return null;
    const ids = G.legalActions().map((a) => a.id);
    const need = R.taylor(S) - S.rate;
    if (S.stage === 'press') return need >= 0.25 ? 'say-tighten' : need <= -0.25 ? 'say-ease' : 'say-steady';
    let want = need >= 0.375 ? 'hike-50' : need >= 0.125 ? 'hike-25' : need <= -0.375 ? 'cut-50' : need <= -0.125 ? 'cut-25' : 'hold';
    if (S.promise === 'tighten' && want.startsWith('cut')) want = 'hold';
    if (S.promise === 'ease' && want.startsWith('hike')) want = 'hold';
    return ids.includes(want) ? want : ids.includes(want.replace('50', '25')) ? want.replace('50', '25') : 'hold';
  });
  await page.waitForTimeout(1200);
  const started = Date.now();
  let moves = 0;
  while (Date.now() - started < 40_000 && moves < 8) {
    const id = await choose();
    if (!id) break;
    const button = page.locator(`[data-ga-action="${id}"]`).first();
    if (!(await button.isVisible().catch(() => false))) { await page.waitForTimeout(80); continue; }
    mark?.();
    await button.click();
    moves++;
    log('click', id);
    // Let the stamp slam, the news strip and the board's reply play before the next decision.
    await page.waitForTimeout(id.startsWith('say') || id === 'no-comment' ? 1500 : 1200);
  }
  await page.waitForTimeout(1200);
}
