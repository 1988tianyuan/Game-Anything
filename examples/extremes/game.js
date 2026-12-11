/* 极限勘测
 * 知识点：驻点（坡为零）不等于极值点；极值点也可能不可导（尖点）。
 * 判定量：标杆位置 vs 真实的局部极值位置。真值由 f 本身与数值导数确认，不用近似。
 */

const LEVELS = [
  {
    title: '第一天 · 一道梁',
    sub: '坡在变，真正的转折点只有一个',
    f: x => x * x - 2 * x,
    view: [-0.6, 2.6],
    start: -0.3,
    extrema: [{ x: 1, type: 'min' }],
    posts: 1, probes: 2, dusk: 20,
    script: [
      ['老测量员 秦', '第一天。这条梁子上只有一个真正的底。'],
      ['学徒 小满', '坡为零的地方就是顶吧？'],
      ['老测量员 秦', '先看，再读。别把仪器当成答案。']
    ]
  },
  {
    title: '第二天 · 平台的脊',
    sub: '有两处坡是平的，可只有一处真的折返',
    f: x => 0.25 * x * x * x * x - x * x * x / 3 - 0.5 * x * x + x,
    view: [-1.7, 1.7],
    start: -1.55,
    extrema: [{ x: -1, type: 'min' }],
    posts: 2, probes: 3, dusk: 22,
    script: [
      ['老测量员 秦', '第二天。这一段有两处坡是平的。'],
      ['学徒 小满', '两处都插上？'],
      ['老测量员 秦', '杆有多，不是每一根都要用出去。坡平的地方，未必是拐点。']
    ]
  },
  {
    title: '第三天 · 尖脊',
    sub: '有一处低得像谷，仪器在那里读不出',
    f: x => Math.abs(x) - x * x / 2,
    view: [-1.85, 1.85],
    start: -1.65,
    extrema: [{ x: 0, type: 'min' }, { x: -1, type: 'max' }, { x: 1, type: 'max' }],
    posts: 4, probes: 4, dusk: 24,
    script: [
      ['老测量员 秦', '第三天。这道梁子有一处是尖的。'],
      ['学徒 小满', '尖的地方，坡度是多少？'],
      ['老测量员 秦', '读不出来。可读不出来，不等于没有。']
    ]
  }
];

const TOL = 0.07;
const PROBE_COST = 2.2;
const WALK_SPEED = 0.82;
const X_MIN = -2, X_MAX = 2;
const XE = 2.15;

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');

let W = 0, H = 0, DPR = 1, MX = 0;

const S = {
  li: 0, px: -1.5, posts: [], probes: 0, dusk: 0, duskTotal: 0,
  t: 0, done: false, played: false,
  gauge: { shown: 0, pop: 0, near: null },
  stations: [], pops: [], dust: [], poke: [],
  sayObj: null, scriptT: 0,
  clouds: [], birds: [], ridges: [], grass: [], rocks: [],
  yr: { lo: -1, hi: 1 }, sunT: 0, face: 1, walk: 0, moving: false
};

const cur = () => LEVELS[S.li];

