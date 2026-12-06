// Scripted run for `ga pack games/triage --skip-covers --gif store/play-steps.mjs`.
// Plays like a careful triage nurse through real keyboard input: assess the walk-in, read the chart, take
// vitals when two or more resource types make 2 vs 3 hinge on them, then clip the ESI band. The choice comes
// from the arena's rule-aware policy (agents/informed.mjs) over the game's own observation, so the clip
// shows correct bands. Pauses let a viewer read the chart before each band.
import { act } from '../agents/informed.mjs';

export default async function steps(page, { mark }) {
  const log = (...m) => process.env.GA_PACK_DEBUG && console.error('[steps]', ...m);
  const read = () => page.evaluate(() => ({
    status: window.__GA__.status(),
    turn: window.__GA__.state().turn,
    observation: window.GAME_RULES.env.observe(window.__GA__.state()),
    legal: window.__GA__.legalActions(),
  }));
  const KEY = { assess: 'Enter', vitals: 'v', wait: 'w' };
  const press = async (id) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(KEY[id] ?? id.replace('esi-', ''));
    log('act', id);
  };
  await page.waitForTimeout(800);
  const started = Date.now();
  let banded = 0;
  while (Date.now() - started < 60_000 && banded < 6) {
    const s = await read();
    if (s.status !== 'playing') break;
    const id = act({ observation: s.observation, legal: s.legal });
    // The clip starts at the first assessment.
    if (id === 'assess') mark?.();
    await press(id);
    await page.waitForFunction((t) => window.__GA__.state().turn !== t, s.turn, { timeout: 4000, polling: 50 }).catch(() => {});
    if (id === 'assess' || id === 'vitals') await page.waitForTimeout(1300);
    else if (id.startsWith('esi-')) { banded++; await page.waitForTimeout(1100); }
    else await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1200);
}
