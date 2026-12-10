import { backdrop, line, oval, poly, rect, seeded, sparks } from './draw.js';
import { createCast } from './cast.js';
import style from './art-settings.js';

export const clock = true;
export const quotaKey = 'quotaRoom';
export const roundKey = 'roomShift';
export const firstAction = 'station-0';
export const winKey = 'roomWin';
export const lossKey = 'roomMiss';

const spread = [0, 1, 2];
const art = style.slots;
const shortPhone = ({ phone, h }) => phone && h < 680;

// At the end of a shift the receipt sits at the side (desktop) or on top (phone), and the shop slides
// over so the crew's reaction stays in view beside it.
function room(layout, status = 'playing') {
  const { w, h, phone } = layout;
  const narrow = shortPhone(layout);
  const ended = status !== 'playing';
  const fit = Math.min((w - 20) / (narrow ? 880 : phone ? 770 : 840), h / (phone ? 660 : h < 500 ? 790 : 690));
  const scale = ended && !phone ? fit * .9 : fit;
  const cx = ended && !phone ? Math.max(w / 2, w - 16 - 440 * scale) : w / 2;
  const cy = h * (ended && phone ? .79 : narrow ? .67 : phone ? .56 : h < 500 ? .63 : .61);
  const P = (x, y, z = 0) => [cx + (x + y * .42) * scale, cy + (y * .62 - x * .08 - z) * scale];
  return { scale, P, w, h, phone, cx, cy };
}
const sx = [-221, -24, 171];
const sy = [30, 35, 51];
const compact = ({ w, h }) => w < 680 || h < 500;
const signed = (delta) => delta < 0 ? `−${-delta}` : `+${delta}`;

function detail(parent, text, attrs = {}) {
  const span = document.createElement('span');
  span.textContent = text;
  for (const [key, value] of Object.entries(attrs)) span.setAttribute(key, value);
  parent.append(span);
  return span;
}

export const opening = () => '';
export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal }) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let subtitle = heading.nextElementSibling;
    if (!subtitle.matches('.shop-subtitle')) {
      subtitle = document.createElement('p');
      subtitle.className = 'shop-subtitle';
      subtitle.dataset.gaCopy = 'subtitle';
      heading.after(subtitle);
    }
    if (subtitle.textContent !== locale.subtitle) subtitle.textContent = locale.subtitle;
  }
  const r = room(layout);
  if (status !== 'playing') { speak = null; return; }
  const guest = S.notice === 'ticketDone' && S.guest > 0 ? S.guest - 1 : S.guest;
  speak = createCast(label, null, t, {
    opening: [
      { speaker: 'guest-0', to: 'guest-1', line: 'roomCall' },
      { speaker: 'guest-1', to: 'guest-0', line: 'roomAnswer' },
    ],
    bark: { speaker: 'guest-' + guest, line: S.ok ? 'roomNext' : 'roomRework' },
  });
  const order = S.queue[S.guest];
  const wanted = order[S.part];
  const width = layout.phone ? Math.min(114, (layout.w - 44) / 3) : 150;
  const ticket = label('', {
    x: layout.h < 500 && !layout.phone ? layout.w - 112 : layout.w / 2,
    y: layout.phone ? layout.h * (shortPhone(layout) ? .436 : .36) : layout.h < 500 ? 114 : Math.max(152, r.P(0, -190, 180)[1]),
  },
    { style: 'order-ticket', attrs: { role: 'group', 'aria-label': t('order', {
      name: locale.names[S.guest], first: locale.objects[order[0]], second: locale.objects[order[1]],
    }) } });
  detail(ticket, locale.names[S.guest]);
  for (const [part, station] of order.entries()) {
    const done = part < S.part;
    detail(ticket, done ? '✓' : art.symbols[station], { class: `ticket-step ${part === S.part ? 'current' : ''}`,
      role: 'img', 'aria-label': locale.objects[station], ...(part === S.part && { 'aria-current': 'step' }) });
  }
  const meter = stat(`${t('roomTime')} ${S.time} ⏳︎`, { style: 'clock',
    meter: { max: config.limits[S.tier], threshold: 0, now: S.time, key: 'time', title: t('roomTime'),
      warn: S.time <= Math.max(config.rework, ...config.stationCost) ? '!' : '' } });
  detail(meter, t('seconds', { time: Math.max(0, S.time * 7) }), { id: 'clock' });
  document.documentElement.dataset.gaTurn = 'turn';
  document.documentElement.dataset.gaTurnBudget = '1';
  for (const index of spread) {
    const [x, y] = r.P(sx[index], sy[index] + 77, -13);
    const id = 'station-' + index;
    if (!legal.has(id)) continue;
    const buttonX = compact(layout) ? layout.w / 2 + (index - 1) * (width + 12) : x;
    const buttonY = compact(layout) ? layout.h * (shortPhone(layout) ? .772 : layout.phone ? .755 : .82) : y + 60;
    const station = button(id, locale.objects[index], { x: buttonX, y: buttonY, w: width },
      { symbol: art.symbols[index], hot: tutorial && wanted === index, style: 'station' });
    const { refill, timeDelta, orders } = window.GAME_RULES.preview(S, id);
    const info = detail(station, '', { class: 'station-info' });
    const preview = detail(info, '', { 'data-ga-preview': '', class: 'station-preview' });
    detail(preview, `${refill ? '↻ ' : ''}${signed(timeDelta)} ⏳︎`, { 'data-ga-delta': 'time', 'data-ga-value': timeDelta });
    if (orders) detail(preview, ' +1 ▤', { 'data-ga-delta': 'good', 'data-ga-value': orders });
    detail(info, '1/1', { class: 'move-limit', 'data-ga-limit': '1/1', 'aria-label': t('roomTurn') });
  }
  const wait = window.GAME_RULES.preview(S, 'wait');
  button('wait', `${t('waitRoom')} −${wait.cost}`, { x: layout.w - 65, y: layout.h - 45 },
    { object: false, style: 'idle' });
}

