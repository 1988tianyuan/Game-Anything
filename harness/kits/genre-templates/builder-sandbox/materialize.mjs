import { readFileSync } from 'node:fs';
import path from 'node:path';
import { productionFiles } from '../production.mjs';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const integers = { type: 'integer' };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties });
const schema = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integers]));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['zh-CN', 'en'];
const text = (value) => typeof value === 'string' && value.trim();

const def = {
  title: 'Builder Sandbox', workflow: 'builder-route', dimension: '2d', style: 'blueprint',
  camera: 'Top-down work board showing candidate links and the finished path',
  palette: ['#f3e9be', '#fcf5dc', '#26493d', '#27624d', '#ffffff', '#8e302e', '#34694d', '#8aa477', '#354f39', '#b0bc82'],
  capability: 'budgeted-network-planning', goal: 'Find a connected route that satisfies terrain requirements within a cost budget.',
  action: 'place-1-0', next: 'place-1-1',
  actions: [0, 1, 2].flatMap((r) => [0, 1].map((k) => `place-${r}-${k}`)).concat('undo', 'test', 'next', 'wait'),
  observation: { ...schema('round good bad target cost weak moves budget tolerance stars'), board: array(array(integers)),
    path: array(object(schema('row kind'))), review: { type: 'boolean' } },
};

function validate(theme, config) {
  const list = (value) => Array.isArray(value) && value.length === 2 && value.every(text);
  const keys = ['title', 'subtitle', 'about', 'goal', 'first', 'confirm', 'next', 'tip'];
  if (!slug.test(theme.id) || !text(theme.world) || !list(theme.art?.symbols) ||
      !langs.every((lang) => list(theme.locales?.[lang]?.objects) && list(theme.locales[lang].names) &&
        keys.every((key) => text(theme.locales[lang][key])))) {
    throw new Error('Theme needs an ID, world, two art symbols and complete en/zh-CN text');
  }
  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  if (!integer(config.rounds, 8, 24) || !integer(config.browserTier, 0, 2) || config.targets?.length !== 3 ||
      !config.targets.every((goal) => integer(goal, 1, config.rounds)) || !integer(config.length, 3, 6) ||
      !Number.isFinite(config.roughness) || config.roughness < 0 || config.roughness > 1) {
    throw new Error('Rules need a valid run length, browser tier, three reachable targets, 3–6 columns and roughness 0–1');
  }
}

// Every move is either one placement, an undo, a test or advancing to the next job. No action has a per-turn use limit,
// so the per-turn limit check does not apply (ux.turnLimits: false).
const ux = { turnLimits: false };

