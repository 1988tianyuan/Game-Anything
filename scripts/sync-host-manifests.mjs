import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const file = (relative) => new URL(relative, root);
const readJSON = (relative) => JSON.parse(readFileSync(file(relative), 'utf8'));
const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });

const {
  name, version, description, shortDescription, author, homepage, license, keywords,
  skills, codex, gemini,
} = readJSON('integrations/manifest.json');
const packageVersion = readJSON('package.json').version;
if (version !== packageVersion) {
  console.error(`Host manifest version ${version} must match package.json (${packageVersion}).`);
  process.exit(1);
}

const identity = { name, version, description };
const metadata = { author, ...(homepage ? { homepage } : {}), license, keywords };
const marketplace = {
  name: `${name}-marketplace`,
  owner: author,
  description: shortDescription,
  plugins: [{ name, source: './', description }],
};
const manifests = {
  '.claude-plugin/plugin.json': { ...identity, ...metadata, skills: [skills] },
  '.claude-plugin/marketplace.json': marketplace,
  '.codex-plugin/plugin.json': {
    ...identity, license, keywords, skills: [skills],
    interface: {
      displayName: author.name,
      shortDescription,
      defaultPrompt: codex.defaultPrompt,
      ...(homepage ? { websiteURL: homepage } : {}),
    },
  },
  '.codebuddy-plugin/plugin.json': { ...identity, ...metadata, skills: [skills] },
  '.codebuddy-plugin/marketplace.json': marketplace,
  'gemini-extension.json': { ...identity, contextFileName: gemini.contextFileName },
};

for (const [relative, manifest] of Object.entries(manifests)) {
  const target = file(relative);
  const expected = JSON.stringify(manifest, null, 2) + '\n';
  if (!check) {
    mkdirSync(new URL('.', target), { recursive: true });
    writeFileSync(target, expected);
    continue;
  }
  try {
    if (readFileSync(target, 'utf8') === expected) continue;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  console.error(`Host manifest drift: ${relative}`);
  process.exitCode = 1;
}
if (process.exitCode) console.error('Regenerate with node scripts/sync-host-manifests.mjs');
