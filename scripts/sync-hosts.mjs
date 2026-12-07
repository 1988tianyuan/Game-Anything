// Generate every host file from integrations/hosts.json and integrations/instructions.md:
// the plugin manifests, the repository's own Copilot instructions, and the host tables in
// integrations/HOSTS.md, README.md and README_zh.md (between <!-- hosts:NAME --> markers).
//   node scripts/sync-hosts.mjs          write them
//   node scripts/sync-hosts.mjs --check  report drift without writing
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const file = (relative) => new URL(relative, root);
const read = (relative) => readFileSync(file(relative), 'utf8');
const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });

const registry = JSON.parse(read('integrations/hosts.json'));
const { name, version, description, shortDescription, author, homepage, license, keywords, skills } = registry.package;
const hosts = registry.hosts;
const packageVersion = JSON.parse(read('package.json')).version;
if (version !== packageVersion) {
  console.error(`Host manifest version ${version} must match package.json (${packageVersion}).`);
  process.exit(1);
}

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const identity = { name, version, description };
const metadata = { author, ...(homepage ? { homepage } : {}), license, keywords };
const marketplace = {
  name: `${name}-marketplace`,
  owner: author,
  description: shortDescription,
  plugins: [{ name, source: './', description }],
};
const codex = hosts.find((entry) => entry.id === 'codex');
const MANIFESTS = {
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
  'gemini-extension.json': { ...identity, contextFileName: registry.instructions },
};

const outputs = {};
for (const entry of hosts) {
  for (const manifest of entry.plugin ?? []) {
    if (!MANIFESTS[manifest]) throw new Error(`${entry.id}: no generator for plugin manifest ${manifest}`);
    outputs[manifest] = json(MANIFESTS[manifest]);
  }
}
outputs['.github/copilot-instructions.md'] = read(registry.instructions);

const code = (text) => `\`${text}\``;
const yes = (value, mark = '✓') => value ? mark : '—';
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const flag = (entry) => code(`--${entry.id}`);
const BLOCKS = {
  'integrations/HOSTS.md': {
    support: table(['Tool', 'Flag', 'Skills folder', 'Instructions file', 'Plugin manifest', 'Automated review', 'Model host'],
      hosts.map((entry) => [entry.name, flag(entry),
        code(entry.skills.dir) + (entry.skills.copy ? ' (copies)' : ''),
        ['AGENTS.md', entry.instructions?.path].filter(Boolean).map(code).join(', '),
        (entry.plugin ?? []).map(code).join(', ') || '—', yes(entry.review), yes(entry.model)])),
    start: table(['Tool', 'How to start'], hosts.map((entry) => [entry.name, entry.start])),
    review: table(['Tool', 'Show the owner', 'Tools to check before planning', 'Fresh session'],
      hosts.map((entry) => [entry.name, entry.show, entry.tools, entry.fresh])),
  },
  'README.md': {
    readme: table(['Tool', 'Flag', 'Automated review', 'Model host'],
      hosts.map((entry) => [entry.name, flag(entry), yes(entry.review), yes(entry.model)])),
  },
  'README_zh.md': {
    readme: table(['工具', '参数', '自动评审', '模型裁判'],
      hosts.map((entry) => [entry.name, flag(entry), yes(entry.review), yes(entry.model)])),
  },
};
for (const [relative, blocks] of Object.entries(BLOCKS)) {
  let text = read(relative);
  for (const [block, body] of Object.entries(blocks)) {
    const pattern = new RegExp(`(<!-- hosts:${block} -->\\n)[\\s\\S]*?(<!-- /hosts:${block} -->)`);
    if (!pattern.test(text)) throw new Error(`${relative} lacks the <!-- hosts:${block} --> block`);
    text = text.replace(pattern, (_, open, close) => open + body + "\n" + close);
  }
  outputs[relative] = text;
}

for (const [relative, expected] of Object.entries(outputs)) {
  const target = file(relative);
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
  console.error(`Host file drift: ${relative}`);
  process.exitCode = 1;
}
if (process.exitCode) console.error('Regenerate with node scripts/sync-hosts.mjs');
