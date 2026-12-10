import { backdrop, line, oval, poly, rect, seeded, sparks } from './draw.js';
import { createCast, depth, person } from './cast.js';
import style from './art-settings.js';

export const quotaKey = 'quotaBoard';
export const roundKey = 'boardShift';
export const firstAction = 'place-1-0';
export const winKey = 'boardWin';
export const lossKey = 'boardMiss';
export const opening = ({ locale }) => locale.tip;

const isWater = style.slots.pieces === 'pipe';
const isBridge = style.slots.pieces === 'beam';
const icons = style.slots.symbols;
// The same three people work every theme: the installer lays pieces, the storekeeper hands out stock and the
// groundskeeper waits at the far end for the test.
const CREW = ['installer', 'storekeeper', 'groundskeeper'];
const siteCast = {
  opening: [
    { speaker: 'storekeeper', to: 'installer', line: 'siteReady' },
    { speaker: 'installer', to: 'storekeeper', line: 'newRoute' },
  ],
  bark: { speaker: 'groundskeeper', line: 'siteReady' },
  reply: (S) => S.turn === 2 && /^place-1-/.test(S.last),
};
let speak;
let latest;
let stage;
let top = 200;
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;

function detail(parent, text, attrs = {}) {
  const span = document.createElement('span');
  span.textContent = text;
  for (const [key, value] of Object.entries(attrs)) span.setAttribute(key, value);
  parent.append(span);
  return span;
}
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n);

// Desktop runs the route left to right with the two materials either side of each joint. Phones run it top to
// bottom with the materials above and below, so every named piece keeps a 44px target and an 8px gap. A short
// landscape screen keeps the desktop board, packs the rows tighter and moves the crew onto the far hill.
function geometry({ w, h, phone }, n) {
  if (!phone && h < 500) {
    const R = 56, my = top + 24 + R, k = 40;
    const x0 = 190, last = w - 290, col = (last - x0) / (n - 1);
    const lamp = last + 130;
    return {
      vertical: false, short: true, w, h, R, col, my, k, node: 13,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      start: [46, my], end: [lamp, my],
      chip: (x, y, kind) => [x + (kind ? 63 : -63), y], chipW: 100,
      undo: () => [w - 72, my + R],
      test: () => [w - 72, my - R],
      feet: top - 2,
      crew: [[w - 150, top - 2], [w - 100, top - 2], [w - 50, top - 2]],
    };
  }
  if (!phone) {
    const R = Math.min(118, h * .148);
    const my = Math.max(h * .535, top + R + 44);
    const span = Math.min(w * .56, 780);
    const col = span / (n - 1);
    const x0 = w / 2 - span / 2;
    const k = Math.min(92, h * .115);
    const start = [x0 - Math.min(150, col * .6), my], end = [x0 + span + Math.min(132, col * .56), my];
    const feet = Math.min(h - 54, my + R + 22 + 14 + 4 + 46 + k);
    return {
      vertical: false, w, h, R, col, my, k, node: 17, start, end, feet,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      chip: (x, y, kind) => [x + (kind ? 68 : -68), y], chipW: 100,
      undo: (x, y) => [x, y - 56],
      // Below the lowest row of pieces so the last joint's heavy piece never sits under the button.
      test: ([x, y]) => [x, y + R + 64],
      crew: [[Math.max(70, start[0] - 54), feet], [Math.max(150, start[0] + 34), feet], [end[0] - 160, feet]],
    };
  }
  if (h < 740) {
    // Short phones keep the route left to right and show each choice as a 44px cost token beside its joint.
    // The news line above may wrap to two lines here, so the board starts below that reserve.
    const R = 54, my = top + 18 + 24 + R, x0 = 112, col = (w - 2 * x0) / (n - 1);
    const feet = h - 6;
    return {
      vertical: false, narrow: true, w, h, R, col, my, k: 44, node: 9,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      start: [24, my], end: [w - 24, my],
      chip: (x, y, kind) => [x + (kind ? 35 : -35), y], chipW: 44,
      undo: () => [24, my - R],
      test: () => [w - 70, my + R + 59],
      feet,
      crew: [[20, feet], [52, feet], [84, feet]],
    };
  }
  const k = Math.min(50, h * .06);
  const feet = h - 22;
  const powerY = top + 26;
  const L = Math.min(116, (w - 158) / 2);
  // Leave a prompt's height between the power row and the first pieces.
  const c0 = powerY + 130;
  const V = Math.max(74, Math.min(92, (feet - k - 30 - 108 - c0) / (n - 1)));
  const lampY = c0 + V * (n - 1) + 108;
  return {
    vertical: true, w, h, R: L, col: V, my: c0 + V * (n - 1) / 2, k, node: 9,
    p: (c, r) => [w / 2 + (r - 1) * L, c0 + c * V],
    start: [w / 2, powerY], end: [w / 2, lampY],
    chip: (x, y, kind) => [x, y + (kind ? 37 : -37)], chipW: Math.min(104, L - 10),
    // Undo sits in an empty neighbouring lane beside the last joint, where that column's pieces used to be.
    undo: (x, y) => [x === w / 2 ? x - L : w / 2, y - 30],
    test: ([x, y]) => [x + 98, y],
    feet,
    crew: [[26, feet], [72, feet], [118, feet]],
  };
}

