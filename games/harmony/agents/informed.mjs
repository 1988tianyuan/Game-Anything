// Rule-aware baseline: plans the visible bars with the functional-harmony rules.
import { plan } from './theory.mjs';
export function act({ observation, legal }) { return plan(observation, legal); }
