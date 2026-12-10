import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MEDIA_KINDS, generateMedia, mediaReadiness, splitCommand } from '../lib/media-gen.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'media-gen');
const fixture = (name) => JSON.parse(readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
const MESHY = fixture('meshy'), TRIPO = fixture('tripo');
const KEYS = { MESHY_API_KEY: 'meshy-test', TRIPO_API_KEY: 'tripo-test', ELEVENLABS_API_KEY: 'el-test' };
const FAST = { intervalMs: 1, timeoutMs: 2000 };
const glb = (tag) => Buffer.concat([Buffer.from('glTF'), Buffer.from([2, 0, 0, 0, 20, 0, 0, 0]), Buffer.from(tag.padEnd(8))]);
const MP3 = Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00audio', 'latin1');

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const bytes = (buf, type = 'application/octet-stream') => new Response(buf, { status: 200, headers: { 'content-type': type } });

/** A fake fetch: routes are [method, url (exact, or prefix ending in *), reply]; reply is a function or a list served in turn (the last repeats). */
function fakeFetch(routes) {
  const calls = [];
  const served = new Map();
  const fn = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url: String(url), headers: init.headers ?? {}, body: init.body });
    const route = routes.find(([m, u]) => m === method && (u.endsWith('*') ? String(url).startsWith(u.slice(0, -1)) : String(url) === u));
    if (!route) throw new Error(`unexpected ${method} ${url}`);
    const [, , reply] = route;
    if (typeof reply === 'function') return reply(url, init);
    const n = served.get(route) ?? 0; served.set(route, n + 1);
    const r = reply[Math.min(n, reply.length - 1)];
    return typeof r === 'function' ? r(url, init) : r.clone();
  };
  fn.calls = calls;
  return fn;
}

const tmp = () => mkdtempSync(path.join(tmpdir(), 'media-gen-'));

const PAPER = [236, 226, 205], MAGENTA = [255, 0, 255];

async function sprite(dir, { bg = PAPER, noisy = false, alpha = false } = {}) {
  const W = 40, H = 40, C = alpha ? 4 : 3, px = Buffer.alloc(W * H * C);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * C;
    let c = noisy ? [(x * 37 + y * 91) % 256, (x * 53) % 256, (y * 71) % 256] : bg;
    const ring = Math.hypot(x - 20, y - 20);
    if (ring < 12) c = [40, 90, 200]; // the subject: a blue disc...
    if (ring < 4) c = bg; // ...with a hole of the background colour inside, which must stay opaque
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    if (alpha) px[o + 3] = ring < 12 ? 255 : 0;
  }
  const file = path.join(dir, 'sprite.png');
  await sharp(px, { raw: { width: W, height: H, channels: C } }).png().toFile(file);
  return file;
}

const alphaAt = async (file, x, y) => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3];
};

// ---------- readiness, consent and keys ----------

test('MEDIA_KINDS and readiness: cutout is local and always ready, others name what enables them', () => {
  assert.deepEqual(MEDIA_KINDS, ['cutout', 'model', 'sound', 'voice', 'music', 'image']);
  const none = mediaReadiness({});
  assert.equal(none.cutout.ready, true);
  assert.equal(none.cutout.default, 'local');
  assert.deepEqual(none.cutout.enable, {});
  assert.deepEqual(none.cutout.providers.map((p) => p.provider), ['local']);
  assert.equal(none.model.ready, false);
  assert.deepEqual(none.model.enable, { meshy: 'MESHY_API_KEY', tripo: 'TRIPO_API_KEY', local: 'GA_LOCAL_MODEL_CMD' });
  for (const k of ['sound', 'music']) assert.deepEqual(none[k].enable, { elevenlabs: 'ELEVENLABS_API_KEY', local: `GA_LOCAL_${k.toUpperCase()}_CMD` });
  assert.deepEqual(Object.keys(none.voice.enable), ['elevenlabs', 'local', 'system']);
  assert.match(none.voice.enable.system, /espeak-ng.*piper.*PIPER_MODEL/);
  assert.equal(none.image.ready, false);
  assert.deepEqual(Object.keys(none.image.enable), ['comfyui', 'local']);
  const some = mediaReadiness({ TRIPO_API_KEY: 'y', MESHY_API_KEY: '  ' });
  assert.equal(some.model.default, 'tripo');
  assert.deepEqual(some.model.configured, ['tripo']);
  assert.ok(some.model.providers.filter((p) => p.paid).every((p) => p.termsUrl));
  const t2 = mediaReadiness({ ELEVENLABS_API_KEY: 'k', GA_LOCAL_MUSIC_CMD: 'musicgen {prompt} {out}', GA_COMFYUI_WORKFLOW: 'wf.json' },
    { which: (name) => (name === 'espeak-ng' ? '/usr/bin/espeak-ng' : null) });
  assert.deepEqual(t2.voice.configured, ['elevenlabs', 'system'], 'paid first, then tools found on this machine');
  assert.deepEqual(t2.music.configured, ['elevenlabs', 'local']);
  assert.equal(t2.image.default, 'comfyui');
  const piperOnly = mediaReadiness({}, { which: (name) => (name === 'piper' ? '/x/piper' : null) });
  assert.equal(piperOnly.voice.ready, false, 'piper without PIPER_MODEL is not ready');
});

