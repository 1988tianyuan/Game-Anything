import { line, oval, poly, rect, seeded, sparks } from './draw.js';
import art from './art-settings.js';

const K = window.GAME_RULES;
const { sheet } = K;
const byLane = { left: -1, center: 0, right: 1 };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const ease = (t) => 1 - (1 - t) ** 2;
const shades = new Map();
function blend(a, b, t) {
  const key = a + b + t;
  if (!shades.has(key)) {
    const channel = (color, i) => parseInt(color.slice(i, i + 2), 16);
    const rgb = [1, 3, 5].map((i) => Math.round(mix(channel(a, i), channel(b, i), t)));
    shades.set(key, 'rgb(' + rgb.join(',') + ')');
  }
  return shades.get(key);
}

export function geometry(w, h, dpr) {
  const phone = w < 700;
  const tight = h < 690;
  const rinkWidth = phone ? Math.min(w * .91, 430) : Math.min(w * .50, h * .78, 660);
  const cx = w * (phone ? .5 : .59);
  const top = phone ? (tight ? Math.max(158, h * .31) : h * .277) : Math.max(76, h * .102);
  const floor = h - (phone ? 126 : 92);
  const sx = rinkWidth / (sheet.side * 2);
  const sy = Math.max(120, floor - top) / 1065;
  const P = (x, y) => [cx + sx * x, top + (232 - y) * sy];
  const spread = phone ? rinkWidth * .32 : 154;
  return { w, h, dpr, phone, rinkWidth, cx, top, floor, sx, sy, P, spread,
    pixel: art.pack === 'cozy-pixel', comic: art.pack === 'bold-comic',
    buttonWidth: phone ? Math.min(96, spread - 14) : 126 };
}

// Moves sit on the delivery end of the sheet: the lane a rock leaves from is where the button stands.
export function controls(S, action, r) {
  const { id } = action;
  if (S.mode === 'measure') {
    return { x: r.cx, y: r.h - 70, w: r.phone ? 172 : 204, style: 'advance', mark: 'forward', label: 'waitMeasure', object: true };
  }
  if (S.mode === 'brush') {
    const lane = id === 'wait' ? -1 : id === 'sweep' ? 0 : 1;
    return { x: r.cx + lane * r.spread, y: r.floor, w: r.buttonWidth, style: 'brush',
      mark: ['coast', 'broom', 'hard'][lane + 1], label: ['waitBrush', 'sweep', 'hardShort'][lane + 1], object: true };
  }
  if (id === 'wait') {
    return { x: r.phone ? r.cx : r.w - 75, y: r.h - (r.phone ? 27 : 42), style: 'pass', label: 'waitAim' };
  }
  const lane = byLane[id.split('-')[1]];
  const draw = action.type === 'draw';
  return { x: r.cx + r.spread * lane, y: r.floor + (draw ? -16 : 40), w: r.buttonWidth,
    style: 'shot ' + action.type, mark: draw ? 'draw-icon' : 'hit-icon', label: draw ? 'drawShort' : 'hitShort',
    impact: draw ? 'low' : 'high', object: true };
}

export function annotate(S, r, label) {
  if (S.mode === 'aim' && S.turn > 0) {
    const key = S.ice.speed < -50 ? 'roadShort' : S.ice.speed > 0 ? 'roadLong' : 'roadEven';
    const [x, y] = r.P(0, sheet.hog);
    label(key, 'ice-sign annotation', r.phone ? { x: r.cx - r.rinkWidth / 2 + 46, y: r.floor - 66 }
      : { x: r.cx - r.rinkWidth / 2 - 70, y });
  }
  const [x, y] = r.P(0, sheet.hog);
  if (!r.phone) label('hog', 'hog-sign annotation', { x: x + r.rinkWidth / 2 + 52, y });
}

// Feedback sits at the object acted on: the club rock that just stopped, or the house after a count.
export function noticeAnchor(S, r) {
  if (S.mode === 'brush') return null;
  const house = () => { const [x, y] = r.P(0, -sheet.house - 20); return { x, y: y + 6 }; };
  if (S.mode === 'measure' || S.notice === 'newEnd') return house();
  const shot = S.lastShots.find(({ rock }) => rock.team === 0);
  if (!shot) return house();
  const [x, y] = r.P(...shot.path.at(-1));
  return { x, y: y + 22 };
}

