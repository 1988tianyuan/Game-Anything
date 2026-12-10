// Shared across the forecast themes. Uses the Game-Anything shell's kernel, run flow and tutorial contracts.
// Every move is made on a thing in the yard: a flag on the pennant pole files the trend, a bowl on the plank
// publishes the glaze, and the instrument tags sit on the instruments they read.
import { playCue } from './sound.js';
import { createTutorial } from './tutorial.mjs';
import { flagIcon, glazeIcon, layoutFor, paintRecord, paintScene, paintTrace } from './scene.js';
import presentation from './presentation.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const at = (id) => document.getElementById(id);
const stage = at('stage');
const root = document.documentElement;
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { config, env, meta } = kernel.def;
const params = new URLSearchParams(location.search);
const seed = (Number(params.get('seed')) >>> 0) || 1;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const fast = params.has('fast');
const dictionaries = {};
const langCode = () => params.get('lang') === 'en' ? 'en' : 'zh-CN';
const scene = presentation.art.scene;
let lang = langCode();
let sound = false;
let tutorial;
let shownReveal;
let impactAt = -10000;
let pennantAt = -10000;
let paintData;
let palette;
let layout;

window.__GA__ = G;
window.__GA_READY__ = false;
const direction = { warmer: 'up', cooler: 'down', same: 'steady' };
const flagOrder = ['warmer', 'same', 'cooler'];
const t = (key, values = {}) => dictionaries[lang][key]
  .replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const content = (id, value) => { if (at(id).textContent !== value) at(id).textContent = value; };
const signed = (n) => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';
const span = (lo, hi) => lo === hi ? signed(lo) : signed(lo) + '…' + signed(hi);
const tutorialStrings = () => ({ ...dictionaries[lang], goal: t('goal', kernel.S) });
const paused = () => root.dataset.gaState === 'paused';

// The two keepers are painted by the scene; their pose follows the last move.
const cast = [
  { id: 'keeper', role: 'player', at: [222, 291], face: 1, coat: 'accent', revision: 0, state: 'idle', action: null, since: -10000 },
  { id: 'ren', role: 'npc', at: [472, 291], face: -1, coat: 'success', revision: 0, state: 'idle', action: null, since: -10000 },
];

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// Pixel boxes round their edges, not their sizes, so neighbours keep the exact gap the layout gives them.
// A string value (a percentage) is used as it is.
function place(element, box) {
  if (!box) return;
  const edge = (value) => Math.round(value);
  const values = {
    left: box.x, top: box.y,
    width: typeof box.w === 'number' && typeof box.x === 'number' ? edge(box.x + box.w) - edge(box.x) : box.w,
    height: typeof box.h === 'number' && typeof box.y === 'number' ? edge(box.y + box.h) - edge(box.y) : box.h,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    const css = typeof value === 'number' ? edge(value) + 'px' : value;
    if (element.style[key] !== css) element.style[key] = css;
  }
}

// The trust a call can leave, over every reveal the rules allow: the published bowl, the filed trend,
// double stakes, the cap and the wrong-class halving all apply exactly as settlement does.
function trustSpan(S, pick) {
  const index = Math.min(S.day - 1, S.days - 1);
  const stakes = S.briefs[index].bigDay ? 2 : 1;
  const ranked = !config.tiers[S.tier].practice;
  let lo = Infinity, hi = -Infinity;
  for (let actual = 0; actual < config.classes.length; actual++) {
    for (let trend = 0; trend < 3; trend++) {
      let next = S.trust + (config.outcomeScore[pick][actual] + config.trendScore[S.ptemp][trend]) * stakes;
      next = Math.min(config.trustCap, Math.max(0, next));
      if (ranked && config.classes[pick] !== config.classes[actual]) next = Math.floor(next / 2);
      lo = Math.min(lo, next - S.trust);
      hi = Math.max(hi, next - S.trust);
    }
  }
  return [lo, hi];
}

function trendSpan(S, move) {
  const stakes = S.briefs[Math.min(S.day - 1, S.days - 1)].bigDay ? 2 : 1;
  const row = config.trendScore[meta.TEMPS.indexOf(move)];
  return [Math.min(...row) * stakes, Math.max(...row) * stakes];
}

