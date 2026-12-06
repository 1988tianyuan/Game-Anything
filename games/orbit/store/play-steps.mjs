// Scripted run for `ga pack games/orbit --gif store/play-steps.mjs`.
// Flies the first contract like a pilot through real mouse input: opens on the title plate, burns
// +200 and +50 m/s to stretch the orbit up to Mustard, holds Coast up the ellipse (the game stops the
// hold at each decision point) and docks. The loop follows the game's legal actions, so a slow machine
// only costs a longer hold, never a stuck script.
export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const legal = () => page.evaluate(() => window.__GA__.legalActions().map((a) => a.id));
  const centre = async (id) => {
    const box = await page.locator(`[data-ga-action="${id}"]`).boundingBox();
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const click = async (id) => {
    const at = await centre(id);
    if (!at) return false;
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await page.mouse.down(); await page.mouse.up();
    log('click', id);
    return true;
  };
  // Hold a time button until the game itself ends the hold (it stops at the next decision).
  const hold = async (id, maxMs) => {
    const at = await centre(id);
    if (!at) return;
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await page.mouse.down();
    const started = Date.now();
    while (Date.now() - started < maxMs) {
      await page.waitForTimeout(120);
      const ids = await legal();
      if (ids.includes('dock') || !ids.length) break;
    }
    await page.mouse.up();
    log('hold', id, Date.now() - started, 'ms');
  };

  await page.waitForTimeout(300);
  mark?.();                                   // the clip opens on the title plate and the first order
  await page.waitForTimeout(1200);
  await click('burn-pro-200');
  await page.waitForTimeout(1000);
  await click('burn-pro-50');
  await page.waitForTimeout(800);
  const started = Date.now();
  while (Date.now() - started < 20_000) {
    const ids = await legal();
    if (!ids.length) break;
    if (ids.includes('dock')) { await click('dock'); break; }
    await hold('coast', 6000);
  }
  await page.waitForTimeout(2600);            // the docking flash, the crew cheer and the next order's radio call
}