test('every paid provider errors clearly without its key and refuses without yes, before any request', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const fetch = fakeFetch([]);
  const cases = [
    ['model', 'meshy', 'MESHY_API_KEY', { image, out: path.join(dir, 'a.glb') }],
    ['model', 'tripo', 'TRIPO_API_KEY', { image, out: path.join(dir, 'a.glb') }],
    ['sound', 'elevenlabs', 'ELEVENLABS_API_KEY', { prompt: 'coin', out: path.join(dir, 'a.mp3') }],
    ['voice', 'elevenlabs', 'ELEVENLABS_API_KEY', { text: 'Objection!', voice: 'v1', out: path.join(dir, 'a.mp3') }],
    ['music', 'elevenlabs', 'ELEVENLABS_API_KEY', { prompt: 'harbour waltz', out: path.join(dir, 'a.mp3') }],
  ];
  for (const [kind, provider, key, opts] of cases) {
    await assert.rejects(generateMedia(kind, { ...opts, provider, yes: true, fetch, env: {} }), new RegExp(`${key} is not set`));
    await assert.rejects(generateMedia(kind, { ...opts, provider, fetch, env: KEYS }), /paid call.*--yes/);
  }
  await assert.rejects(generateMedia('model', { image, out: path.join(dir, 'a.glb'), yes: true, fetch, env: {} }), /MESHY_API_KEY, or TRIPO_API_KEY, or GA_LOCAL_MODEL_CMD/);
  await assert.rejects(generateMedia('model', { image, out: path.join(dir, 'a.glb'), fetch, env: { TRIPO_API_KEY: 'x' } }), /tripo model .*--yes/, 'auto-picks the configured provider and still asks for yes');
  assert.equal(fetch.calls.length, 0);
});

test('bad requests are refused locally: unknown kind/provider, wrong extension, out-of-range lengths, missing voice', async () => {
  const dir = tmp();
  const fetch = fakeFetch([]);
  const base = { yes: true, fetch, env: KEYS };
  await assert.rejects(generateMedia('video', base), /unknown media kind/);
  await assert.rejects(generateMedia('sound', { ...base, provider: 'nope', prompt: 'x', out: path.join(dir, 'a.mp3') }), /unknown sound provider/);
  await assert.rejects(generateMedia('sound', { ...base, prompt: 'x', out: path.join(dir, 'a.ogg') }), /must end in \.mp3/);
  await assert.rejects(generateMedia('sound', { ...base, prompt: 'x', seconds: 45, out: path.join(dir, 'a.mp3') }), /0\.5-30 seconds/);
  await assert.rejects(generateMedia('music', { ...base, prompt: 'x', seconds: 1, out: path.join(dir, 'a.mp3') }), /3-600 seconds/);
  await assert.rejects(generateMedia('voice', { ...base, text: 'hi', out: path.join(dir, 'a.mp3') }), /voice id/);
  await assert.rejects(generateMedia('model', { ...base, image: 'x.png', animations: [1], out: path.join(dir, 'a.glb') }), /need a rigged model/);
  assert.equal(fetch.calls.length, 0);
});

