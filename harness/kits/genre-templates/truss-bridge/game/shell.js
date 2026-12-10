// Shared template shell adapted to a worksite with a per-action daylight clock.
import { beginTest, geometry, paint } from './scene.js';
import { playCue } from './sound.js';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'stats', 'news', 'end', 'restart', 'locale', 'sound']
  .map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { MATERIALS, SITES } = kernel.def.lib;
const { tutorial, art, pack } = presentation;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dictionary = {};
const roles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
const tokens = getComputedStyle(document.documentElement);
const p = Object.fromEntries(roles.map((key) => [key, tokens.getPropertyValue('--ga-' + key).trim()]));
const wave = pack === 'monochrome-dither' ? 'square' : 'triangle';
const clone = (value) => JSON.parse(JSON.stringify(value));
const cost = (mat) => (mat ? MATERIALS[mat].cost : 0);
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let layout;
let dirty = true;
let effect = null;
let edit = null;
let guide;
let pendingGuide;
let guideStep = 0;
let guideAbandoned = false;
let previousSite;
let previousTest;
let lastFocus;
let interacted = false;
let motionOrigin = window.GAPlayTime();
// The crew lead answers every move; the witness below reports what was painted in the last frame.
let reaction = null;
let revision = 0;
let crew = null;

window.__GA__ = G;
window.__GA_READY__ = false;
window.__GA_LIFE__ = () => crew && { actors: [{
  id: crew.id, role: 'npc', x: crew.bounds.x + crew.bounds.width / 2, y: crew.bounds.y, height: crew.bounds.height,
  revision, state: crew.state, action: reaction?.action ?? null,
}] };
window.__GA_ART_STAGE__ = () => ({ scene: currentSite ?? 'worksite', subjects: crew ? [{
  id: crew.id, kind: crew.kind, layer: canvas, bounds: crew.bounds, face: crew.face, height: crew.height,
  root: crew.root, contact: crew.contact,
}] : [] });
const t = (key, data = {}) => dictionary[lang][key].replace(/\{(\w+)\}/g, (_, name) => data[name] ?? '');
const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const wallTime = () => (window.GAPlayTime() - motionOrigin) / 1000;
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);

function node(parent, tag, cls, copy) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (copy) el.textContent = copy;
  parent.append(el);
  return el;
}
function actionButton(parent, { id, name, cls, legal, label, selected = false, primary = false }) {
  const el = node(parent, 'button', cls === 'member' ? cls : 'ga-button ' + cls, name);
  el.type = 'button';
  if (label) el.setAttribute('aria-label', label);
  if (primary) el.dataset.primary = '';
  if (!legal && selected) el.setAttribute('aria-disabled', 'true');
  else if (!legal) el.disabled = true;
  else {
    el.dataset.gaAction = id;
    el.dataset.gaWorldObject = id;
    if (id !== 'test') el.setAttribute('aria-describedby', 'step-cost');
    el.onclick = () => act(id);
  }
  if (cls === 'tool') el.setAttribute('aria-pressed', String(selected));
  return el;
}
function act(id) {
  if (effect || G.status() !== 'playing') return;
  const focus = document.activeElement;
  lastFocus = focus?.matches(':focus-visible') && focus.dataset.gaAction === id ? id : undefined;
  interacted = true;
  if (!G.step(id)) return;
  if (sound && !effect) cue();
  draw();
}
function cue() {
  const event = kernel.S.events[0];
  const kind = G.status() === 'won' ? 'won' : event?.kind === 'collapse' ? 'miss' : 'good';
  playCue(kind, wave);
}
function size() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(3, devicePixelRatio || 1);
  if (layout?.w === w && layout?.h === h && layout?.dpr === dpr) return;
  const mode = w < 680 ? 'phone' : h < 560 ? 'short' : 'desk';
  layout = { w, h, dpr, mode };
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  document.documentElement.dataset.layout = mode;
  dirty = true;
}
function stat(copy, opts = {}) {
  const el = node(ui.stats, 'span', 'measure', copy);
  if (opts.meter) Object.assign(el.dataset, opts.meter);
  return el;
}
function info(text, cls, x, y) {
  const el = node(ui.scenery, 'div', 'annotation ' + cls, text);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  return el;
}

