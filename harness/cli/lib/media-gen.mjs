// Media a game needs beyond flat images: images, cutouts, 3D models, sound effects, voice lines and
// music, for every kind of machine. Paid mainstream providers run with the person's own key and refuse
// without `yes`; tools on this machine (a configured command, a local ComfyUI, offline speech) and the
// local cutout need neither. Results are written raw to `out` (the caller imports them later), with
// provenance for the asset ledger.
//
// Provider docs read on 2026-12-09 (re-read them before changing a request shape):
// - Meshy API v2: https://docs.meshy.ai/en/api/v2/image-to-3d, https://docs.meshy.ai/en/api/v2/rigging,
//   https://docs.meshy.ai/en/api/v2/animation, https://docs.meshy.ai/en/api/v2/tasks,
//   https://docs.meshy.ai/en/api/v2/errors
// - Tripo API v3: https://developers.tripo3d.ai/en/docs/generation-image-to-model/standard,
//   https://developers.tripo3d.ai/en/docs/task-query, https://developers.tripo3d.ai/en/docs/files,
//   https://developers.tripo3d.ai/en/docs/animations-rig, https://developers.tripo3d.ai/en/docs/animations-retarget
// - ElevenLabs: https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert,
//   https://elevenlabs.io/docs/api-reference/text-to-speech/convert,
//   https://elevenlabs.io/docs/api-reference/music/compose
// - ComfyUI: POST /prompt, GET /history/{id}, GET /view in
//   https://github.com/Comfy-Org/ComfyUI/blob/master/script_examples/websockets_api_example.py,
//   https://docs.comfy.org/development/comfyui-server/comms_routes, and server.py / execution.py
//   (history status: status_str 'success' | 'error', completed, messages).
// - espeak-ng: -w <wav>, -v <voice>, --stdin (https://github.com/espeak-ng/espeak-ng/blob/master/src/espeak-ng.1.ronn)
// - Piper: `piper -m <model.onnx> -f <out.wav>`, the binaries read text on stdin
//   (https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md)
// - ffmpeg libmp3lame: https://ffmpeg.org/ffmpeg-codecs.html#libmp3lame-1
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const MEDIA_KINDS = ['cutout', 'model', 'sound', 'voice', 'music', 'image'];

const FORMATS = { image: ['png'], cutout: ['png'], model: ['glb'], sound: ['mp3'], voice: ['mp3'], music: ['mp3'] };
const LOCAL_AUDIO = ['mp3', 'wav', 'ogg'];
const POLL = { model: { intervalMs: 5000, timeoutMs: 900_000 }, image: { intervalMs: 1000, timeoutMs: 600_000 } };
// How long a command on this machine may run; GA_LOCAL_TIMEOUT_MS overrides.
const LOCAL_TIMEOUT_MS = { image: 600_000, model: 1_800_000, sound: 300_000, voice: 300_000, music: 900_000 };
const ELEVEN = 'https://api.elevenlabs.io/v1';
const ELEVEN_FORMAT = 'mp3_44100_128'; // the documented default; higher MP3 rates need a paid tier
const SFX_SECONDS = 1.5;
const MUSIC_SECONDS = 30;
const COMFYUI_URL = 'http://127.0.0.1:8188';

const localCmd = (kind) => `GA_LOCAL_${kind.toUpperCase()}_CMD`;
const local = (kind) => ({
  needs: localCmd(kind), paid: false, termsUrl: null, pricing: 'free, runs on this machine',
  formats: kind === 'image' ? ['png'] : kind === 'model' ? ['glb'] : LOCAL_AUDIO,
  available: (env) => Boolean(env[localCmd(kind)]?.trim()), run: localCommand,
});
const eleven = (run) => ({ key: 'ELEVENLABS_API_KEY', paid: true, termsUrl: 'https://elevenlabs.io/terms-of-use', pricing: 'https://elevenlabs.io/pricing/api', run });