// The subtitle introduces the game on the ready card and the first screen; once building starts the header keeps
// only the title, the goal and the job numbers.
function subtitle(locale, started) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let line = heading.nextElementSibling;
    if (!line?.matches('.site-subtitle')) {
      line = document.createElement('p');
      line.className = 'site-subtitle';
      line.dataset.gaCopy = 'subtitle';
      heading.after(line);
    }
    if (line.textContent !== locale.subtitle) line.textContent = locale.subtitle;
    line.hidden = started && heading.matches('#mast h1');
  }
}

export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal, cues }) {
  subtitle(locale, S.turn > 0 || S.round > 0);
  if (status !== 'playing') { speak = null; return; }
  speak = createCast(label, cues, t, siteCast);
  const left = Math.max(0, config.moves[S.tier] - S.moves);
  if (!S.review) {
    const spare = S.budget - S.cost;
    stat(t('budget', S), { style: 'budget', meter: { min: 0, max: S.budget, threshold: S.budget + 1, fail: 'above',
      now: S.cost, key: 'cost', title: t('budget', { cost: '', budget: '' }).replace(/[\s/]+$/, ''),
      warn: spare < config.cost[1] ? '!' : '' } });
  }
  stat(t('moves', { n: left }), { style: left <= 2 ? 'low' : '' });
  stat(t('stars', { n: S.stars }));
  const mast = Math.ceil(document.querySelector('#mast').getBoundingClientRect().bottom);
  document.documentElement.style.setProperty('--news-top', mast + 6 + 'px');
  top = mast + (layout.phone ? 56 : 12);
  const g = geometry(layout, config.length);
  // On phones the tutorial toggle shares the power row with the wait button instead of covering the header.
  document.documentElement.style.setProperty('--board-top', Math.round(g.start[1] - 22) + 'px');
  if (!g.vertical && !g.short && !g.narrow) {
    // The pieces carry their material names, so only the lamp at the far end needs a word.
    label(locale.names[1], { x: g.end[0], y: g.end[1] + 52 }, { style: 'endpoint' });
  }
  if (S.review) {
    const passed = Boolean(S.lastGrade.stars);
    const [x, y] = g.p(Math.floor((config.length - 1) / 2), 0);
    label(passed ? t(isBridge ? 'bridgeLive' : isWater ? 'pipesLive' : 'relaysLive') + ' · ' + '★'.repeat(S.lastGrade.stars)
      : t(S.notice), g.narrow ? { x: g.w / 2, y: top + 8 } : g.short ? { x: g.p(1, 2)[0] + g.col / 2, y: g.p(0, 2)[1] }
      : { x: g.vertical ? g.w / 2 : x + g.col / 2, y: y - (g.vertical ? 46 : 58) },
      { style: 'verdict ' + (passed ? 'pass' : 'fail') });
    const next = button('next', t('boardNext'), { x: g.test(g.end)[0], y: g.test(g.end)[1] },
      { style: 'primary-control', hot: true, symbol: '→' });
    const preview = detail(next, '', { 'data-ga-preview': '', class: 'action-sub' });
    detail(preview, t('boardShift', { round: Math.min(config.rounds, S.round + 1), total: config.rounds }));
  } else {
    const current = S.path.length;
    for (const id of legal) {
      if (!id.startsWith('place-')) continue;
      const [, rowText, kindText] = id.split('-');
      const row = Number(rowText), kind = Number(kindText);
      const [x, y] = g.chip(...g.p(current, row), kind);
      const prompt = tutorial && row === 1 && kind === S.turn;
      const cost = config.cost[kind];
      const piece = button(id, g.narrow ? '' : locale.objects[kind], { x, y, w: g.chipW },
        { style: 'piece ' + (kind ? 'heavy' : 'light'), hot: prompt, symbol: g.narrow ? icons[kind] : null,
          label: t('piece', { name: locale.objects[kind], row: row + 1, cost }),
          prompt: prompt ? t(S.turn === 0 ? 'first' : 'next') : null });
      detail(detail(piece, '', { 'data-ga-preview': '' }), signed(cost), { 'data-ga-delta': 'cost', 'data-ga-value': String(cost) });
    }
    if (legal.has('undo')) {
      const last = S.path.at(-1);
      const [x, y] = g.undo(...g.p(current - 1, last.row));
      const undo = button('undo', g.narrow ? '' : t('undo'), { x, y, w: g.narrow ? 44 : undefined },
        { style: 'piece undo', symbol: '↶', label: t('undo') });
      const back = -config.cost[last.kind];
      detail(detail(undo, '', { 'data-ga-preview': '' }), signed(back), { 'data-ga-delta': 'cost', 'data-ga-value': String(back) });
    }
    if (legal.has('test')) {
      const [x, y] = g.test(g.end);
      const test = button('test', t('test'), { x, y }, { style: 'primary-control test', hot: current === config.length, symbol: '▶' });
      const preview = detail(test, '', { 'data-ga-preview': '', class: 'action-sub' });
      detail(preview, '★ 0–1', { 'data-ga-delta': 'good', 'data-ga-value': '0..1' });
    }
  }
  const [wx, wy] = g.vertical ? [56, g.start[1]] : g.short || g.narrow ? [g.w - 50, g.h - 28] : [g.w - 70, g.h - 50];
  button('wait', t('waitBoard'), { x: wx, y: wy }, { style: 'idle', object: false });
}

