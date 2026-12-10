// Ten lights; the player must go on green and stop on red. Random play almost never
// gets enough right; reading the light wins every time. The action mask never changes.
const needs = [7, 8, 9];
const next = (s) => { s.rng = (Math.imul(s.rng, 1103515245) + 12345) >>> 0; s.light = (s.rng >>> 16) & 1 ? 'green' : 'red'; };
window.GAME_RULES = {
  init: () => ({ rng: 1, light: 'red', step: 0, correct: 0, need: 8, outcome: 'playing' }),
  actions: (s) => s.outcome === 'playing' ? [{ id: 'go' }, { id: 'stop' }] : [],
  apply(s, action) {
    const id = typeof action === 'string' ? action : action.id;
    s.correct += Number((id === 'go') === (s.light === 'green'));
    s.step++;
    if (s.step === 10) s.outcome = s.correct >= s.need ? 'won' : 'lost'; else next(s);
  },
  status: (s) => s.outcome,
  progress: (s) => s.correct / 10,
  env: {
    observe: (s) => ({ light: s.light, step: s.step, correct: s.correct }),
    task({ difficulty }, random) { return { tier: difficulty, rng: Math.floor(random() * 2 ** 31) }; },
    setup(s, { spec }) { Object.assign(s, { rng: spec.rng, need: needs[spec.tier] }); next(s); },
    verify(s) { const success = s.outcome === 'won'; return { success, outcome: s.outcome, score: s.correct }; },
    counterfactual: (s) => [{ ...s, rng: s.rng ^ 0x5bd1e995 }],
  },
};