function bindAction(button, id) {
  button.dataset.gaAction = id;
  button.onclick = () => {
    if (paused()) return;
    const byKeyboard = button.matches(':focus-visible');
    if (!G.step(id)) return;
    if (byKeyboard) (stage.querySelector('[data-ga-action]') || at('restart')).focus({ preventScroll: true });
  };
}

function showFlags(o, legal) {
  const temp = o.stage === 'temp';
  const S = kernel.S;
  const flags = flagOrder.map((move, i) => {
    const id = move === 'same' ? 'wait' : 'temp-' + move;
    const button = node('button', '', 'ga-button flag');
    button.type = 'button';
    button.dataset.move = move;
    const icon = node('span', '', 'flag-icon');
    icon.innerHTML = flagIcon(move);
    const label = node('span', t(direction[move]), 'flag-name');
    button.append(icon, label);
    if (temp && legal.has(id)) {
      const [lo, hi] = trendSpan(S, move);
      const preview = node('span', span(lo, hi), 'preview');
      preview.dataset.gaPreview = '';
      button.append(preview);
      bindAction(button, id);
      if (id !== 'wait') button.dataset.gaWorldObject = id;
    } else {
      button.disabled = true;
      // Once the trend is filed only its flag stays on the pole.
      if (o.pennant === move) button.dataset.filed = '';
      else button.hidden = true;
    }
    place(button, layout.flags[i]);
    return button;
  });
  at('flags').replaceChildren(...flags);
}

function showBowls(o, legal, copy, reveal) {
  const sky = o.stage === 'sky';
  const S = kernel.S;
  const today = meta.CATS.indexOf(o.todayOutcome);
  // "Like today" leads the plank, beside today's slip; the five glazes follow in kiln order.
  const bowls = ['same', ...meta.CATS.map((_, i) => i)].map((entry, i) => {
    const idle = entry === 'same';
    const pick = idle ? today : entry;
    const id = idle ? 'wait' : 'fly-' + meta.CATS[pick];
    const button = node('button', '', 'ga-button bowl');
    button.type = 'button';
    button.dataset.glaze = String(pick);
    const icon = node('span', '', 'bowl-icon');
    icon.innerHTML = glazeIcon(pick, scene, presentation.art.symbols[pick]);
    const label = node('span', idle ? t('sameAsToday') : copy.outcomes[pick], 'bowl-name');
    button.append(icon, label);
    if (idle) button.classList.add('persistence');
    if (sky && legal.has(id)) {
      const [lo, hi] = trustSpan(S, pick);
      const preview = node('span', '', 'preview');
      preview.dataset.gaPreview = '';
      const delta = node('span', span(lo, hi));
      delta.dataset.gaDelta = 'trust';
      delta.dataset.gaValue = lo === hi ? String(lo) : lo + '..' + hi;
      preview.append(delta);
      button.append(preview);
      bindAction(button, id);
      if (!idle) button.dataset.gaWorldObject = id;
    } else {
      button.disabled = true;
      // The last settlement stays on the plank: the published bowl is stamped, the fired glaze is ringed.
      if (reveal && !idle) {
        if (meta.CATS.indexOf(reveal.fc) === pick) {
          button.dataset.stamp = reveal.fc === reveal.act ? 'hit' : 'miss';
          const stamp = node('span', reveal.fc === reveal.act ? '✓' : '×', 'stamp');
          stamp.setAttribute('aria-hidden', 'true');
          button.append(stamp);
        }
        if (meta.CATS.indexOf(reveal.act) === pick) button.dataset.fired = '';
      }
    }
    place(button, layout.bowls[i]);
    return button;
  });
  at('bowls').replaceChildren(...bowls);
  at('bowls').dataset.stage = o.stage;
}

