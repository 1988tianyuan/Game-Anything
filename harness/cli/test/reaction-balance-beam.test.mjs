import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../../../games/reaction/game/rules.js', import.meta.url), 'utf8'), { window });
const D = window.GAME_RULES.data;
const state = (rx, coef) => ({ order: 0, orders: [{ rx }], coef });
const degrees = (rad) => rad * 180 / Math.PI;

test('Reaction tips the balance whenever the recipe is unbalanced and levels it only when balanced', () => {
  // The climax recipe at its starting dials: 62.068 g against 62.024 g, yet 2 H and 1 O short on the right.
  const ethane = state('ethane', [1, 1, 1, 1]);
  assert.equal(D.balanced(ethane), false);
  assert.ok(degrees(D.beamTilt(ethane)) <= -3, `ethane 1,1,1,1 tilts ${degrees(D.beamTilt(ethane)).toFixed(3)} deg`);

  for (const [rx, { bal }] of Object.entries(D.RX)) {
    for (let k = 1; k <= 2; k++) assert.equal(D.beamTilt(state(rx, bal.map((n) => n * k))), 0, `${rx} x${k}`);
    // Every dial setting from 1 to 4: level exactly when the atoms balance.
    const dials = (n) => n ? dials(n - 1).flatMap((c) => [1, 2, 3, 4].map((v) => [...c, v])) : [[]];
    for (const coef of dials(bal.length)) {
      const S = state(rx, coef);
      assert.equal(D.beamTilt(S) === 0, D.balanced(S), `${rx} ${coef}`);
      if (!D.balanced(S)) assert.ok(Math.abs(degrees(D.beamTilt(S))) >= 3, `${rx} ${coef} looks level`);
    }
  }
});
