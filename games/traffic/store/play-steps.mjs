// Scripted run for `ga pack games/traffic --gif store/play-steps.mjs`: real clicks on the town hotspots (tutorial, a run, Elm opening, a green wave).
const click = async (page, id, pause = 900) => { await page.locator(`[data-ga-action="${id}"]`).click({ force: true }); await page.waitForTimeout(pause); };
// Pick the offset button that moves Elm's green start toward the platoon's arrival (the same rule the coach uses).
const offsetMove = (page, k) => page.evaluate((k) => {
  const S = window.__GA__.state(), GW = window.GreenWave;
  const J = S.junctions[k], C = S.cycle, ideal = GW.idealOffset(k, C);
  const d = ((J.offset - ideal) % C + C) % C;
  if (Math.min(d, C - d) < 3) return null;
  return d < C - d ? `early-${k}` : `late-${k}`;
}, k);
const legal = (page, id) => page.evaluate((id) => window.__GA__.legalActions().some((a) => a.id === id), id);
export default async function steps(page) {
  await page.waitForTimeout(1800);
  await click(page, 'main-0', 1100);
  await click(page, 'cycle-down', 1100);
  await click(page, 'run', 2300);
  await click(page, 'main-0', 700);
  await click(page, 'run', 2100);
  await click(page, 'run', 2600);            // 07:30: Elm St opens
  for (let i = 0; i < 3; i++) {
    const id = await offsetMove(page, 1);
    if (!id || !(await legal(page, id))) break;
    await click(page, id, 600);
  }
  await click(page, 'run', 3000);            // platoon meets green at Elm
}
