import { oval, line, poly, rect } from './draw.js';
import { paintWater, paintLife, paintSpecimen } from './water.js';
import art from './art-settings.js';

export const quotaKey = 'quota';
export const roundKey = 'ticks';
export const winKey = 'fishWin';
export const lossKey = 'fishMiss';

const sites = [0, 1];
const point = (layout, spot) => ({
  x: layout.w * (spot === 0 ? (layout.phone ? .27 : .29) : (layout.phone ? .74 : .70)),
  y: layout.h * (layout.phone ? .52 : .535) + spot * layout.h * .055,
});
const releaseCopy = (t, { fish, size }) => t('releaseCard', { fish: t('fish' + fish), size });

// Feedback hangs on the water just below the float or cast target it describes;
// y is the top edge, under the lowest label of that spot.
export function feedbackAt(layout, S) {
  const { x, y } = point(layout, S.spot);
  const { phone } = layout;
  // Between casts both spots are labelled, so the note drops below the lower spot's name.
  const base = S.mode === 'ready' ? point(layout, 1).y + (phone ? 82 : 90) : y + (S.mode === 'fight' ? (phone ? 148 : 92) : phone ? 80 : 88);
  // On phones the far spot sits beside the rod, so its feedback opens toward open water.
  return { x: phone && S.spot === 1 ? x - layout.w * .22 : x, y: base };
}

export function record(log, t) {
  return log.map((entry) => releaseCopy(t, entry));
}

let paintedRig;

export function resultArt(canvas, log) {
  paintSpecimen(canvas, log, art);
}

window.__GA_LIFE__ = () => ({ actors: paintedRig ? [paintedRig.pose] : [] });
window.__GA_ART_STAGE__ = () => ({ scene: art.site, subjects: paintedRig ? [paintedRig.subject] : [] });