let cache;
function scenery(g, p, dpr) {
  const key = [g.w, g.h, dpr, g.vertical, g.my, p.sky, p.ground].join();
  if (cache?.key === key) return cache.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(g.w * dpr);
  canvas.height = Math.round(g.h * dpr);
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  const { w, h } = g;
  backdrop(c, w, h, p.sky, p.ground);
  for (let i = 0; i < 3; i++) {
    const ridge = Array.from({ length: 19 }, (_, n) => [w * n / 18,
      h * (.2 + i * .06) + Math.sin(n * .51 + i) * h * .03 + seeded(n + i * 38) * h * .035]);
    poly(c, [...ridge, [w, h], [0, h]], [p.mid + 'b0', p.success + 'c8', p.ground][i]);
    line(c, ridge, p.surface + '55', 2);
  }
  // A lawn with mown stripes and a gravel path that follows the route.
  for (let i = 0; i < 9; i++) {
    const y = h * (.34 + i * .075);
    poly(c, [[0, y], [w, y - h * .02], [w, y + h * .03], [0, y + h * .05]], i % 2 ? p.surface + '12' : p.night + '0d');
  }
  const path = g.vertical
    ? Array.from({ length: 13 }, (_, n) => [w / 2 + Math.sin(n * .7) * 18, g.start[1] - 40 + n * (g.end[1] - g.start[1] + 80) / 12])
    : Array.from({ length: 13 }, (_, n) => [g.start[0] - 80 + n * (g.end[0] - g.start[0] + 160) / 12, g.my + Math.sin(n * .7) * 14]);
  const extended = g.vertical ? [[path[0][0], top - 40], ...path, [path.at(-1)[0], h]] : [[0, path[0][1]], ...path, [w, path.at(-1)[1]]];
  line(c, extended, p.night + '30', g.vertical ? 84 : 98);
  line(c, extended, p.surface + 'b8', g.vertical ? 70 : 84);
  line(c, extended.map(([x, y]) => [x + (g.vertical ? 30 : 0), y + (g.vertical ? 0 : 36)]), p.ground + '80', 3);
  for (let i = 0; i < 90; i++) {
    const [x, y] = [seeded(i * 7) * w, h * .3 + seeded(i * 3) * h * .7];
    line(c, [[x, y], [x + 6 + i % 9, y - 2]], i % 2 ? p.ink + '30' : p.surface + '80', 1 + i % 2);
  }
  // Trees frame the lawn edges and stay clear of the board.
  const trees = g.vertical
    ? [[.06, .3], [.94, .32], [.05, .55], [.95, .6], [.07, .8], [.93, .84]]
    : [[.03, .33], [.1, .31], [.9, .31], [.97, .33], [.04, .86], [.95, .9], [.5, .31], [.3, .3], [.72, .3]];
  for (const [i, [u, v]] of trees.entries()) tree(c, w * u, h * v, Math.min(w, h) * (g.vertical ? .045 : .042) * (.8 + seeded(i) * .5), p);
  for (const [u, v] of g.vertical ? [] : [[.22, .3], [.62, .29]]) bench(c, w * u, h * v, p);
  cache = { key, canvas };
  return canvas;
}

