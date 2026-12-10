// The yard fills the screen. One layout places both the painted props and the DOM objects on them,
// so the pennant pole, the bowl plank and the instrument tags line up at every size.
const artWidth = 640;
const artHeight = 372;
// The kiln group is authored in the 640×372 sketch space; this point sits on the ground at the kiln mouth.
const kilnBase = [354, 279];

export function layoutFor(w, h) {
  if (w < 740) return h < 700 ? pocket(w, h) : portrait(w, h);
  return h < 520 ? strip(w, h) : landscape(w, h);
}

// Short landscape screens (a phone on its side): one HUD band on top, the trace board and today's slip
// on the left, the tags in a row, the pennant pole low on the right and the bowls along the bottom,
// so the strip above the flags stays clear for the first-call prompt.
function strip(w, h) {
  const u = Math.min(w / 1280, h / 800), s = h / 390;
  const bowlH = 60, bowlY = h - 8 - bowlH;
  const bowlW = Math.min(108, (w - 170 - 5 * 8) / 6);
  const flagW = 112, flagH = 44, poleX = w - 24;
  const flagsTop = h - 8 - (3 * flagH + 16);
  const kiln = { x: w * 0.44, y: bowlY - 22, k: 0.78 * s };
  const next = { x: w - 196, y: flagsTop + 20, k: 0.38 * s };
  const anchors = [at(kiln, 300, 205), at(kiln, 330, 250), [next.x + 40 * next.k, next.y - 132 * next.k]];
  const tagW = Math.min(150, (w - 236 - 170 - 16) / 3);
  return {
    phone: false, compact: true, w, h, u, horizon: h * 0.42, sky: [128, 200], kiln, next,
    board: { x: 12, y: 88, w: 210, h: 66 },
    tags: anchors.map((anchor, i) => ({ x: 236 + i * (tagW + 8), y: 88, w: tagW, anchor })),
    bark: null,
    pole: { x: poleX, top: flagsTop - 10, bottom: h - 6, dir: 1 },
    flags: [0, 1, 2].map((i) => ({ x: poleX - 6 - flagW, y: flagsTop + i * (flagH + 8), w: flagW, h: flagH })),
    slip: { x: 12, y: 160, w: 210, h: 48 },
    plank: { x: 6, y: bowlY + bowlH - 2, w: 12 + 6 * bowlW + 5 * 8, h: h - bowlY - bowlH + 2 },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: 12 + i * (bowlW + 8), y: bowlY, w: bowlW, h: bowlH })),
  };
}

// Phones stack the yard: HUD, trace board and instrument tags on top, the kiln in the middle,
// the pennant pole on the right and one plank of six bowls along the bottom.
function portrait(w, h) {
  const u = w / 390;
  // Every bowl shares one row, so the prompt over a bowl never sits on another bowl.
  const rowH = 88, gap = 8, margin = 3;
  const bowlY = h - 8 - rowH, plankY = bowlY - 6;
  const flagH = 46;
  // Keep a clear band above the plank for the tutorial prompt that points at a bowl.
  const flagsTop = plankY - 84 - (3 * flagH + 16);
  const flagW = 124 * u, pole = w - 30 * u, flagX = pole - 6 - flagW;
  const board = { x: 12, y: 142, w: w - 24, h: 58 };
  const tagY = board.y + board.h + 6, tagH = 38;
  const kiln = { x: 178 * u, y: flagsTop - 64, k: 0.8 * u };
  const next = { x: w - 44 * u, y: kiln.y - 44 * u, k: 0.42 * u };
  const half = (w - 24 - 8) / 2;
  const bowlW = (w - 2 * margin - 5 * gap) / 6;
  return {
    phone: true, compact: false, single: true, w, h, u, horizon: tagY + 2 * tagH + 96, sky: [tagY + 2 * tagH + 16, tagY + 2 * tagH + 76], kiln, next, board,
    tags: [
      { x: 12, y: tagY, w: half, anchor: at(kiln, 300, 205) },
      { x: 12, y: tagY + tagH + 6, w: half, anchor: at(kiln, 330, 250) },
      { x: 12 + half + 8, y: tagY, w: half, anchor: [next.x + 40 * next.k, next.y - 132 * next.k] },
    ],
    bark: { x: 12 + half + 8, y: tagY + tagH + 6, w: half },
    pole: { x: pole, top: flagsTop - 10, bottom: plankY, dir: 1 },
    flags: [0, 1, 2].map((i) => ({ x: flagX, y: flagsTop + i * (flagH + 8), w: flagW, h: flagH })),
    slip: { x: 12, y: flagsTop, w: flagX - 24, h: 60 },
    plank: { x: 4, y: plankY, w: w - 8, h: h - plankY },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: margin + i * (bowlW + gap), y: bowlY, w: bowlW, h: rowH })),
  };
}

