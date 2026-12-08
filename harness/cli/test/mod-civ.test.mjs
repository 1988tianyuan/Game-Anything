import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as adapter from '../lib/mod/adapters/civilization-vi.mjs';
import { loadTemplate } from '../lib/mod/catalog.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const { module: templateModule, template } = await loadTemplate('river-silt');
const plan = { templateId: template.id };
const defaults = template.defaults;
const request = { schemaVersion: 1, entry: 'game', gameId: 'civilization', edition: 'vi',
  gameVersion: '1.0.12', topic: 'river silt and delta erosion', locale: 'en' };
const run = (cwd, args, status = 0) => {
  const result = spawnSync(process.execPath, [cli, 'mod', ...args, '--json'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, status, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
};
const unzip = (zip, entry) => execFileSync('unzip', ['-p', zip, entry], { encoding: 'utf8' });

function workspace(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), 'ga-river-silt-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(path.join(cwd, 'request.json'), JSON.stringify(request));
  return cwd;
}

test('Civ VI request routes to River Silt and builds reproducible native packages', (t) => {
  const cwd = workspace(t);
  assert.equal(run(cwd, ['match', 'request.json']).candidates[0].templateId, 'river-silt');
  assert.equal(run(cwd, ['init', 'request.json', 'first']).templateId, 'river-silt');
  run(cwd, ['init', 'request.json', 'second']);
  const first = run(cwd, ['build', 'first']);
  const second = run(cwd, ['build', 'second']);
  assert.deepEqual(readFileSync(first.zip), readFileSync(second.zip));
  assert.equal(first.sha256, second.sha256);
  const verify = run(cwd, ['verify', 'first'], 1);
  assert.deepEqual(verify.checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  const text = unzip(first.zip, 'GameAnythingRiverSilt/RiverSiltText.xml');
  assert.match(text, /en_US"><Text>Soil Recovery/);
  assert.match(text, /zh_Hans_CN"><Text>土壤修复/);
  assert.match(unzip(first.zip, 'GameAnythingRiverSilt/RiverSilt.lua'), /local deltaErosion = true/);
});

test('parameters validate loss pace, temporary recovery and erosion cadence', (t) => {
  const cwd = workspace(t);
  run(cwd, ['init', 'request.json', 'ws']);
  for (const turnsPerLossStep of [0, 5, 1.5, '2']) {
    assert.match(templateModule.checkParams({ ...defaults, turnsPerLossStep }).join(), /turnsPerLossStep/);
  }
  for (const recoveryTurns of [3, 13, 5.5, '6']) {
    assert.match(templateModule.checkParams({ ...defaults, recoveryTurns }).join(), /recoveryTurns/);
  }
  for (const turnsPerErosionStep of [3, 17, 8.5, '8']) {
    assert.match(templateModule.checkParams({ ...defaults, turnsPerErosionStep }).join(), /turnsPerErosionStep/);
  }
  const parameters = path.join(cwd, 'ws', 'parameters.json');
  writeFileSync(parameters, JSON.stringify({ turnsPerLossStep: 0, recoveryTurns: 0, turnsPerErosionStep: 0, deltaErosion: 'false' }));
  const invalid = run(cwd, ['plan', 'ws'], 1);
  assert.match(invalid.problems.join(), /turnsPerLossStep/);
  assert.match(invalid.problems.join(), /recoveryTurns/);
  assert.match(invalid.problems.join(), /turnsPerErosionStep/);
  assert.match(invalid.problems.join(), /deltaErosion/);
  writeFileSync(parameters, JSON.stringify({ ...defaults, recoveryTurns: 9, turnsPerErosionStep: 12, deltaErosion: false }));
  const built = run(cwd, ['build', 'ws']);
  const script = unzip(built.zip, 'GameAnythingRiverSilt/RiverSilt.lua');
  assert.match(script, /local deltaErosion = false/);
  assert.match(script, /local recoveryTurns, erosionTurns = 9, 12/);
  const text = unzip(built.zip, 'GameAnythingRiverSilt/RiverSiltText.xml');
  assert.match(text, /for 9 turns/);
  assert.match(text, /持续 9 回合/);
});

test('native yield rules map one and two accrued steps to one and two Food', () => {
  const sql = templateModule.content(defaults, 'en')['RiverSilt.sql'];
  const levels = [...sql.matchAll(/\('GA_RIVER_SILT_LOSS_\d', 'PropertyMinimum', (\d)\)/g)].map((row) => Number(row[1]));
  assert.deepEqual(levels, [1, 2]);
  assert.equal((sql.match(/'Amount', -1/g) ?? []).length, 2);
  assert.equal((sql.match(/'YieldType', 'YIELD_FOOD'/g) ?? []).length, 2);
  assert.equal((sql.match(/INSERT INTO GameModifiers/g) ?? []).length, 2);
  assert.match(sql, /'PROJECT_ENHANCE_DISTRICT_INDUSTRIAL_ZONE'/);
});

test('adapter catches missing files, missing actions, missing expansion and malformed Lua', () => {
  const output = adapter.files({ plan, content: templateModule.content(defaults, 'en') });
  assert.deepEqual(adapter.check(output.files, plan, output.root), []);
  const manifest = `${output.root}/GameAnythingRiverSilt.modinfo`;
  const script = `${output.root}/RiverSilt.lua`;
  const sql = `${output.root}/RiverSilt.sql`;
  for (const [mutate, expected] of [
    [(f) => f.delete(sql), /missing RiverSilt\.sql/],
    [(f) => f.set(manifest, f.get(manifest).replace(/<UpdateDatabase.*?<\/UpdateDatabase>/, '')), /needs RiverSilt\.sql.*UpdateDatabase/],
    [(f) => f.set(manifest, f.get(manifest).replace(adapter.gatheringStorm, 'unused')), /requires Gathering Storm/],
    [(f) => f.set(script, 'if true then'), /block/],
  ]) {
    const files = new Map(output.files);
    mutate(files);
    assert.match(adapter.check(files, plan, output.root).join('\n'), expected);
  }
});

test('remix registers data, locale text and icons as well as Lua, retaining base files', (t) => {
  const cwd = workspace(t);
  writeFileSync(path.join(cwd, 'BetterMaps.modinfo'), `<Mod id="11111111-2222-3333-4444-555555555555" version="1">
  <Properties><Name>Better Maps</Name><AffectsSavedGames>0</AffectsSavedGames></Properties>
  <Dependencies/>
  <InGameActions><UpdateText id="T"><File>Text.xml</File></UpdateText></InGameActions>
  <Files><File>Text.xml</File></Files>
</Mod>\n`);
  writeFileSync(path.join(cwd, 'Text.xml'), '<GameData/>\n');
  execFileSync('zip', ['-q', 'BetterMaps.zip', 'BetterMaps.modinfo', 'Text.xml'], { cwd });
  run(cwd, ['remix', 'request.json', 'BetterMaps.zip', 'ws']);
  const build = run(cwd, ['build', 'ws']);
  const manifest = unzip(build.zip, 'BetterMapsGameAnything/BetterMapsGameAnything.modinfo');
  assert.match(manifest, /<UpdateText id="T"><File>Text.xml/);
  assert.match(manifest, /<AffectsSavedGames>1/);
  assert.ok(manifest.includes(adapter.gatheringStorm));
  for (const [action, file] of Object.entries(adapter.riverSiltActions)) {
    assert.ok(manifest.includes(`<${action} id="GA_RIVER_SILT_${action}"><File>GameAnything/${file}</File>`));
    assert.equal(unzip(build.zip, `BetterMapsGameAnything/GameAnything/${file}`), templateModule.content(defaults, 'en')[file]);
  }
  assert.equal(unzip(build.zip, 'BetterMapsGameAnything/Text.xml'), '<GameData/>\n');
  assert.deepEqual(run(cwd, ['verify', 'ws'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
});

const lua = process.env.GA_CIV_LUA ?? 'lua';
const luaAvailable = spawnSync(lua, ['-v']).status === 0;

// Execute the exact shipped gameplay script against host-shaped fixtures. The graph uses real
// hex adjacency on an axial grid, including a world seam. No Civ VI process is started here.
const fixture = `
local plots, flowByPlot, edges, floodplains, props, notifications = {}, {}, {}, {}, {}, {}
local turn, completed, pillaged = 0, false, false
local width, height = 8, 7
local dx, dy = {1, 1, 0, -1, -1, 0}, {-1, 0, 1, 1, 0, -1}
local function id(q, r) return r * width + q % width end
local function plot(q, r) return plots[id(q, r)] end
local methods = {}
function methods:GetX() return self.x end
function methods:GetY() return self.y end
function methods:GetIndex() return self.id end
function methods:IsLake() return self.lake end
function methods:IsWater() return self.water end
function methods:IsFlatlands() return not self.hills end
function methods:IsImpassable() return false end
function methods:IsOwned() return self.owner >= 0 end
function methods:IsCity() return false end
function methods:IsUnit() return self.unit end
function methods:IsRoute() return false end
function methods:GetOwner() return self.owner end
function methods:GetFeatureType() return self.feature end
function methods:GetResourceType() return self.resource or -1 end
function methods:GetImprovementType() return -1 end
function methods:GetDistrictType() return self.district end
function methods:GetWonderType() return -1 end
function methods:GetTerrainType() return self.water and 3 or 1 end
function methods:GetProperty(key) return self.properties[key] end
function methods:SetProperty(key, value) self.properties[key] = value end
function methods:GetRiverEFlowDirection() return (flowByPlot[self.id] or {})[1] end
function methods:GetRiverSEFlowDirection() return (flowByPlot[self.id] or {})[2] end
function methods:GetRiverSWFlowDirection() return (flowByPlot[self.id] or {})[3] end
for r = 0, height - 1 do
  for q = 0, width - 1 do
    local i = id(q, r)
    plots[i] = setmetatable({ id = i, x = q, y = r, owner = -1, district = -1,
      feature = -1, properties = {} }, { __index = methods })
  end
end
Map = {
  GetPlotByIndex = function(i) return plots[i] end,
  GetPlotCount = function() return width * height end,
  GetAdjacentPlot = function(q, r, d)
    local y = r + dy[d + 1]
    if y >= 0 and y < height then return plot(q + dx[d + 1], y) end
  end,
}
DirectionTypes = { DIRECTION_EAST = 1, DIRECTION_SOUTHEAST = 2,
  DIRECTION_SOUTHWEST = 3, NUM_DIRECTION_TYPES = 6 }
FlowDirectionTypes = { FLOWDIRECTION_NORTH = 0, FLOWDIRECTION_NORTHEAST = 1,
  FLOWDIRECTION_SOUTHEAST = 2, FLOWDIRECTION_SOUTH = 3,
  FLOWDIRECTION_SOUTHWEST = 4, FLOWDIRECTION_NORTHWEST = 5 }
local q = 7
local function edge(a, r, d, flow)
  local b = Map.GetAdjacentPlot(a % width, r, d)
  local i = id(a, r)
  flowByPlot[i] = flowByPlot[i] or {}
  flowByPlot[i][d] = flow
  -- Host edge records may list either bank first.
  edges[#edges + 1] = { b.id, i }
end
for r = 0, 3 do
  edge(q, r, 1, 3)
  if r < 3 then edge(q + 1, r, 3, 2) end
end
local dam, above = plot(q, 1), plot(q, 0)
local below, otherCity = plot(q, 2), plot(q + 1, 2)
local shore, protected, ocean = plot(q + 1, 3), plot(q, 3), plot(q, 4)
dam.district, below.owner, otherCity.owner = 2, 0, 0
protected.unit, ocean.water = true, true
for _, p in ipairs({ above, dam, below, otherCity, shore }) do floodplains[#floodplains + 1] = p.id end
GameInfo = {
  Projects = { PROJECT_GA_RIVER_SILT_RECOVERY = { Index = 42 } },
  Districts = { DISTRICT_DAM = { Index = 2 } },
  Terrains = { TERRAIN_COAST = { Index = 3 } },
  Types = { NOTIFICATION_GA_RIVER_SILT_EROSION = { Hash = 12345 } },
}
Game = {
  GetCurrentGameTurn = function() return turn end,
  GetProperty = function(key) return props[key] end,
  SetProperty = function(key, value) props[key] = value end,
}
RiverManager = {
  GetNumRivers = function() return 1 end,
  GetRiverByIndex = function(i, option)
    assert(i == 0 and option == "edges")
    return { TypeID = 81, Edges = edges }
  end,
  GetRiverForFloodplain = function(x, y) assert(plot(x, y).district == 2); return 81 end,
  GetFloodplainPlots = function(riverID) assert(riverID == 81); return floodplains end,
}
CityManager = { GetDistrictAt = function(x, y)
  assert(plot(x, y).district == 2)
  return { IsComplete = function() return completed end, IsPillaged = function() return pillaged end }
end }
Cities = { GetPlotPurchaseCity = function(i)
  return { GetID = function() return i == below.id and 10 or 11 end }
end }
TerrainBuilder = { SetTerrainType = function(p, terrain) assert(terrain == 3); p.water = true end }
PlayerManager = { GetAliveMajorIDs = function() return { 0, 1 } end }
local human = { IsHuman = function() return true end }
Players = { [0] = human, [1] = human }
PlayersVisibility = { [0] = { IsRevealed = function() return true end },
  [1] = { IsRevealed = function() return false end } }
NotificationManager = { SendNotification = function(player, kind, text, summary, x, y)
  assert(player == 0 and kind == 12345 and text == "LOC_GA_RIVER_SILT_EROSION" and summary == "")
  notifications[#notifications + 1] = plot(x, y)
end }
local onTurn, onProject
GameEvents = { OnGameTurnStarted = { Add = function(callback) onTurn = callback end } }
Events = { CityProjectCompleted = { Add = function(callback) onProject = callback end } }
local function tick(n) turn = n; onTurn() end
local function loss(p) return p:GetProperty("GA_RIVER_SILT_LOSS") or 0 end
`;

function model(params, assertions) {
  const script = templateModule.content(params, 'en')['RiverSilt.lua'];
  const input = `${fixture}\nlocal startScript = assert(load([==[${script}]==], 'RiverSilt.lua'))\nstartScript()\n${assertions}\n`;
  const result = spawnSync(lua, ['-'], { input, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || String(result.error));
}

const runtime = { skip: luaAvailable ? false : 'Lua runtime unavailable. Set GA_CIV_LUA to a Lua 5.3 executable.' };

test('shipped Lua uses flow across a mapped seam and expires each completed recovery independently', runtime, () => {
  model(defaults, `
tick(1); tick(2)
assert(loss(below) == 0 and loss(above) == 0)
completed = true
tick(3); startScript(); tick(3)
assert(loss(below) == 0 and loss(above) == 0)
tick(4)
assert(loss(below) == 1 and loss(otherCity) == 1 and loss(above) == 0 and loss(dam) == 0)
onProject(0, 10, 42, 0, 0, 0, true)
onProject(0, 10, 20, 0, 0, 0, false)
assert(loss(below) == 1)
tick(5); tick(6)
assert(loss(below) == 2 and loss(otherCity) == 2 and loss(above) == 0)
onProject(0, 10, 42, 0, 0, 0, false)
tick(7); tick(8)
assert(loss(below) == 1 and loss(otherCity) == 2)
onProject(0, 10, 42, 0, 0, 0, false)
onProject(0, 10, 42, 0, 0, 0, false)
tick(9); tick(10); startScript(); tick(10); tick(11)
assert(loss(below) == 0 and loss(otherCity) == 2 and loss(above) == 0)
assert(shore.water and not protected.water and #notifications == 1 and notifications[1] == shore)
assert(loss(shore) == 0)
tick(12); tick(13)
assert(loss(below) == 1)
tick(14)
assert(loss(below) == 2)
onProject(0, 10, 42, 0, 0, 0, false)
tick(15); tick(16); tick(17); tick(18); tick(19)
assert(loss(below) == 1)
tick(20)
assert(loss(below) == 2)
`);
});

test('pillage or removal stops fresh loss, recovery expiry and erosion while the Dam is inactive', runtime, () => {
  for (const disable of ['pillaged = true', 'dam.district = -1']) {
    model(defaults, `
completed = true
tick(1); tick(2)
assert(loss(below) == 1 and loss(otherCity) == 1)
onProject(0, 10, 42, 0, 0, 0, false)
${disable}
for n = 3, 12 do tick(n) end
assert(loss(below) == 0 and loss(otherCity) == 1 and #notifications == 0)
pillaged, dam.district = false, 2
tick(13)
assert(loss(below) == 1 and loss(otherCity) == 1 and #notifications == 0)
tick(14)
assert(loss(below) == 2 and loss(otherCity) == 2 and #notifications == 0)
for n = 15, 18 do tick(n) end
assert(shore.water and #notifications == 1)
`);
  }
});

test('legacy permanent recovery is converted to a temporary offset', runtime, () => {
  model({ ...defaults, recoveryTurns: 4 }, `
completed = true
below:SetProperty("GA_RIVER_SILT_RECOVERY", 2)
for n = 10, 13 do tick(n) end
assert(loss(below) == 0)
tick(14)
assert(loss(below) == 2)
`);
});

test('reverse flow moves the affected side and disabling erosion preserves eligible land', runtime, () => {
  model({ ...defaults, deltaErosion: false }, `
completed = true
for _, flows in pairs(flowByPlot) do
  for d, flow in pairs(flows) do flows[d] = (flow + 3) % 6 end
end
tick(1); tick(2)
assert(loss(above) == 1 and loss(below) == 0 and loss(dam) == 0)
`);
  model({ ...defaults, deltaErosion: false }, `
completed = true
for n = 1, 16 do tick(n) end
assert(not shore.water and not protected.water and #notifications == 0 and loss(below) == 2)
`);
});

test('a tributary does not take the upstream loss and ambiguous routes and lake mouths avoid erosion', runtime, () => {
  model(defaults, `
completed = true
edge(q, 2, 2, 1)
for n = 1, 8 do tick(n) end
assert(loss(below) == 0 and loss(otherCity) == 2 and shore.water)
`);
  model(defaults, `
completed = true
edge(q, 2, 2, 4)
for n = 1, 8 do tick(n) end
assert(loss(shore) == 0 and not shore.water and #notifications == 0)
`);
  model(defaults, `
completed = true
ocean.lake = true
for n = 1, 8 do tick(n) end
assert(loss(below) == 2 and not shore.water and #notifications == 0)
`);
});

test('a stranded unit blocks erosion, and a freed bank can erode once the interval has elapsed', runtime, () => {
  model(defaults, `
completed, shore.unit = true, true
for n = 1, 8 do tick(n) end
assert(not shore.water and not protected.water and #notifications == 0)
shore.unit = false
tick(9); startScript(); tick(9); tick(10)
assert(shore.water and not protected.water and #notifications == 1)
`);
});

test('two eligible banks erode at separate intervals, with a separate clock at each mouth', runtime, () => {
  model({ ...defaults, turnsPerErosionStep: 5 }, `
completed, protected.unit = true, false
-- Two Dams feed the first mouth, and a third feeds a separate mouth in the same river record.
plot(q + 1, 0).district = 2
local otherQ = 3
for r = 0, 3 do
  edge(otherQ, r, 1, 3)
  if r < 3 then edge(otherQ + 1, r, 3, 2) end
end
local secondDam, secondBank = plot(otherQ, 1), plot(otherQ, 3)
plot(otherQ, 4).water = true
tick(1); tick(2)
secondDam.district = 2
tick(3); tick(4)
assert(#notifications == 0)
tick(5); startScript(); tick(5)
assert(shore.water and not protected.water and not secondBank.water and #notifications == 1)
tick(6); tick(7)
assert(secondBank.water and #notifications == 2 and not protected.water)
tick(8); tick(9); tick(10)
assert(protected.water and #notifications == 3 and notifications[3] == protected)
tick(11); tick(12)
assert(#notifications == 4)
for n = 13, 20 do tick(n) end
assert(#notifications == 4)
`);
});

test('the gameplay script avoids Lua 5.2+ features that Civilization VI (Lua 5.1 based) lacks', () => {
  for (const [name, body] of Object.entries(templateModule.content(defaults, 'en'))) {
    if (!name.endsWith('.lua')) continue;
    const code = body.replace(/--[^\n]*/g, '').replace(/"(?:[^"\\]|\\.)*"/g, '""');
    for (const [label, pattern] of [['table.unpack', /\btable\.unpack\b/], ['goto', /\bgoto\b|::\w+::/],
      ['integer division', /[^/]\/\/[^/]/], ['bitwise operators', /[^<>=~]<<|>>[^=]|[^=~]~[^=]/],
      ['utf8 library', /\butf8\./], ['math.type', /\bmath\.type\b/]]) {
      assert.doesNotMatch(code, pattern, `${name} uses ${label}`);
    }
  }
});
