const W = 760;
const H = 380;
const pixels = document.createElement('canvas');
const pixelContext = pixels.getContext('2d', { alpha: false });
const TAU = Math.PI * 2;
const channel = (color, i) => Number.parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
const blend = (a, b, fraction) => '#' + [0, 1, 2].map((i) =>
  Math.round(channel(a, i) * (1 - fraction) + channel(b, i) * fraction).toString(16).padStart(2, '0')).join('');

function box(c, x, y, w, h, fill, stroke, line = 2) {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.strokeRect(x, y, w, h); }
}
function path(c, points, fill, stroke, line = 2) {
  c.beginPath();
  for (const [i, [x, y]] of points.entries()) {
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
}
function disc(c, x, y, radius, fill, stroke, line = 2) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
}
function ellipse(c, x, y, rx, ry, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function orchard(c, p, heat, time) {
  box(c, 0, 0, W, H, p.sky);
  disc(c, 592, 106, 52, blend(p.sky, p.danger, 0.24 + heat * 0.24));
  path(c, [[0, 182], [88, 118], [162, 143], [215, 108], [322, 167], [401, 137], [500, 180],
    [600, 144], [703, 122], [760, 162], [760, 300], [0, 300]], blend(p.sky, p.mid, 0.43));
  path(c, [[0, 223], [112, 174], [221, 192], [299, 163], [419, 214], [515, 167], [602, 188], [760, 151], [760, 320], [0, 320]], p.ground);
  path(c, [[0, 265], [171, 214], [343, 225], [504, 199], [760, 228], [760, 380], [0, 380]], blend(p.ground, p.accent, 0.35));
  for (let i = 0; i < 9; i++) {
    const x = i * 87 - 11;
    path(c, [[x, 238], [x + 42, 225], [x + 117, 261], [x + 90, 283]], blend(p.ground, p.sky, 0.33));
  }

  // Glazed roof and beds in section.
  const frame = [[299, 199], [358, 123], [593, 113], [683, 191], [683, 268], [299, 289]];
  path(c, frame, blend(p.sky, p.mid, 0.24), p.ink, 4);
  path(c, [[301, 200], [359, 124], [592, 113], [683, 192], [577, 164], [369, 173]], blend(p.surface, p.mid, 0.29), p.ink, 3);
  path(c, [[361, 126], [369, 174], [368, 285]], null, p.ink, 2);
  path(c, [[592, 115], [577, 166], [577, 273]], null, p.ink, 2);
  for (let i = 0; i < 5; i++) {
    const x = 400 + i * 36;
    path(c, [[x, 125], [x + 7, 173], [x + 7, 250]], null, blend(p.ink, p.mid, 0.5));
  }
  path(c, [[301, 267], [638, 243], [683, 264], [683, 292], [302, 312]], p.accent, p.ink, 3);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 10; i++) {
      const x = 329 + i * 33 + row * 17;
      const y = 251 - i * 2 + row * 15;
      const sway = Math.sin(time * 1.8 + i + row) * 2;
      ellipse(c, x + 1, y + 5, 7, 4, p.ink);
      path(c, [[x, y + 5], [x + sway, y - 12]], null, p.accent, 2);
      ellipse(c, x - 5 + sway, y - 2, 7, 4, row === 2 ? p.ground : p.success);
      ellipse(c, x + 5 + sway, y - 8, 6, 4, blend(p.ground, p.success, .26 + heat * 0.35));
    }
  }
  path(c, [[303, 306], [644, 288], [682, 301], [343, 322]], blend(p.accent, p.night, .4), p.ink, 2);
}