function showReadings(o, copy) {
  content('trend-label', copy.measure + ' · ' + t(direction[o.trend]));
  const commission = at('commission');
  // Only a double-stakes order is worth a line; ordinary orders stay off the board.
  const text = o.bigDay ? t('nextJob', { job: copy.events[o.tomorrowEvent] }) : '';
  if (commission.textContent !== text) commission.textContent = text;
  commission.dataset.stakes = o.bigDay ? 'double' : 'normal';
  const tags = o.signals.map((code, i) => {
    const item = node('p', '', 'tag');
    const choice = config.channels[i].codes.indexOf(code);
    const icon = node('span', '', 'tag-icon');
    if (code !== -1) icon.innerHTML = glazeIcon(choice, scene, presentation.art.symbols[choice]);
    // The tag hangs on its instrument (a leader line in the scene), so the reading alone is enough.
    const words = node('span', copy.clues[i][code] ?? t('offline'), 'tag-words');
    item.title = copy.channels[i];
    item.setAttribute('aria-label', copy.channels[i] + ': ' + words.textContent);
    item.dataset.availability = code === -1 ? 'offline' : 'online';
    item.append(icon, words);
    // Tags shrink to their reading; the cord is tied at the tag's icon.
    const box = layout.tags[i];
    place(item, { x: box.x, y: box.y });
    return item;
  });
  at('signals').replaceChildren(...tags);
  paintTrace(at('trend-canvas'), o.trace, palette);
}

function showLast(reveal, copy, o) {
  // The slip by the plank always names the last firing: today's at the start, then each settled day.
  const fired = meta.CATS.indexOf(reveal ? reveal.act : o.todayOutcome);
  at('slip-icon').innerHTML = glazeIcon(fired, scene, presentation.art.symbols[fired]);
  if (!reveal) {
    content('reveal-title', t('todayFired', { outcome: copy.outcomes[fired] }));
    content('change', '');
    at('reveal').dataset.tone = 'neutral';
    return;
  }
  content('reveal-title', t('reveal', { outcome: copy.outcomes[fired], trend: t(direction[reveal.tact]) }));
  content('change', t('change', { points: signed(reveal.delta) }) + (reveal.halved ? ' · ' + t('halved') : ''));
  at('reveal').dataset.tone = reveal.delta >= 0 ? 'success' : 'danger';
}

function showEnd(status, o, state) {
  const end = at('end');
  stage.dataset.status = status;
  end.hidden = status === 'playing';
  if (end.hidden) return;
  content('result-title', t(status === 'won' ? 'win' : 'loss'));
  const cause = end.querySelector('[data-ga-cause]');
  cause.dataset.gaCause = status === 'won' ? '' : 'trust';
  cause.textContent = t(status === 'won' ? 'wonWhy' : o.trust ? 'lostWhy' : 'bustWhy', o);
  content('result-count', t('played', { done: state.history.length, days: o.days }) +
    ' · ' + t('you') + ' ' + o.playerHits + ' / ' + dictionaries[lang].rivalName + ' ' + o.rivalHits);
  const record = state.history.map(({ fc, act }) => ({ pick: meta.CATS.indexOf(fc), hit: fc === act }));
  paintRecord(at('record'), palette, scene, record, o.days);
  at('record').setAttribute('aria-label', record.map(({ hit }) => t(hit ? 'hit' : 'miss')).join(', '));
}

function showMeter(o, S) {
  const meter = at('meter');
  const bar = meter.querySelector('.bar');
  place(bar.querySelector('b'), { w: (o.trust * 100 / config.trustCap).toFixed(1) + '%' });
  place(bar.querySelector('i'), { x: (o.target * 100 / config.trustCap).toFixed(1) + '%' });
  // Danger: one wrong call today can empty trust, or the last day ends short of the target.
  const stakes = S.briefs[Math.min(S.day - 1, S.days - 1)].bigDay ? 2 : 1;
  const worst = -Math.min(...config.outcomeScore.flat()) + -Math.min(...config.trendScore.flat());
  const danger = o.trust <= worst * stakes + 1 || (o.day >= o.days && o.trust < o.target);
  Object.assign(meter.dataset, { gaMin: 0, gaMax: config.trustCap, gaThreshold: 0, gaFail: 'below',
    gaLevel: danger ? 'danger' : 'ok', gaDeadline: 'day', gaDue: o.days + 1, gaTarget: o.target,
    gaDeadlineDisplay: 'last-turn' });
  content('trust-label', t('trust'));
  content('trust-value', o.trust + ' / ' + o.target);
  content('trust-warning', danger ? t('atRisk') : '');
  for (const [key, value] of Object.entries({ label: t('trust'), valuemin: 0, valuemax: config.trustCap, valuenow: o.trust })) {
    meter.setAttribute('aria-' + key, String(value));
  }
}