// Short phones: the HUD and readings stay on top, the three flags stand in a row on the plank
// and the six bowls fill two rows below, which leaves the middle band to the kiln and the keepers.
function pocket(w, h) {
  const u = w / 390;
  const rowH = 56, gap = 8;
  const rows = [h - 10 - rowH * 2 - gap, h - 10 - rowH];
  const plankY = rows[0] - 6;
  const flagH = 44, poleX = w - 14;
  const flagW = (poleX - 8 - 12 - 2 * gap) / 3, flagsY = plankY - 8 - flagH;
  const half = (w - 24 - gap) / 2, third = (w - 24 - 2 * gap) / 3;
  const board = { x: 12, y: 172, w: half, h: 44 };
  const tagY = board.y + board.h + 6, tagH = 38;
  const k = Math.min(0.8 * u, (flagsY - 12 - tagY - tagH) / 300);
  const kiln = { x: w * 0.46, y: flagsY - 10, k };
  const next = { x: w - 34 * u, y: kiln.y - 40 * k, k: k * 0.5 };
  const anchors = [at(kiln, 300, 205), at(kiln, 330, 250), [next.x + 40 * next.k, next.y - 132 * next.k]];
  const bowlW = (w - 24 - 2 * gap) / 3;
  return {
    phone: true, compact: true, single: false, w, h, u, horizon: tagY + tagH + 24, sky: [tagY + tagH + 8, tagY + tagH + 48], kiln, next, board,
    tags: anchors.map((anchor, i) => ({ x: 12 + i * (third + gap), y: tagY, w: third, anchor })),
    bark: null,
    // The flags share one height, so the filed pennant climbs to the top of the pole instead.
    pole: { x: poleX, top: flagsY - 48, bottom: plankY, dir: -1, peak: flagsY - 30 },
    flags: [0, 1, 2].map((i) => ({ x: 12 + i * (flagW + gap), y: flagsY, w: flagW, h: flagH })),
    slip: { x: 12 + half + gap, y: board.y, w: half, h: board.h },
    plank: { x: 4, y: plankY, w: w - 8, h: h - plankY },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: 12 + (i % 3) * (bowlW + gap), y: rows[Math.floor(i / 3)], w: bowlW, h: rowH })),
  };
}

function landscape(w, h) {
  const u = Math.min(w / 1280, h / 800);
  const k = 1.9 * u;
  const kiln = { x: w * 0.47, y: h - 240 * u, k };
  const bowlW = 118 * u, gap = 10 * u, row = 6 * bowlW + 5 * gap;
  const left = Math.max(232 * u, kiln.x - row / 2);
  const bowlH = 104 * u, bowlY = h - 116 * u;
  const flagW = 128 * u, flagH = 62 * u, flagGap = 18 * u, poleX = w - 64 * u;
  const next = { x: w - 330 * u, y: h - 372 * u, k: 0.8 * u };
  return {
    phone: false, compact: false, w, h, u, horizon: h * 0.43, kiln, next,
    board: { x: 28 * u, y: 152 * u, w: 330 * u, h: 132 * u },
    tags: [
      { x: kiln.x - 200 * u, y: kiln.y - 202 * u, w: 168 * u, anchor: at(kiln, 300, 205) },
      { x: kiln.x - 330 * u, y: kiln.y - 146 * u, w: 168 * u, anchor: at(kiln, 330, 250) },
      { x: next.x - 120 * u, y: next.y - 200 * u, w: 168 * u, anchor: [next.x + 40 * next.k, next.y - 132 * next.k] },
    ],
    bark: { x: kiln.x + 118 * k - 110 * u, y: kiln.y - 152 * u, w: 220 * u },
    pole: { x: poleX, top: h - 450 * u, bottom: h - 150 * u, dir: 1 },
    flags: [0, 1, 2].map((i) => ({ x: poleX - 6 * u - flagW, y: h - 430 * u + i * (flagH + flagGap), w: flagW, h: flagH })),
    slip: { x: 28 * u, y: 296 * u, w: 330 * u, h: 72 * u },
    plank: { x: left - 24 * u, y: bowlY + bowlH - 2 * u, w: row + 48 * u, h: h - bowlY - bowlH + 2 * u },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: left + i * (bowlW + gap), y: bowlY, w: bowlW, h: bowlH })),
  };
}

function at(group, x, y) {
  return [group.x + (x - kilnBase[0]) * group.k, group.y + (y - kilnBase[1]) * group.k];
}

