// Knowledge ablation: the same planner as informed.mjs with the game's facts replaced by the
// recorded misconceptions. It ranks cards by textbook growth on n alone (ignores presortedness and
// the last-pivot trap), believes counting sort and merge sort always fit, and walks the shelf for
// late crates. Compare with informed.mjs: node harness/cli/ga.mjs arena games/sorter --policies informed,agents/ablated.mjs,random
import { act as informedAct } from './informed.mjs';

export function act(view) {
  return informedAct(view, { shape: false, space: false, range: false, binary: false });
}
export function reset() {}