// Order is the default preference when no provider is named: paid providers whose key is set, then
// tools on this machine that are configured or installed.
const PROVIDERS = {
  cutout: {
    local: { paid: false, termsUrl: null, pricing: 'free, runs on this machine', available: () => true, run: localCutout },
  },
  model: {
    meshy: { key: 'MESHY_API_KEY', paid: true, termsUrl: 'https://www.meshy.ai/terms-of-use', pricing: 'https://docs.meshy.ai/en/api/pricing', run: meshyModel },
    tripo: { key: 'TRIPO_API_KEY', paid: true, termsUrl: 'https://www.tripo3d.ai/terms', pricing: 'image to 3D USD 0.20-0.30, auto rig 0.25, retarget 0.10 per animation (developers.tripo3d.ai)', run: tripoModel },
    local: local('model'),
  },
  sound: { elevenlabs: eleven(elevenSound), local: local('sound') },
  voice: {
    elevenlabs: eleven(elevenVoice), local: local('voice'),
    system: {
      needs: 'espeak-ng on PATH, or piper on PATH with PIPER_MODEL', paid: false, termsUrl: null, pricing: 'free, runs on this machine',
      formats: ['mp3', 'wav'], available: (env, which) => Boolean(speechTool(env, which)), run: systemVoice,
    },
  },
  music: { elevenlabs: eleven(elevenMusic), local: local('music') },
  image: {
    comfyui: {
      needs: 'GA_COMFYUI_WORKFLOW (an API-format workflow with {prompt}) and ComfyUI running', paid: false, termsUrl: null,
      pricing: 'free, runs on this machine', available: (env) => Boolean(env.GA_COMFYUI_WORKFLOW?.trim()), run: comfyImage,
    },
    local: local('image'),
  },
};

/** Finds an executable on env.PATH (with PATHEXT on Windows); returns its path or null. */
export function findOnPath(name, env = process.env) {
  const exts = process.platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) {
      const file = path.join(dir, name + ext);
      try { if (statSync(file).isFile()) return file; } catch { /* not here */ }
    }
  }
  return null;
}

const ready = (P, env, which) => (P.key ? Boolean(env[P.key]?.trim()) : P.available(env, which));

/** For each media kind: which providers can run now, the default, and what enables each other one. */
export function mediaReadiness(env = process.env, { which = (name) => findOnPath(name, env) } = {}) {
  return Object.fromEntries(MEDIA_KINDS.map((kind) => {
    const providers = Object.entries(PROVIDERS[kind]).map(([provider, p]) => ({
      provider, key: p.key ?? null, needs: p.key ?? p.needs ?? null, paid: p.paid,
      configured: ready(p, env, which), termsUrl: p.termsUrl, pricing: p.pricing,
    }));
    const configured = providers.filter((p) => p.configured).map((p) => p.provider);
    const enable = Object.fromEntries(providers.filter((p) => !p.configured).map((p) => [p.provider, p.needs]));
    return [kind, { ready: configured.length > 0, default: configured[0] ?? null, configured, enable, providers }];
  }));
}

/**
 * Generates one media file and writes it to `out`.
 *
 * Args:
 *   kind: one of MEDIA_KINDS.
 *   opts.provider: provider name; defaults to the first ready one for the kind.
 *   opts.prompt: the exact request text recorded in the ledger (and sent for image, sound and music).
 *   opts.image: input image; a file path (cutout), a file path or http(s) URL (model).
 *   opts.text: the line to speak (voice).
 *   opts.voice: ElevenLabs voice id, or the espeak-ng voice name (voice); falls back to env.ELEVENLABS_VOICE_ID.
 *   opts.seconds: length for sound (0.5-30, default 1.5) and music (3-600, default 30).
 *   opts.rig: model only; true, 'biped', 'quadruped' (or a Tripo rig_type) to also rig the model.
 *   opts.animations: model only, needs rig; Meshy action ids (integers) or Tripo presets ('preset:walk').
 *   opts.out: file to write; its extension must be one the provider writes (png, glb, mp3; wav/ogg locally).
 *   opts.yes: consent to a paid call on the person's key.
 *   opts.fetch, opts.env, opts.poll, opts.which, opts.exec: injectable for tests.
 *
 * Returns:
 *   { file, format, provenance: { kind: 'generated', provider, prompt, license, termsUrl, at, model }, extras? }
 *   `file` can differ from `out` in its extension when a local tool could only write another format
 *   (speech without ffmpeg is written as .wav). extras lists further files (rigged and animated models).
 */