/* ---------------- 基础工具 ---------------- */

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  const r = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${r[0]},${r[1]},${r[2]})`;
}
function rngFactory(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}
function mapX(x) {
  const a = S.v0, b = S.v1;
  return MX + (x - a) / (b - a) * (W - 2 * MX);
}
function mapY(v) {
  const r = S.yr;
  const k = r.hi - r.lo < 1e-6 ? 0.5 : (v - r.lo) / (r.hi - r.lo);
  const range = Math.min(H * 0.45, W * 0.72);
  return H * 0.76 - k * range;
}

/* 数值导数。左右斜率不一致（尖点）时返回 null —— 仪器"读不出"。 */
function slope(x) {
  const f = cur().f, h = 0.012;
  const l = (f(x) - f(x - h)) / h;
  const r = (f(x + h) - f(x)) / h;
  if (Math.abs(r - l) > 0.4) return null;
  const s = (l + r) / 2;
  return Math.abs(s) < 0.008 ? 0 : s;
}

/* ---------------- 关卡初始化 ---------------- */

function buildLevel(i) {
  S.li = i;
  const L = cur();

  S.px = L.start;
  S.v0 = L.view[0];
  S.v1 = L.view[1];
  S.posts = [];
  S.probes = L.probes;
  S.duskTotal = L.dusk;
  S.dusk = L.dusk;
  S.t = 0;
  S.done = false;
  S.lastGrade = null;
  S.pops = [];
  S.dust = [];
  S.poke = [];
  S.sayObj = null;
  S.scriptT = 0;
  S.saidNull = false;
  S.script = L.script.map((s, i) => ({ at: 0.7 + i * 4.4, who: s[0], text: s[1] }));
  S.gauge = { shown: 0, pop: 0, near: null };
  S.stations = [];
  S.sunT = 0;
  S.moving = false;
  S.walk = 0;

  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= 240; k++) {
    const x = S.v0 + (S.v1 - S.v0) * k / 240;
    const v = L.f(x);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (hi - lo < 1e-6) { hi = lo + 1; }
  S.yr = { lo, hi };

  const r = rngFactory(1000 + i * 77);

  S.clouds = [
    { x: 0.14, y: 0.25, w: 0.10, v: 0.0055 },
    { x: 0.62, y: 0.17, w: 0.135, v: 0.0038 },
    { x: 0.42, y: 0.11, w: 0.062, v: 0.0072 }
  ];

  S.birds = [
    { x: 0.30, y: 0.20, s: 1, sx: 0, sy: 0, scare: 0 },
    { x: 0.34, y: 0.24, s: 0.85, sx: 0, sy: 0, scare: 0 },
    { x: 0.62, y: 0.12, s: 0.9, sx: 0, sy: 0, scare: 0 }
  ];

  S.ridges = [
    makeRidge(r, 0.560, 0.070, 26),
    makeRidge(r, 0.632, 0.056, 30),
    makeRidge(r, 0.702, 0.050, 34),
    makeRidge(r, 0.775, 0.040, 38)
  ];

  S.grass = [];
  for (let k = 0; k < 34; k++) {
    S.grass.push({ x: S.v0 + (S.v1 - S.v0) * r(), h: 3 + r() * 5, ph: r() * 6.28 });
  }
  S.rocks = [];
  for (let k = 0; k < 8; k++) {
    S.rocks.push({ x: S.v0 + (S.v1 - S.v0) * r(), w: 3 + r() * 3.4, dy: 1 + r() * 9 });
  }

  document.getElementById('lvTitle').textContent = L.title;
  document.getElementById('lvSub').textContent = L.sub;
  document.body.dataset.lv = String(i);
  updateHud();
  hideSay();
  clearGhosts();
}

function makeRidge(r, baseY, amp, n) {
  const pts = [];
  let y = baseY;
  for (let i = 0; i <= n; i++) {
    y += (r() - 0.5) * amp * 0.9;
    y = Math.max(baseY - amp, Math.min(baseY + amp * 0.5, y));
    pts.push({ x: i / n, y });
  }
  return pts;
}

/* ---------------- 对话 ---------------- */

const elDialog = document.getElementById('dialog');
const elWho = document.getElementById('dw');
const elTxt = document.getElementById('dt');

function say(who, text) {
  S.sayObj = { who, text, t: 0, life: 7 };
  elWho.textContent = who;
  elTxt.textContent = text;
  elDialog.classList.add('on');
}
function hideSay() {
  S.sayObj = null;
  elDialog.classList.remove('on');
}

/* ---------------- HUD ---------------- */

function updateHud() {
  const L = cur();
  document.getElementById('postCount').textContent = `${S.posts.length} / ${L.posts}`;
  document.getElementById('probeCount').textContent = String(S.probes);
  const fill = document.getElementById('duskFill');
  const k = Math.max(0, S.dusk / S.duskTotal);
  fill.style.transform = `scaleX(${k})`;
  fill.style.background = k < 0.28 ? '#d9614e' : '#d9a441';
}

/* ---------------- 输入 ---------------- */

const keys = new Set();
addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(e.key)) e.preventDefault();
  if (keys.has(e.key)) return;
  keys.add(e.key);
  if (e.key === ' ') probe();
  else if (e.key === 'e' || e.key === 'E') togglePost();
  else if (e.key === 'Enter') submit();
  else if (e.key === 'r' || e.key === 'R') { if (S.done) restart(); }
});
addEventListener('keyup', e => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

function probe() {
  if (S.done || !S.played) return;
  if (S.probes <= 0) { say('老测量员 秦', '探针用完了。剩下的路，只能靠眼睛。'); return; }
  S.probes--;
  S.dusk -= PROBE_COST;
  const v = slope(S.px);

  /* 读数不跟着人走：它在原地打一根标桩，往后回头还能对 */
  const i = S.stations.findIndex(s => Math.abs(s.x - S.px) < 0.06);
  const st = { x: S.px, v, t: 0 };
  if (i >= 0) S.stations[i] = st; else S.stations.push(st);
  S.stations.sort((a, b) => a.x - b.x);

  S.gauge.pop = 1;
  updateHud();
  if (v === null && !S.saidNull) {
    S.saidNull = true;
    say('老测量员 秦', '这儿给不出数。别把它当成"没有问题"。');
  }
}

function togglePost() {
  if (S.done || !S.played) return;
  const i = S.posts.findIndex(p => Math.abs(p - S.px) < 0.055);
  if (i >= 0) {
    S.posts.splice(i, 1);
    updateHud();
    return;
  }
  if (S.posts.length >= cur().posts) {
    say('老测量员 秦', '杆就这么多。要换位置，先把旧的拔了。');
    return;
  }
  S.posts.push(S.px);
  S.poke.push({ x: S.px, t: 0 });
  for (let k = 0; k < 7; k++) {
    S.dust.push({
      x: S.px + (Math.random() - 0.5) * 0.02,
      y: 0, vy: -6 - Math.random() * 12,
      vx: (Math.random() - 0.5) * 14,
      life: 1
    });
  }
  updateHud();
}

/* ---------------- 判定 ---------------- */

function grade() {
  const L = cur();
  const taken = new Set();
  const rows = [];
  for (const p of S.posts) {
    let bi = -1, bd = 1e9;
    L.extrema.forEach((e, i) => {
      const d = Math.abs(e.x - p);
      if (d < bd) { bd = d; bi = i; }
    });
    if (bd <= TOL && !taken.has(bi)) {
      taken.add(bi);
      rows.push({ p, ok: true, ref: L.extrema[bi] });
    } else {
      rows.push({ p, ok: false, ref: null, near: bd <= TOL ? bi : -1, d: bd });
    }
  }
  const missing = L.extrema.filter((e, i) => !taken.has(i));
  const pass = missing.length === 0 && rows.every(r => r.ok);
  return { rows, missing, pass };
}

function whyWrong(p) {
  const v = slope(p);
  if (v === null) return '这里是尖的。仪器量不出坡，可两边都比它高。';
  if (Math.abs(v) < 0.15) return '坡确实是零。可路没在这儿折返——它只是一路往前走，恰好平了一下。';
  return '这里还在坡上，不是转折点。';
}

function submit() {
  if (S.done || !S.played) return;
  S.done = true;
  const g = grade();
  S.lastGrade = g;
  showGhosts(g.pass ? [] : g.missing);
  const dark = S.dusk <= 0;
  const box = document.getElementById('ending');
  const items = [];

  if (dark) {
    box.innerHTML = `
      <div class="card">
        <h2>天黑了</h2>
        <p class="lede">日出之前量不完，这一段的记录作废。</p>
        <p class="note">读一次坡要花 ${PROBE_COST} 秒的天光。你花在"确认每一个坡"上的时间，就是从走路的时间里扣的。</p>
        <button id="btnAgain">再来一次</button>
      </div>`;
  } else if (g.pass) {
    const isLast = S.li >= LEVELS.length - 1;
    box.innerHTML = `
      <div class="card">
        <h2>标完了</h2>
        <p class="lede">${S.posts.length} 根杆，每一根都站对了地方。</p>
        <ul>
          ${g.rows.map(r => `<li class="good"><em>x = ${fmtX(r.p)}</em>　${r.ref.type === 'max' ? '最高点' : '最低点'}，站对了。</li>`).join('')}
        </ul>
        <p class="note">坡为零只是"必要条件"，不是判据。真正要问的是——过了这一点，路有没有折返。</p>
        ${isLast
          ? `<button id="btnDone">收工</button>`
          : `<button id="btnNext">下一道梁</button>`}
      </div>`;
  } else {
    const lis = [];
    for (const r of g.rows) {
      if (r.ok) {
        lis.push(`<li class="good"><em>x = ${fmtX(r.p)}</em>　站对了。</li>`);
      } else if (r.near >= 0) {
        lis.push(`<li class="bad"><em>x = ${fmtX(r.p)}</em>　${cur().extrema[r.near].type === 'max' ? '最高点' : '最低点'}已经被标过了，这根多余。</li>`);
      } else {
        lis.push(`<li class="bad"><em>x = ${fmtX(r.p)}</em>　${whyWrong(r.p)}</li>`);
      }
    }
    for (const m of g.missing) {
      lis.push(`<li class="bad"><em>x = ${fmtX(m.x)}</em>　这个${m.type === 'max' ? '最高点' : '最低点'}你没找到。（图上虚线圈的位置）</li>`);
    }
    box.innerHTML = `
      <div class="card">
        <h2>没量对</h2>
        <p class="lede">交上去的 ${S.posts.length} 根杆，只有一部分站得住。</p>
        <ul>${lis.join('')}</ul>
        <button id="btnAgain">再量一次</button>
      </div>`;
  }

  box.hidden = false;
  const b1 = document.getElementById('btnAgain');
  if (b1) b1.onclick = () => { box.hidden = true; restart(); };
  const b2 = document.getElementById('btnNext');
  if (b2) b2.onclick = () => { box.hidden = true; buildLevel(S.li + 1); S.played = true; };
  const b3 = document.getElementById('btnDone');
  if (b3) b3.onclick = () => {
    box.innerHTML = `<div class="card">
      <h2>三天的记录交了</h2>
      <p class="note">坡为零是必要条件，不是判据。极值点要问的是"路有没有折返"——而尖的地方，路折返了，却没有坡。</p>
      <button id="btnAgain2">再走一遍</button></div>`;
    document.getElementById('btnAgain2').onclick = () => { box.hidden = true; buildLevel(0); S.played = true; };
  };
}

function fmtX(v) {
  const s = v.toFixed(2).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

function restart() {
  buildLevel(S.li);
  S.played = true;
}

/* ---------------- 更新 ---------------- */

function update(dt) {
  if (!S.played) return;
  const L = cur();

  S.t += dt;
  if (!S.done) S.dusk = Math.max(-1, S.dusk - dt);
  S.sunT = 1 - Math.max(0, Math.min(1, S.dusk / S.duskTotal));

  let vx = 0;
  if (!S.done) {
    if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) vx -= 1;
    if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) vx += 1;
  }
  S.moving = vx !== 0;
  if (S.moving) {
    S.px = Math.max(S.v0 + 0.02, Math.min(S.v1 - 0.02, S.px + vx * WALK_SPEED * dt));
    S.face = vx > 0 ? 1 : -1;
    S.walk += dt * 9;
    if (Math.random() < dt * 7) {
      S.dust.push({
        x: S.px - vx * 0.03, y: 0,
        vx: -vx * 8 + (Math.random() - 0.5) * 6,
        vy: -3 - Math.random() * 5, life: 0.55
      });
    }
  }

  for (const c of S.clouds) {
    c.x += c.v * dt;
    if (c.x > 1.25) c.x = -0.25;
  }

  for (const b of S.birds) {
    b.x += b.sx * dt;
    b.y += b.sy * dt;
    const d = Math.abs(b.x - (mapX(S.px) / W));
    if (!b.scare && d < 0.13 && S.moving) {
      b.scare = 1;
      b.sx = 0.05;
      b.sy = -0.028;
    }
    if (b.scare) { b.sy -= dt * 0.004; }
  }

  for (const d of S.dust) {
    d.x += d.vx * dt / W * (W / 480);
    d.y += d.vy * dt;
    d.vy += 26 * dt;
    d.life -= dt * 1.6;
  }
  S.dust = S.dust.filter(d => d.life > 0);

  for (const p of S.poke) p.t += dt;
  S.poke = S.poke.filter(p => p.t < 0.9);

  S.gauge.pop = Math.max(0, S.gauge.pop - dt * 2.2);

  /* 仪表只认得脚边那根标桩。走开就回空档——气泡随身晃，数不会跟着人走 */
  let near = null, nd = 1e9;
  for (const st of S.stations) {
    st.t += dt;
    const d = Math.abs(st.x - S.px);
    if (d < nd) { nd = d; near = st; }
  }
  S.gauge.near = nd <= 0.085 ? near : null;
  let want = S.moving ? Math.sin(S.t * 13) * 0.06 : 0;
  if (S.gauge.near) {
    want = S.gauge.near.v === null ? 0 : Math.max(-5, Math.min(5, S.gauge.near.v));
  }
  S.gauge.shown += (want - S.gauge.shown) * Math.min(1, dt * 9);

  if (S.sayObj) {
    S.sayObj.t += dt;
    if (S.sayObj.t > S.sayObj.life) hideSay();
  }
  const wantSay = S.script.find(l => !l.__done && S.t >= l.at);
  if (wantSay) {
    wantSay.__done = true;
    say(wantSay.who, wantSay.text);
  }

  updateHud();
  if (!S.done && S.dusk <= 0) submit();
}

/* ---------------- 绘制 ---------------- */

const SKY = ['#1e2b45', '#3a3554', '#5f405e', '#8d4f54', '#bf704f', '#dd9057'];
const SKY_DUSK = ['#121a2b', '#221f33', '#3a2739', '#533033', '#714232', '#8a5734'];
const MTN = ['#6a5874', '#4e4260', '#38304a', '#2a2a3b'];
const MTN_DUSK = ['#4a3d55', '#382f45', '#282235', '#1c1a26'];

function draw() {
  const k = S.sunT;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const bands = [0, 0.16, 0.27, 0.36, 0.44, 0.52, 1];
  for (let i = 0; i < 6; i++) {
    const y0 = bands[i] * H, y1 = bands[i + 1] * H;
    ctx.fillStyle = mix(SKY[i], SKY_DUSK[i], k);
    ctx.fillRect(0, y0, W, y1 - y0 + 1);
  }

  drawSun(k);
  for (const c of S.clouds) drawCloud(c, k);
  for (const b of S.birds) drawBird(b, k);

  const par = -S.px * 4;
  S.ridges.forEach((pts, i) => {
    drawRidge(pts, mix(MTN[i], MTN_DUSK[i], k), i * 2.2 + par * (0.35 + i * 0.22));
  });

  drawTerrain(k);
  drawRocks(k);
  drawGrass(k);
  drawStations(k);
  drawPosts(k);
  drawSurveyor(k);
  drawDust();
  drawGauge(k);
  if (S.sunT > 0.9) drawDuskVeil(k);
}

function drawSun(k) {
  const x = W * 0.885;
  const y = H * (0.20 + k * 0.31);
  const r = Math.max(15, Math.min(W, H) * 0.036);
  ctx.fillStyle = mix('#ffe6bb', '#f7b877', k);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  ctx.strokeStyle = mix('#ffd39a', '#c98a4f', k);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, 6.2832); ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawCloud(c, k) {
  const x = c.x * W, y = c.y * H, w = c.w * W;
  ctx.fillStyle = mix('#dc9c92', '#6e5163', k);
  const blobs = [[-0.30, 0.00, 0.16, 0.13], [-0.05, -0.08, 0.23, 0.18], [0.24, -0.01, 0.17, 0.14]];
  for (const [dx, dy, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(x + dx * w, y + dy * w, rx * w, ry * w, 0, 0, 6.2832);
    ctx.fill();
  }
  ctx.fillRect(x - 0.46 * w, y, 0.92 * w, Math.max(4, w * 0.07));
}

function drawBird(b, k) {
  const x = b.x * W, y = b.y * H, s = b.s * Math.max(4, W * 0.0055);
  const flap = Math.sin(S.t * 6 + b.x * 20) * 0.6;
  ctx.strokeStyle = mix('#2b3046', '#151824', k);
  ctx.lineWidth = Math.max(1, s * 0.22);
  ctx.beginPath();
  ctx.moveTo(x - s, y + s * 0.2 * flap);
  ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.7, x, y);
  ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.7, x + s, y + s * 0.2 * flap);
  ctx.stroke();
}

function drawRidge(pts, color, shift) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, H);
  for (const p of pts) ctx.lineTo(p.x * (W + 80) - 40 + shift, p.y * H);
  ctx.lineTo(W + 40, H);
  ctx.closePath();
  ctx.fill();
}

function terrainPath(dy = 0) {
  const a = S.v0, b = S.v1, ext = (b - a) * 0.4;
  const n = 280;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = a - ext + (b - a + 2 * ext) * i / n;
    const X = mapX(x), Y = mapY(cur().f(x)) + dy;
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  }
}

function drawTerrain(k) {
  terrainPath();
  ctx.lineTo(W + 4, H + 4);
  ctx.lineTo(-4, H + 4);
  ctx.closePath();
  ctx.fillStyle = mix('#1d2a24', '#131d19', k);
  ctx.fill();

  /* 等高线：同一条曲线往下平移，裁在地形里 */
  ctx.save();
  terrainPath();
  ctx.lineTo(W + 4, H + 4);
  ctx.lineTo(-4, H + 4);
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    terrainPath(H * (0.035 + i * 0.036));
    ctx.strokeStyle = mix('#2b3d33', '#1d2b24', k);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  /* 受光边缘 */
  terrainPath();
  ctx.strokeStyle = mix('#f0a25c', '#c07c42', k);
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawGrass(k) {
  const f = cur().f;
  ctx.strokeStyle = mix('#33483a', '#26372c', k);
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  for (const g of S.grass) {
    const X = mapX(g.x), Y = mapY(f(g.x));
    const sw = Math.sin(S.t * 1.7 + g.ph) * 1.4;
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(X - 1.3 + sw, Y - g.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(X + 1.1 + sw, Y - g.h * 0.78);
    ctx.stroke();
  }
}

function drawRocks(k) {
  const f = cur().f;
  ctx.fillStyle = mix('#2c3639', '#1f2729', k);
  for (const r of S.rocks) {
    const X = mapX(r.x), Y = mapY(f(r.x)) + r.dy;
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(X + r.w * 0.5, Y - r.w * 0.45);
    ctx.lineTo(X + r.w * 1.1, Y - r.w * 0.25);
    ctx.lineTo(X + r.w * 0.8, Y + r.w * 0.25);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPosts(k) {
  const f = cur().f;
  for (const p of S.posts) {
    const X = mapX(p), Y = mapY(f(p));
    const h = Math.min(34, H * 0.045);
    const pk = S.poke.find(q => Math.abs(q.x - p) < 1e-6);
    let bend = pk ? Math.sin(pk.t * 22) * (1 - pk.t / 0.9) * 12 : 0;

    ctx.strokeStyle = mix('#d9a441', '#b8862f', k);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(X + bend * 0.6, Y - h);
    ctx.stroke();

    const fx = X + bend * 0.6, fy = Y - h;
    const fl = Math.sin(S.t * 5 + p * 3) * 3;
    ctx.fillStyle = mix('#d9a441', '#c08a35', k);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 16, fy + 6 + fl * 0.4);
    ctx.lineTo(fx, fy + 13);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(6,10,12,0.35)';
    ctx.beginPath();
    ctx.ellipse(X - S.sunT * 7, Y + 1, 7 * (1 + S.sunT * 1.3), 2.4, 0, 0, 6.2832);
    ctx.fill();
  }
}

function clearGhosts() {
  document.getElementById('ghosts').innerHTML = '';
}

function showGhosts(missing) {
  const host = document.getElementById('ghosts');
  host.innerHTML = '';
  if (!missing || !missing.length) return;
  const f = cur().f;
  for (const m of missing) {
    const d = document.createElement('div');
    d.className = 'ghost';
    d.style.left = mapX(m.x) + 'px';
    d.style.top = (mapY(f(m.x)) - 18) + 'px';
    const s = document.createElement('span');
    s.textContent = 'x = ' + fmtX(m.x);
    d.appendChild(s);
    host.appendChild(d);
  }
}

function drawStations(k) {
  if (!S.stations.length) return;
  const f = cur().f;
  const fs = Math.max(9, Math.min(11, W * 0.0085));

  for (const st of S.stations) {
    const X = mapX(st.x), Y = mapY(f(st.x));
    const here = S.gauge.near === st;
    const fresh = Math.min(1, st.t / 0.35);

    /* 钉进地里的标桩：杆 + 桩帽 */
    const a = here ? 0.95 : 0.55;
    ctx.strokeStyle = `rgba(217,164,65,${a})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(X, Y + 1);
    ctx.lineTo(X, Y + 7);
    ctx.stroke();

    ctx.fillStyle = `rgba(217,164,65,${here ? 0.95 : 0.6})`;
    ctx.beginPath();
    ctx.arc(X, Y + 1, fresh < 1 ? 2 + fresh * 1.6 : 3, 0, 6.2832);
    ctx.fill();

    /* 数值写在地表以下，避开标杆与人物；贴边时往里收，别被裁掉 */
    const txt = st.v === null ? '读不出' : (st.v >= 0 ? '+' : '') + st.v.toFixed(2);
    ctx.font = `${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(txt).width + 10;
    const lx = Math.max(MX + tw / 2, Math.min(W - MX - tw / 2, X));
    const ly = Y + 18 + (1 - fresh) * 4;

    ctx.fillStyle = `rgba(6,11,14,${here ? 0.85 : 0.62})`;
    roundRect(lx - tw / 2, ly - 9.5, tw, 13, 3);
    ctx.fill();

    ctx.fillStyle = st.v === null
      ? `rgba(232,160,90,${here ? 1 : 0.75})`
      : `rgba(240,208,150,${here ? 1 : 0.78})`;
    ctx.fillText(txt, lx, ly + 1);
  }
  ctx.textAlign = 'left';
}

function drawSurveyor(k) {
  const f = cur().f;
  const X = mapX(S.px), Y = mapY(f(S.px));
  const h = Math.min(26, H * 0.032);
  const bob = S.moving ? Math.abs(Math.sin(S.walk)) * 1.6 : 0;

  ctx.fillStyle = 'rgba(6,10,12,0.4)';
  ctx.beginPath();
  ctx.ellipse(X - S.sunT * 8, Y + 1, 8 * (1 + S.sunT * 1.4), 2.6, 0, 0, 6.2832);
  ctx.fill();

  ctx.fillStyle = mix('#101917', '#0b1211', k);
  ctx.beginPath();
  ctx.moveTo(X - h * 0.34, Y - bob);
  ctx.lineTo(X - h * 0.2, Y - h * 0.62 - bob);
  ctx.lineTo(X + h * 0.2, Y - h * 0.62 - bob);
  ctx.lineTo(X + h * 0.34, Y - bob);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(X + S.face * h * 0.04, Y - h * 0.78 - bob, h * 0.16, 0, 6.2832);
  ctx.fill();

  /* 测量杆 */
  ctx.strokeStyle = mix('#101917', '#0b1211', k);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(X + S.face * h * 0.34, Y - h * 0.6 - bob);
  ctx.lineTo(X + S.face * h * 1.05, Y - bob);
  ctx.stroke();
}

function drawDust() {
  const f = cur().f;
  for (const d of S.dust) {
    const X = mapX(d.x), Y = mapY(f(d.x)) + d.y;
    ctx.globalAlpha = Math.max(0, d.life) * 0.5;
    ctx.fillStyle = '#b6a48c';
    ctx.beginPath();
    ctx.arc(X, Y, 1.6 + (1 - d.life) * 2.4, 0, 6.2832);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGauge(k) {
  const w = 158, h = 78;
  const x = 22, y = H - h - 118;
  const near = S.gauge.near;
  const armed = !!near;

  ctx.fillStyle = armed ? 'rgba(9,14,18,0.9)' : 'rgba(9,14,18,0.72)';
  roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = armed ? 'rgba(217,164,65,0.55)' : 'rgba(122,140,158,0.3)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = armed ? '#d9b169' : '#8b9caa';
  ctx.fillText('坡度仪', x + 12, y + 20);
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(159,176,192,0.5)';
  ctx.fillText(armed ? '已架在此处' : '空档', x + 56, y + 20);

  const bx = x + 12, by = y + 30, bw = w - 24, bh = 10;
  ctx.fillStyle = 'rgba(8,14,19,0.9)';
  roundRect(bx, by, bw, bh, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,92,110,0.7)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  const cx = bx + bw / 2;
  ctx.strokeStyle = 'rgba(120,142,160,0.8)';
  ctx.beginPath();
  ctx.moveTo(cx, by - 3);
  ctx.lineTo(cx, by + bh + 3);
  ctx.stroke();

  const s = S.gauge.shown;
  /* 平方根压缩：陡坡不顶死，缓坡也分得开 */
  const q = Math.sign(s) * Math.sqrt(Math.min(Math.abs(s), 5) / 5);
  const bxp = cx + Math.max(-1, Math.min(1, q)) * (bw / 2 - 7);
  ctx.fillStyle = armed ? '#e8c07a' : 'rgba(160,178,192,0.42)';
  ctx.beginPath();
  ctx.arc(bxp, by + bh / 2, armed ? 4.2 : 3.4, 0, 6.2832);
  ctx.fill();

  if (!armed) {
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(159,176,192,0.7)';
    ctx.fillText('空格 量这一处', x + 12, y + 64);
  } else if (near.v === null) {
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#e8a05a';
    ctx.fillText('读不出', x + 12, y + 64);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(232,160,90,0.65)';
    ctx.fillText('尖的地方没有坡', x + 52, y + 64);
  } else {
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#cfd9e2';
    ctx.fillText('坡 ' + (near.v >= 0 ? '+' : '') + near.v.toFixed(2), x + 12, y + 64);
  }
}

function drawDuskVeil(k) {
  const a = Math.max(0, (k - 0.9) / 0.1) * 0.28;
  ctx.fillStyle = `rgba(8,10,18,${a})`;
  ctx.fillRect(0, 0, W, H);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ---------------- 主循环 ---------------- */

let last = 0;
function loop(ts) {
  if (!last) last = ts;
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  MX = Math.max(30, W * 0.035);
  if (S.lastGrade && !S.lastGrade.pass && !document.getElementById('ending').hidden) {
    showGhosts(S.lastGrade.missing);
  }
}
addEventListener('resize', resize);

/* ---------------- 启动 ---------------- */

resize();
buildLevel(0);

document.getElementById('go').onclick = () => {
  document.getElementById('intro').hidden = true;
  S.played = true;
  S.t = 0;
};

requestAnimationFrame(loop);
