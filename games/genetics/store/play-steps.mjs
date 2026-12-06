// Scripted run for `ga pack games/genetics --skip-covers --gif store/play-steps.mjs --from 0 --to 7.5 --fps 6`.
// Plays the first order like a new gardener through real clicks: pick the plant the greenhouse points
// at, cross it with the other one, pick a pink seedling from the litter and hand it to Mrs. Bao. Each
// click goes to the control the game's own tutorial prompt names, so the run never guesses; the loop
// follows the game's state, so a slow machine only costs time, never a stuck script.
// mark() starts the clip at the cross, so a loaded machine that is slow to reach it still cuts the same beat.
export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const next = () => page.evaluate(() => {
    const G = window.__GA__;
    if (G.status() !== 'playing' || G.state().oi > 0) return null;
    const id = document.querySelector('.prompt[data-ga-prompt]')?.dataset.gaPrompt;
    const el = id && document.querySelector(`[data-ga-action="${id}"]`);
    if (!el) return { wait: true };
    const r = el.getBoundingClientRect();
    return r.width ? { id, x: r.x + r.width / 2, y: r.y + r.height * 0.6 } : { wait: true };
  });
  await page.waitForTimeout(1200);
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 40_000) {
    const at = await next();
    if (!at) break;
    if (at.wait || at.id === last) { await page.waitForTimeout(80); continue; }
    if (at.id.startsWith('cross')) mark?.();
    // Glide to the control so the pointer reads as a person's hand, then click.
    await page.mouse.move(at.x, at.y, { steps: 8 });
    await page.waitForTimeout(250);
    await page.mouse.click(at.x, at.y);
    log('click', at.id);
    last = at.id;
    // A cross grows a litter of seedlings; give the viewer time to see them come up.
    await page.waitForTimeout(at.id.startsWith('cross') ? 2200 : 1100);
  }
  // Let the delivery land and the next customer walk in.
  await page.mouse.move(640, 760, { steps: 6 });
  await page.waitForTimeout(4000);
}
