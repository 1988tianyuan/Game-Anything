import art from './art-settings.js';
import { line, oval, poly, rect, seeded, sparks } from './draw.js';

export const quotaKey = 'quota';
export const lossKey = 'rivalAhead';

const posts = [0, 1, 2];
const badge = ['◆', '●', '▲', '■'];
const accent = (p, crew) => [p.mid, p.success, p.accent, p.night][crew];
const SVG = 'http://www.w3.org/2000/svg';

// Speed at each post as bars, left to right like the line itself.
function crewIcon(rate, top) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 84 30');
  svg.setAttribute('class', 'crew-icon');
  svg.setAttribute('aria-hidden', 'true');
  const shape = (tag, attrs) => {
    const el = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    svg.append(el);
  };
  rate.forEach((value, i) => {
    const h = 6 + 22 * value / top;
    shape('rect', { x: 18 + i * 18, y: 29 - h, width: 12, height: h, rx: 1.5, class: value === Math.max(...rate) ? 'bar best' : 'bar' });
  });
  return svg;
}

function board({ w, h, phone }) {
  const x = phone ? 13 : Math.max(42, (w - 1260) / 2);
  const width = w - 2 * x;
  const compact = phone && h < 700;
  const top = phone ? (compact ? 166 : 178) : Math.max(139, h * .184);
  const height = phone ? Math.min(356, h * (compact ? .38 : .425)) : Math.min(425, h * .515);
  const rail = [top + height * .32, top + height * .76];
  const xs = [.23, .50, .77].map((u) => x + width * u);
  const bench = top + height + (phone ? 36 : 57);
  return { x, width, top, height, rail, xs, bench, mid: w / 2, phone, compact, bottom: h };
}

