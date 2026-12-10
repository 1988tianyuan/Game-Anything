const add = (parent, tag, value, { className, attrs } = {}) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  for (const [name, content] of Object.entries(attrs ?? {})) node.setAttribute(name, content);
  parent.append(node);
  return node;
};

function traits(specimen, locale) {
  return [locale.colour[specimen.colour], locale.edge[Number(!specimen.frilly)], locale.height[Number(!specimen.dwarf)]];
}

function matching(p, w) {
  return p.occupied && (w.colour < 0 || p.colour === w.colour) &&
    (w.petal < 0 || w.petal === Number(!p.frilly)) && (w.height < 0 || w.height === Number(!p.dwarf));
}

function proved(p, w, n) {
  return !w.seedLine || (w.petal !== 1 || p.petalLabel === 4 || p.testedPetal >= n) &&
    (w.height !== 1 || p.heightLabel === 4 || p.testedHeight >= n);
}

// Only a pedigree label settles a dominant trait; recessive traits always breed true.
function certain(p, w) {
  return (w.petal !== 1 || p.petalLabel === 4) && (w.height !== 1 || p.heightLabel === 4);
}

function lineage(p, locale, t, config, want) {
  if (!p) return '';
  if (p.phase) return [1, 0].map((bit) => t('linkedTag', {
    colour: locale.colour[2 * bit], edge: locale.edge[p.phase === 1 ? bit : 1 - bit],
  })).join(' / ');
  if (p.heightLabel === 2 && want.height === 0) return t('carrier', { trait: locale.height[0] });
  if (p.petalLabel === 2 && want.petal === 0) return t('carrier', { trait: locale.edge[0] });
  if (want.seedLine && matching(p, want)) {
    if (proved(p, want, config.proofCount)) return t('lineReady');
    return t('tested', { n: testCount(p, want), target: config.proofCount });
  }
  return '';
}

function testCount(p, w) {
  const counts = [];
  if (w.petal === 1 && p.petalLabel !== 4) counts.push(p.testedPetal);
  if (w.height === 1 && p.heightLabel !== 4) counts.push(p.testedHeight);
  return counts.length ? Math.min(...counts) : 0;
}

function button(parent, id, act, attrs = {}, className = '') {
  const control = add(parent, 'button', '', { className: 'ga-button ' + className,
    attrs: { type: 'button', 'data-ga-action': id, 'data-ga-world-object': id, ...attrs } });
  control.onclick = () => act(id);
  return control;
}

// Each meter reads a numeric state path; the warning shows before the move that can lose.
function meter(root, { key, label, value, max, level, warning, attrs = {} }) {
  const el = add(root, 'div', '', { className: 'measure', attrs: { 'data-ga-meter': key, 'data-ga-min': 0,
    'data-ga-max': max, 'data-ga-level': level, ...attrs } });
  add(el, 'span', label, { className: 'meter-label', attrs: { 'data-ga-meter-label': '' } });
  add(el, 'span', value, { className: 'meter-value' });
  if (warning) add(el, 'b', warning, { attrs: { 'data-ga-warning': '' } });
  return el;
}

function telemetry(root, o, S, t, config, selected) {
  const due = S.order.due;
  const late = due != null && due - o.week <= 1;
  meter(root, { key: 'filled', label: t('ordersLabel'), max: o.orders,
    value: `${o.filled}/${o.orders} · ${t('weekOf', { week: o.week, due: due ?? '—' })}`,
    level: late ? 'danger' : 'ok', warning: late ? t('dueSoon') : '',
    attrs: due == null ? {} : { 'data-ga-deadline': 'week', 'data-ga-due': due + 1, 'data-ga-target': o.orders,
      'data-ga-deadline-display': 'last-turn' } });
  if (S.order.strikes || o.strikes) {
    const last = o.strikes === o.strikesMax - 1;
    meter(root, { key: 'strikes', label: t('returnsLabel'), value: `${o.strikes}/${o.strikesMax}`, max: o.strikesMax,
      level: last ? 'danger' : 'ok', warning: last ? t('lastReturn') : '',
      attrs: { 'data-ga-threshold': o.strikesMax, 'data-ga-fail': 'above' } });
  }
  if (o.want.seedLine) {
    const risky = selected && matching(selected, o.want) && !certain(selected, o.want);
    meter(root, { key: 'misfits', label: t('offLabel'), value: `${S.misfits ?? 0}/${config.growout}`, max: config.growout,
      level: risky ? 'danger' : 'ok',
      warning: !risky ? '' : proved(selected, o.want, config.proofCount) ? t('risk') : t('unproven'),
      attrs: { 'data-ga-threshold': 1, 'data-ga-fail': 'above' } });
  }
}

// One numeric claim per changed meter. Ranges cover a grow-out that can still fail.
function claim(root, key, value, text) {
  add(root, 'span', text, { attrs: { 'data-ga-delta': key, 'data-ga-value': value } });
}