export function view({ S, config, layout, status, t, button, label, stat, legal }) {
  if (status !== 'playing') return;
  const { w, h, phone } = layout;
  const deck = h * .87;
  const { x, y } = point(layout, S.spot);
  const light = t(S.light === 'soft' ? 'early' : S.light === 'fading' ? 'fading' : 'midday');
  stat(t('conditions', { light, wind: t('wind' + S.weather) }), { style: 'weather' });
  if (S.mode === 'ready') {
    // Each spot is a place on the water: the cast lands inside the rings, the other spot is a move,
    // and the spot's name sits on the water below it.
    for (const site of sites) {
      const at = point(layout, site);
      if (site === S.spot) {
        button('cast', t('cast'), { x, y, w: phone ? 113 : 150 }, { style: 'cast-action', hot: true });
        label(t('site' + site), { x, y: y + (phone ? 50 : 56) }, { style: 'site-name' });
      } else if (legal.has('spot-' + site)) {
        button('spot-' + site, t('cue' + site), { x: at.x, y: at.y }, {
          style: 'move-action', sub: t('timeCost'), label: t('site' + site) + ' · ' + t('timeCost'),
        });
        label(t('site' + site), { x: at.x, y: at.y + (phone ? 58 : 64) }, { style: 'site-name' });
      } else {
        label(t('cue' + site), { x: at.x, y: at.y }, { style: 'site-cue' });
        label(t('site' + site), { x: at.x, y: at.y + (phone ? 42 : 46) }, { style: 'site-name' });
      }
    }
    label(t('rig', { bait: t('bait-' + S.bait), depth: t('depth-' + S.depth) }),
      { x: w * .5, y: deck - 46 }, { style: 'rig' });
    if (legal.has('bait-' + (1 - S.bait))) {
      button('bait-' + (1 - S.bait), t('bait-' + (1 - S.bait)), { x: w * .27, y: deck + 13 },
        { style: 'tackle bait', symbol: '◒' });
      button('depth-' + (1 - S.depth), t('depth-' + (1 - S.depth)), { x: w * .59, y: deck + 13 },
        { style: 'tackle depth', symbol: '↧' });
    }
    button('wait', t('wait'), { x: w * .87, y: deck + 13 }, { object: false, style: 'idle' });
    return;
  }

  if (S.mode === 'fight') {
    const load = S.tension + S.fight[S.pulse % S.fight.length] + 16;
    const max = config.lineLimit[S.tier] - (S.round >= config.beats[1] ? 8 : 0);
    const surge = load >= max || S.fight[S.pulse % S.fight.length] >= 20;
    // On phones the fight reads downward from the fish, clear of the stats above the water.
    const row = (i) => phone ? y + 50 + i * 38 : [y - 86, y - 33, y + 72][i];
    label(t(surge ? 'run' : 'lull'), { x, y: row(0) }, { style: 'tug ' + (surge ? 'surge' : 'lull') });
    const meter = label(t('load', { load: Math.max(0, load), max }), { x, y: row(1) },
      { style: 'line-gauge', attrs: { 'data-ga-hud': 'line', 'aria-label': t('tension') } });
    meter.dataset.gaLevel = surge ? 'danger' : 'ok';
    label(t('distance', { length: S.distance }), { x, y: row(2) }, { style: 'distance' });
    button('yield', t('yield'), { x: w * (phone ? .19 : .24), y: deck + 13, w: phone ? Math.min(118, w * .33) : 164 },
      { style: 'fight-action', hot: surge });
    button('reel', t('reel'), { x: w * (phone ? .555 : .61), y: deck + 13, w: phone ? Math.min(110, w * .31) : 164 },
      { style: 'fight-action', hot: !surge });
    button('wait', t('hold'), { x: w * (phone ? .875 : .88), y: deck + 13 }, { object: false, style: 'idle' });
    return;
  }

  const bite = S.mode === 'bite';
  const guiding = legal.has('mend');
  const primary = guiding ? 'mend' : bite ? 'strike' : 'wait';
  button(primary, t(primary), { x, y: y + 47, w: phone ? 140 : 165 }, { style: 'cast-action', hot: true });
  const other = bite ? 'wait' : 'strike';
  if (legal.has(other)) button(other, t(other), { x: w * .25, y: deck + 13 }, { style: 'tackle' });
  if (legal.has('recast')) button('recast', t('recast'), { x: w * .56, y: deck + 13 }, { style: 'tackle' });
  if (guiding) button('wait', t('wait'), { x: w * .87, y: deck + 13 }, { object: false, style: 'idle' });
}

function tackle(c, layout, S, effect, age, motion) {
  if (S.mode !== 'ready' || !S.casts) return;
  const { w, h, phone } = layout;
  const deck = h * .841;
  const r = phone ? 18 : 25;
  const ease = Math.sin(Math.PI * Math.max(0, Math.min(1, age / 680)));
  const lift = (type) => motion && effect?.id.startsWith(type + '-') ? -ease * (phone ? 30 : 43) : 0;

  const bx = w * .27;
  oval(c, bx, deck + 2, r + 12, r * .48 + 2, art.trim);
  oval(c, bx, deck - 2, r + 9, r * .46, art.glint);
  c.save();
  c.translate(bx, deck - 4 + lift('bait'));
  if (S.bait === 0) {
    oval(c, 1, -1, 11, 5.5, art.shore);
    for (const side of [-1, 1]) line(c, [[-3, 0], [-14, side * 8], [-20, side * 8]], art.shore, 2.2);
    line(c, [[7, -1], [16, -7], [22, -9]], art.trim, 1.6);
    oval(c, 7, -3, 2, 2, art.sun);
  } else {
    poly(c, [[-18, 4], [-10, -8], [12, -7], [21, 1], [10, 7]], art.float, art.trim, 2);
    line(c, [[-8, -5], [-2, 4], [8, 5]], art.sun, 2);
  }
  c.restore();

  const dx = w * .59, offset = lift('depth');
  rect(c, dx - r - 5, deck - 7, r * 2 + 10, 14, art.trim, 4);
  line(c, [[dx - r, deck + 1], [dx + r, deck + 1]], art.sun, 2);
  line(c, [[dx - r, deck - 1], [dx, deck - 13 + offset], [dx + r - 4, deck - 3]], art.glint, 2);
  oval(c, dx, deck - (S.depth ? 19 : 13) + offset, 4, 9, art.float);
}

