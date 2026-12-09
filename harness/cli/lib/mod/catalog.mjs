import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hostCheckStatus } from './verify.mjs';
import { ADAPTERS } from './adapters/index.mjs';

export const KIT = fileURLToPath(new URL('../../../kits/mods/', import.meta.url));
export const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const PUBLIC_TEMPLATE_KEYS = ['id', 'gameId', 'edition', 'stage', 'objectiveTags', 'aliases', 'actions', 'card', 'hostCheck', 'automation'];

export const readHosts = () => readJson(path.join(KIT, 'hosts.json')).hosts;

/** Template directories under templates/<gameId>/<edition>/<id>. */
export function templateDirs() {
  const root = path.join(KIT, 'templates');
  const dirs = [];
  for (const game of readdirSync(root)) {
    for (const edition of readdirSync(path.join(root, game))) {
      for (const id of readdirSync(path.join(root, game, edition))) {
        const dir = path.join(root, game, edition, id);
        if (existsSync(path.join(dir, 'template.json'))) dirs.push(dir);
      }
    }
  }
  return dirs.sort();
}

export async function loadTemplate(id) {
  const dir = templateDirs().find((candidate) => path.basename(candidate) === id);
  if (!dir) return null;
  const template = readJson(path.join(dir, 'template.json'));
  const module = await import(pathToFileURL(path.join(dir, 'content.mjs')).href);
  return { dir, template, module, knowledge: readJson(path.join(dir, 'knowledge.json')) };
}

/**
 * Releases from mod-releases/index.json. A release whose in-game run passed is verified; one marked
 * `"channel": "preview"` is listed as untested until that run passes. A release whose bytes do not line up,
 * or whose recorded in-game run failed, is left out.
 */
export function readReleases(root = path.join(REPO, 'mod-releases')) {
  const index = path.join(root, 'index.json');
  if (!existsSync(index)) return { releases: [], previews: [], problems: [] };
  const problems = [];
  const releases = [];
  const previews = [];
  const hosts = readHosts();
  for (const id of readJson(index).releases ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) { problems.push(`${id}: release ID must be a slug`); continue; }
    const dir = path.join(root, id);
    try {
      const release = readJson(path.join(dir, 'release.json'));
      const zip = readFileSync(path.join(dir, 'player.zip'));
      const sha256 = createHash('sha256').update(zip).digest('hex');
      if (release.id !== id) throw new Error('release.json id does not match its folder');
      if (release.sha256 !== sha256 || release.bytes !== zip.length) throw new Error('player.zip does not match release.json');
      const adapter = ADAPTERS[hosts.find((host) => host.gameId === release.gameId && host.edition === release.edition)?.adapter];
      if (adapter?.compiledDllPath) {
        const dllPath = adapter.compiledDllPath(release.checkRoot ?? release.root);
        if (release.compiledDll?.path !== dllPath) throw new Error('release needs a tester-built DLL');
        const dll = execFileSync('unzip', ['-p', path.join(dir, 'player.zip'), dllPath.replace(/[[\]*?]/g, '\\$&')]);
        if (createHash('sha256').update(dll).digest('hex') !== release.compiledDll.sha256) {
          throw new Error('compiled DLL does not match release.json');
        }
      }
      const check = hostCheckStatus(readJson(path.join(dir, 'host-check.json')), sha256, release.compiledDll);
      if (!existsSync(path.join(dir, 'INSTALL.md'))) throw new Error('INSTALL.md is missing');
      if (check.status === 'pass') releases.push({ ...release, dir });
      else if (release.channel === 'preview' && check.status === 'not_run') previews.push({ ...release, dir });
      else throw new Error(`host check is ${check.status}: ${check.problems.join('; ')}`);
    } catch (error) {
      problems.push(`${id}: ${error.message}`);
    }
  }
  return { releases, previews, problems };
}

/**
 * The part of the catalogue GameHub lists: only mods a player can download (a tested release or an untested
 * preview), and only games that have one. `ga mod match` keeps the full catalogue, so agents can still build the rest.
 */
export function hubCatalog(catalog) {
  const downloadable = new Set([...catalog.releases, ...catalog.previews].map((row) => `${row.gameId}/${row.templateId}`));
  const templates = catalog.templates.filter((row) => downloadable.has(`${row.gameId}/${row.id}`));
  const games = new Set(templates.map((row) => row.gameId));
  return { ...catalog, hosts: catalog.hosts.filter((row) => games.has(row.gameId)), templates };
}

/** The full catalogue used by `ga mod match`; GameHub serves its hubCatalog view. */
export function buildCatalog({ releasesRoot } = {}) {
  const hosts = readHosts().map(({ adapter, ...host }) => ({ ...host, adapter: Boolean(ADAPTERS[adapter]) }));
  const templates = templateDirs().map((dir) => readJson(path.join(dir, 'template.json'))).map((template) => Object.fromEntries(PUBLIC_TEMPLATE_KEYS.map((key) => [key, template[key]])));
  const { releases, previews, problems } = readReleases(releasesRoot);
  const row = ({ id, templateId, gameId, edition, target, locales, title, firstAction, installRole, bytes, sha256 }) => ({
    id, templateId, gameId, edition, target, locales, title, firstAction, installRole, bytes, sha256,
    downloadUrl: `mod-downloads/${id}/player.zip`,
  });
  return {
    // Untested builds sit in `previews`, apart from `releases`, so a reader that knows only releases never offers one as tested.
    catalog: { schemaVersion: 1, hosts, templates, releases: releases.map(row), previews: previews.map(row) },
    releaseDirs: [...releases, ...previews].map(({ id, dir }) => ({ id, dir })),
    problems,
  };
}