export function view({ S, config, layout, t, locale, button, label, stat, legal }) {
  const b = board(layout);
  const { x, width, top, height, rail, xs, bench, mid, phone } = b;
  const slotWidth = phone ? width * .248 : Math.min(210, width * .23);
  const sealX = x + width * .92;
  const preparing = S.mode === 'hire' || S.mode === 'place';
  stat(preparing ? t('budgetLeft', { n: S.cash }) : t('batchSize', { n: S.card.jobs.length }), { style: 'cash' });
  if (!legal.size) return;
  label(t('yourLine'), { x: x + 16, y: top + 10 }, { style: 'rail-side your-side' });
  label(t('rivalLine'), { x: x + 16, y: top + height * .48 + 7 }, { style: 'rail-side rival-side' });
  label(t('clockLimit', { n: S.card.ticks }), { x: x + width - 14, y: top + 10 },
    { style: 'rail-clock', attrs: { 'data-race-clock': '' } });

  const review = S.mode === 'review';
  if (review) {
    const format = (who) => t('dispatchCount', { n: S.race[who].count });
    label(format('player'), { x: sealX, y: rail[0] - 34 }, { style: 'rail-count player-count', attrs: { 'data-race-count': 'player' } });
    label(format('rival'), { x: sealX, y: rail[1] - 34 }, { style: 'rail-count rival-count', attrs: { 'data-race-count': 'rival' } });
  }

  for (const slot of posts) {
    const loads = S.card.jobs.map((job) => job[slot]);
    const total = loads.reduce((a, v) => a + v, 0);
    const short = locale.posts[slot];
    const y = rail[0] + (phone ? 43 : 51);
    if (legal.has('place-' + slot)) {
      button('place-' + slot, short, { x: xs[slot], y, w: slotWidth }, {
        hot: slot === 1 && S.turn === 1,
        style: 'socket',
        preview: { text: t('load', { n: total }) },
        label: t('placeAt', { name: short, n: total, rate: config.crew[S.pick].rate[slot] }),
      });
    } else {
      label(short + ' · ' + total, { x: xs[slot], y }, { style: 'post-name', attrs: { 'aria-label': t('placeLoad', { name: short, n: total }) } });
    }
  }

  const y = bench + (b.compact ? 50 : phone ? 66 : 48);
  if (S.mode === 'hire') {
    const hires = [...legal].filter((id) => id.startsWith('hire-'));
    const gap = phone ? 10 : 16;
    const cardWidth = Math.min(phone ? 88 : 206, (width - (hires.length - 1) * gap) / hires.length);
    const step = cardWidth + gap;
    const top = Math.max(...config.crew.flatMap(({ rate }) => rate));
    hires.forEach((id, i) => {
      const crew = Number(id.at(-1));
      const { cost, rate } = config.crew[crew];
      const name = locale.crew[crew];
      button(id, name, { x: mid + (i - (hires.length - 1) / 2) * step, y, w: cardWidth }, {
        hot: id === 'hire-1' && S.turn === 0,
        style: 'hire hire-' + crew,
        symbol: badge[crew],
        icon: crewIcon(rate, top),
        preview: { text: String(cost), style: 'cost' },
        label: t('hireCard', { name, cost, a: rate[0], b: rate[1], c: rate[2] }),
      });
    });
  } else if (S.mode === 'place') {
    const rate = config.crew[S.pick].rate;
    label(t('placeCue', { name: locale.crew[S.pick], a: rate[0], b: rate[1], c: rate[2] }), {
      x: mid, y: bench + (phone ? 35 : 12), w: width - 24,
    }, { style: 'tray-caption selected-crew' });
  } else {
    const id = S.mode === 'ready' ? 'release' : 'next';
    if (!review) {
      label(t('fullBays'), { x: mid, y: bench - (phone ? 10 : 14), w: width - 36 }, { style: 'tray-caption' });
    } else {
      const p = S.race.player;
      const r = S.race.rival;
      const jam = p.blockedTicks.indexOf(Math.max(...p.blockedTicks));
      const explanation = p.count === r.count
        ? t('tiebreak', { a: p.time, b: r.time })
        : p.blockedTicks[jam] ? t('jamRecap', { name: locale.posts[jam] }) : t('bellRecap');
      label(explanation, { x: mid, y: bench - (phone ? 10 : 14), w: width - 34 },
        { style: 'tray-caption race-reveal' });
    }
    const last = S.round === config.rounds - 1;
    const preview = id === 'release'
      ? { text: t('winsPreview'), delta: { key: 'good', value: '0..1', text: '+0–1' } }
      : { text: last ? t('finalTally', { good: S.good, target: S.target }) : t('nextHeat', { n: S.round + 2, total: config.rounds }) };
    button(id, t(id === 'next' && last ? 'finish' : id), { x: mid, y: y - (phone ? 8 : 4), w: phone ? 202 : 252 },
      { hot: true, style: 'lever', symbol: S.mode === 'ready' ? '▶' : '➜', preview });
  }
  const waitAt = Math.min(b.bottom - 31, y + (phone ? 69 : 67));
  button('wait', t('wait'), { x: phone ? x + 47 : x + width - 54, y: waitAt, w: phone ? 86 : 102 },
    { style: 'pass', object: false, label: t('idle-' + S.mode) });
}

function roundedPanel(c, x, y, w, h, fill, stroke, pack) {
  rect(c, x + 2, y + 4, w, h, stroke, pack === 'flat-vector' ? 10 : 2);
  rect(c, x, y, w, h, fill, pack === 'flat-vector' ? 10 : 2);
  line(c, [[x, y + h], [x, y], [x + w, y], [x + w, y + h]], stroke, pack === 'bold-comic' ? 3 : 1);
}

