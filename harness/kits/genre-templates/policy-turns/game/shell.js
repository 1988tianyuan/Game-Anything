// Full-screen site: the world canvas fills the screen, orders sit on the throttle rail and signals on the mast.
// The kernel owns the ready, pause and result flow; this shell draws the site and its readouts.
import { createRuntime } from './env-runtime.mjs';
import * as scene from './scene.js';
import { playCue } from './sound.js';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const $ = (selector) => document.querySelector(selector);
const rules = window.GAME_RULES;
const { config } = rules;
let kernel;
const { manifest, theme } = presentation;
const identity = { id: manifest.id, version: manifest.version };
const runtime = createRuntime(manifest, identity, (definition) => (kernel = window.GAKernel(definition)), rules);
const G = { ...runtime.api, reset: (seed) => { runtime.reset(seed); }, env: runtime };
window.__GA__ = G;
window.__GA_READY__ = false;

const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const canvas = $('#scape');
const ctx = canvas.getContext('2d', { alpha: false });
const objects = $('#objects');
const stage = $('#stage');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const roles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
const style = getComputedStyle(document.documentElement);
const palette = Object.fromEntries(roles.map((key) => [key, style.getPropertyValue('--ga-' + key).trim()]));
const tables = {};
let lang = query.get('lang') === 'zh-CN' ? 'zh-CN' : 'en';
let sound = false;
let dirty = true;
let actionAt = -1000;
let epoch = 0;
let guidance;
let pending = null;
let actionId = '';
let keyboardFocus = false;
let layout;
let size;

const { target } = config.dynamics;
const ceiling = target + config.crisis.highReading;
const shutdown = config.dynamics.strainTarget + config.crisis.highStrain;
const t = (key, values = {}) => tables[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const number = (value) => Number(value.toFixed(2)).toString();
const signed = (value) => (value > 0 ? '+' : '') + number(value).replace('-', '−');
const cents = (value) => Math.round(value * 100) / 100;
const put = (parent, name, value, attributes = {}) => {
  const element = document.createElement(name);
  if (value !== undefined) element.textContent = value;
  for (const [key, attribute] of Object.entries(attributes)) element.setAttribute(key, attribute);
  parent.append(element);
  return element;
};
const set = (selector, value) => { const el = $(selector); if (el.textContent !== value) el.textContent = value; };
const inBand = (reading, S) => Math.abs(reading - target) <= S.tolerance + 1e-9;

// One small picture per readout, reused wherever that readout's change is forecast.
const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  warning: 'M10 1.5 19 18H1Z M9 7h2v5H9Z M9 14h2v2H9Z',
  reading: 'M8 2.5a2 2 0 0 1 4 0V11a4 4 0 1 1-4 0Z M9.3 6h1.4v6.5H9.3Z',
  strain: 'M6 7a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0Z M3 8h14l-2 10H5Z',
  credibility: 'M10 18 2.4 10.2A4.6 4.6 0 0 1 10 5a4.6 4.6 0 0 1 7.6 5.2Z',
  checks: 'M4 3h12v15H4Z M6.4 10.6 7.8 9.2l2 2 4-4 1.4 1.4L9.8 14Z',
  flag: 'M3 1h2v18H3Z M5 2h12l-3 4 3 4H5Z',
  furled: 'M3 1h2v18H3Z M5 12h4v6H5Z',
  won: 'M10 .5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z M5.2 10.2 6.8 8.6l2.2 2.2 4.6-4.6 1.6 1.6-6.2 6.2Z',
  lost: 'M10 .5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z M6.2 7.6l1.4-1.4L10 8.6l2.4-2.4 1.4 1.4L11.4 10l2.4 2.4-1.4 1.4L10 11.4l-2.4 2.4-1.4-1.4L8.6 10Z',
};
function icon(parent, name, label) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else svg.setAttribute('aria-hidden', 'true');
  svg.dataset.icon = name;
  const body = document.createElementNS(SVG, 'path');
  body.setAttribute('d', ICONS[name]);
  body.setAttribute('fill-rule', 'evenodd');
  svg.append(body);
  parent.append(svg);
  return svg;
}

