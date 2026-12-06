// The informed player's knowledge: the package's own harmony rules (K1..K7), loaded from
// game/rules.js in a sandbox. The policy sees only {observation, legal}; it uses the rules to
// judge candidate chords over the bars visible on the lead sheet.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../game/rules.js', import.meta.url), 'utf8');
const box = { window: {} };
vm.runInNewContext(src, box);
export const R = box.window.GAME_RULES;

const VALUE = { pac: 6, half: 3, deceptive: 2 };
// Best first chord over the visible window. `rulesOn` false = knowledge ablation: the player
// believes any chord that contains the melody note is fine (the misconception for K2..K7).
export function plan(o, legal, { rulesOn = true, rand = () => 0.5 } = {}) {
  const chords = legal.filter((a) => a.id !== 'vamp').map((a) => a.id.slice(5));
  const n = o.melody.filter((p) => p >= 0).length;
  let best = { v: -Infinity, id: 'vamp' };
  const walk = (depth, ctx, acc, first) => {
    if (depth >= n) { if (acc > best.v) best = { v: acc, id: first }; return; }
    const role = o.roles[depth] === 'encore' ? 'end!' : o.roles[depth];
    for (const id of chords) {
      const c = { ...ctx, sop: o.melody[depth], role };
      const res = R.judge(c, id);
      const faults = rulesOn ? res.faults : res.faults.filter((k) => k === 'K1');
      let v = faults.length ? -10 * faults.length : 1;
      if (rulesOn && !faults.length && res.cadence) v += VALUE[res.cadence] + (res.cadence === 'deceptive' && role === 'end!' ? 5 : 0);
      if (rulesOn && !faults.length && ctx.prev === 'V7') v += 1;
      v *= depth === 0 ? 1 : 0.8;
      if (!rulesOn && !faults.length) v += rand() * 0.5;
      walk(depth + 1, { prev: id, prevSop: o.melody[depth], prevBass: res.bass, extUsed: ctx.extUsed || res.cadence === 'deceptive' }, acc + v, first ?? id);
    }
  };
  walk(0, { prev: o.prev, prevSop: o.prevSop < 0 ? null : o.prevSop, prevBass: o.prevBass, extUsed: o.extUsed }, 0, undefined);
  return best.id === 'vamp' ? 'vamp' : `play-${best.id}`;
}
