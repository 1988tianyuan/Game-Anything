// Renders the README learning curve: held-out win rate of tabular Q-learning on the market example
// as its training set grows, against legal random play.
// Run from anywhere: node assets/readme/build-learning-curve.mjs
//
// Each point trains with harness/agent-api/baselines/train.py on --n tasks at --offset 0, 2000, 4000,
// 6000 and 8000 (features forecast:2,aged:2,fresh:3,price:3,day:7), then runs
// `ga arena harness/agent-api/examples/market --split heldout --n 64` with q-learning.py and random-policy.py.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Held-out wins out of 64, one per training sample offset.
const WINS = {
  3: [0, 0, 0, 0, 0], 6: [0, 0, 0, 0, 0], 12: [0, 0, 0, 0, 7], 24: [0, 0, 0, 6, 3], 48: [0, 9, 0, 1, 0],
  96: [12, 6, 6, 4, 10], 192: [18, 20, 35, 26, 20], 384: [26, 34, 43, 43, 37], 768: [41, 46, 50, 47, 49],
  1536: [60, 56, 57, 57, 56],
};
const RANDOM_WINS = 2, TASKS = 64;

const COPY = {
  'zh-CN': {
    title: 'AI 越练越会', sub: '同一款游戏，64 个没见过的关卡里赢了几个',
    x: '练习过的局数', trained: '练过的 AI', random: '随机乱玩', band: '5 次训练的最低到最高',
  },
  en: {
    title: 'The more it practises, the better it plays', sub: 'Wins on 64 unseen levels of the same game',
    x: 'Games practised', trained: 'Trained AI', random: 'Random play', band: 'Lowest to highest of 5 training runs',
  },
};

const W = 1200, H = 640, L = 110, R = 200, T = 150, B = 90;
const PAPER = '#FBF7EF', INK = '#2B2622', MUTED = '#6E655C', GRID = '#E7DFD2';
const TRAINED = '#C2571A', RANDOM = '#4A79B0';
const ns = Object.keys(WINS).map(Number);
const x = (n) => L + (Math.log2(n) - Math.log2(ns[0])) / (Math.log2(ns.at(-1)) - Math.log2(ns[0])) * (W - L - R);
const y = (rate) => T + (1 - rate) * (H - T - B);
const pct = (wins) => wins / TASKS;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function svg(lang) {
  const c = COPY[lang];
  const font = lang === 'zh-CN' ? "'PingFang SC','Noto Sans CJK SC',sans-serif" : "'Helvetica Neue',Arial,sans-serif";
  const mean = ns.map((n) => [x(n), y(pct(WINS[n].reduce((a, b) => a + b) / WINS[n].length))]);
  const hi = ns.map((n) => [x(n), y(pct(Math.max(...WINS[n])))]);
  const lo = ns.map((n) => [x(n), y(pct(Math.min(...WINS[n])))]).reverse();
  const band = [...hi, ...lo].map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
  const line = mean.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
  const grid = [0, 0.25, 0.5, 0.75, 1].map((r) => `
    <line x1="${L}" x2="${W - R}" y1="${y(r)}" y2="${y(r)}" stroke="${GRID}" stroke-width="2"/>
    <text x="${L - 16}" y="${y(r) + 8}" text-anchor="end" font-size="22" fill="${MUTED}">${r * 100}%</text>`).join('');
  const ticks = ns.map((n) => `<text x="${x(n)}" y="${H - B + 36}" text-anchor="middle" font-size="22" fill="${MUTED}">${n}</text>`).join('');
  const dots = mean.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="7" fill="${TRAINED}" stroke="${PAPER}" stroke-width="3"/>`).join('');
  const [ex, ey] = mean.at(-1), last = Math.round(pct(WINS[ns.at(-1)].reduce((a, b) => a + b) / 5) * 100);
  const ry = y(pct(RANDOM_WINS));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="${font}">
  <rect width="${W}" height="${H}" fill="${PAPER}"/>
  <text x="${L}" y="64" font-size="38" font-weight="700" fill="${INK}">${esc(c.title)}</text>
  <text x="${L}" y="106" font-size="24" fill="${MUTED}">${esc(c.sub)}</text>
  ${grid}
  <polygon points="${band}" fill="${TRAINED}" fill-opacity="0.16"/>
  <line x1="${L}" x2="${W - R}" y1="${ry}" y2="${ry}" stroke="${RANDOM}" stroke-width="3" stroke-dasharray="10 8"/>
  <path d="${line}" fill="none" stroke="${TRAINED}" stroke-width="4" stroke-linejoin="round"/>
  ${dots}
  <text x="${ex + 18}" y="${ey + 2}" font-size="24" font-weight="700" fill="${INK}">${esc(c.trained)}</text>
  <text x="${ex + 18}" y="${ey + 32}" font-size="24" fill="${INK}">${last}%</text>
  <text x="${W - R + 18}" y="${ry - 6}" font-size="24" font-weight="700" fill="${INK}">${esc(c.random)}</text>
  <text x="${W - R + 18}" y="${ry + 24}" font-size="24" fill="${INK}">${Math.round(pct(RANDOM_WINS) * 100)}%</text>
  ${ticks}
  <text x="${(L + W - R) / 2}" y="${H - 18}" text-anchor="middle" font-size="22" fill="${MUTED}">${esc(c.x)}</text>
  <rect x="${W - R - 300}" y="${T - 4}" width="22" height="14" fill="${TRAINED}" fill-opacity="0.16"/>
  <text x="${W - R - 268}" y="${T + 10}" font-size="20" fill="${MUTED}">${esc(c.band)}</text>
</svg>`;
}

for (const [lang, file] of [['en', 'learning-curve.webp'], ['zh-CN', 'learning-curve.zh-CN.webp']]) {
  await sharp(Buffer.from(svg(lang))).webp({ quality: 92 }).toFile(fileURLToPath(new URL(file, import.meta.url)));
  console.log(`wrote assets/readme/${file}`);
}