function updateCast(now) {
  const S = kernel.S;
  const reveal = S.history.at(-1);
  const sinceKeeper = now - cast[0].since;
  const sinceRen = now - cast[1].since;
  const still = motion.matches || fast;
  const ease = (age, span) => still ? (age < 1e9 ? 1 : 0) : Math.max(0, 1 - age / span);
  const [keeper, ren] = cast;
  if (cast[0].state !== 'idle' && sinceKeeper > 900 && !still) cast[0].state = 'idle';
  if (cast[1].state !== 'idle' && sinceRen > 1400 && !still) cast[1].state = 'idle';
  const work = keeper.state === 'idle' ? 0 : ease(sinceKeeper, 900);
  const holding = keeper.state !== 'idle' && keeper.action?.startsWith('fly-') ? meta.CATS.indexOf(keeper.action.slice(4)) : undefined;
  const breath = still ? 0 : Math.sin(now / 700) * .15;
  const p = palette;
  const views = [
    { ...keeper, coat: p.accent, pose: { arm: Math.max(.15 + breath, work), lean: -.2 * work, holding } },
    { ...ren, coat: p.success, pose: {
      arm: ren.state === 'celebrate' ? Math.max(.2, ease(sinceRen, 1400)) : .1 + breath * .5,
      lean: ren.state === 'fail' ? .5 * Math.max(.3, ease(sinceRen, 1400)) : 0,
      holding: reveal && S.turn >= 2 ? meta.CATS.indexOf(reveal.grandpa) : undefined } },
  ];
  return views;
}

function draw() {
  const S = kernel.S;
  const o = env.observe(S);
  const copy = dictionaries[lang];
  const status = G.status();
  const reveal = S.history.at(-1);
  const displayedOutcome = status === 'playing' ? o.todayOutcome : reveal?.act ?? o.todayOutcome;
  const leads = o.signals.map((code, i) => config.channels[i].codes.indexOf(code));
  paintData = { outcome: meta.CATS.indexOf(displayedOutcome), pennant: o.pennant, settled: Boolean(reveal),
    signals: o.signals, leads, ended: status !== 'playing' };
  root.lang = lang;
  document.title = copy.title;
  content('subtitle', copy.subtitle);
  at('mast').querySelector('h1').textContent = copy.title;
  at('mast').querySelector('.goal').textContent = t('goal', o);
  content('locale', t('language'));
  content('sound', t(sound ? 'mute' : 'sound'));
  content('pause', t('pause'));
  content('restart', t('restart'));
  at('sound').setAttribute('aria-pressed', String(sound));
  content('day', t('day', { ...o, day: Math.min(o.days, o.day) }));
  showMeter(o, S);
  content('player-hits', t('you') + ' ' + o.playerHits);
  content('rival-hits', copy.rivalName + ' ' + o.rivalHits);
  const renLine = S.turn < 2 || !reveal ? copy.bark
    : t('renCall', { name: copy.rivalName, outcome: copy.outcomes[meta.CATS.indexOf(reveal.grandpa)],
      mark: reveal.grandpa === reveal.act ? '✓' : '×' });
  content('bark', renLine);
  showReadings(o, copy);
  showLast(reveal, copy, o);
  const legal = new Set(G.legalActions().map(({ id }) => id));
  showFlags(o, legal);
  showBowls(o, legal, copy, reveal);
  at('flags').inert = at('bowls').inert = status !== 'playing';
  stage.dataset.status = status;
  stage.dataset.stage = o.stage;
  showEnd(status, o, S);
  paint();
}