// ---------- cutout ----------

test('local cutout: a flat background becomes transparent, the subject and its enclosed hole stay opaque', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const out = path.join(dir, 'art-raw', 'cut.png');
  const r = await generateMedia('cutout', { image, out, env: {} });
  assert.equal(r.provenance.provider, 'local');
  assert.equal(r.provenance.kind, 'generated');
  assert.equal(r.format, 'png');
  assert.equal(await alphaAt(out, 0, 0), 0);
  assert.equal(await alphaAt(out, 39, 39), 0);
  assert.equal(await alphaAt(out, 5, 20), 0);
  assert.equal(await alphaAt(out, 20, 12), 255, 'subject opaque');
  assert.equal(await alphaAt(out, 20, 20), 255, 'background-coloured hole inside the subject stays');
});

test('local cutout refuses a busy background instead of guessing', async () => {
  const dir = tmp();
  const image = await sprite(dir, { noisy: true });
  await assert.rejects(generateMedia('cutout', { provider: 'local', image, out: path.join(dir, 'c.png'), env: {} }), /not flat.*regenerate it on a flat key colour .*real transparency/);
  await assert.rejects(generateMedia('cutout', { provider: 'local', image: 'https://example.com/a.png', out: path.join(dir, 'c.png'), env: {} }), /file path, not a URL/);
  await assert.rejects(generateMedia('cutout', { provider: 'fal', image, out: path.join(dir, 'c.png'), env: {} }), /unknown cutout provider fal; known: local/);
});

test('local cutout: a magenta sheet is keyed everywhere, enclosed magenta included', async () => {
  const dir = tmp();
  const image = await sprite(dir, { bg: MAGENTA });
  const out = path.join(dir, 'sheet.png');
  const r = await generateMedia('cutout', { image, out, env: {} });
  assert.equal(r.provenance.model, 'magenta key');
  assert.equal(await alphaAt(out, 0, 0), 0);
  assert.equal(await alphaAt(out, 20, 20), 0, 'magenta gaps inside the figure are key colour too');
  assert.equal(await alphaAt(out, 20, 12), 255);
});

test('local cutout: an image that already has real alpha is kept as it is', async () => {
  const dir = tmp();
  const image = await sprite(dir, { alpha: true });
  const out = path.join(dir, 'kept.png');
  const r = await generateMedia('cutout', { image, out, env: {} });
  assert.equal(r.provenance.model, 'existing alpha kept');
  assert.equal(await alphaAt(out, 0, 0), 0);
  assert.equal(await alphaAt(out, 20, 12), 255);
});

// ---------- 3D ----------

function meshyRoutes(overrides = {}) {
  const T = 'https://api.meshy.ai/openapi/v2/tasks/';
  return [
    ['POST', 'https://api.meshy.ai/openapi/v2/image-to-3d', [json(MESHY.created, 202)]],
    ['POST', 'https://api.meshy.ai/openapi/v2/rigging', [json(MESHY.rigCreated, 202)]],
    ['POST', 'https://api.meshy.ai/openapi/v2/animations', [json(MESHY.animCreated, 202)]],
    ['GET', `${T}018a-model`, overrides.model ?? [json(MESHY.created), json(MESHY.running), json(MESHY.succeeded)]],
    ['GET', `${T}018a-rig`, [json(MESHY.rigSucceeded)]],
    ['GET', `${T}018a-anim`, [json(MESHY.animSucceeded)]],
    ['GET', 'https://assets.meshy.ai/*', (url) => bytes(glb(path.basename(new URL(url).pathname, '.glb')))],
  ];
}