export function paint(c, frame) {
  const { S, config, layout, time, motion, effect, age } = frame;
  const { w, h, phone } = layout;
  paintWater(c, frame, art, point(layout, 0), point(layout, 1));
  const { x, y } = point(layout, S.spot);
  const drawFish = S.notice === 'landed' && (age < 1600 || frame.status === 'won');
  const loaded = S.mode === 'fight';
  const bob = motion ? Math.sin(time * 3) : 0;
  const pulse = loaded ? S.fight[S.pulse % S.fight.length] : 0;
  const hookAge = motion ? Math.max(0, Math.min(1, age / 420)) : 1;
  const retrieval = effect?.id === 'recast';
  const retrieving = motion && retrieval && age >= 0 && age < 575;
  const showFloat = S.mode !== 'ready' || drawFish || retrieving;
  // The rod pivots in a deck socket. Its spool is the readable front of
  // this mechanical actor, and the socket stays fixed as the shaft flexes.
  const shoulder = [w * (phone ? .85 : .84), h * .83];
  const reel = { x: shoulder[0] - 13, y: shoulder[1] - 14 };
  const radius = phone ? 17 : 24;
  const moving = motion && effect?.id.startsWith('spot-') && age < 620;
  // Every move shows on the rod: a nod while waiting, a dip while re-rigging, a lift on casts and strikes.
  const reacts = motion && effect && age < 620;
  const kind = effect?.id.replace(/-\d$/, '');
  const flexBy = { reel: 13, wait: 10, bait: -18, depth: -18, spot: 14 }[kind] ?? 32;
  const flex = reacts ? Math.sin(Math.PI * hookAge) * flexBy : 0;
  const lastX = moving ? point(layout, 1 - S.spot).x : x;
  // The tip leans past a near spot; over a spot beside the reel it stays just right of the float,
  // so the rod neither folds back nor crosses that spot's labels.
  const lean = Math.min(w * .14, 148);
  const near = (px) => px + lean < shoulder[0] - 90;
  const tipFor = (px) => px + (near(px) ? lean : Math.min(w * .07, 90));
  const tipX = tipFor(x) + (tipFor(lastX) - tipFor(x)) * (1 - hookAge);
  // A far rod bows out to the right of its own line instead of curling over the tip.
  const bowX = near(x) ? Math.min(shoulder[0] - w * .2, (shoulder[0] + tipX) / 2 + 40) : Math.max(shoulder[0], tipX) + 18;
  // On phones the rod stays low, below the stats that share the top of the screen.
  const tipY = phone ? 80 : 110;
  const tip = [tipX, y - tipY + (loaded ? pulse * .82 : 0) + bob * 4 - flex];
  const rodBend = (loaded ? pulse * 1.4 + 15 : 9) - flex * .46;
  const splash = motion && age >= 0 && age < 470 &&
    (['cast', 'strike', 'reel', 'yield'].includes(effect?.id) || S.notice === 'firmBite');
  let fy = y + bob * 3;
  if (S.mode === 'nibble') fy += 5 + Math.abs(bob) * 4;
  if (S.mode === 'bite') fy += 17;
  if (S.mode === 'drift' && effect?.id === 'cast') fy -= 95 * Math.sin(Math.PI * hookAge);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(...shoulder);
  const bowY = near(x) ? y - tipY - 70 : (shoulder[1] + tip[1]) / 2 - 30;
  c.quadraticCurveTo(bowX, bowY + rodBend, ...tip);
  c.strokeStyle = art.trim;
  c.lineWidth = phone ? 7 : 9;
  c.stroke();
  c.strokeStyle = art.glint;
  c.lineWidth = phone ? 2 : 2.8;
  c.stroke();
  rect(c, shoulder[0] - 14, shoulder[1] - 3, 28, 12, art.trim, 3);
  oval(c, reel.x, reel.y, radius, radius + 1, art.trim);
  oval(c, reel.x, reel.y, radius * .67, radius * .67, art.wood);
  const crank = reacts && ['reel', 'yield', 'recast'].includes(effect.id)
    ? hookAge * Math.PI * (effect.id === 'yield' ? -4 : 4) : -.32;
  const dx = Math.cos(crank) * radius * .54, dy = Math.sin(crank) * radius * .54;
  line(c, [[reel.x - dx, reel.y - dy], [reel.x + dx, reel.y + dy]], art.glint, 2);
  const root = { x: shoulder[0], y: shoulder[1] };
  const face = { x: reel.x - radius, y: reel.y - radius, width: radius * 2, height: radius * 2 };
  const rodTop = Math.min(tip[1], y - tipY - 20 + rodBend);
  const corners = { x: Math.min(tip[0], face.x), y: rodTop,
    width: Math.max(shoulder[0] + 14, tip[0] + 5) - Math.min(tip[0], face.x),
    height: root.y + 9 - rodTop };
  paintedRig = {
    subject: { id: 'rig', kind: 'actor', layer: c.canvas, bounds: corners, face, root,
      height: corners.height, contact: { point: root, surface: { x: shoulder[0], y: shoulder[1] - 3 } } },
    pose: { id: 'rig', role: 'player', x: corners.x, y: corners.y, height: corners.height,
      revision: S.turn, state: reacts ? 'work' : 'idle', action: reacts ? effect.id : null },
  };

  if (showFloat) {
    const driftBack = retrieving ? Math.min(1, age / 550) ** .88 : 0;
    const endX = x + (loaded ? bob * Math.max(6, pulse * .55) : 0) + (shoulder[0] - x) * driftBack;
    fy += (shoulder[1] - y) * driftBack - 23 * Math.sin(driftBack * Math.PI);
    c.beginPath();
    c.moveTo(...tip);
    c.quadraticCurveTo(endX + (loaded ? 5 : 22), fy - 39, endX, fy);
    c.strokeStyle = loaded && pulse > 20 ? art.float : art.sun;
    c.lineWidth = loaded ? 2.3 : 1.4;
    c.stroke();
    if (S.mode !== 'bite' && !loaded) {
      oval(c, endX, fy - 5, 7, 15, art.trim);
      oval(c, endX, fy - 7, 5.2, 12, art.float);
      rect(c, endX - 5, fy - 5, 10, 5, art.sun, 2);
    }
  }
  if (loaded || S.mode === 'bite' || S.mode === 'nibble' || splash || drawFish) {
    paintLife(c, { x, y: fy, S, config, art, motion, time, age, splash, drawFish, phone });
  }
  if (S.mode === 'ready' && !drawFish) {
    // Feeding rings spread around the cast target, so the button sits inside them.
    const reach = phone ? 92 : 118;
    for (let i = 0; i < 3; i++) {
      const grow = motion ? (time * .45 + i / 3) % 1 : i / 3;
      const rx = reach * (.62 + grow * .55);
      c.save();
      c.globalAlpha = 1 - grow * .8;
      c.beginPath(); c.ellipse(x, y + 2, rx, rx * .34, 0, 0, Math.PI * 2);
      c.strokeStyle = i % 2 ? art.sun : art.glint; c.lineWidth = 2.2; c.stroke();
      c.restore();
    }
  }
  tackle(c, layout, S, effect, age, motion);
  if (art.site === 'lantern') {
    const lampX = w * .09, lampY = h * .78;
    const glow = c.createRadialGradient(lampX, lampY, 2, lampX, lampY, 90);
    glow.addColorStop(0, art.lamp + '56');
    glow.addColorStop(1, art.lamp + '00');
    c.fillStyle = glow; c.fillRect(lampX - 90, lampY - 90, 180, 180);
    rect(c, lampX - 9, lampY - 15, 18, 26, art.trim, 2);
    rect(c, lampX - 6, lampY - 10, 12, 14, art.lamp, 1);
    line(c, [[lampX - 5, lampY - 17], [lampX, lampY - 24], [lampX + 5, lampY - 17]], art.wood, 2);
  }
}