function pebble(c, r, p, x, y) {
  const snow = blend(p.surface, p.onAccent, .72);
  rect(c, x - 4, y - 3, 8, 5, snow);
  rect(c, x - 2, y - 6, 4, 8, snow);
}

function bleachers(c, r, p) {
  const { w, h, cx, rinkWidth: rw } = r;
  if (art.venue === 'rec-hall') {
    rect(c, 0, 0, w, h, p.sky);
    poly(c, [[0,h*.55],[w,h*.25],[w,h],[0,h]], p.ground);
    poly(c, [[w*.02,h],[w*.42,h*.13],[w*.49,h*.15],[w*.25,h]], blend(p.ground, p.accent, .66));
    poly(c, [[w,h],[w*.96,h*.4],[w*.8,h*.26],[w*.92,h]], p.mid);
    for (let i = 0; i < 335; i++) {
      const col = i % 24, row = Math.floor(i / 24);
      const x = w * .79 + col * 12 + row * 3, y = h * .17 + row * 13 + col * 3;
      oval(c, x, y, 2.5, 2.5, blend(p.ground, p.ink, .36));
    }
    for (let i = 0; i < 10; i++) {
      const yy = h * .29 + 32 * i;
      line(c, [[0, yy + 30], [cx - rw * .46, yy]], blend(p.accent, p.ink, .35), 2);
      line(c, [[cx + rw * .47, yy], [w, yy + 22]], p.night, 2);
    }
  } else if (art.venue === 'cedar-lodge') {
    rect(c, 0, 0, w, h, p.sky);
    rect(c, 0, h * .37, w, h * .63, blend(p.ground, p.ink, .43));
    for (let k = 0; k < 12; k++) {
      const y = Math.round(h * .31 / 8) * 8 + k * 34;
      rect(c, 0, y, w, 5, p.night);
      rect(c, 0, y + 5, w, 3, p.mid);
    }
    for (let i = 0; i < 19; i++) {
      const x = Math.round((i * w / 18 + 9) / 6) * 6;
      const y = r.top * (.84 + seeded(i + 43) * .34);
      rect(c, x - 4, y, 8, 52, p.night);
      for (let j = 0; j < 5; j++) {
        const width = 12 + j * 9;
        rect(c, x - width / 2, y + j * 8, width, 7, j % 2 ? p.success : blend(p.success, p.ink, .3));
      }
    }
    for (let i = 0; i < 85; i++) pebble(c, r, p, seeded(i + 917) * w, h * (.3 + seeded(i + 658) * .66));
  } else {
    rect(c, 0, 0, w, h, p.sky);
    const sky = blend(p.sky, p.mid, .28);
    const glass = blend(sky, p.surface, .46);
    for (let i = -1; i < 9; i++) {
      const x = w * i * .14;
      poly(c, [[x-w*.11,0],[x+w*.02,0],[x+w*.27,h*.37],[x+w*.12,h*.37]], i % 2 ? sky : glass);
      line(c, [[x+w*.02,0],[x+w*.27,h*.37]], blend(p.ink, p.mid, .64), 2);
    }
    poly(c, [[0,h*.35],[w*.55,h*.24],[w,h*.38],[w,h],[0,h]], p.ground);
    for (let i = 0; i < 9; i++) {
      const x = i % 2 ? w * (.84 + seeded(i + 9) * .11) : w * (.03 + seeded(i + 9) * .18);
      const y = h * (.40 + i * .056);
      oval(c, x, y, 33, 12, blend(p.success, p.ground, .42));
      oval(c, x + 11, y - 13, 15, 27, p.success);
      oval(c, x - 11, y - 9, 12, 19, p.accent);
      rect(c, x - 19, y + 3, 38, 21, p.mid, 5);
    }
  }
}

