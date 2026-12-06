const counts = { play: 'plays', download: 'downloads', 'agent-run': 'agentRuns' };
const empty = () => ({ plays: 0, downloads: 0, agentRuns: 0 });
const id = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const prefix = 'event:';
const maxBody = 1024;
const encoder = new TextEncoder();

async function eventBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(maxBody);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size)));
      if (size + value.length > maxBody) {
        void reader.cancel().catch(() => {});
        return null;
      }
      buffer.set(value, size);
      size += value.length;
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function valid(event) {
  return event && typeof event.game === 'string' && id.test(event.game) &&
    typeof event.kind === 'string' && Object.hasOwn(counts, event.kind) &&
    Object.keys(event).every((key) => key === 'game' || key === 'kind' || key === 'caller') &&
    (event.kind === 'agent-run' ? ['human', 'agent'].includes(event.caller) : !Object.hasOwn(event, 'caller'));
}

async function eventKey(secret, day, ip, { game, kind }) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  // Date and event scope are included in the HMAC to avoid linking an address across days or games.
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([day, game, kind, ip])));
  const hash = Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${prefix}${game}:${kind}:${hash}`;
}

async function readStats(kv, games) {
  const totals = empty();
  const byGame = new Map(games.map(({ id }) => [id, empty()]));
  let cursor;
  for (;;) {
    const page = await kv.list({ prefix, cursor });
    for (const { name } of page.keys) {
      const [, game, kind] = name.split(':');
      const field = counts[kind];
      const row = byGame.get(game);
      if (!field || !row) continue;
      totals[field]++;
      row[field]++;
    }
    if (page.list_complete) return { totals, games: Object.fromEntries(byGame) };
    cursor = page.cursor;
  }
}

async function readCatalog(url, fetchCatalog) {
  if (!url || new URL(url).protocol !== 'https:') throw new Error('CATALOG_URL must be HTTPS');
  const response = await fetchCatalog(url, {
    redirect: 'error', signal: AbortSignal.timeout(2000), cf: { cacheTtl: 60 },
  });
  if (!response.ok) throw new Error('Catalog unavailable');
  const { games } = await response.json();
  if (!Array.isArray(games) || !games.every((game) => typeof game?.id === 'string' && id.test(game.id))) {
    throw new Error('Invalid catalog');
  }
  return games;
}

export async function handleRequest(request, env, { fetchCatalog = fetch, now = () => new Date() } = {}) {
  const origin = request.headers.get('Origin');
  const allowed = (env.HUB_ORIGINS || '').split(',').map((value) => value.trim());
  const cors = { Vary: 'Origin' };
  if (origin !== null) {
    if (origin === 'null' || !allowed.includes(origin)) return new Response(null, { status: 403, headers: cors });
    cors['Access-Control-Allow-Origin'] = origin;
  }
  const route = new URL(request.url).pathname;
  const method = route === '/event' ? 'POST' : route === '/stats' ? 'GET' : null;
  const reply = (status, headers) => new Response(null, { status, headers: { ...cors, ...headers } });
  if (!method) return reply(404);
  if (request.method === 'OPTIONS') {
    if (!origin || request.headers.get('Access-Control-Request-Method') !== method) return reply(405, { Allow: method });
    return reply(204, {
      'Access-Control-Allow-Methods': method,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
    });
  }
  if (request.method !== method) return reply(405, { Allow: method });

  try {
    if (method === 'GET') {
      const games = await readCatalog(env.CATALOG_URL, fetchCatalog);
      return Response.json(await readStats(env.STATS, games), { headers: { ...cors, 'Cache-Control': 'public, max-age=60' } });
    }
    const event = await eventBody(request);
    const ip = request.headers.get('CF-Connecting-IP');
    if (!valid(event) || !ip) return reply(400);
    if (!env.IP_HASH_SECRET || env.IP_HASH_SECRET.length < 32) return reply(503);
    const games = await readCatalog(env.CATALOG_URL, fetchCatalog);
    if (!games.some(({ id }) => id === event.game)) return reply(400);
    const day = now().toISOString().slice(0, 10);
    const key = await eventKey(env.IP_HASH_SECRET, day, ip, event);
    // Identical events converge on the same KV record even if they arrive at different edges.
    if (await env.STATS.get(key) === null) await env.STATS.put(key, '');
    return reply(204);
  } catch {
    return reply(503);
  }
}

export default { fetch: (request, env) => handleRequest(request, env) };