function box(c, P, x, y, w, d, z, h, sides) {
  const a = P(x, y, z + h), b = P(x + w, y, z + h), f = P(x + w, y + d, z + h), e = P(x, y + d, z + h);
  const lowF = P(x + w, y + d, z), lowE = P(x, y + d, z);
  poly(c, [b, f, lowF, P(x + w, y, z)], sides[2]);
  poly(c, [e, f, lowF, lowE], sides[1]);
  poly(c, [a, b, f, e], sides[0]);
  line(c, [a, b, f, e, a], sides[3] || sides[2], 1);
}

function worker(c, x, y, k, index, t, pose, P) {
  const stepping = pose === 'walk';
  const happy = pose === 'celebrate' || pose === 'react';
  const worried = pose === 'fail';
  const stride = stepping ? Math.sin(t * 17) : Math.sin(t * 4 + index) * .35;
  const rise = pose === 'celebrate' ? 8 + Math.abs(stride) * 9 : Math.abs(stride) * (stepping ? 5 : 2);
  const hand = happy ? -63 : worried ? -47 : pose === 'work' ? -35 - Math.sin(t * 17) * 9 : -24 - stride * 7;
  oval(c, x, y, 21 * k, 7 * k, P.ink + '38');
  c.save();
  c.translate(x, y - rise * k);
  c.scale(k, k);
  if (worried) c.rotate(-.14);
  const shirt = P.pack === 'template-default' ? art.clothes[index % art.clothes.length] :
    [P.accent, P.success, P.mid][index % 3];
  line(c, [[-7, -23], [-8 + stride * 7, -3]], P.ink, 9);
  line(c, [[7, -23], [9 - stride * 7, -2]], P.ink, 9);
  rect(c, -18, -49, 36, 29, shirt, 10);
  line(c, [[-11, -42], [-21, -24 + stride * 5]], shirt, 8);
  line(c, [[11, -42], [24, hand]], shirt, 8);
  oval(c, -21, -23 + stride * 5, 4, 4, '#edaf82');
  oval(c, 24, hand, 4, 4, '#edaf82');
  rect(c, -11, -41, 22, 20, P.surface, [2, 2, 7, 7]);
  oval(c, 0, -58, 19, 18, P.ink);
  oval(c, 1, -54, 16, 14, '#ffd8a7');
  if (index === 3 && art.headgear === 'cap') {
    oval(c, -4, -75, 15, 8, P.surface);
    oval(c, 7, -75, 11, 10, P.surface);
    rect(c, -16, -74, 32, 11, P.surface, 4);
  } else line(c, [[-14, -62], [-7, -69], [7, -69], [13, -62]], shirt, 6);
  oval(c, -5, -54, 1.8, 2.5, P.ink);
  oval(c, 6, -54, 1.8, 2.5, P.ink);
  const mouth = happy ? [[-4, -48], [1, -44], [6, -48]] : worried ? [[-4, -44], [1, -48], [6, -44]] : [[-1, -47], [4, -47]];
  line(c, mouth, '#a75551', 1.5);
  c.restore();
  const top = y - (82 + rise) * k;
  const height = (82 + rise) * k;
  return { x, y: top, height, state: pose, root: { x, y },
    bounds: { x: x - 25 * k, y: top, width: 50 * k, height: 82 * k },
    face: { x: x - 13 * k, y: y - (65 + rise) * k, width: 28 * k, height: 24 * k },
    contact: rise > 2 ? null : { point: { x: x + (9 - stride * 7) * k, y: y + (2.5 - rise) * k }, surface: { x: x + (9 - stride * 7) * k, y } },
  };
}