let plate, plateLayout;
function staticStage(r, p) {
  const { P, w, h, sx, sy } = r;
  const plate = document.createElement('canvas');
  plate.width = Math.round(w * r.dpr);
  plate.height = Math.round(h * r.dpr);
  const c = plate.getContext('2d', { alpha: false });
  c.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  bleachers(c, r, p);
  const [left, top] = P(-sheet.side, 232), right = P(sheet.side, 232)[0];
  const depth = r.floor - top + 37;
  const ice = r.comic ? blend(p.surface, p.onAccent, .67) : blend(p.onAccent, p.mid, .11);
  const iceTint = r.comic ? blend(p.ground, p.onAccent, .73) : blend(p.mid, p.onAccent, .58);
  const outline = r.comic ? 5 : r.pixel ? 4 : 1.5;
  poly(c, [[left-9,top+7],[right+10,top+7],[right+25,top+depth+17],[left-19,top+depth+17]], p.night);
  rect(c, left, top, right - left, depth, ice);
  for (let i = 0; i < 7; i++) {
    const x = left + (right - left) * i / 7;
    const width = (right - left) / 7;
    if (i % 2 === 1) rect(c, x, top, width, depth, blend(p.mid, p.onAccent, r.comic ? .82 : .90));
    for (let j = 0; j < 8; j++) {
      const x0 = x + width * seeded(i * 8 + j + 739);
      const y0 = top + (depth - 56) * seeded(i * 8 + j + 58);
      line(c, [[x0,y0], [x0 + (r.pixel ? 9 : 15),y0 - (r.pixel ? 0 : 8)]], iceTint, r.pixel ? 2 : 1);
    }
  }
  const [hx, hy] = P(0, 0);
  const rings = [[183, r.comic ? p.accent : p.mid], [122, p.onAccent],
    [61, r.comic ? p.sky : p.accent], [15, p.onAccent]];
  for (const [radius, color] of rings) {
    if (r.pixel) {
      const n = 30;
      const edge = Array.from({ length: n }, (_, i) => {
        const a = i / n * Math.PI * 2;
        return [Math.round((hx + Math.cos(a) * radius * sx) / 4) * 4, Math.round((hy + Math.sin(a) * radius * sy) / 4) * 4];
      });
      poly(c, edge, color);
    } else {
      oval(c, hx, hy, radius * sx + outline / 2, radius * sy + outline / 2, r.comic ? p.ink : iceTint);
      oval(c, hx, hy, radius * sx, radius * sy, color);
    }
  }
  line(c, [P(0, 232), P(0, -787)], blend(p.ink, p.onAccent, .30), 1.2);
  line(c, [P(-sheet.side, 0), P(sheet.side, 0)], blend(p.ink, p.onAccent, .35), 1);
  line(c, [P(-sheet.side, sheet.back), P(sheet.side, sheet.back)], p.mid, 2);
  line(c, [P(-sheet.side, sheet.hog), P(sheet.side, sheet.hog)], p.accent, r.comic ? 5 : 3);
  for (let i = 0; i < 2; i++) {
    const x = i ? right - 8 : left;
    rect(c, x, top, 8, depth, r.comic ? p.ink : p.mid);
    rect(c, x + 1, top + 7, 4, depth - 14, p.ground);
  }
  return plate;
}