// What a move does to the stock meter. At the last move of the day the cart rolls straight after it,
// so the honest preview names both endings: the spend if the span fails, or the next span's stock if it holds.
// The preview never reveals which one the build will get.
function nextSpanStock(S) {
  if (S.siteIndex + 1 >= S.spec.sites.length) return null;
  const trial = clone(S);
  trial.site.mats = trial.site.plan.slice();
  kernel.def.apply(trial, { id: 'test' });
  return trial.siteIndex === S.siteIndex + 1 ? trial.site.budget - S.site.budget : null;
}
function stockOutcomes(S, action, spend, nextSpan) {
  if (nextSpan === undefined) return [spend];
  const trial = clone(S);
  kernel.def.apply(trial, action);
  const actual = trial.siteIndex === S.siteIndex ? trial.site.budget - S.site.budget
    : trial.outcome === 'playing' ? trial.site.budget - S.site.budget : spend;
  const options = [...new Set([spend, ...(nextSpan === null ? [] : [nextSpan])])];
  return options.includes(actual) ? options : [actual];
}
function claim(parent, key, values, stacked = false) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const el = node(parent, 'span', 'delta', values.length > 1 && !stacked
    ? t('either', { a: signed(values[0]), b: signed(values[1]) }) : values.length > 1 ? '' : signed(values[0]));
  // Thumb-sized plates stack the two endings instead of spelling out "or".
  if (values.length > 1 && stacked) for (const value of values) node(el, 'span', 'option', signed(value));
  if (lo || hi) {
    el.dataset.gaDelta = key;
    el.dataset.gaValue = lo === hi ? String(lo) : lo + '..' + hi;
  }
  el.dataset.tone = hi > 0 && lo >= 0 ? 'gain' : lo < 0 && hi <= 0 ? 'spend' : '';
  return el;
}

function controls(S, g, status) {
  const site = S.site;
  const locale = dictionary[lang];
  const tools = node(ui.objects, 'div', 'workbench');
  const rack = node(tools, 'div', 'tool-rack');
  const legal = new Map(G.legalActions().map((action) => [action.id, action]));
  const dusk = status === 'playing' && site.daylight - site.day <= 1;
  const nextSpan = dusk ? nextSpanStock(S) : undefined;
  for (const material of site.tools) {
    const id = 'tool-' + material;
    const selected = S.tool === material;
    const name = locale.materials[material];
    const duty = t(MATERIALS[material].tensionOnly ? 'tensionOnly' : 'rigid');
    const label = t('tool', { material: name, cost: cost(material), duty });
    const tool = actionButton(rack, { id, cls: 'tool', legal: legal.has(id), selected, label });
    tool.title = label;
    tool.dataset.material = material;
    const icon = node(tool, 'span', 'tool-icon ' + material);
    icon.setAttribute('aria-hidden', 'true');
    node(tool, 'span', 'tool-name', name);
    node(tool, 'span', 'tool-cost', String(cost(material)));
    if (dusk && legal.has(id) && nextSpan !== null) {
      const preview = node(tool, 'span', 'tool-dusk');
      preview.dataset.gaPreview = '';
      claim(preview, 'site.budget', stockOutcomes(S, legal.get(id), 0, nextSpan));
    }
  }
  const send = actionButton(tools, { id: 'test', cls: 'send', legal: legal.has('test'), primary: true });
  const icon = node(send, 'span', 'send-icon');
  icon.setAttribute('aria-hidden', 'true');
  node(send, 'span', '', t('test'));
  if (status !== 'playing') return;

  const hinted = S.siteIndex === 0 ? tutorial.steps[guideStep]?.action : undefined;
  site.slots.forEach((slot, index) => {
    const id = slot.id;
    if (site.locked[index]) return;
    const mat = site.mats[index];
    const lifting = mat === S.tool;
    const spend = lifting ? cost(mat) : cost(mat) - cost(S.tool);
    const button = actionButton(ui.objects, { id, cls: 'member', legal: legal.has(id), primary: id === hinted,
      label: t('slot', { kind: locale.kinds[slot.kind], n: index + 1, material: mat ? locale.materials[mat] : t('empty') }) });
    button.style.left = g.markers[index].x + 'px';
    button.style.top = g.markers[index].y + 'px';
    button.dataset.material = mat || 'empty';
    const glyph = node(button, 'span', 'plate-glyph ' + (lifting ? 'lift' : S.tool));
    glyph.setAttribute('aria-hidden', 'true');
    node(button, 'span', 'plate-name', lifting ? t('lift') : locale.short[S.tool]);
    const preview = node(button, 'span', 'plate-cost');
    preview.dataset.gaPreview = '';
    claim(preview, 'site.budget', legal.has(id) ? stockOutcomes(S, legal.get(id), spend, nextSpan) : [spend], g.compact);
    const mark = S.marks[index];
    if (Math.abs(mark) >= .5) button.dataset.force = mark > 0 ? 'pull' : 'push';
  });
}