function act(id) {
  if (G.status() !== 'playing') return;
  keyboardFocus = document.activeElement?.matches(':focus-visible') &&
    Boolean(document.activeElement.closest('#objects'));
  if (!G.step(id)) return;
  if (sound) {
    const failed = G.status() === 'lost' || kernel.S.events.some(({ kind }) => kind === 'broken');
    playCue(G.status() === 'won' ? 'won' : failed ? 'miss' : 'good', theme.texture === 'pixel' ? 'square' : 'triangle');
  }
}

// Every signal's public outcome range, merged: whatever the crew is told, the shift lands inside it.
function settleRange(S) {
  const merged = { reading: [Infinity, -Infinity], strain: [Infinity, -Infinity],
    credibility: [Infinity, -Infinity], checks: [Infinity, -Infinity] };
  for (const { id } of G.legalActions()) {
    const range = rules.outcomes(S, id);
    if (!range) continue;
    for (const key of Object.keys(merged)) {
      merged[key][0] = Math.min(merged[key][0], range[key][0]);
      merged[key][1] = Math.max(merged[key][1], range[key][1]);
    }
  }
  return Number.isFinite(merged.reading[0]) ? merged : null;
}

// A readout the next shift cannot move gets no row; any possible change is shown as its full range.
function claim(parent, key, name, low, high, pad = 0) {
  if (Math.abs(low) < 1e-9 && Math.abs(high) < 1e-9) return;
  const lo = cents(low - pad), hi = cents(high + pad);
  const row = put(parent, 'span', undefined, { class: 'claim', 'aria-label': name });
  icon(row, key);
  const value = lo === hi ? signed(lo) : signed(lo) + '…' + signed(hi);
  put(row, 'b', value, { 'data-ga-delta': key, 'data-ga-value': lo === hi ? String(lo) : lo + '..' + hi });
}

function meter(el, { key, label, value, note, level, min, max, threshold, deadline, pips }) {
  el.replaceChildren();
  for (const name of ['gaThreshold', 'gaFail', 'gaDeadline', 'gaDue', 'gaTarget']) delete el.dataset[name];
  el.dataset.gaMeter = key;
  el.dataset.gaLevel = level;
  el.dataset.gaMin = String(min);
  el.dataset.gaMax = String(max);
  Object.assign(el.dataset, deadline ?? threshold);
  const name = put(el, 'span', undefined, { class: 'meter-name' });
  icon(name, key);
  put(name, 'span', label, { 'data-ga-meter-label': '' });
  put(el, 'strong', value, { class: 'meter-value' });
  put(el, 'span', note, { class: 'meter-note' });
  if (pips) {
    const row = put(el, 'span', undefined, { class: 'pips' });
    for (const ok of pips) put(row, 'i', undefined, { class: 'pip', 'data-ok': String(ok) });
  }
  if (level === 'danger') icon(put(el, 'span', undefined, { class: 'meter-warn', 'data-ga-warning': '' }), 'warning', t('warning'));
}

function place(el, x, y, width, height) {
  el.style.left = Math.round(x - width / 2) + 'px';
  el.style.top = Math.round(y - height / 2) + 'px';
  el.style.width = Math.round(width) + 'px';
  el.style.height = Math.round(height) + 'px';
}

