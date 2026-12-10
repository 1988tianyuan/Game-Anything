import tokens from './style-pack/tokens.mjs';

const TYPE_SMALL = tokens.type.scale[0];
const TYPE_BODY = tokens.type.scale[1];

const TAU = 2 * Math.PI;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function flightView(S, { consts: c, mech }, legal) {
  const orbit = mech.elements(S.tug);
  const target = mech.target(S);
  const distance = mech.dockInfo(S).d;
  const round = mech.burnPoint(S) === 'round';
  const difference = Math.abs(orbit.r - target.r);
  const ahead = wrap(mech.stationAt(target, S.t).ang - Math.atan2(S.tug.y, S.tug.x));
  const reaches = orbit.rp < target.r + c.CAP * .12 && orbit.ra > target.r - c.CAP * .12;
  const waits = round && difference > c.CAP ? mech.waitFrom(S, orbit.r, target) : 0;
  const forecast = reaches && !S.out ? mech.predictMin(S) : null;
  const nearPass = forecast && forecast.d < c.CAP * 1.25;
  const cue = orbit.rp < c.R_HAZARD ? 'unsafe'
    : legal.has('dock') ? 'dockable'
    : S.fuel < mech.fuelFor(S, .01) ? 'dry'
    : round && difference <= c.CAP * .15 ? ahead > 0 ? 'catchUp' : 'fallBack'
    : round && difference > c.CAP ? waits ? 'opens' : 'window'
    : nearPass ? 'nearPass'
    : reaches ? 'crossing'
    : !mech.burnPoint(S) ? 'moving' : 'adjust';
  const minutes = cue === 'nearPass' ? (forecast.t - S.t) / 60 : waits / 60;
  return { orbit, target, distance, forecast, cue: { key: cue, values: { n: Math.ceil(minutes) } } };
}