function occupation(S, g) {
  const site = effect?.site || S.site;
  const locale = dictionary[lang];
  const tagAt = g.short ? [g.w - 12, 60] : [g.w / 2, g.deck - g.rise - (g.phone ? 58 : 62)];
  const badge = info('', 'site-tag', ...tagAt);
  node(badge, 'strong', '', locale.sites[site.id]);
  node(badge, 'span', 'tag-divider');
  node(badge, 'span', '', locale.vehicles[site.truck.kind] + ' · ' + t('load', { n: site.truck.weight }));
  if (effect || S.marks.some((m) => Math.abs(m) >= .5)) {
    const legend = g.short ? info('', 'force-key', g.left / 2 + 6, g.h - 26)
      : info('', 'force-key', g.w / 2, g.deck + (g.phone ? 46 : 53));
    node(legend, 'span', 'pull', '↤ ' + t('pull') + ' ↦');
    node(legend, 'span', 'push', '↦ ' + t('push') + ' ↤');
  }
  if (!interacted && !effect && S.turn === 0 && !g.compact) {
    info(t('crewReply'), 'crew-note', g.crew.x + 6, g.deck - 96);
  }
}

function statusCopy(S) {
  if (effect) return [effect.result.dusk ? t('dusk') : t('testing'), ''];
  const ev = S.events[0];
  if (!ev) return [S.site.practiceAttempts ? t('practice') : '', ''];
  if (ev.kind === 'crossed') return [t('crossed', { n: ev.left }), 'success'];
  if (ev.kind === 'collapse') return [ev.crew ? t('crew') : t(ev.cause), ev.crew ? 'success' : 'danger'];
  if (ev.kind === 'remove') return [t('removed'), ''];
  if (ev.kind === 'place' && S.turn > tutorial.steps.length) return [t('placed', { material: dictionary[lang].materials[ev.mat] }), ''];
  return ['', ''];
}

function hud(S, site, status) {
  const index = effect ? S.spec.sites.findIndex(({ base }) => SITES[base].id === site.id) : S.siteIndex;
  stat(t('site', { n: Math.min(index + 1, S.spec.sites.length), total: S.spec.sites.length }));
  const stock = stat('', { meter: { gaMeter: 'site.budget', gaMin: 0, gaMax: site.startBudget } });
  node(stock, 'span', '', t('stockName')).dataset.gaMeterLabel = '';
  stock.append(' ' + site.budget);
  const remaining = site.daylight - site.day;
  const moves = stat('');
  moves.dataset.level = remaining <= 3 && status === 'playing' ? 'low' : '';
  node(moves, 'span', '', t('moves', { n: remaining }));
  if (status === 'playing' && !effect) {
    // One move of daylight is the shared price of every edit; the last one sends the cart.
    const step = node(moves, 'span', 'step-cost');
    step.id = 'step-cost';
    step.dataset.gaPreview = '';
    if (remaining > 1) step.textContent = t('perMove');
    else {
      step.textContent = t('lastMove') + ' ';
      if (!site.practiceAttempts) claim(step, 'trucks', [-1, 0]).textContent = t('cartRisk');
    }
  }
  const carts = stat('', { meter: { gaMeter: 'trucks', gaMin: 0, gaMax: S.trucksStart, gaThreshold: 0, gaFail: 'below',
    gaLevel: S.trucks <= 1 ? 'danger' : 'ok' } });
  node(carts, 'span', '', t('cartsName')).dataset.gaMeterLabel = '';
  carts.append(' ' + S.trucks);
  if (S.trucks === 1) node(carts, 'b', '', t('lastCart')).dataset.gaWarning = '';
}

