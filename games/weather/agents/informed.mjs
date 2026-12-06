// Rule-aware forecaster. It receives only the public observation and the legal action mask,
// and applies the sourced rules in design/knowledge.json to today's sky, barograph, wind,
// humidity and telegraph. It never sees tomorrow.
const G = ['Ci', 'Cs', 'As', 'Ns', 'Sc', 'Cu', 'Cg', 'Cb', 'St'];
const has = (slot, g) => slot.clouds[G.indexOf(g)];
const wet = (c) => c === 'rain' || c === 'storm';

// The rule reading that a careful forecaster would publish. `shuffle` maps each reading to a
// different category: the knowledge ablation (same reasoning, wrong rules).
export function readSky(o, shuffle = null) {
  const m = o.morning, n = o.noon, e = o.evening, b = o.barograph;
  const dp12 = (b[8] - b[4]) / 10, dp3 = (b[8] - b[7]) / 10, p = b[8] / 10;
  const stormed = [m, n, e].some((s) => s.precip === 'thunder') || o.todayWeather === 'storm';
  const highCloud = has(e, 'Ci') || has(e, 'Cs') || has(e, 'As');
  let r;
  if (e.cover <= 2 && e.windForce === 0 && e.humidity >= 90 && p >= 1015 && dp12 > -1.5) r = 'fog';            // K7
  else if (stormed && (e.windFrom === 'W' || e.windFrom === 'NW') && dp3 >= 0.5) r = 'sun';                     // K4
  else if (o.westbrook !== 'none') r = o.westbrook;                                                            // K3
  else if (highCloud && e.precip === 'none' && dp12 <= -1.5 && (has(e, 'Cs') || (has(e, 'As') && dp12 > -3))) r = 'rain'; // K1
  else if (has(e, 'Ci') && !has(e, 'Cs') && e.precip === 'none' && dp12 <= -1.5) r = 'cloud';                      // K1 first warning
  else if ((has(n, 'Cg') || has(e, 'Cb')) && !stormed && Math.abs(dp12) < 2) r = 'storm';                     // K6
  else if (dp12 <= -3) r = e.humidity >= 80 && (e.windFrom === 'SW' || e.windFrom === 'S') ? 'storm' : 'rain'; // K2
  else if (dp12 >= 3) r = 'sun';                                                                                // K2
  else if (has(n, 'Cu') && n.cover <= 4) r = 'sun';                                                             // K5
  else r = o.todayWeather;
  return shuffle ? shuffle[r] : r;
}

// Typical daytime maximum for the weather we expect, compared with today's.
export function readTemp(o, sky) {
  const e = o.evening, b = o.barograph;
  const stormed = [o.morning, o.noon, e].some((s) => s.precip === 'thunder') || o.todayWeather === 'storm';
  if (stormed && (e.windFrom === 'W' || e.windFrom === 'NW') && (b[8] - b[7]) / 10 >= 0.5) return 'cooler';     // K4
  const todayMax = o.noon.temp;
  const expect = { sun: todayMax, cloud: 22, rain: 19, storm: 27, fog: 23 }[sky];
  if (sky === 'sun' && todayMax <= 21) return 'warmer';
  return expect - todayMax >= 2 ? 'warmer' : expect - todayMax <= -2 ? 'cooler' : 'same';
}

export function choose({ observation: o, legal }, shuffle = null) {
  const ids = new Set(legal.map((a) => a.id));
  const idle = legal.find((a) => a.idle).id;
  const sky = readSky(o, shuffle);
  if (o.stage === 'sky') return ids.has(`fly-${sky}`) ? `fly-${sky}` : idle;
  const t = readTemp(o, sky);
  return ids.has(`temp-${t}`) ? `temp-${t}` : idle;
}

export function act(input) { return choose(input); }
export function reset() { return null; }