export function builderSandboxFiles(family, name, root, config, theme, options, styleFiles, dependencies) {
  const { readShared, compile, repo } = dependencies;
  const read = (...parts) => readFileSync(path.join(...parts), 'utf8');
  validate(theme, config);
  const { css, pack, look } = styleFiles(theme, def);
  const authoredTitles = Object.fromEntries(langs.map((lang) => [lang, theme.locales[lang].title]));
  if (options.title) theme.locales.en.title = options.title;
  if (options.titleZh) theme.locales['zh-CN'].title = options.titleZh;
  const lines = name === 'default'
    ? JSON.parse(read(repo, 'harness/skills/ga-narrative/line-sets', family + '.json')) : null;
  const { locales: lineCopy, ...cues } = lines ?? {};
  const copy = JSON.parse(readShared('copy.json'));
  const locales = Object.fromEntries(langs.map((lang) => [lang, { ...copy[lang], ...theme.locales[lang], ...lineCopy?.[lang] }]));
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: def.action, prompt: 'first', confirm: 'confirm' },
    { action: def.next, prompt: 'next', confirm: 'openingDone' },
  ] };
  const placements = def.actions.filter((id) => id.startsWith('place-'));
  const animCases = ['place-1-0', 'place-1-1', 'place-2-0'].map((action) => ({ id: 'opening-' + action, seed: 1, prefix: [], action }));
  const addCase = (phase, action, prefix) => animCases.push({ id: phase + '-' + action, seed: 1, prefix, action });
  for (const action of [...placements, 'undo', 'test'].filter((id) => !animCases.some((row) => row.action === id))) {
    addCase('opening', action, [def.action]);
  }
  const review = [def.action, 'test'];
  addCase('commission', 'next', review);
  for (const action of placements) addCase('commission', action, [...review, 'next']);
  for (const action of ['undo', 'test']) addCase('commission', action, [...review, 'next', def.action]);
  const target = config.targets[config.browserTier];
  const firstlook = Object.fromEntries(langs.map((lang) => {
    const local = locales[lang];
    return [lang, {
      about: [...new Set([local.about, local.title, authoredTitles[lang]])],
      goal: [local.goal.replaceAll('{target}', target).replaceAll('{rounds}', config.rounds)],
      firstAction: [local.objects[0], local.firstSpot],
      confirmed: [local.confirm],
      nextAction: [local.objects[1], local.nextSpot],
    }];
  }));
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', genre: def.title,
    workflow: def.workflow, entry: 'game/index.html', domain: theme.world, knowledgeGoal: def.goal, minutes: 10,
    viewport: { width: 1280, height: 800 },
    look, art: { line: 'code', staging: { cases: [
      { id: 'first-piece', seed: 1, prefix: [], action: def.action, actor: 'installer' },
      { id: 'heavy-piece', seed: 1, prefix: [def.action], action: def.next, actor: 'installer' },
      // Seed 1 marks the second middle joint, so this route passes: light, heavy, light, light.
      { id: 'route-test', seed: 1, prefix: [def.action, def.next, 'place-1-0', 'place-1-0'], action: 'test', actor: 'groundskeeper' },
    ] } },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    onboarding: { firstAction: def.action },
    firstlook,
    anim: { cases: animCases },
    life: { cast: 'ensemble', dialogue: 'npc-exchange', depth: 'spatial' },
    ux,
    i18n: { default: 'zh-CN', locales: langs, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: { version: 1, observationSpace: object(def.observation),
      actionSpace: Object.fromEntries(def.actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: 2, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: def.capability, description: def.goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'successful rounds'] },
        leakCheck: 'Change unrevealed future rounds and RNG while keeping the current round visible.' }],
    },
  };
  const knowledge = JSON.parse(read(root, 'design', 'knowledge.json'));
  const levels = JSON.parse(read(root, 'design', 'levels.json'));
  const env = `# ${manifest.title}\n\n${def.goal}\n\nUse \`ga env\` or \`ga arena\`. Three tiers change the board or the margin for error. The observation includes the current round and excludes future rounds and RNG. The rules-based verifier compares successful rounds with the displayed goal after the full run.\n`;
  const requirements = { version: 1, frozen: true, requirements: [
    { id: 'R1', source: 'template',
      text: 'The named first action advances the live rules and succeeds.',
      check: { kind: 'state', seed: 1, script: [def.action], expect: 'st === "playing" && s.turn === 1 && s.ok' } },
    { id: 'R2', source: 'template',
      text: 'A newcomer can understand the goal and first action on the opening screen in both locales.',
      check: { kind: 'visual' } },
    { id: 'R3', source: 'template',
      text: 'Play on both screen sizes, reach an ending, and resume a paused run.',
      check: { kind: 'play' } },
  ] };
  const domain = read(root, 'rules/domain.js');
  const common = readShared('environment.js');
  const rules = compile(config, common, domain);
  return {
    ...productionFiles({ config, manifest, theme, levels: levels.beats, knowledge, rules, kernel: readShared('ga-kernel.js') }),
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': env,
    'build-rules.mjs': readShared('build-rules.mjs'),
    'theme.json': json(theme),
    'design/levels.json': json(levels),
    'design/knowledge.json': json(knowledge),
    'game/index.html': readShared('index.html').replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack?.id || 'template-default'}">`),
    'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'game/graybox.css': css,
    'game/tutorial.mjs': read(repo, 'harness/skills/ga-ux-flow/kit/tutorial.mjs'),
    'game/tutorial.css': readShared('tutorial.css'),
    'game/cast.js': readShared('cast.js'),
    'game/presentation.js': `export default ${JSON.stringify({ tutorial, cues: lines ? cues : null })};\n`,
    'game/art-settings.js': `export default ${JSON.stringify({ slots: theme.art, pack: theme.pack })};\n`,
    'game/rules.js': rules,
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'agents/informed.mjs': readShared('informed.mjs'),
    'agents/policy.mjs': readShared('policy.mjs'),
    ...Object.fromEntries(langs.map((lang) => [`game/i18n/${lang}.json`, json(locales[lang])])),
    ...Object.fromEntries(['ga-kernel.js', 'shell.js', 'shell.css', 'sound.js', 'draw.js'].map((file) => [`game/${file}`, readShared(file)])),
    ...Object.fromEntries(['scene.js', 'scene.css'].map((file) => [`game/${file}`, read(root, 'game', file)])),
  };
}