function knob(stop, id, primary, S) {
  const button = put(objects, 'button', undefined, { type: 'button', class: 'ga-button target knob' });
  button.dataset.gaAction = button.dataset.gaWorldObject = id;
  if (primary) button.dataset.primary = '';
  place(button, stop.x, stop.y, layout.knob.w, layout.knob.h);
  // The preview carries the fan move and, when a crew signal is due, the trust it keeps or breaks.
  const preview = put(button, 'span', undefined, { class: 'knob-preview', 'data-ga-preview': '' });
  put(preview, 'b', signed(stop.move), { class: 'knob-move' });
  put(button, 'span', tables[lang].controls[id], { class: 'knob-word' });
  const trust = rules.orderTrust(S, id);
  if (trust) {
    const tag = put(preview, 'span', undefined, { class: 'knob-trust', 'data-tone': trust > 0 ? 'good' : 'bad' });
    icon(tag, 'credibility');
    put(tag, 'span', signed(trust), { 'data-ga-delta': 'credibility', 'data-ga-value': String(trust) });
  }
  button.addEventListener('click', () => act(id));
}

function flag(station, id, primary) {
  const button = put(objects, 'button', undefined, { type: 'button', class: 'ga-button target flag' });
  button.dataset.gaAction = button.dataset.gaWorldObject = id;
  if (primary) button.dataset.primary = '';
  button.setAttribute('aria-describedby', 'forecast');
  place(button, station.x, station.y, station.w, station.h);
  icon(button, station.signal ? 'flag' : 'furled').dataset.signal = station.signal ?? 'none';
  put(button, 'span', tables[lang].controls[id]);
  button.addEventListener('click', () => act(id));
}