function skyline(c, b, p, layout) {
  const { w, h } = layout;
  const { x, width, top, height, bench } = b;
  const press = art.scene === 'press';
  const mill = art.scene === 'mill';
  c.fillStyle = p.sky;
  c.fillRect(0, 0, w, h);
  if (press) {
    for (let y = 0; y < h; y += 9) {
      for (let xx = (Math.floor(y / 9) % 2) * 4; xx < w; xx += 9) {
        oval(c, xx, y, 1.2, 1.2, '#33154626');
      }
    }
    poly(c, [[w * .67, 0], [w, 0], [w, h * .45], [w * .44, h * .27]], p.ground);
    for (let i = 0; i < 6; i++) {
      line(c, [[w * .81 + i * 26, 22], [w * .64 + i * 29, top - 7]], p.night, 2);
    }
  } else if (mill) {
    poly(c, [[0, top * .82], [w * .18, top * .57], [w * .40, top * .78],
      [w * .70, top * .43], [w, top * .64], [w, top * 1.12], [0, top * 1.12]], p.ground);
    poly(c, [[0, top * .99], [w * .25, top * .74], [w * .51, top * 1.02],
      [w * .77, top * .68], [w, top * .81], [w, top * 1.12], [0, top * 1.12]], '#c4d4a8');
  } else {
    rect(c, 8, 8, w - 16, h - 16, '#ead9b5', 3);
    for (let i = 0; i < 2100; i++) {
      const xx = seeded(i) * w;
      const yy = seeded(i + 2101) * h;
      line(c, [[xx, yy], [xx + (i % 7 + 1), yy + (i % 3 - 1)]], i % 3 ? '#70594116' : '#fff4d55a', .65);
    }
    const xx = w * .79;
    const yy = top - 22;
    if (!layout.phone) {
      poly(c, [[xx - 110, yy - 24], [xx - 48, yy - 62], [xx + 71, yy - 62], [xx + 137, yy - 24],
        [xx + 137, yy + 7], [xx - 110, yy + 7]], '#b2976e', p.ink, 1.6);
      for (let i = 0; i < 5; i++) {
        rect(c, xx - 96 + i * 44, yy - 17, 25, 23, '#dbc398');
        line(c, [[xx - 84 + i * 44, yy - 16], [xx - 84 + i * 44, yy + 5]], '#aa8a60');
      }
    }
    line(c, [[x, top - 8], [x + width, top - 8]], '#8c755c');
  }
  roundedPanel(c, x, top, width, height, p.surface, p.ink, p.pack);
  if (press) {
    rect(c, x + 4, top + 4, width - 8, height * .485, '#ffe7a3');
    rect(c, x + 4, top + height * .49, width - 8, height * .497, '#f3bad1');
  } else if (mill) {
    rect(c, x + 4, top + 4, width - 8, height * .469, '#ecf0c8', 7);
    rect(c, x + 4, top + height * .49, width - 8, height * .497, '#dce6dd', 7);
  } else {
    rect(c, x + 5, top + 5, width - 10, height * .465, '#f3e5c6');
    rect(c, x + 5, top + height * .49, width - 10, height * .496, '#e1d0ae');
    for (const y of [top + height * .48, top + height - 7]) {
      line(c, [[x + 6, y], [x + width - 6, y]], '#99866b');
    }
  }
  if (!layout.phone) {
    line(c, [[x, bench - 32], [x + width, bench - 32]], p.ink, 1);
    line(c, [[x, bench + 115], [x + width, bench + 115]], p.ink, 1);
  }
}

