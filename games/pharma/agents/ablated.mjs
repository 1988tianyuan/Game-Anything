// Knowledge ablation: the same planner as informed.mjs with the three pharmacokinetic rules
// replaced by the recorded misconceptions (each dose starts from zero, kidneys do not matter,
// no loading dose). Compare with informed.mjs in `ga arena`.
import { act as informedAct } from './informed.mjs';

export function act(view) {
  return informedAct(view, { kidneys: false, residual: false, loading: false });
}
export function reset() {}