function tree(c, x, y, k, p) {
  oval(c, x + k * .4, y + 2, k * .9, k * .25, p.night + '40');
  line(c, [[x, y], [x, y - k * 1.2]], p.ink, k * .16);
  oval(c, x - k * .35, y - k * 1.1, k * .65, k * .55, p.night);
  oval(c, x + k * .35, y - k * 1.25, k * .6, k * .55, p.success);
  oval(c, x, y - k * 1.55, k * .7, k * .6, p.mid);
  oval(c, x - k * .15, y - k * 1.7, k * .42, k * .26, p.surface + '45');
}
function bench(c, x, y, p) {
  oval(c, x, y + 6, 22, 5, p.ink + '40');
  rect(c, x - 20, y - 9, 40, 7, p.mid, 2);
  rect(c, x - 20, y - 1, 40, 5, p.ink + 'c0', 2);
  line(c, [[x - 15, y + 4], [x - 15, y + 9]], p.ink, 3);
  line(c, [[x + 15, y + 4], [x + 15, y + 9]], p.ink, 3);
}

function joint(c, x, y, p, marked, state, size, time, motion) {
  oval(c, x + 2, y + size * .6, size * 1.05, size * .45, p.ink + '40');
  if (state === 'next') {
    const pulse = motion ? Math.sin(time * 4) * 2 : 0;
    oval(c, x, y, size + 7 + pulse, size + 7 + pulse, p.accent + '40');
  }
  if (isBridge) {
    poly(c, [[x, y - size * 1.3], [x + size * 1.2, y], [x, y + size * 1.3], [x - size * 1.2, y]],
      marked ? p.danger : p.ink);
    poly(c, [[x, y - size * .9], [x + size * .8, y], [x, y + size * .9], [x - size * .8, y]], marked ? '#f1c7b8' : p.surface);
  } else {
    oval(c, x, y, size + 3, size + 3, marked ? p.danger : p.ink);
    oval(c, x, y, size - 1, size - 1, marked ? '#f6d4c6' : p.surface);
  }
  if (state === 'used') oval(c, x, y, size * .45, size * .45, p.success);
  else if (marked) {
    line(c, [[x - size * .45, y - size * .1], [x - size * .1, y - size * .45], [x + size * .1, y + size * .1], [x + size * .45, y - size * .2]], p.danger, 2.6);
  } else oval(c, x, y, size * .22, size * .22, p.ink);
}

