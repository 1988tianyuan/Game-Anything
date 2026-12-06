// Scripted run for `ga pack games/circuits --gif store/play-steps.mjs`.
// Real clicks on the in-world labels: the first two shops through the opening prompts, run the clock,
// then keep hanging every new shop on line A until its fuse blows, so the clip ends on the trip:
// each shop's amps on the street wall, the line total against its fuse, and the load that tipped it.
export default async function steps(page, { mark }) {
  const click = async (id, ms = 650) => {
    const tag = page.locator(`[data-ga-action="${id}"] .tag, [data-ga-action="${id}"].run`).first();
    const box = await tag.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(ms);
  };
  await page.waitForTimeout(700);
  mark?.();
  await click('hang-a', 900);
  await click('hang-b', 900);
  await click('run', 900);
  for (let i = 0; i < 16; i++) {
    const next = await page.evaluate(() => {
      const G = window.__GA__;
      if (G.status() !== 'playing' || document.querySelector('.meter-tag.blown')) return null;
      return G.legalActions().some((a) => a.id === 'hang-a') ? 'hang-a' : 'run';
    });
    if (!next) break;
    await click(next, next === 'run' ? 800 : 550);
  }
  await page.waitForTimeout(2600);
}