function machinery(c, x, y, scale, slot, crew, p, heading, pose) {
  const working = pose === 'work';
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  oval(c, 1, 23, 43, 7, '#2327282c');
  const color = crew < 0 ? p.ground : accent(p, crew);
  const weight = art.scene === 'press' ? 3.7 : art.scene === 'mill' ? 1.8 : 2.35;
  const plant = art.scene === 'mill';
  const press = art.scene === 'press';
  poly(c, [[-34, 18], [-34, -12], [-25, -21], [28, -21], [38, -10], [38, 18]],
    color, p.ink, weight);
  poly(c, [[-34, -12], [-25, -21], [28, -21], [38, -10], [4, -7]],
    p.surface, p.ink, weight * .68);
  rect(c, -30, 10, 64, 6, p.night);
  for (const k of [-27, 25]) {
    rect(c, k, 19, 7, 7, p.ink, 1);
    oval(c, k + 3, 2, 2.2, 2.2, p.surface);
  }
  if (slot === 0) {
    poly(c, [[-15, -17], [-24, -45], [22, -45], [12, -17]], p.surface, p.ink, weight);
    line(c, [[-17, -37], [16, -37]], color, 3);
    line(c, [[-13, -30], [12, -30]], color, 2);
    if (plant) {
      line(c, [[-3, -44], [-3, -63]], p.success, 2);
      oval(c, -8, -58, 7, 3, p.success);
      oval(c, 2, -54, 7, 3, p.success);
    }
  } else if (slot === 1) {
    poly(c, [[-23, -20], [-23, -53], [25, -53], [25, -20], [15, -20], [15, -42], [-13, -42], [-13, -20]],
      press ? p.accent : p.mid, p.ink, weight);
    rect(c, -23, -57, 48, 7, p.ink, 2);
    const wheel = working ? Math.sin(heading) * 4 : 0;
    line(c, [[1, -48], [1, -31 + wheel]], p.night, 3);
    rect(c, -9, -32 + wheel, 20, 5, p.night, 2);
  } else {
    poly(c, [[-27, -19], [-14, -42], [11, -43], [28, -19]], p.surface, p.ink, weight);
    oval(c, 0, -29, 7, 7, p.ink);
    line(c, [[0, -29], [4, -33]], p.surface, 1.5);
    line(c, [[12, -43], [23, -58], [29, -58]], p.ink, 2);
    rect(c, 25, -63, 9, 7, working ? p.accent : p.success, 2);
  }
  let head = null;
  if (crew >= 0) {
    const u = -26;
    const hop = pose === 'celebrate' ? -7 - 3 * Math.sin(heading * 1.6) : pose === 'fail' ? 5 : 0;
    const v = -26 + hop + (working ? 2 * Math.sin(heading) : 0);
    if (pose === 'celebrate') {
      line(c, [[u + 6, v + 9], [u + 16, v - 8], [u + 14, v - 20]], p.ink, 4.5);
      line(c, [[u - 6, v + 9], [u - 16, v - 8], [u - 14, v - 20]], p.ink, 4.5);
    } else if (working) {
      line(c, [[u + 7, v + 10], [u + 20, v + 4 + 4 * Math.sin(heading * 2)]], p.ink, 4.5);
    }
    oval(c, u, v, 10, 13, p.ink);
    oval(c, u, v - 1, 8, 10.5, plant ? '#f3d092' : '#dca677');
    poly(c, [[u - 12, v - 5], [u - 7, v - 13], [u + 6, v - 13], [u + 10, v - 6], [u + 13, v - 4]],
      color, p.ink, 1.3);
    if (pose === 'fail') line(c, [[u, v + 4], [u + 6, v + 3]], p.ink, 1.4);
    else if (pose === 'celebrate') line(c, [[u, v + 3], [u + 4, v + 6], [u + 7, v + 3]], p.ink, 1.4);
    oval(c, u + 3, v - 1, 1.15, 1.15, p.ink);
    head = { x: x + u * scale, y: y + (v - 14) * scale, height: 28 * scale };
  }
  c.restore();
  return head;
}

function parcel(c, x, y, s, index, p) {
  const color = [p.accent, p.success, p.mid, p.night][index % 4];
  if (art.scene === 'mill') {
    oval(c, x, y, s * .62, s * .82, p.ink);
    oval(c, x, y - 1, s * .5, s * .68, color);
    line(c, [[x - s * .33, y + 1], [x + s * .33, y + 1]], p.surface, 1);
  } else if (art.scene === 'press') {
    poly(c, [[x - s * .73, y - s * .48], [x + s * .55, y - s * .68], [x + s * .68, y + s * .44],
      [x - s * .62, y + s * .61]], p.surface, p.ink, 1.5);
    rect(c, x - s * .39, y - s * .22, s * .76, s * .34, color);
  } else {
    rect(c, x - s * .68, y - s * .53, s * 1.36, s * 1.06, p.ink, 2);
    rect(c, x - s * .60, y - s * .45, s * 1.2, s * .9, '#d6ae77', 1);
    rect(c, x - s * .08, y - s * .43, s * .3, s * .86, color);
    line(c, [[x - s * .62, y - s * .35], [x + s * .51, y - s * .35]], p.surface, .75);
  }
}

let background;
let cachedKey;
let raceCounter;
const TICK_MS = 230;
const ACT_MS = 720;
const replayEnd = (run) => 140 + TICK_MS * run.frames.length;

// Each actor's pose revision advances whenever a new pose or a new action takes effect.
let cast = [];
let serial = 0;
let lastEffect = null;
const poses = new Map();
function pose(id, state, action, key) {
  let entry = poses.get(id);
  if (!entry || entry.state !== state || entry.key !== key) {
    entry = { state, key, revision: (entry?.revision ?? -1) + 1 };
    poses.set(id, entry);
  }
  return { state, action, revision: entry.revision };
}
function frameAt(race, age, motion) {
  const position = motion ? Math.max(0, age - 140) / TICK_MS : race.frames.length;
  return { i: Math.min(race.frames.length - 1, Math.floor(position)), u: Math.min(1, position % 1) };
}