// Poses: idle (set in the hack), work (sliding or calling the sweep), walk, react, celebrate, fail.
function athlete(c, x, foot, scale, team, p, r, clock, reach = 0, pose = 'idle') {
  const jersey = team === 0 ? p.accent : r.comic || r.pixel ? p.success : p.danger;
  const lit = blend(p.surface, p.onAccent, .45);
  const limb = r.comic ? 8 : r.pixel ? 7 : 6;
  const beat = r.pixel ? Math.floor(clock * 8) / 8 : clock;
  const move = Math.sin(beat * 4 + team) * 2 + reach * 7;
  const sink = pose === 'fail' ? 7 : pose === 'work' ? 5 : 0;
  const stride = pose === 'walk' ? Math.sin(beat * 9) * 7 : 0;
  c.save();
  c.translate(x, foot);
  c.scale(scale, scale);
  oval(c, 1, 5, 22, 6, blend(p.mid, p.surface, .28));
  if (r.pixel) {
    rect(c, -20 - stride, -3, 17, 7, p.ink);
    rect(c, 9 + stride, -4, 18, 8, p.ink);
    rect(c, -14, -21, 11, 20, p.night);
    rect(c, 8, -22, 11, 20, p.night);
    rect(c, -17, -48 + sink, 35, 30, jersey);
    rect(c, -17, -36 + sink, 35, 4, lit);
    rect(c, -10, -64 + sink * 1.4, 21, 17, p.surface);
    rect(c, -14, -70 + sink * 1.4, 29, 8, p.ink);
    if (pose === 'celebrate') rect(c, 13, -76, 7, 30, jersey);
    else rect(c, 13, -44 + sink, 14, 7, jersey);
  } else {
    line(c, [[-6,-23],[-10 - stride,-9],[-19 - stride,1]], p.night, limb + 1);
    line(c, [[8,-24],[12 + stride,-8],[22 + stride,0]], p.night, limb + 1);
    line(c, [[-23 - stride,1],[-13 - stride,1]], p.ink, limb);
    line(c, [[16 + stride,1],[29 + stride,1]], p.ink, limb);
    c.translate(0, sink);
    poly(c, [[-19,-43],[-12,-56],[4,-55],[19,-47],[15,-22 - sink],[-14,-22 - sink]], jersey, r.comic ? p.ink : null, 2.5);
    line(c, [[-14,-36],[-6,-37],[12,-35]], lit, 3);
    if (pose === 'celebrate') {
      line(c, [[-15,-45],[-23,-62],[-19,-79 + move]], jersey, limb);
      line(c, [[13,-45],[22,-64],[18,-80 - move]], jersey, limb);
    } else if (pose === 'react') {
      line(c, [[-15,-45],[-25,-55],[-12,-66]], jersey, limb);
      line(c, [[13,-45],[23,-31+move],[31,-38+move]], jersey, limb);
    } else {
      line(c, [[-15,-45],[-19,-29],[-10,-23]], jersey, limb);
      line(c, [[13,-45],[23,-31+move],[31,-38+move]], jersey, limb);
    }
    const nod = pose === 'fail' ? 6 : 0;
    oval(c, -1 + nod * .4, -60 + nod, 11, 13, p.ink);
    oval(c, 2 + nod * .4, -60 + nod, 9, 10, p.surface);
    poly(c, [[-13,-65 + nod],[-5,-75 + nod],[9,-71 + nod],[13,-63 + nod],[1,-63 + nod]], p.night);
    oval(c, 7 + nod * .4, -60 + nod * 1.3, 1.4, 1.4, p.ink);
    if (pose === 'celebrate') line(c, [[3,-55],[6,-53],[9,-55]], p.ink, 1.6);
    if (pose === 'fail') line(c, [[3,-50],[9,-51]], p.ink, 1.6);
  }
  if (pose === 'celebrate') {
    line(c, [[14,-80 - move],[24,-120 - move]], p.ink, r.pixel ? 4 : 3);
    line(c, [[17,-121 - move],[31,-119 - move]], jersey, 5);
  } else if (pose === 'fail') {
    line(c, [[30,-34],[40,-1]], p.ink, r.pixel ? 4 : 3);
    line(c, [[33,-1],[47,-1]], jersey, 5);
  } else {
    line(c, [[33,-61+move],[31,-11],[24,-1]], p.ink, r.pixel ? 4 : 3);
    line(c, [[17,-1],[31,-1]], jersey, 5);
  }
  c.restore();
}

function pennants(c, r, p, time) {
  const phase = r.pixel ? Math.floor(time * 8) / 8 : time;
  const width = r.phone ? 24 : 59;
  const height = r.phone ? 39 : 63;
  const reach = r.phone ? 11 : 22;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const [x, y] = r.P(side * sheet.side, -94 - row * 235);
      const left = x + (r.phone ? -side * 20 : side * (row % 2 ? 54 : 87));
      const wave = phase * 6 + row * 2 + side * 1.4;
      const bend = Math.sin(wave) * reach;
      const drop = Math.cos(wave + .8) * reach * .55;
      const tipX = left + side * (width + bend);
      const ink = (row + (side === 1 ? 1 : 0)) % 2 ? p.accent : p.mid;
      line(c, [[left,y - 6],[left,y + height + 10]], p.ink, 3);
      poly(c, [[left,y],[tipX,y+10+drop],[left+side*width*.83,y+height+drop],
        [left+side*width*.44,y+height*.77],[left,y+height]], ink, r.comic ? p.ink : null, 2);
      line(c, [[left+side*3,y+7],[mix(left,tipX,.63),y+13+drop*.7]], p.onAccent, 2);
    }
  }
}

function crowd(c, r, p, time) {
  const { P, w, phone } = r;
  const scale = phone ? .53 : .76;
  for (let i = 0; i < (phone ? 4 : 8); i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const pos = i >> 1;
    const [rail, y] = P(side * sheet.side, -65 - pos * 150);
    const gap = (phone ? 11 : 45) + (pos % 2) * 18;
    const x = clamp(rail + side * gap, -2, w + 4);
    if (phone && pos > 0) continue;
    const period = r.pixel ? Math.floor(time * 8) / 8 : time;
    const stride = Math.sin(period * 5 + i * .9);
    athlete(c, x + stride * (phone ? 5 : 10), y + Math.abs(stride) * 4,
      scale + (pos % 3) * .06, i % 2, p, r, time + i * .43);
  }
}

