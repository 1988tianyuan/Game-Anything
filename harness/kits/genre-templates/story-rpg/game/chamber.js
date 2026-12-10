import { line, oval, poly, rect, seeded, sparks } from './draw.js';

const tau = Math.PI * 2;
const mix = (a, b, balance) => {
  const rgb = [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - balance) +
    parseInt(b.slice(i, i + 2), 16) * balance).toString(16).padStart(2, '0'));
  return '#' + rgb.join('');
};

// One tableau for every screen: the party stands in the foreground on the left (or across the
// front on a phone), the chair sits behind the lectern, and the two townsfolk the party can call
// on stand to the right by the door. Every control is placed from these anchors. Labels and
// plates keep their pixel size, so a short screen (a small phone, or a phone on its side) packs
// the figures closer: each anchor blends from its short-screen spot to its tall-screen spot.
const blend = (h, short, tall) => Math.min(1, Math.max(0, (h - short) / (tall - short)));
export function positions({ w, h, phone }) {
  if (phone) {
    const k = blend(h, 568, 844);
    const f = (low, high) => h * (low + (high - low) * k);
    const lectern = { x: w * .5, top: f(.4, .43), width: w * .42, height: h * .075 };
    const unit = f(.125, .14), townsfolk = f(.12, .135), npcFeet = f(.5, .545);
    return { phone, short: k < 1, w, h, edge: 7, top: h * .205, horizon: f(.465, .47), bottom: h * .9, lectern,
      marker: k < .5 ? null : { x: w * .5, y: h * .232 }, door: { x: w * .83, width: w * .2 },
      tallies: [{ x: w * .5, y: f(.745, .805) + 22 }, { x: w * .5, y: f(.745, .805) + 22 }], tallyAlign: 'row',
      seatSpan: w * .62,
      cast: [
        { x: w * .17, feet: f(.745, .805), height: unit, facing: 1 },
        { x: w * .5, feet: f(.731, .79), height: unit * 1.04, facing: 1 },
        { x: w * .83, feet: f(.749, .81), height: unit * .96, facing: 1 },
        { x: w * .18, feet: npcFeet, height: townsfolk, facing: 1 },
        { x: w * .83, feet: npcFeet + h * .005, height: townsfolk, facing: -1 },
        { x: lectern.x, feet: lectern.top + lectern.height * .55, height: townsfolk, facing: 1 },
      ],
      plate: { gap: 6 + 20 * k, npcGap: 8, width: Math.min(118, (w - 36) / 3), npcWidth: Math.min(170, (w - 26) / 2) },
      wait: { x: w - 75, y: h * .945, width: 126 } };
  }
  const k = blend(h, 390, 700);
  const f = (low, high) => h * (low + (high - low) * k);
  const lectern = { x: w * .585, top: f(.46, .5), width: Math.min(w * .2, h * .34), height: h * .13 };
  const gap = 8 + 28 * k;
  return { phone, short: k < 1, w, h, edge: Math.max(24, w * .027), top: h * .215, horizon: h * .53, bottom: h * .875, lectern,
    marker: { x: w * .42, y: h * .252 }, door: { x: w * .905, width: Math.min(w * .1, h * .18) },
    tallies: [{ x: lectern.x, y: f(.66, .705) }, { x: lectern.x, y: f(.735, .75) }],
    seatSpan: lectern.width * .9,
    cast: [
      { x: w * .105, feet: f(.66, .755), height: f(.25, .29), facing: 1 },
      { x: w * .255, feet: f(.645, .725), height: f(.26, .3), facing: 1 },
      { x: w * .405, feet: f(.67, .765), height: f(.24, .28), facing: 1 },
      { x: w * .735, feet: f(.65, .735), height: f(.24, .28), facing: -1 },
      { x: w * .905, feet: f(.66, .75), height: f(.25, .29), facing: -1 },
      { x: lectern.x, feet: lectern.top + lectern.height * .55, height: f(.24, .25), facing: -1 },
    ],
    plate: { gap, npcGap: gap, width: Math.min(w * .15 - 12, 190), npcWidth: Math.min(w * .155, 200) },
    // On a short screen the pass sits under the lectern, clear of the plates on both sides.
    wait: h < 560 ? { x: lectern.x - 15, y: h - 33, width: 130 } : { x: w - 112, y: Math.max(h * .935, h - 36), width: 170 } };
}