function animateCounts(S, age, motion) {
  if (!S.race) { raceCounter = undefined; return; }
  const { i } = frameAt(S.race.player, age, motion);
  const player = document.querySelector('[data-race-count=player]');
  const bell = document.querySelector('[data-race-clock]');
  if (raceCounter?.i === i && raceCounter.race === S.race && raceCounter.node === player) return;
  raceCounter = { i, race: S.race, node: player };
  if (bell) bell.textContent = bell.textContent.replace(/\d+/, String(S.card.ticks - i - 1));
  for (const who of ['player', 'rival']) {
    const node = document.querySelector('[data-race-count="' + who + '"]');
    if (node) {
      const value = S.race[who].frames[i].count;
      node.textContent = node.textContent.replace(/\d+/, String(value));
    }
  }
}

function lanes(c, b, S, p, time, motion, replayMotion, age, effect) {
  const { x, width, rail, xs, phone } = b;
  const s = phone ? .67 : 1.16;
  for (const [index, y] of rail.entries()) {
    const start = x + width * .045;
    const last = x + width * .93;
    const lead = index ? p.mid : p.success;
    const lineUp = index ? S.card.rival : S.line;
    const run = S.race?.[index ? 'rival' : 'player'];
    const f = run ? frameAt(run, age, replayMotion) : null;
    const frame = f && run.frames[f.i];
    const next = f && run.frames[f.i + 1];
    line(c, [[start, y + 10], [last, y + 10]], p.ink, 21 * s);
    line(c, [[start, y + 10], [last, y + 10]], p.ground, 17 * s);
    const spacing = 18 * s;
    const roller = motion ? (time * (index ? 29 : 23) * s) % spacing : 0;
    c.save();
    c.beginPath();
    c.rect(start, y + 2 * s + 2, last - start, 15 * s);
    c.clip();
    c.beginPath();
    for (let xx = start - spacing + roller; xx < last + spacing; xx += spacing) {
      c.moveTo(xx + 3 * s, y + 3);
      c.lineTo(xx - 3 * s, y + 19);
    }
    c.lineWidth = 4.6 * s;
    c.strokeStyle = lead;
    c.stroke();
    c.restore();
    line(c, [[start, y + 1], [last, y + 1]], p.ink, 1.5 * s);
    const side = index ? 'rival' : 'crew';
    const finished = run && (!replayMotion || age >= replayEnd(run));
    const outcome = S.history.at(-1) ?? 0;
    for (const slot of posts) {
      const id = side + '-' + slot;
      let state = 'idle';
      let action = null;
      if (finished && S.mode === 'review' && outcome) state = (outcome > 0) === !index ? 'celebrate' : 'fail';
      else if (frame?.queue[slot].length) [state, action] = ['work', effect?.id ?? null];
      else if (!index && effect?.id === 'place-' + slot && age < ACT_MS) [state, action] = ['work', effect.id];
      const head = machinery(c, xs[slot], y, s, slot, lineUp[slot], p, time * 7, state);
      if (head) cast.push({ id, role: 'npc', ...head, ...pose(id, state, action, action && serial) });
    }
    const arrival = xs[0] - (phone ? 50 : 100);
    const gap = (xs[1] - xs[0]) / 2;
    const padX = [arrival, xs[0] + gap, xs[1] + gap, last];
    for (let i = 0; i < 2; i++) {
      const full = frame?.blocked[i];
      const px = padX[i + 1];
      const edge = full ? p.danger : p.ink;
      rect(c, px - 14 * s, y - 15 * s, 28 * s, 22 * s, edge, 3);
      rect(c, px - 12 * s, y - 13 * s, 24 * s, 18 * s, full ? '#fae08b' : p.surface, 2);
      for (let j = 0; j < S.card.bays[i]; j++) {
        const dx = (j - (S.card.bays[i] - 1) / 2) * 7 * s;
        rect(c, px + dx - 2 * s, y - 10 * s, 4 * s, 11 * s, edge, 1);
      }
      if (full) {
        line(c, [[xs[i], y + 16 * s], [px, y + 16 * s]], p.danger, 4 * s);
        if (!motion || Math.sin(time * 16) > 0) oval(c, px, y - 21 * s, 4 * s, 4 * s, p.danger);
      }
    }
    if (!frame) {
      for (let q = 0; q < 3; q++) parcel(c, arrival + q * s * 5, y - (q + .55) * 8 * s, 9 * s, q, p);
    } else {
      for (const slot of posts) {
        for (const [j, job] of frame.queue[slot].slice(0, 3).entries()) {
          if (next?.moved[slot] === job) continue;
          parcel(c, padX[slot] + j * s * 2, y - (j + .45) * 8 * s, s * 9, job, p);
        }
        const moving = next?.moved[slot];
        if (moving !== undefined && moving >= 0) {
          parcel(c, padX[slot] + (padX[slot + 1] - padX[slot]) * f.u,
            y - 7 * s - Math.sin(f.u * Math.PI) * s * 12, s * 10, moving, p);
        }
      }
    }
    rect(c, last - 6 * s, y - 27 * s, 12 * s, 36 * s, p.ink, 1);
    rect(c, last - 4 * s, y - 25 * s, 8 * s, 31 * s, lead, 1);
    oval(c, last, y - 29 * s, 3.5 * s, 3.5 * s, '#ffffd1');
    const pulse = motion ? 7 + Math.sin(time * 8 + index * 2) * 3 : 7;
    oval(c, start, y - 23 * s, pulse * s, pulse * s, index ? '#f0c87b' : '#f0b054');
    oval(c, start, y - 23 * s, 2.9 * s, 2.9 * s, p.ink);
  }
}