function arrange() {
  layout = layoutFor(stage.clientWidth, stage.clientHeight);
  stage.dataset.layout = layout.phone ? 'phone' : 'wide';
  place(at('board'), layout.board);
  place(at('reveal'), { x: layout.slip.x, y: layout.slip.y });
  at('bark').hidden = !layout.bark;
  if (layout.bark) place(at('bark'), { x: layout.bark.x, y: layout.bark.y, w: layout.bark.w });
  stage.dataset.compact = String(layout.compact);
  stage.dataset.single = String(Boolean(layout.single));
}

// Two clocks, each for its own job: the ambient yard (clouds, sway, smoke) follows the page clock, and every
// reaction measures its age on the play clock, which stops while the game is paused.
function paint() {
  if (!paintData || !layout) return;
  const still = motion.matches || fast;
  const now = playTime();
  paintScene(at('world'), palette, scene, {
    ...paintData, cast: updateCast(now), time: still ? 0 : performance.now() / 1000,
    age: still ? 1000 : now - impactAt,
    pennantAge: still ? 1000 : now - pennantAt,
    tone: at('reveal').dataset.tone,
  }, layout);
}

// Every frame repaints, so the picture depends only on the clocks and never on which frames were skipped.
function animate() {
  if (!document.hidden && !paused() && !motion.matches && !fast) paint();
  requestAnimationFrame(animate);
}

function react(action) {
  const { S } = kernel;
  const now = playTime();
  const [keeper, ren] = cast;
  Object.assign(keeper, { revision: S.turn, state: 'work', action: action.id, since: now });
  const reveal = S.events[0]?.kind === 'reveal' ? S.events[0] : null;
  if (reveal) {
    Object.assign(ren, { revision: S.turn, state: reveal.grandpa === reveal.act ? 'celebrate' : 'fail',
      action: action.id, since: now });
  }
}

kernel.on((kind, action) => {
  if (kind !== 'step') {
    shownReveal = null;
    impactAt = -10000;
    pennantAt = -10000;
    for (const actor of cast) Object.assign(actor, { revision: kernel.S.turn, state: 'idle', action: null, since: -10000 });
    draw();
    if (kind === 'reset') tutorial?.start();
    else tutorial?.skip();
    document.body.classList.toggle('past-tutorial', kernel.S.turn > 1);
    return;
  }
  const { S } = kernel;
  const last = S.history.at(-1);
  if (S.events[0]?.kind === 'pennant') pennantAt = playTime();
  if (last && last !== shownReveal) {
    impactAt = playTime();
    shownReveal = last;
  }
  react(action);
  draw();
  if (S.turn === 1 && action.id === 'temp-warmer') tutorial?.actionApplied(action.id);
  else if (S.turn === 2) {
    if (!tutorial?.actionApplied(action.id)) tutorial?.skip();
  } else if (S.turn === 1) tutorial?.skip();
  // Once the first day settles the lesson is over: the goal line and tips step aside at once, never on a timer,
  // so a still screen stays still.
  if (S.turn >= 2) document.body.classList.add('past-tutorial');
  if (sound) playCue(G.status() === 'won' ? 'won' : S.events[0]?.delta < 0 ? 'miss' : 'good',
    scene === 'print-room' ? 'square' : 'triangle');
});

function restart() {
  G.reset(seed);
  stage.querySelector('[data-ga-action]')?.focus({ preventScroll: true });
}

at('locale').onclick = () => {
  params.set('lang', lang === 'en' ? 'zh-CN' : 'en');
  lang = langCode();
  history.replaceState(null, '', '?' + params);
  draw();
  tutorial?.setStrings(tutorialStrings());
};
at('sound').onclick = () => {
  sound = !sound;
  if (sound) playCue('good', 'triangle');
  draw();
};
at('restart').onclick = restart;
window.addEventListener('resize', () => {
  if (!palette) return;
  arrange();
  draw();
});

try {
  await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionaries[locale] = await response.json();
  }));
  const tokens = getComputedStyle(root);
  palette = Object.fromEntries(['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground']
    .map((role) => [role, tokens.getPropertyValue('--ga-' + role).trim()]));
  stage.dataset.scene = scene;
  arrange();
  G.reset(seed);
  tutorial = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), onReplay: restart });
  window.__GA_READY__ = true;
  requestAnimationFrame(animate);
} catch (error) {
  at('reveal-title').textContent = error.message;
  throw error;
}