function prop(c, x, y, k, i, p, time) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const slot = art.props[i];
  if (slot === 'bicycle' || slot === 'rack') {
    if (slot === 'bicycle') {
      for (const a of [-34, 32]) {
        c.beginPath(); c.arc(a, -11, 22, 0, 7); c.strokeStyle = p.ink; c.lineWidth = 6; c.stroke();
        for (let s = 0; s < 8; s++) line(c, [[a, -11], [a + Math.cos(s * .785) * 19, -11 + Math.sin(s * .785) * 19]], p.mid);
      }
      line(c, [[-34, -11], [-20, -49], [8, -11], [-34, -11], [-7, -31], [32, -11], [18, -53], [30, -60]], p.accent, 6);
      line(c, [[-27, -48], [-10, -48]], p.ink, 7);
    } else {
      rect(c, -37, -33, 74, 34, p.mid, 5);
      for (let n = 0; n < 5; n++) line(c, [[-27 + n * 13, -26], [-27 + n * 13, -10]], p.surface, 5);
    }
  } else if (['screen', 'ink', 'print'].includes(slot)) {
    poly(c, [[-43, -2], [29, -12], [43, -39], [-23, -30]], p.ink);
    poly(c, [[-32, -6], [23, -14], [33, -34], [-19, -25]], slot === 'ink' ? p.accent : p.surface);
    for (let j = 0; j < 7; j++) line(c, [[-25 + j * 6, -13], [-13 + j * 6, -24]], p.mid, 2);
    line(c, [[-15, -23], [23, -28]], slot === 'print' ? p.success : p.danger, 6);
  } else if (slot === 'bowl') {
    oval(c, -1, 0, 43, 15, p.ink);
    oval(c, -1, -12, 42, 17, p.mid);
    oval(c, -1, -16, 37, 12, '#f9d887');
    for (let j = 0; j < 6; j++) oval(c, -27 + j * 11, -15 + Math.sin(j * 2) * 4, 6, 4, '#fff0bc');
    line(c, [[13, -12], [33, -55]], p.ink, 6);
  } else if (slot === 'oven') {
    rect(c, -45, -59, 89, 62, p.ink, 10);
    rect(c, -37, -48, 73, 39, p.danger, 9);
    rect(c, -31, -42, 62, 28, '#f3a84d', 8);
    for (let j = 0; j < 8; j++) oval(c, -24 + j * 7, -18, 3, 5 + Math.sin(time * 7 + j) * 3, '#ffe898');
    rect(c, -19, -55, 39, 4, p.surface, 2);
  } else {
    for (let j = 0; j < 3; j++) {
      rect(c, -39 + j * 14, -22 - j * 7, 47, 23, '#d49051', 2);
      line(c, [[-34 + j * 14, -14 - j * 7], [-2 + j * 14, -14 - j * 7]], p.surface, 2);
    }
  }
  c.restore();
}