function kiln(c, p, heat, time) {
  box(c, 0, 0, W, H, blend(p.sky, p.surface, .3));
  for (let row = 0; row < 8; row++) {
    const y = 43 * row + 20;
    path(c, [[0, y], [760, y]], null, blend(p.ink, p.surface, .82));
    for (let i = 0; i < 10; i++) {
      const x = i * 82 + (row % 2) * 29;
      path(c, [[x, y], [x - 2, y + 41]], null, blend(p.ink, p.surface, .86));
    }
  }
  path(c, [[0, 275], [760, 243], [760, 380], [0, 380]], p.ground, p.ink, 3);
  path(c, [[175, 316], [625, 314], [725, 276], [380, 263]], blend(p.accent, p.surface, .35));
  const arch = (color, stroke) => {
    c.beginPath();
    c.moveTo(295, 278);
    c.lineTo(295, 184);
    c.bezierCurveTo(294, 88, 605, 52, 662, 166);
    c.lineTo(661, 260);
    c.lineTo(295, 278);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 4; c.stroke(); }
  };
  arch(blend(p.danger, p.surface, .38), p.ink);
  c.save();
  c.translate(42, 42);
  c.scale(.85, .82);
  arch(p.night, p.ink);
  c.restore();
  for (let i = 0; i < 7; i++) {
    const x = 327 + i * 45, y = 180 - 24 * Math.sin(i / 6 * Math.PI);
    path(c, [[x, 269], [x, y - 22]], null, blend(p.ink, p.danger, .3), 2);
  }
  for (const y of [207, 248]) {
    path(c, [[319, y + 11], [596, y - 5], [639, y + 5], [371, y + 20]], p.mid, p.ink, 2);
    for (let i = 0; i < 6; i++) {
      const x = 366 + i * 43, top = y + 2 - i * 2;
      path(c, [[x-11, top - 13], [x-6, top - 4], [x-7, top + 3], [x+11, top + 3],
        [x+12, top - 5], [x+8, top - 12]], blend(p.surface, p.danger, .28 + (i % 2) * .25), p.ink, 1);
      ellipse(c, x, top - 13, 10, 3, p.sky);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = 475 + i * 22, y = 270 - i * 1.6;
    const lick = 9 + 14 * heat + 4 * Math.sin(i * 2 + time * 5);
    path(c, [[x - 12, y], [x - 6, y - lick * .7], [x, y - lick], [x + 10, y], [x, y + 4]],
      blend(p.danger, p.sky, .21 + i % 3 * .17));
  }
  for (let y = 266; y < 332; y += 8) {
    for (let x = 27 + (y % 3) * 7; x < 739; x += 17) {
      path(c, [[x, y + 4], [x + 6, y - 3]], null, blend(p.ink, p.ground, .61), .75);
    }
  }
}

