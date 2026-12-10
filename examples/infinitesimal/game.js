/* 公差车间
 * 知识点：在减法里，一阶等价替换会把主部吃掉。
 * 判定量：估计值与真值之差，是否落在公差内。真值由 Math 库直接算，不用近似。
 */

// ---------- 关卡 ----------
// approx[k] 是 k 阶泰勒展开。trueVal 是真值，由 Math 直接算。
const LEVELS = [
  {
    id: 1,
    name: '垫片 A',
    expr: 'sin x',
    x: 0.1,
    tol: 1e-3,
    truth: x => Math.sin(x),
    approx: {
      1: x => x,
      3: x => x - x ** 3 / 6,
      5: x => x - x ** 3 / 6 + x ** 5 / 120
    },
    need: 1,
    note: '先热身。这个式子没有相减，一阶就够。'
  },
  {
    id: 2,
    name: '垫片 B',
    expr: 'sin x − x',
    x: 0.1,
    tol: 1e-5,
    truth: x => Math.sin(x) - x,
    approx: {
      1: x => x - x,
      3: x => (x - x ** 3 / 6) - x,
      5: x => (x - x ** 3 / 6 + x ** 5 / 120) - x
    },
    need: 3,
    note: '这一关会吃掉你第一个工时。'
  },
  {
    id: 3,
    name: '垫片 C',
    expr: 'tan x − sin x',
    x: 0.05,
    tol: 1e-10,
    truth: x => Math.tan(x) - Math.sin(x),
    approx: {
      1: x => x - x,
      3: x => (x + x ** 3 / 3) - (x - x ** 3 / 6),
      5: x => (x + x ** 3 / 3 + 2 * x ** 5 / 15) - (x - x ** 3 / 6 + x ** 5 / 120)
    },
    need: 5,
    note: '公差紧到 0.1 纳米。这次两个式子都要保留到同一阶。'
  }
];

const ORDER_COST = { 1: 1, 3: 3, 5: 5 };
const START_BUDGET = 14;

const state = {
  li: 0,
  order: 0,
  budget: START_BUDGET,
  passed: 0,
  phase: 'read',
  last: null
};

const $ = id => document.getElementById(id);
const cv = $('cv');
const ctx = cv.getContext('2d');
const elOrders = $('orders');
const elEst = $('est');
const elTest = $('test');
const elResult = $('result');
const elBudget = $('budget');
const elPass = $('pass');

const cur = () => LEVELS[state.li];
const fmt = v => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a < 1e-3 || a >= 1e5) {
    const s = v.toExponential(6).replace('e', ' × 10^').replace('+', '');
    return s;
  }
  return v.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
};

/* ---------- 画布：轴与孔的公差带 ---------- */
let geom = null;

function computeGeom() {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = r.width, h = r.height;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  geom = { w, h, dpr };
  return geom;
}

