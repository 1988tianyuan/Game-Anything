import { spawnSync } from 'node:child_process';
import { accessSync, constants, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artLines } from './assets.mjs';
import { engineInventory, reportEngines } from './doctor-engines.mjs';
import { describeImageHost, isModelHost } from './review-host.mjs';
import { loadPackage, UsageError } from './runtime.mjs';
import { hostLogin, WORKBUDDY_BIN, WORKBUDDY_ENV } from './session.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const GEMINI_MANIFEST = 'gemini-extension.json';
const PROJECT_ADAPTERS = {
  gemini: ['GEMINI.md'],
  cursor: ['.cursor/rules/game-anything.mdc'],
  opencode: ['.opencode/commands/game-anything.md'],
  copilot: ['.github/copilot-instructions.md'],
};

function readableFile(file) {
  try {
    accessSync(file, constants.R_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

// nanobot drops a skill whose real path leaves its skill folder, so installer links do not count for it.
function insideRoot(root, file) {
  try {
    const inside = path.relative(realpathSync(root), realpathSync(file));
    return !inside.startsWith('..') && !path.isAbsolute(inside);
  } catch {
    return false;
  }
}

function checkSkills(names, roots, { contained = false } = {}) {
  const usable = (root, name) => {
    const file = path.join(root, name, 'SKILL.md');
    return readableFile(file) && (!contained || insideRoot(root, file));
  };
  const missing = names.filter((name) => !roots.some((root) => usable(root, name)));
  return { ok: names.length > 0 && !missing.length, found: names.length - missing.length, missing, roots, contained };
}

function checkGeminiManifest(root) {
  try {
    const manifest = JSON.parse(readFileSync(path.join(root, GEMINI_MANIFEST), 'utf8'));
    return manifest.name === 'game-anything' && typeof manifest.version === 'string'
      && typeof manifest.contextFileName === 'string'
      && readableFile(path.join(root, manifest.contextFileName));
  } catch {
    return false;
  }
}

function probe(bin, args, cwd, env) {
  return spawnSync(bin, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10000,
  });
}

function checkHost(bin, cwd, env) {
  const result = probe(bin, ['--version'], cwd, env);
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n');
  const version = output.match(/\b\d+\.\d+\.\d+(?:[-+][\w.-]+)?\b/)?.[0] ?? null;
  return { installed: result.error?.code !== 'ENOENT', version: result.status === 0 ? version : null, login: 'unknown' };
}

async function checkBrowser(manifest) {
  const { launchBrowser } = await import('./runtime.mjs');
  const { browser, ...launch } = await launchBrowser(undefined, { manifest });
  if (!browser) return { ok: false, ...launch, error: launch.message };
  try {
    return { ok: true, ...launch, version: browser.version() };
  } finally {
    await browser.close();
  }
}

/** Inspect skill locations and adapter files for a workspace. */
export function skillInventory(cwd, home = os.homedir()) {
  const source = path.join(REPO, 'harness/skills');
  const names = readdirSync(source).filter((name) => readableFile(path.join(source, name, 'SKILL.md'))).sort();
  const workbuddyProject = path.resolve(cwd, process.env.CODEBUDDY_PROJECT_CONFIG_DIR?.trim() || '.codebuddy');
  const workbuddyHome = process.env.WORKBUDDY_CONFIG_DIR?.trim() || process.env.CODEBUDDY_CONFIG_DIR?.trim();
  const workbuddyRoots = [path.join(workbuddyProject, 'skills'), path.join(home, '.workbuddy-ai', 'skills'), path.join(home, '.codebuddy', 'skills')];
  if (workbuddyHome) workbuddyRoots.push(path.resolve(cwd, workbuddyHome, 'skills'));
  const geminiHome = process.env.GEMINI_CLI_HOME?.trim() || home;
  const copilotConfig = process.env.COPILOT_HOME?.trim() || path.join(home, '.copilot');
  const opencodeConfig = process.env.XDG_CONFIG_HOME?.trim() || path.join(home, '.config');
  const agentRoots = [path.join(cwd, '.agents', 'skills'), path.join(home, '.agents', 'skills')];
  const claudeRoots = [path.join(cwd, '.claude', 'skills'), path.join(home, '.claude', 'skills')];
  const skills = {
    codex: checkSkills(names, agentRoots),
    workbuddy: checkSkills(names, workbuddyRoots),
    claude: checkSkills(names, claudeRoots),
    gemini: checkSkills(names, [path.join(cwd, '.gemini', 'skills'), path.join(geminiHome, '.gemini', 'skills'), ...agentRoots]),
    cursor: checkSkills(names, [path.join(cwd, '.cursor', 'skills'), path.join(home, '.cursor', 'skills'), ...agentRoots]),
    opencode: checkSkills(names, [path.join(cwd, '.opencode', 'skills'), path.join(opencodeConfig, 'opencode', 'skills'), ...claudeRoots, ...agentRoots]),
    copilot: checkSkills(names, [path.join(cwd, '.github', 'skills'), path.join(copilotConfig, 'skills'), claudeRoots[0], ...agentRoots]),
    nanobot: checkSkills(names, agentRoots, { contained: true }),
  };
  const adapters = {};
  for (const [host, files] of Object.entries(PROJECT_ADAPTERS)) {
    const missing = files.filter((file) => !readableFile(path.join(cwd, file)));
    if (host === 'gemini') {
      const packageRoot = path.join(cwd, 'node_modules', 'game-anything');
      if (![packageRoot, cwd].some(checkGeminiManifest)) {
        missing.push(`node_modules/game-anything/${GEMINI_MANIFEST} (with context file)`);
      }
    }
    adapters[host] = { ok: !missing.length, missing };
  }
  for (const [host, skill] of Object.entries(skills)) {
    const entryRoots = Object.hasOwn(PROJECT_ADAPTERS, host) ? skill.roots.slice(0, 2) : skill.roots;
    skill.entry = entryRoots.map((root) => path.join(root, 'ga-start/SKILL.md'))
      .find((file) => readableFile(file) && (!skill.contained || insideRoot(path.dirname(path.dirname(file)), file))) ?? null;
    skill.workingEntry = Boolean(skill.entry && adapters[host]?.ok !== false);
  }
  return { source: { path: source, count: names.length }, skills, adapters };
}

export async function doctor({ cwd = process.cwd(), pkg, host, requireBrowser = false, log = console.log } = {}) {
  const version = process.versions.node;
  const [major, minor] = version.split('.').map(Number);
  const node = { ok: major > 20 || (major === 20 && minor >= 10), version };
  const { source, skills, adapters } = skillInventory(cwd);
  if (host && !Object.hasOwn(skills, host)) throw new UsageError(`Unknown --host ${host}`);
  const manifest = pkg ? loadPackage(pkg).manifest : null;
  const setupChecks = Promise.all([checkBrowser(manifest), artLines()]);
  const hosts = {
    codex: checkHost('codex', cwd),
    workbuddy: checkHost(WORKBUDDY_BIN, cwd, WORKBUDDY_ENV),
    claude: checkHost('claude', cwd),
    gemini: checkHost('gemini', cwd),
    cursor: checkHost('cursor-agent', cwd),
    opencode: checkHost('opencode', cwd),
    copilot: checkHost('copilot', cwd, { COPILOT_AUTO_UPDATE: 'false' }),
    nanobot: checkHost('nanobot', cwd),
  };
  if (!hosts.cursor.installed) hosts.cursor = checkHost('agent', cwd);
  if (!hosts.cursor.installed) hosts.cursor = checkHost('cursor', cwd);
  if (!hosts.cursor.installed && process.env.GA_CURSOR_BIN) hosts.cursor = checkHost(process.env.GA_CURSOR_BIN, cwd);
  if (!hosts.cursor.installed && process.platform === 'darwin') {
    hosts.cursor = checkHost('/Applications/Cursor.app/Contents/Resources/app/bin/cursor', cwd);
  }
  if (hosts.codex.version) hosts.codex.login = hostLogin('codex', cwd);
  if (hosts.claude.version) hosts.claude.login = hostLogin('claude', cwd);
  const [browser, art] = await setupChecks;

  log(`Node.js: ${version}${node.ok ? '' : ' (upgrade to Node.js 20.10 or newer)'}`);
  const { channel } = browser;
  const browserName = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' }[browser.engine] ?? browser.engine;
  log(`Headless runtime: ${node.ok ? 'PASS' : 'FAIL'}`);
  if (manifest) log(`Package browser probe: ${manifest.id} (${manifest.engine ?? 'plain'})`);
  log(`Playwright ${browserName}${channel ? ` (${channel})` : ''}: ${browser.ok ? browser.version : browser.error}`);
  log(`Repository skills: ${source.count} (${source.path})`);
  const modelHosts = Object.fromEntries(Object.entries(hosts).filter(([host]) => isModelHost(host))
    .map(([host, status]) => [host, { configured: status.installed, available: status.installed && status.login !== 'logged-out' }]));
  const command = describeImageHost('command');
  modelHosts.command = { configured: command.ok, available: null, ...(command.why && { why: command.why }) };
  log('Model hosts: ' + Object.entries(modelHosts).map(([host, status]) =>
    `${host} (${status.configured ? 'configured' : 'not configured'})`).join(', '));
  log('Model host override: command:<argv> reads the prompt on stdin and emits JSON on stdout.');
  for (const [host, status] of Object.entries(hosts)) {
    const login = host === 'workbuddy' && status.installed ? 'unknown (no read-only CLI login status)' : status.login;
    log(`${host}: ${status.version ?? (status.installed ? 'version check failed' : 'not installed')}; login ${login}`);
    const cli = host === 'cursor' ? 'cursor-agent (or agent or cursor)' : host;
    if (!status.installed) log(`  Fix: install ${host === 'workbuddy' ? 'the desktop host in /Applications' : `the ${cli} CLI on PATH`} if you use this host.`);
    if (status.login === 'logged-out') log(`  Fix: run ${host === 'codex' ? 'codex login' : 'claude auth login'} if you use this host.`);
    if (host === 'workbuddy' && status.version) log('  Check login in the desktop host if you use this host.');
    const discovery = skills[host];
    log(`  Installed skills: ${discovery.found}/${source.count} (${discovery.roots.join(', ')})`);
    if (!discovery.ok) {
      log(`  Missing: ${discovery.missing.join(', ') || 'source skills'}`);
      if (discovery.contained) log('  nanobot ignores linked skills; it needs copies inside the skill folder.');
    }
    log(`  ga-start: ${discovery.workingEntry ? discovery.entry : 'entry unavailable'}`);
    const adapter = adapters[host];
    if (adapter) log(`  Workspace adapter: ${adapter.ok ? 'present' : `missing ${adapter.missing.join(', ')}`}`);
    if (!discovery.ok || adapter?.ok === false) log(`  Fix: run bash node_modules/game-anything/scripts/install.sh . --${host}.`);
  }

  for (const line of ['code', 'open']) {
    const status = art[line];
    log(`Art ${line}: ${status.ok ? 'available' : 'unavailable'} (${status.why})`);
  }
  log(`Art gen CLI: ${art.gen.cli.why}`);
  log(`Art gen host tools: ${art.gen.host.status} (${art.gen.host.why})`);
  if (!art.open.ok) log('  Fix for open art: check access to the configured open-asset catalogue, or use another art line.');

  const engines = engineInventory({ cwd });
  reportEngines(engines, log);
  const ok = node.ok && (!requireBrowser || browser.ok) && (!host || skills[host].workingEntry);
  return { ok, headless: { ok: node.ok }, browser, node, ...(browser.engine === 'chromium' && { chromium: browser }), source, skills, hosts, modelHosts, adapters, art, engines };
}