function shelf(c, P, k, center, p, variation) {
  const [x, y] = P(center, -186, 87);
  const a = k * 105;
  line(c, [[x - a / 2, y], [x + a / 2, y + 6 * k]], p.night, 8 * k);
  for (let i = 0; i < 5; i++) {
    const bx = x - a * .41 + i * a * .20;
    const height = k * (15 + (i + variation) % 3 * 5);
    rect(c, bx, y - height, 13 * k, height, i % 2 ? p.accent : p.ground, 2 * k);
    rect(c, bx + 2 * k, y - height + 5 * k, 9 * k, 4 * k, p.surface, k);
  }
}
let speak;
let lastEffect, crewX, crewStart;

export function paint(c, { S, layout, p, time, motion, effect, age, status }) {
  const r = room(layout, status), { P, scale: k, w, h } = r;
  backdrop(c, w, h, p.sky, p.mid);
  const textured = p.pack === 'textured-wash';
  for (let i = 0; i < (textured ? 310 : 120); i++) {
    const x = seeded(i) * w, y = seeded(i + 330) * h;
    oval(c, x, y, textured ? 3 + (i % 9) * 2 : 1.1, textured ? 2 + i % 5 : 1.1, p.ink + (textured ? '13' : '25'));
  }
  const pavement = [[0, h * .68], [w * .52, h * .54], [w, h * .63], [w, h * .91], [w * .32, h * .85], [0, h * .94]];
  poly(c, pavement, p.ink + '18');
  line(c, pavement.slice(0, 3), p.surface + '68', 2);
  line(c, pavement.slice(3), p.surface + '68', 2);
  const deck = [[-310, -196], [298, -196], [298, 188], [-310, 188]];
  const wall = p.pack === 'template-default' ? art.wall : p.ground;
  for (let i = 0; i < 24; i++) {
    const angle = .09 * i - 1;
    const x = r.cx + Math.cos(angle) * 590 * k, y = r.cy + Math.sin(angle) * 295 * k;
    oval(c, x, y, (10 + i % 4 * 5) * k, (3 + i % 3) * k, p.night + '35');
  }
  const tint = status === 'lost' ? p.danger : p.ground;
  poly(c, deck.map(([x, y]) => P(x, y + 28, -49)), p.ink + '45');
  box(c, P, -306, -190, 609, 380, -32, 32, [tint, p.night, p.ink, p.ink]);
  for (let a = 0; a < 11; a++) for (let b = 0; b < 8; b++) {
    const x = -305 + a * 55, y = -189 + b * 47;
    poly(c, [P(x, y), P(x + 54, y), P(x + 54, y + 46), P(x, y + 46)],
      (a + b) % 2 ? p.surface + '24' : p.ink + '16');
  }
  poly(c, [P(-306, -190), P(303, -190), P(303, -190, 183), P(-306, -190, 183)], wall, p.night, 2);
  poly(c, [P(-306, -190), P(-306, 109), P(-306, 109, 103), P(-306, -190, 183)], p.mid, p.ink, 2);
  for (let i = 12; i < 160; i += 21) line(c, [P(-305, -190, i), P(303, -190, i)], p.ink + '25');
  for (const x of [-258, -63, 131]) {
    const corners = [P(x, -190, 57), P(x + 147, -190, 57), P(x + 147, -190, 152), P(x, -190, 152)];
    poly(c, corners, p.ink);
    poly(c, [P(x + 7, -190, 64), P(x + 140, -190, 64), P(x + 140, -190, 145), P(x + 7, -190, 145)],
      p.surface);
    for (const bx of [38, 92]) line(c, [P(x + bx, -190, 62), P(x + bx, -190, 148)], p.mid, k * 5);
    line(c, [P(x, -190, 108), P(x + 146, -190, 108)], p.mid, k * 5);
    poly(c, [P(x + 9, -189, 132), P(x + 82, -189, 145), P(x + 137, -189, 98), P(x + 137, -189, 73)], '#fff8d55a');
  }
  for (const [slot, x] of [-188, 4, 203].entries()) {
    shelf(c, P, k, x, p, slot);
    const [wx, wy] = P(x - 5, -163, 172);
    line(c, [[wx, wy - 18 * k], [wx, wy + 12 * k]], p.ink, 3 * k);
    poly(c, [[wx - 17 * k, wy + 14 * k], [wx - 8 * k, wy + 2 * k],
      [wx + 8 * k, wy + 2 * k], [wx + 19 * k, wy + 14 * k]], p.mid, p.ink, k);
    oval(c, wx, wy + 14 * k, 18 * k, 5 * k, p.surface);
  }
  const entry = [[-306, 54], [-234, 54], [-234, 162], [-306, 162]].map(([x, y]) => P(x, y, 1));
  poly(c, entry, p.accent, p.ink, k * 2);
  for (let i = 0; i < 5; i++) {
    const y = 74 + i * 13;
    line(c, [P(-300, y, 2), P(-239, y, 2)], p.surface + '85', k);
  }
  const reacting = effect && age < 1020;
  const guests = spread.map((i) => {
    const leaving = reacting && S.notice === 'ticketDone' && !effect.newRound && i === S.guest - 1;
    // A won shift ends with the whole last round back at the counter, parcels in hand.
    if (i < S.guest && !leaving && status !== 'won') return null;
    const entering = reacting && effect.newRound && status === 'playing';
    const u = entering ? Math.max(0, Math.min(1, age / 1000 - i * .04)) : 1;
    const exit = leaving ? Math.min(Math.max(0, age / 950), 1) : 0;
    const [x, y] = P(sx[i] - (1 - u) * 28 - exit * 86, -89 - i * 12 + exit * 97);
    const xx = x + (motion ? Math.sin(time * 2 + i) * 5 * k : 0);
    const pose = status === 'won' ? 'react' : status === 'lost' ? 'fail' : leaving ? 'celebrate' : entering ? 'walk'
      : reacting && i === S.guest ? (effect.good ? 'react' : 'fail') : 'idle';
    if (i === S.guest && status === 'playing') {
      oval(c, xx, y, 33 * k, 12 * k, p.accent);
      oval(c, xx, y, 29 * k, 9 * k, p.surface);
    }
    const actor = worker(c, xx, y, k * 1.36, i, time, pose, p);
    if (leaving || status === 'won') rect(c, xx + 15 * k, y - 31 * k, 16 * k, 20 * k, p.ground, k);
    return { ...actor, id: 'guest-' + i, role: 'npc' };
  }).filter(Boolean);
  const dest = Number(effect?.id.at(-1));
  // Between shifts of work the baker waits in the gap between the mixing bowl and the oven.
  const idleX = -122 + Math.sin(time * 2) * 16;
  if (effect !== lastEffect) {
    crewStart = crewX ?? idleX;
    lastEffect = effect;
  }
  const working = Number.isInteger(dest) && dest < 3;
  const active = reacting && working;
  // The walk takes longer across the room, so a far station is a few steady strides, never a hop.
  const goal = working ? sx[dest] : crewStart ?? idleX;
  const stride = 160 + Math.abs(goal - (crewStart ?? goal)) * 1.1;
  const walk = Math.min(1, Math.max(0, age / stride));
  crewX = effect && motion ? crewStart + (goal - crewStart) * walk * walk * (3 - 2 * walk) : idleX;
  const [ax, ay] = P(crewX, 12);
  const pose = status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : !reacting ? 'idle'
    : age < stride ? 'walk' : !effect.good ? 'fail' : S.notice === 'ticketDone' ? 'celebrate'
      : age < stride + 420 ? 'work' : 'react';
  const crew = worker(c, ax, ay, k * 1.56, 3, time, pose, p);
  const wanted = status === 'playing' ? S.queue[S.guest][S.part] : -1;
  for (let i = 0; i < 3; i++) {
    const x = sx[i], y = sy[i];
    box(c, P, x - 65, y, 131, 84, 0, 47, [p.surface, p.accent, p.ink, p.ink]);
    line(c, [P(x - 53, y + 84, 23), P(x + 52, y + 84, 23)], i === wanted ? p.surface : p.surface + '66', (i === wanted ? 7 : 3) * k);
    prop(c, ...P(x, y + 34, 48), k, i, p, time);
    const [cx, cy] = P(x + 50, y + 46, 48);
    for (let j = 0; j < 3; j++) {
      rect(c, cx - j * 3 * k, cy - (9 + j * 5) * k, 17 * k, 5 * k, j % 2 ? p.ground : p.surface, 2 * k);
      line(c, [[cx - j * 3 * k, cy - (6 + j * 5) * k], [cx + (15 - j * 3) * k, cy - (6 + j * 5) * k]], p.ink, k);
    }
    const [ex, ey] = P(x - 44, y + 69, 48);
    rect(c, ex - 8 * k, ey - 9 * k, 20 * k, 10 * k, p.mid, 2 * k);
    line(c, [[ex - 6 * k, ey - 7 * k], [ex + 8 * k, ey - 7 * k]], p.surface, k);
  }
  if (S.notice === 'ticketDone' && age < 980) {
    const [qx, qy] = P(sx[effect?.newRound ? 2 : Math.max(0, S.guest - 1)], -78, 58);
    const flight = Math.sin(Math.PI * Math.min(1, age / 880)) * 62 * k;
    rect(c, qx - 18 * k, qy - flight, 36 * k, 25 * k, p.ground, 4 * k);
    line(c, [[qx - 13 * k, qy + 6 * k - flight], [qx + 13 * k, qy + 6 * k - flight]], p.surface, 3 * k);
    sparks(c, qx, qy - flight, age, p.surface, k);
  }
  const mark = /^station-[0-2]$/.test(S.last) ? Number(S.last.at(-1)) : -1;
  if (mark >= 0) {
    const [x, y] = P(sx[mark] + 42, sy[mark] + 10, 101);
    oval(c, x, y, 12 * k, 12 * k, S.ok ? p.success : p.danger);
    const stroke = S.ok ? [[x - 5 * k, y], [x - k, y + 4 * k], [x + 6 * k, y - 5 * k]] :
      [[x - 5 * k, y], [x + 5 * k, y]];
    line(c, stroke, p.surface, 2.4 * k);
  }
  if (active) {
    const [fx, fy] = P(sx[dest], sy[dest] + 35, 92);
    sparks(c, fx, fy, age, effect.good ? '#fff3ad' : p.danger, k);
  }
  for (let i = 0; i < 12; i++) {
    const drift = motion ? (time * 20 + i * 29) % 300 : i * 25;
    oval(c, r.cx + (seeded(i + 20) - .5) * 275 * k, r.cy - (164 + drift) * k, (2 + i % 3) * k, (2 + i % 3) * k, p.surface + 'a0');
  }
  if (status === 'won') {
    const colours = [p.surface, p.accent, p.success];
    for (let i = 0; i < 38; i++) {
      const fall = (seeded(i + 980) * 260 + time * (38 + i % 8)) % 260;
      const x = r.cx + (seeded(i + 640) - .5) * 510 * k + Math.sin(time * 2 + i) * 10 * k;
      const y = r.cy + (fall - 220) * k;
      rect(c, x, y, (6 + i % 4) * k, (7 + i % 5) * k, colours[i % 3], 1);
    }
  }
  latest = {
    depth: Object.fromEntries([['origin', P(0, 0)], ['across', P(22, 0)], ['away', P(0, 22)], ['raised', P(0, 0, 22)]]
      .map(([id, [x, y]]) => [id, { x, y }])),
    actors: [{ ...crew, id: 'crew', role: 'player' }, ...guests].map((actor) => ({
      ...actor, revision: S.turn, action: reacting && actor.state !== 'idle' ? effect.id : null,
    })),
  };
  latest.depth.mode = 'isometric';
  stage = {
    scene: art.props.join('/'),
    subjects: [
      ...latest.actors.map(({ id, bounds, face, root, height, contact }) =>
        ({ id, kind: 'actor', layer: c.canvas, bounds, face, root, height, contact })),
      ...spread.map((i) => {
        const [x, y] = P(sx[i], sy[i] + 34, 48);
        return { id: 'station-' + i, kind: 'target', layer: c.canvas,
          bounds: { x: x - 50 * k, y: y - 45 * k, width: 100 * k, height: 45 * k } };
      }),
    ],
  };
  speak?.({ S, time, age, width: w, actors: latest.actors, palette: p, status });
}
let latest, stage;
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;