let cached;
function background(c, layout, pos, p, art, round) {
  const { w, h, dpr, phone } = layout;
  const signature = [w, h, dpr, p.pack, round, art].join(':');
  if (cached?.signature !== signature) {
    const layer = document.createElement('canvas');
    layer.width = Math.round(w * dpr);
    layer.height = Math.round(h * dpr);
    const bg = layer.getContext('2d');
    bg.scale(dpr, dpr);
    const { edge, top, horizon, bottom, lectern } = pos;
    const wall = mix(p.night, p.mid, art === 'ward' ? .42 : .25);
    rect(bg, 0, 0, w, h, p.sky);
    rect(bg, edge, top, w - 2 * edge, bottom - top, p.ink);
    rect(bg, edge + 3, top + 4, w - 2 * edge - 6, horizon - top - 4, wall);

    if (art === 'ward') windows(bg, pos, p, wall, phone);
    else if (art === 'archive') shelves(bg, pos, p, phone);
    else observatory(bg, pos, p);
    door(bg, pos, p, art);

    const tile = mix(p.ground, p.ink, art === 'ward' ? .16 : .02);
    rect(bg, edge + 3, horizon, w - 2 * edge - 6, bottom - horizon - 3, tile);
    const vanish = lectern.x;
    for (let i = -9; i <= 9; i++) {
      line(bg, [[vanish + i * w * .05, horizon], [vanish + i * w * .14, bottom - 3]], p.ink + '38', 1);
    }
    for (let i = 1; i < 5; i++) {
      const y = horizon + (bottom - horizon) * (i / 5) ** 1.6;
      line(bg, [[edge + 3, y], [w - edge - 3, y]], p.ink + '40');
    }
    line(bg, [[edge + 3, horizon], [w - edge - 3, horizon]], p.ink, art === 'archive' ? 4 : 3);
    // A long runner leads from the party to the lectern: the leading line of the tableau.
    const rug = art === 'ward' ? p.accent : art === 'archive' ? p.mid : p.success;
    const near = bottom - 3, far = lectern.top + lectern.height;
    const half = lectern.width * .42;
    poly(bg, [[lectern.x - half, far], [lectern.x + half, far], [lectern.x + half * 2.3, near], [lectern.x - half * 2.3, near]],
      rug + 'd8', p.ink, 2);
    for (const side of [-1, 1]) {
      line(bg, [[lectern.x + side * (half - 9), far + 6], [lectern.x + side * (half * 2.3 - 14), near - 2]], p.surface + '88', 1.5);
    }
    // Grain and halftone are fixed in world coordinates so reduced-motion frames stay stable.
    if (art === 'ward' || art === 'archive') {
      const count = art === 'ward' ? 980 : 640;
      for (let i = 0; i < count; i++) {
        const px = seeded(i + 19) * w;
        const py = seeded(i + 710) * h;
        if (art === 'archive' && px + py * 1.8 < w * .82) continue;
        bg.fillStyle = p.ink + (art === 'ward' ? '22' : '34');
        bg.fillRect(px, py, art === 'ward' ? 1 + seeded(i) * 3 : 2, 1.2);
      }
    }
    cached = { signature, layer };
  }
  c.drawImage(cached.layer, 0, 0, w, h);
}

function windows(c, { w, top, horizon, phone }, p, wall) {
  const panes = phone ? 3 : 5;
  const width = w / (panes * 1.45);
  const upper = top + (horizon - top) * .2;
  const lower = horizon - (horizon - top) * .12;
  for (let i = 0; i < panes; i++) {
    const x = w * (i + .5) / panes;
    const light = mix(p.surface, p.mid, .15 + i % 2 * .11);
    c.save();
    c.beginPath();
    c.ellipse(x, upper + width * .5, width * .5, width * .5, 0, Math.PI, tau);
    c.lineTo(x + width * .5, lower);
    c.lineTo(x - width * .5, lower);
    c.closePath();
    c.clip();
    rect(c, x - width, upper - width, width * 2, lower - upper + width * 2, light);
    for (let j = 0; j < 7; j++) {
      const stem = x - .53 * width + j * width * .18;
      const y = lower - (.25 + .35 * seeded(7 * i + j)) * (lower - upper);
      line(c, [[stem, lower], [stem + width * .063, y]], p.mid, 2);
      line(c, [[stem + width * .03, y + 14], [stem - width * .09, y + 2]], p.mid, 1.5);
    }
    for (let j = -1; j <= 1; j++) line(c, [[x + j * width / 3, upper - width], [x + j * width / 3, lower]], wall, 3);
    c.restore();
    line(c, [[x - width * .58, lower], [x + width * .58, lower]], p.ink, 5);
  }
}

