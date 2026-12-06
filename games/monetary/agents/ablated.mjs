// Ablated baseline: the informed planner with the misconceptions in place of the rules.
// It reacts to this month's headline print (no forecast, ignores rate moves still in the pipe:
// K2, K3), and treats guidance as cheap talk that it breaks whenever the print says so (K5).
const TARGET = 2, RSTAR = 2, USTAR = 4.5;
export function reset() {}
function prescription(o) {
  const gap = (USTAR - o.unemployment) / 0.5;
  return RSTAR + o.inflation + 0.5 * (o.inflation - TARGET) + 0.5 * gap;
}
export function act({ observation: o, legal }) {
  const ids = legal.map((a) => a.id);
  const need = prescription(o) - o.rate;
  if (o.stage === 'press') return 'say-steady';
  let pick = need >= 0.375 ? 'hike-50' : need >= 0.125 ? 'hike-25' : need <= -0.375 ? 'cut-50' : need <= -0.125 ? 'cut-25' : 'hold';
  if (!ids.includes(pick)) pick = ids.includes(pick.replace('50', '25')) ? pick.replace('50', '25') : 'hold';
  return pick;
}
