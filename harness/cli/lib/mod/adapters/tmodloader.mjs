// Terraria tModLoader: mod source for ModSources/, built once with Develop Mods → Build + Reload.
import { csharpProblems } from './csharp.mjs';

const rootOf = (plan) => `GameAnything${plan.templateId.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}`;

export function files({ plan, content }) {
  const root = rootOf(plan);
  return { files: new Map(Object.entries(content).map(([name, body]) => [`${root}/${name}`, body])), root };
}

export function check(files, plan, rootArg, { ignore = new Set() } = {}) {
  const root = rootArg ?? rootOf(plan);
  const problems = [];
  const build = files.get(`${root}/build.txt`);
  if (!build || !/^displayName = .+$/m.test(String(build)) || !/^version = \d+(\.\d+)+$/m.test(String(build))) problems.push('build.txt needs displayName and version');
  if (!files.has(`${root}/${root}.csproj`)) problems.push(`missing ${root}.csproj`);
  const sources = [...files].filter(([name]) => name.endsWith('.cs'));
  const all = sources.map(([, body]) => String(body)).join('\n');
  problems.push(...sources.filter(([name]) => !ignore.has(name)).flatMap(([name, body]) => csharpProblems(body, name)));
  if ((all.match(/class \w+\s*:\s*Mod\b/g) ?? []).length !== 1) problems.push('needs exactly one Mod class');
  const ours = sources.filter(([name]) => !ignore.has(name)).map(([, body]) => String(body)).join('\n');
  const items = [...ours.matchAll(/class (\w+) : ModItem/g)].map((m) => m[1]);
  const hjson = [...files].filter(([name]) => name.endsWith('.hjson') && !ignore.has(name));
  if (items.length && !hjson.length) problems.push('no localization file names the items');
  for (const [name, body] of hjson) {
    for (const item of items) if (!new RegExp(`(?:"${item}"|\\b${item})\\s*:\\s*\\{`).test(String(body))) problems.push(`${name} has no name for ${item}`);
  }
  for (const item of items) {
    const block = ours.slice(ours.indexOf(`class ${item} : ModItem`));
    if (!/override string Texture/.test(block.slice(0, 400)) && ![...files.keys()].some((name) => name.endsWith(`/${item}.png`))) problems.push(`${item} has no texture`);
  }
  if (plan.templateId === 'tides') {
    const tide = files.get(`${root}/${plan.remix ? 'GameAnything/' : ''}OceanTides.cs`);
    for (const hook of ['PostUpdateWorld', 'NetSendLiquid', 'SaveWorldData', 'LoadWorldData', 'DisplayValue']) {
      if (!String(tide ?? '').includes(`${hook}(`)) problems.push(`OceanTides.cs is missing ${hook}`);
    }
    for (const locale of ['en-US', 'zh-Hans']) {
      const name = `${root}/Localization/OceanTides/${locale}_Mods.${root}.hjson`;
      let labels;
      try { labels = JSON.parse(String(files.get(name))).InfoDisplays?.OceanTide; } catch { /* Report missing or damaged labels below. */ }
      for (const label of ['DisplayName', 'High', 'Ebb', 'Low', 'Flood', 'NextLow']) {
        if (typeof labels?.[label] !== 'string' || !labels[label].trim()) problems.push(`${name} has no ${label} label`);
      }
      if (typeof labels?.NextLow === 'string' && !['{0}', '{1}'].every((field) => labels.NextLow.includes(field))) {
        problems.push(`${name} NextLow needs both the tide state and the time`);
      }
    }
  }
  return problems;
}

export function installSteps(plan, folder) {
  const zh = plan.locale === 'zh-CN';
  return {
    where: zh
      ? [`把 \`${folder}\` 文件夹放进 \`文档/My Games/Terraria/tModLoader/ModSources\`（Linux：\`~/.local/share/Terraria/tModLoader/ModSources\`）。`]
      : [`Put the \`${folder}\` folder in \`Documents/My Games/Terraria/tModLoader/ModSources\` (Linux: \`~/.local/share/Terraria/tModLoader/ModSources\`).`],
    start: zh
      ? ['启动 tModLoader → Workshop → Develop Mods → 找到这个模组 → Build + Reload。进入普通世界，去任一侧海岸。联机时，服务端与客户端都启用同一版本。']
      : ['Start tModLoader → Workshop → Develop Mods → find this mod → Build + Reload. Load a standard world and visit either coast. On a server, enable the same build on the server and clients.'],
    reset: zh
      ? ['海岸潮位基准随世界保存。可在模组设置里调整大潮振幅。', '在 Workshop → Manage Mods 停用。离开前请注意，最后保存的水位会留在世界中。']
      : ['Each coast’s reference level is saved with the world. Adjust the spring range in Mod Configuration.', 'Disable the mod in Workshop → Manage Mods. The last saved water level stays in the world.'],
  };
}

/** Add the generated source and translations to the player's existing mod. */
export function merge({ base, ours, baseName }) {
  const root = baseName;
  const files = new Map();
  for (const [name, body] of base) files.set(`${root}/${name}`, body);
  for (const [name, body] of ours.files) {
    const file = name.slice(ours.root.length + 1);
    if (['build.txt', 'description.txt'].includes(file) || file.endsWith('.csproj')) continue;
    const target = `${root}/${file.startsWith('Localization/') ? file : `GameAnything/${file}`}`;
    if (files.has(target)) throw new Error(`base already contains ${target}`);
    files.set(target, body);
  }
  return { files, root };
}
