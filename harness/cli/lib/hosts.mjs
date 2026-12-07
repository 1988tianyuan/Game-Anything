// The coding agents Game-Anything supports, read from integrations/hosts.json.
// The installer, ga doctor, review sessions, plugin manifests and the host tables in the docs all use this list.
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const registry = JSON.parse(readFileSync(path.join(ROOT, 'integrations/hosts.json'), 'utf8'));

export const PACKAGE = Object.freeze(registry.package);
export const HOSTS = Object.freeze(registry.hosts.map((host) => Object.freeze(host)));
export const HOST_IDS = Object.freeze(HOSTS.map((host) => host.id));
/** Hosts with a session adapter that starts an independent review itself (`ga session --run`). */
export const REVIEW_HOSTS = Object.freeze(HOSTS.filter((host) => host.review).map((host) => host.id));
/** Hosts that first-look, visual judge, arena and evolution can call as a model. */
export const MODEL_HOSTS = Object.freeze(HOSTS.filter((host) => host.model).map((host) => host.id));
export const INSTRUCTIONS_FILE = registry.instructions;

export function findHost(id) {
  const found = HOSTS.find((entry) => entry.id === id);
  if (!found) throw new Error(`unknown host ${id}`);
  return found;
}

const VARIABLE = /\$\{([A-Z_][A-Z0-9_]*(?:\|[A-Z_][A-Z0-9_]*)*)(?::-([^}]*))?\}/g;

/**
 * Expands `${A|B:-default}` from the environment: the first variable that is set, else the default.
 *
 * Returns:
 *   The expanded text, or null when a variable is unset and has no default.
 */
export function expand(spec, env = process.env) {
  let missing = false;
  const text = spec.replace(VARIABLE, (_, names, fallback) => {
    const value = names.split('|').map((name) => env[name]?.trim()).find(Boolean) ?? fallback;
    if (value === undefined) missing = true;
    return value ?? '';
  });
  return missing ? null : text;
}

/** Resolves a registry path: `~` is the home folder, relative paths start at the workspace. */
export function resolvePath(spec, { cwd = process.cwd(), home = os.homedir(), env = process.env } = {}) {
  const text = expand(spec, env);
  if (text === null) return null;
  if (text === '~' || text.startsWith('~/')) return path.join(home, text.slice(1));
  return path.resolve(cwd, text);
}

/** Folders the host searches for skills, most specific first. */
export function skillRoots(entry, context) {
  return entry.skills.search.map((spec) => resolvePath(spec, context)).filter(Boolean);
}

/** Commands to try for the host's CLI, in order. */
export function hostCommands(entry, env = process.env) {
  return entry.cli.map((spec) => expand(spec, env)).filter(Boolean);
}

/** The workspace instructions file for a host: the shared text with the host's front matter and suffix. */
export function instructionsText(entry = {}) {
  const body = readFileSync(path.join(ROOT, INSTRUCTIONS_FILE), 'utf8');
  const { frontMatter, suffix } = entry.instructions ?? {};
  const head = frontMatter ? `---\n${Object.entries(frontMatter).map(([key, value]) => `${key}: ${value}`).join('\n')}\n---\n\n` : '';
  return head + body + (suffix ? `\n${suffix}\n` : '');
}