function shelves(c, { w, top, horizon, phone }, p) {
  const margin = w * .065;
  const rows = 4;
  for (let k = 0; k < rows; k++) {
    const y = top + (horizon - top) * (.22 + k * .19);
    line(c, [[margin, y + 10], [w - margin, y + (k % 2 ? -1 : 13)]], p.surface, 2);
    const reels = phone ? 12 : 28;
    for (let i = 0; i < reels; i++) {
      const px = margin * 1.3 + (w - margin * 2.6) * i / (reels - 1);
      const high = 10 + 16 * seeded(i * 5 + k);
      const color = [p.ground, p.mid, p.sky, p.night][Math.floor(seeded(i + 200 * k) * 4)];
      rect(c, px - (phone ? 5 : 10), y + 7 - high, phone ? 10 : 20, high, color, 2);
    }
  }
}

function observatory(c, { w, top, horizon, lectern }, p) {
  rect(c, w * .031, top + 6, w * .938, horizon - top - 8, p.mid);
  const points = Array.from({ length: 14 }, (_, i) => [w * i / 13, horizon - (horizon - top) * (.12 + seeded(i + 84) * .2)]);
  poly(c, [[0, horizon], ...points, [w, horizon]], p.success);
  const y = top + (horizon - top) * .38;
  const radius = lectern.width * .7;
  oval(c, lectern.x, y, radius, radius * .5, p.surface);
  oval(c, lectern.x, y, radius * .92, radius * .44, p.sky);
  line(c, [[lectern.x - radius, y], [lectern.x + radius, y]], p.mid, 3);
}

// The door the delegates leave by in the last scene and come back through on a recall.
function door(c, { door: d, top, horizon }, p, art) {
  const height = (horizon - top) * .72;
  const x = d.x - d.width / 2, y = horizon - height;
  rect(c, x - 6, y - 6, d.width + 12, height + 6, p.ink, [d.width * .5, d.width * .5, 0, 0]);
  rect(c, x, y, d.width, height, art === 'dome' ? p.night : mix(p.ground, p.ink, .45), [d.width * .46, d.width * .46, 0, 0]);
  line(c, [[d.x, y + 6], [d.x, horizon]], p.ink, 2);
  oval(c, d.x + d.width * .18, y + height * .6, 3, 3, p.surface);
  oval(c, d.x - d.width * .18, y + height * .6, 3, 3, p.surface);
}

function lantern(c, x, y, size, p, time, i, lit) {
  const bob = Math.sin(time * 2.6 + i) * size * .12;
  const glow = (Math.cos(time * 3 + i) + 1) * .5;
  line(c, [[x, y - size * 4], [x + bob, y - size * 1.2]], p.ink, 2);
  oval(c, x + bob, y, size * (1.7 + glow * .35), size * 1.6, p.surface + (lit ? '55' : '30'));
  rect(c, x + bob - size * .58, y - size * .8, size * 1.16, size * 1.6, p.ink, size * .21);
  rect(c, x + bob - size * .43, y - size * .57, size * .86, size * 1.12, lit ? p.surface : p.mid, size * .13);
  line(c, [[x + bob, y - size * .65], [x + bob, y + size * .66]], p.ground, 2);
}