function observatory(c, p, heat, time) {
  const sky = blend(p.night, p.mid, .14);
  box(c, 0, 0, W, H, sky);
  for (let i = 0; i < 58; i++) {
    const x = (i * 137 + 43) % W;
    const y = 42 + (i * 79) % 145;
    box(c, x, y, i % 7 === 0 ? 8 : 4, 4, blend(sky, p.sky, .24 + (.25 + .12 * Math.sin(time + i)) * (i % 3)));
  }
  disc(c, 641, 119, 30, p.surface);
  disc(c, 653, 111, 26, sky);
  path(c, [[0, 204], [72, 167], [157, 209], [228, 141], [306, 183], [373, 152], [487, 212], [595, 173], [760, 218], [760, 323], [0, 323]], blend(p.mid, p.night, .52));
  path(c, [[0, 250], [100, 216], [198, 256], [308, 205], [426, 250], [521, 222], [760, 268], [760, 380], [0, 380]], blend(p.accent, p.night, .46));
  path(c, [[0, 287], [176, 275], [315, 285], [501, 264], [760, 285], [760, 380], [0, 380]], p.night);
  path(c, [[340, 258], [345, 194], [364, 171], [385, 140], [428, 115], [527, 108], [582, 128],
    [614, 152], [641, 194], [653, 260]], p.mid, p.ink, 4);
  path(c, [[350, 248], [359, 202], [376, 179], [410, 162], [480, 144], [532, 146], [590, 165], [616, 201], [628, 249]],
    blend(p.night, p.ink, .2), p.ink, 4);
  path(c, [[441, 117], [456, 141], [541, 144], [532, 111]], blend(p.surface, p.mid, .36), p.ink, 4);
  box(c, 337, 252, 323, 25, p.ground, p.ink, 5);
  for (let i = 0; i < 7; i++) box(c, 354 + 43 * i, 276, 11, 18, p.ink);
  path(c, [[478, 244], [495, 204], [520, 245]], null, p.ground, 7);
  path(c, [[481, 218], [472, 203], [543, 163], [559, 180]], blend(p.surface, p.accent, .28), p.ink, 4);
  path(c, [[547, 162], [561, 156], [573, 176], [559, 184]], p.mid, p.ink, 3);
  for (let i = 0; i < 4; i++) {
    const slide = (time * 11 + 15 * i) % 60;
    path(c, [[556 + slide / 2, 209 - slide], [573 + slide, 204 - slide], [582 + slide, 217 - slide]],
      null, blend(sky, p.mid, .26 + heat * .53), 3);
  }
  box(c, 77, 214, 87, 83, blend(p.mid, p.night, .45), p.ink, 4);
  box(c, 87, 228, 35, 29, blend(p.sky, p.mid, .24), p.ink, 3);
  path(c, [[67, 219], [92, 188], [153, 188], [179, 219]], blend(p.ground, p.night, .45), p.ink, 3);
}

const sites = { orchard, kiln, observatory };
const MOVES = [-0.5, -0.25, 0, 0.25, 0.5];
const SIGNALS = ['tighten', 'steady', 'ease', null];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// One screen layout drives both the painted props and the clickable controls that sit on them.
export function layout(w, h) {
  const phone = w < 700 && h >= w;
  const u = phone ? w / 390 : Math.min(w / 1280, h / 800);
  const s = phone ? 0.8 * w / 390 : w / W;
  const x0 = phone ? w / 2 - 491 * s : 0;
  const y0 = phone ? Math.round(h * 0.27) : h - H * s;
  const B = (x, y) => ({ x: x0 + x * s, y: y0 + y * s });
  const ground = phone ? h - 120 * u : Math.min(h - 22 * u, B(0, 300).y);
  const fan = phone ? { x: 70 * u, y: ground - 70 * u, r: 40 * u }
    : { x: Math.max(B(150, 0).x, 230 * u), y: ground - 110 * u, r: 62 * u };
  // The throttle rail: one notch per fan order, slow on the left, fast on the right.
  const knob = { w: Math.max(52, Math.round((phone ? 60 : 70) * u)), h: Math.max(48, Math.round((phone ? 48 : 56) * u)) };
  const pitch = knob.w + Math.max(12, (phone ? 12 : 14) * u);
  const rail = phone ? { x: w / 2, y: h - 52 * u } : { x: fan.x, y: fan.y - fan.r - 70 * u };
  rail.x = Math.max(rail.x, 2 * pitch + knob.w / 2 + 12);
  const stops = MOVES.map((move, i) => ({ move, x: rail.x + (i - 2) * pitch, y: rail.y }));
  rail.left = stops[0].x - knob.w / 2 - 10 * u;
  rail.right = stops[4].x + knob.w / 2 + 10 * u;
  const flagW = Math.max(96, Math.round((phone ? 100 : 150) * u)), flagH = Math.max(48, Math.round(48 * u));
  const mast = { x: w - (phone ? 20 : 42) * u, base: ground + 2 * u };
  mast.top = mast.base - (phone ? 300 : 350) * u;
  const step = flagH + Math.max(10, 12 * u);
  const flags = SIGNALS.map((signal, i) => ({ signal, x: mast.x - 10 * u - flagW / 2,
    y: mast.top + 30 * u + flagH / 2 + i * step, w: flagW, h: flagH }));
  const ductEnd = B(661, 183), ductStart = B(319, 201);
  const duct = phone
    ? (() => {
      const x = fan.x + fan.r * 0.2;
      const t = (x - ductStart.x) / (ductEnd.x - ductStart.x);
      const join = { x, y: ductStart.y + t * (ductEnd.y - ductStart.y) };
      return { path: [{ x, y: fan.y - fan.r }, join, ductEnd], beads: [join, ductEnd] };
    })()
    : { path: [{ x: fan.x + fan.r, y: fan.y }, { x: ductStart.x, y: fan.y }, ductStart, ductEnd], beads: [ductStart, ductEnd] };
  const crew = [
    { id: 'fan-hand', x: phone ? fan.x + fan.r + 22 * u : fan.x - fan.r - 46 * u, y: ground, size: (phone ? 0.86 : 1.18) * u, faces: phone ? -1 : 1 },
    { id: 'signaller', x: phone ? flags[0].x - flagW / 2 - 30 * u : mast.x - 52 * u, y: ground, size: (phone ? 0.86 : 1.18) * u, faces: phone ? 1 : -1 },
  ];
  const gauge = phone ? { x: B(560, 0).x, top: B(0, 128).y, bottom: B(0, 268).y, w: 13 * u }
    : { x: B(590, 0).x, top: B(0, 132).y, bottom: B(0, 262).y, w: 16 * u };
  return { w, h, phone, u, s, x0, y0, B, ground, fan, knob, rail, stops, mast, flags, duct, crew, gauge };
}

