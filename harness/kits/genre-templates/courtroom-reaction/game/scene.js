const paletteNames = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
const HOLD_MS = 900;
const BLEND_MS = 260;

// One painted room fills the screen: the wall, the machine bay with its crew, and the counter.
// The DOM slip, handset and stamp sit on top. Every frame publishes the painted cast for the
// life and staging witnesses, so what they read is what the player sees.
export function makeScene(canvas, machine, { band, slip }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const css = getComputedStyle(document.documentElement);
  const p = Object.fromEntries(paletteNames.map((key) => [key, css.getPropertyValue('--ga-' + key).trim()]));
  const pack = document.documentElement.dataset.pack;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const wall = document.createElement('canvas');
  let wallKey = '';
  let last = -100;
  let invalidated = true;
  let published = null;
  window.__GA_LIFE__ = () => published?.life ?? null;
  window.__GA_ART_STAGE__ = () => published?.stage ?? null;

  const box = (g, x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  function path(g, points, fill, edge, weight = 3) {
    g.beginPath();
    g.moveTo(...points[0]);
    for (const point of points.slice(1)) g.lineTo(...point);
    if (fill) {
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = weight;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.stroke();
    }
  }
  function ring(g, x, y, r, fill, edge = p.ink, weight = 3) {
    g.beginPath();
    g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = weight;
      g.stroke();
    }
  }
  function dots(g, x, y, w, h, spacing, size, fill, alpha, density = () => 1) {
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = fill;
    for (let row = 0, py = y; py < y + h; row++, py += spacing) {
      for (let px = x + (row % 2) * spacing / 2; px < x + w; px += spacing) {
        const s = size * density((py - y) / h, (px - x) / w);
        if (s > .3) g.fillRect(px, py, s, s);
      }
    }
    g.restore();
  }

  // Static layers: wall texture, the pin board behind the slip and the counter.
  function paintWall(width, height, dpr, room) {
    wall.width = Math.round(width * dpr);
    wall.height = Math.round(height * dpr);
    const g = wall.getContext('2d', { alpha: false });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    box(g, 0, 0, width, height, p.sky);
    const floor = room.floor;
    if (pack === 'bold-comic') {
      dots(g, 0, 0, width, floor, 11, 4, p.ground, .45, (v) => .35 + v * .9);
      g.save();
      g.globalAlpha = .18;
      for (let x = -height; x < width; x += 46) path(g, [[x, floor], [x + floor * .7, 0]], null, p.mid, 5);
      g.restore();
    } else if (pack === 'monochrome-dither') {
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      g.save();
      g.fillStyle = p.mid;
      for (let y = 0; y < floor; y += 3) {
        for (let x = 0; x < width; x += 3) {
          const level = .08 + .32 * (y / floor) * (1 - Math.abs(x / width - .4));
          if (bayer[(y / 3 % 4) * 4 + (x / 3 % 4)] / 16 < level) g.fillRect(x, y, 1.5, 1.5);
        }
      }
      g.restore();
    } else {
      g.save();
      g.globalAlpha = .07;
      for (let x = 12; x < width; x += 26) box(g, x, 0, 9, floor, p.ink);
      g.restore();
      dots(g, 0, 0, width, floor, 17, 1.6, p.ink, .16);
    }
    if (room.slip) {
      const { x, y, w, h } = room.slip;
      const m = 14;
      box(g, x - m, y - m, w + m * 2, h + m * 2, p.night);
      g.save();
      g.globalAlpha = .4;
      dots(g, x - m, y - m, w + m * 2, h + m * 2, 6, 1.5, p.mid, 1);
      g.restore();
      g.strokeStyle = p.ground;
      g.lineWidth = 3;
      g.strokeRect(x - m + 1.5, y - m + 1.5, w + m * 2 - 3, h + m * 2 - 3);
    }
    // Counter: a long desk front under the floor line.
    box(g, 0, floor, width, height - floor, p.ground);
    box(g, 0, floor, width, 7, p.ink);
    g.save();
    g.globalAlpha = .16;
    for (let y = floor + 22; y < height; y += 19) path(g, [[0, y], [width, y + 3]], null, p.ink, 1.5);
    g.restore();
    box(g, 0, floor + 7, width, 5, p.mid);
  }

  function drawMachine(g, bay, now, { slide, stopped, ok, live, age, still }) {
    g.save();
    g.beginPath();
    g.rect(bay.x, bay.y, bay.w, bay.h);
    g.clip();
    box(g, bay.x, bay.y, bay.w, bay.h, machine === 'rail' ? p.sky : p.night);
    const zoom = Math.min(bay.w / 420, bay.h / 340);
    g.translate(bay.x + bay.w / 2 - 300 * zoom, bay.y + bay.h - 340 * zoom);
    g.scale(zoom, zoom);
    const theta = still ? 0 : now / 850;
    const hum = still ? 0 : Math.sin(now / 370) * 2;
    if (machine === 'press') {
      box(g, -400, -600, 1400, 900, p.night);
      for (let x = -100; x < 690; x += 55) path(g, [[x, -600], [x, 296]], null, p.mid, 1);
      for (let y = 16; y < 277; y += 29) path(g, [[-90, y], [690, y]], null, p.mid, 1);
      path(g, [[8, 300], [173, 93], [398, 93], [591, 300]], p.ground);
      g.globalAlpha = .53;
      path(g, [[88, 298], [227, 93], [345, 93], [522, 298]], p.sky);
      g.globalAlpha = 1;
      path(g, [[286, -600], [286, 71]], null, p.ink, 6);
      path(g, [[268, 64], [304, 64], [330, 98], [242, 98]], p.surface, p.ink);
      ring(g, 285, 98, 11, p['on-accent']);
      box(g, -400, 316, 1400, 140, p.ink);
      box(g, -400, 305, 1400, 20, p.mid);
      path(g, [[141, 293], [161, 154], [170, 144], [311, 144], [364, 208], [386, 292]], p.ink);
      path(g, [[162, 298], [189, 176], [300, 176], [339, 216], [350, 298]], p.mid, p.ink);
      box(g, 127, 289, 290, 19, p.accent);
      box(g, 214, 260, 158, 14, p.night);
      path(g, [[267, 246], [390, 246], [465, 287], [333, 287]], p.ground, p.ink);
      const page = (stopped ? -18 : 38) * slide;
      path(g, [[299 + page, 244], [374 + page, 244], [410 + page, 268], [333 + page, 268]], p.surface, p.ink, 2);
      path(g, [[323 + page, 250], [374 + page, 250], [389 + page, 261], [339 + page, 261]], p.mid);
      ring(g, 223, 221, 53, p.ink); ring(g, 223, 221, 46, p.ground); ring(g, 223, 221, 36, p.night);
      for (let i = 0; i < 6; i++) {
        const at = theta + i * Math.PI / 3;
        path(g, [[223, 221], [223 + Math.cos(at) * 38, 221 + Math.sin(at) * 38]], null, p.ground, 6);
      }
      ring(g, 223, 221, 10, p.accent);
      const belt = still ? 0 : (now / 40) % 30;
      for (let x = 440 + belt; x < 640; x += 30) box(g, x, 296, 18, 4, p.surface);
      for (let i = 0; i < 8; i++) box(g, 30, 290 - i * 3, 69, 2, i % 2 ? p.surface : p.ground);
    } else if (machine === 'rail') {
      box(g, -400, -600, 1400, 925, p.sky);
      path(g, [[-400, 220], [86, 83], [172, 170], [308, 60], [497, 212], [555, 112], [1000, 221], [1000, 420], [-400, 420]], p.ground, p.ink, 4);
      path(g, [[-400, 281], [65, 227], [146, 274], [279, 170], [414, 230], [500, 180], [1000, 254], [1000, 420], [-400, 420]], p.mid, p.ink, 4);
      dots(g, -7, 200, 625, 135, 7, 1.5, p.ink, .3);
      path(g, [[-80, 384], [675, 162]], null, p.ink, 24);
      path(g, [[-80, 415], [675, 194]], null, p.ink, 24);
      for (let i = -60; i < 670; i += 27) path(g, [[i, 401 - i * .294], [i - 6, 369 - i * .294]], null, p.surface, 5);
      path(g, [[63, 197], [547, 68]], null, p.ink, 5);
      const cable = still ? 0 : (now / 30) % 24;
      g.save();
      g.setLineDash([10, 14]);
      g.lineDashOffset = -cable;
      path(g, [[63, 190], [547, 61]], null, p.surface, 3);
      g.restore();
      path(g, [[62, 198], [62, 347]], null, p.ink, 8);
      path(g, [[550, 64], [550, 198]], null, p.ink, 8);
      ring(g, 550, 64, 22, p.surface, p.ink, 4);
      for (let i = 0; i < 4; i++) {
        const at = theta * 1.6 + i * Math.PI / 2;
        path(g, [[550, 64], [550 + Math.cos(at) * 18, 64 + Math.sin(at) * 18]], null, p.ink, 4);
      }
      g.save();
      g.translate((stopped ? -24 : 100) * slide, (stopped ? 7 : -29) * slide + hum);
      path(g, [[173, 277], [190, 219], [319, 184], [355, 244], [359, 270], [197, 316]], p.accent, p.ink, 6);
      path(g, [[182, 225], [190, 207], [319, 172], [336, 180]], p.surface, p.ink, 5);
      path(g, [[207, 227], [246, 216], [249, 256], [206, 267]], p.surface, p.ink, 3);
      path(g, [[258, 212], [295, 202], [314, 237], [263, 252]], p.surface, p.ink, 3);
      path(g, [[191, 278], [350, 234]], null, p.surface, 5);
      ring(g, 223, 307, 13, p.night); ring(g, 325, 278, 13, p.night);
      ring(g, 342, 254, 7, ok ? p.success : p.surface);
      g.restore();
    } else {
      box(g, -400, -600, 1400, 1000, p.night);
      path(g, [[112, 333], [182, 107], [420, 107], [494, 333]], p.mid);
      dots(g, 0, 95, 600, 256, 4, 1.5, p.ink, .3);
      for (const x of [44, 436]) {
        box(g, x, 126, 119, 180, p.ink);
        for (let i = 0; i < 6; i++) {
          box(g, x + 9, 137 + 26 * i, 101, 20, p.ground);
          box(g, x + 51, 144 + 26 * i, 18, 5, p.ink);
        }
      }
      ring(g, 302, 206, 112, p.ink, p.surface, 6);
      ring(g, 302, 206, 95, p.mid, p.ground, 3);
      ring(g, 302, 206, 73, p.night, p.ink, 3);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + slide * .32 + theta * .25;
        ring(g, 302 + Math.cos(a) * 83, 206 + Math.sin(a) * 83, 4, p.surface, null);
      }
      ring(g, 302, 206, 29, p.ink, p.surface, 4);
      ring(g, 302, 206, 8, p.ground);
      const needle = theta * .9;
      path(g, [[302, 206], [302 + Math.sin(needle) * 58, 206 - Math.cos(needle) * 58 - slide * 8]], null, p.surface, 5);
      box(g, -400, 318, 1400, 12, p.ground);
      path(g, [[170, 318], [215, 264], [374, 264], [420, 319]], p.ground, p.ink);
      path(g, [[223, 274], [370, 274], [396, 310], [193, 310]], p.ink);
      const tray = still ? 0 : (now / 55) % 32;
      for (let i = 0; i < 5; i++) box(g, 217 + 32 * i, 286 - 8 * slide, 22, 13, p.surface);
      for (let x = -60 + tray; x < 160; x += 32) box(g, x, 312, 22, 6, p.surface);
    }
    const lamp = !live ? p.mid : age < 450 ? (ok ? p.success : p.danger) : p.surface;
    ring(g, 520, 83, 12, p.ink, p.surface);
    ring(g, 520, 83, 5, lamp, null);
    g.restore();
    g.lineWidth = Math.max(4, bay.w * .014);
    g.strokeStyle = p.ink;
    g.strokeRect(bay.x, bay.y, bay.w, bay.h);
  }

  const looks = {
    caller: { coat: p.accent, trim: p['on-accent'], hat: true, facing: 1 },
    clerk: { coat: p.mid, trim: p.surface, hat: false, facing: -1 },
  };
  // Arm angles are radians from straight down, positive forward (towards the facing side).
  const poses = {
    idle: { front: [.18, .1], back: [-.12, .05], lean: 0, head: 0 },
    work: { front: [1.25, 1.1], back: [2.55, 2.9], lean: .05, head: .05 },
    react: { front: [.9, 1.9], back: [-.5, .4], lean: -.08, head: -.12 },
    celebrate: { front: [2.7, 2.9], back: [-2.7, -2.9], lean: 0, head: -.15 },
    fail: { front: [2.4, 3.2], back: [-.05, .05], lean: .12, head: .32 },
  };
  const mix = (a, b, k) => a + (b - a) * k;

  function figure(g, id, x, foot, h, pose, from, blend, t, talking) {
    const look = looks[id];
    const s = look.facing;
    const a = poses[from] ?? poses.idle, b = poses[pose] ?? poses.idle;
    const k = Math.min(1, Math.max(0, blend));
    const breathe = t ? Math.sin(t / 520 + (id === 'clerk' ? 1.7 : 0)) * h * .008 : 0;
    const wave = t && pose !== 'idle' ? Math.sin(t / 95) * .16 : 0;
    const lean = mix(a.lean, b.lean, k);
    const headTilt = mix(a.head, b.head, k);
    const hip = foot - h * .44;
    const shoulderY = foot - h * .79 + breathe;
    const torsoTop = shoulderY - h * .015;
    const neckX = x + s * lean * h * .3;
    const headR = h * .095;
    const headX = neckX + s * headTilt * h * .08;
    const headY = torsoTop - headR * 1.05 + Math.abs(headTilt) * h * .02;
    const line = Math.max(2, h * .018);
    // legs
    for (const dx of [-.055, .055]) path(g, [[x + dx * h, hip], [x + dx * h * 1.15, foot - h * .025]], null, p.ink, h * .07);
    for (const dx of [-.055, .055]) box(g, x + dx * h * 1.15 - h * .02 + s * h * .02, foot - h * .04, h * .085, h * .04, p.ink);
    // back arm, torso, front arm
    const arm = (side, angles) => {
      const sx = neckX + side * h * .12;
      const upper = mix(angles[0][0], angles[1][0], k) + (side === s ? wave : 0);
      const lower = mix(angles[0][1], angles[1][1], k) + (side === s ? wave * 1.4 : 0);
      const ex = sx + s * Math.sin(upper) * h * .17, ey = shoulderY + Math.cos(upper) * h * .17;
      const hx = ex + s * Math.sin(lower) * h * .16, hy = ey + Math.cos(lower) * h * .16;
      path(g, [[sx, shoulderY], [ex, ey], [hx, hy]], null, p.ink, h * .072);
      path(g, [[sx, shoulderY], [ex, ey], [hx, hy]], null, look.coat, h * .045);
      ring(g, hx, hy, h * .032, p.surface, p.ink, line * .7);
      return { x: hx, y: hy };
    };
    arm(-s, [a.back, b.back]);
    path(g, [[neckX - h * .13, torsoTop], [neckX + h * .13, torsoTop], [x + h * .17, hip + h * .06], [x - h * .17, hip + h * .06]], look.coat, p.ink, line);
    path(g, [[neckX, torsoTop + h * .01], [neckX, hip + h * .03]], null, look.trim, line);
    const hand = arm(s, [a.front, b.front]);
    // head
    ring(g, headX, headY, headR, p.surface, p.ink, line);
    if (look.hat) {
      path(g, [[headX - headR * 1.05, headY - headR * .35], [headX + headR * 1.05, headY - headR * .35],
        [headX + headR * .8, headY - headR * 1.05], [headX - headR * .8, headY - headR * 1.05]], look.coat, p.ink, line * .8);
      path(g, [[headX - headR * .2 * s, headY - headR * .35], [headX + headR * 1.5 * s, headY - headR * .3]], null, p.ink, line * 1.2);
    } else {
      path(g, [[headX - headR, headY - headR * .2], [headX - headR * .6, headY - headR * .95],
        [headX + headR * .7, headY - headR * .9], [headX + headR, headY - headR * .3]], p.night);
    }
    const eye = Math.max(1.5, headR * .16);
    box(g, headX + s * headR * .35 - eye / 2, headY - headR * .05, eye, eye * 1.3, p.ink);
    box(g, headX + s * headR * .72 - eye / 2, headY - headR * .05, eye, eye * 1.3, p.ink);
    const open = talking ? (t ? (Math.sin(t / 70) + 1) * .5 : 1) * headR * .25 : 0;
    box(g, headX + s * headR * .5 - headR * .18, headY + headR * .42, headR * .36, Math.max(line * .6, open), p.ink);
    return {
      bounds: { x: x - h * .26, y: headY - headR * 1.1, width: h * .52, height: foot - (headY - headR * 1.1) },
      face: { x: headX - headR, y: headY - headR, width: headR * 2, height: headR * 2 },
      hand,
    };
  }

  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
  }

  function paint(now, view) {
    if (!invalidated && (motion.matches || view.paused || now - last < 32)) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    invalidated = false;
    last = now;
    const still = motion.matches;
    const t = still ? 0 : now;
    const dpr = Math.min(3, devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const stage = rectOf(band);
    const paper = slip.getClientRects().length ? rectOf(slip) : null;
    const floor = Math.round(stage.bottom);
    const room = { floor, slip: paper && paper.x > stage.right - 4 ? paper : null };
    const key = [width, height, dpr, floor, room.slip && [room.slip.x, room.slip.y, room.slip.w, room.slip.h].map(Math.round)].join();
    if (key !== wallKey) {
      paintWall(width, height, dpr, room);
      wallKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(wall, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const h = Math.max(36, Math.min(stage.h * .72, stage.w * .44, 250));
    const bayW = stage.w * .6, bayH = Math.min(stage.h - Math.max(4, stage.h * .04), bayW * 1.15);
    const bay = { x: stage.x, y: stage.bottom - bayH, w: bayW, h: bayH };
    const slide = still ? 0 : Math.max(0, 1 - view.age / 450);
    drawMachine(ctx, bay, t, { slide, stopped: view.stopped, ok: view.ok, live: view.live, age: view.age, still });

    // Shift clock above the bay: the second hand sweeps while the desk is open.
    const headroom = bay.y - stage.y;
    if (headroom >= 48) {
      const r = Math.min(46, headroom * .38), cx = bay.x + bay.w / 2, cy = stage.y + headroom / 2;
      ring(ctx, cx, cy, r, p.surface, p.ink, Math.max(2, r * .09));
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        path(ctx, [[cx + Math.sin(a) * r * .78, cy - Math.cos(a) * r * .78], [cx + Math.sin(a) * r * .9, cy - Math.cos(a) * r * .9]], null, p.ink, Math.max(1.5, r * .05));
      }
      const sec = still ? 0 : now / 1000 * Math.PI / 30, min = still ? .6 : now / 60000 * Math.PI / 30 + .6;
      path(ctx, [[cx, cy], [cx + Math.sin(min * 12) * r * .5, cy - Math.cos(min * 12) * r * .5]], null, p.ink, Math.max(2, r * .1));
      path(ctx, [[cx, cy], [cx + Math.sin(min) * r * .72, cy - Math.cos(min) * r * .72]], null, p.ink, Math.max(1.5, r * .07));
      path(ctx, [[cx, cy], [cx + Math.sin(sec) * r * .82, cy - Math.cos(sec) * r * .82]], null, p.accent, Math.max(1, r * .04));
    }
    // Pendant lamp with a slow swing; its pool of light falls on the crew.
    const lampX = stage.x + stage.w * .79, lampTop = stage.y;
    const swing = still ? 0 : Math.sin(now / 1300) * .07;
    const cord = Math.max(18, stage.h * .16);
    const lx = lampX + Math.sin(swing) * cord, ly = lampTop + Math.cos(swing) * cord;
    ctx.save();
    ctx.globalAlpha = pack === 'monochrome-dither' ? .16 : .2;
    path(ctx, [[lx - h * .06, ly], [lx + h * .06, ly], [lampX + (lx - lampX) * 4 + h * .7, floor], [lampX + (lx - lampX) * 4 - h * .7, floor]], p['on-accent']);
    ctx.restore();
    path(ctx, [[lampX, lampTop], [lx, ly]], null, p.ink, 2);
    path(ctx, [[lx - h * .08, ly + h * .05], [lx - h * .035, ly], [lx + h * .035, ly], [lx + h * .08, ly + h * .05]], p.accent, p.ink, 2);

    // Wall telephone beside the bay, wired to the caller.
    const caller = view.cast.caller, clerk = view.cast.clerk;
    const callerX = stage.x + stage.w * .67, clerkX = stage.x + stage.w * .88;
    const phone = { x: stage.x + stage.w * .6 + 6, y: floor - h * .86, w: Math.max(12, h * .1), h: Math.max(18, h * .16) };
    box(ctx, phone.x, phone.y, phone.w, phone.h, p.ink);
    box(ctx, phone.x + phone.w * .2, phone.y + phone.h * .15, phone.w * .6, phone.h * .25, view.ringing && !still && Math.floor(now / 180) % 2 ? p.danger : p.surface);

    const time = (actor) => view.now - actor.at;
    const posed = (actor) => {
      if (actor.hold || still) return { pose: actor.state, from: actor.state, blend: 1 };
      const age = time(actor);
      if (age < HOLD_MS) return { pose: actor.state, from: actor.prev, blend: age / BLEND_MS };
      return { pose: 'idle', from: actor.state, blend: (age - HOLD_MS) / BLEND_MS };
    };
    const subjects = [];
    const life = [];
    for (const [id, x, role, actor] of [['caller', callerX, 'npc', caller], ['clerk', clerkX, 'player', clerk]]) {
      const shown = posed(actor);
      const talking = id === 'caller' && view.talking;
      const drawn = figure(ctx, id, x, floor, h, shown.pose, shown.from, shown.blend, t, talking);
      if (id === 'caller' && (talking || shown.pose === 'work')) {
        path(ctx, [[phone.x + phone.w / 2, phone.y + phone.h], [drawn.hand.x, drawn.hand.y]], null, p.ink, 2);
      }
      const settled = shown.blend >= 1 ? shown.pose : shown.blend < .5 ? shown.from : shown.pose;
      life.push({ id, role, x, y: drawn.bounds.y, height: drawn.bounds.height, revision: actor.revision,
        state: settled, action: actor.action });
      subjects.push({ id, kind: 'actor', layer: canvas, bounds: drawn.bounds, face: drawn.face,
        root: { x, y: floor }, contact: { point: { x, y: floor }, surface: { x, y: floor } }, height: drawn.bounds.height });
    }
    // Ambient dust in the lamp light.
    if (!still) {
      ctx.save();
      ctx.globalAlpha = .55;
      for (let i = 0; i < 18; i++) {
        const drift = (now / (2600 + i * 170) + i * .37) % 1;
        const mx = lampX + Math.sin(i * 2.3 + now / 1900) * h * .55;
        const my = ly + (floor - ly) * drift;
        box(ctx, mx, my, 2.5, 2.5, p.surface);
      }
      ctx.restore();
    }
    published = { life: { actors: life, depth: null }, stage: { scene: 'dispatch-room', subjects } };
  }

  return { paint, invalidate() { invalidated = true; } };
}
