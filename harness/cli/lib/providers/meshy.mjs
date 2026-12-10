// Meshy mesh provider for `ga assets gen --provider meshy`: one prompt or one image becomes one
// textured GLB. It calls Meshy API v2 with the person's own MESHY_API_KEY and never stores the key.
// API reference: https://docs.meshy.ai/en/api/v2/text-to-3d, /v2/image-to-3d and /v2/tasks.
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { FILE_LIMIT, glbSummary } from './media.mjs';

export const MESHY_API_BASE = 'https://api.meshy.ai';
export const MESHY_TERMS_URL = 'https://www.meshy.ai/terms-of-use';
export const MESHY_PROMPT_LIMIT = 800;
// Remeshed models accept 100 to 300,000 faces. 30,000 is Meshy's remesh default and keeps a
// generated prop within a browser game's budget; pass --param polycount=N to change it.
export const MESHY_DEFAULT_POLYCOUNT = 30000;
const IMAGE_LIMIT = 20 * 1024 * 1024;
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const FINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELED']);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Read a local JPG, PNG or WebP reference as the data URI that image-to-3d accepts. */
export function meshyImageDataUri(file) {
  const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error(`Meshy image-to-3d takes a PNG, JPG or WebP image: ${file}`);
  const info = statSync(file, { throwIfNoEntry: false });
  if (!info?.isFile() || !info.size) throw new Error(`expected a nonempty image file: ${file}`);
  if (info.size > IMAGE_LIMIT) throw new Error(`Meshy accepts reference images up to 20 MB: ${file}`);
  return `data:${type};base64,${readFileSync(file).toString('base64')}`;
}

/** The create request for one textured GLB. Exported for tests. */
export function meshyTaskRequest({ prompt, image, texturePrompt, textureImage, model = 'latest', textureModel = 'meshy-7',
  polycount = MESHY_DEFAULT_POLYCOUNT }) {
  const faces = Number(polycount);
  if (!Number.isInteger(faces) || faces < 100 || faces > 300000) {
    throw new Error('meshy parameter polycount is a whole number from 100 to 300000');
  }
  const text = image ? texturePrompt : prompt;
  if (typeof text === 'string' && text.length > MESHY_PROMPT_LIMIT) {
    throw new Error(`Meshy takes ${image ? 'a texture prompt' : 'a prompt'} of up to ${MESHY_PROMPT_LIMIT} characters; ` +
      `this one has ${text.length}, including any style text copied from --derived-from`);
  }
  const common = {
    ai_model: model,
    should_texture: true,
    texture_model: textureModel,
    should_remesh: true,
    target_polycount: faces,
    target_formats: ['glb'],
  };
  if (image) {
    return { path: '/openapi/v2/image-to-3d',
      body: { image_url: image, ...common, ...(texturePrompt ? { texture_prompt: texturePrompt } : {}) } };
  }
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Meshy text-to-3d needs --prompt');
  // A reference image guides the texture; Meshy takes it or a texture prompt, not both.
  return { path: '/openapi/v2/text-to-3d',
    body: { prompt, ...common, ...(textureImage ? { texture_image_url: textureImage } : {}) } };
}

// v2 request errors are { type, code, message, doc_url }.
export function meshyErrorMessage(status, data = {}) {
  const code = typeof data?.code === 'string' ? data.code : '';
  const message = typeof data?.message === 'string' ? data.message.slice(0, 300) : '';
  const what = `Meshy returned HTTP ${status}${code ? ` ${code}` : ''}${message ? `: ${message}` : ''}`;
  if (status === 401) return `${what}. Check MESHY_API_KEY.`;
  if (status === 402) return `${what}. Check the Meshy account's credits and plan.`;
  if (status === 429) return `${what}. Wait for a running Meshy task to finish or the rate limit to reset.`;
  return what;
}

async function meshyJson(fetchImpl, key, route, init = {}) {
  const res = await fetchImpl(`${MESHY_API_BASE}${route}`, {
    ...init,
    headers: { authorization: `Bearer ${key}`, accept: 'application/json', ...init.headers },
  });
  const raw = await res.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 300) }; }
  if (!res.ok) throw Object.assign(new Error(meshyErrorMessage(res.status, data)), { status: res.status });
  return { data, retryAfter: res.headers.get('retry-after') };
}

// Retry-After is a hint in seconds; Meshy says to wait 5 seconds when it is missing.
function pollDelay(header) {
  const seconds = header === null || header === undefined || header === '' ? 5 : Number(header);
  return Number.isFinite(seconds) ? Math.min(Math.max(seconds, 0), 30) * 1000 : 5000;
}

/**
 * Create one Meshy task, follow it on the Tasks route until it ends, then download its GLB.
 * Returns the GLB bytes and the task details worth keeping in provenance.
 */
