import { backdrop, line, oval, poly, rect, seeded, sparks } from './draw.js';
import { createCast, depth, person } from './cast.js';
import style from './art-settings.js';

export const quotaKey = 'quotaCard';
export const roundKey = 'cardShift';
export const firstAction = 'card-0';
export const winKey = 'cardWin';
export const lossKey = 'cardMiss';

const art = style.slots;
let speak;
let latest;
let stage;
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;
const trailCast = {
  opening: [
    { speaker: 'scout', to: 'rope-handler', line: 'pathTaken' },
    { speaker: 'rope-handler', to: 'scout', line: 'readyCrew' },
  ],
  bark: { speaker: 'lookout', line: 'readyCrew' },
  reply: (S) => S.turn === 1,
};
const energyCost = (id) => id % 2 === 0 ? 2 : 1;
// The largest single hit the crew can take this beat (see rules/domain.js).
const heaviestHit = (S) => 2 + S.path * S.encounter.hazard + Number(Boolean(S.path));

function geometry({ w, h, phone }) {
  const field = Math.min(w * .69, 950);
  const ground = h * (phone ? .56 : .62);
  return { w, h, phone, field, ground, left: w * (phone ? .24 : .30), right: w * (phone ? .73 : .70),
    scale: Math.min(w / (phone ? 495 : 1240), h / 800),
    handY: h * (phone ? .765 : .83) };
}
const pilesAt = (g) => g.phone ? [[g.w - 146, g.h - 40], [g.w - 96, g.h - 40]] : [[g.w * .17, g.handY], [g.w * .83, g.handY]];

// The trail map: one node per stop, with the two branches that leave the current stop.
function trailMap(g, config, S) {
  const { w, h, phone } = g;
  const x0 = w / 2 - g.field / 2, mapY = h * (phone ? .45 : .46);
  const nodes = Array.from({ length: config.rounds }, (_, i) =>
    [x0 + i * g.field / (config.rounds - 1), mapY + Math.sin(i * 1.15) * (phone ? 22 : 44)]);
  const here = nodes[Math.min(S.round, nodes.length - 1)];
  const reach = phone ? 78 : 120, spread = phone ? 26 : 0, edge = phone ? 80 : 140;
  const signX = Math.min(w - edge, Math.max(edge, here[0] + (phone ? 40 : 70)));
  const signs = [[signX - spread, mapY + reach], [signX + spread, mapY - reach]];
  return { x0, mapY, nodes, here, signs };
}

// The top edge of the walkable floor: a ledge under the crew that falls away on the right.
const floorEdge = ({ w, h, ground }) => [[-50, ground - 24], [w * .26, ground - 30], [w * .72, ground - 44], [w + 40, ground + h * .11]];
// Where the painted floor meets the backdrop at x.
function groundEdge(g, x) {
  const edge = floorEdge(g);
  for (let i = 1; i < edge.length; i++) {
    const [ax, ay] = edge[i - 1], [bx, by] = edge[i];
    if (x <= bx) return ay + (by - ay) * Math.max(0, (x - ax) / (bx - ax));
  }
  return edge.at(-1)[1];
}

function glyph(c, kind, p, size) {
  c.clearRect(0, 0, size, size);
  const k = size / 56;
  c.save();
  c.scale(k, k);
  oval(c, 28, 30, 24, 20, p.ground);
  if (kind === 'safe') {
    line(c, [[8, 42], [22, 34], [36, 34], [50, 26]], p.ink, 5);
    line(c, [[8, 42], [22, 34], [36, 34], [50, 26]], p.surface, 2);
  } else if (kind === 'risky') {
    poly(c, [[6, 46], [22, 14], [34, 32], [42, 20], [52, 46]], p.mid, p.ink, 2);
    line(c, [[10, 44], [22, 18], [30, 28]], p.danger, 3);
    poly(c, [[38, 8], [48, 12], [38, 16]], p.accent, p.ink, 1);
    line(c, [[38, 8], [38, 24]], p.ink, 2);
  } else if (kind === 'attack') {
    line(c, [[14, 44], [38, 18]], p.ink, 6);
    rect(c, 32, 8, 16, 12, p.accent, 3);
    line(c, [[44, 30], [52, 26]], p.danger, 3);
    line(c, [[42, 38], [50, 40]], p.danger, 3);
  } else {
    poly(c, [[28, 8], [46, 14], [44, 32], [28, 48], [12, 32], [10, 14]], p.success, p.ink, 3);
    line(c, [[20, 28], [26, 34], [38, 20]], p.surface, 4);
  }
  c.restore();
}