function context(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return null;
  const dpr = devicePixelRatio || 1;
  const pixels = [Math.round(width * dpr), Math.round(height * dpr)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
    [canvas.width, canvas.height] = pixels;
  }
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function fill(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function path(ctx, points, paint, width = 0) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  if (width) {
    ctx.strokeStyle = paint;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    ctx.closePath();
    ctx.fillStyle = paint;
    ctx.fill();
  }
}
function ellipse(ctx, color, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function arch(ctx, color, x, floor, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, floor);
  ctx.lineTo(x, floor - h + w / 2);
  ctx.arc(x + w / 2, floor - h + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, floor);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
// Blend two palette colours (hex tokens) so every tint still comes from the pack.
function mix(a, b, t) {
  const rgb = (hex) => {
    const value = hex.replace('#', '');
    const full = value.length === 3 ? [...value].map((c) => c + c).join('') : value;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  };
  const [x, y] = [rgb(a), rgb(b)];
  if ([...x, ...y].some(Number.isNaN)) return a;
  return 'rgb(' + x.map((c, i) => Math.round(c + (y[i] - c) * t)).join(',') + ')';
}

function tree(ctx, p, x, y, s, sway) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  path(ctx, [[-3, 0], [-1, -54], [2, -63], [4, 0]], p.ink);
  ctx.rotate(sway * .045);
  ellipse(ctx, p.mid, 3, -41, 21, 33);
  ellipse(ctx, p.success, -9, -33, 18, 24);
  path(ctx, [[1, -2], [1, -49], [9, -65]], p.ink, 1.6);
  path(ctx, [[1, -29], [-9, -43]], p.ink, 1.2);
  ctx.restore();
}

// A keeper stands with the feet on y = 0; `pose.arm` lifts the working arm, `pose.lean` tips the body.
function keeper(ctx, p, x, y, s, face, coat, pose) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * face, s);
  ellipse(ctx, p.night, 2, 2, 17, 3.5);
  ctx.rotate(pose.lean * .12);
  path(ctx, [[-7, -30], [8, -30], [15, -6], [8, 0], [-14, -5]], coat);
  path(ctx, [[-7, -4], [-6, 0], [-12, 0]], p.ink, 3);
  path(ctx, [[7, -3], [8, 0], [14, 0]], p.ink, 3);
  ellipse(ctx, p.surface, 1, -38, 8, 10);
  path(ctx, [[-11, -43], [-4, -50], [8, -48], [11, -42], [16, -42], [14, -39], [-11, -40]], p.ink);
  const lift = pose.arm;
  path(ctx, [[5, -26], [14 + 2 * lift, -22 - 14 * lift], [20 + 2 * lift, -24 - 22 * lift]], p.ink, 3);
  if (pose.holding !== undefined) bowlShape(ctx, p, 21 + 2 * lift, -28 - 22 * lift, 7, pose.holding);
  ctx.restore();
}

// Five glaze results read at a glance: gloss shines, satin is soft, blisters bubble, overfire slumps, cracks craze.
const glazeColors = (p) => [p.accent, p.mid, p.ground, p.danger, p.surface];
function bowlShape(ctx, p, x, y, r, glaze) {
  const tone = glazeColors(p)[glaze] ?? p.mid;
  const slump = glaze === 3 ? r * .35 : 0;
  ctx.beginPath();
  ctx.moveTo(x - r, y - slump);
  ctx.quadraticCurveTo(x - r * .9, y + r * .95, x, y + r);
  ctx.quadraticCurveTo(x + r * .9, y + r * .95, x + r, y + slump * .3);
  ctx.closePath();
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(1, r * .14);
  ctx.stroke();
}

function sky(ctx, p, L, v) {
  const g = ctx.createLinearGradient(0, 0, 0, L.horizon + 40 * L.u);
  g.addColorStop(0, mix(p.sky, p.surface, .05));
  g.addColorStop(1, mix(p.sky, p.surface, .55));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);
  ellipse(ctx, mix(p.surface, p.sky, .15), L.w * .66, L.horizon * .45, 70 * L.u, 70 * L.u);
  // Slow cloud bands keep the sky alive while nothing is decided.
  ctx.globalAlpha = .35;
  // Bands drift through the open sky the layout leaves between the HUD chips and the hills.
  const [top, bottom] = L.sky ?? [L.horizon * .22, L.horizon * .61];
  for (let i = 0; i < 4; i++) {
    const y = top + (bottom - top) * i / 3;
    const x = ((v.time * (6 + i * 2) * Math.max(L.u, .8) + i * 310 * L.u) % (L.w + 400 * L.u)) - 200 * L.u;
    path(ctx, [[x, y], [x + 160 * L.u, y - 3 * L.u], [x + 260 * L.u, y]], p.surface, 6 * L.u);
  }
  ctx.globalAlpha = 1;
}

function hills(ctx, p, L) {
  const { w, h, horizon: y, u } = L;
  ctx.globalAlpha = .55;
  const far = [[0, y - 50 * u]];
  for (let i = 0; i <= 10; i++) far.push([w * i / 10, y - (40 + 45 * Math.abs(Math.sin(i * 1.7))) * u]);
  path(ctx, [...far, [w, y + 30 * u], [0, y + 30 * u]], p.mid);
  ctx.globalAlpha = 1;
  const near = [];
  for (let i = 0; i <= 8; i++) near.push([w * i / 8, y + (8 - 26 * Math.abs(Math.sin(i * 2.3))) * u]);
  path(ctx, [...near, [w, h], [0, h]], p.ground);
  // The paper foreground starts a little above the plank so props have a floor to stand on.
  const floor = L.phone ? L.kiln.y - 26 * u : L.kiln.y - 40 * u;
  path(ctx, [[0, floor + 12 * u], [w * .3, floor - 4 * u], [w * .62, floor + 16 * u], [w, floor], [w, h], [0, h]], p.surface);
  ctx.globalAlpha = .5;
  for (let line = 0; line < 9; line++) {
    const ly = floor + 26 * u + line * 22 * u;
    path(ctx, [[0, ly], [w * .2, ly - 5 * u], [w * .45, ly + 8 * u], [w * .72, ly - 6 * u], [w, ly - 2 * u]], p.ground, 1);
  }
  ctx.globalAlpha = 1;
}