function draw() {
  const g = computeGeom();
  ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  ctx.clearRect(0, 0, g.w, g.h);

  const L = cur();
  const cx = g.w / 2;
  const cy = g.h * 0.5;

  // 背景网格
  ctx.strokeStyle = 'rgba(34,48,63,.65)';
  ctx.lineWidth = 1;
  for (let x = 0; x < g.w; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, g.h); ctx.stroke();
  }
  for (let y = 0; y < g.h; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.w, y); ctx.stroke();
  }

  // 孔（公差带）
  const holeW = Math.min(380, g.w * 0.36);
  const holeH = 104;
  const hx = cx - holeW / 2;
  const hy = cy - holeH / 2;

  ctx.fillStyle = 'rgba(217,164,65,.06)';
  ctx.strokeStyle = 'rgba(217,164,65,.5)';
  ctx.lineWidth = 1.6;
  roundRect(hx, hy, holeW, holeH, 8);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = 'rgba(217,164,65,.75)';
  ctx.font = '11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('公差带 ±' + L.tol.toExponential(0), cx, hy - 10);

  // 轴：位置由估计值决定，超出公差带就是装不进去
  let shaftX = cx;
  let shaftColor = 'rgba(230,237,243,.9)';
  if (state.last) {
    const rel = Math.max(-1.6, Math.min(1.6, state.last.err / L.tol));
    shaftX = cx + rel * (holeW / 2.6);
    shaftColor = state.last.ok ? 'rgba(63,191,127,.95)' : 'rgba(224,90,78,.95)';
  }

  const shaftW = holeW * 0.64;
  const shaftH = 66;
  ctx.fillStyle = shaftColor;
  roundRect(shaftX - shaftW / 2, cy - shaftH / 2, shaftW, shaftH, 6);
  ctx.fill();

  // 轴上的刻线，表示这是加工出来的那根
  ctx.strokeStyle = 'rgba(13,17,23,.45)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const x = shaftX - shaftW / 2 + 24 + i * (shaftW - 48) / 3;
    ctx.beginPath(); ctx.moveTo(x, cy - shaftH / 2 + 12); ctx.lineTo(x, cy + shaftH / 2 - 12); ctx.stroke();
  }

  // 中心线
  ctx.strokeStyle = 'rgba(147,163,184,.3)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx, 20); ctx.lineTo(cx, g.h - 20); ctx.stroke();
  ctx.setLineDash([]);

  // 偏差标注
  if (state.last) {
    const e = state.last.err;
    ctx.fillStyle = state.last.ok ? 'rgba(63,191,127,.95)' : 'rgba(224,90,78,.95)';
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText((e >= 0 ? '偏差 +' : '偏差 −') + Math.abs(e).toExponential(2), cx, hy + holeH + 34);

    // 从中心到轴心的箭头
    if (Math.abs(shaftX - cx) > 3) {
      ctx.strokeStyle = state.last.ok ? 'rgba(63,191,127,.5)' : 'rgba(224,90,78,.5)';
      ctx.lineWidth = 1.4;
      const ay = cy + shaftH / 2 + 16;
      ctx.beginPath(); ctx.moveTo(cx, ay); ctx.lineTo(shaftX, ay); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(shaftX, ay); ctx.lineTo(shaftX - (shaftX > cx ? 7 : -7), ay - 4);
      ctx.moveTo(shaftX, ay); ctx.lineTo(shaftX - (shaftX > cx ? 7 : -7), ay + 4);
      ctx.stroke();
    }
  }

  requestAnimationFrame(draw);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ---------- 界面 ---------- */
function renderBudget() {
  const low = state.budget <= 5;
  elBudget.innerHTML = '<span class="lbl">工时</span>' +
    `<span class="val${low ? ' low' : ''}">${state.budget}</span>`;
  elPass.textContent = `合格 ${state.passed} / ${LEVELS.length}`;
}

function renderOrders() {
  elOrders.innerHTML = '';
  [1, 3, 5].forEach(k => {
    const b = document.createElement('button');
    b.className = 'o' + (state.order === k ? ' on' : '');
    b.dataset.k = k;
    b.innerHTML = `${k} 阶<span class="tm">耗 ${ORDER_COST[k]} 工时</span>`;
    b.disabled = state.phase === 'done' || state.budget <= 0;
    b.onclick = () => pickOrder(k);
    elOrders.appendChild(b);
  });
}

function pickOrder(k) {
  if (state.phase === 'done') return;
  state.order = k;
  state.phase = 'read';
  state.last = null;
  elResult.innerHTML = '';
  renderOrders();
  updateEst();
  elTest.disabled = false;
  checkAfford();
}

function checkAfford() {
  const can = !!state.order && state.budget >= ORDER_COST[state.order] && state.phase !== 'done';
  elTest.disabled = !can;
}

function updateEst() {
  const L = cur();
  if (!state.order) {
    elEst.textContent = '—';
    elEst.className = 'est';
    return;
  }
  const v = L.approx[state.order](L.x);
  elEst.textContent = fmt(v);
  elEst.className = 'est' + (v === 0 ? ' zero' : '');
}

function renderLevel() {
  const L = cur();
  state.order = 0;
  state.phase = 'read';
  state.last = null;

  $('dwName').textContent = L.name;
  $('dwExpr').textContent = L.expr;
  $('dwX').textContent = 'x = ' + L.x;
  $('dwTol').textContent = '±' + L.tol.toExponential(0);

  elResult.innerHTML = '';
  elEst.textContent = '—';
  elEst.className = 'est';
  elTest.disabled = true;
  renderOrders();
  renderBudget();
}