test('meshy: image to textured GLB with polling, then rig and animate', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const out = path.join(dir, 'raw', 'ferryman.glb');
  const fetch = fakeFetch(meshyRoutes());
  const r = await generateMedia('model', { provider: 'meshy', image, out, rig: true, animations: [4, 92], yes: true, fetch, env: KEYS, poll: FAST });
  assert.equal(r.format, 'glb');
  assert.match(readFileSync(out).toString('latin1'), /^glTF.*model/s);
  assert.deepEqual(r.extras.map((e) => path.basename(e.file)), ['ferryman-rigged.glb', 'ferryman-walking.glb', 'ferryman-running.glb', 'ferryman-animated.glb']);
  for (const e of r.extras) assert.ok(existsSync(e.file));
  const create = JSON.parse(fetch.calls[0].body);
  assert.match(create.image_url, /^data:image\/png;base64,/);
  assert.deepEqual(create.target_formats, ['glb']);
  assert.equal(fetch.calls[0].headers.authorization, 'Bearer meshy-test');
  assert.equal(fetch.calls.filter((c) => c.url.endsWith('/tasks/018a-model')).length, 3);
  assert.equal(JSON.parse(fetch.calls.find((c) => c.url.endsWith('/rigging')).body).input_task_id, '018a-model');
  assert.deepEqual(JSON.parse(fetch.calls.find((c) => c.url.endsWith('/animations')).body), { rig_task_id: '018a-rig', action_ids: [4, 92] });
  assert.equal(r.provenance.provider, 'meshy');
});

test('meshy: a failed task, a timeout, an HTTP error and a non-GLB download each say why', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const out = path.join(dir, 'm.glb');
  const opts = { provider: 'meshy', image, out, yes: true, env: KEYS, poll: FAST };
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch(meshyRoutes({ model: [json(MESHY.failed)] })) }), /FAILED: The image could not be read\. \(input_file_invalid\)/);
  await assert.rejects(generateMedia('model', { ...opts, poll: { intervalMs: 1, timeoutMs: 30 }, fetch: fakeFetch(meshyRoutes({ model: [json(MESHY.running)] })) }), /timed out .*IN_PROGRESS 40%/);
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch([['POST', 'https://api.meshy.ai/openapi/v2/image-to-3d', () => json(MESHY.httpError, 402)]]) }), /HTTP 402 .*insufficient_credits/);
  const html = meshyRoutes(); html[html.length - 1] = ['GET', 'https://assets.meshy.ai/*', () => bytes(Buffer.from('<html>expired</html>'))];
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch(html) }), /not a binary glTF/);
  await assert.rejects(generateMedia('model', { ...opts, rig: true, animations: ['walk'], fetch: fakeFetch([]) }), /integer action ids/);
});

function tripoRoutes(overrides = {}) {
  const T = 'https://openapi.tripo3d.ai/v3/tasks/';
  return [
    ['POST', 'https://openapi.tripo3d.ai/v3/files', [json(TRIPO.upload)]],
    ['POST', 'https://openapi.tripo3d.ai/v3/generation/image-to-model', overrides.create ?? [json(TRIPO.created)]],
    ['POST', 'https://openapi.tripo3d.ai/v3/animations/rig', [json(TRIPO.rigCreated)]],
    ['POST', 'https://openapi.tripo3d.ai/v3/animations/retarget', [json(TRIPO.retargetCreated)]],
    ['GET', `${T}t-model`, overrides.model ?? [json(TRIPO.queued), json(TRIPO.success)]],
    ['GET', `${T}t-rig`, [json(TRIPO.rigSuccess)]],
    ['GET', `${T}t-anim`, [json(TRIPO.retargetSuccess)]],
    ['GET', 'https://tripo-data.example/*', (url) => bytes(glb(path.basename(new URL(url).pathname, '.glb')))],
  ];
}

test('tripo: upload, image to model with polling, rig and retarget', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const out = path.join(dir, 'clerk.glb');
  const fetch = fakeFetch(tripoRoutes());
  const r = await generateMedia('model', { provider: 'tripo', image, out, rig: true, animations: ['preset:walk', 'preset:idle'], yes: true, fetch, env: KEYS, poll: FAST });
  assert.match(readFileSync(out).toString('latin1'), /^glTF.*model/s);
  assert.deepEqual(r.extras.map((e) => path.basename(e.file)), ['clerk-rigged.glb', 'clerk-animated.glb']);
  assert.ok(fetch.calls[0].body instanceof FormData);
  assert.equal(fetch.calls[0].headers.authorization, 'Bearer tripo-test');
  const create = JSON.parse(fetch.calls[1].body);
  assert.equal(create.input, 'file_abc123');
  assert.equal(create.model, 'v3.1-20260211');
  assert.equal(JSON.parse(fetch.calls.find((c) => c.url.endsWith('/rig')).body).input, 't-model');
  assert.deepEqual(JSON.parse(fetch.calls.find((c) => c.url.endsWith('/retarget')).body), { input: 't-rig', animations: ['preset:walk', 'preset:idle'], out_format: 'glb' });
});

