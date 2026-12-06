// Informed baseline: forecast-based Taylor rule (Taylor 1993) with consistent guidance.
// Sees only the public observation: projects core inflation and unemployment two meetings out
// from the visible numbers and the rate moves already in the pipe, then moves toward the rule.
const TARGET = 2, RSTAR = 2, USTAR = 4.5;
let last = null;
export function reset() { last = null; }
function prescription(o) {
  const gap = (USTAR - o.unemployment) / 0.5;
  const pipe = o.pipe.reduce((a, b) => a + b, 0);
  const core = o.core + 0.2 * (o.expectations - o.core) + 0.25 * gap - 0.15 * pipe;
  return RSTAR + core + 0.5 * (core - TARGET) + 0.5 * (gap - 0.8 * pipe);
}
export function act({ observation: o, legal }) {
  const ids = legal.map((a) => a.id);
  const need = prescription(o) - o.rate;
  if (o.stage === 'press') return need >= 0.25 ? 'say-tighten' : need <= -0.25 ? 'say-ease' : 'say-steady';
  let pick = need >= 0.375 ? 'hike-50' : need >= 0.125 ? 'hike-25' : need <= -0.375 ? 'cut-50' : need <= -0.125 ? 'cut-25' : 'hold';
  // Never break last month's word.
  if (o.promise === 'tighten' && pick.startsWith('cut')) pick = 'hold';
  if (o.promise === 'ease' && pick.startsWith('hike')) pick = 'hold';
  if (!ids.includes(pick)) pick = ids.includes(pick.replace('50', '25')) ? pick.replace('50', '25') : 'hold';
  last = pick;
  return pick;
}