export async function meshyGenerate(request, {
  key = process.env.MESHY_API_KEY, fetchImpl = globalThis.fetch, sleep = wait, timeoutMs = 20 * 60 * 1000,
  now = Date.now, log = () => {},
} = {}) {
  if (!key?.trim()) throw new Error('MESHY_API_KEY is not set: generation needs the person\'s own key');
  const { path: route, body } = meshyTaskRequest(request);
  const created = await meshyJson(fetchImpl, key, route, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const id = typeof created.data.id === 'string' ? created.data.id : created.data.result;
  if (typeof id !== 'string' || !id) throw new Error('Meshy did not return a task id');
  log(`Meshy task ${id} created`);
  const deadline = now() + timeoutMs;
  let task = created.data;
  let delay = pollDelay(created.retryAfter);
  let networkErrors = 0;
  let reported = '';
  while (!FINAL.has(task.status)) {
    if (now() + delay > deadline) {
      throw new Error(`Meshy task ${id} did not finish within ${Math.round(timeoutMs / 60000)} min; ` +
        `it keeps running, so read it later at ${MESHY_API_BASE}/openapi/v2/tasks/${id}`);
    }
    await sleep(delay);
    try {
      const read = await meshyJson(fetchImpl, key, `/openapi/v2/tasks/${encodeURIComponent(id)}`);
      task = read.data;
      delay = pollDelay(read.retryAfter);
      networkErrors = 0;
      const state = `${task.status} ${task.progress ?? 0}%`;
      if (!FINAL.has(task.status) && state !== reported) log(`Meshy task ${id} ${(reported = state)}`);
    } catch (error) {
      // A dropped connection, a rate limit or a server error while waiting does not end the task.
      const transient = !error.status || error.status === 429 || error.status >= 500;
      if (!transient || ++networkErrors > 3) throw new Error(`${error.message} (Meshy task ${id})`);
      delay = error.status === 429 ? 10000 : 5000;
    }
  }
  if (task.status !== 'SUCCEEDED') {
    throw new Error(`Meshy task ${id} ${task.status.toLowerCase()}: ${task.task_error?.message || 'no reason given'}`);
  }
  const url = task.output?.model_urls?.glb;
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error(`Meshy task ${id} returned no GLB link`);
  // From here the task is paid for: every error names it, so its result can be fetched again
  // from the Tasks route instead of paying for a new one.
  const later = `read it again at ${MESHY_API_BASE}/openapi/v2/tasks/${id} before it expires`;
  let glb, summary;
  try {
    // The signed download link carries its own authorization; the API key stays on api.meshy.ai.
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`the GLB download returned HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > FILE_LIMIT) throw new Error('the GLB is larger than 64 MiB');
    glb = Buffer.from(await res.arrayBuffer());
    if (glb.length > FILE_LIMIT) throw new Error('the GLB is larger than 64 MiB');
    summary = glbSummary(glb);
  } catch (error) {
    throw new Error(`Meshy task ${id} succeeded but ${error.message}; ${later}`);
  }
  return { body: glb, summary, taskId: id, model: body.ai_model, textureModel: body.texture_model,
    polycount: body.target_polycount, credits: task.consumed_credits };
}

export default {
  id: 'meshy',
  name: 'Meshy',
  media: 'mesh',
  env: 'MESHY_API_KEY',
  keyUrl: 'https://www.meshy.ai/settings/api',
  termsUrl: MESHY_TERMS_URL,
  inputs: ['prompt', 'image'],
  params: {
    model: { type: 'string', default: 'latest', help: 'Meshy ai_model' },
    'texture-model': { type: 'string', default: 'meshy-7', help: 'Meshy texture_model' },
    polycount: { type: 'integer', min: 100, max: 300000, default: MESHY_DEFAULT_POLYCOUNT, help: 'faces after remeshing' },
  },
  async generate({ prompt, reference, style, params, key, fetch, log }) {
    const common = { model: params.model, textureModel: params['texture-model'], polycount: params.polycount };
    // Meshy prompts stop at 800 characters, too short to repeat the hero's prompt, so the hero
    // image guides the texture of a text-to-3d model instead. Image to 3D takes its look from the image.
    const heroImage = !reference && style?.image ? style : null;
    const r = await meshyGenerate(reference
      ? { image: meshyImageDataUri(reference.file), texturePrompt: prompt, ...common }
      : { prompt, textureImage: heroImage && meshyImageDataUri(heroImage.image), ...common }, { key, fetchImpl: fetch, log });
    return {
      body: r.body,
      prompt: reference ? `Image to 3D from ${reference.label}${prompt ? `. Texture: ${prompt}` : ''}`
        : `${prompt}${heroImage ? `. Texture guided by ${heroImage.path}` : ''}`,
      provenance: { model: r.model, textureModel: r.textureModel, taskId: r.taskId },
      summary: `${r.credits !== undefined ? `${r.credits} credits, ` : ''}task ${r.taskId}`,
    };
  },
};
