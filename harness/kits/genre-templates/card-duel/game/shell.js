import presentation from './presentation.js';
import { createDuel } from './duel.mjs';
import { playCue } from './sound.js';
import { createBenchPainter, createHallPainter, paintCertificate, paintGlyph } from './scene.js';

const byId = (id) => document.getElementById(id);
const text = (id, value) => { byId(id).textContent = value; };
const { manifest, instrument } = presentation;
const rules = window.GAME_RULES;
const { config } = rules;
const { api: G, kernel } = createDuel(manifest, { id: manifest.id, version: manifest.version, digest: 'browser' },
  window.GAKernel, rules);
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const paint = [createBenchPainter(byId('own-canvas'), instrument, 0), createBenchPainter(byId('rival-canvas'), instrument, 1)];
const hall = createHallPainter(byId('hall-canvas'), instrument);
const stage = byId('stage');
const hand = byId('hand');
const end = byId('end');
const dictionaries = {};
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let mode = 'ready';
let frozenAt = performance.now();
let frozenDuration = 0;
const playTime = (now = performance.now()) => (frozenAt ?? now) - frozenDuration;
let sceneStart = playTime();
let sound = false;
let dirty = true;
let tipsHidden = false;
const effects = [null, null];

window.__GA__ = G;
window.__GA_READY__ = false;
window.__GA_ART_STAGE__ = () => ({ scene: 'instrument-bench', subjects: paint.map((bench) => bench.subject()).filter(Boolean) });
window.__GA_LIFE__ = () => {
  const bounds = stage.getBoundingClientRect();
  return { actors: paint.map((bench) => bench.reaction(bounds)).filter(Boolean) };
};

const t = (key, values = {}) => dictionaries[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const number = (value) => new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value);
const metric = (value) => number(value) + ' ' + t('unit');

function setMode(next) {
  const now = performance.now();
  if (next === 'ready' || next === 'paused') frozenAt ??= now;
  else if (frozenAt !== null) {
    frozenDuration += now - frozenAt;
    frozenAt = null;
  }
  mode = next;
  root.dataset.gaState = next;
}

function button(card, id, bench, legal, highlighted) {
  const element = document.createElement('button');
  element.className = 'ga-button fitting';
  element.type = 'button';
  element.dataset.gaAction = element.dataset.gaWorldObject = id;
  element.dataset.join = card.join;
  if (highlighted) element.dataset.coached = '';
  element.disabled = !legal;
  const preview = rules.connect(bench.reading, card);
  const values = { join: t(card.join), part: t('component'), value: metric(card.value), cost: card.cost, preview: metric(preview) };
  element.setAttribute('aria-label', t('cardLabel', values));
  const glyph = document.createElement('canvas');
  glyph.className = 'fitting-icon';
  glyph.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(devicePixelRatio, 2);
  glyph.width = Math.round(112 * dpr);
  glyph.height = Math.round(56 * dpr);
  paintGlyph(glyph, instrument, card.join);
  const name = document.createElement('strong');
  name.textContent = values.join;
  const readingTag = document.createElement('span');
  readingTag.className = 'part-value';
  readingTag.textContent = number(card.value);
  const forecast = document.createElement('span');
  forecast.className = 'part-preview';
  forecast.dataset.gaPreview = '';
  const cost = document.createElement('span');
  cost.className = 'part-cost';
  cost.dataset.gaDelta = 'benches.0.work';
  cost.dataset.gaValue = String(-card.cost);
  cost.textContent = '◇ −' + card.cost;
  forecast.append('→ ' + number(preview), cost);
  const limit = document.createElement('span');
  limit.className = 'part-limit';
  limit.dataset.gaLimit = bench.work + '/' + config.work;
  limit.textContent = limit.dataset.gaLimit;
  limit.title = t('work', { left: bench.work, max: config.work });
  element.append(glyph, name, readingTag, forecast, limit);
  element.onclick = () => act(id);
  return element;
}

function updateHand(S, firstFit) {
  const bench = S.benches[0];
  const activeTip = S.round === 0 && (S.turn === 0 ? 'card-0' : firstFit ? 'card-1' : '');
  const hint = byId('hint');
  hint.hidden = !activeTip || tipsHidden;
  byId('coach').hidden = !activeTip;
  delete hint.dataset.gaPrompt;
  if (!hint.hidden) {
    hint.dataset.gaPrompt = activeTip;
    text('hint', firstFit ? t('next') : t('first'));
  }
  iconButton('tips', tipsHidden ? '?' : '×', t(tipsHidden ? 'tutorial.show' : 'tutorial.skip'));
  hand.dataset.count = bench.hand.length;
  const legal = new Set(G.legalActions().map(({ id }) => id));
  const cards = bench.hand.map((part, slot) => {
    const id = 'card-' + slot;
    if (part !== -1) return button(config.parts[part], id, bench, legal.has(id), activeTip === id && !tipsHidden);
    const empty = document.createElement('div');
    empty.className = 'fitting used';
    empty.setAttribute('aria-label', t('socket'));
    empty.innerHTML = '<span aria-hidden="true"></span>';
    return empty;
  });
  hand.replaceChildren(...cards);
  const coached = hand.querySelector('[data-coached]');
  const offset = coached ? coached.getBoundingClientRect().left - byId('coach').getBoundingClientRect().left : 0;
  hint.style.marginInlineStart = Math.max(0, Math.round(offset)) + 'px';
  byId('lock').disabled = !legal.has('lock');
}

