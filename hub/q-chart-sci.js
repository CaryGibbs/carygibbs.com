// Science drawings for questions (FB-88, 10 Dec 2026): force diagrams, reaction profiles,
// ray diagrams and circuits, in the same plain black-line style as q-chart.js.
// q-chart.js imports these and adds them to its list of drawing types; the shared helpers
// come back from q-chart.js (a circular import is fine: they're only used when drawing).
// Every field is data, never code, and all text is escaped.

import { INK, GRID, FONT, esc, num, fmt, text, svg, unit, halo, deg, minus, notScale, angleMark } from './q-chart.js?v=20261210u';

// Track the extent of what's drawn, so the picture can be cropped to fit
function box() {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  b.add = (x, y, r = 0) => { b.x0 = Math.min(b.x0, x - r); b.x1 = Math.max(b.x1, x + r); b.y0 = Math.min(b.y0, y - r); b.y1 = Math.max(b.y1, y + r); };
  b.text = (x, y, s, anchor = 'middle', size = 14) => {
    const w = String(s).length * size * 0.58, a = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    b.add(a, y - size * 0.7); b.add(a + w, y + size * 0.7);
  };
  return b;
}
// Crop to the drawn extent, with a margin, and a title on top if there is one
function framed(c, b, body, label, extra = 0) {
  // At least 320 wide, so a tall thin drawing isn't blown up when it fills a column (e.g. as an answer choice)
  const minW = 320 - 28;
  if (b.x1 - b.x0 < minW) { const d = (minW - (b.x1 - b.x0)) / 2; b.x0 -= d; b.x1 += d; }
  const m = 14, top = c.title ? 26 : 0;
  const w = Math.round(b.x1 - b.x0 + 2 * m), h = Math.round(b.y1 - b.y0 + 2 * m + top + extra);
  const t = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  return svg(w, h, t + `<g transform="translate(${fmt(m - b.x0)} ${fmt(m + top - b.y0)})">${body}</g>` + (extra ? notScale(w, h, c) : ''), label);
}
const arrowHead = (x, y, ux, uy, k = 11) =>
  `<path d="M${fmt(x)} ${fmt(y)} L${fmt(x - ux * k - uy * k * 0.45)} ${fmt(y - uy * k + ux * k * 0.45)} L${fmt(x - ux * k + uy * k * 0.45)} ${fmt(y - uy * k - ux * k * 0.45)} Z" fill="${INK}"/>`;
const arrowLine = (x1, y1, x2, y2, w = 2, both = false) => {
  const [ux, uy] = unit([x1, y1], [x2, y2]);
  return `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2 - ux * 6)}" y2="${fmt(y2 - uy * 6)}" stroke="${INK}" stroke-width="${w}"/>` + arrowHead(x2, y2, ux, uy) +
    (both ? arrowHead(x1, y1, -ux, -uy) : '');
};
const line = (x1, y1, x2, y2, o = {}) => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${INK}" stroke-width="${o.w || 1.8}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
const dirOf = d => typeof d === 'string' ? { right: 0, up: 90, left: 180, down: 270 }[d] ?? 0 : num(d);

