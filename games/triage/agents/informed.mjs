// Rule-aware arena policy for Triage: Night Shift. Reads only {observation, legal} and applies the
// ESI v5 algorithm (ENA ESI Handbook, 5th ed., Figure 2-2): A lifesaving -> 1, B high risk -> 2,
// C count resource TYPES (Table 5-1), D adult danger-zone vitals for 2+ types -> 2.
// Usage: node harness/cli/ga.mjs arena games/triage --policies informed,random

// Visible signs that mean an immediate lifesaving intervention (decision point A).
const LIFESAVING = new Set(['unresponsive', 'slow-breath', 'gasping', 'swollen', 'tripod', 'blood']);
// Complaints that are high risk, new confusion, or severe pain from a systemic cause (decision point B).
const HIGH_RISK = new Set(['chest', 'stroke', 'ectopic', 'confused', 'suicidal', 'chemo', 'headache', 'sickle', 'kidney']);
// Table 5-1: what each order needs. null = not an ESI resource.
const TYPE = {
  cbc: 'lab', chem: 'lab', urine: 'lab', culture: 'lab', trop: 'lab', preg: 'lab',
  'xr-chest': 'xray', 'xr-ankle': 'xray', 'xr-wrist': 'xray', 'xr-hip': 'xray', ecg: 'xray',
  'ct-head': 'ct', 'ct-abd': 'ct', us: 'ct', ivf: 'ivf',
  'iv-pain': 'ivmed', 'iv-abx': 'ivmed', 'iv-nausea': 'ivmed', neb: 'ivmed', consult: 'consult', stitches: 'proc',
};
const types = (orders) => new Set(orders.map((o) => TYPE[o]).filter(Boolean)).size;
const danger = (d) => d.hr > 100 || d.rr > 20 || d.spo2 < 92;

export function level(desk) {
  if (desk.signs.some((s) => LIFESAVING.has(s))) return 1;
  if (HIGH_RISK.has(desk.complaint)) return 2;
  const n = types(desk.orders);
  if (n >= 2) return desk.vitalsTaken && danger(desk) ? 2 : 3;
  return n === 1 ? 4 : 5;
}

export function act({ observation, legal }) {
  const ids = new Set(legal.map((a) => a.id));
  const d = observation.desk;
  if (ids.has('assess')) return 'assess';
  if (!d.present || !d.assessed) return 'wait';
  // Level 1 goes straight back: never stop for vitals. Vitals only decide 2 vs 3 for 2+ resource types.
  if (!d.signs.some((s) => LIFESAVING.has(s)) && !HIGH_RISK.has(d.complaint) && types(d.orders) >= 2 && !d.vitalsTaken && ids.has('vitals')) return 'vitals';
  const id = `esi-${level(d)}`;
  return ids.has(id) ? id : 'wait';
}

export function reset() {}