function picture(face, draw) {
  const icon = document.createElement('canvas');
  icon.width = 112;
  icon.height = 50;
  icon.className = 'card-figure';
  icon.setAttribute('aria-hidden', 'true');
  face.prepend(icon);
  draw(icon.getContext('2d'));
  return icon;
}

// What a move does, read from the same rules the step runs, so the preview always matches.
function outcome(S, id) {
  const next = JSON.parse(JSON.stringify(S));
  window.GAME_RULES.apply(next, { id });
  return next;
}
const signed = (n) => n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : '\u00b10';
function span(parent, text, attrs = {}) {
  const el = document.createElement('span');
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.textContent = text;
  parent.append(el);
  return el;
}
// Each action carries a preview of its effect.
function preview(face, parts) {
  const line = span(face, '', { class: 'move-preview', 'data-ga-preview': '' });
  parts.forEach(([text, key, value], i) => {
    if (i) line.append(' ');
    span(line, text, key ? { 'data-ga-delta': key, 'data-ga-value': value } : {});
  });
}

function subtitle(locale) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let line = heading.nextElementSibling;
    if (!line.matches('.run-subtitle')) {
      line = document.createElement('p');
      line.className = 'run-subtitle';
      line.dataset.gaCopy = 'subtitle';
      heading.after(line);
    }
    if (line.textContent !== locale.subtitle) line.textContent = locale.subtitle;
  }
}

export const opening = () => '';
export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal, cues, palette }) {
  subtitle(locale);
  const g = geometry(layout);
  // The stop counter carries the final stop, so it describes the cleared-goal deadline.
  const round = document.querySelector('#stats .measure.round');
  if (round) {
    round.id = 'stop-count';
    document.querySelector('#stats [data-ga-meter="good"]')?.setAttribute('aria-describedby', 'stop-count');
  }
  if (status !== 'playing') { speak = null; return; }
  speak = createCast(label, cues, t, trailCast);
  if (S.mode === 'fight') {
    const hit = heaviestHit(S);
    stat(t('condition', S), { style: 'health', meter: { max: config.health[S.tier] + S.relic[1],
      threshold: 0, now: S.hp, key: 'hp', title: t('condition', { hp: '' }).trim(), warn: S.hp <= hit ? '!' : '' } });
  }
  if (S.relic.some(Boolean)) stat(t('relics', { n: S.relic[0] + S.relic[1] }));
  if (S.banked) stat(t('trophies', { n: S.banked }));
  if (S.mode === 'fight') fight({ S, config, g, t, locale, tutorial, button, label, legal, palette });
  else if (S.mode === 'route') routes({ S, config, g, t, button, label, legal, palette });
  else rewards({ S, g, t, locale, button, label, legal, palette });
}