function bandTransform(c, L) {
  c.translate(L.x0, L.y0);
  c.scale(L.s, L.s);
}

function backdrop(c, L, p, theme, heat, time) {
  const topColor = { orchard: p.sky, kiln: blend(p.sky, p.surface, .3), observatory: blend(p.night, p.mid, .14) }[theme.scene];
  const footColor = { orchard: blend(p.ground, p.accent, 0.35), kiln: p.ground, observatory: p.night }[theme.scene];
  box(c, 0, 0, L.w, L.y0 + 2, topColor);
  box(c, 0, L.y0 + H * L.s - 2, L.w, L.h, footColor);
  c.save();
  bandTransform(c, L);
  sites[theme.scene](c, p, heat, time);
  if (theme.texture === 'hatch' && theme.scene !== 'kiln') {
    for (let x = 5; x < W; x += 12) path(c, [[x, 321], [x + 17, 301]], null, blend(p.ink, p.surface, .67), 1);
  }
  c.restore();
  if (theme.scene !== 'observatory') {
    // Clouds drift across the open sky above the site.
    const span = L.w + 240 * L.u;
    for (let i = 0; i < 4; i++) {
      const x = ((i * 0.29 + 0.07) * span + time * (6 + i * 2.5) * L.u) % span - 120 * L.u;
      const y = L.y0 * (0.55 + 0.32 * ((i * 7) % 3) / 2) + 30 * L.u;
      const k = (0.7 + (i % 3) * 0.2) * L.u;
      for (const [dx, dy, r] of [[-26, 4, 16], [0, -6, 22], [26, 2, 17], [8, 8, 15]]) ellipse(c, x + dx * k, y + dy * k, r * k * 1.25, r * k, blend(p.surface, p.sky, .35));
    }
  }
  if (theme.scene === 'orchard') {
    // Orchard rows run on into the foreground so the world reaches the screen edges.
    const rows = L.phone ? 4 : 2;
    for (let r = 0; r < rows; r++) {
      const y = L.y0 + H * L.s + (r + .6) * (L.h - L.y0 - H * L.s) / (rows + .4);
      if (!Number.isFinite(y) || y > L.h) continue;
      for (let x = 14 * L.u + (r % 2) * 22 * L.u; x < L.w; x += 44 * L.u) {
        ellipse(c, x, y + 4 * L.u, 12 * L.u, 4 * L.u, blend(footColor, p.ink, .18));
        ellipse(c, x, y - 3 * L.u + Math.sin(time * 1.3 + x) * L.u, 10 * L.u, 7 * L.u, blend(footColor, p.success, .45));
      }
    }
  }
}