function line(ctx, points, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const xy of points.slice(1)) ctx.lineTo(...xy);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function circle(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function polygon(ctx, points, color, outline, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const xy of points.slice(1)) ctx.lineTo(...xy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function ring(ctx, x, y, r, color, width, dash = [], start = 0, end = TAU) {
  ctx.beginPath();
  ctx.arc(x, y, r, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function basinBackdrop(ctx, map, p) {
  const { w, h, cx, cy } = map;
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);
  // Low-contrast ridge bands are offset to leave the trajectory as the strongest mark.
  const rows = [[-.22, .26, .12, .44, .18, .31], [-.03, .38, .24, .51, .33, .50], [.14, .49, .38, .70, .51, .73],
    [.77, .66, .93, .78, .98, .82], [.91, .82, 1.04, .91, 1.09, .93]];
  rows.forEach((ys, i) => {
    const edge = i < 3 ? 0 : h;
    const ridge = ys.map((y, j) => [w * j / (ys.length - 1), h * y]);
    ctx.globalAlpha = [.22, .16, .14, .28, .20][i];
    polygon(ctx, [[0, edge], ...ridge, [w, edge]], i % 2 ? p.mid : p.ground);
    ctx.globalAlpha = .14;
    line(ctx, ridge, p.ink);
  });
  ctx.globalAlpha = .14;
  for (const [x, y] of [[w * .09, h * .33], [w * .89, h * .20], [w * .2, h * .80], [w * .78, h * .75]]) {
    line(ctx, [[x - 13, y + 13], [x, y - 7], [x + 23, y + 10], [x + 40, y - 8]], p.mid, 2);
    line(ctx, [[x - 18, y + 23], [x + 2, y + 4], [x + 24, y + 19], [x + 44, y + 1]], p.mid, 1.5);
  }
  line(ctx, [[cx - w * .5, cy], [cx + w * .5, cy]], p.ink, 1, [2, 9]);
  line(ctx, [[cx, cy - h * .5], [cx, cy + h * .5]], p.ink, 1, [2, 9]);
  ctx.globalAlpha = 1;
}

function greenhouseBackdrop(ctx, { w, h }, p) {
  const tile = 12;
  ctx.fillStyle = p.night;
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += tile) {
    for (let y = 0; y < h; y += tile) {
      const i = x / tile, j = y / tile;
      const aisle = (i + 2) % 11 === 0 || (j + 1) % 9 === 0;
      ctx.globalAlpha = aisle ? .22 : (i * 7 + j * 11) % 4 === 0 ? .17 : .09;
      ctx.fillStyle = aisle ? p.ground : p.mid;
      ctx.fillRect(x, y, tile - 1, tile - 1);
    }
  }
  ctx.globalAlpha = 1;
}

function archiveBackdrop(ctx, { w, h, cx, cy }, p) {
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = .5;
  ctx.fillStyle = p.mid;
  for (let y = 0; y < h; y += 4) {
    for (let x = (y % 8) / 2; x < w; x += 4) {
      const edge = Math.hypot((x - cx) / w, (y - cy) / h);
      if (edge > .36 && (edge > .46 || (x + y) % 12 === 0)) ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  for (const xx of [cx - 42, cx, cx + 42]) line(ctx, [[xx, 11], [xx, 25]], p.mid);
  for (const xx of [cx - 42, cx, cx + 42]) line(ctx, [[xx, h - 44], [xx, h - 58]], p.mid);
}

// The hot field shimmers: its hatching drifts slowly so the danger reads as heat, not as a flat disc.
function heat(ctx, map, p, mode, hazard, drift) {
  const { cx, cy, scale } = map;
  const radius = hazard * scale;
  const gap = mode === 'greenhouse' ? 14 : 12;
  const slant = mode === 'archive' ? .7 : 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = mode === 'basin' ? .24 : .3;
  const shift = drift % gap;
  for (let i = -radius * 2 - gap; i <= radius * 2 + gap; i += gap) {
    line(ctx, [[cx + i + shift + radius * slant, cy + radius], [cx + i + shift - radius * slant, cy - radius]],
      mode === 'basin' ? p.danger : p.ground, 3);
  }
  ctx.restore();
}

function core(ctx, map, p, mode, hazard, body) {
  const { cx, cy, scale } = map;
  const radius = hazard * scale;
  ctx.save();
  ctx.globalAlpha = mode === 'basin' ? .10 : .14;
  circle(ctx, cx, cy, radius, p.danger);
  ctx.restore();
  ring(ctx, cx, cy, radius, mode === 'basin' ? p.danger : p.ground, 1.4, [3, 5]);
  const r = body * scale * .56;
  ctx.save();
  ctx.translate(cx, cy);
  if (mode === 'basin') {
    polygon(ctx, [[-r, r * .4], [-r * .79, -r * .38], [-r * .06, -r], [r * .52, -r * .62],
      [r, r * .22], [r * .45, r * .81], [-r * .55, r * .76]], p.ink);
    polygon(ctx, [[-r * .79, -r * .38], [-r * .06, -r], [r * .18, -r * .06],
      [-r * .31, r * .29], [-r, r * .4]], p.accent);
    polygon(ctx, [[-r * .06, -r], [r * .52, -r * .62], [r, r * .22],
      [r * .18, -r * .06]], p.mid);
    polygon(ctx, [[-r * .31, r * .29], [r * .18, -r * .06], [r, r * .22], [r * .45, r * .81]], p.night);
    const glint = [[-r * .06, -r * .9], [r * .13, -r * .13], [-r * .31, r * .24]];
    line(ctx, glint, p.ground, 2);
  } else if (mode === 'greenhouse') {
    const size = Math.max(3, Math.round(r / 7));
    for (let x = -7; x <= 7; x++) {
      for (let y = -7; y <= 7; y++) {
        if (Math.abs(x) + Math.abs(y) > 8) continue;
        ctx.fillStyle = Math.abs(x) <= 1 ? p.surface : (x > 0) === (y > 0) ? p.ground : p.accent;
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
  } else {
    circle(ctx, 0, 0, r, p.ink);
    ring(ctx, 0, 0, r, p.surface, 3);
    ring(ctx, 0, 0, r * .72, p.surface, 1, [1, 4]);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ring(ctx, 0, 0, r * .5, p.ground, r * .19, [], .1, .74);
    }
    circle(ctx, 0, 0, Math.max(3, r * .11), p.surface);
  }
  ctx.restore();
}

function route(ctx, map, orbit, color, width, dash) {
  if (orbit.eps >= 0) return;
  const angle = orbit.e < .0000001 ? 0 : Math.atan2(orbit.ey, orbit.ex);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const points = [];
  for (let i = 0; i <= 100; i++) {
    const E = TAU * i / 100;
    const x = orbit.a * (Math.cos(E) - orbit.e);
    const y = orbit.a * Math.sqrt(1 - orbit.e ** 2) * Math.sin(E);
    points.push(map.point({ x: x * cosine - y * sine, y: x * sine + y * cosine }));
  }
  line(ctx, points, color, width, dash);
}

function carrier(ctx, style, x, y, angle, p, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  if (style === 'seed') {
    polygon(ctx, [[-12, -7], [-5, -7], [-5, -11], [4, -11], [4, -7], [10, -7], [10, -4],
      [14, -4], [14, 4], [10, 4], [10, 7], [4, 7], [4, 11], [-5, 11], [-5, 7], [-12, 7]], p.surface, p.ink, 1.6);
    ctx.fillStyle = p.success;
    ctx.fillRect(-5, -4, 8, 8);
    ctx.fillStyle = p.accent;
    ctx.fillRect(7, -2, 4, 4);
  } else if (style === 'reel') {
    polygon(ctx, [[15, 0], [5, -9], [-10, -9], [-13, 0], [-10, 9], [5, 9]], p.surface, p.ink, 1.7);
    circle(ctx, -2, 0, 5, p.ink);
    circle(ctx, -2, 0, 1.5, p.surface);
  } else {
    polygon(ctx, [[16, 0], [4, -9], [-10, -7], [-14, -11], [-12, 0], [-14, 11], [-10, 7], [4, 9]],
      p.accent, p.surface, 2);
    polygon(ctx, [[11, 0], [3, -5], [-3, 0], [3, 5]], p.ground);
  }
  ctx.restore();
}

// Chart labels use the pack's body size, with a small second line (or a small label on its own).
function chartFont(ctx, map, small) {
  if (small) {
    ctx.font = `${map.fontWeight} ${TYPE_SMALL}px ${map.fontFamily}`;
    return TYPE_SMALL;
  }
  ctx.font = `${map.fontWeight} ${TYPE_BODY}px ${map.fontFamily}`;
  return TYPE_BODY;
}

function tag(ctx, text, sub, x, y, map, p, { small = false, align = 'center', bounds, dry = false }) {
  const size = chartFont(ctx, map, small);
  const width = ctx.measureText(text).width;
  const subSize = chartFont(ctx, map, true);
  const subWidth = sub ? ctx.measureText(sub).width : 0;
  const w = Math.max(width, subWidth) + 12;
  const h = size + (sub ? subSize + 4 : 0) + 8;
  const left = align === 'center' ? x - w / 2 : align === 'left' ? x : x - w;
  const xx = Math.min(bounds.right - w - 4, Math.max(bounds.left + 4, left));
  const yy = Math.min(bounds.bottom - h - 4, Math.max(bounds.top + 4, y));
  if (dry) return { left: xx, top: yy, right: xx + w, bottom: yy + h };
  ctx.globalAlpha = .9;
  ctx.fillStyle = p.surface;
  ctx.fillRect(xx, yy, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chartFont(ctx, map, small);
  ctx.fillText(text, xx + w / 2, yy + 4 + size / 2);
  if (sub) {
    chartFont(ctx, map, true);
    ctx.fillText(sub, xx + w / 2, yy + 8 + size + subSize / 2);
  }
  return { left: xx, top: yy, right: xx + w, bottom: yy + h };
}

const backdrops = { basin: basinBackdrop, greenhouse: greenhouseBackdrop, archive: archiveBackdrop };
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function createChart(canvas, palette, art, { consts: c, mech }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const plate = document.createElement('canvas');
  const plateCtx = plate.getContext('2d', { alpha: false });
  const style = getComputedStyle(document.documentElement);
  const fontFamily = style.getPropertyValue('--ga-font').trim();
  const fontWeight = style.getPropertyValue('--ga-weight').trim();
  let staticKey, map;
  const backdrop = palette[art.terrain === 'greenhouse' ? 'night' : 'sky'];
  const [red, green, blue] = backdrop.match(/[0-9a-f]{2}/gi).map((channel) => Number.parseInt(channel, 16));
  const light = .213 * red + .715 * green + .072 * blue > 145;
  const track = light ? palette.ink : palette.surface;
  const marker = light ? palette.accent : palette.ground;

  function prepare(S, view, hovered, w, h, frame, density) {
    const { target, orbit } = view;
    const cx = (frame.left + frame.right) / 2, cy = (frame.top + frame.bottom) / 2;
    const radius = Math.max(target.r * 1.23, orbit.ra * 1.10);
    const room = Math.min(frame.right - frame.left, frame.bottom - frame.top) / 2 - 6;
    const scale = Math.max(24, room) / radius;
    const camera = Math.PI * -.65 - S.st[0].a0;
    const cosine = Math.cos(camera), sine = Math.sin(camera);
    const point = ({ x, y }) => [cx + scale * (x * cosine - y * sine), cy - scale * (x * sine + y * cosine)];
    map = { w, h, frame, cx, cy, scale, point, camera, fontFamily, fontWeight, phone: w < 600 };
    plate.width = canvas.width = Math.round(w * density);
    plate.height = canvas.height = Math.round(h * density);
    plateCtx.setTransform(density, 0, 0, density, 0, 0);
    backdrops[art.terrain](plateCtx, map, palette);
    for (const ringRadius of new Set(S.st.map(({ r }) => r))) {
      if (ringRadius === target.r) continue;
      plateCtx.globalAlpha = .23;
      ring(plateCtx, cx, cy, ringRadius * scale, track, 1.2, [2, 6]);
    }
    plateCtx.globalAlpha = 1;
    core(plateCtx, map, palette, art.terrain, c.R_HAZARD, c.R_CORE);
    route(plateCtx, map, orbit, orbit.rp < c.R_HAZARD && light ? palette.danger : track, 2.5);
    if (view.forecast && view.forecast.d < c.CAP * 1.25) {
      const arrival = mech.propagate(S.tug, view.forecast.t - S.t, orbit);
      const [x, y] = map.point(arrival);
      ring(plateCtx, x, y, 8, marker, 1.5, [2, 2]);
      circle(plateCtx, x, y, 2.5, marker);
    }
    const burn = /^burn-(pro|retro)-(\d+)$/.exec(hovered);
    if (burn) {
      const preview = mech.elements(mech.burned(S.tug, burn[1], Number(burn[2]) / 1000));
      route(plateCtx, map, preview, preview.rp < c.R_HAZARD && light ? palette.danger : marker, 2.2, [3, 4]);
    }
  }

  return {
    get map() { return map; },
    draw({ S, view, time, motion, effect, pose, hovered, t, locale, frame, skiffLabel, avoid }) {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      const density = devicePixelRatio || 1;
      if (!w || !h) return null;
      const key = [view, hovered, w, h, density, frame.left, frame.top, frame.right, frame.bottom];
      if (!staticKey || key.some((value, i) => value !== staticKey[i])) {
        prepare(S, view, hovered, w, h, frame, density);
        staticKey = key;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(plate, 0, 0);
      ctx.setTransform(density, 0, 0, density, 0, 0);
      const clock = motion ? time : 0;
      heat(ctx, map, palette, art.terrain, c.R_HAZARD, clock / 160);
      const small = map.phone;
      const size = small ? .9 : 1.1;
      const textSize = TYPE_BODY;
      const age = motion && effect ? time - effect.stamp : Infinity;
      const anim = age >= 0 && age < 520 ? age / 520 : 1;
      let tug = S.tug, elapsed = S.t;
      const pass = effect?.action === 'coast' || effect?.action === 'warp';
      if (anim < 1 && pass && effect.from?.tug && effect.from.leg === S.leg && effect.from.tows === S.tows) {
        const delta = (S.t - effect.from.t) * (1 - (1 - anim) ** 2);
        elapsed = effect.from.t + delta;
        tug = mech.propagate(effect.from.tug, delta);
      }
      // The receiver's ring is the thing to aim at: its dashes march slowly around the field.
      ctx.lineDashOffset = -clock / 90;
      ring(ctx, map.cx, map.cy, view.target.r * map.scale, marker, 2.2, [7, 7]);
      ctx.lineDashOffset = 0;
      for (const station of S.st) {
        if (station.id === view.target.id) continue;
        const [x, y] = map.point(mech.stationAt(station, elapsed));
        circle(ctx, x, y, 5.5, track);
        circle(ctx, x, y, 3.2, light ? palette.surface : palette.ink);
      }
      const station = mech.stationAt(view.target, elapsed);
      const [tx, ty] = map.point(station);
      const [sx, sy] = map.point(tug);
      const rhythm = motion ? (1 + Math.sin(time / 420)) / 2 : .5;
      const r = 10 + rhythm * 4;
      ctx.globalAlpha = .22 + rhythm * .12;
      circle(ctx, tx, ty, r + 6, marker);
      ctx.globalAlpha = 1;
      circle(ctx, tx, ty, 4.5, marker);
      for (const a of [.08, .58, 1.08, 1.58]) ring(ctx, tx, ty, r, marker, 2.2, [], Math.PI * a, Math.PI * (a + .31));
      if (view.cue.key === 'dockable') line(ctx, [[sx, sy], [tx, ty]], marker, 1.8, [2, 3]);
      const heading = -Math.atan2(tug.vy, tug.vx) - map.camera;
      // The skiff acts out every move: a thrust plume for a burn, a wake while it coasts, a lamp flash on
      // delivery and a dimmed hull when the run ends.
      // Reduced motion keeps only the lasting result of a move, not its transient flourish.
      const acting = motion && pose.state !== 'idle' && pose.until > time;
      const strength = acting ? 1 - Math.max(0, Math.min(1, (pose.until - time) / pose.length)) : 1;
      if (acting && pose.state === 'work') {
        const back = pose.dir === 'retro' ? 1 : -1;
        const flare = (1 - strength) * (pose.size >= 200 ? 30 : pose.size >= 50 ? 20 : 12) + 6;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(heading);
        ctx.globalAlpha = .85;
        polygon(ctx, [[back * 12, -5], [back * (12 + flare), 0], [back * 12, 5]], palette.accent);
        polygon(ctx, [[back * 12, -2.5], [back * (12 + flare * .55), 0], [back * 12, 2.5]], palette.surface);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      if (acting && pose.state === 'walk') {
        ctx.globalAlpha = .55 * (1 - strength);
        for (let k = 1; k <= 4; k++) {
          const back = mech.propagate(tug, -k * c.TICK * (effect?.action === 'warp' ? 1.6 : .45));
          const [bx, by] = map.point(back);
          circle(ctx, bx, by, 4 - k * .6, marker);
        }
        ctx.globalAlpha = 1;
      }
      if (acting && pose.state === 'celebrate') {
        ctx.globalAlpha = (1 - strength) * .8;
        ring(ctx, sx, sy, 8 + strength * 46, marker, 3);
        ring(ctx, sx, sy, 4 + strength * 26, palette.success, 2);
        ctx.globalAlpha = 1;
      }
      if (anim < 1 && effect?.action?.startsWith('burn')) {
        ctx.globalAlpha = (1 - anim) * .7;
        ring(ctx, sx, sy, 6 + anim * 30, marker, 2.5);
        ctx.globalAlpha = 1;
      }
      // The lamp on the skiff glows softly at rest.
      const glow = motion ? .5 + .5 * Math.sin(time / 300) : .5;
      ctx.globalAlpha = pose.state === 'fail' ? .08 : .14 + glow * .14;
      circle(ctx, sx, sy, 15 + glow * 4, palette.accent);
      ctx.globalAlpha = pose.state === 'fail' ? .45 : 1;
      carrier(ctx, art.craft, sx, sy, heading, palette, size);
      ctx.globalAlpha = 1;
      const bounds = { left: 0, top: frame.top, right: w, bottom: frame.bottom };
      const coreRadius = c.R_HAZARD * map.scale;
      const skiffBox = { left: sx - 22, top: sy - 22, right: sx + 22, bottom: sy + 22 };
      const placed = [];
      // Each label tries a few spots and takes the first one clear of the skiff, the move handles and
      // the labels already placed; the last spot is a fallback when every spot is crowded.
      const body = c.R_CORE * map.scale * .62;
      const coreBox = { left: map.cx - body, top: map.cy - body, right: map.cx + body, bottom: map.cy + body };
      // A required label that finds no free spot takes the one it overlaps least.
      const covered = (box, blocked) => blocked.reduce((sum, o) => sum +
        Math.max(0, Math.min(box.right, o.right) - Math.max(box.left, o.left)) *
        Math.max(0, Math.min(box.bottom, o.bottom) - Math.max(box.top, o.top)), 0);
      const label = (text, sub, spots, tiny = false, required = true, clearCore = false) => {
        const blocked = [...placed, ...(avoid ?? []), skiffBox, ...(clearCore ? [coreBox] : [])];
        const boxes = spots.map(([x, y, align]) => tag(ctx, text, sub, x, y, map, palette, { small: tiny, align, bounds, dry: true }));
        let pick = boxes.findIndex((box) => !blocked.some((other) => overlaps(box, other)));
        if (pick < 0 && !required) return null;
        if (pick < 0) pick = boxes.reduce((best, box, i) => covered(box, blocked) < covered(boxes[best], blocked) ? i : best, 0);
        const [x, y, align] = spots[pick];
        const box = tag(ctx, text, sub, x, y, map, palette, { small: tiny, align, bounds });
        placed.push(box);
        return box;
      };
      const inside = coreRadius * .62;
      label(t('core'), '', [[map.cx, map.cy - inside - textSize], [map.cx, map.cy + inside - textSize],
        [map.cx - inside, map.cy - textSize / 2, 'right'], [map.cx + inside, map.cy - textSize / 2, 'left']]);
      label(t('boundary'), '', [[map.cx, map.cy + inside], [map.cx, map.cy - inside - textSize * 2.4],
        [map.cx + coreRadius * .5, map.cy + coreRadius * .5, 'left'], [map.cx - coreRadius * .5, map.cy + coreRadius * .5, 'right']],
      true, false);
      const name = locale.stations[view.target.id];
      const range = t('reticle', { n: Math.round(view.distance) });
      const tall = textSize * 2 + 12;
      // The receiver's name prefers the side away from the skiff so the two never stack.
      const away = ty >= sy ? [[tx, ty + 16], [tx, ty - 16 - tall]] : [[tx, ty - 16 - tall], [tx, ty + 16]];
      const receiverBox = label(name, range, [...away, [tx + 24, ty - tall / 2, 'left'], [tx - 24, ty - tall / 2, 'right'],
        [tx + 24, ty + 8, 'left'], [tx - 24, ty + 8, 'right'], [tx + 24, ty - tall - 8, 'left'], [tx - 24, ty - tall - 8, 'right'],
        ...away.map(([x, y]) => [x, y + Math.sign(y - ty) * (tall + 12)])], false, true, true);
      if (skiffLabel) {
        const up = receiverBox.top >= sy;
        label(t('skiff'), '', up ? [[sx, sy - 34 - textSize], [sx, sy + 24]] : [[sx, sy + 24], [sx, sy - 34 - textSize]],
          false, false, true);
      }
      return {
        skiff: { x: sx, y: sy, height: 26 * size, heading },
        receiver: { x: tx, y: ty },
        center: { x: map.cx, y: map.cy },
        labels: placed,
      };
    },
  };
}