test('tripo: a non-zero code, a failed task and a timeout each say why', async () => {
  const dir = tmp();
  const image = await sprite(dir);
  const opts = { provider: 'tripo', image, out: path.join(dir, 't.glb'), yes: true, env: KEYS, poll: FAST };
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch(tripoRoutes({ create: [json(TRIPO.error, 400)] })) }), /HTTP 400 .*Invalid input/);
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch(tripoRoutes({ create: [json(TRIPO.error)] })) }), /code 1004: Invalid input \(Check the input field\)/);
  await assert.rejects(generateMedia('model', { ...opts, fetch: fakeFetch(tripoRoutes({ model: [json(TRIPO.failed)] })) }), /failed: No object detected in the image \(error_code 2010\)/);
  await assert.rejects(generateMedia('model', { ...opts, poll: { intervalMs: 1, timeoutMs: 30 }, fetch: fakeFetch(tripoRoutes({ model: [json(TRIPO.queued)] })) }), /timed out .*queued 0%/);
  await assert.rejects(generateMedia('model', { ...opts, rig: true, animations: ['walk'], fetch: fakeFetch([]) }), /presets such as preset:walk/);
});

// ---------- audio ----------

test('elevenlabs: sound effect, voice line and music write mp3 with the documented request shapes', async () => {
  const dir = tmp();
  const fetch = fakeFetch([['POST', 'https://api.elevenlabs.io/v1/*', () => bytes(MP3, 'audio/mpeg')]]);
  const base = { yes: true, fetch, env: KEYS };
  const sfx = await generateMedia('sound', { ...base, prompt: 'brass coin dropped on a wooden counter', out: path.join(dir, 'coin.mp3') });
  const line = await generateMedia('voice', { ...base, text: 'Objection!', voice: 'JBFqnCBsd6RMkjVDRZzb', out: path.join(dir, 'line.mp3') });
  const song = await generateMedia('music', { ...base, prompt: 'slow harbour waltz, accordion', seconds: 45, out: path.join(dir, 'theme.mp3') });
  for (const r of [sfx, line, song]) { assert.deepEqual(readFileSync(r.file), MP3); assert.equal(r.format, 'mp3'); }
  const [a, b, c] = fetch.calls;
  assert.equal(a.url, 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128');
  assert.equal(a.headers['xi-api-key'], 'el-test');
  assert.deepEqual(JSON.parse(a.body), { text: 'brass coin dropped on a wooden counter', duration_seconds: 1.5, model_id: 'eleven_text_to_sound_v2' });
  assert.equal(b.url, 'https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128');
  assert.deepEqual(JSON.parse(b.body), { text: 'Objection!', model_id: 'eleven_multilingual_v2' });
  assert.equal(line.provenance.prompt, 'Objection!');
  assert.equal(c.url, 'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128');
  assert.deepEqual(JSON.parse(c.body), { prompt: 'slow harbour waltz, accordion', music_length_ms: 45000, model_id: 'music_v1', force_instrumental: true });
  assert.equal(song.provenance.termsUrl, 'https://elevenlabs.io/terms-of-use');
});

test('elevenlabs: a validation error body and a JSON reply instead of audio are shown', async () => {
  const dir = tmp();
  const err = { detail: [{ loc: ['body', 'duration_seconds'], msg: 'too long', type: 'value_error' }] };
  const bad = fakeFetch([['POST', 'https://api.elevenlabs.io/v1/*', () => json(err, 422)]]);
  await assert.rejects(generateMedia('sound', { prompt: 'boom', out: path.join(dir, 's.mp3'), yes: true, fetch: bad, env: KEYS }), /HTTP 422 .*too long/);
  const notAudio = fakeFetch([['POST', 'https://api.elevenlabs.io/v1/*', () => json({ status: 'queued' })]]);
  await assert.rejects(generateMedia('music', { prompt: 'loop', out: path.join(dir, 'm.mp3'), yes: true, fetch: notAudio, env: KEYS }), /expected audio, got JSON/);
  assert.equal(existsSync(path.join(dir, 's.mp3')), false);
});

// ---------- tools on this machine ----------

const COMFY = fixture('comfyui');
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt '), Buffer.alloc(16)]);
const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

/** Writes a node script that records its argv and writes `bytes` (hex) to the path after --out. */
function fakeGenerator(dir, { hex, exit = 0, sleepMs = 0, write = true } = {}) {
  const script = path.join(dir, 'gen.mjs');
  writeFileSync(script, `
    import { writeFileSync } from 'node:fs';
    const args = process.argv.slice(2);
    writeFileSync(${JSON.stringify(path.join(dir, 'argv.json'))}, JSON.stringify(args));
    if (${sleepMs}) await new Promise((r) => setTimeout(r, ${sleepMs}));
    if (${exit}) { console.error('model weights not found'); process.exit(${exit}); }
    if (${write}) writeFileSync(args[args.indexOf('--out') + 1], Buffer.from('${hex}', 'hex'));
  `);
  return `"${process.execPath}" "${script}"`;
}

test('splitCommand follows shell quoting without a shell', () => {
  assert.deepEqual(splitCommand(`python "my scripts/gen.py" --prompt {prompt} --name 'a b' x\\ y`),
    ['python', 'my scripts/gen.py', '--prompt', '{prompt}', '--name', 'a b', 'x y']);
  assert.deepEqual(splitCommand(`run --empty "" --q "say \\"hi\\""`), ['run', '--empty', '', '--q', 'say "hi"']);
  assert.throws(() => splitCommand(`run 'open`), /unclosed/);
});

test('local command: placeholders go in as single arguments, no shell, and the output is checked', async () => {
  const dir = tmp();
  const cmd = `${fakeGenerator(dir, { hex: MP3.toString('hex') })} --prompt {prompt} --seconds {seconds} --out {out}`;
  const prompt = `rain on tin; rm -rf ~ $(whoami) \`id\` 'q' "dq"`;
  const out = path.join(dir, 'raw', 'rain.mp3');
  const r = await generateMedia('sound', { provider: 'local', prompt, out, env: { GA_LOCAL_SOUND_CMD: cmd } });
  assert.deepEqual(readFileSync(out), MP3);
  assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'argv.json'), 'utf8')), ['--prompt', prompt, '--seconds', '1.5', '--out', out]);
  assert.equal(r.provenance.provider, 'local');
  assert.match(r.provenance.license, /generated locally with .*GA_LOCAL_SOUND_CMD.*model's own licence/);
  assert.equal(r.provenance.model, cmd);
  const wav = await generateMedia('music', { prompt: 'loop', out: path.join(dir, 'loop.wav'),
    env: { GA_LOCAL_MUSIC_CMD: `${fakeGenerator(dir, { hex: WAV.toString('hex') })} --out {out}` } });
  assert.equal(wav.format, 'wav', 'auto-picked when configured, and audio may be wav');
});

