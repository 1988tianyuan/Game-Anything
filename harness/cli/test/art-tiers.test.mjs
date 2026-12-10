import test from 'node:test';
import assert from 'node:assert/strict';
import { GPU_MIN_GB, detectTier } from '../lib/art-tiers.mjs';

const GB = 1024 ** 3;

/** Probes for a machine: which tools exist, what answers on the network, what nvidia-smi prints. */
function machine({ tools = [], online = false, comfy = false, smi = null, platform = 'linux', arch = 'x64', memGB = 16 } = {}) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    requests.push({ url: String(url), method: init.method ?? 'GET', timed: Boolean(init.signal) });
    if (String(url).endsWith('/system_stats')) {
      if (!comfy) throw new TypeError('fetch failed');
      return new Response('{}', { status: 200 });
    }
    if (!online) throw new TypeError('fetch failed');
    return new Response(null, { status: 200 });
  };
  const all = smi ? [...tools, 'nvidia-smi'] : tools;
  const which = (name) => (all.includes(name) ? `/usr/bin/${name}` : null);
  const exec = async (file, args) => {
    assert.equal(file, '/usr/bin/nvidia-smi');
    assert.deepEqual(args, ['--query-gpu=name,memory.total', '--format=csv,noheader']);
    return { stdout: smi, stderr: '' };
  };
  return { requests, probes: { fetch, which, exec, platform, arch, totalmem: () => memGB * GB } };
}

const best = (r) => Object.fromEntries(Object.entries(r.perMedia).map(([k, v]) => [k, v.best.option]));

test('T0: a laptop with nothing still has a way to make every kind', async () => {
  const m = machine();
  const r = await detectTier({}, m.probes);
  assert.equal(r.tier, 'T0');
  assert.deepEqual(r.tiers, ['T0']);
  assert.equal(r.facts.network, false);
  assert.equal(r.facts.gpu, null);
  assert.deepEqual(best(r), { image: 'code', cutout: 'local', texture: 'procedural', model: 'code', sound: 'code', music: 'code', voice: 'captions' });
  for (const kind of Object.values(r.perMedia)) for (const alt of kind.alternatives) assert.ok(alt.how, 'every alternative says how to enable it');
  const head = m.requests.find((q) => q.url === 'https://api.openverse.org/');
  assert.deepEqual(head, { url: 'https://api.openverse.org/', method: 'HEAD', timed: true });
});

test('T0 with offline speech: espeak-ng gives voice lines without a network', async () => {
  const r = await detectTier({}, machine({ tools: ['espeak-ng', 'ffmpeg'] }).probes);
  assert.equal(r.tier, 'T0');
  assert.equal(r.perMedia.voice.best.option, 'system');
  assert.equal(r.facts.clis['espeak-ng'], '/usr/bin/espeak-ng');
});

test('T1: with the internet, open-licence search comes before code', async () => {
  const r = await detectTier({}, machine({ online: true }).probes);
  assert.equal(r.tier, 'T1');
  assert.deepEqual(best(r), { image: 'openverse', cutout: 'local', texture: 'polyhaven', model: 'polyhaven', sound: 'openverse', music: 'openverse', voice: 'captions' });
  const withFreesound = await detectTier({ FREESOUND_API_KEY: 'k' }, machine({ online: true }).probes);
  assert.equal(withFreesound.perMedia.sound.best.option, 'freesound');
  assert.equal(withFreesound.tier, 'T1', 'a free search key is not a paid tier');
});

test('T2: a strong GPU counts, a small one does not; the threshold is both-sided', async () => {
  const big = await detectTier({}, machine({ online: true, smi: 'NVIDIA GeForce RTX 3060, 12288 MiB\nNVIDIA T400, 2048 MiB\n' }).probes);
  assert.equal(big.tier, 'T2');
  assert.deepEqual(big.facts.gpu, { vendor: 'nvidia', name: 'NVIDIA GeForce RTX 3060', memoryGB: 12, count: 2 });
  const edge = await detectTier({}, machine({ smi: `NVIDIA X, ${GPU_MIN_GB.nvidia * 1024} MiB` }).probes);
  assert.equal(edge.tier, 'T2');
  const small = await detectTier({}, machine({ online: true, smi: 'NVIDIA GeForce GTX 1660, 6144 MiB' }).probes);
  assert.equal(small.tier, 'T1');
  const mac = await detectTier({}, machine({ platform: 'darwin', arch: 'arm64', memGB: 32 }).probes);
  assert.equal(mac.tier, 'T2');
  assert.equal(mac.facts.gpu.vendor, 'apple');
  const smallMac = await detectTier({}, machine({ platform: 'darwin', arch: 'arm64', memGB: 8 }).probes);
  assert.equal(smallMac.tier, 'T0');
  const intelMac = await detectTier({}, machine({ platform: 'darwin', arch: 'x64', memGB: 64 }).probes);
  assert.equal(intelMac.facts.gpu, null);
});

test('T2: a running ComfyUI with a workflow and configured commands become the best local paths', async () => {
  const env = { GA_COMFYUI_WORKFLOW: '/w.json', GA_LOCAL_MODEL_CMD: 'trellis {image} {out}', GA_LOCAL_VOICE_CMD: 'kokoro {text} {out}' };
  const r = await detectTier(env, machine({ online: true, comfy: true }).probes);
  assert.equal(r.tier, 'T2');
  assert.deepEqual(r.facts.servers.comfyui, { url: 'http://127.0.0.1:8188', up: true });
  assert.equal(r.perMedia.image.best.option, 'comfyui');
  assert.equal(r.perMedia.model.best.option, 'local');
  assert.equal(r.perMedia.voice.best.option, 'local');
  const down = await detectTier({ GA_COMFYUI_WORKFLOW: '/w.json' }, machine({ online: true }).probes);
  assert.equal(down.perMedia.image.best.option, 'openverse', 'a workflow without a running server is not ready');
  assert.match(down.perMedia.image.alternatives.find((a) => a.option === 'comfyui').how, /start ComfyUI/);
});

test('T3: paid keys win, and only whether a key is set is reported, never its value', async () => {
  const env = { MESHY_API_KEY: 'msy-secret-1', ELEVENLABS_API_KEY: 'el-secret-2', OPENAI_API_KEY: 'sk-secret-3' };
  const r = await detectTier(env, machine({ online: true }).probes);
  assert.equal(r.tier, 'T3');
  assert.deepEqual(r.tiers, ['T0', 'T1', 'T3']);
  assert.deepEqual(r.facts.keys, { ELEVENLABS_API_KEY: true, MESHY_API_KEY: true, OPENAI_API_KEY: true, TRIPO_API_KEY: false });
  assert.deepEqual(best(r), { image: 'openai', cutout: 'local', texture: 'polyhaven', model: 'meshy', sound: 'elevenlabs', music: 'elevenlabs', voice: 'elevenlabs' });
  assert.doesNotMatch(JSON.stringify(r), /secret/);
});