// The heat gauge on the glass: target band, current heat, the outlook and the emergency line.
function thermometer(c, L, p, S, config, forecast) {
  const { target } = config.dynamics;
  const low = target - 6, high = target + config.crisis.highReading + 1;
  const { x, top, bottom, w } = L.gauge;
  const y = (value) => bottom - (clamp(value, low, high) - low) / (high - low) * (bottom - top);
  box(c, x - w / 2 - 3, top - 4, w + 6, bottom - top + 8, p.surface, p.ink, 2);
  box(c, x - w / 2, y(target + S.tolerance), w, y(target - S.tolerance) - y(target + S.tolerance), blend(p.surface, p.success, .45));
  path(c, [[x - w, y(target + config.crisis.highReading)], [x + w, y(target + config.crisis.highReading)]], null, p.danger, 3);
  const hot = Math.abs(S.reading - target) > S.tolerance;
  box(c, x - w / 4, y(S.reading), w / 2, bottom - y(S.reading), hot ? p.danger : p.ink);
  disc(c, x, bottom + w * .7, w * .9, hot ? p.danger : p.ink, p.ink, 2);
  path(c, [[x + w / 2 + 3, y(forecast.reading)], [x + w * 1.4, y(forecast.reading) - 5], [x + w * 1.4, y(forecast.reading) + 5]],
    p.accent, p.ink, 1.5);
}

function crewMember(c, p, member, tune, time, lift, pose) {
  const { x, y, size: k, faces } = member;
  const bob = pose === 'idle' ? Math.sin(time * 2.4 + x) * 1.2 * k : 0;
  const skin = blend(p.sky, p.danger, tune ? .33 : .48);
  const coat = tune ? p.accent : p.mid;
  const f = faces;
  ellipse(c, x, y, 20 * k, 5 * k, blend(p.night, p.ground, .38));
  path(c, [[x - 7 * k, y - 22 * k], [x - 8 * k, y - 3 * k], [x - 15 * k, y - 1 * k]], null, p.ink, 6 * k);
  path(c, [[x + 7 * k, y - 21 * k], [x + 9 * k, y - 3 * k], [x + 16 * k, y - 1 * k]], null, p.ink, 6 * k);
  const top = y - 47 * k + bob;
  path(c, [[x - 12 * k, top + 2 * k], [x + 11 * k, top], [x + 14 * k, y - 21 * k], [x - 13 * k, y - 20 * k]], coat, p.ink, 2);
  const head = { x: x + 2 * f * k, y: top - 7 * k };
  disc(c, head.x, head.y, 9 * k, skin, p.ink, 2);
  disc(c, head.x + 4 * f * k, head.y - 1 * k, 1.4 * k, p.ink);
  path(c, [[head.x - 12 * k, head.y - 2 * k], [head.x - 8 * k, head.y - 12 * k], [head.x + 8 * k, head.y - 12 * k],
    [head.x + 13 * k, head.y - 2 * k]], tune ? p.ground : p.surface, p.ink, 2);
  // Arm: raised while working the dial or the halyard, a shrug for "stay silent", resting otherwise.
  const reach = pose === 'idle' ? 0 : lift;
  const hand = { x: x + f * (19 - (pose === 'react' ? 6 : 0)) * k, y: top + (pose === 'react' ? -4 : 8 - reach) * k };
  path(c, [[x + f * 8 * k, top + 5 * k], [x + f * 15 * k, top + (pose === 'idle' ? 18 : 8 - reach / 2) * k], [hand.x, hand.y]], null, coat, 6 * k);
  disc(c, hand.x, hand.y, 3.2 * k, skin);
  const faceBox = { x: head.x - 9 * k, y: head.y - 9 * k, width: 18 * k, height: 18 * k };
  const height = y - (head.y - 12 * k);
  return { face: faceBox, height, top: head.y - 12 * k,
    bounds: { x: x - 16 * k, y: head.y - 12 * k, width: 32 * k, height }, root: { x, y } };
}