function fight({ S, config, g, t, locale, tutorial, button, label, legal, palette }) {
  const intent = S.encounter.intents[(S.beat + S.path) % 4];
  const cards = Array.from(legal).filter((id) => id.startsWith('card-'));
  label(t('intent', { name: locale.names[intent] }), { x: g.right, y: g.ground - (g.phone ? 128 : 188) },
    { style: 'intent' });
  const piles = pilesAt(g);
  label(String(Math.max(0, S.draw - cards.length)), { x: piles[0][0], y: piles[0][1] + (g.phone ? 4 : 34) },
    { style: 'stack', attrs: { 'aria-label': t('drawPile', { n: Math.max(0, S.draw - cards.length) }) } });
  label(String(S.discard), { x: piles[1][0], y: piles[1][1] + (g.phone ? 4 : 34) },
    { style: 'stack', attrs: { 'aria-label': t('discardPile', { n: S.discard }) } });
  const correct = config.counters[intent];
  const step = g.phone ? Math.min(104, (g.w - 34) / cards.length) : Math.min(160, g.w * .125);
  cards.forEach((id, slot) => {
    const card = (Number(id.at(-1)) + S.encounter.hand + S.beat) % 4;
    const target = locale.names[config.counters.indexOf(card)];
    const face = button(id, locale.objects[card], { x: g.w / 2 + (slot - (cards.length - 1) / 2) * step, y: g.handY, w: step - 9 },
      { style: 'playing-card', hot: tutorial && card === correct, sub: target,
        label: [locale.objects[card], t('cardStrong', { name: target }), t('cardCost', { n: energyCost(card) })].join(', ') });
    picture(face, (c) => tool(c, card, palette, energyCost(card)));
    const next = outcome(S, id);
    const parts = [];
    if (next.enemy !== S.enemy) parts.push(['\u26a0 ' + signed(next.enemy - S.enemy)]);
    if (next.hp !== S.hp) parts.push([t('condition', { hp: signed(next.hp - S.hp) }), 'hp', next.hp - S.hp]);
    if (next.good !== S.good) parts.push([t(quotaKey) + ' ' + signed(next.good - S.good), 'good', next.good - S.good]);
    preview(face, parts);
  });
  button('wait', t('waitCard'), { x: g.w - (g.phone ? 40 : 71), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' });
}

function routes({ S, config, g, t, button, label, legal, palette }) {
  const map = trailMap(g, config, S);
  label(t('routeTitle'), { x: g.w / 2, y: g.handY }, { style: 'map-title' });
  ['route-0', 'route-1'].filter((id) => legal.has(id)).forEach((id, i) => {
    const [x, y] = map.signs[i];
    const sign = button(id, t(i ? 'riskyRoute' : 'safeRoute'), { x, y, w: g.phone ? 86 : 150 }, { style: 'trail-sign' });
    picture(sign, (c) => { c.save(); c.translate(28, -3); glyph(c, i ? 'risky' : 'safe', palette, 56); c.restore(); });
    preview(sign, [['\u26a0 ' + outcome(S, id).enemyMax]]);
  });
  button('wait', t('waitCard'), { x: g.w - (g.phone ? 40 : 70), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' });
}

function rewards({ S, g, t, locale, button, label, legal, palette }) {
  label(t(S.lastResult ? 'rewardTitle' : 'lostReward'), { x: g.w * .5, y: g.handY - (g.phone ? 104 : 118) }, { style: 'intent' });
  const step = g.phone ? 120 : 170;
  ['draft-0', 'draft-1'].filter((id) => legal.has(id)).forEach((id, i) => {
    const upgrade = (S.round + S.path + i) % 4;
    const relic = S.round % 2 === 0;
    const copy = relic ? t(i ? 'toolGuard' : 'toolAttack') : t('cardBoost', { name: locale.objects[upgrade] });
    const face = button(id, copy, { x: g.w / 2 + (i - .5) * step, y: g.handY, w: step - 12 }, { style: 'playing-card reward' });
    picture(face, (c) => {
      if (!relic) return tool(c, upgrade, palette);
      c.save();
      c.translate(28, -3);
      glyph(c, i ? 'guard' : 'attack', palette, 56);
      c.restore();
    });
    const next = outcome(S, id), gain = (S) => S.relic[0] + S.relic[1] + S.deck.reduce((a, b) => a + b, 0);
    preview(face, [[signed(gain(next) - gain(S))]]);
  });
  button('wait', t('skipReward'), { x: g.w - (g.phone ? 40 : 70), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' });
}

function tool(c, card, p, cost = 0) {
  const x = 56, y = 25;
  c.clearRect(0, 0, 112, 50);
  oval(c, x, y, 36, 22, p.ground);
  if (art.actor === 'car') {
    const offsets = [-19, 18];
    poly(c, [[24, 30], [38, 19], [46, 12], [65, 11], [75, 23], [89, 28], [88, 38], [25, 38]], p.ink);
    poly(c, [[30, 33], [41, 23], [49, 16], [64, 16], [73, 28], [85, 32], [85, 35], [31, 35]], card % 2 ? p.success : p.accent);
    for (const offset of offsets) oval(c, x + offset, 37, 7, 7, p.night);
    for (let i = 0; i < card + 1; i++) line(c, [[19, 19 + i * 5], [28, 17 + i * 5]], p.accent, 2);
  } else if (art.scenery === 'curtains') {
    rect(c, 43, 11, 28, 30, p.ink, 4);
    for (let i = 0; i < 3; i++) line(c, [[48, 18 + i * 7], [64, 18 + i * 7]], i === card % 3 ? p.accent : p.surface, 3);
    line(c, [[70, 21], [81, 17 + card * 3]], p.ink, 3);
  } else if (card === 0) {
    for (let i = 0; i < 4; i++) oval(c, x + (i - 1.5) * 7, 24, 13, 10, i % 2 ? p.accent : p.ink);
    oval(c, x + 12, 24, 8, 6, p.ground);
    line(c, [[42, 30], [36, 40], [26, 40]], p.accent, 3);
  } else if (card === 1) {
    line(c, [[39, 40], [70, 10]], p.ink, 6);
    poly(c, [[68, 7], [77, 12], [70, 23], [62, 18]], p.accent, p.ink, 2);
    line(c, [[42, 39], [36, 34]], p.accent, 4);
  } else if (card === 2) {
    rect(c, 45, 14, 22, 26, p.ink, 4);
    rect(c, 49, 18, 14, 17, p.surface, 3);
    oval(c, x, 25, 5, 7, p.accent);
    line(c, [[48, 14], [49, 9], [62, 9], [64, 14]], p.ink, 3);
  } else {
    poly(c, [[38, 10], [55, 14], [74, 8], [74, 36], [56, 43], [38, 36]], p.surface, p.ink, 2);
    line(c, [[43, 30], [53, 22], [59, 30], [68, 16]], p.accent, 3);
  }
  // Energy gems in the corner: one per point the card costs.
  for (let i = 0; i < cost; i++) {
    poly(c, [[102 - i * 15, 2], [109 - i * 15, 9], [102 - i * 15, 16], [95 - i * 15, 9]], p.accent, p.ink, 1.5);
  }
}

function peaks(c, g, p, S, time) {
  const { w, h, ground } = g;
  const sunset = S.round > 12;
  const sun = g.phone ? [w * .76, ground - 180] : [w * .77, ground - 255];
  oval(c, ...sun, 61 * g.scale, 61 * g.scale, (sunset ? p.danger : p.surface) + 'df');
  for (let level = 0; level < 4; level++) {
    const shape = [[-60, h]];
    for (let i = 0; i <= 19; i++) {
      const stretch = i / 19;
      const x = w * stretch;
      const height = (.42 - .079 * level) * (.39 + .61 * Math.abs(Math.sin(stretch * (5.2 + level) + 1.6 * level)));
      const edge = seeded(i * 3 + level * 22) * .067;
      shape.push([x, ground - h * (height + edge)]);
    }
    shape.push([w, h]);
    poly(c, shape, [p.mid, p.success, p.night, p.ink][level]);
    const ridge = shape.slice(1, -1);
    line(c, ridge, p.surface + (level === 0 ? 'b5' : '35'), 2);
    for (let i = 1; i < ridge.length - 2; i++) {
      const [x, y] = ridge[i];
      const [a, b] = ridge[i + 1];
      if (level < 2 && y < b && y < ridge[i - 1][1]) {
        poly(c, [[x, y + 1], [a, b], [a + w * .026, b + h * .09], [x + w * .012, y + h * .05]],
          p.surface + (level ? '45' : '9a'));
      }
    }
  }
  // Slow clouds cross the high sky.
  for (let i = 0; i < 4; i++) {
    const span = w + 320;
    const x = (seeded(i + 300) * span + time * (16 + i * 5)) % span - 160;
    const y = h * (.1 + seeded(i + 310) * .12);
    const r = (34 + i * 7) * g.scale;
    for (const [dx, dy, f] of [[-1.1, .25, .7], [0, 0, 1], [1.05, .2, .75]]) {
      oval(c, x + dx * r, y + dy * r, r * f * 1.25, r * f * .62, p.surface + '9e');
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = w * seeded(i + 80), y = ground - seeded(i + 205) * 92 * g.scale;
    const k = (17 + i % 5 * 5) * g.scale;
    const drift = Math.sin(time * 1.2 + i) * g.scale * 2;
    line(c, [[x, y], [x + drift, y - k * 1.23]], p.night, k * .12);
    poly(c, [[x - k * .37, y - k * .25], [x + drift, y - k * 1.31], [x + k * .42, y - k * .22]], p.night);
    poly(c, [[x - k * .22, y - k * .38], [x + drift, y - k * 1.24], [x + k * .1, y - k * .28]], p.mid + 'a4');
  }
}
function stadium(c, g, p, isStage) {
  const { w, h, ground } = g;
  const horizon = h * .26;
  poly(c, [[0, horizon], [w, horizon], [w, h], [0, h]], p.night);
  if (isStage) {
    for (let i = 0; i < 23; i++) {
      const x = w * i / 22;
      poly(c, [[x, 0], [x + w / 36, 0], [x + w / 42, ground + 44], [x - 6, ground + 44]],
        i % 2 ? p.mid : p.ink);
    }
    poly(c, [[w * .31, 0], [w * .36, 0], [w * .89, ground + 73], [w * .40, ground + 73]], p.surface + '2a');
    poly(c, [[w * .73, 0], [w * .76, 0], [w * .48, ground + 86], [w * .08, ground + 86]], p.surface + '22');
  } else {
    for (let i = 0; i < 90; i++) {
      const x = seeded(i) * w, y = horizon + seeded(i + 51) * 53;
      rect(c, x, y, 7, 6, i % 3 ? p.mid : p.surface);
    }
    for (let i = 0; i < 7; i++) {
      const x = i * w / 6;
      line(c, [[x, horizon - 33], [x, ground + 20]], p.ink, 5);
      rect(c, x - 17, horizon - 33, 34, 12, p.surface, 2);
    }
    for (let i = 0; i < 6; i++) line(c, [[0, horizon + i * 15], [w, horizon + i * 15]], p.mid + '99', 1);
  }
}

function hero(c, x, y, k, p, time, hit) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 0, 0, 76, 18, '#1114254a');
  const offset = Math.sin(time * 4) * 4;
  c.translate(hit, offset);
  if (art.actor === 'car') {
    poly(c, [[-87, -12], [-79, -55], [-41, -60], [-18, -93], [42, -91], [66, -55], [96, -45], [103, -14]], p.ink, p.surface, 4);
    poly(c, [[-73, -33], [-59, -56], [-29, -60], [-13, -84], [35, -81], [59, -50], [94, -42], [95, -29]], p.accent);
    poly(c, [[-20, -58], [-8, -78], [31, -75], [50, -56]], p.mid);
    for (const a of [-57, 66]) {
      oval(c, a, -10, 24, 22, p.ink);
      oval(c, a, -10, 12, 12, p.ground);
      oval(c, a, -10, 5, 5, p.surface);
    }
    rect(c, 78, -37, 19, 8, p.surface, 2);
  } else {
    line(c, [[-17, -48], [-25, -18], [-43, -4]], p.ink, 24);
    line(c, [[13, -50], [23, -16], [40, -4]], p.ink, 24);
    poly(c, [[-41, -101], [-22, -126], [27, -123], [48, -75], [26, -39], [-39, -40]], p.accent, p.ink, 4);
    rect(c, -62, -111, 33, 60, p.mid, 8);
    line(c, [[17, -110], [40, -79], [69, -81]], p.accent, 20);
    rect(c, 60, -91, 36, 28, p.ink, 4);
    rect(c, 69, -88, 22, 20, p.surface, 3);
    oval(c, 2, -141, 29, 31, p.ink);
    oval(c, 7, -135, 22, 22, style.pack === 'monochrome-dither' ? p.ground : '#f4b68b');
    poly(c, [[-30, -146], [-22, -168], [10, -174], [30, -162], [37, -143]], p.surface, p.ink, 4);
    rect(c, 11, -140, 8, 7, p.ink, 3);
  }
  c.restore();
}
function obstacle(c, x, y, k, p, time, intent) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 0, 0, 91, 20, '#11142552');
  c.translate(0, Math.sin(time * 3) * 5);
  if (art.obstacle === 'car') {
    poly(c, [[-102, -13], [-100, -49], [-70, -61], [-39, -90], [23, -90], [58, -59], [95, -46], [99, -14]], p.ink, p.surface, 4);
    poly(c, [[-96, -36], [-70, -54], [-43, -67], [-31, -81], [20, -82], [59, -56], [88, -47], [93, -31]], p.danger);
    for (const a of [-67, 65]) {
      oval(c, a, -13, 23, 23, p.ink);
      oval(c, a, -13, 11, 11, p.mid);
    }
    line(c, [[-96, -34], [-71, -35]], p.surface, 7);
  } else if (art.obstacle === 'stage-rack') {
    poly(c, [[-85, -9], [-69, -111], [-30, -132], [74, -113], [90, -11]], p.ink, p.surface, 4);
    for (let i = 0; i < 48; i++) rect(c, -63 + 18 * (i % 8), -105 + Math.floor(i / 8) * 16, 7, 7, i % 3 ? p.mid : p.surface);
    if (intent === 0) line(c, [[-95, -30], [-58, -38], [-5, -94], [18, -142], [32, -151]], p.surface, 6);
  } else {
    for (let i = 0; i < 6; i++) {
      const dx = i * 29 - 75, dy = 45 + seeded(i + 9) * (intent === 3 ? 100 : 70);
      poly(c, [[dx - 41, 0], [dx - 18, -dy * .62], [dx + 4, -dy], [dx + 29, -dy * .55], [dx + 43, 0]],
        i % 2 ? p.ground : p.mid, p.ink, 3);
      poly(c, [[dx - 18, -dy * .62], [dx + 4, -dy], [dx + 29, -dy * .55], [dx + 5, -dy * .65]], p.surface + '89');
    }
  }
  c.restore();
}

// Draw and discard piles as stacked card backs beside the hand.
function pile(c, x, y, count, k, p) {
  const n = Math.min(5, Math.ceil(count / 4));
  for (let i = Math.max(1, n) - 1; i >= 0; i--) {
    const dx = i * 3 * k, dy = -i * 3 * k;
    rect(c, x - 22 * k + dx, y - 30 * k + dy, 44 * k, 60 * k, p.ink, 5 * k);
    rect(c, x - 19 * k + dx, y - 27 * k + dy, 38 * k, 54 * k, count ? p.mid : p.night, 4 * k);
    if (count) line(c, [[x - 12 * k + dx, y - 18 * k + dy], [x + 12 * k + dx, y + 18 * k + dy]], p.surface + '55', 2);
  }
}

function drawMap(c, g, config, S, p, time, motion) {
  const { w } = g;
  const map = trailMap(g, config, S);
  const { x0, mapY, nodes, here, signs } = map;
  poly(c, [[x0 - 27, mapY - 95], [w - x0 + 28, mapY - 106], [w - x0 + 35, mapY + 104], [x0 - 42, mapY + 96]], p.surface, p.ink, 4);
  line(c, nodes, p.mid, 5);
  line(c, nodes.slice(0, S.round + 1), p.success, 6);
  for (const [[x, y], i] of nodes.map((xy, i) => [xy, i])) {
    oval(c, x, y, i === S.round ? 11 : 5, i === S.round ? 11 : 5, p.ink);
    oval(c, x, y, i === S.round ? 7 : 3, i === S.round ? 7 : 3, i < S.round ? p.success : p.accent);
  }
  // Two trail branches leave the current stop and end at their signposts.
  const pulse = motion ? (Math.sin(time * 4) + 1) / 2 : 0;
  for (const [i, [x, y]] of signs.entries()) {
    const bend = [(here[0] + x) / 2 + (i ? -18 : 18), (here[1] + y) / 2];
    line(c, [here, bend, [x, y]], p.ink, 7);
    line(c, [here, bend, [x, y]], i ? p.danger : p.success, 4);
  }
  oval(c, here[0], here[1], 15 + pulse * 14, 15 + pulse * 14, p.accent + '55');
  // A pennant flutters over the crew's current stop.
  const wave = motion ? Math.sin(time * 9) : 0;
  line(c, [[here[0], here[1]], [here[0], here[1] - 38]], p.ink, 3);
  poly(c, [[here[0], here[1] - 38], [here[0] + 24, here[1] - 32 + wave * 4], [here[0], here[1] - 24]], p.danger, p.ink, 1.5);
}

export function paint(c, { S, config, layout, p, time, motion, age, effect, status }) {
  const g = geometry(layout);
  const { w, h, ground, scale: k } = g;

  backdrop(c, w, h, p.sky, p.mid);
  if (art.scenery === 'peaks') peaks(c, g, p, S, time);
  else stadium(c, g, p, art.scenery === 'curtains');
  poly(c, [...floorEdge(g), [w + 40, h], [-50, h]],
    status === 'lost' ? p.night : p.ground, p.ink, 2);
  for (let i = 0; i < 110; i++) {
    const x = seeded(i + 50) * w;
    const y = ground + seeded(i + 90) * (h - ground);
    line(c, [[x, y], [x + 3 + seeded(i) * 13, y - 2]], p.ink + '29', 1 + i % 2);
  }
  const map = S.mode === 'route' && status === 'playing';
  const cardY = g.handY;
  poly(c, [[0, cardY - 66], [w, cardY - 84], [w, h], [0, h]], p.night, p.ink, 4);
  for (let i = 0; i < 35; i++) {
    const x = seeded(i * 7) * w, y = cardY - 45 + seeded(i) * (h - cardY + 45);
    line(c, [[x, y], [x + 26, y - 1]], p.surface + '20', 1);
  }
  if (map) drawMap(c, g, config, S, p, time, motion);
  if (S.mode === 'fight' && status === 'playing') {
    const piles = pilesAt(g);
    pile(c, ...piles[0], Math.max(0, S.draw - 4), g.phone ? .6 : 1.1, p);
    pile(c, ...piles[1], S.discard, g.phone ? .6 : 1.1, p);
  }
  const intent = S.encounter.intents[(S.beat + S.path) % 4];
  const impact = age > 25 && age < 620 ? Math.sin(Math.PI * Math.min(1, age / 620)) * 21 : 0;
  const animated = effect && age < 780;
  const pose = animated ? (effect.good ? S.mode === 'reward' ? 'celebrate' : 'work' : 'fail')
    : map && motion ? 'walk' : motion && Math.sin(time * 3) > .8 ? 'walk' : 'idle';
  const cast = [];
  const subjects = [];
  const canvas = c.canvas;
  const witness = (id, x, feet, height, projected) => {
    const s = height / 100;
    const top = projected.y;
    const edge = groundEdge(g, x);
    cast.push({ id, role: 'npc', ...projected, revision: S.turn, action: effect?.id });
    subjects.push({ id, kind: 'actor', layer: canvas, height,
      bounds: { x: x - 26 * s, y: top - 4 * s, width: 66 * s, height: feet - top + 6 * s },
      face: { x: x - 13 * s, y: top, width: 30 * s, height: 26 * s },
      root: { x, y: feet },
      contact: { point: { x, y: feet }, surface: { x, y: Math.max(feet, edge) } } });
  };
  let tops = [];
  if (!map) {
    for (const [index, id, x, y] of [[0, 'scout', g.left - k * (g.phone ? 66 : 96), ground - k * 18],
      [2, 'rope-handler', g.left + k * 41, ground - k * 12], [1, 'lookout', g.left - k * 34, ground + k * 14]]) {
      // Heads line up (the back scout is drawn smaller, the front lookout larger) so speech above them covers no face.
      const height = k * { scout: 100, 'rope-handler': 103, lookout: 128 }[id];
      witness(id, x, y, height, person(c, x, y, height, p, { index, time, state: pose }));
    }
    const heroK = k * .74;
    hero(c, g.left + k * (g.phone ? 74 : 123), ground + 22, heroK, p, time, effect?.good ? impact : -impact * .4);
    tops = [ground + 22 - heroK * (art.actor === 'car' ? 96 : 176)];
  } else {
    // Between fights the lookout waits on the ground below the trail map.
    const x = w * (g.phone ? .16 : .14), y = g.handY - (g.phone ? 70 : 72);
    witness('lookout', x, y, 90 * k, person(c, x, y, 90 * k, p, { time, state: pose }));
  }
  latest = { depth: depth(w * .4, ground), actors: cast };
  stage = { scene: (map ? 'map-' : 'trail-') + S.round + '-' + Math.round(w) + 'x' + Math.round(h), subjects };
  // Speech sits just above the line of heads, never more than a few pixels above its own speaker.
  const ceiling = Math.min(...cast.map(({ y }) => y), ...tops) - 8;
  speak?.({ S, time, age, width: w, actors: cast.map((actor) => ({ ...actor, y: Math.max(ceiling, actor.y - 18) })), palette: p, status });
  if (S.mode === 'fight' || status !== 'playing') obstacle(c, g.right, ground - 14, k, p, time, intent);
  if (S.mode === 'fight' && status === 'playing') {
    for (const [x, value, maximum] of [[g.left, S.hp, config.health[S.tier] + S.relic[1]], [g.right, S.enemy, S.enemyMax]]) {
      const width = k * 132;
      rect(c, x - width / 2, ground + 23, width, 9, p.ink, 4);
      rect(c, x - width / 2 + 2, ground + 25, Math.max(0, (width - 4) * value / maximum), 5, x === g.left ? p.success : p.danger, 3);
      for (let i = 1; i < maximum; i++) line(c, [[x - width / 2 + width * i / maximum, ground + 24], [x - width / 2 + width * i / maximum, ground + 30]], p.ink, 1);
    }
  }
  if ((p.pack === 'monochrome-dither' || p.pack === 'bold-comic') && !map) {
    for (let i = 0; i < 110; i++) {
      const band = i % 5;
      const x = w * seeded(i * 3 + 14), y = ground * (.80 + band * .032);
      const shade = p.pack === 'monochrome-dither' ? p.surface + '89' : p.ink + '75';
      rect(c, x, y, p.pack === 'monochrome-dither' ? 2 : 4, p.pack === 'monochrome-dither' ? 2 : 4, shade);
    }
  }
  if (effect) sparks(c, effect.good ? g.right : g.left, ground - 88 * k, age, effect.good ? p.surface : p.danger, k);
  for (let i = 0; i < 22; i++) {
    const x = (seeded(i + 90) * (w + 60) + (motion ? time * (17 + i % 5) : 0)) % (w + 60) - 30;
    const y = ground - 38 - seeded(i + 28) * (g.phone ? 142 : 240);
    line(c, [[x, y], [x + 12 + (i % 4) * 4, y - 2]], p.surface + '6a', 1.5);
  }
}
