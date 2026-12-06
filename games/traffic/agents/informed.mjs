// Informed arena policy: reads only {observation, legal}. Applies the three sourced rules:
// Webster's cycle for the critical junction, splits that equalise critical v/c, offsets = travel time.
const SAT = 1800;
const LANES = [2, 2, 1, 1];
const LOST = 8;

function ratios(j) {
  const f = j.flows.map((x, i) => Math.max(x, j.forecast[i]));
  const yMain = Math.max(f[0], f[1]) / (SAT * LANES[0]);
  const yCross = Math.max(f[2], f[3]) / (SAT * LANES[2]);
  return { yMain, yCross, Y: yMain + yCross };
}

export function act({ observation: o, legal }) {
  const ids = new Set(legal.map((a) => (typeof a === 'string' ? a : a.id)));
  const open = o.junctions.map((j, k) => ({ ...j, k })).filter((j) => j.open);
  const Y = Math.max(...open.map((j) => ratios(j).Y));
  const C0 = Y >= 0.95 ? 150 : Math.min(150, Math.max(40, (1.5 * LOST + 5) / (1 - Y)));
  const wants = [];
  if (Math.abs(o.cycle - C0) >= 6) wants.push([Math.abs(o.cycle - C0) / 10, o.cycle < C0 ? 'cycle-up' : 'cycle-down']);
  for (const j of open) {
    const { yMain, yCross } = ratios(j);
    const target = 100 * yMain / Math.max(1e-6, yMain + yCross);
    if (Math.abs(j.share - target) >= 3) wants.push([Math.abs(j.share - target) / 5 * 1.2, j.share < target ? `main-${j.k}` : `cross-${j.k}`]);
    if (j.k > 0 && o.junctions[j.k - 1].open) {
      const ideal = j.travel % o.cycle;
      const d = ((j.offset - ideal) % o.cycle + o.cycle) % o.cycle;
      const dist = Math.min(d, o.cycle - d);
      if (dist >= 3) wants.push([dist / 5 * 0.8, d < o.cycle - d ? `early-${j.k}` : `late-${j.k}`]);
    }
  }
  wants.sort((a, b) => b[0] - a[0]);
  for (const [, id] of wants) if (ids.has(id)) return id;
  return 'run';
}

export function reset() {}
export default { act, reset };