// The neighbour's kiln is the third instrument: its smoke and glow follow the reading it sends.
function nextKiln(ctx, p, L, v) {
  const { x, y, k } = L.next;
  // Smoke keeps a readable size when the kiln is drawn small on a phone.
  const grow = Math.min(2.2, Math.max(1, 0.9 / k));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  path(ctx, [[-90, 0], [-60, -64], [40, -78], [96, -20], [92, 0]], p.ink);
  path(ctx, [[18, -80], [40, -80], [94, -24], [90, 0], [20, 6]], p.mid);
  fill(ctx, p.ink, 26, -132, 30, 56);
  fill(ctx, p.mid, 29, -128, 24, 50);
  arch(ctx, p.ink, -70, 4, 112, 106);
  arch(ctx, p.success, -66, 0, 104, 98);
  arch(ctx, p.night, -40, 0, 52, 66);
  const offline = v.signals[2] === -1;
  const glow = offline ? p.night : glazeColors(p)[v.leads[2]] ?? p.ground;
  ellipse(ctx, glow, -14, -16, 16, 9 + Math.sin(v.time * 2.4) * 2);
  if (!offline) for (let i = 0; i < 6; i++) {
    const age = (v.time * (7 + i % 3) + 9 * i) % 54;
    ctx.globalAlpha = (1 - age / 60) * .55;
    ellipse(ctx, mix(p.mid, p.surface, .35), 41 + age * .6 + Math.sin(i * 3 + v.time) * 6, -136 - age * grow, (7 + age / 7) * grow, (4 + age / 11) * grow);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function kilnGroup(ctx, p, L, v, keepers) {
  const { x, y, k } = L.kiln;
  const grow = Math.min(2, Math.max(1, 1.5 / k));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.translate(-kilnBase[0], -kilnBase[1]);
  path(ctx, [[111,261],[512,261],[560,297],[481,328],[132,307]], p.ground);
  path(ctx, [[126,255],[490,255],[530,279],[492,295],[151,285]], p.mid);
  path(ctx, [[144,252],[185,211],[319,217],[347,254],[332,278],[145,275]], p.ink);
  fill(ctx, p.sky, 162, 235, 153, 34);
  path(ctx, [[134,232],[174,196],[292,196],[333,232]], p.night);
  path(ctx, [[148,227],[178,205],[301,205],[326,227]], p.accent);
  for (let i = 0; i < 8; i++) path(ctx, [[164 + 19 * i, 226], [172 + 19 * i, 207]], p.ink, 1);
  fill(ctx, p.night, 182, 244, 30, 25);
  fill(ctx, p.mid, 221, 243, 56, 13);
  path(ctx, [[299,266],[331,175],[431,161],[495,217],[488,266]], p.ink);
  path(ctx, [[408,162],[431,160],[493,214],[489,266],[409,277]], p.mid);
  fill(ctx, p.ink, 413, 111, 36, 60);
  fill(ctx, p.mid, 416, 115, 29, 53);
  fill(ctx, p.night, 407, 110, 43, 7);
  arch(ctx, p.ink, 285, 279, 139, 133);
  arch(ctx, p.accent, 290, 274, 129, 123);
  arch(ctx, p.night, 322, 273, 66, 88);
  arch(ctx, p.ink, 328, 269, 55, 74);
  for (let i = 0; i < 7; i++) {
    const bx = 303 + ((i * 17) % 98);
    path(ctx, [[bx, 172 + i * 14], [bx + 9, 172 + i * 14]], p.ink, 1);
  }
  // The spy hole holds the test tile; its colour is the glaze the tile suggests.
  ellipse(ctx, p.ink, 300, 205, 9, 9);
  ellipse(ctx, v.signals[0] === -1 ? p.night : glazeColors(p)[v.leads[0]], 300, 205, 6, 6);
  // The firebox flame follows its own reading and swells for a moment when a day settles.
  const breath = 1 + Math.sin(v.time * 3.1) * .09 + Math.sin(v.time * 7.3) * .06;
  const surge = v.age < 900 ? Math.sin(Math.min(1, v.age / 900) * Math.PI) : 0;
  const flare = (0.8 + (v.leads[1] ?? 0) * .12) * breath + surge * .5;
  const fire = v.outcome === 3 ? p.danger : p.ground;
  // Smoke is a soft grey-green so it reads against the pale sky.
  const smoke = mix(p.mid, p.surface, .35);
  ellipse(ctx, fire, 354, 253, 21, 11 * flare);
  path(ctx, [[336,258],[339,243],[347,247],[354,250 - 30 * flare],[358,243],[364,236],[373,256]], fire);
  for (let i = 0; i < 8; i++) {
    const age = (v.time * (8 + i % 3) + 8 * i) % 58;
    ctx.globalAlpha = (1 - age / 65) * .6;
    ellipse(ctx, smoke, 436 + age * .7 + Math.sin(i * 3 + v.time) * 9, 104 - age * grow, (8 + age / 7) * grow, (5 + age / 12) * grow);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  for (const actor of keepers) {
    const [ax, ay] = at(L.kiln, actor.at[0], actor.at[1]);
    actor.x = ax;
    actor.y = ay;
    actor.s = k;
    keeper(ctx, p, ax, ay, k, actor.face, actor.coat, actor.pose);
  }
}

function pole(ctx, p, L, v) {
  const { x, top, bottom } = L.pole;
  const u = L.u;
  path(ctx, [[x, top - 6 * u], [x, bottom]], p.ink, 5 * u);
  ellipse(ctx, p.ink, x, top - 10 * u, 7 * u, 6 * u);
  ellipse(ctx, p.night, x, bottom, 22 * u, 5 * u);
  if (v.pennant === 'none') return;
  // The filed pennant climbs to the flag the keeper chose.
  const slot = { warmer: 0, same: 1, cooler: 2 }[v.pennant];
  const goal = L.pole.peak ?? L.flags[slot].y + L.flags[slot].h / 2;
  const progress = Math.min(1, Math.max(0, v.pennantAge / 550));
  const y = bottom - 30 * u + (goal - bottom + 30 * u) * (1 - (1 - progress) ** 2);
  // The pennant flies away from the flag boards so it is never hidden behind them.
  const dir = L.pole.dir;
  const reach = Math.min(46 * u, dir > 0 ? L.w - x - 4 : x - 4);
  const wave = Math.sin(v.time * 4) * 3 * u;
  path(ctx, [[x, y - 16 * u], [x + dir * reach, y - 10 * u + wave], [x + dir * reach * .74, y], [x + dir * reach, y + 10 * u + wave], [x, y + 16 * u]], p.accent);
}

function plank(ctx, p, L) {
  const { x, y, w, h } = L.plank;
  const u = L.u;
  ctx.globalAlpha = .3;
  fill(ctx, p.night, x + 6 * u, y + 10 * u, w - 6 * u, 6 * u);
  ctx.globalAlpha = 1;
  fill(ctx, p.ink, x, y, w, 10 * u);
  fill(ctx, p.ground, x + 2 * u, y + 2 * u, w - 4 * u, 4 * u);
  for (const lx of [x + 20 * u, x + w - 28 * u]) fill(ctx, p.ink, lx, y + 10 * u, 8 * u, h);
}

// Each instrument tag hangs from a cord tied to the instrument it reads.
function leaders(ctx, p, L) {
  for (const tag of L.tags) {
    if (!tag.anchor) continue;
    const [ax, ay] = tag.anchor;
    const tx = tag.x + 20;
    const ty = ay > tag.y ? tag.y + 30 * L.u : tag.y;
    path(ctx, [[tx, ty], [ax, ay]], p.ink, 1.5 * L.u);
    ellipse(ctx, p.ink, ax, ay, 3.5 * L.u, 3.5 * L.u);
  }
}

function board(ctx, p, L) {
  const { x, y, w, h } = L.board;
  const u = L.u;
  if (!L.phone) for (const px of [x + 30 * u, x + w - 38 * u]) fill(ctx, p.ink, px, y + h - 4, 8 * u, L.kiln.y - 40 * u - y - h + 4);
}

function hatching(ctx, p, L) {
  ctx.globalAlpha = .1;
  for (let i = 0; i < 70; i++) {
    const x = (i * 137 * L.u) % L.w;
    const y = (i * 53 * L.u) % L.h;
    path(ctx, [[x, y], [x + (10 + i % 23) * L.u, y - L.u]], p.ink, 1);
  }
  ctx.globalAlpha = 1;
}

function kilnYard(ctx, p, L, v) {
  sky(ctx, p, L, v);
  hills(ctx, p, L);
  const u = L.u;
  for (const [fx, fy, s] of L.phone
    ? [[.06, .44, .7], [.88, .42, .55]]
    : [[.06, .56, 1.5], [.11, .58, 1.1], [.68, .52, .9], [.97, .55, 1.2]]) {
    tree(ctx, p, L.w * fx, L.h * fy, s * (L.phone ? 1 : 1.3) * u, Math.sin(v.time * 1.3 + fx * 9));
  }
  board(ctx, p, L);
  nextKiln(ctx, p, L, v);
  kilnGroup(ctx, p, L, v, v.cast);
  pole(ctx, p, L, v);
  plank(ctx, p, L);
  // The cords go with the tags once the run is over.
  if (!v.ended) leaders(ctx, p, L);
  hatching(ctx, p, L);
}

// The two other themes keep their sketch: it is fitted into the upper yard and the shared props stand in front.
function fitted(draw) {
  return (ctx, p, L, v) => {
    fill(ctx, p.ground, 0, 0, L.w, L.h);
    const s = Math.min(L.w / artWidth, (L.phone ? L.flags[0].y - 8 : L.plank.y) / artHeight);
    ctx.save();
    ctx.translate((L.w - artWidth * s) / 2, 0);
    ctx.scale(s, s);
    draw(ctx, p, v);
    ctx.restore();
    pole(ctx, p, L, v);
    plank(ctx, p, L);
  };
}

function car(ctx, p, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  fill(ctx, p.night, -43, -20, 86, 40);
  fill(ctx, p.ink, -45, -24, 86, 40);
  fill(ctx, color, -41, -20, 78, 32);
  fill(ctx, p.surface, -31, -13, 52, 16);
  for (let i = 0; i < 3; i++) fill(ctx, p.ink, -15 + i * 16, -13, 2, 16);
  fill(ctx, p.sky, 27, -13, 6, 17);
  ctx.restore();
}

function yard(ctx, p, v) {
  fill(ctx, p.ground, 0, 0, 640, 372);
  path(ctx, [[0,168],[190,70],[508,70],[640,116],[640,0],[0,0]], p.sky);
  path(ctx, [[0,266],[164,95],[523,95],[640,132],[640,336],[584,372],[0,372]], p.surface);
  for (let i = 0; i < 10; i++) fill(ctx, p.mid, 58 + i * 54, 112, 1, 239);
  const tracks = [
    [[-30,327],[145,248],[291,248],[414,149],[670,149]],
    [[-30,338],[153,260],[320,260],[450,224],[660,224]],
    [[-30,349],[152,271],[270,271],[454,302],[670,302]],
  ];
  for (const rail of tracks) {
    path(ctx, rail, p.ink, 14);
    path(ctx, rail, p.ground, 9);
    path(ctx, rail, p.ink, 2);
  }
  for (const [x, y, w] of [[178,160,102],[297,103,69],[391,350,149],[503,50,98]]) {
    fill(ctx, p.night, x + 4, y - 5, w, 34);
    fill(ctx, p.mid, x, y - 13, w, 34);
    fill(ctx, p.ink, x, y + 10, w, 5);
    for (let i = 1; i < w / 17; i++) fill(ctx, p.sky, x + 15 * i, y - 4, 8, 8);
  }
  car(ctx, p, 365 + Math.sin(v.time * 1.3) * 13, 191 - Math.sin(v.time * 1.3) * 10, -.68, p.mid);
  car(ctx, p, 490 + Math.sin(v.time) * 30, 223, 0, v.outcome === 3 ? p.danger : p.accent);
  if (v.outcome !== 4) car(ctx, p, 493 + 13 * Math.sin(v.time * .7), 300, 0, p.mid);
  for (let i = 0; i < 4; i++) {
    const x = 281 + i * 69, y = 280 - (i % 3) * 55;
    fill(ctx, p.ink, x, y - 32, 7, 32);
    ellipse(ctx, p.ink, x + 4, y - 34, 10, 10);
    ellipse(ctx, i === v.outcome % 4 ? p.danger : p.success, x + 4, y - 34, 5, 5);
  }
  keeper(ctx, p, 240, 223, 1, 1, p.accent, { arm: 0, lean: 0 });
  keeper(ctx, p, 570, 194, 1, -1, p.success, { arm: 0, lean: 0 });
}

function dither(ctx, color, x, y, width, height, stride, dot) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let row = 0; row < height; row += stride) {
    for (let column = (row / stride % 2) * Math.floor(stride / 2); column < width; column += stride) {
      ctx.rect(x + column, y + row, dot, dot);
    }
  }
  ctx.fill();
}

function press(ctx, p, v) {
  const black = p.night, white = p.surface;
  fill(ctx, black, 0, 0, 640, 372);
  dither(ctx, white, 35, 88, 575, 256, 8, 1.4);
  for (let i = 0; i < 7; i++) {
    fill(ctx, black, i * 99, 130, 72, 98);
    path(ctx, [[i*99,130],[i*99+72,130],[i*99+72,228]], white, 1.2);
    dither(ctx, white, i*99+4, 143, 59, 67, 6, 1.4);
  }
  path(ctx, [[90,293],[175,260],[560,260],[611,304],[563,341],[127,342]], white);
  path(ctx, [[96,296],[174,264],[560,264],[602,304],[558,335],[130,337]], black);
  dither(ctx, white, 137, 293, 408, 30, 5, 1.2);
  path(ctx, [[203,294],[225,208],[280,197],[280,142],[314,105],[453,110],[486,161],[474,293]], white);
  path(ctx, [[208,289],[230,213],[285,201],[285,144],[316,110],[450,115],[480,164],[469,289]], black);
  ellipse(ctx, white, 414, 243, 42, 42);
  ellipse(ctx, black, 414, 243, 36, 36);
  const rotation = v.time * 1.9;
  for (let i = 0; i < 6; i++) {
    const a = rotation + Math.PI * i / 3;
    path(ctx, [[414,243],[414 + 34 * Math.cos(a),243 + 34 * Math.sin(a)]], white, 2);
  }
  ellipse(ctx, white, 414, 243, 8, 8);
  const ink = { ...p, ink: white, surface: black, night: black };
  keeper(ctx, ink, 195, 251, 1, 1, white, { arm: 0, lean: 0 });
  keeper(ctx, ink, 526, 292, 1, -1, white, { arm: 0, lean: 0 });
}

const illustrations = { kiln: kilnYard, 'tram-yard': fitted(yard), 'print-room': fitted(press) };

// Cast witnesses read the frame that was actually painted.
let painted = { scene: null, subjects: [], actors: [] };
window.__GA_LIFE__ = () => ({ actors: painted.actors });
window.__GA_ART_STAGE__ = () => ({ scene: painted.scene, subjects: painted.subjects });

export function paintScene(canvas, palette, scene, view, L) {
  const surface = context(canvas);
  if (!surface || !L) return;
  const { ctx } = surface;
  illustrations[scene](ctx, palette, L, view);
  if (view.age < 730 && view.settled) {
    // The reveal ring opens from the kiln mouth; squared decay keeps the aftermath quiet.
    const age = view.age / 730;
    const [x, y] = scene === 'kiln' ? at(L.kiln, 354, 250) : [L.w / 2, L.plank.y - 120 * L.u];
    ctx.strokeStyle = view.tone === 'danger' ? palette.danger : palette.surface;
    ctx.lineWidth = 4 * L.u;
    ctx.globalAlpha = (1 - age) ** 2;
    ctx.beginPath();
    ctx.ellipse(x, y, (40 + age * 260) * L.u, (30 + age * 120) * L.u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  painted = { scene: scene === 'kiln' ? 'kiln-yard' : null, subjects: [], actors: [] };
  if (scene !== 'kiln') return;
  for (const actor of view.cast) {
    const height = 52 * actor.s;
    const top = actor.y - height;
    const half = 17 * actor.s;
    const root = { x: actor.x, y: actor.y };
    painted.subjects.push({
      id: actor.id, kind: 'actor', layer: canvas, height,
      bounds: { x: actor.x - half, y: top, width: half * 2, height },
      face: { x: actor.x - 10 * actor.s, y: actor.y - 49 * actor.s, width: 20 * actor.s, height: 21 * actor.s },
      root, contact: { point: root, surface: { x: actor.x, y: actor.y } },
    });
    painted.actors.push({ id: actor.id, role: actor.role, x: actor.x, y: top, height,
      revision: actor.revision, state: actor.state, action: actor.action });
  }
}

export function paintTrace(canvas, points, p) {
  const surface = context(canvas);
  if (!surface) return;
  const { ctx, width, height } = surface;
  const pad = 6;
  fill(ctx, p.surface, 0, 0, width, height);
  for (let i = 1; i < 4; i++) {
    ctx.globalAlpha = .36;
    const y = height * i / 4;
    path(ctx, [[0,y],[width,y]], p.mid, 1);
  }
  ctx.globalAlpha = 1;
  const middle = points[0];
  const span = Math.max(4, ...points.map((n) => Math.abs(n - middle)));
  const line = points.map((value, i) => [pad + (width - 2 * pad) * i / (points.length - 1),
    height / 2 - ((value - middle) / span) * (height / 2 - pad)]);
  path(ctx, line, p.accent, 2);
  for (const [x,y] of line) ellipse(ctx, p.ink, x, y, 2.7, 2.7);
}

// The result card's shelf: one slot per day of the run, two planks of eight. Each settled day shows the
// bowl that was published, stamped hit or miss; days the run never reached stay as empty chalk outlines.
export function paintRecord(canvas, p, scene, history, days) {
  const surface = context(canvas);
  if (!surface) return;
  const { ctx, width, height } = surface;
  fill(ctx, p.surface, 0, 0, width, height);
  const perRow = Math.ceil(days / 2), rowH = height / 2, slot = width / perRow;
  const size = Math.min(slot * 0.8, rowH * 0.62);
  for (let row = 0; row < 2; row++) {
    const plank = rowH * (row + 1) - 7;
    fill(ctx, p.ink, 2, plank, width - 4, 4);
    fill(ctx, p.ground, 4, plank + 1, width - 8, 1.5);
  }
  for (let day = 0; day < days; day++) {
    const row = Math.floor(day / perRow), col = day % perRow;
    const cx = slot * (col + 0.5), base = rowH * (row + 1) - 8;
    const entry = history[day];
    if (!entry) {
      ctx.setLineDash([3, 3]);
      path(ctx, [[cx - size / 2, base - size * 0.6], [cx - size * 0.4, base], [cx + size * 0.4, base], [cx + size / 2, base - size * 0.6]], p.mid, 1.2);
      ctx.setLineDash([]);
      continue;
    }
    const tone = [p.accent, p.mid, p.ground, p.danger, p.surface][entry.pick] ?? p.mid;
    if (scene === 'kiln') {
      const top = base - size * 0.62;
      path(ctx, [[cx - size / 2, top], [cx - size * 0.42, base - size * 0.12], [cx - size * 0.2, base], [cx + size * 0.2, base],
        [cx + size * 0.42, base - size * 0.12], [cx + size / 2, top]], tone);
      path(ctx, [[cx - size / 2, top], [cx - size * 0.42, base - size * 0.12], [cx - size * 0.2, base], [cx + size * 0.2, base],
        [cx + size * 0.42, base - size * 0.12], [cx + size / 2, top]], p.ink, 1.6);
      ellipse(ctx, p.night, cx, top, size / 2, size * 0.1);
    } else {
      fill(ctx, p.ink, cx - size / 2, base - size * 0.8, size, size * 0.8);
      fill(ctx, tone, cx - size / 2 + 1.5, base - size * 0.8 + 1.5, size - 3, size * 0.8 - 3);
    }
    const r = size * 0.2, sx = cx + size * 0.36, sy = base - size * 0.72;
    ellipse(ctx, p.ink, sx, sy, r + 1.4, r + 1.4);
    ellipse(ctx, entry.hit ? p.success : p.danger, sx, sy, r, r);
    if (entry.hit) path(ctx, [[sx - r * .5, sy], [sx - r * .1, sy + r * .45], [sx + r * .55, sy - r * .45]], p.surface, 1.8);
    else {
      path(ctx, [[sx - r * .45, sy - r * .45], [sx + r * .45, sy + r * .45]], p.surface, 1.8);
      path(ctx, [[sx + r * .45, sy - r * .45], [sx - r * .45, sy + r * .45]], p.surface, 1.8);
    }
  }
}

// A small SVG of the result each bowl stands for. The other themes show their symbol on a token.
export function glazeIcon(index, scene, symbol) {
  const svg = (body) => `<svg viewBox="0 0 48 40" aria-hidden="true" focusable="false">${body}</svg>`;
  if (scene !== 'kiln') {
    return svg(`<rect x="4" y="2" width="40" height="36" rx="6" fill="var(--ga-surface)" stroke="var(--ga-ink)" stroke-width="2"/>` +
      `<text x="24" y="27" text-anchor="middle" font-size="20" fill="var(--ga-ink)">${symbol}</text>`);
  }
  const tones = ['var(--ga-accent)', 'var(--ga-mid)', 'var(--ga-ground)', 'var(--ga-danger)', 'var(--ga-surface)'];
  const shape = index === 3 ? 'M5 17 Q8 36 24 37 Q40 36 43 13 Q30 20 22 13 Q12 19 5 17 Z' : 'M4 14 Q6 36 24 37 Q42 36 44 14 Z';
  const marks = [
    '<path d="M12 20 Q15 28 22 31" stroke="var(--ga-on-accent)" stroke-width="3" fill="none" stroke-linecap="round"/>',
    '<path d="M10 22 H38" stroke="var(--ga-surface)" stroke-width="1.5" opacity=".7"/>',
    '<circle cx="15" cy="22" r="3" fill="var(--ga-surface)" stroke="var(--ga-ink)"/><circle cx="26" cy="27" r="2.5" fill="var(--ga-surface)" stroke="var(--ga-ink)"/><circle cx="33" cy="20" r="2" fill="var(--ga-surface)" stroke="var(--ga-ink)"/>',
    '<path d="M14 24 Q20 30 30 26" stroke="var(--ga-night)" stroke-width="2" fill="none"/>',
    '<path d="M10 18 L17 25 L14 31 M24 16 L27 24 L22 30 M34 18 L31 25 L37 30" stroke="var(--ga-ink)" stroke-width="1.4" fill="none"/>',
  ];
  return svg(`<ellipse cx="24" cy="38" rx="16" ry="2.5" fill="var(--ga-night)" opacity=".35"/>` +
    `<path d="${shape}" fill="${tones[index]}" stroke="var(--ga-ink)" stroke-width="2.2" stroke-linejoin="round"/>` +
    `<ellipse cx="24" cy="${index === 3 ? 15 : 14}" rx="20" ry="4" fill="var(--ga-night)" opacity=".25"/>${marks[index]}`);
}

export function flagIcon(move) {
  const tip = { warmer: 'M8 30 L36 8 M24 8 H36 V20', same: 'M6 20 H38 M28 12 L38 20 L28 28', cooler: 'M8 10 L36 32 M24 32 H36 V20' }[move];
  return `<svg viewBox="0 0 44 40" aria-hidden="true" focusable="false"><path d="M2 4 L40 4 L32 20 L40 36 L2 36 Z" fill="var(--ga-surface)" stroke="var(--ga-ink)" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="${tip}" stroke="var(--ga-accent)" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