function deliverPreview(root, { S, o, t, config, selected, dusk }) {
  const w = o.want;
  if (dusk) return void add(root, 'span', '◷ +1');
  if (!matching(selected, w)) {
    if (S.order.strikes) claim(root, 'strikes', '1', `${t('returnsLabel')} +1`);
    else claim(root, 'filled', '0', `${t('ordersLabel')} +0`);
    return;
  }
  if (!w.seedLine || certain(selected, w)) return void claim(root, 'filled', '1', `${t('ordersLabel')} +1`);
  claim(root, 'filled', '0..1', `${t('ordersLabel')} +0–1`);
  claim(root, 'misfits', `0..${config.growout}`, `${t('offLabel')} 0–${config.growout}`);
}

function lineFor(S, t, who) {
  const notable = S.events.findLast((event) => ['cross', 'wait', 'compost', 'reject', 'dusk', 'drop'].includes(event.kind));
  if (notable?.kind === 'cross') return t(notable.wanted.length ? 'bark.look' : 'bark.grow',
    { n: notable.kids.length, matches: notable.wanted.length });
  if (notable?.kind === 'reject') return t(notable.why === 'wrong' ? 'bark.wrong' : 'line');
  if (notable) return t('bark.' + notable.kind);
  return who.bark;
}

export function view({ ui, S, observed: o, t, locale, config, status, legal, act }) {
  const w = o.want;
  const selected = o.selected >= 0 ? o.pots[o.selected] : null;
  const empty = o.pots.filter((p) => !p.occupied).length;
  const brood = Math.min(config.offspring, empty);
  const dusk = S.busy + 1 >= config.choresPerWeek;
  telemetry(ui.stats, o, S, t, config, selected);

  const who = locale.orders[S.order.id];
  const counter = add(ui.scenery, 'div', '', { className: 'counter' });
  const bubble = add(counter, 'section', '', { className: 'order-bubble', attrs: { 'aria-label': who.name } });
  const sample = add(bubble, 'div', '', { className: 'order-sample', attrs: { role: 'img',
    'aria-label': [w.colour, w.petal, w.height].map((v, i) => v < 0 ? '' : [locale.colour, locale.edge, locale.height][i][v])
      .filter(Boolean).join(' · ') } });
  const said = add(bubble, 'p', lineFor(S, t, who), { className: 'order-line' });
  said.dataset.tone = S.events.some((e) => e.kind === 'reject' || e.kind === 'late') ? 'danger' : '';
  const spot = add(counter, 'div', '', { className: 'patron-spot', attrs: { 'aria-hidden': 'true' } });

  const bench = add(ui.objects, 'div', '', { className: 'breeding-bench', attrs: { role: 'group', 'aria-label': locale.bench } });
  const hint = add(bench, 'p', !selected ? t('hintPick') : brood ? t('hintCross', { n: brood }) : t('hintFull'),
    { className: 'bench-hint', attrs: { id: 'bench-hint', 'data-ga-preview': '' } });
  hint.hidden = status !== 'playing';
  const track = add(bench, 'div', '', { className: 'breeding-track' });
  const tools = add(ui.objects, 'div', '', { className: 'breeding-tools' });

  const slotNodes = o.pots.map((p, i) => {
    const id = legal.has('pick-' + i) ? 'pick-' + i : legal.has('cross-' + i) ? 'cross-' + i : '';
    const label = p.occupied ? [locale.creature, ...traits(p, locale)].join(', ') : t('emptySlot');
    const ready = matching(p, w) && proved(p, w, config.proofCount);
    const attributes = {
      'aria-label': p.occupied && id ? t(id.startsWith('cross-') ? 'cross' : 'pick', { name: label, n: i + 1 }) : label,
      'data-slot': i, 'data-occupied': String(p.occupied), 'data-chosen': String(o.selected === i),
      'data-match': String(ready),
    };
    if (id) attributes['aria-describedby'] = 'bench-hint';
    if (id && ready && o.selected < 0) attributes['data-recommended'] = '';
    const slot = id ? button(track, id, act, attributes, 'slot') : add(track, 'div', '', { className: 'slot', attrs: attributes });
    // A colour tag maps the order's colour words onto the bench; the customer's starters are marked.
    if (p.occupied) add(slot, 'span', locale.colour[p.colour], { className: 'name-tag', attrs: p.stock ? { 'data-stock': '' } : {} });
    const note = lineage(p, locale, t, config, w);
    if (ready) add(slot, 'span', '✓', { className: 'match-mark', attrs: { 'aria-hidden': 'true' } });
    else if (p.phase) add(slot, 'span', p.phase === 1 ? 'Ⅱ' : 'Ⅹ', { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    else if (p.heightLabel === 2 && w.height === 0 || p.petalLabel === 2 && w.petal === 0) {
      add(slot, 'span', '◇', { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    } else if (w.seedLine && matching(p, w)) {
      add(slot, 'span', `${testCount(p, w)}/${config.proofCount}`, { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    }
    return slot;
  });

  const previews = {
    self: (root) => add(root, 'span', `◷ +${brood}`),
    deliver: (root) => deliverPreview(root, { S, o, t, config, selected, dusk }),
    compost: (root) => add(root, 'span', '−1'),
    drop: (root) => add(root, 'span', '0/2'),
  };
  for (const [id, symbol] of [['self', '⟲'], ['deliver', '✓'], ['compost', '−'], ['drop', '↶'], ['wait', '◷']]) {
    const attrs = { 'data-tool': id };
    if (id === 'deliver' && selected && matching(selected, w) && proved(selected, w, config.proofCount)) attrs['data-primary'] = '';
    if (!legal.has(id)) {
      add(tools, 'div', '', { className: 'bench-tool inactive', attrs: { 'aria-hidden': 'true', ...attrs } });
      continue;
    }
    const go = button(tools, id, act, attrs, 'bench-tool');
    if (id === 'wait') go.removeAttribute('data-ga-world-object');
    add(go, 'span', symbol, { className: 'tool-symbol', attrs: { 'aria-hidden': 'true' } });
    add(go, 'span', t(id), { className: 'tool-label' });
    if (previews[id]) previews[id](add(go, 'span', '', { className: 'tool-preview', attrs: { 'data-ga-preview': '' } }));
  }
  ui.news.textContent = '';
  ui.news.hidden = true;
  const rect = (node) => node.getBoundingClientRect();
  return { observed: o, slots: slotNodes.map(rect), bubble: rect(bubble), sample: rect(sample), spot: rect(spot),
    bench: rect(bench), order: S.order.id, tone: said.dataset.tone };
}

export function drawResult(tally, S, t) {
  tally.replaceChildren();
  const copies = S.events.find((event) => event.sown)?.sown;
  if (!copies) return;
  add(tally, 'p', t('deliveryCheck', { matched: copies.filter(Boolean).length, total: copies.length }), { className: 'copy-count' });
  const marks = add(tally, 'div', '', { className: 'copy-marks', attrs: { 'aria-hidden': 'true' } });
  for (const good of copies) add(marks, 'span', good ? '✓' : '×', { className: good ? 'good' : 'bad' });
}

function fill(ctx, colour, x, y, w, h) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

function path(ctx, points, colour, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const pair of points.slice(1)) ctx.lineTo(...pair);
  if (colour) {
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function ellipse(ctx, x, y, rx, ry, colour, ink, width = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
  if (ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function lantern(ctx, form, a) {
  const { ink, body, dark, light, warm } = a;
  const crown = form.short ? -37 : -57;
  const tip = 4 + (form.sway ?? 0) * 4;
  ellipse(ctx, 0, 26, 31, 32, body, ink, 3);
  ellipse(ctx, -8, 25, 19, 28, body, light, 1);
  path(ctx, [[-23, 9], [-28, 25], [-21, 44]], null, light, 1.5);
  path(ctx, [[18, 6], [25, 25], [20, 44]], null, dark, 1.5);
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-18, -6, -12, crown / 2, tip, crown);
  ctx.bezierCurveTo(tip, crown / 2, 26, -17, 0, 4);
  ctx.fillStyle = warm;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink;
  ctx.stroke();
  path(ctx, [[-4, -8], [tip - 3, crown * .58], [7, -14], [2, -3]], light);
  fill(ctx, ink, -16, 2, 32, 4);
  fill(ctx, ink, -16, 52, 32, 4);
  ellipse(ctx, -10, 27, 3, 4, ink);
  ellipse(ctx, 10, 27, 3, 4, ink);
  path(ctx, [[-3, 33], [0, 35], [3, 33]], null, ink, 2);
  if (form.edge) {
    for (let i = -3; i <= 3; i++) {
      path(ctx, [[i * 6 - 4, 51], [i * 6 + 4, 51], [i * 7, 65], [i * 6 - 3, 61]], body, ink, 1);
    }
  } else {
    path(ctx, [[-11, 58], [-19, 61], [-22, 58]], null, ink, 2);
    path(ctx, [[11, 58], [19, 61], [22, 58]], null, ink, 2);
  }
}

function clockwork(ctx, form, a) {
  const { ink, body, dark, light, warm } = a;
  const pin = form.short ? -32 : -54;
  fill(ctx, ink, -26, 45, 52, 15);
  fill(ctx, warm, -22, 49, 10, 7);
  fill(ctx, warm, 12, 49, 10, 7);
  fill(ctx, ink, -32, -4, 64, 52);
  fill(ctx, body, -28, 0, 56, 44);
  fill(ctx, dark, -28, 35, 56, 9);
  fill(ctx, light, -28, 0, 56, 4);
  fill(ctx, ink, -20, 8, 40, 20);
  fill(ctx, warm, -15, 13, 10, 8);
  fill(ctx, warm, 5, 13, 10, 8);
  fill(ctx, ink, -4, pin, 8, -pin);
  fill(ctx, warm, -9 + (form.sway ?? 0) * 3, pin - 3, 18, 8);
  for (let y = 3; y <= 38; y += 11) {
    fill(ctx, ink, -38, y, form.edge ? 10 : 7, form.edge ? 6 : 8);
    fill(ctx, ink, 28, y, form.edge ? 10 : 7, form.edge ? 6 : 8);
  }
  fill(ctx, light, -9, 35, 18, 5);
}

function kite(ctx, form, a) {
  const { ink, body, dark, light, warm } = a;
  const left = form.edge ? [[-25, 9], [-38, -3]] : [[-41, 7]];
  const right = form.edge ? [[38, -3], [25, 9]] : [[41, 7]];
  const tail = form.short ? 44 : 63;
  path(ctx, [[0, -49], ...left, [0, 31], ...right], body, ink, 3);
  path(ctx, [[0, -45], [0, 27], right[0]], light);
  const flutter = (form.sway ?? 0) * 5;
  path(ctx, [[0, -46], [0, 31], [-8, 44], [5 + flutter, tail - 4], [1 + flutter * 1.4, tail]], null, ink, 2);
  path(ctx, [[-17, -6], [-7, -9], [-9, 2]], dark);
  path(ctx, [[17, -6], [7, -9], [9, 2]], dark);
  path(ctx, [[-12, 45], [1, 37], [-2, 49]], warm, ink, 1);
  if (!form.short) path(ctx, [[1, 56], [14, 56], [7, 64]], warm, ink, 1);
}

const shapes = { lantern, clockwork, kite };

function loft(ctx, w, h, a, palettes) {
  const [beam, wood, ember, warm] = a;
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, beam);
  wash.addColorStop(.7, wood);
  wash.addColorStop(1, beam);
  fill(ctx, wash, 0, 0, w, h);
  const radius = Math.min(w * .53, h * .64);
  const lamp = ctx.createRadialGradient(w * .53, h * .36, 0, w * .53, h * .36, radius);
  lamp.addColorStop(0, warm);
  lamp.addColorStop(1, wood + '00');
  fill(ctx, lamp, 0, 0, w, h);
  ctx.globalAlpha = .42;
  for (let i = -1; i < 10; i++) {
    const x = w * i / 8;
    path(ctx, [[x - 20, 0], [x, h * .54], [x + 3, h]], null, beam, i % 4 === 0 ? 8 : 1.5);
  }
  path(ctx, [[0, h * .25], [w / 2, -h * .065], [w, h * .25]], null, beam, 12);
  path(ctx, [[0, h * .44], [w, h * .44]], null, beam, 8);
  for (let i = 0; i < 110; i++) {
    const x = (i * 213.61) % w, y = (i * 139.32) % h;
    path(ctx, [[x, y], [x + 4 + i % 9, y + 1]], null, i % 3 ? ember : palettes.surface);
  }
  ctx.globalAlpha = 1;

  const narrow = w < 680;
  const x = narrow ? w * .47 : w * .16;
  const y = narrow ? h * .468 : h * .36;
  const frameWidth = narrow ? w * .48 : Math.min(170, w * .205);
  const top = y - (narrow ? 34 : 46);
  const bottom = y + (narrow ? 43 : 47);
  const left = x - frameWidth / 2, right = x + frameWidth / 2;
  const panes = [[left, bottom], [left, top + 12], [x, top - 12], [right, top + 12], [right, bottom]];
  ctx.globalAlpha = .74;
  path(ctx, panes, beam, ember, 3);
  const glass = [[left + 7, bottom - 6], [left + 7, top + 14], [x, top - 4], [right - 7, top + 14], [right - 7, bottom - 6]];
  path(ctx, glass, palettes.mid);
  path(ctx, [[left + 7, bottom - 17], [x - 21, y - 12], [x + 16, y + 7], [right - 7, y - 9],
    [right - 7, bottom - 6], [left + 7, bottom - 6]], beam);
  ellipse(ctx, x + frameWidth * .18, y - 18, 8, 8, warm);
  for (const line of [
    [[x, top - 7], [x, bottom]],
    [[left, y - 4], [right, y - 4]],
    [[left + frameWidth / 4, top + 4], [left + frameWidth / 4, bottom]],
    [[right - frameWidth / 4, top + 4], [right - frameWidth / 4, bottom]],
  ]) path(ctx, line, null, beam, 3);
  path(ctx, [[left - 8, bottom + 1], [right + 8, bottom + 1]], null, wood, 6);
  ctx.globalAlpha = 1;
}

function workshop(ctx, w, h, a) {
  const [plum, copper, pink, light] = a;
  fill(ctx, plum, 0, 0, w, h);
  const unit = Math.max(6, Math.round(w / 140));
  for (let row = 0; row < 12; row++) {
    for (let col = -1; col < 18; col++) {
      const x = Math.round(col * w / 16 + row % 2 * w / 32);
      const y = Math.round(row * h / 11);
      if ((row * 13 + col * 9) % 7 < 4) {
        ctx.globalAlpha = .18;
        fill(ctx, pink, x, y, w / 16 - 2, Math.round(h / 11 - 2));
      }
    }
  }
  ctx.globalAlpha = 1;
  const rib = Math.round(h * .43);
  path(ctx, [[0, rib], [w * .22, rib], [w * .22, rib - unit * 9], [w, rib - unit * 9]], null, copper, unit * 2.4);
  path(ctx, [[0, rib - unit / 2], [w * .21, rib - unit / 2], [w * .21, rib - unit * 9.5], [w, rib - unit * 9.5]], null, light, unit * .34);
  for (const x of [w * .1, w * .85]) {
    const y = h * .48;
    fill(ctx, copper, x - unit * 4, y - unit * 8, unit * 8, unit * 8);
    fill(ctx, plum, x - unit * 3, y - unit * 7, unit * 6, unit * 4);
    fill(ctx, light, x - unit * 2, y - unit * 6, unit * 4, unit);
  }
  const x = Math.round(w * (w < 680 ? .47 : .19)), y = Math.round(h * .43);
  for (const [dx, dy, steps] of [[0, 0, 5], [unit * 8, unit * 3, 3]]) {
    const left = x + dx, top = y + dy, edge = unit * steps;
    fill(ctx, copper, left - edge, top - edge + unit, edge * 2, edge * 2 - unit * 2);
    fill(ctx, copper, left - edge + unit, top - edge, edge * 2 - unit * 2, edge * 2);
    for (const [ox, oy] of [[-edge - unit, -unit], [edge, -unit], [-unit, -edge - unit], [-unit, edge]]) {
      fill(ctx, light, left + ox, top + oy, unit * 2, unit * 2);
    }
    fill(ctx, pink, left - edge + unit * 2, top - edge + unit * 2, (edge - unit * 2) * 2, (edge - unit * 2) * 2);
    fill(ctx, plum, left - unit, top - unit, unit * 2, unit * 2);
  }
}

function outdoors(ctx, w, h, a, p) {
  const [deep, ridge, red, sun] = a;
  fill(ctx, ridge, 0, 0, w, h);
  ellipse(ctx, w * .75, h * .31, h * .155, h * .155, sun, p.ink, 3);
  path(ctx, [[0, h * .49], [w * .24, h * .28], [w * .47, h * .50], [w * .66, h * .39],
    [w, h * .56], [w, h], [0, h]], p.mid, deep, 3);
  path(ctx, [[0, h * .62], [w * .35, h * .48], [w * .6, h * .61], [w, h * .47], [w, h], [0, h]], deep);
  ctx.globalAlpha = .35;
  for (let i = 0; i < 14; i++) {
    const y = h * (.21 + (i % 6) * .046), x0 = w * ((i * .181) % 1);
    path(ctx, [[x0, y], [x0 + w * .09, y - 18]], null, p.surface, 1.5);
  }
  ctx.globalAlpha = 1;
  const left = h * .24, right = h * .19;
  path(ctx, [[0, left], [w, right]], null, deep, 2);
  for (let i = 1; i <= 9; i++) {
    const y = left + i * (right - left) / 10, x = w * i / 10;
    path(ctx, [[x - 10, y], [x + 9, y - 1], [x + 2, y + 19]], i % 2 ? red : sun, deep, 1.2);
  }
}

const locations = { lantern: loft, clockwork: workshop, kite: outdoors };

function drawSpecimen(ctx, art, palette, form, x, y, scale, shade = 1) {
  ctx.save();
  ctx.globalAlpha = shade;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  shapes[art.scene](ctx, form, { ink: palette.ink, body: art.colours[Math.max(0, form.colour)],
    light: palette.surface, dark: art.stage[1], warm: art.stage[3] });
  ctx.restore();
}

const formOf = (code) => ({ colour: Math.floor(code / 4), edge: Boolean((code >> 1) & 1), short: Boolean(code & 1) });
const ORDER_IDS = ['blend', 'recessive', 'linked', 'line'];

let background;
function world(ctx, art, palette, geometry, w, h, dpr) {
  const key = [w, h, dpr, geometry.slots[0].top, geometry.slots[5].top, geometry.bench.bottom].join(':');
  if (background?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const layer = canvas.getContext('2d', { alpha: false });
    layer.scale(dpr, dpr);
    locations[art.scene](layer, w, h, art.stage, palette);
    const rim = geometry.bench;
    for (const y of [geometry.slots[0].bottom - 6, geometry.slots[5].bottom - 6]) {
      path(layer, [[0, y - 5], [rim.left + 12, y - 14], [rim.right - 12, y - 14], [w, y - 5],
        [w, y + 14], [0, y + 14]], art.stage[1]);
      fill(layer, art.stage[3], 0, y, w, 2);
      fill(layer, art.stage[0], 0, y + 14, w, 4);
    }
    background = { key, canvas };
  }
  ctx.drawImage(background.canvas, 0, 0, w, h);
}

// Drifting embers keep the loft alive between moves; they stop under reduced motion.
function motes(ctx, w, h, colour, time) {
  for (let i = 0; i < 26; i++) {
    const speed = 13 + (i * 7) % 12;
    const y = h + 20 - ((time * speed + i * 137) % (h + 40));
    const x = (i * 211.7) % w + Math.sin(time * .8 + i) * 16;
    const r = 1.6 + (i % 3) * .9;
    ctx.globalAlpha = .22;
    ellipse(ctx, x, y, r * 2.6, r * 2.6, colour);
    ctx.globalAlpha = .8;
    ellipse(ctx, x, y, r, r, colour);
  }
  ctx.globalAlpha = 1;
}

function sparks(ctx, x, y, age, colour) {
  const phase = Math.min(1, age / 410);
  ctx.globalAlpha = 1 - phase;
  for (let k = 0; k < 7; k++) {
    const angle = k * 0.897 + .25, r = 9 + phase * 27;
    const cx = x + Math.cos(angle) * r, cy = y + Math.sin(angle) * r;
    path(ctx, [[cx - 4, cy], [cx, cy - 6], [cx + 4, cy], [cx, cy + 6]], colour);
  }
  ctx.globalAlpha = 1;
}

const POSE_MS = { react: 700, celebrate: 1100, fail: 1100 };
// The customer answers every move; the pose lasts long enough to read and then settles.
function poseOf(effect, age, status) {
  if (effect && age < Math.max(...Object.values(POSE_MS))) {
    const events = effect.events;
    const state = events.some((e) => e.kind === 'accept') ? 'celebrate'
      : events.some((e) => e.kind === 'reject' || e.kind === 'late') ? 'fail' : 'react';
    if (age < POSE_MS[state]) {
      return { state, k: Math.min(1, age / 90) * Math.min(1, (POSE_MS[state] - age) / 220) };
    }
  }
  if (status === 'won') return { state: 'celebrate', k: 1 };
  if (status === 'lost') return { state: 'fail', k: 1 };
  return { state: 'idle', k: 0 };
}

function limb(ctx, points, ink, cloth) {
  path(ctx, points, null, ink, 11);
  path(ctx, points, null, cloth, 6);
}

function patron(ctx, art, p, { x, y, s }, look, { state, k }, time) {
  const jacket = art.colours[look % art.colours.length];
  const breathe = Math.sin(time * 2.1) * 1.4;
  const lean = state === 'react' ? -.11 * k : state === 'fail' ? .05 * k : 0;
  const hop = state === 'celebrate' ? 5 * k : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // The customer waits in the loft doorway, standing on its threshold.
  path(ctx, [[-56, 0], [-56, -146], [-38, -166], [38, -166], [56, -146], [56, 0]], art.stage[1], p.ink, 4);
  path(ctx, [[-45, 0], [-45, -140], [-31, -155], [31, -155], [45, -140], [45, 0]], art.stage[0]);
  fill(ctx, p.ink, -60, -2, 120, 14);
  fill(ctx, art.stage[1], -60, 0, 120, 5);
  ctx.rotate(lean);
  fill(ctx, p.ink, -16, -36, 12, 36);
  fill(ctx, p.ink, 4, -36, 12, 36);
  fill(ctx, p.ink, -22, -6, 20, 6);
  fill(ctx, p.ink, 2, -6, 20, 6);
  const top = -84 - breathe - hop;
  path(ctx, [[-34, -32], [-32, top + 8], [-18, top], [18, top], [32, top + 8], [36, -32]], jacket, p.ink, 4);
  path(ctx, [[-15, top + 2], [0, top + 22], [15, top + 2], [10, -34], [-10, -34]], art.stage[0]);
  const shoulder = top + 10;
  if (state === 'celebrate') {
    limb(ctx, [[-28, shoulder], [-44, shoulder - 22 * k], [-50, shoulder - 40 * k]], p.ink, jacket);
    limb(ctx, [[28, shoulder], [44, shoulder - 22 * k], [50, shoulder - 40 * k]], p.ink, jacket);
  } else if (state === 'react') {
    limb(ctx, [[-28, shoulder], [-50, shoulder + 12 - 10 * k], [-66, shoulder + 22 - 18 * k]], p.ink, jacket);
    limb(ctx, [[28, shoulder], [36, shoulder + 26], [32, shoulder + 46]], p.ink, jacket);
  } else if (state === 'fail') {
    limb(ctx, [[-28, shoulder], [-20, shoulder + 26], [18, shoulder + 22]], p.ink, jacket);
    limb(ctx, [[28, shoulder], [20, shoulder + 30], [-16, shoulder + 26]], p.ink, jacket);
  } else {
    limb(ctx, [[-28, shoulder], [-36, shoulder + 26], [-33, shoulder + 46]], p.ink, jacket);
    limb(ctx, [[28, shoulder], [36, shoulder + 26], [33, shoulder + 46]], p.ink, jacket);
  }
  ctx.translate(0, top - 22);
  ctx.rotate(state === 'fail' ? Math.sin(time * 15 + 1) * .12 * k : 0);
  ellipse(ctx, 0, 0, 22, 24, p.surface, p.ink, 4);
  if (state === 'celebrate') {
    path(ctx, [[-13, -3], [-9, -7], [-5, -3]], null, p.ink, 2.5);
    path(ctx, [[5, -3], [9, -7], [13, -3]], null, p.ink, 2.5);
    path(ctx, [[-7, 8], [0, 14], [7, 8]], p.ink);
  } else {
    ellipse(ctx, -9, -3, 3, 4, p.ink);
    ellipse(ctx, 9, -3, 3, 4, p.ink);
    if (state === 'fail') path(ctx, [[-6, 12], [0, 8], [6, 12]], null, p.ink, 2.5);
    else if (state === 'react') ellipse(ctx, 0, 10, 3, 3.5 * (1 + k * .4), p.ink);
    else path(ctx, [[-5, 9], [0, 11], [5, 9]], null, p.ink, 2.5);
  }
  if (art.scene === 'clockwork') path(ctx, [[-22, -14], [-22, -34], [20, -34], [20, -15], [32, -15], [32, -8],
    [-32, -8], [-32, -14]], art.stage[1], p.ink, 3);
  else path(ctx, [[-31, -19], [-22, -24], [-12, -38], [18, -37], [25, -19], [32, -13], [-31, -13]], art.stage[1], p.ink, 3);
  ctx.restore();
  const head = { x: x - (top - 22) * s * Math.sin(lean), y: y + (top - 22) * s * Math.cos(lean) };
  return { face: { x: head.x - 22 * s, y: head.y - 24 * s, width: 44 * s, height: 48 * s },
    bounds: { x: x - 52 * s, y: y - 140 * s, width: 104 * s, height: 140 * s }, height: 140 * s };
}

function balloon(ctx, rect, tip, palette, tone) {
  const { x, y, width: w, height: h } = rect;
  const r = Math.min(14, h / 5);
  const side = tip.x > x + w;
  const mid = side ? y + h * .42 : Math.min(x + w - r - 12, Math.max(x + r + 12, tip.x - 18));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  if (side) {
    ctx.lineTo(x + w, mid - 10);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(x + w, mid + 10);
  }
  ctx.arcTo(x + w, y + h, x, y + h, r);
  if (!side) {
    ctx.lineTo(mid + 11, y + h);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(mid - 11, y + h);
  }
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = palette.ink;
  ctx.save();
  ctx.translate(3, 4);
  ctx.globalAlpha = .35;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = tone === 'danger' ? palette.danger : palette.ink;
  ctx.lineWidth = tone === 'danger' ? 4 : 2.5;
  ctx.stroke();
}

let witness = { life: { actors: [] }, stage: { scene: 'counter', subjects: [] } };
export const lifeWitness = () => witness.life;
export const stageWitness = (layer) => ({ scene: witness.stage.scene,
  subjects: witness.stage.subjects.map((subject) => ({ ...subject, layer })) });

export function paint(ctx, { geometry, palette, w, h, dpr, art, status, time, age, effect }) {
  world(ctx, art, palette, geometry, w, h, dpr);
  motes(ctx, w, h, art.stage[3], time);
  const events = effect?.events ?? [];
  const observed = geometry.observed;
  const elapsed = Math.max(0, age);
  const accepted = events.find((e) => e.kind === 'accept');
  const pose = poseOf(effect, elapsed, status);
  const leaving = accepted && pose.state === 'celebrate' && status === 'playing';
  const who = leaving ? accepted.order : geometry.order;
  const spot = geometry.spot;
  const s = spot.height / 152;
  const stand = { x: spot.x + spot.width / 2, y: spot.bottom - 12 * s, s };
  const look = ORDER_IDS.indexOf(who);
  const shape = patron(ctx, art, palette, stand, look, pose, time);
  const id = 'customer-' + who;
  witness = {
    life: { actors: [{ id, role: 'npc', x: stand.x, y: shape.bounds.y, height: shape.height, state: pose.state,
      revision: effect?.serial ?? 0, action: effect?.id ?? null }] },
    stage: { scene: 'counter', subjects: [{ id, kind: 'actor', bounds: shape.bounds, face: shape.face,
      root: { x: stand.x, y: stand.y }, height: shape.height,
      contact: { point: { x: stand.x, y: stand.y }, surface: { x: stand.x, y: stand.y } } }] },
  };

  const bubble = geometry.bubble;
  const tip = bubble.right < shape.face.x ? { x: shape.face.x + 4, y: shape.face.y + shape.face.height * .7 }
    : { x: shape.face.x + shape.face.width * .3, y: shape.face.y - 4 };
  balloon(ctx, bubble, tip, palette, geometry.tone);
  const want = observed.want, sample = geometry.sample;
  drawSpecimen(ctx, art, palette, { colour: want.colour < 0 ? 1 : want.colour, edge: want.petal === 0,
    short: want.height === 0, sway: Math.sin(time * 4.2) }, sample.x + sample.width / 2, sample.y + sample.height * .44,
  Math.min(sample.width / 104, sample.height / 132), want.colour < 0 ? .64 : 1);

  const cross = events.find((e) => e.kind === 'cross');
  const settled = 800;
  const coordinates = geometry.slots.map((r) => [r.x + r.width / 2, r.y + r.height * .5]);
  if (cross && elapsed < 330 && cross.a !== cross.b) {
    const [a, b] = [coordinates[cross.a], coordinates[cross.b]];
    const top = Math.min(a[1], b[1]) - 50;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.bezierCurveTo(a[0], top, b[0], top, ...b);
    ctx.strokeStyle = art.stage[3];
    ctx.lineWidth = 3;
    ctx.globalAlpha = 1 - elapsed / 390;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < geometry.slots.length; i++) {
    const p = observed.pots[i], r = geometry.slots[i];
    const x = coordinates[i][0];
    const isChosen = observed.selected === i;
    const cradle = Math.min(r.width, 120) * .4, depth = Math.max(3, r.height * .07);
    if (isChosen) {
      const glow = ctx.createRadialGradient(x, r.y + r.height * .55, 0, x, r.y + r.height * .55, r.height * .6);
      glow.addColorStop(0, art.stage[3]);
      glow.addColorStop(1, art.stage[3] + '00');
      ctx.globalAlpha = .55 + Math.sin(time * 4) * .1;
      fill(ctx, glow, r.x, r.y, r.width, r.height);
      ctx.globalAlpha = 1;
    }
    ellipse(ctx, x, r.bottom - depth - 2, cradle, depth, art.stage[1], palette.ink, 1.5);
    ellipse(ctx, x, r.bottom - depth - 3, cradle * .88, depth * .6, art.stage[0]);
    if (!p.occupied) continue;
    const index = cross?.kids.indexOf(i) ?? -1;
    const born = index >= 0 && elapsed < settled;
    const beat = Math.max(0, Math.min(1, (elapsed - 100 - index * 47) / 310));
    const picked = events.some((e) => e.kind === 'pick' && e.at === i) && elapsed < 260;
    const hop = picked ? Math.sin(elapsed / 260 * Math.PI) * 9 : 0;
    const scale = Math.min(r.width / 84, (r.height - depth * 2 - 6) / 124) * (isChosen ? 1.06 : 1);
    const form = { colour: p.colour, edge: p.frilly, short: p.dwarf, sway: Math.sin(time * 4.6 + i * 1.3) };
    const foot = r.bottom - depth - 4;
    drawSpecimen(ctx, art, palette, form, x, foot - 62 * scale - hop + (born ? (1 - beat) * 11 : 0),
      scale * (born ? .54 + beat * .46 : 1), born ? .39 + beat * .61 : 1);
    if (born && elapsed > 100 + index * 47 && beat < 1) {
      sparks(ctx, x, r.y + r.height * .45, beat * 410, cross.wanted.includes(i) ? art.stage[3] : palette.surface);
    }
  }
  if (cross && elapsed < 410) sparks(ctx, ...coordinates[cross.b], elapsed, art.stage[3]);
  const hit = events.find((e) => ['pick', 'drop', 'compost', 'reject', 'accept', 'wait', 'dusk'].includes(e.kind));
  if (hit && elapsed < 410) {
    const bubble = geometry.bubble;
    const where = ['accept', 'reject', 'wait', 'dusk'].includes(hit.kind) ?
      [bubble.x + bubble.width / 2, bubble.y + 8] : coordinates[hit.at];
    if (where) sparks(ctx, ...where, elapsed, hit.kind === 'reject' ? palette.danger :
      hit.kind === 'compost' ? palette.surface : art.stage[3]);
  }
}