function updateResult(status, view, rival) {
  const { scores, errors, quota } = view;
  const keys = {
    won: ['win', scores[0] === scores[1] ? 'winTieBreak' : 'winCause'],
    lost: ['loss', scores[0] < quota ? 'lossShort' : scores[0] === scores[1] ? 'lossTieBreak' : 'lossRival'],
    draw: ['drawResult', Math.max(...scores) < quota ? 'drawShort' : 'drawTie'],
  }[status];
  text('result-title', t(keys[0], { rival }));
  end.querySelector('[data-ga-cause]').textContent = t(keys[1], { quota, rival });
  byId('tally').children[0].textContent = t('you') + ' ' + scores[0];
  byId('tally').children[1].textContent = rival + ' ' + scores[1];
  const tie = byId('tie-errors');
  tie.hidden = scores[0] !== scores[1] || scores[0] < quota;
  tie.textContent = t('tieErrors', { yours: metric(errors[0]), theirs: metric(errors[1]), rival });
  paintCertificate(byId('result-art'), status);
}

function iconButton(id, glyph, label) {
  const button = byId(id);
  button.textContent = glyph;
  button.title = label;
  button.setAttribute('aria-label', label);
}

function update() {
  dirty = false;
  const S = kernel.S;
  const status = G.status();
  const view = rules.env.observe(S, 'player');
  const { heat, target, nextTarget, quota, work, scores, readings, bands } = view;
  const rival = t('rival');
  const record = S.record.at(-1);
  const scored = record && (S.events.includes('heat-scored') || status !== 'playing');
  const firstFit = S.round === 0 && S.turn === 1 && S.benches[0].hand[0] === -1;
  const goal = t('goal', { rival, quota });
  const onTarget = Math.abs(readings[0] - target) < 1e-9;

  if (status !== 'playing') setMode('ended');
  else if (mode === 'ended') setMode('playing');
  root.lang = lang;
  root.dataset.pack = manifest.templateStyle.pack;
  document.title = t('title');
  document.querySelector('[data-ga-copy="title"]').textContent = t('title');
  document.querySelector('[data-ga-copy="subtitle"]').textContent = t('subtitle');
  text('unit', '· ' + t('unit'));
  text('goal', goal);
  text('ready-title', t('subtitle'));
  text('ready-goal', goal);
  text('rules', t('rules', { work: config.work }));
  stage.dataset.status = status;
  byId('table').inert = mode === 'paused' || mode === 'ready';
  byId('ready').hidden = mode !== 'ready';
  byId('menu').hidden = mode !== 'paused';
  byId('pause').hidden = mode !== 'playing';
  byId('rack').hidden = mode === 'ended';
  end.hidden = mode !== 'ended';
  const heatCounter = byId('heat');
  heatCounter.textContent = '↻ ' + heat + '/' + config.rounds;
  heatCounter.title = t('heat', { heat, total: config.rounds });
  text('target-label', t('target'));
  text('target-value', number(target));
  const next = byId('next-target');
  next.textContent = nextTarget ? '» ' + number(nextTarget) : '';
  next.title = nextTarget ? t('nextTarget', { reading: number(nextTarget) }) : '';
  text('own-name', t('you'));
  text('point-label', t('points'));
  text('own-score', scores[0]);
  text('own-reading', number(readings[0]));
  text('rival-name', rival);
  text('rival-score', scores[1]);
  text('rival-reading', number(scored ? record.readings[1] : readings[1]));
  text('rival-preview', scored ? '+' + record.points[1] : '');
  text('work', t('work', { left: work, max: config.work }));
  byId('rack').setAttribute('aria-label', t('yourHand'));
  text('lock-label', t('lock'));
  text('lock-points', '+' + rules.grade(readings[0], target, bands));
  byId('target-ticket').dataset.match = String(onTarget);

  const scoreMeter = byId('own-meter');
  const danger = heat === config.rounds && scores[0] < quota;
  scoreMeter.dataset.gaTarget = quota;
  scoreMeter.dataset.gaLevel = danger ? 'danger' : 'ok';
  byId('score-warning').hidden = !danger;
  text('score-warning', t('short', { quota }));
  const feedback = byId('feedback');
  delete feedback.dataset.gaConfirmed;
  if (firstFit) feedback.dataset.gaConfirmed = 'card-0';
  const delta = readings[0] - target;
  const difference = number(Math.abs(delta));
  let message = t('tolerance', { error: number(bands.at(-1)) });
  if (scored) message = '+' + record.points[0];
  else if (firstFit) message = t('confirm');
  else if (onTarget) message = t('statusMatch');
  else if (S.benches[0].parts.length) {
    message = difference === '0' ? t('statusNear') : t(delta > 0 ? 'statusHigh' : 'statusLow', { difference });
  }
  text('feedback', message);

  const labels = { locale: 'language', pause: 'pause', start: 'start',
    'menu-title': 'paused', resume: 'resume', reset: 'reset', restart: 'again', 'end-reset': 'back' };
  for (const [id, label] of Object.entries(labels)) text(id, t(label));
  const locale = byId('locale');
  locale.dataset.gaLocaleSwitch = lang === 'en' ? 'zh-CN' : 'en';
  iconButton('sound', '♪', t(sound ? 'mute' : 'sound'));
  byId('sound').setAttribute('aria-pressed', String(sound));

  if (status === 'playing') updateHand(S, firstFit);
  else updateResult(status, view, rival);
}

