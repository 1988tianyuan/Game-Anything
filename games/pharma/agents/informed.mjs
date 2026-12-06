// Rule-aware arena policy: reads only {observation, legal}. It predicts each patient's level with
// first-order decay (k = ln2 / t½, scaled by kidney function per Dettli), loads slow drugs, and
// spends the single hourly med round on the patient whose level will leave the band soonest.
// Usage: ga arena games/pharma --policies informed,random
const LN2 = Math.log(2);

export function plan(observation, { kidneys = true, residual = true, loading = true } = {}) {
  const beds = observation.beds;
  const k = (b) => (LN2 / b.halfLife) * (kidneys ? (1 - b.renal) + b.renal * Math.min(100, b.crcl) / 100 : 1);
  const rise = (b, size) => b.doses[size - 1] / (b.vdPerKg * b.weight);
  const options = [];
  for (const [bed, b] of beds.entries()) {
    if (!b.present) continue;
    const decay = Math.exp(-k(b));
    const level = residual ? b.level : 0;
    // Hours until the level (without a dose) drops below the floor at the end of an hour.
    let hoursLeft = 0, x = level;
    while (hoursLeft < 30 && x * decay >= b.lo) { x *= decay; hoursLeft++; }
    for (const size of [1, 2, 3]) {
      const peak = level + rise(b, size);
      if (peak > b.hi) continue;
      if (!loading && level < b.lo && size === 3) continue;
      let covered = 0; let y = peak;
      while (covered < 30 && y * decay >= b.lo) { y *= decay; covered++; }
      // Urgent patients first; among doses prefer the one that buys most hours without overflow.
      const urgency = level < b.lo ? -1 : hoursLeft;
      options.push({ id: `dose-${bed}-${size}`, urgency, covered, gain: covered - hoursLeft, acute: b.acute && b.level < b.lo });
    }
  }
  return options;
}

export function act({ observation, legal }, beliefs) {
  const ids = new Set(legal.map((a) => a.id));
  const options = plan(observation, beliefs).filter((o) => ids.has(o.id) && o.gain > 0);
  if (!options.length) return 'wait';
  options.sort((a, b) => (b.acute - a.acute) || (a.urgency - b.urgency) || (b.covered - a.covered));
  const best = options[0];
  // Dose only when this patient would otherwise fall out within two hours, or is acute.
  if (best.acute || best.urgency <= 1) return best.id;
  // Spare hour: top up whoever runs out soonest if a dose fits without overflow.
  if (best.urgency <= 3) return best.id;
  return 'wait';
}

export function reset() {}