function hangingStandards(c, { w, h, phone }, { top }, p, art, time, round) {
  const poles = phone ? [.08, .92] : [.116, .287, .713, .884];
  const width = Math.min(w * .05, h * .09);
  const height = h * (phone ? .07 : .095);
  const coat = art === 'ward' ? p.accent : art === 'archive' ? p.mid : p.success;
  for (const [i, fraction] of poles.entries()) {
    const x = w * fraction;
    const lean = Math.sin(time * 2.45 + i * 1.67 + round * .4) * width * .25;
    const lift = Math.cos(time * 2.69 + i * 1.94) * height * .105;
    const left = x - width * .5, right = x + width * .5, foot = top + 4 + height;
    poly(c, [[left, top + 4], [right, top + 4], [right + lean, foot + lift],
      [x + lean, foot - height * .22 + lift], [left + lean, foot + lift * .5]], coat, p.ink, 2);
    const markX = x + lean * .58, markY = top + 4 + height * .52 + lift * .48, r = width * .2;
    poly(c, [[markX, markY - r], [markX + r, markY], [markX, markY + r], [markX - r, markY]], p.surface);
  }
}

// The party's three specialties: ledger, seal of trust, exchange. The same mark sits on each
// party member's coat, on their reply and in the speaker's bubble, so a match reads at a glance.
export function glyph(c, type, x, y, s, color) {
  const weight = Math.max(1.2, s * .16);
  if (type === 0) {
    line(c, [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s], [x - s, y - s]], color, weight);
    for (const i of [-1, 0, 1]) line(c, [[x - s * .5, y + i * s * .47], [x + s * .35, y + i * s * .47]], color, weight);
  } else if (type === 1) {
    poly(c, [[x, y - s * 1.2], [x + s, y - s * .52], [x + s * .68, y + s * .46], [x, y + s * 1.15],
      [x - s * .68, y + s * .46], [x - s, y - s * .52]], null, color, weight);
    line(c, [[x - s * .53, y], [x, y + s * .49], [x + s * .55, y - s * .5]], color, weight);
  } else {
    line(c, [[x - s, y - s * .5], [x + s, y - s * .5], [x + s * .45, y - s * 1.0]], color, weight);
    line(c, [[x + s, y + s * .5], [x - s, y + s * .5], [x - s * .45, y + s * 1.0]], color, weight);
  }
}