function fanUnit(c, p, L, shape, setting, time, flash, stops, chosen) {
  const { x, y, r } = L.fan;
  const u = L.u;
  box(c, x - r * 1.2, y + r * .55, r * 2.4, L.ground - y - r * .55, blend(p.accent, p.night, .32), p.ink, 3);
  for (let i = 0; i < 6; i++) {
    box(c, x - r * .9 + i * r * .3, y + r * 1.25 - i * r * .06, r * .18, r * .25 + i * r * .06,
      i < setting / 2 ? p.surface : blend(p.night, p.accent, .22), p.ink, 1);
  }
  // Throttle rail on two posts above the fan; the lever rests in the notch just ordered.
  const { rail } = L;
  const postTop = rail.y + L.knob.h / 2;
  for (const px of [rail.left + 14 * u, rail.right - 14 * u]) {
    path(c, [[px, postTop], [px, Math.max(postTop, y - r * .2)]], null, p.ink, 4 * u);
  }
  box(c, rail.left, rail.y - 9 * u, rail.right - rail.left, 18 * u, blend(p.accent, p.night, .25), p.ink, 2);
  box(c, rail.left + 10 * u, rail.y - 2 * u, rail.right - rail.left - 20 * u, 4 * u, p.night);
  for (const stop of stops) {
    path(c, [[stop.x, rail.y + 9 * u], [stop.x, rail.y + 16 * u]], null, p.ink, 2);
  }
  disc(c, x, y, r, p.night, p.ink, 4);
  disc(c, x, y, r * .82, blend(p.mid, p.sky, .21), p.ink, 2);
  c.save();
  c.translate(x, y);
  c.rotate(shape === 'rotor' ? setting * .44 + time * (1.3 + setting * 0.42) : setting * .42 + flash * .18);
  const k = r / 47;
  c.scale(k, k);
  if (shape === 'rotor') {
    for (let i = 0; i < 5; i++) {
      c.rotate(TAU / 5);
      path(c, [[-5, 1], [-25, -11], [-23, -27], [-10, -26], [5, -5]], p.accent, p.ink, 1);
    }
  } else if (shape === 'wheel') {
    disc(c, 0, 0, 31, null, p.surface, 6);
    for (let i = 0; i < 6; i++) {
      path(c, [[0, 0], [29, 0]], null, p.ink, 4);
      c.rotate(TAU / 6);
    }
  } else {
    for (let i = -2; i <= 2; i++) box(c, 10 * i - 4, -19 + 1.4 * i, 8, 38 - Math.abs(i) * 3, p.accent, p.ink, 1);
  }
  disc(c, 0, 0, 8, p.surface, p.ink, 2);
  c.restore();
  if (chosen !== null) {
    const target = stops.find((stop) => stop.move === chosen);
    path(c, [[target.x, rail.y], [target.x, rail.y - L.knob.h * .9]], null, p.ink, 5 * u);
    disc(c, target.x, rail.y - L.knob.h * .9, 9 * u, p.danger, p.ink, 2);
    if (flash > 0) disc(c, target.x, rail.y, (12 + (1 - flash) * 26) * u, null, p.accent, 2 + flash * 4);
  }
}