export async function generateMedia(kind, {
  provider, prompt, image, text, voice, seconds, rig, animations, out, yes,
  fetch = globalThis.fetch, env = process.env, poll, which = (name) => findOnPath(name, env), exec = runTool,
} = {}) {
  if (!MEDIA_KINDS.includes(kind)) throw new Error(`unknown media kind ${kind}; known: ${MEDIA_KINDS.join(', ')}`);
  const table = PROVIDERS[kind];
  const name = provider ?? Object.keys(table).find((p) => ready(table[p], env, which));
  if (!name) {
    throw new Error(`no ${kind} provider is ready; ${Object.values(table).map((p) => p.key ?? p.needs).join(', or ')}`);
  }
  const P = table[name];
  if (!P) throw new Error(`unknown ${kind} provider ${name}; known: ${Object.keys(table).join(', ')}`);
  if (P.key && !env[P.key]?.trim()) throw new Error(`${P.key} is not set: ${name} ${kind} generation needs the person's own key`);
  if (!P.key && !P.available(env, which)) throw new Error(`${name} ${kind} is not ready: needs ${P.needs}`);
  if (P.paid && !yes) throw new Error(`${name} ${kind} generation is a paid call on the person's key (${P.pricing}): rerun with --yes`);
  if (!out) throw new Error('out is required: the file to write the result to');
  const formats = P.formats ?? FORMATS[kind];
  const ext = path.extname(out).slice(1).toLowerCase();
  if (!formats.includes(ext)) throw new Error(`${name} ${kind} writes ${formats.join(' or ')}: out must end in .${formats.join(' or .')} (got ${out})`);
  if ((kind === 'cutout' || kind === 'model') && !image) throw new Error(`${kind} needs an input image (a file path or an http(s) URL)`);
  if (animations?.length && !rig) throw new Error('animations need a rigged model: pass rig as well');

  const ctx = {
    kind, fetch, which, exec, key: P.key ? env[P.key].trim() : null, env, image, text, voice, seconds, rig, animations, out,
    prompt: prompt ?? text, poll: { ...(POLL[kind] ?? {}), ...(poll ?? {}) },
  };
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const { model, extras, file = out, license } = await P.run(ctx);
  const ledgerPrompt = prompt ?? text ?? `${kind} from ${typeof image === 'string' ? image : 'image'}`;
  return {
    file, format: path.extname(file).slice(1).toLowerCase(),
    provenance: {
      kind: 'generated', provider: name, prompt: ledgerPrompt,
      license: license ?? (P.paid ? `${name} terms` : 'inherits the input image licence'),
      termsUrl: P.termsUrl, at: new Date().toISOString(), model,
    },
    ...(extras?.length ? { extras } : {}),
  };
}

// ---------- shared HTTP helpers ----------

const bare = (url) => String(url).split('?')[0];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(fetchFn, label, url, init = {}) {
  let res;
  try { res = await fetchFn(url, init); } catch (error) { throw new Error(`${label}: request to ${bare(url)} failed: ${error.message}`); }
  if (!res.ok) throw new Error(`${label} returned HTTP ${res.status} on ${init.method ?? 'GET'} ${bare(url)}: ${(await res.text()).slice(0, 500)}`);
  return res;
}

async function callJson(fetchFn, label, url, init) {
  const res = await call(fetchFn, label, url, init);
  const body = await res.text();
  try { return JSON.parse(body); } catch { throw new Error(`${label}: expected JSON from ${bare(url)}, got: ${body.slice(0, 300)}`); }
}

async function download(fetchFn, label, url) {
  if (typeof url !== 'string' || !url) throw new Error(`${label}: the provider returned no file URL`);
  const res = await call(fetchFn, `${label} download`, url);
  return Buffer.from(await res.arrayBuffer());
}

/** Calls `read` until it reports done, backing off up to 8x the interval, and gives up at the timeout. */
async function waitFor(label, read, { intervalMs = 3000, timeoutMs = 600_000 } = {}) {
  const start = Date.now();
  let delay = intervalMs, last = 'not read yet';
  for (;;) {
    const r = await read();
    if (r.done) return r.value;
    last = r.status;
    if (Date.now() - start + delay > timeoutMs) {
      throw new Error(`${label}: timed out after ${Math.round(timeoutMs / 1000)} s (last status ${last}); the task may still finish on the provider's side`);
    }
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.5), intervalMs * 8);
  }
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const isUrl = (s) => /^https?:\/\//i.test(s);

function readImage(image) {
  const mime = MIME[path.extname(image).toLowerCase()];
  if (!mime) throw new Error(`input image must be PNG, JPEG or WebP: ${image}`);
  return { bytes: readFileSync(image), mime, name: path.basename(image) };
}

const dataUri = ({ bytes, mime }) => `data:${mime};base64,${bytes.toString('base64')}`;

function writeGlb(file, buf, label) {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`${label}: the downloaded file is not a binary glTF (GLB): starts with ${JSON.stringify(buf.subarray(0, 16).toString('latin1'))}`);
  }
  writeFileSync(file, buf);
}

const sibling = (out, suffix) => path.join(path.dirname(out), `${path.basename(out, path.extname(out))}-${suffix}${path.extname(out)}`);

// ---------- cutout ----------

