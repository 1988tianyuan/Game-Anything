import { drawStage, floorPlan } from './stage.js';

export const roundKey = 'bay';
export const quotaKey = 'quota';
export const winKey = 'allClear';
export const lossKey = 'timeOut';

const keys = {
  ArrowUp: 'move-n', KeyW: 'move-n', ArrowRight: 'move-e', KeyD: 'move-e',
  ArrowDown: 'move-s', KeyS: 'move-s', ArrowLeft: 'move-w', KeyA: 'move-w',
  Space: 'strike', KeyZ: 'cross-strike', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyX: 'dodge',
  KeyC: 'patch', KeyQ: 'wait', Digit1: 'fit-quick', Digit2: 'fit-long',
};
export const keyAction = (code) => keys[code];
export const actionInterval = (state, config) => state.mode === 'fight' && state.guide > 1 ? config.tickMs : 0;
export const opening = () => '';

const moves = [
  ['move-n', 'moveN', 'up', '↑', 0, -1],
  ['move-e', 'moveE', 'right', '→', 1, 0],
  ['move-s', 'moveS', 'down', '↓', 0, 1],
  ['move-w', 'moveW', 'left', '←', -1, 0],
];
const power = (tool) => tool.force * tool.arm;
// The tile the mechanic just left fades its step target in after the walk, so it never sits on him.
let spot = { key: '', x: 0, y: 0, left: null, at: 0 };
function vacated(S) {
  const key = S.round + ':' + S.mode;
  const now = performance.now();
  if (spot.key !== key || spot.x !== S.x || spot.y !== S.y) {
    const walked = spot.key === key && Math.abs(spot.x - S.x) + Math.abs(spot.y - S.y) === 1 &&
      (S.last.startsWith('move-') || S.last === 'dodge');
    spot = { key, x: S.x, y: S.y, left: walked ? { x: spot.x, y: spot.y } : null, at: walked ? now : 0 };
  }
  return now - spot.at < 360 ? spot.left : null;
}

// Each move costs one beat; a move that also changes stamina, drives or the clock shows its own tag.
const glyphs = { hp: '♥', good: '✓', time: '◷' };
function preview(el, id, S, forecast, host) {
  const next = forecast(id);
  if (!next) return el;
  const changes = [['hp', next.hp - S.hp], ['good', next.good - S.good], ['time', next.time - S.time]];
  const shared = S.mode === 'fight' && next.time - S.time === -1;
  const own = changes.filter(([key, delta]) => delta && !(key === 'time' && shared));
  const refs = [shared && 'beat-cost', own.length && host?.id].filter(Boolean);
  if (refs.length) el.setAttribute('aria-describedby', refs.join(' '));
  if (!own.length) return el;
  const box = document.createElement('span');
  box.className = 'preview' + (own.some(([, delta]) => delta < 0) ? ' cost' : ' gain');
  (host ?? box).dataset.gaPreview = '';
  for (const [key, delta] of own) {
    const tag = document.createElement('span');
    tag.dataset.gaDelta = key;
    tag.dataset.gaValue = String(delta);
    tag.textContent = glyphs[key] + (delta > 0 ? '+' : '−') + Math.abs(delta);
    box.append(tag);
  }
  (host ?? el).append(box);
  return el;
}

