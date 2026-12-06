// Rule-aware arena policy for Big-O Warehouse. Reads only {observation, legal}.
// It knows the textbook facts the game teaches (CLRS 3e ch. 2, 6, 7, 8; Knuth TAOCP vol. 3):
// it counts the comparisons each card in hand would make on the visible crates, plays the
// cheapest card that fits the floor space and bins, places late crates by the cheapest search,
// and drafts toward a deck that covers every truck shape.
// Usage: node harness/cli/ga.mjs arena games/sorter --policies informed,random
// `beliefs` switches individual facts off; agents/ablated.mjs uses that for the knowledge ablation.

function insertion(a) {
  let c = 0;
  for (let j = 1; j < a.length; j++) {
    for (let i = j; i > 0; i--) { c++; if (a[i - 1] > a[i]) [a[i - 1], a[i]] = [a[i], a[i - 1]]; else break; }
  }
  return c;
}
function bubble(a) {
  let c = 0;
  for (let p = 0; p < a.length - 1; p++) {
    let swapped = false;
    for (let i = 0; i < a.length - 1 - p; i++) { c++; if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; swapped = true; } }
    if (!swapped) break;
  }
  return c;
}
const selection = (a) => (a.length * (a.length - 1)) / 2;
function merge(a, lo, mid, hi) {
  const L = a.slice(lo, mid), R = a.slice(mid, hi);
  let i = 0, j = 0, k = lo, c = 0;
  while (i < L.length && j < R.length) { c++; a[k++] = L[i] <= R[j] ? L[i++] : R[j++]; }
  while (i < L.length) a[k++] = L[i++];
  while (j < R.length) a[k++] = R[j++];
  return c;
}
function mergeSort(a, lo = 0, hi = a.length) {
  if (hi - lo < 2) return 0;
  const mid = (lo + hi) >> 1;
  return mergeSort(a, lo, mid) + mergeSort(a, mid, hi) + merge(a, lo, mid, hi);
}
function naturalMerge(a) {
  let c = 0;
  const starts = [0];
  for (let i = 1; i < a.length; i++) { c++; if (a[i - 1] > a[i]) starts.push(i); }
  let runs = starts.map((s, k) => [s, k + 1 < starts.length ? starts[k + 1] : a.length]);
  while (runs.length > 1) {
    const next = [];
    for (let k = 0; k < runs.length; k += 2) {
      if (k + 1 === runs.length) { next.push(runs[k]); continue; }
      c += merge(a, runs[k][0], runs[k][1], runs[k + 1][1]);
      next.push([runs[k][0], runs[k + 1][1]]);
    }
    runs = next;
  }
  return c;
}
function quick(a, pick) {
  let c = 0;
  const stack = [[0, a.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop();
    if (lo >= hi) continue;
    if (pick) { const p = lo + pick(hi - lo + 1); [a[p], a[hi]] = [a[hi], a[p]]; }
    const x = a[hi];
    let i = lo - 1;
    for (let j = lo; j < hi; j++) { c++; if (a[j] <= x) { i++; [a[i], a[j]] = [a[j], a[i]]; } }
    [a[i + 1], a[hi]] = [a[hi], a[i + 1]];
    stack.push([i + 2, hi], [lo, i]);
  }
  return c;
}
function heap(a) {
  let c = 0;
  const sift = (i, size) => {
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < size) { c++; if (a[l] > a[m]) m = l; }
      if (r < size) { c++; if (a[r] > a[m]) m = r; }
      if (m === i) return;
      [a[i], a[m]] = [a[m], a[i]];
      i = m;
    }
  };
  for (let i = (a.length >> 1) - 1; i >= 0; i--) sift(i, a.length);
  for (let end = a.length - 1; end > 0; end--) { [a[0], a[end]] = [a[end], a[0]]; sift(0, end); }
  return c;
}
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const lg = (n) => Math.log2(Math.max(2, n));
const lgFact = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log2(i); return Math.ceil(s - 1e-9); };

/** Comparisons a card would cost on these keys; Infinity when it would spill. */
export function costOf(card, keys, { slots, bins }, beliefs = {}) {
  const n = keys.length;
  const { shape = true, space = true, range = true } = beliefs;
  if (space && (card === 'merge' || card === 'runs') && n > slots) return Infinity;
  if (card === 'count') return range && Math.max(...keys) > bins ? Infinity : 0;
  if (!shape) {
    // Ablated belief: only the textbook growth rate on n matters, the data's order does not.
    return { insert: n * n / 4, bubble: n * n / 2, select: n * (n - 1) / 2, merge: n * lg(n), runs: n * lg(n), heap: 2 * n * lg(n), quick: 1.39 * n * lg(n), rquick: 1.39 * n * lg(n) }[card];
  }
  const a = keys.slice();
  switch (card) {
    case 'insert': return insertion(a);
    case 'bubble': return bubble(a);
    case 'select': return selection(a);
    case 'merge': return mergeSort(a);
    case 'runs': return naturalMerge(a);
    case 'heap': return heap(a);
    case 'quick': return quick(a);
    case 'rquick': {
      let t = 0;
      for (let s = 0; s < 8; s++) { const r = lcg(1 + s * 7919); t += quick(keys.slice(), (len) => Math.floor(r() * len)); }
      return t / 8;
    }
    default: return Infinity;
  }
}

/** Comparisons to place `key` on the sorted `shelf` with each search. */
export function searchCosts(shelf, key) {
  let lo = 0, hi = shelf.length, bin = 0;
  while (lo < hi) { const mid = (lo + hi) >> 1; bin++; if (shelf[mid] <= key) lo = mid + 1; else hi = mid; }
  const pos = lo, m = shelf.length;
  return { binary: Math.max(1, bin), left: Math.max(1, Math.min(m, pos + (pos < m ? 1 : 0))), right: Math.max(1, Math.min(m, m - pos + (pos > 0 ? 1 : 0))) };
}

const PREF = ['slots', 'add-count', 'add-rquick', 'add-heap', 'scrap-select', 'add-runs', 'scrap-bubble', 'add-merge', 'scrap-quick', 'bins', 'add-insert', 'charge'];

export function act({ observation: o, legal }, beliefs = {}) {
  const ids = legal.map((a) => (typeof a === 'string' ? a : a.id));
  const has = (id) => ids.includes(id);
  if (o.stage === 'sort') {
    let best = null, bc = Infinity;
    for (const id of ids.filter((x) => x.startsWith('sort-'))) {
      const c = costOf(id.slice(5), o.keys, o, beliefs);
      if (c < bc) { bc = c; best = id; }
    }
    if (!best || (bc > o.battery && o.battery > 3)) return 'redraw';
    if (beliefs.redraw !== false && bc > 1.5 * lgFact(o.keys.length) + 8 && o.battery > bc * 0.6) return 'redraw';
    return best;
  }
  if (o.stage === 'late') {
    const c = searchCosts(o.keys, o.lateKey);
    if (beliefs.binary === false) return has('slot-left') ? 'slot-left' : ids[0];
    const how = ['binary', 'left', 'right'].reduce((m, k) => (c[k] < c[m] ? k : m), 'binary');
    return `slot-${how}`;
  }
  if (o.stage === 'draft') {
    for (const p of PREF) { const i = o.offers.indexOf(p); if (i >= 0 && has(`pick-${i}`)) return `pick-${i}`; }
    return has('skip') ? 'skip' : ids[0];
  }
  return ids[0];
}

export function reset() {}