function show(next, focus) {
  setMode(next);
  update();
  const target = focus ? byId(focus) : hand.querySelector('button:not(:disabled)');
  target?.focus({ preventScroll: true });
}

function restart(next) {
  setMode(next);
  G.reset(seed);
  update();
  if (next === 'ready') byId('start').focus();
  else hand.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

function act(id) {
  if (mode !== 'playing' || G.status() !== 'playing') return;
  const fromKeyboard = document.activeElement?.matches(':focus-visible') && document.activeElement.dataset.gaAction === id;
  if (!G.step(id)) return;
  update();
  if (sound) playCue(G.status() === 'won' ? 'won' : G.status() === 'lost' ? 'miss' : 'good', instrument === 'spring' ? 'square' : 'triangle');
  if (G.status() !== 'playing') byId('restart').focus();
  else if (fromKeyboard) (hand.querySelector('[data-coached]:not(:disabled), button:not(:disabled)') ?? byId('lock')).focus();
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    effects.fill(null);
    sceneStart = playTime();
    if (event === 'reset') tipsHidden = false;
    return;
  }
  const { last, turn } = kernel.S;
  effects[last.seat] = { t: playTime(), kind: last.kind, card: config.parts[last.id], from: last.from,
    action: action.id, revision: turn };
});

byId('locale').onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  update();
};
byId('sound').onclick = () => {
  sound = !sound;
  if (sound) playCue('good', 'triangle');
  update();
};
addEventListener('resize', () => { dirty = true; });
byId('tips').onclick = () => { tipsHidden = !tipsHidden; update(); };
byId('start').onclick = () => show('playing');
byId('pause').onclick = () => show('paused', 'resume');
byId('resume').onclick = () => show('playing', 'pause');
byId('reset').onclick = byId('end-reset').onclick = () => restart('ready');
byId('restart').onclick = () => restart('playing');
byId('lock').onclick = () => act('lock');
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
  const { key } = event;
  if (mode === 'ready' && (key === 'Enter' || key === ' ')) byId('start').click();
  else if (key === 'Escape' && mode === 'playing') byId('pause').click();
  else if (key === 'Escape' && mode === 'paused') byId('resume').click();
  else if (key.toLowerCase() === 'r' && (mode === 'paused' || mode === 'ended')) restart('ready');
  else if (key.length === 1 && '1234'.includes(key)) act('card-' + (Number(key) - 1));
  else return;
  event.preventDefault();
});

function frame(timestamp) {
  if (dirty) update();
  const now = playTime(timestamp);
  const S = kernel.S;
  const record = S.events.includes('heat-scored') ? S.record.at(-1) : null;
  hall(now - sceneStart, reduced.matches);
  const target = S.series[Math.min(S.round, config.rounds - 1)].target;
  paint.forEach(({ draw }, index) => {
    const settled = index === 1 && record;
    const effect = effects[index];
    draw({
      time: now - sceneStart, reduced: reduced.matches,
      reading: settled ? record.readings[index] : S.benches[index].reading,
      target: settled ? record.target : target,
      parts: (settled ? record.parts[index] : S.benches[index].parts).map((id) => config.parts[id]),
      effect: effect ? { ...effect, age: Math.max(0, now - effect.t) } : null,
    });
  });
  requestAnimationFrame(frame);
}

try {
  await Promise.all(manifest.i18n.locales.map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionaries[locale] = await response.json();
  }));
  byId('own-meter').dataset.gaMax = config.rounds * config.bands.length;
  byId('own-meter').dataset.gaDue = config.rounds;
  byId('work').dataset.gaMax = config.work;
  G.reset(seed);
  update();
  byId('start').focus();
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  text('feedback', error.message);
  throw error;
}