export function view({ S, config, layout, status, t, locale, button, label, stat, legal, forecast }) {
  const plan = floorPlan(layout);
  const { cx, cy, dx, dy, tight, row, info, name, foot } = plan;
  const tool = config.gear[S.gear];
  const fight = S.mode === 'fight';
  // A meter warns when the next event can cross its loss line: one more sweep, or the last beats.
  const lethal = fight ? S.hp <= S.enemy.damage : S.hp <= 2;
  stat(t('hp', S), { style: 'stamina', meter: { key: 'hp', title: t('stamina'), min: 0,
    max: S.hpMax, threshold: 0, now: S.hp, warn: lethal && '!' } });
  const limit = fight ? config.tiers[S.tier].limits[S.round] ?? config.tiers[S.tier].limits.at(-1) : 12;
  stat(t('beats', S), { style: 'beats', meter: { key: 'time', title: t('time'), min: 0,
    max: Math.max(limit, S.time), threshold: 0, now: S.time, warn: S.time <= 4 && '!' } });
  if (status !== 'playing') return;

  label(locale.rooms[S.round], name, { style: 'bay-name' });
  if (!fight) {
    const next = S.route[S.round];
    label(t('bench'), info[0], { style: 'plate-label' });
    for (const [index, gear] of ['quick', 'long'].entries()) {
      const x = cx + (index ? 1 : -1) * (tight ? 86 : 144);
      const rating = power(config.gear[gear]);
      const weak = rating < next.threshold;
      preview(button('fit-' + gear, t(gear), { x, y: cy + 61, w: tight ? 150 : 210 }, {
        style: 'fitting' + (weak ? ' weak' : ''), symbol: index ? '╱' : '⌁',
        sub: t(weak ? 'weakStat' : gear + 'Stat', { power: rating }),
      }), 'fit-' + gear, S, forecast);
    }
    label(t('benchHint', { need: next.threshold, window: next.window }),
      { x: cx, y: cy + 130 }, { style: 'bench-hint' });
    button('wait', t('wait'), { x: row.xs[2], y: row.y }, { style: 'command idle', object: false });
    return;
  }

  const e = S.enemy;
  const behind = vacated(S);
  const x = cx + S.x * dx;
  const y = cy + S.y * dy;
  const ranged = Math.hypot(S.x, S.y) <= tool.reach;
  const twist = Math.floor(power(tool) * Math.abs(e.axis === 'x' ? S.y : S.x) / Math.hypot(S.x, S.y));
  const cross = Math.floor(.92 * power(tool) * Math.abs(e.axis === 'x' ? S.x : S.y) / Math.hypot(S.x, S.y));
  // Drive readouts sit on the wall rail above the floor, so the mechanic never walks under them.
  label(e.stance === 'warn' ? t('warn', e) : t('plate', e), info[0], {
    style: 'drive-label' + (e.stance === 'warn' ? ' warning' : ''),
  });
  // The twist readout doubles as the strike's forecast, so no tag sits on the drive itself.
  const readout = S.guide > 1 ? label(ranged ? t('force', { torque: twist, cross, need: e.threshold }) : t('reach'),
    info[1], { style: 'torque', attrs: { id: 'strike-forecast' } }) : null;

  if (legal.has('strike')) {
    preview(S.guide < 2 ? button('strike', t('strike'), { x: cx + (tight ? 62 : 87), y: cy - 52 },
      { style: 'strike', hot: S.guide === 0, symbol: '✦' })
      : button('strike', t('strikeShort'), { x: cx, y: cy - 1 }, { style: 'footstep pivot', label: t('strike'), symbol: '✦' }),
    'strike', S, forecast, readout);
  }
  for (const [id, key, word, icon, deltaX, deltaY] of moves) {
    if (!legal.has(id)) continue;
    const trail = behind?.x === S.x + deltaX && behind?.y === S.y + deltaY;
    preview(button(id, t(word), { x: x + deltaX * dx, y: y + deltaY * dy }, {
      style: 'footstep' + (trail ? ' behind' : ''), symbol: icon, label: t(key),
    }), id, S, forecast);
  }

  label(t('gearCurrent', { gear: t(S.gear), power: power(tool) }), foot.equipped, { style: 'equipped' });
  if (legal.has('cross-strike')) preview(button('cross-strike', t('crossStrike'), { x: row.xs[0], y: row.y },
    { style: 'command cross', object: false }), 'cross-strike', S, forecast);
  if (legal.has('dodge')) preview(button('dodge', t('dodge'), { x: row.xs[1], y: row.y },
    { style: 'command dodge', hot: S.guide === 1, symbol: tight ? '' : '↷', object: false }), 'dodge', S, forecast);
  button('wait', t('wait'), { x: row.xs[2], y: row.y }, { style: 'command idle', object: false });
  if (legal.has('patch')) preview(button('patch', t('patch', S), { x: row.xs[3], y: row.y },
    { style: 'command patch', object: false }), 'patch', S, forecast);
  if (!tight) label(t('keys'), foot.hint, { style: 'controls-hint' });
  const cost = label(t('beatCost'), foot.cost, { style: 'beat-cost', attrs: { id: 'beat-cost', 'data-ga-preview': '' } });
  const tag = document.createElement('span');
  tag.dataset.gaDelta = 'time';
  tag.dataset.gaValue = '-1';
  tag.textContent = '−1';
  cost.prepend(tag, ' ');
}

export function paint(ctx, frame) { drawStage(ctx, frame); }