let staging;
let life = null;
const gestures = { hire: 'work', place: 'work', release: 'work', next: 'walk', wait: 'react' };
function dispatcher(c, b, S, p, time, motion, effect, age) {
  const scale = b.phone ? .66 : 1.04;
  const x = b.x + b.width * (b.phone ? .115 : .099);
  const y = b.rail[0] + (b.compact ? 14 : -10);
  const active = Boolean(effect && age < ACT_MS);
  const outcome = S.history.at(-1) ?? 0;
  const settled = S.mode === 'review' && S.race && (!motion || age >= replayEnd(S.race.player));
  const state = active ? gestures[effect.id.split('-')[0]] : settled && outcome ? (outcome > 0 ? 'celebrate' : 'fail') : 'idle';
  const wave = motion ? Math.sin(Math.max(0, age) * Math.PI / ACT_MS) : 1;
  const gesture = state === 'work' ? 8 + 9 * wave : 0;
  const lift = state === 'celebrate' ? 6 + (motion ? 3 * Math.sin(time * 9) : 0) : 0;
  const slump = state === 'fail' ? 6 : 0;
  const stride = state === 'walk' ? 6 * wave : 0;
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  oval(c, 0, 2, 23, 5, '#252b2833');
  c.translate(0, -lift);
  line(c, [[-9, -24], [-9 - stride, -2], [-17 - stride, -2]], p.ink, 5);
  line(c, [[6, -23], [10 + stride, -2], [18 + stride, -2]], p.ink, 5);
  poly(c, [[-19, -24], [-14, -46 + slump], [12, -46 + slump], [19, -23]], p.accent, p.ink, 2.5);
  if (state === 'celebrate') {
    line(c, [[8, -44], [20, -62], [24, -74]], p.ink, 5);
    line(c, [[-10, -44], [-22, -62], [-26, -74]], p.ink, 5);
    oval(c, 24, -76, 4, 4, '#d8a676');
    oval(c, -26, -76, 4, 4, '#d8a676');
  } else if (state === 'react') {
    line(c, [[8, -44], [18, -54], [9, -62]], p.ink, 5);
    oval(c, 9, -62, 4, 4, '#d8a676');
  } else {
    line(c, [[8, -44 + slump], [23, -39 - gesture + slump * 2], [31, -44 - gesture + slump * 2]], p.ink, 5);
    oval(c, 31, -44 - gesture + slump * 2, 4, 4, '#d8a676');
  }
  rect(c, -20, -42 + slump, 15, 17, p.ink, 2);
  rect(c, -18, -40 + slump, 11, 13, p.surface, 1);
  const tilt = motion ? Math.sin(time * 2) : 0;
  const hy = -57 + slump;
  oval(c, tilt, hy, 13, 15, p.ink);
  oval(c, tilt + 2, hy + 1, 10, 12, '#d8a676');
  poly(c, [[-15 + tilt, hy - 4], [-11 + tilt, hy - 18], [8 + tilt, hy - 18], [14 + tilt, hy - 8],
    [21 + tilt, hy - 4]], p.night, p.ink, 1.5);
  oval(c, 7 + tilt, hy, 1.6, 1.6, p.ink);
  if (state === 'celebrate') line(c, [[3 + tilt, hy + 6], [7 + tilt, hy + 9], [11 + tilt, hy + 6]], p.ink, 1.6);
  if (state === 'fail') line(c, [[3 + tilt, hy + 8], [10 + tilt, hy + 7]], p.ink, 1.6);
  c.restore();

  const root = { x, y };
  const face = { x: x + (tilt - 10) * scale, y: y + (hy - 13 - lift) * scale, width: 24 * scale, height: 25 * scale };
  const height = (75 + lift - slump) * scale;
  staging = { scene: art.scene, subjects: [{
    id: 'dispatcher', kind: 'actor', layer: c.canvas, root, height, face,
    bounds: { x: x - 20 * scale, y: y - height, width: 55 * scale, height },
    contact: { point: root, surface: { x, y } },
  }] };
  const action = active ? effect.id : null;
  cast.push({ id: 'dispatcher', role: 'player', x: face.x + face.width / 2, y: face.y, height,
    ...pose('dispatcher', state, action, action && serial) });
}
window.__GA_ART_STAGE__ = () => staging;
window.__GA_LIFE__ = () => life;