/* ── Force diagrams ────────────────────────────────────────── */
//   { type: 'forces', body?: 'box' | 'dot', name?: 'Car' (written in the box),
//     arrows: [{ dir: 'up' | 'down' | 'left' | 'right' or degrees (anticlockwise from right), size?: 20, label: '20 N' }],
//     ground?: true, slope?: 30 (box resting on a slope at this angle; the arrows keep page directions),
//     slopeLabel?: '30°' }
//   Arrow lengths follow `size` (biggest force = longest arrow), so equal forces look equal.
export function forces(c) {
  const arrows = c.arrows || [], dot = c.body === 'dot';
  const bw = dot ? 0 : 78, bh = dot ? 0 : 52, slope = num(c.slope);
  const big = Math.max(1, ...arrows.map(a => Math.abs(num(a.size, 1))));
  const b = box();
  let g = '';
  // The body: a box (turned to lie on the slope) or a dot
  const rot = -slope;   // SVG turns clockwise
  const corner = (sx, sy) => { const t = deg(rot); return [sx * Math.cos(t) - sy * Math.sin(t), sx * Math.sin(t) + sy * Math.cos(t)]; };
  if (dot) { g += `<circle cx="0" cy="0" r="6" fill="${INK}"/>`; b.add(0, 0, 8); }
  else {
    const P = [corner(-bw / 2, -bh / 2), corner(bw / 2, -bh / 2), corner(bw / 2, bh / 2), corner(-bw / 2, bh / 2)];
    g += `<polygon points="${P.map(p => p.map(fmt).join(',')).join(' ')}" fill="#f2f2f2" stroke="${INK}" stroke-width="1.8"/>`;
    P.forEach(p => b.add(...p));
    if (c.name) g += text(0, 0, c.name, { size: 13 });
  }
  // The surface underneath
  if (!dot && slope) {
    const t = deg(slope), base = corner(0, bh / 2), ux = Math.cos(t), uy = -Math.sin(t);
    const A = [base[0] - ux * 150, base[1] - uy * 150], B = [base[0] + ux * 90, base[1] + uy * 90];
    const low = A[1] > B[1] ? A : B, high = low === A ? B : A;
    const foot = [high[0], low[1]];
    g += line(...low, ...high) + line(...low, ...foot, { w: 1.4 });
    const r = 34, ex = low[0] + (high[0] > low[0] ? r : -r);
    g += `<path d="M${fmt(ex)} ${fmt(low[1])} A${r} ${r} 0 0 ${high[0] > low[0] ? 0 : 1} ${fmt(low[0] + (high[0] - low[0]) / Math.hypot(high[0] - low[0], high[1] - low[1]) * r)} ${fmt(low[1] + (high[1] - low[1]) / Math.hypot(high[0] - low[0], high[1] - low[1]) * r)}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
    if (c.slopeLabel) { const lx = low[0] + (high[0] > low[0] ? r + 24 : -r - 24); g += halo(lx, low[1] - 10, c.slopeLabel, 'middle', 14); b.text(lx, low[1] - 10, c.slopeLabel); }
    [A, B, foot].forEach(p => b.add(...p));
  } else if (!dot && c.ground) {
    const y = bh / 2;
    g += line(-bw / 2 - 50, y, bw / 2 + 50, y);
    for (let x = -bw / 2 - 46; x < bw / 2 + 50; x += 12) g += line(x, y + 1, x - 8, y + 9, { w: 1 });
    b.add(-bw / 2 - 50, y + 10); b.add(bw / 2 + 50, y + 10);
  }
  // Arrows from the edge of the body outwards
  arrows.forEach(a => {
    const t = deg(dirOf(a.dir)), ux = Math.cos(t), uy = -Math.sin(t);
    let s = 8;
    if (!dot) {   // distance from the centre to the box edge in this direction (in the box's own frame)
      const r = deg(-rot), lx = ux * Math.cos(r) - uy * Math.sin(r), ly = ux * Math.sin(r) + uy * Math.cos(r);
      s = Math.min(Math.abs(lx) > 1e-9 ? bw / 2 / Math.abs(lx) : Infinity, Math.abs(ly) > 1e-9 ? bh / 2 / Math.abs(ly) : Infinity);
    }
    const len = 34 + 72 * Math.abs(num(a.size, big)) / big;
    const x1 = ux * s, y1 = uy * s, x2 = ux * (s + len), y2 = uy * (s + len);
    g += arrowLine(x1, y1, x2, y2, 2.4);
    b.add(x2, y2);
    if (a.label) {
      const anchor = ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle';
      const lx = x2 + ux * 10, ly = y2 + uy * 14 + (Math.abs(uy) < 0.35 ? 0 : 0);
      g += halo(lx, ly, a.label, anchor, 15); b.text(lx, ly, a.label, anchor, 15);
    }
  });
  return framed(c, b, g, describe(c));
}

/* ── Reaction profiles (energy level diagrams) ─────────────── */
//   { type: 'energy', reactants: 4, products: 2, peak: 8 (heights from 0 to 10), catalyst?: 6 (a dashed lower peak),
//     names?: { reactants: 'Reactants', products: 'Products' } ('' to leave one off),
//     arrows?: [{ from: 'reactants' | 'products' | 'peak' | 'catalyst', to: ..., label: 'A', x?: 0..10 }],
//     ticks?: [{ at, text }] (numbers on the energy axis), yLabel?: 'Energy', xLabel?: 'Progress of reaction' }
//   An arrow from one level to another draws dashed guide lines from where that level is drawn.
export function energy(c) {
  const R = num(c.reactants, 4), Pd = num(c.products, 2), PK = num(c.peak, 8), CAT = c.catalyst !== undefined ? num(c.catalyst) : null;
  const left = 40 + (c.ticks ? 26 : 0), top = 26, pw = 300, ph = 220;
  const X = x => left + x / 10 * pw, Y = y => top + ph - y / 10 * ph;
  const level = { reactants: R, products: Pd, peak: PK, catalyst: CAT ?? PK };
  const where = { reactants: [0.6, 2.6], products: [7.4, 9.0], peak: [5, 5], catalyst: [5, 5] };
  let g = '';
  // Axes
  g += line(left, top - 6, left, top + ph, { w: 1.8 }) + arrowHead(left, top - 10, 0, -1, 10) + line(left, top + ph, left + pw, top + ph, { w: 1.8 }) + arrowHead(left + pw + 6, top + ph, 1, 0, 10);
  g += text(14, top + ph / 2, c.yLabel || 'Energy', { size: 13, rotate: -90 });
  g += text(left + pw / 2, top + ph + 20, c.xLabel || 'Progress of reaction', { size: 13 });
  (c.ticks || []).forEach(t => { const y = Y(num(t.at)); g += line(left - 5, y, left, y, { w: 1.3 }) + text(left - 9, y, t.text ?? t.at, { size: 12, anchor: 'end' }); });
  // The curve: flat reactants, a smooth hump to the peak, flat products
  const hump = (pk, dash) => `<path d="M${fmt(X(0.6))} ${fmt(Y(R))} L${fmt(X(2.6))} ${fmt(Y(R))} C${fmt(X(3.6))} ${fmt(Y(R))} ${fmt(X(4.1))} ${fmt(Y(pk))} ${fmt(X(5))} ${fmt(Y(pk))} C${fmt(X(5.9))} ${fmt(Y(pk))} ${fmt(X(6.4))} ${fmt(Y(Pd))} ${fmt(X(7.4))} ${fmt(Y(Pd))} L${fmt(X(9.0))} ${fmt(Y(Pd))}" fill="none" stroke="${INK}" stroke-width="2.2"${dash ? ' stroke-dasharray="7 5"' : ''}/>`;
  g += hump(PK, false);
  if (CAT !== null) g += hump(CAT, true);
  const names = c.names || {};
  if (names.reactants !== '') g += halo(X(1.6), Y(R) + 14, names.reactants || 'Reactants', 'middle', 13);
  if (names.products !== '') g += halo(X(8.2), Y(Pd) + 14, names.products || 'Products', 'middle', 13);
  // Arrows between levels, with dashed guides out to the arrow
  (c.arrows || []).forEach(a => {
    const f = level[a.from], t = level[a.to]; if (f === undefined || t === undefined) return;
    // Activation energy arrows go to the left of the hump, energy change arrows to the right of the products
    const x = num(a.x, a.to === 'peak' || a.to === 'catalyst' ? 2.0 : 9.6);
    const guide = (k, y) => { const [x0, x1] = where[k]; if (x < x0 || x > x1) g += line(X(Math.min(x, x1) - (x < x0 ? 0.25 : 0)), Y(y), X(Math.max(x, x0) + (x > x1 ? 0.25 : 0)), Y(y), { w: 1.2, dash: '5 4' }); };
    guide(a.from, f); guide(a.to, t);
    g += arrowLine(X(x), Y(f), X(x), Y(t), 1.8);
    if (a.label) g += halo(X(x) + 8, (Y(f) + Y(t)) / 2, a.label, 'start', 15);
  });
  return svg(Math.round(left + pw + 40), Math.round(top + ph + 34), g, describe(c));
}

/* ── Ray diagrams ──────────────────────────────────────────── */
//   Mirror:  { type: 'optics', kind: 'mirror', i: 35, labels?: { i: '35°', r: 'x' }, toMirror?: true (mark the angle
//             between the incoming ray and the mirror instead of the normal) }
//   Block:   { type: 'optics', kind: 'block', i: 40, n: 1.5, labels?: { i, r } }   refraction into and out of a glass block
//   Lens:    { type: 'optics', kind: 'lens', f: 2, u: 5, h: 1.4, image?: true }   convex lens, object arrow u from the lens;
//             draws the two standard rays and the image (dashed when it is virtual)
export function optics(c) {
  const k = c.kind || 'mirror';
  if (k === 'lens') return lens(c);
  const L = c.labels || {}, i = num(c.i, 35);
  const b = box();
  let g = '';
  const ray = (x1, y1, x2, y2) => { const [ux, uy] = unit([x1, y1], [x2, y2]); const mx = (x1 + x2) / 2 + ux * 7, my = (y1 + y2) / 2 + uy * 7; return line(x1, y1, x2, y2, { w: 2 }) + arrowHead(mx, my, ux, uy, 11); };
  if (k === 'mirror') {
    const len = 150, t = deg(i);
    const A = [-len * Math.sin(t), -len * Math.cos(t)], B = [len * Math.sin(t), -len * Math.cos(t)];
    g += line(-170, 0, 170, 0, { w: 2.6 });
    for (let x = -166; x < 170; x += 12) g += line(x, 2, x - 8, 11, { w: 1 });
    g += line(0, 8, 0, -175, { w: 1.4, dash: '7 5' }) + halo(0, -186, 'Normal', 'middle', 13);
    g += ray(...A, 0, 0) + ray(0, 0, ...B);
    if (c.toMirror) g += angleMark([0, 0], A, [-170, 0], L.i, false, 40);
    else g += angleMark([0, 0], A, [0, -170], L.i, false, 46);
    if (L.r) g += angleMark([0, 0], [0, -170], B, L.r, false, 36);
    g += halo(150, 22, 'Mirror', 'middle', 13);
    [A, B, [-170, 12], [170, 12], [0, -195]].forEach(p => b.add(...p));
    b.add(-170, -10); b.add(170, 30);
  } else {
    // Glass block: the ray enters the top face at P, bends towards the normal, leaves the bottom face at Q
    const n = num(c.n, 1.5), r = Math.asin(Math.sin(deg(i)) / n), W = 300, H = 130;
    const P = [-40, 0], Q = [P[0] + H * Math.tan(r), H];
    const A = [P[0] - 120 * Math.sin(deg(i)), P[1] - 120 * Math.cos(deg(i))], E = [Q[0] + 110 * Math.sin(deg(i)), Q[1] + 110 * Math.cos(deg(i))];
    g += `<rect x="${-W / 2}" y="0" width="${W}" height="${H}" fill="#eef3f6" stroke="${INK}" stroke-width="1.8"/>` + halo(W / 2 - 40, H - 16, 'Glass', 'middle', 13);
    g += line(P[0], -100, P[0], 60, { w: 1.3, dash: '7 5' }) + line(Q[0], H - 60, Q[0], H + 100, { w: 1.3, dash: '7 5' });
    g += ray(...A, ...P) + ray(...P, ...Q) + ray(...Q, ...E);
    if (L.i) g += angleMark(P, A, [P[0], -100], L.i, false, 40);
    if (L.r) g += angleMark(P, Q, [P[0], 60], L.r, false, 40);
    [A, E, [-W / 2, -100], [W / 2, H + 100]].forEach(p => b.add(...p));
  }
  return framed(c, b, g, describe(c));
}
function lens(c) {
  const f = num(c.f, 2), u = num(c.u, 5), h = num(c.h, 1.4);
  const v = Math.abs(u - f) < 1e-9 ? Infinity : u * f / (u - f), hi = Number.isFinite(v) ? -h * v / u : 0;   // v < 0: virtual
  const xs = [-u, -2 * f, 2 * f, Number.isFinite(v) ? v : 0], x0 = Math.min(...xs) - 0.6, x1 = Math.max(...xs) + 0.6;
  const k = Math.min(48, 380 / (x1 - x0));
  const yMax = Math.max(h, Math.abs(hi), 1.6) + 0.5;
  const X = x => (x - x0) * k, Y = y => (yMax - y) * k;
  let g = '';
  const b = box();
  g += line(X(x0), Y(0), X(x1), Y(0), { w: 1.3 });
  // Lens: a thin biconvex shape with arrowheads at the ends, as on the papers
  const lh = Math.min(yMax - 0.15, Math.max(h, Math.abs(hi), 1.4) + 0.3);
  g += `<path d="M${fmt(X(0))} ${fmt(Y(lh))} Q${fmt(X(0) + 14)} ${fmt(Y(0))} ${fmt(X(0))} ${fmt(Y(-lh))} Q${fmt(X(0) - 14)} ${fmt(Y(0))} ${fmt(X(0))} ${fmt(Y(lh))} Z" fill="#eef3f6" stroke="${INK}" stroke-width="1.6"/>`;
  [[-f, 'F'], [f, 'F'], [-2 * f, '2F'], [2 * f, '2F']].forEach(([x, s]) => { g += line(X(x), Y(0) - 5, X(x), Y(0) + 5, { w: 1.5 }) + text(X(x), Y(0) + 16, s, { size: 13 }); });
  const obj = (x, y, dash) => line(X(x), Y(0), X(x), Y(y) + (y > 0 ? 8 : -8), { w: 2.6, dash }) + arrowHead(X(x), Y(y), 0, y > 0 ? -1 : 1, 11);
  g += obj(-u, h) + halo(X(-u) - 6, Y(h * 0.55), 'Object', 'end', 12);
  const top = [X(-u), Y(h)], atLens = [X(0), Y(h)], centre = [X(0), Y(0)];
  const thin = (a, z, dash) => line(a[0], a[1], z[0], z[1], { w: 1.6, dash });
  if (c.image !== false && Number.isFinite(v)) {
    const img = [X(v), Y(hi)];
    if (v > 0) {
      g += thin(top, atLens) + thin(atLens, img) + thin(top, img);
      g += obj(v, hi) + halo(X(v), Y(hi) + (hi < 0 ? 14 : -12), 'Image', 'middle', 12);
    } else {
      // Rays spread out after the lens: draw them on, and trace them back (dashed) to the virtual image
      const fpt = [X(f), Y(0)], dirA = unit(atLens, fpt), dirB = unit(top, centre);
      const far = (p, d) => [p[0] + d[0] * 140, p[1] + d[1] * 140];
      g += thin(top, atLens) + thin(atLens, far(atLens, dirA)) + thin(top, far(centre, dirB));
      g += thin(atLens, img, '5 4') + thin(centre, img, '5 4');
      g += obj(v, hi, '6 4') + halo(X(v), Y(hi) - 12, 'Image', 'middle', 12);
      b.add(...far(atLens, dirA)); b.add(...far(centre, dirB));
    }
  } else {
    g += thin(top, atLens) + thin(atLens, [X(f), Y(0)]) + thin(top, centre);
  }
  b.add(X(x0), Y(yMax)); b.add(X(x1), Y(-yMax)); b.add(X(-u), Y(h) - 24);
  return framed(c, b, g, describe(c));
}

/* ── Circuits ──────────────────────────────────────────────── */
//   { type: 'circuit', parts: [{ kind, from: { x, y }, to: { x, y }, label?, side?: 'other' }], dots?: [{ x, y }] }
//   Each part sits on a straight line between two grid points (y goes down, like reading a page);
//   wires fill the rest. kinds: wire, cell, battery, lamp, resistor, variable (variable resistor),
//   thermistor, ldr, diode, led, switch (open), closed (closed switch), ammeter, voltmeter, fuse.
//   dots mark junctions. Labels sit above a sideways part and to the right of an upright one.
const SYM = {
  cell: [6, () => line(-4, -17, -4, 17, { w: 2 }) + line(5, -8, 5, 8, { w: 4.5 })],
  battery: [16, () => line(-12, -17, -12, 17, { w: 2 }) + line(-4, -8, -4, 8, { w: 4.5 }) + line(5, -17, 5, 17, { w: 2 }) + line(13, -8, 13, 8, { w: 4.5 }) + line(-4, 0, 5, 0, { w: 1.4, dash: '2 2' })],
  lamp: [13, () => `<circle cx="0" cy="0" r="13" fill="#fff" stroke="${INK}" stroke-width="1.8"/>` + line(-9.2, -9.2, 9.2, 9.2) + line(-9.2, 9.2, 9.2, -9.2)],
  resistor: [19, () => `<rect x="-19" y="-7.5" width="38" height="15" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`],
  fuse: [17, () => `<rect x="-17" y="-6.5" width="34" height="13" fill="#fff" stroke="${INK}" stroke-width="1.8"/>` + line(-17, 0, 17, 0, { w: 1.5 })],
  variable: [19, () => SYM.resistor[1]() + line(-17, 15, 13, -11, { w: 1.6 }) + arrowHead(19, -16, 0.76, -0.65, 9)],
  thermistor: [19, () => SYM.resistor[1]() + line(-15, 16, 15, -14, { w: 1.6 }) + line(15, -14, 25, -14, { w: 1.6 })],
  ldr: [24, () => `<circle cx="0" cy="0" r="24" fill="#fff" stroke="${INK}" stroke-width="1.6"/>` + `<rect x="-14" y="-6" width="28" height="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/>` +
    line(-26, -34, -12, -17, { w: 1.4 }) + arrowHead(-10, -14, 0.64, 0.77, 7) + line(-12, -36, 2, -19, { w: 1.4 }) + arrowHead(4, -16, 0.64, 0.77, 7)],
  diode: [11, () => `<path d="M-9 -10 L-9 10 L9 0 Z" fill="#fff" stroke="${INK}" stroke-width="1.8"/>` + line(10, -11, 10, 11, { w: 2 })],
  led: [11, () => SYM.diode[1]() + line(2, -13, 12, -24, { w: 1.4 }) + arrowHead(14, -26, 0.7, -0.7, 7) + line(9, -10, 19, -21, { w: 1.4 }) + arrowHead(21, -23, 0.7, -0.7, 7)],
  switch: [15, () => `<circle cx="-14" cy="0" r="2.6" fill="${INK}"/><circle cx="14" cy="0" r="2.6" fill="${INK}"/>` + line(-14, 0, 12, -13, { w: 1.8 })],
  closed: [15, () => `<circle cx="-14" cy="0" r="2.6" fill="${INK}"/><circle cx="14" cy="0" r="2.6" fill="${INK}"/>` + line(-14, 0, 14, 0, { w: 1.8 })],
  // Meters: the letter is written upright afterwards, whichever way the meter faces
  ammeter: [14, () => `<circle cx="0" cy="0" r="14" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`, 'A'],
  voltmeter: [14, () => `<circle cx="0" cy="0" r="14" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`, 'V'],
};
export function circuit(c) {
  const parts = c.parts || [];
  const pts = parts.flatMap(p => [p.from, p.to]).filter(Boolean).concat(c.dots || []);
  if (!pts.length) return '';
  const x0 = Math.min(...pts.map(p => num(p.x))), x1 = Math.max(...pts.map(p => num(p.x))), y0 = Math.min(...pts.map(p => num(p.y))), y1 = Math.max(...pts.map(p => num(p.y)));
  const k = Math.min(86, 330 / ((x1 - x0) || 1), 260 / ((y1 - y0) || 1));
  const P = p => [(num(p.x) - x0) * k, (num(p.y) - y0) * k];
  const b = box();
  let g = '', labels = '';
  parts.forEach(p => {
    if (!p.from || !p.to) return;
    const A = P(p.from), B = P(p.to), L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (!L) return;
    const [ux, uy] = unit(A, B), sym = SYM[p.kind];
    b.add(...A, 4); b.add(...B, 4);
    if (!sym) { g += line(...A, ...B); return; }
    const hw = sym[0], M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], ang = Math.atan2(uy, ux) * 180 / Math.PI;
    g += line(...A, M[0] - ux * hw, M[1] - uy * hw) + line(M[0] + ux * hw, M[1] + uy * hw, ...B);
    g += `<g transform="translate(${fmt(M[0])} ${fmt(M[1])}) rotate(${fmt(ang)})">${sym[1]()}</g>`;
    if (sym[2]) g += text(M[0], M[1] + 0.5, sym[2], { size: 15, bold: true });
    b.add(...M, 30);
    if (p.label) {
      // Above a sideways part, to the right of an upright one (or the other side)
      let nx = Math.abs(uy) > 0.5 ? 1 : 0, ny = Math.abs(uy) > 0.5 ? 0 : -1;
      if (p.side === 'other') { nx = -nx; ny = -ny; }
      const d = (p.kind === 'ldr' ? 34 : p.kind === 'cell' || p.kind === 'battery' ? 28 : 24);
      const lx = M[0] + nx * d, ly = M[1] + ny * d, anchor = nx > 0 ? 'start' : nx < 0 ? 'end' : 'middle';
      labels += halo(lx, ly, p.label, anchor, 15); b.text(lx, ly, p.label, anchor, 15);
    }
  });
  (c.dots || []).forEach(d => { const [x, y] = P(d); g += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="3.6" fill="${INK}"/>`; });
  return framed(c, b, g + labels, describe(c));
}

// Words for screen readers (without the answer)
export function describe(c) {
  const t = c.title ? `${c.title}. ` : '';
  if (c.alt) return c.alt;
  if (c.type === 'forces') return `${t}Force diagram${c.name ? ` of a ${c.name}` : ''} with arrows: ${(c.arrows || []).map(a => `${a.label || ''} ${typeof a.dir === 'string' ? a.dir : `at ${a.dir}°`}`.trim()).join(', ')}`;
  if (c.type === 'energy') return `${t}Reaction profile: energy against progress of reaction${c.catalyst !== undefined ? ', with a second dashed curve' : ''}`;
  if (c.type === 'optics') return `${t}${c.kind === 'lens' ? 'Ray diagram for a convex lens' : c.kind === 'block' ? 'Ray of light passing through a glass block' : 'Ray of light reflecting off a plane mirror'}`;
  if (c.type === 'circuit') return `${t}Circuit diagram with ${(c.parts || []).filter(p => p.kind && p.kind !== 'wire').map(p => p.kind === 'closed' ? 'closed switch' : p.kind === 'switch' ? 'open switch' : p.kind === 'variable' ? 'variable resistor' : p.kind === 'ldr' ? 'LDR' : p.kind === 'led' ? 'LED' : p.kind).join(', ')}`;
  return `${t}Diagram`;
}
export const SCIENCE = { forces, energy, optics, circuit };
