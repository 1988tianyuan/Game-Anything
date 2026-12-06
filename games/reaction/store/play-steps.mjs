// Scripted run for `ga pack games/reaction --skip-covers --gif store/play-steps.mjs --from 0 --to 9`.
// Plays like a careful alchemist through real clicks on the room: turn the brass dials until the scale
// is level, pour each jar in the recipe ratio, then pull the lever. The plan comes from the game's own
// rules for the current order (balanced coefficients and the pour plan), so the run never guesses.
// mark() starts the clip at the first pour.
export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const next = () => page.evaluate(() => {
    const G = window.__GA__, S = G.state(), D = window.GAME_RULES.data, o = D.cur(S), rx = D.RX[o.rx];
    if (G.status() !== 'playing') return null;
    for (let i = 0; i < S.coef.length; i++) {
      if (S.coef[i] < rx.bal[i]) return `up-${i}`;
      if (S.coef[i] > rx.bal[i]) return `down-${i}`;
    }
    const { need } = D.plan(o);
    for (let i = 0; i < rx.in.length; i++) if (S.poured[i] < need[i]) return `pour-${i}`;
    return 'fire';
  });
  // A hotspot is clickable once the cut-scene that hides the room's controls has finished.
  const target = (id) => page.evaluate((id) => {
    const el = document.querySelector(`[data-ga-action="${id}"]`);
    if (!el || getComputedStyle(el).visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, id);
  await page.waitForTimeout(900);
  const started = Date.now();
  let fired = 0;
  while (Date.now() - started < 40_000 && fired < 2) {
    const id = await next();
    if (!id) break;
    const at = await target(id);
    if (!at) { await page.waitForTimeout(80); continue; }
    if (id.startsWith('pour')) mark?.();
    await page.mouse.click(at.x, at.y);
    log('click', id);
    if (id === 'fire') { fired++; await page.waitForTimeout(3800); } else await page.waitForTimeout(id.startsWith('pour') ? 650 : 450);
  }
  await page.waitForTimeout(1200);
}