// Local only, no key: an image that already has real alpha is kept as it is; a magenta-keyed sheet is
// keyed everywhere (magenta is chosen because no subject uses it); any other flat background is keyed by
// a flood fill from the border, so same-coloured areas enclosed by the subject stay opaque. A pixel
// within HARD of the key clears, a one-pixel edge ring up to SOFT fades and loses the key's fringe.
const HARD = 40, SOFT = 90, FLAT = 0.85, ALPHA_SHARE = 0.15;
const REGENERATE = 'regenerate it on a flat key colour (magenta #ff00ff for sprite sheets) or with real transparency where the image tool supports it';

async function localCutout({ image, out }) {
  if (isUrl(image)) throw new Error('cutout needs a file path, not a URL');
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const px = new Uint8ClampedArray(data);
  const save = () => sharp(Buffer.from(px.buffer), { raw: { width: W, height: H, channels: 4 } }).png().toFile(out);
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 16) clear++;
  if (clear / (W * H) >= ALPHA_SHARE) { await save(); return { model: 'existing alpha kept' }; }
  const border = [];
  for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x);
  for (let y = 1; y < H - 1; y++) border.push(y * W, y * W + W - 1);
  const solid = border.filter((i) => px[i * 4 + 3] >= 16);
  const median = (c) => solid.map((i) => px[i * 4 + c]).sort((a, b) => a - b)[solid.length >> 1];
  const key = [median(0), median(1), median(2)];
  const dist = (i) => Math.hypot(px[i * 4] - key[0], px[i * 4 + 1] - key[1], px[i * 4 + 2] - key[2]);
  const flat = solid.filter((i) => dist(i) < HARD).length / solid.length;
  if (flat < FLAT) {
    throw new Error(`${image}: the background is not flat (${Math.round(flat * 100)}% of the border is near rgb(${key.join(', ')}), need ${FLAT * 100}%); ${REGENERATE}`);
  }
  if (Math.min(key[0], key[2]) - key[1] > 150) {
    // Magenta sheet: the same key as art-recipe's cutSheet, applied to the whole image.
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const m = Math.min(r, b) - g;
      if (m > 150) px[i + 3] = 0;
      else if (m > 60) { px[i + 3] = Math.round(px[i + 3] * (150 - m) / 90); px[i] = Math.min(r, g + 60); px[i + 2] = Math.min(b, g + 60); }
    }
    await save();
    return { model: 'magenta key' };
  }
  const bg = new Uint8Array(W * H);
  const passable = (i) => px[i * 4 + 3] < 16 || dist(i) < HARD;
  const stack = border.filter(passable);
  for (const i of stack) bg[i] = 1;
  while (stack.length) {
    const i = stack.pop(); const x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j >= 0 && j < W * H && !bg[j] && passable(j)) { bg[j] = 1; stack.push(j); }
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (bg[i]) { px[i * 4 + 3] = 0; continue; }
    const x = i % W;
    const edge = (x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) || (i >= W && bg[i - W]) || (i < W * (H - 1) && bg[i + W]);
    const d = dist(i);
    if (!edge || d >= SOFT) continue;
    const a = (d - HARD) / (SOFT - HARD);
    if (a <= 0) { px[i * 4 + 3] = 0; continue; }
    // Un-mix the key colour from the edge pixel so no halo of it remains.
    for (let c = 0; c < 3; c++) px[i * 4 + c] = (px[i * 4 + c] - (1 - a) * key[c]) / a;
    px[i * 4 + 3] = Math.round(px[i * 4 + 3] * a);
  }
  await save();
  return { model: `border-colour key rgb(${key.join(', ')})` };
}

// ---------- 3D ----------

const MESHY = 'https://api.meshy.ai/openapi/v2';

