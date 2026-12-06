// Scripted run for `ga pack games/pharma --skip-covers --gif store/play-steps.mjs --from 0 --to 9`.
// Plays the opening of the shift like a careful nurse through real clicks: the regular dose and the
// small top-up the ward asks for, then hour by hour, and a loading dose for Mr. Novak, who arrives in
// crisis on a slow drug. Each choice comes from the game's own pharmacology (GAME_RULES.info): a patient
// whose level would leave the band within the hour gets the largest dose that stays under the ceiling;
// otherwise the hour passes. mark() starts the clip at the hour that brings the crisis patient in.
export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const next = () => page.evaluate(() => {
    const G = window.__GA__, S = G.state(), I = window.GAME_RULES.info;
    if (G.status() !== 'playing' || S.hour >= 7) return null;
    // The ward's own opening prompts come first.
    const asked = document.querySelector('.prompt:not([hidden])[data-ga-prompt]')?.dataset.gaPrompt;
    let id = asked ?? 'wait';
    if (!asked) {
      for (const p of S.beds) {
        if (!p) continue;
        const d = I.DRUGS[p.drug];
        if (p.level * Math.exp(-I.kOf(p)) >= d.lo) continue;
        const size = [3, 2, 1].find((s) => p.level + I.riseOf(p, s) <= d.hi);
        if (size) { id = `dose-${p.bed}-${size}`; break; }
      }
    }
    const soon = S.waiting.some((p) => p.acute && p.at === S.hour + 1);
    const el = document.querySelector(`[data-ga-action="${id}"]:not(.prompt)`);
    const r = el?.getBoundingClientRect();
    return r?.width && !el.disabled ? { id, soon, x: r.x + r.width / 2, y: r.y + r.height / 2 } : { wait: true };
  });
  await page.waitForTimeout(1500);
  const started = Date.now();
  while (Date.now() - started < 60_000) {
    const at = await next();
    if (!at) break;
    if (at.wait) { await page.waitForTimeout(80); continue; }
    if (at.soon) mark?.();
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await page.waitForTimeout(250);
    await page.mouse.click(at.x, at.y);
    log('click', at.id);
    // Each click is a med round or an hour; let the dose rise and the clock turn on screen.
    await page.waitForTimeout(1300);
  }
  await page.waitForTimeout(2500);
}