function render() {
  const S = kernel.S;
  if (!S || !layout) return;
  const status = G.status();
  const live = status === 'playing';
  const language = tables[lang];
  document.documentElement.lang = lang;
  document.title = language.title;
  set('#mast h1', language.title);
  set('#mast .goal', t('goal'));
  document.body.classList.toggle('past-opening', S.turn >= 1);
  set('#locale', t('language'));
  set('#sound', t(sound ? 'mute' : 'sound'));
  $('#sound').setAttribute('aria-pressed', String(sound));

  // Each meter carries the line that ends the run at once. Crew trust that is already at zero
  // becomes a deadline: the crew walks off when this shift settles unless trust comes back.
  const range = live && S.stage === 'press' ? settleRange(S) : null;
  const reach = (key, line, side) => range && (side === 'above' ? range[key][1] >= line : range[key][0] <= line);
  const outlook = rules.forecast(S);
  const last = S.period === S.periods;
  meter($('#heat'), { key: 'reading', label: t('reading'), value: number(S.reading),
    note: t('band', { low: number(target - S.tolerance), high: number(target + S.tolerance) }),
    level: !inBand(S.reading, S) || reach('reading', ceiling, 'above') ? 'danger' : 'ok',
    min: target - 8, max: ceiling + 1.5, threshold: { gaThreshold: String(ceiling), gaFail: 'above' } });
  meter($('#load'), { key: 'strain', label: t('strain'), value: number(S.strain),
    note: t('strainCap', { strainCap: number(S.strainCap) }),
    level: S.strain > S.strainCap || reach('strain', shutdown, 'above') ? 'danger' : 'ok',
    min: 0, max: shutdown + 1.5, threshold: { gaThreshold: String(shutdown), gaFail: 'above' } });
  const walkout = live && S.stage === 'press' && S.credibility === 0;
  meter($('#trust'), { key: 'credibility', label: t('trust'), value: number(S.credibility),
    note: walkout ? t('walkout', { period: S.period }) : t('trustFloor', S),
    level: S.credibility < S.trustFloor || reach('credibility', 0, 'below') ? 'danger' : 'ok',
    min: 0, max: 100, threshold: { gaThreshold: '0', gaFail: 'below' },
    deadline: walkout ? { gaDeadline: 'settled', gaDue: String(S.settled + 1), gaTarget: '1' } : null });
  const checks = [inBand(S.reading, S) && inBand(outlook.reading, S),
    Math.max(S.strain, outlook.strain) <= S.strainCap, S.credibility >= S.trustFloor];
  meter($('#handover'), { key: 'checks', label: t('handover'), value: S.checks + '/3',
    note: t('period', S), pips: checks,
    level: S.checks < 3 || (last && range && range.checks[0] < 3) ? 'danger' : 'ok', min: 0, max: 3,
    deadline: { gaDeadline: 'settled', gaDue: String(S.periods), gaTarget: '3' } });

  // Orders are notches on the throttle rail; crew signals are flag stations on the mast.
  objects.replaceChildren();
  const hinted = presentation.tutorial.steps[S.turn]?.action;
  if (live) {
    for (const { id } of G.legalActions()) {
      if (Object.hasOwn(rules.moves, id)) knob(layout.stops.find(({ move }) => move === rules.moves[id]), id, id === hinted, S);
      else flag(layout.flags.find(({ signal }) => signal === rules.statements[id]), id, id === hinted);
    }
  }
  const forecast = $('#forecast');
  forecast.hidden = !range;
  forecast.replaceChildren();
  if (range) {
    put(forecast, 'strong', t('nextShift'), { class: 'claim-title' });
    claim(forecast, 'reading', t('reading'), range.reading[0] - S.reading, range.reading[1] - S.reading, .01);
    claim(forecast, 'strain', t('strain'), range.strain[0] - S.strain, range.strain[1] - S.strain, .01);
    claim(forecast, 'credibility', t('trust'), range.credibility[0] - S.credibility, range.credibility[1] - S.credibility);
    claim(forecast, 'checks', t('handover'), range.checks[0] - S.checks, range.checks[1] - S.checks);
  }

  const trustEvent = S.events.find(({ kind }) => ['kept', 'broken', 'surprise'].includes(kind));
  set('#bubble', trustEvent ? t(trustEvent.kind, { points: Math.abs(config.guidance.promiseTrust[trustEvent.kind]) })
    : live ? language.news[S.news] : '');
  $('#bubble').dataset.tone = trustEvent?.kind === 'broken' || trustEvent?.kind === 'surprise' ? 'danger' : '';
  stage.dataset.scene = theme.scene;
  stage.dataset.status = status;
  stage.dataset.stage = S.stage;
  $('#end').hidden = live;
  if (!live) {
    const result = rules.env.verify(S);
    // Run-ending lines name their own meter; the closing review is judged by the handover checks.
    const cause = { overflow: 'reading', shutdown: 'strain', trust: 'credibility' }[S.cause] ?? 'checks';
    set('#result-title', t(status === 'won' ? 'success' : 'failure'));
    const seal = $('#seal');
    if (seal.dataset.outcome !== status) {
      seal.dataset.outcome = status;
      seal.replaceChildren();
      icon(seal, status === 'won' ? 'won' : 'lost');
    }
    set('#end [data-ga-cause]', t(S.cause === 'trust' ? 'trustLoss' : S.cause, { heat: t('reading'), load: t('strain') }));
    $('#end [data-ga-cause]').dataset.gaCause = cause;
    traceRun(S);
    set('#end .recap', t('final', { name: t('reading'), reading: number(S.reading), score: number(result.score) }));
    set('#restart', t('restart'));
  }

  if (pending === 'reset') guidance?.start();
  else if (pending === 'restore') guidance?.skip();
  else if (pending && !guidance?.actionApplied(pending)) guidance?.skip();
  pending = null;
  if (keyboardFocus) {
    const focus = objects.querySelector('[data-primary]') ?? objects.querySelector('button') ?? $('#restart');
    focus.focus({ preventScroll: true });
    keyboardFocus = false;
  }
  float();
}