// Poses: idle, work (step in with the tool raised), celebrate (both arms up), fail (slump),
// react (lean back), walk (stride toward the door and back).
function character(c, x, y, size, p, i, facing, time, pose, strength, art) {
  const breathe = Math.sin(time * 2.4 + i * 2.1) * 2.4;
  const coat = [p.accent, p.success, p.mid, p.night, p.ground, mix(p.ink, p.mid, .3)][i];
  const k = strength;
  const lean = pose === 'work' ? k * 10 : pose === 'react' ? -k * 9 : pose === 'fail' ? -k * 4 : 0;
  const drop = pose === 'fail' ? k * 9 : pose === 'celebrate' ? -k * 8 : 0;
  const stride = pose === 'walk' ? Math.sin(time * 14) * 9 * k : 0;
  oval(c, x, y, size * .24, size * .043, p.ink + '70');
  c.save();
  c.translate(x, y);
  c.scale(facing * size / 130, size / 130);
  c.transform(1, 0, -(lean + breathe * .5) * .009, 1, 0, 0);
  line(c, [[-9, -53], [-13 + stride, -9], [-18 + stride, -3]], p.ink, 9);
  line(c, [[13, -53], [12 - stride, -9], [19 - stride, -3]], p.ink, 9);
  c.translate(0, drop);
  const trim = art === 'archive' ? 3 : 1.8;
  const cape = i === 1 || i === 3;
  const b = breathe;
  poly(c, [[-14, -99 + b], [14, -99 + b], [24, -76], [cape ? 33 : 19, -31], [-15, -29], [-26, -40], [-24, -76]], coat, p.ink, trim);
  poly(c, [[-14, -98 + b], [4, -79], [-3, -57], [-17, -78]], mix(coat, p.surface, .21), p.ink, 1.4);
  if (i < 3) glyph(c, i, 2, -47, 6, p.surface);
  // Arms: the front arm carries the action, the back arm balances it.
  const front = {
    idle: [[8, -84], [20, -62], [30, -60]],
    work: [[8, -84], [24, -82 - k * 8], [40 + k * 6, -88 - k * 14]],
    celebrate: [[8, -84], [16, -104], [20, -124 - k * 6]],
    fail: [[8, -84], [12, -62], [14, -44]],
    react: [[8, -84], [22, -92], [28, -106]],
    walk: [[8, -84], [16 - stride, -62], [22 - stride, -50]],
  }[pose] ?? [[8, -84], [20, -62], [30, -60]];
  const back = pose === 'celebrate' ? [[-8, -86], [-16, -106], [-18, -124 - k * 6]] :
    pose === 'fail' ? [[-8, -84], [-12, -62], [-12, -46]] : [[-8, -84], [-14 + stride, -62], [-12 + stride, -50]];
  line(c, back, p.ink, 11);
  line(c, back, mix(coat, p.ink, .25), 7);
  line(c, front, p.ink, 12);
  line(c, front, coat, 8);
  const hand = front.at(-1);
  if (pose === 'work' && i < 3) {
    rect(c, hand[0] - 6, hand[1] - 9, 15, 15, p.surface, 2);
    glyph(c, i, hand[0] + 1.5, hand[1] - 1.5, 4.2, p.ink);
  } else oval(c, hand[0], hand[1], 5, 4.4, p.surface);
  const tilt = pose === 'fail' ? 6 * k : pose === 'react' ? -4 * k : 0;
  c.translate(0, tilt * .4);
  oval(c, 1, -111 + b, 15, 18, p.ink);
  poly(c, [[-5, -123 + b], [10, -123 + b], [15, -115 + b], [18, -111 + b], [13, -108 + b], [11, -99 + b],
    [1, -97 + b], [-8, -103 + b]], p.surface, p.ink, trim / 2);
  oval(c, 10, -114 + b + tilt * .3, 1.8, pose === 'react' ? 2.6 : 1.8, p.ink);
  const brow = pose === 'fail' ? [[6, -116 + b], [13, -119 + b]] : pose === 'celebrate' || pose === 'react'
    ? [[7, -121 + b], [13, -121 + b]] : [[7, -118 + b], [13, -117 + b]];
  line(c, brow, p.ink, 1.6);
  if (pose === 'celebrate') line(c, [[9, -105 + b], [12, -103 + b], [15, -105 + b]], p.ink, 1.4);
  if (i === 0 || i === 4) {
    poly(c, [[-19, -121 + b], [-7, -134 + b], [11, -131 + b], [16, -121 + b], [30, -118 + b], [-20, -116 + b]], coat, p.ink, trim);
  } else if (i === 1) {
    line(c, [[-14, -107 + b], [-20, -122 + b], [-7, -133 + b], [7, -128 + b], [18, -121 + b]], p.ink, 6);
    rect(c, 4, -118 + b, 13, 5.5, p.mid, 2);
  } else if (i === 2 || i === 3) {
    oval(c, -11, -126 + b, 8, 10, p.ink);
    line(c, [[-12, -118 + b], [0, -126 + b], [12, -123 + b]], p.ink, 5);
    if (i === 3) line(c, [[-14, -97], [-5, -91], [2, -98]], p.accent, 6);
  } else {
    poly(c, [[-15, -120 + b], [-10, -134 + b], [13, -135 + b], [16, -122 + b], [24, -119 + b]], p.ground, p.ink, trim);
    line(c, [[-8, -99], [0, -92], [8, -99]], p.surface, 3);
  }
  c.restore();
  const lift = (drop + tilt * .4) * size / 130;
  return { x, y: y - size - 3 + (b + lift) * size / 130, height: size, root: { x, y } };
}