export function drawLedger(canvas, S, p) {
  const w = 640;
  const h = 250;
  const screen = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.ceil(screen.width * dpr);
  canvas.height = Math.ceil(screen.height * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  c.clearRect(0, 0, w, h);
  rect(c, 3, 3, w - 6, h - 6, p.ground, 8);
  for (const y of [35, h - 35]) {
    line(c, [[19, y], [w - 19, y]], p.ink, 2);
    for (let i = 23; i < w - 16; i += 17) oval(c, i, y + (y < 50 ? -15 : 15), 3, 3, p.surface);
  }
  S.history.forEach((outcome, i) => {
    const x = (i + .5) / S.history.length * (w - 32) + 16;
    const y = h * .5;
    const color = outcome > 0 ? p.success : outcome < 0 ? p.danger : p.night;
    oval(c, x, y, 34, 34, p.ink);
    oval(c, x, y, 30, 30, color);
    if (outcome > 0) line(c, [[x - 16, y], [x - 4, y + 12], [x + 17, y - 14]], p.surface, 6);
    else if (outcome < 0) {
      line(c, [[x - 13, y - 13], [x + 13, y + 13]], p.surface, 5);
      line(c, [[x - 13, y + 13], [x + 13, y - 13]], p.surface, 5);
    } else line(c, [[x - 15, y], [x + 15, y]], p.surface, 6);
  });
}

let bubble;
let portrait;
let spoken;
function speechCue(S, time, age, effect, replayMotion) {
  if (S.turn === 0 && time < 3.4) {
    return time < 1.7
      ? { id: 'open-1', speaker: 'rival-1', to: 'rival-2', key: 'talk.open1', kind: 'exchange' }
      : { id: 'open-2', speaker: 'rival-2', to: 'rival-1', key: 'talk.open2', kind: 'exchange' };
  }
  if (!effect) return null;
  const turn = 'turn-' + S.turn;
  // The opening tips confirm the first placements themselves; later crew answer for themselves.
  if (effect.id.startsWith('place-') && S.turn > 2 && age < 1500) {
    return { id: turn, speaker: 'crew-' + effect.id.at(-1), key: 'bark.placed', kind: 'bark' };
  }
  if (S.mode === 'review' && S.race) {
    const end = replayMotion ? replayEnd(S.race.player) : 0;
    if (age < Math.min(1200, end)) return { id: turn, speaker: 'crew-1', key: 'bark.release', kind: 'bark' };
    const outcome = S.history.at(-1) ?? 0;
    if (age >= end && age < end + 2400) {
      return { id: turn + '-result', speaker: 'rival-1', kind: 'bark',
        key: outcome > 0 ? 'bark.rivalLost' : outcome < 0 ? 'bark.rivalWon' : 'bark.tied' };
    }
  }
  return null;
}

function speak({ S, b, p, locale, time, age, effect, status, replayMotion }) {
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'annotation speech';
    bubble.setAttribute('aria-live', 'polite');
    bubble.hidden = true;
    portrait = document.createElement('canvas');
    portrait.width = portrait.height = 50;
    const words = document.createElement('span');
    words.dataset.gaLifeLine = '';
    bubble.append(portrait, words);
    document.getElementById('stage').append(bubble);
  }
  const flow = document.documentElement.dataset.gaState;
  const cue = status === 'playing' && flow !== 'ready' && flow !== 'paused' ? speechCue(S, time, age, effect, replayMotion) : null;
  const actor = cue && cast.find(({ id }) => id === cue.speaker);
  bubble.hidden = !actor;
  if (!actor) return;
  const id = cue.id + '-' + cue.key;
  const words = bubble.lastChild;
  if (spoken !== id || words.textContent !== locale[cue.key]) {
    spoken = id;
    words.textContent = locale[cue.key];
    Object.assign(bubble.dataset, { gaLifeSpeech: id, speaker: actor.id, kind: cue.kind,
      recipient: cue.to ?? '', exchange: cue.kind === 'exchange' ? 'opening' : '' });
    const c = portrait.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    const rival = actor.id.startsWith('rival');
    rect(c, 0, 0, 25, 25, rival ? p.mid : p.success, 4);
    oval(c, 12, 15, 8, 9, p.ink);
    oval(c, 12, 14, 6.5, 7.5, '#dca677');
    poly(c, [[3, 11], [6, 5], [17, 5], [20, 10], [23, 12]], rival ? p.night : p.accent, p.ink, 1);
    oval(c, 14, 14, 1.2, 1.2, p.ink);
  }
  const half = bubble.offsetWidth / 2;
  // Speakers at the first post talk to their right, so the bubble stays off the dispatcher.
  const lead = actor.id.endsWith('-0') ? actor.x - 12 + half : actor.x;
  const center = Math.min(b.x + b.width - half - 4, Math.max(b.x + half + 4, lead));
  bubble.style.left = Math.round(center) + 'px';
  bubble.style.top = Math.round(actor.y - 4) + 'px';
  bubble.style.setProperty('--tail', Math.round(actor.x - center) + 'px');
}