async function meshyTask({ fetch, key, poll }, label, endpoint, body) {
  const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  const task = await callJson(fetch, label, `${MESHY}/${endpoint}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!task?.id) throw new Error(`${label}: create returned no task id: ${JSON.stringify(task).slice(0, 300)}`);
  return waitFor(`${label} task ${task.id}`, async () => {
    const t = await callJson(fetch, label, `${MESHY}/tasks/${task.id}`, { headers: { authorization: `Bearer ${key}` } });
    if (t.status === 'SUCCEEDED') return { done: true, value: t };
    if (t.status === 'FAILED' || t.status === 'CANCELED') {
      const e = t.task_error ?? {};
      throw new Error(`${label} task ${task.id} ${t.status}: ${e.message ?? 'no message'}${e.code ? ` (${e.code})` : ''}`);
    }
    return { done: false, status: `${t.status} ${t.progress ?? 0}%` };
  }, poll);
}

function meshyActions(animations) {
  const ids = animations.map(Number);
  if (ids.some((id) => !Number.isInteger(id) || id < 0)) throw new Error(`meshy animations are integer action ids from GET ${MESHY}/animations/library; got ${animations.join(', ')}`);
  if (ids.length > 10) throw new Error('meshy merges at most 10 animations into one file');
  return ids.length === 1 ? { action_id: ids[0] } : { action_ids: ids };
}

async function meshyModel(ctx) {
  const { fetch, image, out, rig, animations } = ctx;
  const actions = animations?.length ? meshyActions(animations) : null;
  const imageUrl = isUrl(image) ? image : dataUri(readImage(image));
  const made = await meshyTask(ctx, 'meshy image-to-3d', 'image-to-3d',
    { image_url: imageUrl, should_texture: true, texture_model: 'meshy-7', target_formats: ['glb'] });
  const glb = made.output?.model_urls?.glb;
  if (!glb) throw new Error(`meshy image-to-3d task ${made.id} succeeded without a GLB URL: ${JSON.stringify(made.output).slice(0, 300)}`);
  writeGlb(out, await download(fetch, 'meshy', glb), 'meshy');
  const extras = [];
  if (rig) {
    const rigged = await meshyTask(ctx, 'meshy rigging', 'rigging',
      { input_task_id: made.id, animation_type: rig === 'quadruped' ? 'quadruped' : 'biped' });
    const file = sibling(out, 'rigged');
    writeGlb(file, await download(fetch, 'meshy', rigged.output.rigged_character_glb_url), 'meshy rigging');
    extras.push({ file, role: 'rigged' });
    for (const [name, url] of Object.entries({ walking: rigged.output.basic_animations?.walking_glb_url, running: rigged.output.basic_animations?.running_glb_url })) {
      if (!url) continue;
      const f = sibling(out, name);
      writeGlb(f, await download(fetch, 'meshy', url), `meshy ${name}`);
      extras.push({ file: f, role: 'animated', animations: [name] });
    }
    if (actions) {
      const anim = await meshyTask(ctx, 'meshy animation', 'animations', { rig_task_id: rigged.id, ...actions });
      const f = sibling(out, 'animated');
      writeGlb(f, await download(fetch, 'meshy', anim.output.animation_glb_url), 'meshy animation');
      extras.push({ file: f, role: 'animated', animations: animations.map(Number) });
    }
  }
  return { model: `meshy ${made.input?.ai_model ?? 'latest'}`, extras };
}

const TRIPO = 'https://openapi.tripo3d.ai/v3';
const TRIPO_MODEL = 'v3.1-20260211';
const TRIPO_RIG = 'v3.0-20260909';

// Every Tripo response is { code, data } with code 0 on success, or { code, status, message, suggestion, request_id }.
async function tripoJson(ctx, label, url, init) {
  const j = await callJson(ctx.fetch, label, url, { ...init, headers: { authorization: `Bearer ${ctx.key}`, ...(init?.headers ?? {}) } });
  if (j?.code !== 0) throw new Error(`${label} returned code ${j?.code}: ${j?.message ?? ''}${j?.suggestion ? ` (${j.suggestion})` : ''} ${JSON.stringify(j).slice(0, 300)}`);
  return j.data;
}

async function tripoTask(ctx, label, endpoint, body) {
  const created = await tripoJson(ctx, label, `${TRIPO}/${endpoint}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const id = created?.task_id;
  if (!id) throw new Error(`${label}: create returned no task_id`);
  return waitFor(`${label} task ${id}`, async () => {
    const t = await tripoJson(ctx, label, `${TRIPO}/tasks/${id}`);
    if (t.status === 'success') {
      if (t.files_expired === true || !t.output?.model_url) throw new Error(`${label} task ${id} succeeded but its files ${t.files_expired ? 'have expired' : 'are missing'}`);
      return { done: true, value: t };
    }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(t.status)) {
      throw new Error(`${label} task ${id} ${t.status}: ${t.error_message ?? 'no message'}${t.error_code != null ? ` (error_code ${t.error_code})` : ''}`);
    }
    return { done: false, status: `${t.status} ${t.progress ?? 0}%` };
  }, ctx.poll);
}