function lectern(c, { lectern: L }, p, art, open, time, won) {
  const { x, top: y, width, height } = L;
  const s = width / 2;
  const front = mix(p.ground, p.night, art === 'ward' ? .23 : .08);
  oval(c, x, y + height * 1.02, s * 1.2, height * .14, p.ink + '50');
  poly(c, [[x - s, y], [x + s, y], [x + s * .86, y + height], [x - s * .86, y + height]], front, p.ink, 3);
  poly(c, [[x - s * 1.08, y + 4], [x - s * .94, y - height * .32], [x + s * .94, y - height * .32], [x + s * 1.08, y + 4]], p.ink);
  poly(c, [[x - s, y], [x - s * .88, y - height * .26], [x + s * .88, y - height * .26], [x + s, y]], p.mid);
  const cy = y - height * .14;
  if (art === 'archive') {
    for (const side of [-1, 1]) {
      const px = x + side * s * .42, r = s * (open ? .3 : .2);
      oval(c, px, cy, r, r * .5, p.surface);
      oval(c, px, cy, r * .8, r * .4, p.ink);
      for (let i = 0; i < 5; i++) {
        const a = time * (open ? 2.1 : .55) + i * tau / 5;
        oval(c, px + Math.cos(a) * r * .5, cy + Math.sin(a) * r * .25, r * .14, r * .08, p.ground);
      }
    }
  } else if (art === 'dome') {
    const radius = s * (open ? .34 : .22);
    oval(c, x, cy, radius, radius * .43, p.surface);
    line(c, [[x, cy], [x + Math.cos(time) * radius, cy + Math.sin(time) * radius * .43]], p.night, 2);
  } else {
    // The petition: a scroll that opens flat once read.
    const spread = (open ? .62 : .3) * s;
    const paper = won ? p.surface : mix(p.surface, p.sky, .25);
    poly(c, [[x - spread, cy - height * .12], [x - spread * .9, cy + height * .16],
      [x + spread, cy + height * .15], [x + spread * .9, cy - height * .11]], paper, p.ink, 1.7);
    for (let i = 0; i < (open ? 3 : 1); i++) {
      line(c, [[x - spread * .62, cy - height * .05 + i * height * .07], [x + spread * .5, cy - height * .05 + i * height * .07]],
        p.night + '99', 1.3);
    }
    oval(c, x + spread * .55, cy + height * .08, 3 + s * .05, 2 + s * .03, p.accent);
  }
}

// Every seat in the chamber as a token on the lectern's front: yes, no, undecided, empty.
function seatRow(c, { x, top, width, height }, p, S, span) {
  const pitch = Math.min(span / S.seatCount, 18);
  const start = x - (S.seatCount - 1) * pitch / 2;
  const y = top + height + pitch * 1.6;
  rect(c, start - pitch * .8, y - pitch * .7, pitch * (S.seatCount + .6), pitch * 1.4, p.ink, pitch * .5);
  for (let i = 0; i < S.seatCount; i++) {
    const px = start + i * pitch;
    const kind = i < S.yes ? 1 : i < S.yes + S.no ? -1 : i < S.present ? 0 : 2;
    if (kind === 2) {
      oval(c, px, y, pitch * .28, pitch * .28, p.danger);
      oval(c, px, y, pitch * .17, pitch * .17, p.ink);
      continue;
    }
    oval(c, px, y, pitch * .34, pitch * .34, { 1: p.success, '-1': p.danger, 0: p.surface }[kind]);
    if (kind) {
      const mark = Math.max(1, pitch * .1);
      line(c, [[px - pitch * .15, y], [px + pitch * .15, y]], p.surface, mark);
      if (kind === 1) line(c, [[px, y - pitch * .15], [px, y + pitch * .15]], p.surface, mark);
    }
  }
}

