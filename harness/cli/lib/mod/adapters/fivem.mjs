import { luaProblems } from './lua.mjs';

export function files({ plan, content }) {
  const root = `ga-${plan.templateId}`;
  return { files: new Map(Object.entries(content).map(([name, body]) => [`${root}/${name}`, body])), root };
}

export function check(files, plan, rootArg, { ignore = new Set() } = {}) {
  const root = rootArg ?? `ga-${plan.templateId}`;
  const manifest = files.get(`${root}/fxmanifest.lua`);
  if (!manifest) return ['missing fxmanifest.lua'];
  const text = String(manifest);
  const problems = [];
  if (!/^\s*fx_version (['"])(cerulean|bodacious|adamant)\1/m.test(text)) problems.push('fxmanifest.lua needs a current fx_version');
  if (!/^\s*game (['"])gta5\1/m.test(text)) problems.push("fxmanifest.lua must target game 'gta5'");
  const scripts = [...text.matchAll(/^[ \t]*(client|server|shared)_script[ \t]+(['"])([^'"]+)\2/gm)];
  if (plan.templateId === 'real-grip') {
    const prefix = root === 'ga-real-grip' ? '' : 'ga_';
    const expected = ['grip_config.lua', 'grip_model.lua', 'real_grip.lua'].map((name) => prefix + name);
    const actual = scripts.filter((row) => expected.includes(row[3])).map((row) => `${row[1]}:${row[3]}`);
    if (actual.join(',') !== expected.map((name) => `client:${name}`).join(',')) problems.push('fxmanifest.lua must load grip_config.lua, grip_model.lua, then real_grip.lua once each on the client');
  }
  for (const [, , script] of text.matchAll(/_script[ \t]+(['"])([^'"]+)\1/g)) if (!files.has(`${root}/${script}`)) problems.push(`fxmanifest.lua lists missing ${script}`);
  for (const [name, body] of files) if (name.endsWith('.lua') && !ignore.has(name)) problems.push(...luaProblems(body, name));
  const events = (pattern) => new Set([...[...files.values()].map(String).join('\n').matchAll(pattern)].map((m) => m[1]));
  const registered = events(/RegisterNetEvent\('([^']+)'/g);
  for (const event of events(/Trigger(?:Server|Client)Event\('(ga:[^']+)'/g)) if (!registered.has(event)) problems.push(`event ${event} is triggered but never registered`);
  return problems;
}

export function installSteps(plan, folder) {
  const zh = plan.locale === 'zh-CN';
  return {
    where: zh
      ? [`房主：把 \`${folder}\` 文件夹放进 FXServer 的 \`resources\` 目录，在 \`server.cfg\` 里加一行 \`ensure ${folder}\`。`]
      : [`Host: put the \`${folder}\` folder in the FXServer \`resources\` directory and add \`ensure ${folder}\` to \`server.cfg\`.`],
    start: zh
      ? ['用 FiveM 加入服务器，像平时一样开车。松开刹车时按 F7 查看含反应时间的停车线，踩脚刹时显示制动距离。停车线按键可在 FiveM 的按键绑定中更改。']
      : ['Join with FiveM and drive as usual. While coasting, hold F7 for a stop line with reaction time. Foot braking shows braking distance. The key is rebindable in FiveM Key Bindings.'],
    reset: zh
      ? [`编辑 \`${plan.remix ? 'ga_' : ''}grip_config.lua\` 后重启资源。指示点、停车线和乘客反应可分别开关。货箱默认关闭，开启 \`looseCargo\` 后才出现。`, `先执行 \`stop ${folder}\`，再从 \`server.cfg\` 删掉 \`ensure ${folder}\` 即可移除。`]
      : [`Edit \`${plan.remix ? 'ga_' : ''}grip_config.lua\` and restart the resource to change strength or toggle the dot, stop line, and passenger reactions. Set \`looseCargo\` to \`true\` to add the box.`, `To remove it, run \`stop ${folder}\` and delete \`ensure ${folder}\` from \`server.cfg\`.`],
  };
}

/** Remix adds the client scripts to the player's resource under ga_ names. */
export function merge({ base, ours, baseName }) {
  const root = `${baseName}-ga`;
  const files = new Map();
  for (const [name, body] of base) files.set(`${root}/${name}`, body);
  const add = [];
  for (const [name, body] of ours.files) {
    const file = name.slice(ours.root.length + 1);
    if (file === 'fxmanifest.lua') continue;
    if (base.has(`ga_${file}`)) throw new Error(`base already contains ga_${file}`);
    files.set(`${root}/ga_${file}`, body);
  }
  const manifest = String(ours.files.get(`${ours.root}/fxmanifest.lua`));
  for (const [, kind, file] of manifest.matchAll(/^(shared|server|client)_script '([^']+)'/gm)) add.push(`${kind}_script 'ga_${file}'`);
  files.set(`${root}/fxmanifest.lua`, `${String(base.get('fxmanifest.lua')).trimEnd()}\n\n-- Game-Anything\n${add.join('\n')}\n`);
  return { files, root };
}