function stone(c, r, p, rock, mark = false, alpha = 1) {
  const [x, y] = r.P(rock.x, rock.y);
  const rx = Math.max(8, sheet.rock * r.sx);
  const ry = Math.max(5, sheet.rock * r.sy);
  const fill = rock.team === 0 ? p.accent : r.comic || r.pixel ? p.success : p.danger;
  const light = p.onAccent;
  c.save();
  c.globalAlpha = alpha;
  if (mark) oval(c, x, y + 1, rx + 7, ry + 7, p.sky);
  if (r.pixel) {
    rect(c, x-rx, y-ry+3, rx*2, ry*2+2, p.ink);
    rect(c, x-rx+3, y-ry-1, rx*2-6, ry*2+5, fill);
    rect(c, x-rx+4, y+ry+2, rx*2-8, 3, p.mid);
  } else {
    oval(c, x + 2, y + 4, rx + 1.4, ry + 2.4, blend(p.mid, p.ink, .24));
    oval(c, x, y, rx + 1, ry + 2, p.ink);
    oval(c, x, y - 2, rx - .5, ry, fill);
  }
  if (rock.team === 0) line(c, [[x - rx * .42,y - 1],[x + rx * .42,y - 1]], light, 2.4);
  else oval(c, x, y - 1, 2.8, 2.8, light);
  c.restore();
}

export const DELIVER_MS = 1000;
export const SHOT_MS = 450;
const BEAT_MS = 600;
const RETURN_MS = 500;
// The rock waits a little up the sheet from the hack so the lane buttons never cover it, and the
// slide ends before the hog line, where the rules require the release.
const HACK = sheet.hack + 70;
const SLIDE = 65;
const HOME = { x: 36, y: HACK + 17 };
const behind = (rock) => ({ x: rock.x + 36, y: rock.y + 17 });
const rivalInk = (r, p) => r.comic || r.pixel ? p.success : p.danger;

// Where the rock leaves the thrower's hand for the selected line, before any sweeping.
function release(S) {
  const { x, bend } = K.destination(S.ice, S.selected, 0);
  return { x: x - bend, y: HACK + SLIDE, team: 0 };
}

export const shotTime = (S, effect) => effect ? SHOT_MS * S.lastShots.length : 0;

// The club thrower is the acting character. Their place on the sheet is continuous within an end:
// set in the hack, slide out with the rock, call the sweep at release, then walk back.
let witness = { at: { ...HOME } };
export const throwerAt = () => ({ ...witness.at });
function thrower(S, effect, age, status) {
  const shots = shotTime(S, effect);
  const start = effect?.start ?? HOME;
  if (S.mode === 'brush') {
    const end = behind(release(S));
    const u = effect?.from === 'aim' ? ease(clamp(age / DELIVER_MS, 0, 1)) : 1;
    return { at: { x: mix(start.x, end.x, u), y: mix(start.y, end.y, u) }, pose: 'work' };
  }
  if (!effect) return { at: { ...HOME }, pose: status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : 'idle' };
  if (status !== 'playing') {
    return { at: start, pose: age < shots ? 'work' : status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : 'react' };
  }
  const hold = shots + (effect.from === 'measure' ? 0 : BEAT_MS);
  const u = ease(clamp((age - hold) / RETURN_MS, 0, 1));
  const at = { x: mix(start.x, HOME.x, u), y: mix(start.y, HOME.y, u) };
  if (effect.from === 'measure') return { at, pose: age < BEAT_MS ? 'walk' : 'idle' };
  if (effect.from === 'aim') return { at, pose: age < hold ? 'react' : 'idle' };
  const pose = age < shots ? 'work' : age < hold ? (S.ok ? 'celebrate' : 'react') : u < 1 ? 'walk' : 'idle';
  return { at, pose };
}

