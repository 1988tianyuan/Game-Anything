// Generate the host files from harness/cli/lib/hosts.json: the plugin manifests and the host tables
// in integrations/HOSTS.md, README.md and README_zh.md (between <!-- hosts:NAME --> markers).
//   node scripts/sync-hosts.mjs          write them
//   node scripts/sync-hosts.mjs --check  report drift without writing
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const file = (relative) => new URL(relative, root);
const read = (relative) => readFileSync(file(relative), 'utf8');
const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });

const registry = JSON.parse(read('harness/cli/lib/hosts.json'));
const { name, version, description, shortDescription, author, homepage, license, keywords, skills, codexPrompts } = registry.package;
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
const outputs = {
  '.claude-plugin/plugin.json': { ...identity, ...metadata, skills: [skills] },
  '.claude-plugin/marketplace.json': marketplace,
  '.codex-plugin/plugin.json': {
    ...identity, license, keywords, skills: [skills],
    interface: {
      displayName: author.name,
      shortDescription,
      defaultPrompt: codexPrompts,
      ...(homepage ? { websiteURL: homepage } : {}),
    },
  },
  '.codebuddy-plugin/plugin.json': { ...identity, ...metadata, skills: [skills] },
  '.codebuddy-plugin/marketplace.json': marketplace,
  'gemini-extension.json': { ...identity, contextFileName: 'integrations/instructions.md' },
};
for (const [relative, manifest] of Object.entries(outputs)) outputs[relative] = json(manifest);

const code = (text) => `\`${text}\``;
const yes = (value) => value ? '✓' : '—';
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const capabilities = (head) => table(head, hosts.map((entry) => [entry.name, yes(entry.review), yes(entry.model)]));
const BLOCKS = {
  'integrations/HOSTS.md': {
    support: table(['Tool', 'Reads skills from', 'Reads instructions from', 'Automated review', 'Model host'],
      hosts.map((entry) => [entry.name, code(entry.skills), code(entry.instructions), yes(entry.review), yes(entry.model)])),
  },
  'README.md': { readme: capabilities(['Tool', 'Automated review', 'Model host']) },
  'README_zh.md': { readme: capabilities(['工具', '自动评审', '模型裁判']) },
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