function power(c, x, y, k, p) {
  oval(c, x + 4, y + k * .9, k * 1.1, k * .3, p.ink + '50');
  rect(c, x - k * .8, y - k, k * 1.6, k * 1.9, p.ink, 5);
  rect(c, x - k * .62, y - k * .82, k * 1.24, k * 1.5, p.night, 3);
  if (isWater) {
    oval(c, x, y - k * .1, k * .5, k * .5, p.accent);
    oval(c, x - k * .12, y - k * .24, k * .18, k * .14, p.surface + 'a0');
  } else if (isBridge) {
    poly(c, [[x - k * .5, y + k * .5], [x, y - k * .6], [x + k * .5, y + k * .5]], p.surface);
  } else {
    poly(c, [[x + k * .12, y - k * .7], [x - k * .34, y + k * .05], [x - k * .02, y + k * .05], [x - k * .16, y + k * .62],
      [x + k * .34, y - k * .15], [x + k * .03, y - k * .15]], '#ffd76a');
  }
}
function lamp(c, x, y, k, p, live, time) {
  oval(c, x + 3, y + k * .9, k * .8, k * .24, p.ink + '50');
  if (isWater || isBridge) {
    rect(c, x - k * .9, y - k * .5, k * 1.8, k * 1.3, isWater ? p.success : p.mid, 6);
    for (let i = 0; i < 5; i++) oval(c, x - k * .6 + i * k * .3, y - k * .5, k * .22, k * .24, live ? p.accent : p.night);
    if (isBridge) poly(c, [[x - k * .7, y - k * .5], [x, y - k * 1.5], [x + k * .7, y - k * .5]], p.ink);
    return;
  }
  line(c, [[x, y + k * .8], [x, y - k * 1.3]], p.ink, k * .2);
  line(c, [[x, y - k * 1.3], [x + k * .4, y - k * 1.5]], p.ink, k * .14);
  if (live) {
    const glow = c.createRadialGradient(x + k * .4, y - k * 1.2, 2, x + k * .4, y - k * 1.2, k * (2.6 + Math.sin(time * 3) * .15));
    glow.addColorStop(0, '#fff3c4d0');
    glow.addColorStop(1, '#fff3c400');
    oval(c, x + k * .4, y - k * 1.2, k * 2.8, k * 2.8, glow);
  }
  oval(c, x + k * .4, y - k * 1.32, k * .38, k * .3, live ? '#ffe594' : p.night);
  oval(c, x + k * .4, y - k * 1.36, k * .2, k * .14, live ? '#fffbe8' : p.mid);
}

function spool(c, x, y, k, p, heavy) {
  oval(c, x + 2, y + k * .42, k * .62, k * .16, p.ink + '50');
  rect(c, x - k * .5, y - k * .38, k, k * .76, heavy ? p.ink : p.accent, 4);
  for (let i = 0; i < (heavy ? 3 : 5); i++) {
    line(c, [[x - k * .42, y - k * .25 + i * k * (heavy ? .25 : .13)], [x + k * .42, y - k * .25 + i * k * (heavy ? .25 : .13)]],
      p.surface + '90', heavy ? 3 : 1.5);
  }
}