/* ---------- 检验 ---------- */
function test() {
  const L = cur();
  if (!state.order) return;

  const cost = ORDER_COST[state.order];
  if (state.budget < cost) return;

  const est = L.approx[state.order](L.x);
  const truth = L.truth(L.x);
  const err = Math.abs(est - truth);
  const ok = err <= L.tol;

  state.budget -= cost;
  state.last = { est, truth, err, ok };

  if (ok) {
    state.phase = 'done';
    state.passed++;
    renderOrders();
    renderBudget();

    elResult.innerHTML =
      `<div class="card good">
        <div class="hdr">装上了</div>
        <div class="q">你的估计</div><div class="num">${fmt(est)}</div>
        <div class="q" style="margin-top:6px">真实尺寸</div><div class="num">${fmt(truth)}</div>
        <div class="q" style="margin-top:6px">偏差 <span class="num">${err.toExponential(2)}</span>，公差 ${L.tol.toExponential(0)}，花掉 ${cost} 工时</div>
      </div>
      <button class="next" id="btnNext">${state.li >= LEVELS.length - 1 ? '下班' : '下一个零件'}</button>`;
    $('btnNext').onclick = next;
    elTest.disabled = true;
  } else {
    state.phase = 'read';
    renderBudget();

    elResult.innerHTML =
      `<div class="card bad">
        <div class="hdr">装不进去</div>
        <div class="q">你的估计</div><div class="num">${fmt(est)}</div>
        <div class="q" style="margin-top:6px">真实尺寸</div><div class="num">${fmt(truth)}</div>
        <div class="q" style="margin-top:6px">偏差 <span class="num">${err.toExponential(2)}</span>，公差只许 ${L.tol.toExponential(0)}</div>
        <div class="q" style="margin-top:8px">${explain()}</div>
      </div>`;

    const el = document.querySelector('.console');
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 340);

    if (state.budget <= 0) {
      elResult.innerHTML += `<button class="next" id="btnRetry">工时用完了，重新开这一班</button>`;
      $('btnRetry').onclick = () => {
        state.budget = START_BUDGET;
        state.order = 0;
        state.last = null;
        state.phase = 'read';
        elResult.innerHTML = '';
        updateEst();
        renderOrders();
        renderBudget();
        checkAfford();
      };
    }
    checkAfford();
  }
}

function explain() {
  const L = cur();
  if (state.order === 1) {
    return '一阶把两个式子都换成了它们最粗的样子（都是 x）。两个一样的数相减，当然得 0。<br>' +
      '可它们<em>并不完全一样</em>，差的那一点点，正是这个零件的尺寸。';
  }
  if (state.order === 3) {
    return '三阶把下一项留下了，但还差一项。公差这么紧，那一点点也得算进去。<br>' +
      '两个式子抵消到第几阶，就得从那一阶开始留。';
  }
  return '还是差了。这个零件的公差比五阶还紧，得换个算法。';
}

function next() {
  if (state.li >= LEVELS.length - 1) { showEnding(); return; }
  state.li++;
  renderLevel();
}

function showEnding() {
  const e = $('ending');
  e.hidden = false;
  e.innerHTML =
    `<div class="end-box">
      <h2>下班前，车间主任说了三句话</h2>
      <ol>
        <li><b>sin x 和 x 差不多，但不是一样。</b>差的那一点点是 −x³/6。你把它当 0，它就真的从你算的尺寸里消失了。</li>
        <li><b>加减法里不能随手替换。</b>乘法除法里换掉还行，相减的时候，两边一起被换成同一个东西，差就没了。</li>
        <li><b>要留到几阶，看它们抵消到哪一阶。</b>先看两项最早在第几阶不一样，再从那一阶开始留。</li>
      </ol>
      <div class="punch">
        这不是"sin x 约等于 x"错了。<br>
        错的是<em>拿近似去算一个差</em>——差本来就只活在近似丢掉的那部分里。
      </div>
      <button id="btnAgain">再干一班</button>
    </div>`;
  $('btnAgain').onclick = () => {
    state.li = 0; state.passed = 0; state.budget = START_BUDGET; state.order = 0; state.last = null;
    e.hidden = true;
    renderLevel();
  };
}

/* ---------- 启动 ---------- */
elTest.onclick = test;
renderLevel();
requestAnimationFrame(draw);