// HUD cards that follow the props: the forecast beside the flags and the site news in open sky or ground.
// The result card's strip chart: heat after every settled shift against the target band.
function traceRun(S) {
  const el = $('#trace');
  const w = el.clientWidth, h = el.clientHeight, ratio = Math.min(devicePixelRatio || 1, 3);
  if (!w || !h) return;
  el.width = Math.round(w * ratio);
  el.height = Math.round(h * ratio);
  const c = el.getContext('2d');
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  const readings = S.history.map(({ reading }) => reading);
  const low = Math.min(target - S.tolerance - 1, ...readings), high = Math.max(target + S.tolerance + 1, ...readings);
  const y = (value) => h - 4 - (value - low) / (high - low) * (h - 8);
  const x = (i) => 6 + i / Math.max(1, S.periods) * (w - 12);
  c.fillStyle = palette.sky;
  c.fillRect(0, 0, w, h);
  c.fillStyle = palette.ground;
  c.fillRect(0, y(target + S.tolerance), w, y(target - S.tolerance) - y(target + S.tolerance));
  c.strokeStyle = palette.ink;
  c.lineWidth = 2.5;
  c.beginPath();
  readings.forEach((value, i) => (i ? c.lineTo(x(i), y(value)) : c.moveTo(x(i), y(value))));
  c.stroke();
  readings.forEach((value, i) => {
    c.fillStyle = inBand(value, S) ? palette.success : palette.danger;
    c.beginPath();
    c.arc(x(i), y(value), 4, 0, Math.PI * 2);
    c.fill();
  });
}

// Recomputed every frame, so the cards also follow the header when the run state reflows it.
function float() {
  const L = layout;
  const bubble = $('#bubble'), forecast = $('#forecast');
  const top = L.flags[0].y - L.flags[0].h / 2;
  const at = (el, x, y) => {
    const left = Math.round(x) + 'px', down = Math.round(y) + 'px';
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== down) el.style.top = down;
  };
  if (L.phone) {
    at(bubble, 12, $('#meters').getBoundingClientRect().bottom + 12);
    at(forecast, 12, top);
  } else {
    const left = L.fan.x + L.fan.r + 30 * L.u;
    const right = L.flags[0].x - L.flags[0].w / 2;
    at(bubble, Math.max(left, (left + right) / 2 - bubble.offsetWidth / 2),
      Math.min(L.h - bubble.offsetHeight - 60 * L.u, L.ground + 12 * L.u));
    at(forecast, right - 16 * L.u - forecast.offsetWidth, top);
  }
}

function fit() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 3);
  if (size?.w === w && size?.h === h && size?.ratio === ratio) return false;
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  size = { w, h, ratio };
  layout = scene.layout(w, h);
  return true;
}

// Frame time comes from the kernel's play clock, so the site stands still while the run is paused.
// Idle motion counts from the latest reset, so two runs of the same seed draw the same frames.
function frame(now) {
  if (fit()) dirty = true;
  if (dirty) { dirty = false; render(); }
  float();
  ctx.setTransform(size.ratio, 0, 0, size.ratio, 0, 0);
  scene.paint(ctx, { S: kernel.S, config, theme, p: palette, w: size.w, h: size.h, layout, canvas,
    forecast: rules.forecast(kernel.S), pressing: kernel.S.stage === 'press' && G.status() === 'playing',
    stamp: actionAt, time: motion.matches ? 0 : (now - epoch) / 1000,
    age: motion.matches ? (actionId ? 0 : Infinity) : now - actionAt, actionId });
  requestAnimationFrame(frame);
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    pending = event;
    actionId = '';
    actionAt = -1000;
    if (event === 'reset') epoch = playTime();
  } else {
    actionId = action.id === '@env-step' ? kernel.S.lastAction : action.id;
    pending = actionId;
    actionAt = playTime();
  }
});

function restart() {
  G.reset(seed);
  render();
  objects.querySelector('[data-primary]')?.focus({ preventScroll: true });
}
$('#restart').onclick = restart;
$('#locale').onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  render();
  guidance?.setStrings(tables[lang]);
};
$('#sound').onclick = () => {
  sound = !sound;
  if (sound) playCue('good', theme.texture === 'pixel' ? 'square' : 'triangle');
  render();
};
addEventListener('resize', () => { if (fit()) render(); });

try {
  await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    tables[locale] = await response.json();
  }));
  fit();
  G.reset(seed);
  render();
  guidance = createTutorial({ script: presentation.tutorial, strings: tables[lang], onReplay: restart });
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  $('#bubble').textContent = error.message;
  throw error;
}