function render(S, g) {
  dirty = false;
  const status = G.status();
  const live = status === 'playing' || !!effect;
  const site = effect?.site || S.site;
  document.documentElement.lang = lang;
  document.documentElement.dataset.pack = pack;
  document.title = t('title');
  setText($('#mast h1'), t('title'));
  setText($('.goal'), t('subtitle'));
  setText(ui.locale, t('language'));
  setText(ui.sound, t(sound ? 'mute' : 'sound'));
  ui.sound.setAttribute('aria-pressed', String(sound));
  setText(ui.restart, t('restart'));
  ui.stats.replaceChildren();
  ui.objects.replaceChildren();
  ui.scenery.replaceChildren();
  hud(S, site, status);
  if (!effect) controls(S, g, status);
  // The result card takes over the screen; the span sign and force key leave with the play view.
  if (live) occupation(S, g);
  ui.objects.inert = !live;
  ui.end.hidden = live;
  ui.stage.dataset.status = live ? 'playing' : status;
  const [copy, tone] = statusCopy(S);
  setText(ui.news, copy);
  ui.news.dataset.tone = tone;
  ui.news.hidden = !copy || !live;
  if (!live) {
    const won = status === 'won';
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = won ? '' : 'trucks';
    setText($('#end h2'), t(won ? 'win' : 'loss'));
    setText(cause, won ? t('winReason') : t('lossReason', { reason: t(S.lastTest.cause) }));
    setText($('#end .recap'), t('recap', { cleared: S.results.length, total: S.spec.sites.length }));
    const tally = $('#tally');
    tally.replaceChildren();
    node(tally, 'span', 'measure', t('score', { n: S.score }));
    node(tally, 'span', 'measure', t('saved', { n: S.results.reduce((total, r) => total + r.left, 0) }));
  }
  if (pendingGuide === 'reset') guide?.start();
  else if (pendingGuide && guide?.actionApplied(pendingGuide)) {
    guideStep++;
    dirty = true;
  }
  pendingGuide = null;
  if (!guideAbandoned && (S.siteIndex > 0 || S.turn > tutorial.steps.length)) {
    guide?.skip();
    guideAbandoned = true;
  }
  document.body.classList.toggle('past-tutorial', S.siteIndex > 0 || S.turn > tutorial.steps.length || !!effect);
  if (lastFocus && !effect) {
    const focused = ui.objects.querySelector('[data-ga-action="' + lastFocus + '"]') ||
      ui.objects.querySelector('.member[data-primary]') || ui.objects.querySelector('[data-ga-action]') || ui.restart;
    focused.focus({ preventScroll: true });
    lastFocus = undefined;
  }
}

let currentGeometry;
let currentSite;
function draw() {
  size();
  const S = kernel.S;
  const time = wallTime();
  if (effect && (reducedMotion.matches || time >= effect.started + effect.duration + .58)) {
    effect = null;
    dirty = true;
    if (sound) cue();
  }
  const site = effect?.site || S.site;
  if (dirty || currentSite !== site.id) {
    currentGeometry = geometry(layout, site);
    currentSite = site.id;
    render(S, currentGeometry);
  }
  ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
  const still = reducedMotion.matches;
  const age = reaction ? (still ? .3 : time - reaction.started) : Infinity;
  const pose = reaction && (still || age < .6) ? reaction.pose : 'idle';
  const painted = paint(ctx, { g: currentGeometry, S, p, art, time: still ? 0 : Math.max(0, time),
    effect, edit: still ? null : edit, pose, poseAge: age, dpr: layout.dpr });
  const state = effect ? 'work' : S.outcome === 'won' ? 'celebrate' : pose === 'point' ? 'work' : pose;
  crew = { ...painted, state };
}

kernel.on((event, action) => {
  const S = kernel.S;
  dirty = true;
  if (event !== 'step') {
    effect = edit = reaction = null;
    interacted = S.turn > 0;
    guideStep = event === 'reset' ? 0 : Math.min(tutorial.steps.length, S.turn);
    guideAbandoned = false;
    pendingGuide = event === 'reset' ? 'reset' : undefined;
    motionOrigin = window.GAPlayTime();
    lastFocus = undefined;
  } else {
    const moved = S.events.find((ev) => ev.kind === 'place' || ev.kind === 'remove');
    const now = wallTime();
    if (moved) edit = { slot: moved.slot, started: now };
    revision += 1;
    reaction = { action: action.id, started: now,
      pose: action.id === 'test' || S.lastTest !== previousTest ? 'work' : action.id.startsWith('tool-') ? 'point' : 'react' };
    if (S.siteIndex === 0 && moved?.kind === 'place' && tutorial.steps[guideStep]?.action === action.id) pendingGuide = action.id;
    if (!fast && !reducedMotion.matches && S.lastTest && S.lastTest !== previousTest && previousSite) {
      // Simulation commits before the animation. The view holds the outgoing geometry until settle.
      effect = beginTest(previousSite, S.lastTest, now);
    }
  }
  previousSite = { ...S.site };
  previousTest = S.lastTest;
});

function restart() {
  G.reset(seed);
  draw();
  ui.objects.querySelector('.member[data-primary]')?.focus();
}
ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guide?.setStrings(dictionary[lang]);
  dirty = true;
  draw();
};
ui.sound.onclick = () => {
  sound = !sound;
  if (sound) playCue('good', wave);
  dirty = true;
  draw();
};
ui.restart.onclick = restart;
addEventListener('ga:run-state', () => { dirty = true; });

function frame() {
  draw();
  requestAnimationFrame(frame);
}

try {
  await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionary[locale] = await response.json();
  }));
  G.reset(seed);
  guide = createTutorial({ script: tutorial, strings: dictionary[lang], onReplay: restart });
  draw();
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.textContent = error.message;
  throw error;
}
