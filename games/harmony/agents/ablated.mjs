// Knowledge ablation: same planner, but it only knows "the chord must contain the melody note"
// and believes chords may follow in any order and any phrase may end anywhere (K2..K7 removed).
import { plan } from './theory.mjs';
let state = 1;
const rand = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
export function reset(seed) { state = (seed >>> 0) || 1; }
export function act({ observation, legal }) { return plan(observation, legal, { rulesOn: false, rand }); }
