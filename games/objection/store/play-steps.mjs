// Scripted run for `ga pack games/objection --gif store/play-steps.mjs`.
// Plays like a prepared defence attorney through real keyboard input: lets proper questions stand and
// calls the right objection once the objectionable words are on screen. The answers come from the
// game's own case file for the given seed. The loop follows the game's phase, so a slow machine only
// costs a missed beat, never a stuck script.
export default async function steps(page, { seed, lang, mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const plan = await page.evaluate(async ({ seed, lang }) => {
    const { CASES, localizedTrial, order, reasonsFor } = await import(new URL('trial.js', location.href).href);
    const keys = reasonsFor(CASES[0], 0);
    return order(localizedTrial(CASES[0], lang), seed)[0].map(({ answer, trigger }) => ({ answer, trigger: trigger ?? 0, key: keys[answer]?.key ?? null }));
  }, { seed, lang });
  // The game ignores keys aimed at a focused button, so keep focus on the page.
  const press = async (key) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(key);
    log('press', JSON.stringify(key));
  };
  const state = () => page.evaluate(() => ({
    phase: document.querySelector('[data-phase]')?.dataset.phase,
    // The question counter is a row of dots; the current one carries .now.
    question: (() => {
      const dots = [...(document.getElementById('qNum')?.children ?? [])];
      const now = dots.findIndex((dot) => dot.classList.contains('now'));
      return now >= 0 ? now + 1 : Number(/\d+/.exec(document.getElementById('qNum')?.getAttribute('aria-label') ?? '')?.[0] ?? 0);
    })(),
    shown: document.querySelectorAll('#bubbleText .c:not(.hid)').length,
  }));
  // After a key that should move the game on, give the page time to show the next phase.
  const leave = (phase) => page.waitForFunction((phase) => document.querySelector('[data-phase]')?.dataset.phase !== phase, phase,
    { timeout: 8000, polling: 50 }).catch(() => {});
  await page.waitForTimeout(600);
  // Relaxed pace gives the scripted lawyer a wide decision window on slow recording machines.
  const easy = await page.locator('.diff[data-d="easy"]').boundingBox().catch(() => null);
  if (easy) await page.mouse.click(easy.x + easy.width / 2, easy.y + easy.height / 2);
  const started = Date.now();
  const handled = new Set();
  while (Date.now() - started < 90_000) {
    const { phase, question, shown } = await state();
    const q = plan[question - 1];
    // The clip starts as the first objectionable question begins.
    if (q?.key && phase === 'ask') mark?.();
    if (phase === 'intro' || phase === 'actcard') {
      await page.waitForTimeout(phase === 'actcard' ? 900 : 0);
      await press('Enter');
      await leave(phase);
    } else if ((phase === 'ask' || phase === 'decide') && q && !handled.has(question)) {
      if (q.key && shown > q.trigger + 1) {
        await press(' ');
        await press(q.key);
        handled.add(question);
        await leave(phase === 'ask' ? 'armedWait' : phase);
      } else if (!q.key && phase === 'ask' && shown >= 2) {
        await press('Enter');
        await leave('ask');
      } else if (!q.key && phase === 'decide') {
        await page.waitForTimeout(400);
        await press('Enter');
        handled.add(question);
        await leave('decide');
      }
    } else if (phase === 'end' || handled.size >= 6) {
      break;
    }
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(1500);
}
