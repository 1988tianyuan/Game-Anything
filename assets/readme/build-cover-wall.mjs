// Renders the README cover wall: a looping animated WebP where each tile cross-fades from the game's untitled
// key art to its gameplay clip and back, in a slow diagonal wave.
// Run from anywhere: node assets/readme/build-cover-wall.mjs
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const rows = [
  ['objection', 'traffic', 'hanzi', 'orbit'],
  ['genetics', 'triage', 'bridge', 'ecology'],
  ['monetary', 'circuits', 'harmony', 'reaction'],
  ['glider', 'weather', 'sorter', 'pharma'],
];
const W = 288, H = 180, GAP = 4, FPS = 8;
// Seconds: hold the cover, fade to play, hold play, fade back. One full cycle loops seamlessly.
const HOLD_COVER = 2, FADE = 1.5, HOLD_PLAY = 14, WAVE = 0.2;
const CYCLE = HOLD_COVER + FADE + HOLD_PLAY + FADE;
const FRAMES = Math.round(CYCLE * FPS);
const COLS = rows[0].length, ROWS = rows.length;
const OUT_W = COLS * W + (COLS - 1) * GAP, OUT_H = ROWS * H + (ROWS - 1) * GAP;
const store = (id) => fileURLToPath(new URL(`../../games/${id}/store/`, import.meta.url));

const raw = (image) => image.resize(W, H, { fit: 'cover' }).removeAlpha().raw().toBuffer();

async function tile(id) {
  const cover = await raw(sharp(`${store(id)}keyart-16x9.png`));
  const clip = `${store(id)}play.gif`;
  const meta = await sharp(clip, { animated: true }).metadata();
  const delays = (meta.delay ?? []).map((d) => (d > 0 ? d : 100));
  const starts = []; let total = 0;
  for (const d of delays) { starts.push(total); total += d; }
  const cache = new Map();
  const frameAt = async (seconds) => { // gameplay frame shown at this time, looping the clip
    const ms = ((seconds * 1000) % total + total) % total;
    let page = starts.findLastIndex((s) => s <= ms);
    if (page < 0) page = 0;
    if (!cache.has(page)) cache.set(page, await raw(sharp(clip, { page })));
    return cache.get(page);
  };
  return { cover, frameAt };
}

// 0 = cover, 1 = gameplay; smoothstep through the fades.
function mix(t) {
  const ease = (x) => x * x * (3 - 2 * x);
  if (t < HOLD_COVER) return 0;
  if (t < HOLD_COVER + FADE) return ease((t - HOLD_COVER) / FADE);
  if (t < HOLD_COVER + FADE + HOLD_PLAY) return 1;
  return 1 - ease((t - HOLD_COVER - FADE - HOLD_PLAY) / FADE);
}

const tiles = await Promise.all(rows.flat().map(tile));
const background = Buffer.from([0xee, 0xe8, 0xdc]);
const frames = [];
for (let f = 0; f < FRAMES; f++) {
  const canvas = Buffer.alloc(OUT_W * OUT_H * 3);
  for (let p = 0; p < canvas.length; p += 3) background.copy(canvas, p);
  for (let i = 0; i < tiles.length; i++) {
    const r = Math.floor(i / COLS), c = i % COLS;
    const t = ((f / FPS - (r + c) * WAVE) % CYCLE + CYCLE) % CYCLE;
    const a = mix(t);
    const { cover, frameAt } = tiles[i];
    const play = a > 0 ? await frameAt(t - HOLD_COVER) : null;
    const x0 = c * (W + GAP), y0 = r * (H + GAP);
    for (let y = 0; y < H; y++) {
      const src = y * W * 3, dst = ((y0 + y) * OUT_W + x0) * 3;
      if (!play) { cover.copy(canvas, dst, src, src + W * 3); continue; }
      if (a === 1) { play.copy(canvas, dst, src, src + W * 3); continue; }
      for (let k = 0; k < W * 3; k++) canvas[dst + k] = cover[src + k] + (play[src + k] - cover[src + k]) * a;
    }
  }
  frames.push(canvas);
}

const out = fileURLToPath(new URL('cover-wall.webp', import.meta.url));
await sharp(frames, { join: { animated: true }, raw: { width: OUT_W, height: OUT_H, channels: 3 } })
  .webp({ quality: 56, effort: 5, loop: 0, delay: Array(FRAMES).fill(Math.round(1000 / FPS)) })
  .toFile(out);
console.log(`Rendered ${tiles.length} tiles, ${FRAMES} frames, ${CYCLE}s loop → ${out}`);
