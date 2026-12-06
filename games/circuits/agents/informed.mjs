// Rule-aware baseline. Sees only the public observation and legal actions.
// It computes each line's current with Ohm's law (I = V / R), sums branches (Kirchhoff's current
// law), strings lanterns in series when their rated volts add up to the supply (Kirchhoff's
// voltage law), and only fits fuses the wire can carry (NEC 240.4(D)).
const V = 120;
const FUSES = [15, 20, 30];
const par = (a, b) => (a * b) / (a + b);

function ohmsAt(e, t) {
  if (e.kind === 'lantern') {
    if (e.status === 'burnt') return Infinity;
    return e.mode === 'series' ? e.lamps * e.ohms : e.ohms / e.lamps;
  }
  return e.applianceOhms && t >= e.applianceFrom && t < e.applianceTo ? par(e.ohms, e.applianceOhms) : e.ohms;
}

function lineAmps(branches, byId, t) {
  let amps = 0;
  for (const branch of branches) {
    const R = branch.reduce((sum, id) => sum + ohmsAt(byId[id], t), 0);
    if (Number.isFinite(R) && R > 0) amps += V / R;
  }
  return amps;
}

function peak(branches, byId, from, ticks) {
  let p = 0;
  for (let t = from; t < ticks; t++) p = Math.max(p, lineAmps(branches, byId, t));
  return p;
}

export function act({ observation: o, legal }) {
  const ids = new Set(legal.map((a) => a.id));
  const byId = Object.fromEntries(o.elements.map((e) => [e.id, e]));
  // 1. Mend a blown fuse once the line is back inside its rating.
  for (const line of o.lines) {
    if (ids.has(`mend-${line.id}`) && line.amps <= line.fuse) return `mend-${line.id}`;
  }
  // 2. Fit a bigger fuse only where the wire can carry it.
  for (const line of o.lines) {
    const next = FUSES[FUSES.indexOf(line.fuse) + 1];
    if (ids.has(`swap-${line.id}`) && next && next <= line.wireMax) return `swap-${line.id}`;
  }
  // 3. Place the waiting customer.
  const head = o.pending.length ? byId[o.pending[0]] : null;
  if (head) {
    const lantern = head.kind === 'lantern';
    const mode = lantern ? (head.lamps * head.ratedVolts === V ? 'series' : 'parallel') : 'parallel';
    const verb = mode === 'series' ? 'chain' : 'hang';
    const trialEl = { ...head, mode, status: 'on' };
    const totalPeak = (extraLine) => {
      let total = 0;
      for (let t = o.tick; t < o.ticks; t++) {
        let sum = 0;
        for (const line of o.lines) {
          if (line.blown) continue;
          const branches = line.id === extraLine ? [...line.branches, [head.id]] : line.branches;
          sum += lineAmps(branches, { ...byId, [head.id]: trialEl }, t);
        }
        total = Math.max(total, sum);
      }
      return total;
    };
    let best = null;
    for (const line of o.lines) {
      if (!ids.has(`${verb}-${line.id}`)) continue;
      const p = peak([...line.branches, [head.id]], { ...byId, [head.id]: trialEl }, o.tick, o.ticks);
      const room = line.fuse - p;
      if (room < 0 || totalPeak(line.id) > o.main) continue;
      if (!best || room > best.room) best = { id: `${verb}-${line.id}`, room };
    }
    if (best) return best.id;
  }
  return 'run';
}