async function tripoModel(ctx) {
  const { fetch, image, out, rig, animations } = ctx;
  if (animations?.length > 5) throw new Error('tripo retargets at most 5 animations per request');
  if (animations?.some((a) => !/^preset:/.test(a))) throw new Error(`tripo animations are presets such as preset:walk; got ${animations.join(', ')}`);
  let input = image;
  if (!isUrl(image)) {
    const img = readImage(image);
    const form = new FormData();
    form.append('file', new Blob([img.bytes], { type: img.mime }), img.name);
    const up = await tripoJson(ctx, 'tripo upload', `${TRIPO}/files`, { method: 'POST', body: form });
    if (!up?.file_token) throw new Error('tripo upload returned no file_token');
    input = up.file_token;
  }
  const made = await tripoTask(ctx, 'tripo image-to-model', 'generation/image-to-model', { input, model: TRIPO_MODEL, texture: true, pbr: true });
  writeGlb(out, await download(fetch, 'tripo', made.output.model_url), 'tripo');
  const extras = [];
  if (rig) {
    const rigged = await tripoTask(ctx, 'tripo rig', 'animations/rig',
      { input: made.task_id, model: TRIPO_RIG, rig_type: rig === true ? 'biped' : rig, out_format: 'glb' });
    const file = sibling(out, 'rigged');
    writeGlb(file, await download(fetch, 'tripo', rigged.output.model_url), 'tripo rig');
    extras.push({ file, role: 'rigged' });
    if (animations?.length) {
      const anim = await tripoTask(ctx, 'tripo retarget', 'animations/retarget', {
        input: rigged.task_id, ...(animations.length === 1 ? { animation: animations[0] } : { animations }), out_format: 'glb',
      });
      const f = sibling(out, 'animated');
      writeGlb(f, await download(fetch, 'tripo', anim.output.model_url), 'tripo retarget');
      extras.push({ file: f, role: 'animated', animations: [...animations] });
    }
  }
  return { model: `tripo ${TRIPO_MODEL}${rig ? ` + rig ${TRIPO_RIG}` : ''}`, extras };
}

// ---------- audio ----------

