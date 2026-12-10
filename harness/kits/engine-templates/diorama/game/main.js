// View: a lit diorama from diorama/ (the shared kit), drawn from state every frame. Moves happen on
// things in the scene: each legal action that names a world object gets a hotspot that follows that
// object on screen, and a click on the object itself (picked in 3D) does the same. The rules never
// wait for the view; the view eases toward state.
import { createDiorama } from './diorama/diorama.js';

const t = await window.GAI18n;
const K = window.GAKernel(window.GAME_RULES);
const params = new URLSearchParams(location.search);
const FAST = params.has('fast');
const world = document.getElementById('world');
const hotspots = document.getElementById('hotspots');
const bubbles = document.getElementById('bubbles');
const hud = document.getElementById('hud');
const hudActions = document.getElementById('hud-actions');
const ceremony = document.getElementById('ceremony');


const d = createDiorama(world, { look: params.get('look') || 'toon',
  shots: { landscape: { cam: [-0.4, 12, 16], look: [-0.8, 0.4, -0.8], fov: 32 }, portrait: { cam: [0, 17, 14], look: [0, 0, 0.4], fov: 36 } } });
d.yard({ w: 22, d: 16 });
d.mood('day');
// Decor goes in named slots; the kit keeps things apart. The beds below come from the rules' board positions.
// Planting beds: the frame and soil are static; the crop on each bed grows with state.
const beds = new Map();
// Beds sit in a tight triangle so the set stays readable on a phone (the A18 audit checks this).
const BEDS = [[-2.3, -0.9], [2.3, -0.9], [0, 2.1]];
K.def.init(1, { int: () => 0, pick: (a) => a[0], chance: () => false, float: () => 0 }).plots.forEach((p, i) => {
  const [x, z] = BEDS[i % BEDS.length];
  const bed = d.prop('crate', { x, z, id: p.id, scale: 1 });
  bed.scale.set(2.6, 0.45, 1.9); bed.userData.ring = 1.9;
  const soil = d.part(d.geo.box(2.3, 0.1, 1.6), '#7a4a2b', { outline: 0 }); soil.position.set(x, 0.47, z); d.scene.add(soil);
  beds.set(p.id, { x, z });
});
d.prop('house', { slot: 'back' });
d.prop('well', { slot: 'back' });
d.prop('fence', { slot: 'back', w: 6 });
for (const s of [1.1, 0.9]) d.prop('tree', { slot: 'left', s });
d.prop('tree', { slot: 'right', s: 1.2 }); d.prop('pine', { slot: 'right', s: 1.1 }); d.prop('pine', { slot: 'back', s: 1 });
d.prop('barrel', { slot: 'left' }); d.prop('crate', { slot: 'right' }); d.prop('lantern', { slot: 'right' });
d.prop('bush', { slot: 'front' }); d.prop('rock', { slot: 'front' }); d.prop('bush', { slot: 'front', s: 0.8 });
for (let i = 0; i < 4; i++) d.prop('flower', { slot: 'front', color: i % 2 ? d.C.accent : d.C.accent2 });
const keeper = d.person('keeper', { x: -2.9, z: 3.9, ry: 0.4, outfit: '#3e9381', hat: 'straw', hairStyle: 'none',
  pants: '#2f3f73', face: 'smile' });
d.bake();
d.highlight(null);

// Crops are live meshes, built after baking.
const crops = new Map();
for (const [id, { x, z }] of beds) {
  const g = new d.THREE.Group(); g.position.set(x, 0.5, z); d.scene.add(g);
  const sprouts = [];
  for (let i = 0; i < 6; i++) {
    const s = new d.THREE.Group(); s.position.set(-0.75 + (i % 3) * 0.75, 0, i < 3 ? -0.35 : 0.35);
    const stem = d.part(d.geo.cylinder(0.05, 0.07, 1, 6), d.C.leaf, { outline: 0 }); stem.position.y = 0.5; s.add(stem);
    for (const side of [-1, 1]) { const leaf = d.part(d.geo.sphere(0.16, 8, 6), d.C.leafLight ?? d.C.leaf); leaf.scale.set(1.6, 0.5, 0.9); leaf.position.set(side * 0.16, 0.55, 0); leaf.rotation.z = side * 0.5; s.add(leaf); }
    const fruit = d.part(d.geo.sphere(0.2, 12, 10), d.C.accent); fruit.position.y = 1.05; s.add(fruit);
    g.add(s); sprouts.push({ s, fruit });
  }
  crops.set(id, { g, sprouts, h: 0 });
}

const shown = new Map();
const ease = (key, target, k = 0.12) => {
  const v = shown.has(key) ? shown.get(key) : target;
  const n = FAST ? target : v + (target - v) * k;
  shown.set(key, n); return n;
};

function drawCrops() {
  for (const p of K.S.plots) {
    const c = crops.get(p.id);
    const h = ease(`${p.id}.h`, 0.25 + p.growth * 0.38);
    c.sprouts.forEach(({ s, fruit }, i) => {
      s.scale.set(0.6 + h * 0.4, h, 0.6 + h * 0.4);
      fruit.visible = p.growth >= 2;
      fruit.scale.setScalar(1 / Math.max(0.3, h) * 0.9);
      s.rotation.z = FAST ? 0 : Math.sin(performance.now() / 700 + i) * 0.05;
    });
  }
}