function duct(c, p, L, S, config, time, orderPulse, settlement) {
  const pts = L.duct.path.map(({ x, y }) => [x, y]);
  const u = L.u;
  path(c, pts, null, p.ink, 26 * u);
  path(c, pts, null, blend(p.mid, p.surface, .46), 18 * u);
  path(c, pts.map(([x, y]) => [x, y - 3 * u]), null, p.surface, 2);
  const delays = config.dynamics.lag.map(({ turns }) => turns);
  const last = delays.at(-1);
  const [a, b] = L.duct.beads;
  const at = (i) => ({ x: a.x + (b.x - a.x) * (0.08 + i / last * 0.84), y: a.y + (b.y - a.y) * (0.08 + i / last * 0.84) });
  for (let i = 0; i <= last; i++) {
    const { x, y } = at(i);
    const order = S.orders.find(({ period }) => S.period - period === i);
    const arriving = order && delays.includes(i);
    const fill = order ? (order.move > 0 ? p.mid : order.move < 0 ? p.danger : p.surface) : blend(p.mid, p.surface, .65);
    const size = (order ? 7 + Math.abs(order.move) * 10 : 5) * u;
    disc(c, x, y, size + 3 * u, p.ink, arriving ? p.accent : p.surface, arriving ? 3 : 1.5);
    disc(c, x, y, size + (arriving ? Math.sin(time * 5 + i) * 1.2 * u : 0), fill);
    if (order?.move) {
      path(c, [[x - 3 * u, y], [x + 3 * u, y]], null, p.surface, 2);
      if (order.move > 0) path(c, [[x, y - 3 * u], [x, y + 3 * u]], null, p.surface, 2);
    }
  }
  if (orderPulse > 0) {
    const t = 1 - orderPulse;
    const { x, y } = at(0);
    const from = L.duct.path[0];
    disc(c, from.x + (x - from.x) * t, from.y + (y - from.y) * t, (5 + orderPulse * 4) * u, p.surface, p.danger, 2);
  }
  if (settlement > 0) {
    for (const i of delays) {
      const { x, y } = at(i);
      disc(c, x, y, (12 + (1 - settlement) * 20) * u, null, blend(p.surface, p.danger, settlement), Math.max(1, settlement * 4));
    }
  }
}

function mastProp(c, p, L, shape, flash, guidance, live) {
  const { x, top, base } = L.mast;
  const u = L.u;
  path(c, [[x, base], [x, top]], null, p.ink, 6 * u);
  disc(c, x, top, 5 * u, p.accent, p.ink, 2);
  const colors = { tighten: p.danger, ease: p.mid, steady: p.success };
  for (const station of L.flags) {
    path(c, [[x - 8 * u, station.y], [x + 4 * u, station.y]], null, p.ink, 3 * u);
  }
  const at = L.flags.find((station) => station.signal === (guidance ?? null)) ?? L.flags.at(-1);
  const y = at.y - at.h / 2 + 4 * u;
  const len = (guidance ? 54 : 26) * u;
  const color = guidance ? colors[guidance] : blend(p.surface, p.night, .25);
  if (flash > 0) disc(c, x - len / 2, y + 14 * u, (20 + (1 - flash) * 26) * u, null, color, 2 + flash * 5);
  if (shape === 'flag' || !guidance) {
    path(c, [[x - 2 * u, y], [x - len, y + 6 * u + flash * 4 * u], [x - len, y + 28 * u], [x - 2 * u, y + 22 * u]], color, p.ink, 2);
  } else if (shape === 'bell') {
    path(c, [[x - 2 * u, y], [x - 18 * u, y + 2 * u], [x - 26 * u, y + 24 * u], [x + 6 * u, y + 24 * u]], color, p.ink, 2);
  } else {
    box(c, x - 30 * u, y, 26 * u, 30 * u, p.night, p.ink, 3);
    box(c, x - 25 * u, y + 5 * u, 16 * u, 20 * u, color, p.ink, 2);
  }
  if (live) {
    // The halyard runs down to the signaller while a signal is due.
    path(c, [[x - 3 * u, top + 8 * u], [x - 3 * u, base - 40 * u]], null, blend(p.ink, p.surface, .4), 1.5);
  }
}

let painted = null;
const witness = { scene: 'policy-site', crew: [] };

