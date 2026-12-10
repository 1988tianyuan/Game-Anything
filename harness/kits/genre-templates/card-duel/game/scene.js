const roles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];

function palette() {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(roles.map((role) => [role, css.getPropertyValue('--ga-' + role).trim()]));
}

function path(ctx, points, color, width = 2, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (fill) {
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function box(ctx, x, y, w, h, color, line, weight = 2, r = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
}

function spot(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function component(ctx, x, y, unit, colors, instrument, join, isBase) {
  const r = unit;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const color = join === 'parallel' ? colors.danger : colors.accent;
  if (instrument === 'wall') {
    path(ctx, [[-23, 7], [-23, -10], [-13, -17], [27, -17], [27, 0], [17, 7]], colors.ink, 1.4, colors.ground);
    box(ctx, -23, -10, 40, 17, colors.surface, colors.ink, 1.5);
    path(ctx, [[17, -10], [27, -17], [27, 0], [17, 7]], colors.ink, 1.5, color);
    for (let n = -20; n < 10; n += 8) path(ctx, [[n, 5], [n + 8, -8]], color, 1.4);
  } else if (instrument === 'spring') {
    box(ctx, -26, -16, 52, 32, isBase ? colors.surface : colors.ground, colors.ink, 3);
    path(ctx, [[-31, 0], [-19, 0], [-13, -9], [-7, 9], [-1, -9], [5, 9], [11, -9], [17, 9], [21, 0], [31, 0]],
      colors.ink, 3);
    path(ctx, [[-23, -11], [-23, 11]], color, 3);
  } else {
    box(ctx, -22, -10, 44, 20, isBase ? colors.surface : colors.ground, colors.ink, 2.4, 3);
    for (const n of [-11, 0, 11]) path(ctx, [[n, -7], [n, 7]], n ? color : colors.ink, 3.5);
  }
  ctx.restore();
}

export function paintGlyph(canvas, instrument, join) {
  const ctx = canvas.getContext('2d');
  const colors = palette();
  ctx.scale(canvas.width / 112, canvas.height / 56);
  const y = join === 'series' ? 28 : 34;
  ctx.lineJoin = 'round';
  if (join === 'parallel') {
    path(ctx, [[15, 34], [15, 11], [97, 11], [97, 34]], colors.ink, 2.8);
  }
  path(ctx, [[5, y], [107, y]], colors.ink, 2.8);
  component(ctx, 56, y, .73, colors, instrument, join, false);
  spot(ctx, 5, y, 3.2, colors.ink);
  spot(ctx, 107, y, 3.2, colors.ink);
}

function shape(parts) {
  let node = { w: 1, h: 1, card: null };
  for (const card of parts) {
    const leaf = { w: 1, h: 1, card };
    node = card.join === 'series'
      ? { w: node.w + 1, h: node.h, join: 'series', bounded: node, leaf }
      : { w: node.w, h: node.h + 1, join: 'parallel', bounded: node, leaf };
  }
  return node;
}

function network(ctx, node, x0, x1, y, row, colors, instrument, unit) {
  if (!node.join) {
    path(ctx, [[x0, y], [x1, y]], colors.ink, 2.2);
    component(ctx, (x0 + x1) / 2, y, unit, colors, instrument, node.card?.join, !node.card);
    return { x: (x0 + x1) / 2, y };
  }
  if (node.join === 'series') {
    const middle = x0 + (x1 - x0) * node.bounded.w / node.w;
    network(ctx, node.bounded, x0, middle, y, row, colors, instrument, unit);
    return network(ctx, node.leaf, middle, x1, y, row, colors, instrument, unit);
  }
  const top = y - node.bounded.h * row;
  const left = x0 + 8;
  const right = x1 - 8;
  path(ctx, [[left, y], [left, top], [right, top], [right, y]], colors.ink, 2.2);
  network(ctx, node.bounded, x0, x1, y, row, colors, instrument, unit);
  spot(ctx, left, y, 4, colors.ink);
  spot(ctx, right, y, 4, colors.ink);
  return network(ctx, node.leaf, left, right, top, row, colors, instrument, unit);
}

function backing(ctx, w, h, colors, instrument, side) {
  ctx.fillStyle = instrument === 'spring' ? colors.ground : instrument === 'wall' ? colors.surface : colors.ground;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = side ? .18 : .23;
  if (instrument === 'spring') {
    for (let x = -4; x < w; x += 10) {
      for (let y = 6; y < h; y += 10) {
        if (x + y * 1.7 < w * .42 || x - y * 2 > w * .58) spot(ctx, x, y, 1.6, colors.ink);
      }
    }
    path(ctx, [[-10, h * .68], [w * .46, -5], [w + 2, -5], [w * .6, h + 5]], null, 0, colors.surface);
  } else {
    ctx.beginPath();
    const spacing = instrument === 'wall' ? 10 : 19;
    for (let x = 0; x < w; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(instrument === 'wall' ? x - h * .82 : x, h);
    }
    if (instrument !== 'wall') {
      for (let y = 0; y < h; y += spacing) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
    }
    ctx.strokeStyle = colors.mid;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
  const margin = Math.min(12, w * .04);
  for (const x of [margin, w - margin]) {
    spot(ctx, x, margin, 2.4, colors.ink);
    spot(ctx, x, h - margin, 2.4, colors.ink);
  }
}

function impact(ctx, end, w, h, colors, instrument, effect, reduced) {
  if (!effect || effect.age < 0 || effect.age > 1120) return;
  const tick = reduced ? .32 : effect.age / 1120;
  if (effect.kind === 'lock') {
    ctx.globalAlpha = (1 - tick) * .45;
    box(ctx, 4, 4, w - 8, h - 8, 'transparent', colors.success, 4);
    ctx.globalAlpha = 1;
    return;
  }
  const { x, y } = end;
  if (tick < .19) {
    const settle = 1 - (1 - tick / .19) ** 3;
    component(ctx, x + (w * .25 - x) * (1 - settle), y + (h - y) * (1 - settle), 1.06, colors, instrument, effect.card.join, false);
  }
  const radius = 8 + 65 * (1 - (1 - tick) ** 2);
  ctx.globalAlpha = (1 - tick) * .8;
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle) * .65;
    path(ctx, [[x + dx * radius, y + dy * radius], [x + dx * (radius + 7), y + dy * (radius + 7)]],
      colors.danger, instrument === 'spring' ? 4 : 2.6);
  }
  ctx.globalAlpha = 1;
}

export function createBenchPainter(canvas, instrument, side) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let w = 0;
  let h = 0;
  let dpr = 0;
  let colors;
  let resize = true;
  let background;
  let lastStill;
  let meter;
  let pose;
  const id = side ? 'rival-meter' : 'bench-meter';
  const role = side ? 'npc' : 'player';
  const observer = new ResizeObserver(() => { resize = true; });
  observer.observe(canvas);
  const draw = ({ time, reduced, parts, effect, reading, target }) => {
    if (resize) {
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      dpr = Math.min(devicePixelRatio || 1, 2);
      if (w <= 0 || h <= 0) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      colors = palette();
      background = document.createElement('canvas');
      background.width = canvas.width;
      background.height = canvas.height;
      const bg = background.getContext('2d');
      bg.scale(dpr, dpr);
      backing(bg, w, h, colors, instrument, side);
      resize = false;
      lastStill = null;
    }
    const still = [reduced ? 0 : time, reading, target, effect?.revision, effect?.age <= 1120,
      ...parts.map(({ join, value }) => join + value)].join(':');
    if (still === lastStill) return;
    lastStill = still;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(background, 0, 0);
    ctx.scale(dpr, dpr);
    const layout = shape(parts);
    const margin = Math.min(35, w * .10);
    const anchor = parts.length ? h * .7 : h * .6;
    const ceiling = meterRadius(w, h) * 2 + 20;
    const row = Math.min(40, (anchor - ceiling) / Math.max(1, layout.h - 1));
    const unit = Math.min(1.9, (w - margin * 2) / (layout.w * 65), h / 90, layout.h > 1 ? row / 26 : Infinity);
    const y = Math.max(0, anchor);
    const end = network(ctx, layout, margin, w - margin, y, row, colors, instrument, unit);
    for (const x of [margin, w - margin]) {
      spot(ctx, x, y, 7, colors.ink);
      spot(ctx, x, y, 3.5, colors.surface);
    }
    if (!reduced) {
      const x = margin + ((time / (side ? 15 : 12) + side * 25) % Math.max(1, w - margin * 2));
      spot(ctx, x, y, instrument === 'wall' ? 4 : 5, side ? colors.mid : colors.danger);
      spot(ctx, Math.max(margin, x - 12), y, 3, side ? colors.mid : colors.danger);
    }
    impact(ctx, end, w, h, colors, instrument, effect, reduced);
    const active = effect && effect.age < 300;
    const state = active ? (effect.kind === 'lock' ? 'react' : 'work') : 'idle';
    meter = mountMeter(ctx, w, h, colors, reading, target, effect, instrument, reduced);
    pose = { id, role, action: effect?.action ?? '', revision: effect?.revision ?? 0, state };
  };
  function subject() {
    if (!meter) return null;
    const { left, top } = canvas.getBoundingClientRect();
    const { x, y, radius } = meter;
    const root = { x: left + x, y: top + y + radius + 5 };
    const bounds = { x: left + x - radius, y: top + y - radius, width: radius * 2, height: radius * 2 + 5 };
    const face = { ...bounds, height: radius * 2 };
    return { id, kind: 'actor', layer: canvas, root, bounds, face, height: bounds.height,
      contact: { point: root, surface: root } };
  }
  return { draw, subject, reaction(world) {
    const actor = subject();
    return actor && { ...pose, x: actor.root.x - world.left, y: actor.bounds.y - world.top, height: actor.height };
  } };
}

const meterRadius = (w, h) => Math.min(32, h * .17, w * .1);

function mountMeter(ctx, w, h, colors, reading, target, effect, instrument, reduced) {
  const radius = meterRadius(w, h);
  const x = w * .18;
  const y = radius + 8;
  const active = effect && effect.age <= (reduced ? 1120 : 300);
  const lock = active && effect.kind === 'lock';
  const line = instrument === 'spring' ? 2.5 : 1.5;
  box(ctx, x - radius - 4, y + radius + 5, (radius + 4) * 2, 4, colors.ink);
  box(ctx, x - radius * .55, y, radius * 1.1, radius + 5, colors.mid, colors.ink, line);
  spot(ctx, x, y, radius, colors.ink);
  spot(ctx, x, y, radius - line, lock ? colors.success : active ? colors.ground : colors.surface);
  const progress = active && !reduced ? Math.min(1, effect.age / 210) : 1;
  const needle = reading + ((effect?.from ?? reading) - reading) * (1 - progress) ** 2;
  const fraction = Math.min(1, needle / Math.max(target * 2, needle));
  const angle = Math.PI * (1.18 + .72 * fraction);
  path(ctx, [[x, y], [x + Math.cos(angle) * radius * .75, y + Math.sin(angle) * radius * .75]],
    active ? colors.danger : colors.accent, 2.4);
  const eye = radius * .27;
  for (const dx of [-eye, eye]) {
    if (lock) path(ctx, [[x + dx - 2, y + eye], [x + dx, y + eye - 2], [x + dx + 2, y + eye]], colors.ink, 1.8);
    else spot(ctx, x + dx, y + eye, active ? 2.7 : 1.5, colors.ink);
  }
  return { x, y, radius };
}

function perimeter(width, height, inset) {
  const c = Math.min(28, inset.x * 1.5 + 10);
  const [l, t, r, b] = [inset.x, inset.y, width - inset.x, height - inset.y];
  return [[l + c, t], [r - c, t], [r, t + c], [r, b - c], [r - c, b], [l + c, b], [l, b - c], [l, t + c], [l + c, t]];
}

function along(points, lengths, total, distance) {
  let d = ((distance % total) + total) % total;
  for (let i = 1; i < points.length; i++) {
    if (d <= lengths[i - 1]) {
      const f = d / lengths[i - 1];
      const [a, b] = [points[i - 1], points[i]];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    d -= lengths[i - 1];
  }
  return points[0];
}

export function createHallPainter(canvas, instrument) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let width = 0;
  let height = 0;
  let ratio = 1;
  let colors, backingLayer, loop, lengths, total;
  let resized = true;
  let lastTime;
  new ResizeObserver(() => { resized = true; }).observe(canvas);

  return (time, reduced) => {
    const redraw = resized;
    if (resized) {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      ratio = devicePixelRatio || 1;
      if (!width || !height) return;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      backingLayer = document.createElement('canvas');
      backingLayer.width = canvas.width;
      backingLayer.height = canvas.height;
      const bg = backingLayer.getContext('2d');
      bg.scale(ratio, ratio);
      colors = palette();
      bg.fillStyle = colors.sky;
      bg.fillRect(0, 0, width, height);
      // Workshop paper: a soft lamp pool and a faint drafting grid.
      const glow = bg.createRadialGradient(width / 2, height * .42, 20, width / 2, height * .42, Math.max(width, height) * .7);
      glow.addColorStop(0, colors.surface);
      glow.addColorStop(1, colors.sky);
      bg.fillStyle = glow;
      bg.fillRect(0, 0, width, height);
      bg.globalAlpha = instrument === 'spring' ? .16 : .12;
      const step = instrument === 'wall' ? 18 : 28;
      bg.beginPath();
      for (let x = (width / 2) % step; x < width; x += step) { bg.moveTo(x, 0); bg.lineTo(x, height); }
      for (let y = 0; y < height; y += step) { bg.moveTo(0, y); bg.lineTo(width, y); }
      bg.strokeStyle = colors.mid;
      bg.lineWidth = 1;
      bg.stroke();
      bg.globalAlpha = 1;
      // A bus bar framing the room; current runs around it at rest.
      const side = (width - Math.min(1112, width)) / 2;
      const inset = { x: side > 56 ? side / 2 : 6, y: 6 };
      loop = perimeter(width, height, inset);
      lengths = loop.slice(1).map((p, i) => Math.hypot(p[0] - loop[i][0], p[1] - loop[i][1]));
      total = lengths.reduce((a, b) => a + b, 0);
      bg.globalAlpha = .55;
      path(bg, loop, colors.mid, instrument === 'spring' ? 4 : 3);
      bg.globalAlpha = 1;
      for (let i = 1; i < loop.length; i++) spot(bg, loop[i][0], loop[i][1], 4, colors.mid);
      resized = false;
    }
    const tick = reduced ? 0 : time;
    if (!redraw && tick === lastTime) return;
    lastTime = tick;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backingLayer, 0, 0);
    ctx.scale(ratio, ratio);
    // Charge packets: a bright head with a fading tail, alternating polarity colours.
    for (let n = 0; n < 6; n++) {
      const head = tick / 12 + n * total / 6;
      const color = n % 2 ? colors.accent : colors.danger;
      for (let k = 0; k < 6; k++) {
        const [x, y] = along(loop, lengths, total, head - k * 11);
        ctx.globalAlpha = 1 - k * .15;
        spot(ctx, x, y, 6.5 - k * .8, color);
      }
      const [x, y] = along(loop, lengths, total, head);
      ctx.globalAlpha = .22;
      spot(ctx, x, y, 13, color);
    }
    ctx.globalAlpha = 1;
  };
}