async function elevenAudio({ fetch, key, out }, label, endpoint, body) {
  const res = await call(fetch, label, `${ELEVEN}/${endpoint}?output_format=${ELEVEN_FORMAT}`, {
    method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (/json/i.test(res.headers.get('content-type') ?? '')) throw new Error(`${label}: expected audio, got JSON: ${(await res.text()).slice(0, 300)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error(`${label}: the provider returned no audio`);
  writeFileSync(out, buf);
}

function length(seconds, fallback, min, max, label) {
  const s = seconds ?? fallback;
  if (typeof s !== 'number' || !(s >= min && s <= max)) throw new Error(`${label} length must be ${min}-${max} seconds; got ${seconds}`);
  return s;
}

async function elevenSound(ctx) {
  if (!ctx.prompt?.trim()) throw new Error('a sound effect needs a prompt describing it');
  const model = 'eleven_text_to_sound_v2';
  await elevenAudio(ctx, 'elevenlabs sound', 'sound-generation',
    { text: ctx.prompt, duration_seconds: length(ctx.seconds, SFX_SECONDS, 0.5, 30, 'sound effect'), model_id: model });
  return { model };
}

async function elevenVoice(ctx) {
  const line = ctx.text ?? ctx.prompt;
  if (!line?.trim()) throw new Error('a voice line needs text to speak');
  const voice = ctx.voice ?? ctx.env.ELEVENLABS_VOICE_ID;
  if (!voice) throw new Error(`a voice line needs a voice id: pass voice or set ELEVENLABS_VOICE_ID (list yours with GET ${ELEVEN}/voices)`);
  const model = 'eleven_multilingual_v2';
  await elevenAudio(ctx, 'elevenlabs voice', `text-to-speech/${encodeURIComponent(voice)}`, { text: line, model_id: model });
  return { model: `${model} voice ${voice}` };
}

async function elevenMusic(ctx) {
  if (!ctx.prompt?.trim()) throw new Error('music needs a prompt describing it');
  const model = 'music_v1';
  await elevenAudio(ctx, 'elevenlabs music', 'music', {
    prompt: ctx.prompt, music_length_ms: Math.round(length(ctx.seconds, MUSIC_SECONDS, 3, 600, 'music') * 1000),
    model_id: model, force_instrumental: true,
  });
  return { model };
}

// ---------- tools on this machine ----------

const MAGIC = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  glb: (b) => b.toString('ascii', 0, 4) === 'glTF',
  mp3: (b) => b.toString('ascii', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  wav: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE',
  ogg: (b) => b.toString('ascii', 0, 4) === 'OggS',
};

/** Throws unless `file` exists, is non-empty, was written after `since` (ms) and starts like a `format` file. */
function checkOutput(file, format, label, since = 0) {
  let info;
  try { info = statSync(file); } catch { throw new Error(`${label}: finished but wrote no ${file}`); }
  if (!info.size) throw new Error(`${label}: ${file} is empty`);
  if (info.mtimeMs < since) throw new Error(`${label}: ${file} was not rewritten (it is older than this run)`);
  const head = readFileSync(file).subarray(0, 16);
  if (!MAGIC[format](head)) throw new Error(`${label}: ${file} is not a ${format} file: starts with ${JSON.stringify(head.toString('latin1'))}`);
}

/** Runs a program without a shell; resolves with its output, rejects with the exit status and stderr tail. */
export function runTool(file, args, { input, timeoutMs = 300_000, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(file, args, { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); } catch (error) { reject(error); return; }
    let stdout = '', stderr = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (d) => { stdout = (stdout + d).slice(-20_000); });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-20_000); });
    child.on('error', (error) => { clearTimeout(timer); reject(new Error(`${path.basename(file)} could not start: ${error.message}`)); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (timedOut) reject(new Error(`${path.basename(file)} timed out after ${+(timeoutMs / 1000).toFixed(1)} s and was stopped`));
      else if (code !== 0) reject(new Error(`${path.basename(file)} exited with ${code ?? signal}: ${stderr.trim().slice(-500)}`));
      else resolve({ stdout, stderr });
    });
    child.stdin.on('error', () => {}); // a tool that ignores stdin closes it early
    child.stdin.end(input ?? '');
  });
}

/** Splits a command template into arguments like a POSIX shell would (quotes and backslashes), without running a shell. */
export function splitCommand(template) {
  const args = [];
  let cur = '', started = false, quote = null;
  const escapes = process.platform !== 'win32'; // Windows paths use backslashes
  for (let i = 0; i < template.length; i++) {
    const c = template[i];
    if (quote === "'") { if (c === "'") quote = null; else cur += c; continue; }
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (escapes && c === '\\' && '"\\$`'.includes(template[i + 1] ?? '')) cur += template[++i];
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; started = true; continue; }
    if (escapes && c === '\\' && i + 1 < template.length) { cur += template[++i]; started = true; continue; }
    if (/\s/.test(c)) { if (started) args.push(cur); cur = ''; started = false; continue; }
    cur += c; started = true;
  }
  if (quote) throw new Error(`unclosed ${quote} quote in command: ${template}`);
  if (started) args.push(cur);
  return args;
}

const timeoutFor = (ctx) => Number(ctx.env.GA_LOCAL_TIMEOUT_MS) || LOCAL_TIMEOUT_MS[ctx.kind] || 300_000;

// A person-configured command (a ComfyUI script, TRELLIS, Kokoro, MusicGen...). Each placeholder is
// replaced inside its own argument and the program runs without a shell, so no value can inject a command.
async function localCommand(ctx) {
  const variable = localCmd(ctx.kind);
  const argv = splitCommand(ctx.env[variable]);
  if (!argv.length) throw new Error(`${variable} is empty`);
  if (!argv.slice(1).some((a) => a.includes('{out}'))) throw new Error(`${variable} must pass {out}: the file the command writes`);
  const defaults = { sound: SFX_SECONDS, music: MUSIC_SECONDS };
  const values = {
    prompt: ctx.prompt, text: ctx.text ?? ctx.prompt, out: path.resolve(ctx.out),
    image: ctx.image && (isUrl(ctx.image) ? ctx.image : path.resolve(ctx.image)),
    seconds: ctx.seconds ?? defaults[ctx.kind],
  };
  const args = argv.slice(1).map((arg) => arg.replace(/\{(prompt|text|image|out|seconds)\}/g, (_, name) => {
    if (values[name] === undefined || values[name] === null || values[name] === '') throw new Error(`${variable} uses {${name}} but no ${name} was given`);
    return String(values[name]);
  }));
  const since = Date.now() - 1000; // file-system timestamps can be a little coarse
  await ctx.exec(argv[0], args, { timeoutMs: timeoutFor(ctx), env: ctx.env });
  const format = path.extname(ctx.out).slice(1).toLowerCase();
  checkOutput(values.out, format, `${variable} (${path.basename(argv[0])})`, since);
  return {
    model: ctx.env[variable].trim(),
    license: `generated locally with ${path.basename(argv[0])} (${variable}); the model's own licence applies`,
  };
}

// Offline speech. Piper when a voice model is configured (better voices), else espeak-ng. Both write WAV;
// ffmpeg turns it into MP3 when the caller asked for .mp3, otherwise the .wav is kept and returned.
function speechTool(env, which) {
  const piper = env.PIPER_MODEL?.trim() && which('piper');
  if (piper) return { tool: 'piper', bin: piper };
  const espeak = which('espeak-ng');
  return espeak ? { tool: 'espeak-ng', bin: espeak } : null;
}

async function systemVoice(ctx) {
  const line = ctx.text ?? ctx.prompt;
  if (!line?.trim()) throw new Error('a voice line needs text to speak');
  const t = speechTool(ctx.env, ctx.which);
  const out = path.resolve(ctx.out);
  const wantMp3 = path.extname(out).toLowerCase() === '.mp3';
  const ffmpeg = wantMp3 ? ctx.which('ffmpeg') : null;
  const target = wantMp3 && !ffmpeg ? out.replace(/\.mp3$/i, '.wav') : out;
  const wav = wantMp3 && ffmpeg ? path.join(path.dirname(out), `.${path.basename(out, '.mp3')}-${process.pid}-${Date.now()}.wav`) : target;
  const timeoutMs = timeoutFor(ctx);
  const piperModel = ctx.voice?.endsWith('.onnx') ? ctx.voice : ctx.env.PIPER_MODEL?.trim();
  const args = t.tool === 'piper' ? ['-m', piperModel, '-f', wav] : ['-w', wav, ...(ctx.voice ? ['-v', ctx.voice] : []), '--stdin'];
  const since = Date.now() - 1000;
  try {
    await ctx.exec(t.bin, args, { input: line, timeoutMs, env: ctx.env });
    checkOutput(wav, 'wav', t.tool, since);
    if (wav !== target) {
      await ctx.exec(ffmpeg, ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-q:a', '4', target], { timeoutMs, env: ctx.env });
      checkOutput(target, 'mp3', 'ffmpeg', since);
    }
  } finally {
    if (wav !== target && existsSync(wav)) unlinkSync(wav);
  }
  return {
    file: target,
    model: t.tool === 'piper' ? `piper ${path.basename(piperModel)}` : `espeak-ng${ctx.voice ? ` voice ${ctx.voice}` : ''}`,
    license: t.tool === 'piper' ? 'generated locally with piper; the voice model\'s own licence applies (see its model card)' : 'generated locally with espeak-ng',
  };
}

// ComfyUI on this machine: queue an API-format workflow ("Export (API)" in its menu) with {prompt}
// filled in, wait for its history entry, and download the first output image through /view.
function fillPrompt(node, prompt) {
  if (typeof node === 'string') return node.replaceAll('{prompt}', prompt);
  if (Array.isArray(node)) return node.map((n) => fillPrompt(n, prompt));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fillPrompt(v, prompt)]));
  return node;
}

