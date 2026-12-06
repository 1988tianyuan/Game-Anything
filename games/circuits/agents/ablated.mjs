// Knowledge ablation for the arena: the informed planner's structure with the physics removed.
// It reads no resistances (every shop is assumed to draw the same 3 A, appliances ignored),
// hangs every load in parallel (no series rule) and fits a bigger fuse whenever one is offered
// (no wire limit). Compare its win rate with agents/informed.mjs on the same seeds.
const FLAT_AMPS = 3;

export function act({ observation: o, legal }) {
  const ids = new Set(legal.map((a) => a.id));
  for (const line of o.lines) if (ids.has(`mend-${line.id}`)) return `mend-${line.id}`;
  for (const line of o.lines) if (ids.has(`swap-${line.id}`)) return `swap-${line.id}`;
  if (o.pending.length) {
    let best = null;
    for (const line of o.lines) {
      if (!ids.has(`hang-${line.id}`)) continue;
      const count = line.branches.reduce((n, b) => n + b.length, 0);
      const room = line.fuse - FLAT_AMPS * (count + 1);
      if (room < 0) continue;
      if (!best || room > best.room) best = { id: `hang-${line.id}`, room };
    }
    if (best) return best.id;
  }
  return 'run';
}