export function paintCertificate(canvas, status) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const colors = palette();
  const ink = status === 'won' ? colors.success : status === 'lost' ? colors.danger : colors.accent;
  // Certificate paper: warm fill, a double rule frame and faint guilloche waves.
  box(ctx, 0, 0, width, height, colors.surface);
  ctx.globalAlpha = .12;
  for (let row = 0; row < 7; row++) {
    const base = height * (row + .5) / 7;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 6) {
      const y = base + Math.sin(x / 23 + row) * 5 + Math.sin(x / 9 + row * 2) * 2;
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.globalAlpha = .8;
  box(ctx, 5, 5, width - 10, height - 10, 'transparent', ink, 2, 12);
  box(ctx, 10, 10, width - 20, height - 20, 'transparent', ink, 1, 9);
  ctx.globalAlpha = 1;
  // Seal in the art column (left on wide screens, top-left on phones).
  const phone = width < 500;
  const r = (phone ? 64 : 92) / 2 - 3;
  const x = (phone ? 12 : 18) + r + 3;
  const y = phone ? 12 + r + 6 : height / 2;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = i * Math.PI / 12;
    const rr = i % 2 ? r : r * .86;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fillStyle = ink;
  ctx.fill();
  spot(ctx, x, y, r * .68, colors.surface);
  spot(ctx, x, y, r * .58, ink);
  const s = r * .3;
  ctx.lineCap = 'round';
  if (status === 'won') {
    path(ctx, [[x - s, y], [x - s * .25, y + s * .75], [x + s, y - s * .8]], colors.surface, 4);
  } else {
    const lift = status === 'draw' ? s * .3 : 0;
    path(ctx, [[x - s, y - lift], [x + s, y - lift]], colors.surface, 4);
    if (status === 'draw') path(ctx, [[x - s, y + lift], [x + s, y + lift]], colors.surface, 4);
  }
}