function showDelivery(c, r, p, S, time, age, effect) {
  const end = release(S);
  const u = effect?.from === 'aim' ? ease(clamp(age / DELIVER_MS, 0, 1)) : 1;
  const lead = { x: mix(0, end.x, u), y: mix(HACK, end.y, u), team: 0 };
  // Where the rock would stop with each sweep level still affordable: coast, sweep, hard sweep.
  const levels = [0, 1, 2].filter((cost) => cost <= S.energy);
  const reveal = clamp((u - .15) / .85, 0, 1);
  for (const cost of levels) {
    const stop = K.destination(S.ice, S.selected, cost);
    const to = r.P(stop.x, stop.y);
    const from = r.P(end.x, end.y);
    const mid = r.P(mix(end.x, stop.x, .25), (stop.y + end.y) / 2);
    c.save();
    c.globalAlpha = reveal * (cost ? .85 : 1);
    c.setLineDash([7, 8]);
    if (!cost) line(c, [from, mid, to], p.mid, 2);
    c.setLineDash([]);
    oval(c, ...to, 13 - cost * 2, 7 - cost, cost ? p.accent : p.mid);
    oval(c, ...to, 9 - cost * 2, 4.5 - cost, p.onAccent);
    c.restore();
  }
  stone(c, r, p, lead);
}

function pathAt(path, u) {
  const i = Math.min(path.length - 2, Math.floor(u * (path.length - 1)));
  const t = u * (path.length - 1) - i;
  return [mix(path[i][0], path[i + 1][0], t), mix(path[i][1], path[i + 1][1], t)];
}

function animateShots(c, r, p, S, effect, age, time) {
  const startsRound = S.rivalThrows === 1 && !S.throws && effect.id === 'wait';
  const index = Math.floor(age / SHOT_MS);
  const shot = S.lastShots[index];
  if (!shot || startsRound && index > 0) return false;
  const previous = index === 0 ? startsRound ? S.fixture.setup.map(([team,x,y], i) =>
    ({ team, x: x * S.fixture.mirror, y, id: i + 1 })) : effect.before : S.lastShots[index - 1].after;
  const local = age % SHOT_MS;
  const u = ease(clamp(local / (SHOT_MS * .72), 0, 1));
  const settle = clamp((local - SHOT_MS * .7) / (SHOT_MS * .3), 0, 1);
  const rockId = shot.rock.id;
  const old = previous.filter((rock) => rock.id !== rockId);
  for (const rock of old) {
    const after = shot.after.find(({ id }) => id === rock.id);
    if (!settle || !after) stone(c, r, p, rock, false, after ? 1 : 1 - settle);
    else stone(c, r, p, { ...rock, x: mix(rock.x, after.x, settle), y: mix(rock.y, after.y, settle) });
  }
  // Shots leave from the release point, just short of the hog line.
  const path = shot.path.map((point, i) => i ? point : [point[0], Math.max(point[1], HACK + SLIDE)]);
  const [x, y] = pathAt(path, u);
  const landing = shot.after.some(({ id }) => id === rockId);
  stone(c, r, p, { ...shot.rock, x, y }, false, landing ? 1 : 1 - settle);
  const [nodeX, nodeY] = r.P(x, y);
  line(c, [[nodeX,nodeY+6],[nodeX,nodeY+18],[nodeX+(shot.rock.team === 0 ? -5 : 5),nodeY+32]], p.mid, 1.6);
  const swept = shot.rock.team === 0 && ['sweep', 'sweep-hard'].includes(effect.id);
  if (swept && u < .95) {
    const scale = r.phone ? .55 : .78;
    athlete(c, nodeX - (r.phone ? 26 : 40), nodeY + 16, scale, 0, p, r, time * (effect.id === 'sweep-hard' ? 2 : 1.4), 1, 'work');
    if (effect.id === 'sweep-hard') athlete(c, nodeX + (r.phone ? 26 : 40), nodeY + 16, scale, 0, p, r, time * 2 + .5, 1, 'work');
  }
  if (shot.touched && settle > 0) {
    const hit = r.P(...shot.touched);
    sparks(c, ...hit, settle * 790, p.accent, .32);
    if (r.comic) poly(c, [[hit[0]-11,hit[1]+4],[hit[0]-4,hit[1]-11],
      [hit[0]+4,hit[1]-5],[hit[0]+12,hit[1]-9],[hit[0]+8,hit[1]+7]], p.surface, p.ink, 2);
  }
  return true;
}

