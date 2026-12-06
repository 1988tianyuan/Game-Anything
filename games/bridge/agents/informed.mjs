// Rule-aware baseline. Sees only {observation, legal}. It rebuilds the site from the observation,
// solves the truss with the game's own statics (joint equilibrium, cable tension-only, Euler
// buckling, member capacity) and builds the cheapest design that carries the truck, then tests.
// KNOWLEDGE=shuffled permutes the material table it plans with (knowledge ablation).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../game/', import.meta.url);
const window = {};
const ctx = vm.createContext({ window, Math, JSON, Number, Array, Object, Map, Set, Infinity, String, Boolean });
for (const f of ['ga-kernel.js', 'rules.js']) vm.runInContext(readFileSync(new URL(f, dir), 'utf8'), ctx, { filename: f });
const { lib } = window.GAME_RULES;

if (process.env.KNOWLEDGE === 'shuffled') {
  // Wrong physics: timber believed to behave like cable, cable like steel, steel like timber.
  const M = lib.MATERIALS, copy = JSON.parse(JSON.stringify(M));
  const believe = { timber: 'cable', cable: 'steel', steel: 'timber' };
  for (const id of Object.keys(M)) Object.assign(M[id], { ...copy[believe[id]], cost: copy[id].cost });
}

let planKey = '', plan = null;
function planFor(o) {
  const { nodes, slots } = lib.layout(o.bays, o.height, o.pier);
  const fixed = o.slots.map((s) => (s.locked && s.mat !== 'none' ? s.mat : ''));
  const site = {
    bays: o.bays, h: o.height, pier: o.pier, nodes, slots, tools: o.tools.slice(), fixed,
    truck: { axles: [1 - o.rearShare, o.rearShare], spacing: o.axleSpacing, weight: o.truckWeight },
  };
  const key = JSON.stringify([o.site, o.bays, o.height, o.pier, o.tools, fixed, o.truckWeight, o.axleSpacing]);
  if (key !== planKey) { planKey = key; plan = lib.referenceDesign(site); }
  return plan;
}

export function reset() { planKey = ''; plan = null; }

export function act({ observation: o, legal }) {
  const ids = new Set(legal.map((a) => a.id));
  const want = planFor(o);
  for (let k = 0; k < o.slots.length; k++) {
    const s = o.slots[k];
    const cur = s.mat === 'none' ? '' : s.mat, target = want[k] || '';
    if (s.locked || cur === target) continue;
    const tool = target || cur; // to remove a member, pick up its own material and tap it
    if (o.tool !== tool) { if (ids.has(`tool-${tool}`)) return `tool-${tool}`; continue; }
    if (ids.has(`slot-${k}`)) return `slot-${k}`;
  }
  return 'test';
}