function ripple(c, from, to, p, age, good, motion, scale) {
  const color = good ? p.surface : mix(p.surface, p.danger, .45);
  if (!motion) {
    line(c, [[to.x - 14, to.y + 8], [to.x, to.y - 16], [to.x + 14, to.y + 8]], color, 3);
    return;
  }
  if (age < 0 || age > 1120) return;
  const t = age / 1120;
  const wave = 1 - (1 - t) ** 2;
  const cx = from.x + (to.x - from.x) * Math.min(1, wave * 1.6);
  const cy = from.y + (to.y - from.y) * Math.min(1, wave * 1.6) - Math.sin(t * Math.PI) * 40 * scale;
  c.save();
  c.globalAlpha = (1 - t) ** .7;
  for (let i = 0; i < 3; i++) {
    const radius = 6 + scale * (24 + i * 14) * wave;
    c.beginPath();
    c.ellipse(cx, cy, radius, radius * .58, 0, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = 2 + i * .55;
    c.stroke();
  }
  sparks(c, cx, cy, age, color, Math.max(.5, scale));
  c.restore();
}

// Who acts and who answers for each move, so every move shows on a face in the room.
export function performers(effect, speaker) {
  if (!effect) return {};
  const verdict = effect.good ? 'celebrate' : 'fail';
  switch (effect.id) {
    case 'read': return { 0: 'work', 5: 'react' };
    case 'witness': return { 0: 'work', 3: 'celebrate' };
    case 'escort': return { 2: 'work', 4: 'celebrate' };
    case 'evidence': return { 0: 'work', [speaker]: verdict };
    case 'assure': return { 1: 'work', [speaker]: verdict };
    case 'bargain': return { 2: 'work', [speaker]: verdict };
    case 'recall': return { 4: 'walk', 5: 'react' };
    case 'vote': return { 5: 'work', 0: verdict, 1: verdict, 2: verdict };
    default: return { 5: 'react' };
  }
}

export function drawChamber(c, { S, p, layout, time, motion, age, status, effect }, art, speaker) {
  const pos = positions(layout);
  const { w, phone } = layout;
  background(c, layout, pos, p, art, S.round);
  hangingStandards(c, layout, pos, p, art, time, S.round);
  const count = phone ? 3 : 5;
  for (let i = 0; i < count; i++) {
    lantern(c, w * (i + .5) / count, pos.top + (pos.horizon - pos.top) * .12, phone ? 7 : 11, p, time, i,
      status !== 'lost');
  }
  const strength = motion ? (age >= 0 && age < 920 ? Math.sin(Math.min(1, age / 300) * Math.PI / 2) : 0) : (age < 1300 ? 1 : 0);
  const acting = strength > .1 ? performers(effect, speaker) : {};
  const actors = [];
  const draw = (i) => {
    const spot = pos.cast[i];
    // The porter waits at the door while the chamber is short, and walks back in on a recall.
    const returning = effect?.id === 'recall' && motion && age >= 0 && age < 920 ? 1 - age / 920 : 0;
    const away = i === 4 ? (S.mode === 'vote' && S.present < S.quorum ? 1 : returning) : 0;
    const pose = acting[i] ?? 'idle';
    const shown = character(c, spot.x + away * spot.height * .12, spot.feet, spot.height, p, i, spot.facing,
      time, pose, pose === 'idle' ? 0 : strength, art);
    actors.push({ id: 'actor-' + i, player: i < 3, ...shown, pose, action: pose === 'idle' ? '' : effect.id,
      contact: { point: { x: shown.root.x, y: shown.root.y }, surface: { x: shown.root.x, y: spot.feet } } });
  };
  draw(5);
  lectern(c, pos, p, art, S.mode !== 'read', time, status === 'won');
  if (S.mode === 'debate' || S.mode === 'vote') seatRow(c, pos.lectern, p, S, pos.seatSpan);
  [3, 4, 1, 0, 2].sort((a, b) => pos.cast[a].feet - pos.cast[b].feet).forEach(draw);
  actors.sort((a, b) => a.id.localeCompare(b.id));
  if (effect && strength > 0) {
    const from = { evidence: 0, assure: 1, bargain: 2, witness: 0, escort: 2, recall: 4, read: 0, vote: 5 }[effect.id];
    const to = { evidence: speaker, assure: speaker, bargain: speaker, witness: 3, escort: 4, recall: 5, read: 5, vote: 1 }[effect.id];
    if (from !== undefined && to !== undefined) {
      const a = pos.cast[from], b = pos.cast[to];
      ripple(c, { x: a.x, y: a.feet - a.height * .6 }, { x: b.x, y: b.feet - b.height * .6 }, p, age, effect.good,
        motion, a.height / 220);
    }
  }
  if (status !== 'playing') {
    const { x, top } = pos.lectern;
    const halo = pos.lectern.width * 1.3;
    c.save();
    c.globalAlpha = .5 + (motion ? Math.sin(time * 2.5) * .06 : 0);
    const glow = c.createRadialGradient(x, top, 5, x, top, halo);
    glow.addColorStop(0, status === 'won' ? p.surface : p.danger);
    glow.addColorStop(1, (status === 'won' ? p.surface : p.danger) + '00');
    rect(c, x - halo, top - halo, halo * 2, halo * 2, glow);
    c.restore();
  }
  return actors;
}
