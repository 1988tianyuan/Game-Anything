// Rule-aware baseline: reads only the public observation and the legal list.
// 1) balance: smallest whole-number dial set that conserves every element (K1);
// 2) measure: pour each reagent to coefficient × extent, where extent covers the order after
//    the still's percent yield (K2, K3); 3) fire.
function solve(species) {
  const live = species.filter((s) => s.side !== 'none');
  let best = null;
  const coef = live.map(() => 1);
  const rec = (i) => {
    if (i === live.length) {
      const ok = live[0].atoms.every((_, e) => live.reduce((sum, s, j) => sum + (s.side === 'in' ? 1 : -1) * s.atoms[e] * coef[j], 0) === 0);
      const total = coef.reduce((a, b) => a + b, 0);
      if (ok && (!best || total < best.total)) best = { coef: coef.slice(), total };
      return;
    }
    for (let c = 1; c <= 8; c++) { coef[i] = c; rec(i + 1); }
  };
  rec(0);
  return best ? best.coef : live.map((s) => s.coef);
}

export function act({ observation: o, legal }) {
  const ids = new Set(legal.map((a) => (typeof a === 'string' ? a : a.id)));
  const live = o.species.filter((s) => s.side !== 'none');
  const target = o.locked ? live.map((s) => s.coef) : solve(o.species);
  for (let i = 0; i < live.length; i++) {
    if (live[i].coef < target[i] && ids.has(`up-${i}`)) return `up-${i}`;
    if (live[i].coef > target[i] && ids.has(`down-${i}`)) return `down-${i}`;
  }
  const goal = live.findIndex((s) => s.ordered);
  const extent = o.target / (target[goal] * o.yield / 100);
  for (let i = 0; i < live.length; i++) {
    if (live[i].side !== 'in') continue;
    if (live[i].poured < Math.ceil(target[i] * extent - 1e-9) && ids.has(`pour-${i}`)) return `pour-${i}`;
  }
  return 'fire';
}