// Hotspots follow their objects on screen. Their size comes from the bed's projected footprint.
const screen = (x, y, z) => { const [u, v] = d.project(x, y, z); return { x: u * innerWidth, y: v * innerHeight }; };
function placeHotspots() {
  for (const b of hotspots.children) {
    const bed = beds.get(b.dataset.at); if (!bed) continue;
    const c = screen(bed.x, 0.6, bed.z), e = screen(bed.x + 1.3, 0.6, bed.z);
    const r = Math.max(28, Math.abs(e.x - c.x));
    Object.assign(b.style, { left: `${c.x - r}px`, top: `${c.y - r * 0.8}px`, width: `${2 * r}px`, height: `${1.6 * r}px` });
  }
  const bubble = bubbles.firstChild;
  if (bubble) {
    const [u, v] = d.anchor('keeper', 0.25);
    const inset = bubble.offsetWidth / 2 + 6;
    bubble.style.left = `${Math.max(inset, Math.min(u * innerWidth, innerWidth - inset))}px`;
    bubble.style.top = `${Math.min(innerHeight - 96, Math.max(bubble.offsetHeight + 56, v * innerHeight))}px`;
  }
}

let ended = null;
function stageEnding(status) {
  if (status === ended) return;
  ended = status;
  d.celebrate(status === 'won');
  d.mood(status === 'won' ? 'gold' : status === 'lost' ? 'night' : 'day');
  if (status === 'won') { d.react('keeper', 'happy', { emote: '♥', hop: true }); keeper.setPose('cheer'); }
  else if (status === 'lost') { d.react('keeper', 'sad', { emote: '…' }); keeper.setPose('slump'); }
  else { keeper.setFace('smile'); keeper.setPose('idle'); }
}

function layout() {
  const S = K.S;
  hotspots.replaceChildren(); hudActions.replaceChildren();
  for (const a of K.api.legalActions()) {
    const b = document.createElement('button');
    b.setAttribute('data-ga-action', a.id);
    if (a.at && beds.has(a.at)) {
      b.className = 'hotspot'; b.dataset.at = a.at;
      b.insertAdjacentHTML('beforeend', '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C9 7 5 10.5 5 14.5a7 7 0 0 0 14 0C19 10.5 15 7 12 2z"/></svg>');
      const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = t('action.tend'); b.append(tag);
      hotspots.append(b);
    } else {
      b.className = 'ga-button'; b.textContent = t('action.wait'); hudActions.append(b);
    }
  }
  const bubble = document.createElement('div');
  bubble.className = 'bubble ga-dialogue';
  bubble.textContent = t(S.keeper.line);
  bubbles.replaceChildren(bubble);
  const { waterLeft } = K.def.env.observe(S);
  const status = K.api.status();
  const details = [t('hud.season', { ...S, day: Math.min(S.day, S.days) })];
  if (waterLeft !== undefined) details.push(t('hud.water', { count: waterLeft }));
  if (status !== 'playing') {
    details.push(t(`ending.${status}`));
    const retry = document.createElement('button');
    retry.className = 'ga-button';
    retry.setAttribute('data-ga-restart', '');
    retry.setAttribute('data-ga-ui', 'restart');
    retry.textContent = t('action.retry');
    hudActions.replaceChildren(retry);
  }
  hud.textContent = details.join(' · ');
  stageEnding(status);
  placeHotspots();
}

// Acknowledge a press at once, before the click lands: the pressed hotspot or button shows it.
document.body.addEventListener('pointerdown', (e) => e.target.closest('[data-ga-action]')?.setAttribute('aria-pressed', 'true'));
document.body.addEventListener('click', (e) => {
  if (e.target.closest('[data-ga-restart]')) return K.api.reset(Number(params.get('seed')) || 1);
  const id = e.target.closest('[data-ga-action]')?.getAttribute('data-ga-action');
  if (id) return K.api.step(id);
  if (e.target.closest('button')) return;
  const picked = d.pick(e.clientX, e.clientY);
  const action = picked && K.api.legalActions().find((a) => a.at === picked);
  if (action) K.api.step(action.id);
});
world.addEventListener('pointermove', (e) => {
  const picked = d.pick(e.clientX, e.clientY);
  d.highlight(picked && K.api.legalActions().some((a) => a.at === picked) ? picked : null);
});

// Ceremonies: a harvest gets a staged beat in the world (sparkle, camera punch, the keeper cheers).
K.on((ev) => {
  layout();
  if (ev !== 'step' || FAST) return;
  for (const e of K.S.events || []) {
    if (e.kind === 'harvest') {
      d.sparkle(e.at); d.punch(e.at); d.react('keeper', 'happy', { emote: '!', hop: true });
      ceremony.textContent = t('keeper.harvest');
      ceremony.classList.remove('go'); void ceremony.offsetWidth; ceremony.classList.add('go');
    }
  }
});

function resize() { d.view(innerWidth, innerHeight, Math.min(3, devicePixelRatio || 1)); placeHotspots(); }
addEventListener('resize', resize);
resize();
K.api.reset(Number(params.get('seed')) || 1);
window.__GA__ = K.api;
// The art suite (A18) reads this in every captured frame: overlaps, cut-off or tiny subjects, hidden faces, bare floor.
window.__GA_LAYOUT__ = () => d.audit();
layout();
let last = null;
requestAnimationFrame(function frame(ms) {
  drawCrops();
  d.update(ms / 1000, Math.min(0.05, Math.max(0, (ms - (last ?? ms)) / 1000))); last = ms;
  placeHotspots();
  requestAnimationFrame(frame);
});