export function paint(c, { S, config, layout, p, time, motion, status, effect, age }) {
  const g = geometry(layout, config.length);
  c.drawImage(scenery(g, p, layout.dpr), 0, 0, g.w, g.h);
  const building = !S.review && status === 'playing';
  const live = !building && Boolean(S.lastGrade.stars);
  const failed = !building && !live;
  const current = S.path.length;
  if (building) for (let col = Math.max(0, current - 1); col < config.length - 1; col++) {
    for (let row = 0; row < 3; row++) {
      if (col < current && S.path[col].row !== row) continue;
      for (let next = Math.max(0, row - 1); next <= Math.min(2, row + 1); next++) {
        const open = col === current - 1;
        c.setLineDash(open ? [] : [5, 7]);
        line(c, [g.p(col, row), g.p(col + 1, next)], open ? p.accent + '90' : p.ink + '30', open ? 3 : 1.5);
      }
    }
  }
  c.setLineDash([]);
  if (building && !current) for (const row of [1, 2]) line(c, [g.start, g.p(0, row)], p.accent + '90', 3);
  const path = [g.start, ...S.path.map(({ row }, col) => g.p(col, row))];
  if (current === config.length) path.push(g.end);
  for (let i = 1; i < path.length; i++) {
    const kind = S.path[Math.min(i - 1, current - 1)].kind;
    const width = (isBridge ? 14 : isWater ? 10 : 5) + (kind ? 8 : 0);
    const tone = failed ? p.danger : live ? p.success : p.accent;
    const seg = [path[i - 1], path[i]];
    line(c, seg.map(([x, y]) => [x + 2, y + 5]), p.ink + '50', width + 6);
    line(c, seg, p.ink, width + 5);
    line(c, seg, tone, width);
    if (kind) line(c, seg, p.surface + 'a0', 2.5);
    if (isBridge) {
      const [[x0, y0], [x1, y1]] = seg;
      const nx = -(y1 - y0), ny = x1 - x0, len = Math.hypot(nx, ny) || 1;
      for (let u = .12; u < 1; u += .16) {
        const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        line(c, [[x - nx / len * width * .55, y - ny / len * width * .55], [x + nx / len * width * .55, y + ny / len * width * .55]], p.surface, 3);
      }
    }
  }
  // Current flows along a passing route; a failed one shows a break at the first bad stretch.
  if (live && motion) for (let i = 0; i < 8; i++) {
    const progress = ((time * .4 + i / 8) % 1) * (path.length - 1);
    const index = Math.floor(progress), f = progress - index;
    const [a, b] = path.slice(index, index + 2);
    oval(c, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 6, 6, '#fff6cf');
  }
  for (let col = 0; col < config.length; col++) for (let row = 0; row < 3; row++) {
    const used = S.path[col]?.row === row;
    if (col < current && !used) continue;
    const state = used ? 'used' : building && col === current ? 'next' : '';
    joint(c, ...g.p(col, row), p, S.board[col][row], state, g.node, time, motion);
  }
  const box = g.vertical || g.narrow ? 14 : g.short ? 22 : 30;
  power(c, ...g.start, box, p);
  lamp(c, ...g.end, box, p, live, time);
  if (!g.vertical && !g.short && !g.narrow) {
    const [ax, ay] = g.crew[1];
    spool(c, ax + 62, ay - 16, 30, p, false);
    spool(c, ax + 168, ay - 16, 30, p, true);
  }
  // Slow clouds and drifting seed fluff keep the park alive between moves.
  if (motion) for (let i = 0; i < 4; i++) {
    const x = ((time * (9 + i * 3) + seeded(i + 60) * g.w * 1.4) % (g.w + 260)) - 130;
    const y = g.h * (.07 + .05 * i) + seeded(i + 70) * 20;
    oval(c, x, y, 64 + 20 * (i % 2), 15, p.surface + '66');
    oval(c, x + 26, y - 9, 34, 13, p.surface + '55');
  }
  if (motion) for (let i = 0; i < 24; i++) {
    const drift = (time * (8 + i % 5) + seeded(i + 90) * g.w) % g.w;
    const y = g.h * (.3 + seeded(i + 30) * .6) + Math.sin(time * 1.7 + i) * 9;
    oval(c, drift, y, 2.8, 2.8, p.surface + 'd0');
  }
  const reacting = effect && age < 830;
  const pose = (index) => {
    if (reacting) {
      if (effect.id === 'test' || effect.id === 'next' || effect.newRound) return effect.good ? 'celebrate' : 'fail';
      if (!effect.good) return index === 1 ? 'react' : 'fail';
      return index === 0 ? 'work' : 'react';
    }
    if (status === 'won') return 'celebrate';
    if (status === 'lost') return 'fail';
    return 'idle';
  };
  const actors = g.crew.map(([x, feet], index) => {
    const state = pose(index);
    const k = g.k / 100;
    const drawn = person(c, x, feet, g.k, p, { index, time: motion ? time : 0, state: state === 'react' ? 'work' : state,
      facing: index === 2 ? -1 : 1 });
    const rise = feet - g.k - drawn.y;
    return {
      id: CREW[index], role: 'npc', x, y: drawn.y, height: g.k, state,
      revision: S.turn, action: reacting ? effect.id : null,
      root: { x, y: feet },
      bounds: { x: x - 24 * k, y: drawn.y, width: 50 * k, height: g.k + rise },
      face: { x: x - 15 * k, y: feet - rise - 101 * k, width: 30 * k, height: 30 * k },
      // Feet lift with each step or hop; past a small tolerance the person is airborne and has no contact.
      contact: rise > Math.max(2, .05 * g.k) ? null : { point: { x, y: feet - rise }, surface: { x, y: feet } },
    };
  });
  latest = { depth: depth(g.vertical ? g.w / 2 : g.w / 2, g.my, 'layered'), actors };
  const next = building ? [0, 1, 2].map((row) => {
    const [x, y] = g.p(current, row);
    return { id: 'joint-' + current + '-' + row, kind: 'target', layer: c.canvas,
      bounds: { x: x - g.node, y: y - g.node, width: g.node * 2, height: g.node * 2 } };
  }).filter(() => current < config.length) : [];
  // One fixed camera covers the whole site, so every job and its test share a single shot.
  stage = { scene: 'park-site', subjects: [
    ...actors.map(({ id, bounds, face, root, height, contact }) => ({ id, kind: 'actor', layer: c.canvas, bounds, face, root, height, contact })),
    ...next,
  ] };
  speak?.({ S, time, age, width: g.w, actors, palette: p, status });
  if (effect) {
    const point = effect.id === 'test' || effect.newRound ? g.end : path.at(-1) || g.start;
    sparks(c, ...point, age, effect.good ? '#ffe594' : p.danger, g.vertical ? .6 : 1);
  }
}
