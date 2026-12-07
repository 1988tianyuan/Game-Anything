// The coding agents Game-Anything supports, from hosts.json beside this file.
// ga doctor, review sessions, model hosts, plugin manifests and the host tables in the docs read this list.
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const registry = JSON.parse(readFileSync(new URL('./hosts.json', import.meta.url), 'utf8'));

export const PACKAGE = Object.freeze(registry.package);
export const HOSTS = Object.freeze(registry.hosts.map((entry) => Object.freeze(entry)));
/** Hosts with a session adapter that starts an independent review itself (`ga session --run`). */
export const REVIEW_HOSTS = Object.freeze(HOSTS.filter((entry) => entry.review).map((entry) => entry.id));
/** Hosts that first-look, visual judge, arena and evolution can call as a model. */
export const MODEL_HOSTS = Object.freeze(HOSTS.filter((entry) => entry.model).map((entry) => entry.id));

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

/** Folders the host searches for skills, in its own order: `~` is the home folder, other paths start at cwd. */
export function skillRoots(entry, { cwd = process.cwd(), home = os.homedir(), env = process.env } = {}) {
  return entry.search.map((spec) => expand(spec, env)).filter((text) => text !== null)
    .map((text) => text === '~' || text.startsWith('~/') ? path.join(home, text.slice(1)) : path.resolve(cwd, text));
}

/** Commands to try for the host's CLI, in order. */
export function hostCommands(entry, env = process.env) {
  return entry.cli.map((spec) => expand(spec, env)).filter(Boolean);
}