export function paint(c, { S, layout, p, locale, time, motion, fast, status, effect, age }) {
  const b = board(layout);
  const key = [p.pack, layout.w, layout.h, layout.dpr].join('/');
  if (key !== cachedKey) {
    cachedKey = key;
    background = document.createElement('canvas');
    background.width = layout.w;
    background.height = layout.h;
    skyline(background.getContext('2d'), b, p, layout);
  }
  c.drawImage(background, 0, 0);
  const replayMotion = motion && !fast && status === 'playing';
  if (effect !== lastEffect) {
    lastEffect = effect;
    serial++;
  }
  cast = [];
  lanes(c, b, S, p, time, motion, replayMotion, age, effect);
  dispatcher(c, b, S, p, time, motion, effect, age);
  speak({ S, b, p, locale, time, age, effect, status, replayMotion });
  // The machines are drawn in an oblique cutaway: across the line, back along their top faces, up.
  const s = b.phone ? .67 : 1.16;
  const [ox, oy] = [b.xs[0], b.rail[0] + 18 * s];
  life = { actors: cast.map(({ id, role, x, y, height, state, action, revision }) => ({ id, role, x, y, height, state, action, revision })),
    depth: { mode: 'layered', origin: { x: ox, y: oy }, across: { x: ox + 30 * s, y: oy },
      away: { x: ox + 18 * s, y: oy - 18 * s }, raised: { x: ox, y: oy - 30 * s } } };
  animateCounts(S, age, replayMotion);
  const ticking = Boolean(S.race && replayMotion && age < 140 + TICK_MS * S.race.player.frames.length);
  document.documentElement.toggleAttribute('data-ga-race-running', ticking);
  if (effect) {
    const id = effect.id;
    const at = Number(id.at(-1));
    const x = id.startsWith('place-') ? b.xs[at] : b.mid;
    const y = id.startsWith('place-') ? b.rail[0] - 29 : b.rail[0] + 7;
    if (motion) {
      sparks(c, x, y, age, p.accent, layout.phone ? .64 : 1);
      if (age < 830) {
        const a = Math.max(0, age) / 830;
        c.save();
        c.globalAlpha = .9 * (1 - a);
        c.strokeStyle = p.accent;
        c.lineWidth = 3.5;
        c.beginPath();
        c.ellipse(x, y, 24 + a * 107, 12 + a * 41, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    } else {
      poly(c, [[x, y - 14], [x + 15, y], [x, y + 14], [x - 15, y]], p.accent, p.ink, 2);
    }
  }
}