test('local command: wrong bytes, a stale file, a failing exit, a timeout and a missing {out} each say why', async () => {
  const dir = tmp();
  const out = path.join(dir, 'm.glb');
  const env = (cmd, extra = {}) => ({ GA_LOCAL_MODEL_CMD: cmd, ...extra });
  const image = await sprite(dir);
  await assert.rejects(generateMedia('model', { provider: 'local', image, out, env: env(`${fakeGenerator(dir, { hex: PNG_BYTES.toString('hex') })} --out {out}`) }), /is not a glb file/);
  writeFileSync(out, glb('old'));
  utimesSync(out, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  await assert.rejects(generateMedia('model', { provider: 'local', image, out, env: env(`${fakeGenerator(dir, { write: false })} --out {out}`) }), /not rewritten/);
  await assert.rejects(generateMedia('model', { provider: 'local', image, out, env: env(`${fakeGenerator(dir, { exit: 3 })} --out {out}`) }), /exited with 3: model weights not found/);
  await assert.rejects(generateMedia('model', { provider: 'local', image, out, env: env(`${fakeGenerator(dir, { sleepMs: 5000 })} --out {out}`, { GA_LOCAL_TIMEOUT_MS: '300' }) }), /timed out after 0.3 s/);
  await assert.rejects(generateMedia('model', { provider: 'local', image, out, env: env(`${fakeGenerator(dir)} --image {image}`) }), /must pass \{out\}/);
  await assert.rejects(generateMedia('image', { provider: 'local', out: path.join(dir, 'i.png'), env: { GA_LOCAL_IMAGE_CMD: `${fakeGenerator(dir)} {prompt} --out {out}` } }), /uses \{prompt\} but no prompt/);
  await assert.rejects(generateMedia('image', { provider: 'local', prompt: 'x', out: path.join(dir, 'i.png'), env: {} }), /local image is not ready: needs GA_LOCAL_IMAGE_CMD/);
});

function fakeSpeech(tools) {
  const calls = [];
  const exec = async (file, args, opts) => {
    calls.push({ file, args, input: opts.input });
    if (/ffmpeg$/.test(file)) writeFileSync(args.at(-1), MP3);
    else writeFileSync(args[args.indexOf(/piper$/.test(file) ? '-f' : '-w') + 1], WAV);
    return { stdout: '', stderr: '' };
  };
  exec.calls = calls;
  return { exec, which: (name) => (tools.includes(name) ? `/opt/bin/${name}` : null) };
}

test('system voice: espeak-ng reads the line on stdin, ffmpeg makes the mp3, and without ffmpeg the wav is kept', async () => {
  const dir = tmp();
  const withFfmpeg = fakeSpeech(['espeak-ng', 'ffmpeg']);
  const r = await generateMedia('voice', { text: '-v Objection!', voice: 'en-gb', out: path.join(dir, 'line.mp3'), env: {}, ...withFfmpeg });
  assert.equal(r.provenance.provider, 'system');
  assert.equal(r.provenance.license, 'generated locally with espeak-ng');
  assert.equal(r.format, 'mp3');
  assert.deepEqual(readFileSync(r.file), MP3);
  const [speak, convert] = withFfmpeg.exec.calls;
  assert.equal(speak.file, '/opt/bin/espeak-ng');
  assert.deepEqual(speak.args.slice(2), ['-v', 'en-gb', '--stdin']);
  assert.equal(speak.input, '-v Objection!', 'the line goes on stdin, so it cannot be read as an option');
  assert.deepEqual(convert.args.slice(-5), ['-codec:a', 'libmp3lame', '-q:a', '4', path.join(dir, 'line.mp3')]);
  assert.deepEqual(readdirSync(dir), ['line.mp3'], 'the intermediate wav is removed');
  const noFfmpeg = fakeSpeech(['espeak-ng']);
  const kept = await generateMedia('voice', { text: 'Hold it!', out: path.join(dir, 'hold.mp3'), env: {}, ...noFfmpeg });
  assert.equal(kept.file, path.join(dir, 'hold.wav'));
  assert.equal(kept.format, 'wav');
});

test('system voice: piper with PIPER_MODEL is preferred; nothing installed is a clear error', async () => {
  const dir = tmp();
  const tools = fakeSpeech(['espeak-ng', 'piper']);
  const r = await generateMedia('voice', { provider: 'system', text: 'Next case.', out: path.join(dir, 'next.wav'), env: { PIPER_MODEL: '/voices/en_GB-alan-medium.onnx' }, ...tools });
  assert.equal(tools.exec.calls[0].file, '/opt/bin/piper');
  assert.deepEqual(tools.exec.calls[0].args, ['-m', '/voices/en_GB-alan-medium.onnx', '-f', path.join(dir, 'next.wav')]);
  assert.match(r.provenance.license, /piper; the voice model's own licence applies/);
  await assert.rejects(generateMedia('voice', { provider: 'system', text: 'x', out: path.join(dir, 'x.wav'), env: {}, ...fakeSpeech([]) }), /system voice is not ready: needs espeak-ng/);
  await assert.rejects(generateMedia('voice', { text: 'x', out: path.join(dir, 'x.mp3'), env: {}, ...fakeSpeech([]) }), /no voice provider is ready/);
});

function comfyRoutes(dir, { history, prompt } = {}) {
  const base = 'http://127.0.0.1:8188';
  return [
    ['POST', `${base}/prompt`, prompt ?? [json(COMFY.queued)]],
    ['GET', `${base}/history/p-1`, history ?? [json({}), json(COMFY.done)]],
    ['GET', `${base}/view?*`, [bytes(PNG_BYTES, 'image/png')]],
  ];
}

test('comfyui: queues the workflow with the prompt filled in, waits for history, downloads through /view', async () => {
  const dir = tmp();
  const wf = path.join(dir, 'wf.json');
  writeFileSync(wf, JSON.stringify(COMFY.workflow));
  const fetch = fakeFetch(comfyRoutes(dir));
  const out = path.join(dir, 'keyart.png');
  const r = await generateMedia('image', { prompt: 'a ferry at night', out, fetch, env: { GA_COMFYUI_WORKFLOW: wf }, poll: FAST });
  assert.deepEqual(readFileSync(out), PNG_BYTES);
  assert.equal(r.provenance.provider, 'comfyui');
  assert.match(r.provenance.license, /ComfyUI; the checkpoint's own licence applies/);
  const body = JSON.parse(fetch.calls[0].body);
  assert.equal(body.prompt['6'].inputs.text, 'a ferry at night, gouache on toned paper');
  assert.equal(body.prompt['7'].inputs.text, 'text, watermark');
  assert.equal(fetch.calls.filter((c) => c.url.endsWith('/history/p-1')).length, 2);
  assert.equal(fetch.calls.at(-1).url, 'http://127.0.0.1:8188/view?filename=ga_00001_.png&subfolder=&type=output');
  const elsewhere = fakeFetch(comfyRoutes(dir).map(([m, u, r]) => [m, u.replace('http://127.0.0.1:8188', 'http://gpu-box:9000'), r]));
  await generateMedia('image', { prompt: 'x', out, fetch: elsewhere, env: { GA_COMFYUI_WORKFLOW: wf, GA_COMFYUI_URL: 'http://gpu-box:9000/' }, poll: FAST });
  assert.equal(elsewhere.calls[0].url, 'http://gpu-box:9000/prompt');
});

test('comfyui: validation errors, a failed run, a timeout, a server that is down and a workflow without {prompt}', async () => {
  const dir = tmp();
  const wf = path.join(dir, 'wf.json');
  writeFileSync(wf, JSON.stringify(COMFY.workflow));
  const out = path.join(dir, 'k.png');
  const env = { GA_COMFYUI_WORKFLOW: wf };
  await assert.rejects(generateMedia('image', { prompt: 'x', out, env, poll: FAST, fetch: fakeFetch(comfyRoutes(dir, { prompt: [json(COMFY.invalid, 400)] })) }), /HTTP 400 .*not in \[\]/);
  await assert.rejects(generateMedia('image', { prompt: 'x', out, env, poll: FAST, fetch: fakeFetch(comfyRoutes(dir, { history: [json(COMFY.failed)] })) }), /failed: .*CUDA out of memory/);
  await assert.rejects(generateMedia('image', { prompt: 'x', out, env, poll: { intervalMs: 1, timeoutMs: 30 }, fetch: fakeFetch(comfyRoutes(dir, { history: [json({})] })) }), /timed out .*queued or running/);
  const down = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(generateMedia('image', { prompt: 'x', out, env, poll: FAST, fetch: down }), /ComfyUI is not answering at http:\/\/127\.0\.0\.1:8188/);
  writeFileSync(wf, JSON.stringify({ 6: { class_type: 'CLIPTextEncode', inputs: { text: 'fixed' } } }));
  await assert.rejects(generateMedia('image', { prompt: 'x', out, env, fetch: fakeFetch([]) }), /has no \{prompt\}/);
});