// The final count in the winners' colours: banners down both stands, bunting over the sheet, confetti.
function finale(c, r, p, status, time) {
  const color = status === 'won' ? p.accent : status === 'lost' ? rivalInk(r, p) : p.mid;
  const trim = status === 'draw' ? p.surface : p.onAccent;
  const { w, h, top } = r;
  const wide = r.phone ? w * .11 : w * .15;
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : w;
    const inner = x0 - side * wide;
    const sway = Math.sin(time * 2 + side) * 6;
    // On a wide screen the left stand keeps the score column clear; the banner hangs below it.
    const from = !r.phone && side < 0 ? h * .54 : top - 12;
    const to = Math.max(from + 80, h * .74);
    poly(c, [[x0, from], [inner + sway, from + 20], [inner + sway * .5, to], [x0 - side * wide * .5, to - 30], [x0, to - 10]],
      color, p.ink, r.comic ? 4 : 2);
    line(c, [[inner + sway, from + 40], [inner + sway * .5, to - 6]], trim, 4);
  }
  const [left] = r.P(-sheet.side, 0), [right] = r.P(sheet.side, 0);
  const rope = top - (r.phone ? 6 : 14);
  line(c, [[left - 20, rope], [right + 20, rope]], p.ink, 2);
  for (let i = 0; i < 9; i++) {
    const x = mix(left - 10, right + 10, i / 8);
    poly(c, [[x - 15, rope], [x + 15, rope], [x, rope + 30 + Math.sin(time * 3 + i) * 3]], i % 2 ? color : trim, p.ink, 2);
  }
  for (let i = 0; i < 46; i++) {
    const x = seeded(i + 311) * w;
    const y = (seeded(i + 97) * h + time * (60 + seeded(i) * 50)) % h;
    rect(c, x, y, 9, 5, i % 3 ? color : trim);
  }
}

export function paint(c, { S, layout: r, palette, time, age, effect, status }) {
  const p = { ...palette, onAccent: palette['on-accent'] };
  if (plateLayout !== r) {
    plateLayout = r;
    plate = staticStage(r, p);
  }
  c.drawImage(plate, 0, 0, r.w, r.h);
  crowd(c, r, p, time);
  pennants(c, r, p, time);
  const shots = shotTime(S, effect);
  const animating = effect && age < shots && S.lastShots.length && animateShots(c, r, p, S, effect, age, time);
  if (!animating) {
    const marked = new Set(S.mode === 'measure' ? K.score(S.stones).counting : []);
    for (const rock of S.stones) stone(c, r, p, rock, marked.has(rock.id));
    if (S.mode === 'brush') showDelivery(c, r, p, S, time, age, effect);
  }
  const actor = thrower(S, effect, age, status);
  if (status === 'playing' && S.mode === 'aim') {
    stone(c, r, p, { x: 0, y: HACK + Math.sin(time * 3.8) * 2, team: 0 });
  }
  const scale = r.phone ? .7 : .92;
  const [x, foot] = r.P(actor.at.x, actor.at.y);
  athlete(c, x, foot, scale, 0, p, r, time, S.mode === 'brush' ? 1 : .4, actor.pose);
  if (status !== 'playing' && age >= shots) finale(c, r, p, status, time);
  publish(c, r, x, foot, scale, actor, effect);
}

// Painted-frame witnesses for staging and character checks, in page pixels.
const poses = new Map();
function publish(c, r, x, foot, scale, actor, effect) {
  const action = effect?.id ?? null;
  const key = action && effect.at;
  let entry = poses.get('thrower');
  if (!entry || entry.state !== actor.pose || entry.key !== key) {
    entry = { state: actor.pose, key, revision: (entry?.revision ?? -1) + 1 };
    poses.set('thrower', entry);
  }
  const height = 78 * scale;
  const face = { x: x - 13 * scale, y: foot - 74 * scale, width: 26 * scale, height: 27 * scale };
  const root = { x, y: foot };
  witness = { at: actor.at, stage: { scene: 'sheet', subjects: [{ id: 'thrower', kind: 'actor', layer: c.canvas, root, height, face,
    bounds: { x: x - 24 * scale, y: foot - height, width: 58 * scale, height },
    contact: { point: root, surface: { x, y: foot } } }] },
    life: { actors: [{ id: 'thrower', role: 'player', x: face.x + face.width / 2, y: face.y, height,
      state: entry.state, action, revision: entry.revision }] } };
}
window.__GA_ART_STAGE__ = () => witness.stage;
window.__GA_LIFE__ = () => witness.life;