window.__GA_ART_STAGE__ = () => painted ? { scene: witness.scene, subjects: painted.subjects } : null;
window.__GA_LIFE__ = () => painted ? { actors: painted.actors } : null;

function world(c, options) {
  const { S, config, theme, p, time, age, actionId, layout: L, forecast, canvas, pressing } = options;
  const diff = S.reading - config.dynamics.target;
  const heat = Math.max(0, Math.min(1, .32 + diff * .14));
  const flash = Math.max(0, 1 - age / 570);
  const order = Object.hasOwn(window.GAME_RULES.moves, actionId);
  const said = Object.hasOwn(window.GAME_RULES.statements, actionId);
  const orderPulse = order ? flash : 0;
  const settlement = said ? flash : 0;
  backdrop(c, L, p, theme, heat, time);
  thermometer(c, L, p, S, config, forecast);
  duct(c, p, L, S, config, time, orderPulse, settlement);
  const chosen = S.stage === 'press' ? (S.orders.at(-1)?.move ?? null) : null;
  fanUnit(c, p, L, theme.instrument, S.instrument, time, orderPulse, L.stops, chosen);
  mastProp(c, p, L, theme.signal, settlement, S.stage === 'press' ? S.lastGuidance : S.promise, pressing);
  // A crew member keeps working for a moment after the action they carried out.
  const working = age < 900;
  const poses = [
    order && working ? (window.GAME_RULES.moves[actionId] === 0 ? 'react' : 'work') : 'idle',
    said && working ? (actionId === 'no-comment' ? 'react' : 'work') : 'idle',
  ];
  const lifts = [orderPulse * 12 + (poses[0] === 'work' ? 10 : 0), settlement * 16 + (poses[1] === 'work' ? 14 : 0)];
  const actors = [], subjects = [];
  L.crew.forEach((member, i) => {
    const g = crewMember(c, p, member, i === 0, time, lifts[i], poses[i]);
    const acted = i === 0 ? order : said;
    const id = member.id;
    witness.crew[i] ??= { revision: 0, action: '', stamp: null };
    if (acted && working && witness.crew[i].stamp !== options.stamp) {
      witness.crew[i] = { revision: witness.crew[i].revision + 1, action: actionId, stamp: options.stamp };
    }
    actors.push({ id, role: 'npc', x: member.x, y: g.top, height: g.height, state: poses[i],
      revision: witness.crew[i].revision, action: witness.crew[i].action });
    subjects.push({ id, kind: 'actor', layer: canvas, root: g.root, height: g.height, face: g.face, bounds: g.bounds,
      contact: { point: { x: g.root.x, y: g.root.y }, surface: { x: g.root.x, y: L.ground } } });
  });
  subjects.push({ id: 'fan', kind: 'target', layer: canvas,
    bounds: { x: L.fan.x - L.fan.r, y: L.fan.y - L.fan.r, width: L.fan.r * 2, height: L.fan.r * 2 } });
  if (S.outcome) {
    const color = S.outcome === 'won' ? p.success : p.danger;
    box(c, 0, L.h - 12 * L.u, L.w, 12 * L.u, color);
    disc(c, L.mast.x, L.mast.top, 11 * L.u, color, p.surface);
  }
  return { actors, subjects };
}

export function paint(c, options) {
  const { w, h, theme } = options;
  if (!options.S || !w || !h) return;
  const L = options.layout;
  if (theme.texture === 'pixel') {
    const pw = Math.max(1, Math.round(w / 4)), ph = Math.max(1, Math.round(h / 4));
    if (pixels.width !== pw || pixels.height !== ph) { pixels.width = pw; pixels.height = ph; }
    pixelContext.setTransform(.25, 0, 0, .25, 0, 0);
    painted = world(pixelContext, options);
    c.imageSmoothingEnabled = false;
    c.drawImage(pixels, 0, 0, w, h);
  } else painted = world(c, { ...options, layout: L });
}
