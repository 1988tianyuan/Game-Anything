// Civilization VI: a mod folder for Documents/My Games/Sid Meier's Civilization VI/Mods.
import { luaProblems } from './lua.mjs';
import { createHash } from 'node:crypto';
import { pascal } from './minecraft-java.mjs';

export const gatheringStorm = '4873eb62-8ccc-4574-b784-dda455e74e68';
export const riverSiltActions = {
  UpdateDatabase: 'RiverSilt.sql',
  UpdateText: 'RiverSiltText.xml',
  UpdateIcons: 'RiverSiltIcons.sql',
  AddGameplayScripts: 'RiverSilt.lua',
};

const section = (xml, tag) => xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '';
const fileRows = (xml) => [...xml.matchAll(/<File>\s*([^<]+?)\s*<\/File>/g)].map((row) => row[1]);
const needsStorm = (xml) => section(xml, 'Dependencies').includes(gatheringStorm);

export function files({ plan, content }) {
  const root = `GameAnything${pascal(plan.templateId)}`;
  return { files: new Map(Object.entries(content).map(([name, body]) => [`${root}/${name}`, body])), root };
}

export function check(files, plan, rootArg, { ignore = new Set() } = {}) {
  const root = rootArg ?? `GameAnything${pascal(plan.templateId)}`;
  const modinfo = [...files].find(([name]) => name.startsWith(`${root}/`) && name.endsWith('.modinfo'));
  if (!modinfo) return ['missing .modinfo'];
  const xml = String(modinfo[1]);
  const problems = [];
  if (!/<Mod id="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}" version="\d+">/.test(xml)) problems.push('.modinfo needs a GUID mod id');
  for (const tag of ['Properties', 'InGameActions', 'Files', 'Name']) {
    if ((xml.match(new RegExp(`<${tag}>`, 'g')) ?? []).length !== (xml.match(new RegExp(`</${tag}>`, 'g')) ?? []).length || !xml.includes(`<${tag}>`)) problems.push(`.modinfo <${tag}> is missing or unbalanced`);
  }
  for (const file of fileRows(xml)) if (!files.has(`${root}/${file}`)) problems.push(`.modinfo lists missing ${file}`);
  if (plan.templateId === 'river-silt') {
    if (!needsStorm(xml)) problems.push('River Silt requires Gathering Storm');
    const inventory = fileRows(section(xml, 'Files'));
    const actions = section(xml, 'InGameActions');
    for (const [tag, file] of Object.entries(riverSiltActions)) {
      const path = inventory.find((name) => name === file || name === `GameAnything/${file}`);
      const linked = [...actions.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))]
        .some((action) => fileRows(action[1]).includes(path));
      if (!path || !linked) problems.push(`River Silt needs ${file} in Files and ${tag}`);
    }
  }
  for (const [name, body] of files) if (name.endsWith('.lua') && !ignore.has(name)) problems.push(...luaProblems(body, name));
  return problems;
}

export function installSteps(plan, folder) {
  const zh = plan.locale === 'zh-CN';
  return {
    where: zh
      ? [`把 \`${folder}\` 文件夹放进 \`文档/My Games/Sid Meier's Civilization VI/Mods\`（macOS：\`~/Library/Application Support/Sid Meier's Civilization VI/Sid Meier's Civilization VI/Mods\`）。`]
      : [`Put the \`${folder}\` folder in \`Documents/My Games/Sid Meier's Civilization VI/Mods\` (macOS: \`~/Library/Application Support/Sid Meier's Civilization VI/Sid Meier's Civilization VI/Mods\`).`],
    start: zh
      ? ['在附加内容中启用这个 Mod 和「风云变幻」，开一局标准游戏或继续已启用此 Mod 的存档。', '打开地块产出显示，比较已建成大坝上下游的泛滥平原。']
      : ['Enable this mod and Gathering Storm in Additional Content. Start a standard game or continue a save created with this mod.', 'Turn on tile yields and compare floodplains above and below a completed Dam.'],
    reset: zh
      ? ['换一张地图，试试不同的坝址。', `在附加内容里停用或删除 \`${folder}\` 即可移除。已用这个 Mod 的存档需要它才能读取。`]
      : ['Try a different Dam site on another map.', `Disable or delete \`${folder}\` to remove the mod. Saves made with the mod need it to load.`],
  };
}

function append(xml, tag, rows) {
  if (xml.includes(`</${tag}>`)) return xml.replace(new RegExp(`[ \\t]*</${tag}>`), `${rows}\n  </${tag}>`);
  const block = `<${tag}>\n${rows}\n  </${tag}>`;
  const empty = new RegExp(`<${tag}\\s*/>`);
  return empty.test(xml) ? xml.replace(empty, block) : xml.replace('</Mod>', `  ${block}\n</Mod>`);
}

/** Remix the player's files with the gameplay data, scripts, and dependencies. */
export function merge({ base, ours, baseName }) {
  const root = `${baseName}GameAnything`;
  const files = new Map();
  const [modinfoName, modinfoBody] = [...base].find(([name]) => name.endsWith('.modinfo')) ?? [];
  if (!modinfoName) throw new Error('the base mod has no .modinfo');
  for (const [name, body] of base) if (name !== modinfoName) files.set(`${root}/${name}`, body);
  const manifest = String([...ours.files].find(([name]) => name.endsWith('.modinfo'))[1]);
  const paths = fileRows(section(manifest, 'Files'));
  for (const path of paths) {
    const output = `${root}/GameAnything/${path}`;
    if (files.has(output)) throw new Error(`the base mod already contains GameAnything/${path}`);
    files.set(output, ours.files.get(`${ours.root}/${path}`));
  }
  const h = createHash('sha256').update(`game-anything-remix:${ours.root}:${modinfoBody}`).digest('hex');
  const guid = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  let xml = String(modinfoBody).replace(/<Mod id="[^"]+"/, `<Mod id="${guid}"`).replace(/<Name>([^<]*)<\/Name>/, '<Name>$1 + Game-Anything</Name>');
  const properties = section(xml, 'Properties');
  xml = properties.includes('<AffectsSavedGames>')
    ? xml.replace(/<AffectsSavedGames>[^<]*<\/AffectsSavedGames>/, '<AffectsSavedGames>1</AffectsSavedGames>')
    : append(xml, 'Properties', '    <AffectsSavedGames>1</AffectsSavedGames>');
  if (needsStorm(manifest) && !needsStorm(xml)) xml = append(xml, 'Dependencies', `    ${section(manifest, 'Dependencies').trim()}`);
  const inGame = section(manifest, 'InGameActions').trim().replaceAll('<File>', '<File>GameAnything/');
  xml = append(xml, 'InGameActions', `    ${inGame}`);
  xml = append(xml, 'Files', paths.map((file) => `    <File>GameAnything/${file}</File>`).join('\n'));
  files.set(`${root}/${root}.modinfo`, xml);
  return { files, root };
}
