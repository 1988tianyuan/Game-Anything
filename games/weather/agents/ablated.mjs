// Knowledge ablation: the informed forecaster's exact reasoning with the rule outcomes shuffled
// (fair↔rain, cloud↔storm, fog→fair). Same observations, same structure, wrong domain rules.
import { choose as informed } from './informed.mjs';

const SHUFFLE = { sun: 'rain', rain: 'sun', cloud: 'storm', storm: 'cloud', fog: 'sun' };
export function act(input) { return informed(input, SHUFFLE); }
export function reset() { return null; }
