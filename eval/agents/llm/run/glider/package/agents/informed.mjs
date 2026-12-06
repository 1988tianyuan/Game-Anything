// A rule-aware pilot that reads only observe(): MacCready speed to fly, circle in lift, never below stall speed.
// Polar and MacCready setting are the published ones from the day brief (FAA-H-8083-13, ch. 5 and 11).
const sink = (V) => 1.583e-4 * (V - 78) ** 2 + 0.62;
const BANKS = [0, 30, 45, 60];
const stall = (bank) => 65 * Math.sqrt(1 / Math.cos(BANKS[bank] * Math.PI / 180));

function speedToFly(w, wind) {
  let best = 100;
  let bestCost = Infinity;
  for (let V = 80; V <= 180; V += 20) {
    const ground = V / 3.6 + wind;
    if (ground <= 1) continue;
    const cost = (sink(V) - w + 1) / ground;
    if (cost < bestCost) { bestCost = cost; best = V; }
  }
  return best;
}

export function act({ observation: o, legal }) {
  const can = (id) => legal.some((a) => a.id === id);
  const pick = (id) => (can(id) ? id : 'wait');
  if (o.recovering) return 'wait';
  if (o.bank) {
    if (o.airspeed < stall(o.bank) + 8) return pick('faster');
    if (o.vario < 0.4 || o.altitude > o.cloudbase - 70) return pick('shallower');
    if (o.bank === 1 && o.vario > 0.4 && o.airspeed > 95) return pick('slower');
    return 'wait';
  }
  if (o.netto > 1.1 && o.altitude < o.cloudbase - 160 && o.arrival < 0) return pick('steeper');
  const stf = speedToFly(o.netto, o.wind);
  if (o.target < stf - 10) return pick('faster');
  if (o.target > stf + 10) return pick('slower');
  return 'wait';
}
