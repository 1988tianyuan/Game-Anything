// Knowledge ablation of the informed planner: identical except it does not know the phase window (K2)
// or the catch-up rule (K3). It departs as soon as it can and chases a station ahead by speeding up.
import * as informed from './informed.mjs';

const MU = 398600.4418, CAP = 400;
export function reset() { informed.reset(); }
export function act(input) {
  const { observation: o, legal } = input;
  const ids = new Set(legal.map((a) => a.id));
  const r = Math.hypot(o.x, o.y), v2 = o.vx ** 2 + o.vy ** 2;
  const a = -MU / (2 * (v2 / 2 - MU / r));
  const round = Math.abs(a - r) < 15;
  const pick = (dir) => ['200', '50', '10'].map((s) => `burn-${dir}-${s}`).find((id) => ids.has(id));
  if (round && !ids.has('dock')) {
    if (Math.abs(o.targetRadius - r) > CAP) {
      const choice = informed.act(input);
      const id = typeof choice === 'string' ? choice : choice?.id;
      if (id === 'warp' || id === 'coast') return pick(o.targetRadius > r ? 'pro' : 'retro') ?? id;   // no window: go now
      return choice;
    }
    const ahead = Math.sin(o.targetAngle - Math.atan2(o.y, o.x)) > 0;
    const choice = informed.act(input);
    const id = typeof choice === 'string' ? choice : choice?.id;
    if (ahead && id?.startsWith('burn-retro')) return pick('pro') ?? id;   // "speed up to catch up"
    return choice;
  }
  return informed.act(input);
}