async function comfyImage(ctx) {
  const { fetch, env, out } = ctx;
  if (!ctx.prompt?.trim()) throw new Error('an image needs a prompt');
  const base = (env.GA_COMFYUI_URL?.trim() || COMFYUI_URL).replace(/\/+$/, '');
  const file = env.GA_COMFYUI_WORKFLOW.trim();
  let workflow;
  try { workflow = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { throw new Error(`GA_COMFYUI_WORKFLOW ${file} is not a readable JSON workflow: ${error.message}`); }
  if (!JSON.stringify(workflow).includes('{prompt}')) throw new Error(`${file} has no {prompt}: put {prompt} in the text of the positive prompt node, then export it with Export (API)`);
  const label = 'comfyui';
  let queued;
  try {
    queued = await callJson(fetch, label, `${base}/prompt`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: fillPrompt(workflow, ctx.prompt), client_id: 'game-anything' }),
    });
  } catch (error) {
    if (/request to .* failed/.test(error.message)) throw new Error(`ComfyUI is not answering at ${base}: start it, or set GA_COMFYUI_URL (${error.message})`);
    throw error;
  }
  const id = queued?.prompt_id;
  if (!id) throw new Error(`comfyui: /prompt returned no prompt_id: ${JSON.stringify(queued).slice(0, 300)}`);
  const entry = await waitFor(`comfyui prompt ${id}`, async () => {
    const h = (await callJson(fetch, label, `${base}/history/${encodeURIComponent(id)}`))?.[id];
    if (!h) return { done: false, status: 'queued or running' };
    if (h.status?.status_str === 'error') throw new Error(`comfyui prompt ${id} failed: ${JSON.stringify(h.status.messages ?? []).slice(-500)}`);
    return h.status?.completed === false ? { done: false, status: 'running' } : { done: true, value: h };
  }, ctx.poll);
  const images = Object.values(entry.outputs ?? {}).flatMap((o) => o.images ?? []);
  const image = images.find((i) => i.type === 'output') ?? images[0];
  if (!image) throw new Error(`comfyui prompt ${id} finished with no image output: add a Save Image node to the workflow`);
  const query = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder ?? '', type: image.type ?? 'output' });
  const buf = await download(fetch, label, `${base}/view?${query}`);
  if (!MAGIC.png(buf)) throw new Error(`comfyui: ${image.filename} is not a PNG; save with the Save Image node`);
  writeFileSync(out, buf);
  return { model: `ComfyUI workflow ${path.basename(file)}`, license: 'generated locally with ComfyUI; the checkpoint\'s own licence applies' };
}
