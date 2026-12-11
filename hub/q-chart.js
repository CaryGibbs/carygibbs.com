// Charts and tables drawn on questions, in the plain black-line style of
// the KS2 SATs and GCSE papers. A question can carry a `chart` field:
//
//   { type: 'pictogram', title, key: { value: 4, label: 'cakes' },
//     rows: [{ label: 'Monday', count: 6 }, { label: 'Tuesday', count: 3.5 }] }
//     (count may be whole, .25, .5 or .75: part symbols are drawn as part circles)
//
//   { type: 'bar', title, xLabel, yLabel, max, step, minor?,
//     bars: [{ label, value }] }
//     or a dual bar chart: series: ['Boys', 'Girls'], bars: [{ label, values: [3, 5] }]
//
//   { type: 'line', title, xLabel, yLabel, min?, max, step, minor?,
//     points: [{ label, value }] }        (values plotted as crosses joined by lines)
//
//   { type: 'pie', title, slices: [{ label, value }], showValues? }
//     (value is any number: the angle is value ÷ total × 360)
//
//   { type: 'table', title, headers: ['Day', 'Cakes'], rows: [{ cells: ['Monday', 24] }, ...] }
//
//   Shapes and grids: { type: 'shape' }, { type: 'rays' }, { type: 'grid' }, { type: 'cuboid' },
//   curves and circles on axes: { type: 'graph' }, economics: { type: 'econ' },
//   statistics: { type: 'scatter' } (also cumulative frequency), { type: 'histogram' }, { type: 'boxplot' },
//   { type: 'numberline' }, { type: 'tree' }, { type: 'venn' }; geography: { type: 'climate' }, { type: 'pyramid' };
//   circle theorems: { type: 'circle' }, vectors: { type: 'vector' };
//   science (in q-chart-sci.js): { type: 'forces' }, { type: 'energy' }, { type: 'optics' }, { type: 'circuit' }
//   (see each function below for its fields).
//
// chartSvg(chart) returns an SVG (or HTML table) string; the data is only ever
// written as escaped text, never as markup, so it's safe in any pack.

import { SCIENCE } from './q-chart-sci.js?v=20261211d';   // forces, energy, optics, circuit (FB-88)

const INK = '#111', GRID = '#b8b8b8', FAINT = '#e3e3e3', FILL = '#9a9a9a', FONT = 'Arial, Helvetica, sans-serif';
const DUAL = ['#555', '#fff'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const fmt = n => String(Math.round(n * 1000) / 1000);
const text = (x, y, s, o = {}) =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-family="${FONT}" font-size="${o.size || 13}" fill="${INK}"` +
  ` text-anchor="${o.anchor || 'middle'}"${o.bold ? ' font-weight="700"' : ''}${o.rotate ? ` transform="rotate(${o.rotate} ${fmt(x)} ${fmt(y)})"` : ''}` +
  ` dy="0.35em">${esc(s)}</text>`;
const svg = (w, h, body, label) =>
  `<svg class="q-chart-svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" style="max-width:${Math.round(w * 1.3)}px;display:block;margin:0 auto">` +
  `<rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;

// Words for screen readers: what the chart shows, without the answer
function describe(c) {
  const t = c.title ? `${c.title}. ` : '';
  if (c.type === 'pictogram') return `${t}Pictogram. Key: one symbol stands for ${num(c.key?.value, 1)} ${c.key?.label || ''}. ` +
    (c.rows || []).map(r => `${r.label}: ${fmt(num(r.count))} symbols`).join('; ');
  if (c.type === 'bar') return `${t}Bar chart${c.yLabel ? ` of ${c.yLabel}` : ''}`;
  if (c.type === 'line') return `${t}Line graph${c.yLabel ? ` of ${c.yLabel}` : ''}`;
  if (c.type === 'graph') return `${t}Graph sketch`;
  if (c.type === 'econ') {
    const names = [...(c.lines || []), ...(c.curves || [])].map(l => l.label).filter(Boolean)
      .concat(c.costs ? (c.costs.show || ['MC', 'ATC', 'AVC']).map(k => c.costs.labels?.[k] || k) : []);
    return `${t}Economics diagram${c.yLabel || c.xLabel ? ` of ${c.yLabel || ''}${c.yLabel && c.xLabel ? ' against ' : ''}${c.xLabel || ''}` : ''}${names.length ? `, with ${names.join(', ')}` : ''}`;
  }
  if (c.type === 'scatter') return `${t}${c.join === 'curve' ? 'Cumulative frequency graph' : 'Scatter graph'}${c.yLabel ? ` of ${c.yLabel}` : ''}${c.xLabel ? ` against ${c.xLabel}` : ''}`;
  if (c.type === 'histogram') return `${t}Histogram${c.xLabel ? ` of ${c.xLabel}` : ''}`;
  if (c.type === 'boxplot') { const ls = (c.plots || []).map(p => p.label).filter(Boolean); return `${t}${(c.plots || []).length > 1 ? 'Box plots' : 'Box plot'}${c.xLabel ? ` of ${c.xLabel}` : ''}${ls.length ? `: ${ls.join(', ')}` : ''}`; }
  if (c.type === 'numberline') return `${t}Number line from ${minus(num(c.min, -5))} to ${minus(num(c.max, 5))}`;
  if (c.type === 'tree') return `${t}Probability tree diagram${c.stages ? `: ${c.stages.join(', then ')}` : ''}`;
  if (c.type === 'venn') return `${t}Venn diagram with sets ${(c.sets || ['A', 'B']).join(', ')}${(c.shade || []).length ? ', with part of it shaded' : ''}`;
  if (c.type === 'climate') return `${t}Climate graph: monthly rainfall as bars and temperature as a line`;
  if (c.type === 'pyramid') return `${t}Population pyramid by age group, ${c.left || 'male'} and ${c.right || 'female'}`;
  if (c.type === 'circle') return `${t}Circle diagram${c.centre === false ? '' : ` with centre ${c.centre || 'O'}`}${(c.points || []).length ? `, points ${(c.points || []).map(p => p.name).join(', ')}` : ''}`;
  if (c.type === 'vector') return `${t}${c.grid ? 'Vectors on a squared grid' : 'Vector diagram'}${(c.arrows || []).some(a => a.label) ? `, with arrows labelled ${(c.arrows || []).map(a => a.label).filter(Boolean).join(', ')}` : ''}`;
  if (c.type === 'pie') return `${t}Pie chart with sectors: ${(c.slices || []).map(s => s.label).join(', ')}`;
  return `${t}Chart`;
}

/* ── Pictogram ─────────────────────────────────────────────── */
function symbol(cx, cy, r, part) {
  // part: 1 whole, 0.75, 0.5, 0.25 — drawn as a circle with the rest missing
  const ring = `stroke="${INK}" stroke-width="1.5" fill="${FILL}"`;
  if (part >= 0.999) return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${r}" ${ring}/>`;
  const p = Math.round(part * 4) / 4;
  if (p <= 0) return '';
  // Sector from 12 o'clock going clockwise
  const a = p * 2 * Math.PI, ex = cx + r * Math.sin(a), ey = cy - r * Math.cos(a);
  return `<path d="M${fmt(cx)} ${fmt(cy)} L${fmt(cx)} ${fmt(cy - r)} A${r} ${r} 0 ${p > 0.5 ? 1 : 0} 1 ${fmt(ex)} ${fmt(ey)} Z" ${ring}/>`;
}
function pictogram(c) {
  const rows = c.rows || [];
  const r = 14, gap = 6, rowH = 40, labW = 110;
  const most = Math.max(1, ...rows.map(x => Math.ceil(num(x.count))));
  const w = Math.max(360, labW + 20 + most * (2 * r + gap) + 10);
  const top = c.title ? 34 : 10;
  const h = top + rows.length * rowH + 56;
  let b = c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '';
  // Table lines: a column for the labels, a row per item
  b += `<rect x="10" y="${top}" width="${w - 20}" height="${rows.length * rowH}" fill="none" stroke="${INK}" stroke-width="1.2"/>`;
  b += `<line x1="${labW}" y1="${top}" x2="${labW}" y2="${top + rows.length * rowH}" stroke="${INK}" stroke-width="1.2"/>`;
  rows.forEach((row, i) => {
    const y = top + i * rowH;
    if (i) b += `<line x1="10" y1="${y}" x2="${w - 10}" y2="${y}" stroke="${INK}" stroke-width="1.2"/>`;
    b += text(18, y + rowH / 2, row.label, { anchor: 'start' });
    let left = num(row.count);
    for (let k = 0; left > 0.01; k++) {
      b += symbol(labW + 12 + r + k * (2 * r + gap), y + rowH / 2, r, Math.min(1, left));
      left -= 1;
    }
  });
  const ky = top + rows.length * rowH + 30;
  b += symbol(28, ky, r, 1) + text(50, ky, `= ${fmt(num(c.key?.value, 1))} ${c.key?.label || ''}`.trim(), { anchor: 'start' });
  return svg(w, h, b, describe(c));
}

/* ── Axes for bar and line charts ──────────────────────────── */
function axes(c, cats, { w, h, left, right, top, bottom }) {
  const min = num(c.min, 0), max = num(c.max, 10), step = num(c.step, 1) || 1;
  const minor = Math.max(1, Math.round(num(c.minor, 1)));
  const ph = h - top - bottom, pw = w - left - right;
  const yOf = v => top + ph - ((v - min) / (max - min || 1)) * ph;
  let b = '';
  // Minor then major gridlines, so the majors sit on top
  if (minor > 1) for (let v = min; v <= max + 1e-9; v += step / minor)
    b += `<line x1="${left}" x2="${left + pw}" y1="${fmt(yOf(v))}" y2="${fmt(yOf(v))}" stroke="${FAINT}" stroke-width="1"/>`;
  for (let v = min; v <= max + 1e-9; v += step) {
    const y = yOf(v);
    b += `<line x1="${left}" x2="${left + pw}" y1="${fmt(y)}" y2="${fmt(y)}" stroke="${GRID}" stroke-width="1"/>`;
    b += `<line x1="${left - 5}" x2="${left}" y1="${fmt(y)}" y2="${fmt(y)}" stroke="${INK}" stroke-width="1.2"/>`;
    b += text(left - 9, y, fmt(v), { anchor: 'end', size: 12 });
  }
  b += `<line x1="${left}" y1="${top}" x2="${left}" y2="${top + ph}" stroke="${INK}" stroke-width="1.5"/>`;
  b += `<line x1="${left}" y1="${top + ph}" x2="${left + pw}" y2="${top + ph}" stroke="${INK}" stroke-width="1.5"/>`;
  if (c.yLabel) b += text(16, top + ph / 2, c.yLabel, { rotate: -90, size: 12 });
  if (c.xLabel) b += text(left + pw / 2, h - 12, c.xLabel, { size: 12 });
  if (c.title) b += text(w / 2, 18, c.title, { bold: true, size: 15 });
  const slot = pw / Math.max(1, cats.length);
  return { b, yOf, slot, ph, pw, min, max };
}

function bar(c) {
  const bars = c.bars || [];
  const series = Array.isArray(c.series) && c.series.length > 1 ? c.series.slice(0, 2) : null;
  const w = Math.max(380, 80 + bars.length * (series ? 90 : 64)), h = 320 + (series ? 26 : 0);
  const box = { w, h, left: 60, right: 16, top: c.title ? 36 : 14, bottom: (c.xLabel ? 56 : 36) + (series ? 26 : 0) };
  const { b: grid, yOf, slot, ph, min } = axes(c, bars, box);
  let b = grid;
  const base = box.top + ph;
  bars.forEach((it, i) => {
    const x0 = box.left + i * slot;
    const vals = series ? (it.values || []).slice(0, 2).map(v => num(v)) : [num(it.value)];
    const bw = Math.min(46, slot * (series ? 0.36 : 0.6));
    const start = x0 + (slot - bw * vals.length) / 2;
    vals.forEach((v, k) => {
      const y = yOf(Math.max(min, v));
      b += `<rect x="${fmt(start + k * bw)}" y="${fmt(y)}" width="${fmt(bw)}" height="${fmt(base - y)}" fill="${series ? DUAL[k] : FILL}" stroke="${INK}" stroke-width="1.3"/>`;
    });
    b += text(x0 + slot / 2, base + 16, it.label, { size: 12 });
  });
  if (series) {
    const ky = h - 16;
    series.forEach((s, k) => {
      const kx = box.left + k * 130;
      b += `<rect x="${kx}" y="${ky - 7}" width="14" height="14" fill="${DUAL[k]}" stroke="${INK}" stroke-width="1.2"/>` + text(kx + 20, ky, s, { anchor: 'start', size: 12 });
    });
  }
  return svg(w, h, b, describe(c));
}

function line(c) {
  const pts = c.points || [];
  const w = Math.max(380, 80 + pts.length * 56), h = 320;
  const box = { w, h, left: 60, right: 16, top: c.title ? 36 : 14, bottom: c.xLabel ? 56 : 36 };
  const { b: grid, yOf, slot, ph } = axes(c, pts, box);
  let b = grid;
  const base = box.top + ph;
  const xy = pts.map((p, i) => [box.left + i * slot + slot / 2, yOf(num(p.value))]);
  pts.forEach((p, i) => {
    b += `<line x1="${fmt(xy[i][0])}" x2="${fmt(xy[i][0])}" y1="${base}" y2="${base + 5}" stroke="${INK}" stroke-width="1.2"/>`;
    b += text(xy[i][0], base + 16, p.label, { size: 12 });
  });
  if (xy.length > 1) b += `<polyline points="${xy.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  xy.forEach(([x, y]) => { b += `<path d="M${fmt(x - 5)} ${fmt(y - 5)} L${fmt(x + 5)} ${fmt(y + 5)} M${fmt(x + 5)} ${fmt(y - 5)} L${fmt(x - 5)} ${fmt(y + 5)}" stroke="${INK}" stroke-width="1.8"/>`; });
  return svg(w, h, b, describe(c));
}

function pie(c) {
  const slices = (c.slices || []).filter(s => num(s.value) > 0);
  const total = slices.reduce((n, s) => n + num(s.value), 0) || 1;
  const w = 420, top = c.title ? 36 : 12, r = 120, cx = w / 2, cy = top + r + 16, h = cy + r + 40;
  let b = c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '';
  let a0 = 0;
  const labels = [];
  slices.forEach(s => {
    const frac = num(s.value) / total, a1 = a0 + frac * 2 * Math.PI;
    const p = a => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    b += frac >= 0.9999
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
      : `<path d="M${cx} ${cy} L${fmt(x0)} ${fmt(y0)} A${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${fmt(x1)} ${fmt(y1)} Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`;
    // Right-angle marks on quarter sectors, as on the papers
    if (Math.abs(frac - 0.25) < 1e-6) {
      const s1 = [Math.sin(a0), -Math.cos(a0)], s2 = [Math.sin(a1), -Math.cos(a1)], k = 14;
      b += `<path d="M${fmt(cx + s1[0] * k)} ${fmt(cy + s1[1] * k)} L${fmt(cx + (s1[0] + s2[0]) * k)} ${fmt(cy + (s1[1] + s2[1]) * k)} L${fmt(cx + s2[0] * k)} ${fmt(cy + s2[1] * k)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`;
    }
    const mid = (a0 + a1) / 2, inside = frac >= 0.08;
    const lr = inside ? r * 0.6 : r + 18;
    const lab = c.showValues ? `${s.label} (${fmt(num(s.value))})` : s.label;
    labels.push(text(cx + lr * Math.sin(mid), cy - lr * Math.cos(mid), lab,
      { size: 13, anchor: inside ? 'middle' : (Math.sin(mid) >= 0 ? 'start' : 'end') }));
    a0 = a1;
  });
  b += `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${INK}"/>` + labels.join('');
  return svg(w, h, b, describe(c));
}

function table(c) {
  const head = (c.headers || []).map(x => `<th>${esc(x)}</th>`).join('');
  // Firestore can't hold arrays inside arrays, so rows are saved as { cells: [...] }
  const rows = (c.rows || []).map(r => `<tr>${((Array.isArray(r) ? r : r?.cells) || []).map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('');
  return `<table class="q-chart-table">${c.title ? `<caption>${esc(c.title)}</caption>` : ''}${head ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${rows}</tbody></table>`;
}

/* ── Geometry helpers ──────────────────────────────────────── */
const deg = d => d * Math.PI / 180;
// Fit math-style points (y up) into a box; returns a mapper to SVG pixels
function fitter(pts, w, h, pad) {
  const xs = pts.map(p => num(p.x)), ys = pts.map(p => num(p.y));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / ((x1 - x0) || 1), (h - 2 * pad) / ((y1 - y0) || 1));
  const ox = (w - (x1 - x0) * k) / 2, oy = (h - (y1 - y0) * k) / 2;
  return p => [ox + (num(p.x) - x0) * k, h - (oy + (num(p.y) - y0) * k)];
}
const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
// Angle mark at vertex v between points a and b: arc (or square for a right angle) and a label
function angleMark(v, a, b, label, right, r = 22) {
  const u1 = unit(v, a), u2 = unit(v, b);
  let out = '';
  if (right) {
    const k = 13;
    out += `<path d="M${fmt(v[0] + u1[0] * k)} ${fmt(v[1] + u1[1] * k)} L${fmt(v[0] + (u1[0] + u2[0]) * k)} ${fmt(v[1] + (u1[1] + u2[1]) * k)} L${fmt(v[0] + u2[0] * k)} ${fmt(v[1] + u2[1] * k)}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
  } else {
    const cross = u1[0] * u2[1] - u1[1] * u2[0];
    const dot = u1[0] * u2[0] + u1[1] * u2[1];
    const big = Math.atan2(Math.abs(cross), dot) > Math.PI ? 1 : 0;
    out += `<path d="M${fmt(v[0] + u1[0] * r)} ${fmt(v[1] + u1[1] * r)} A${r} ${r} 0 ${big} ${cross > 0 ? 1 : 0} ${fmt(v[0] + u2[0] * r)} ${fmt(v[1] + u2[1] * r)}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
  }
  if (label) {
    let bx = u1[0] + u2[0], by = u1[1] + u2[1];
    const bl = Math.hypot(bx, by);
    if (bl < 1e-6) { bx = -u1[1]; by = u1[0]; } else { bx /= bl; by /= bl; }
    const d = r + 18 + Math.min(16, String(label).length * 2.5);
    out += text(v[0] + bx * d, v[1] + by * d, label, { size: 16 });
  }
  return out;
}
const notScale = (w, h, c) => c.notToScale === false ? '' : text(w - 10, h - 12, 'Not drawn accurately', { anchor: 'end', size: 12 });

/* ── Polygon with labels: sides, angles, vertices ──────────── */
//   { type: 'shape', points: [{ x, y, label? }], sides: [{ from, to, label?, ticks? }],
//     angles: [{ at, label?, right? }], notToScale? }  (y goes up, like a graph)
function shape(c) {
  const pts = c.points || [];
  if (pts.length < 2) return '';
  const w = 420, h = 300, top = c.title ? 26 : 0;
  const map = fitter(pts, w, h - top - 20, 52);
  const P = pts.map(p => { const [x, y] = map(p); return [x, y + top]; });
  const cx = P.reduce((n, p) => n + p[0], 0) / P.length, cy = P.reduce((n, p) => n + p[1], 0) / P.length;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  b += `<polygon points="${P.map(p => p.map(fmt).join(',')).join(' ')}" fill="${c.shade ? '#e6e6e6' : '#fff'}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  const n = P.length;
  (c.angles || []).forEach(a => {
    const i = num(a.at); if (!P[i]) return;
    b += angleMark(P[i], P[(i - 1 + n) % n], P[(i + 1) % n], a.label, a.right);
  });
  (c.sides || []).forEach(sd => {
    const A = P[num(sd.from)], B = P[num(sd.to)]; if (!A || !B) return;
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, [ux, uy] = unit(A, B);
    let nx = -uy, ny = ux;
    if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - cx) ** 2 + (my - cy) ** 2) { nx = -nx; ny = -ny; }
    const t = Math.round(num(sd.ticks));
    for (let k = 0; k < t; k++) {
      const off = (k - (t - 1) / 2) * 5;
      const px = mx + ux * off, py = my + uy * off;
      b += `<line x1="${fmt(px - nx * 6)}" y1="${fmt(py - ny * 6)}" x2="${fmt(px + nx * 6)}" y2="${fmt(py + ny * 6)}" stroke="${INK}" stroke-width="1.4"/>`;
    }
    if (sd.label) {
      const d = 14 + Math.abs(nx) * String(sd.label).length * 4;
      b += text(mx + nx * d, my + ny * d, sd.label, { size: 16 });
    }
  });
  P.forEach((p, i) => {
    if (!pts[i].label) return;
    const [ux, uy] = unit([cx, cy], p);
    b += text(p[0] + ux * 16, p[1] + uy * 16, pts[i].label, { size: 17, bold: true });
  });
  if (c.notToScale !== false && (c.sides || c.angles)) b += notScale(w, h, c);
  return svg(w, h, b, c.title || 'Shape diagram');
}

/* ── Angles at a point, on a straight line, crossing lines ─── */
//   { type: 'rays', rays: [0, 40, 180], angles: [{ from: 0, to: 1, label: '40°', right? }],
//     line?: true (draw rays at 0 and 180 as one straight line), labels?: ['A','B',...] }
//   Ray directions are in degrees, anticlockwise from pointing right.
function rays(c) {
  const R = c.rays || [];
  const w = 420, h = 300, cx = w / 2, cy = h / 2 + (c.title ? 12 : 0), len = 130;
  const end = d => [cx + len * Math.cos(deg(d)), cy - len * Math.sin(deg(d))];
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  R.forEach(d => { const [x, y] = end(num(d)); b += `<line x1="${cx}" y1="${cy}" x2="${fmt(x)}" y2="${fmt(y)}" stroke="${INK}" stroke-width="1.8"/>`; });
  (c.angles || []).forEach((a, ai) => {
    const d1 = num(R[num(a.from)]), d2 = num(R[num(a.to)]);
    let span = ((d2 - d1) % 360 + 360) % 360;
    if (a.right) { b += angleMark([cx, cy], end(d1), end(d2), a.label, true); return; }
    // Neighbouring arcs at different sizes, so each angle reads as its own
    const r = 26 + (ai % 2) * 12;
    const p1 = [cx + r * Math.cos(deg(d1)), cy - r * Math.sin(deg(d1))], p2 = [cx + r * Math.cos(deg(d2)), cy - r * Math.sin(deg(d2))];
    b += `<path d="M${fmt(p1[0])} ${fmt(p1[1])} A${r} ${r} 0 ${span > 180 ? 1 : 0} 0 ${fmt(p2[0])} ${fmt(p2[1])}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
    if (a.label) {
      const mid = d1 + span / 2, d = r + 24 + Math.min(14, String(a.label).length * 2);
      b += text(cx + d * Math.cos(deg(mid)), cy - d * Math.sin(deg(mid)), a.label, { size: 16 });
    }
  });
  (c.labels || []).forEach((l, i) => { if (l && R[i] !== undefined) { const [x, y] = end(num(R[i])); const u = unit([cx, cy], [x, y]); b += text(x + u[0] * 12, y + u[1] * 12, l, { size: 17, bold: true }); } });
  b += `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${INK}"/>`;
  // Trim empty space above and below (e.g. angles on a straight line use only the top half)
  const ys = R.map(d => end(num(d))[1]).concat([cy]);
  const y0 = Math.max(0, Math.min(...ys) - 34 - (c.title ? 24 : 0)), y1 = Math.min(h, Math.max(...ys) + 44);
  const hh = Math.round(y1 - y0);
  if (c.notToScale !== false) b += notScale(w, y1, c);
  return svg(w, hh, `<g transform="translate(0 ${fmt(-y0)})">${b}</g>`, c.title || 'Angle diagram');
}

/* ── Coordinate grid ───────────────────────────────────────── */
//   { type: 'grid', xMin, xMax, yMin, yMax, points: [{ x, y, label? }],
//     shapes: [{ points: [{ x, y }], dashed?, shade? }], mirror?: { x } or { y } }
function grid(c) {
  const x0 = Math.floor(num(c.xMin, 0)), x1 = Math.ceil(num(c.xMax, 10)), y0 = Math.floor(num(c.yMin, 0)), y1 = Math.ceil(num(c.yMax, 10));
  const u = Math.min(34, 380 / ((x1 - x0) || 1), 320 / ((y1 - y0) || 1));
  const pad = 34, top = c.title ? 28 : 8;
  const w = (x1 - x0) * u + pad * 2, h = (y1 - y0) * u + pad + top + 18;
  const X = x => pad + (x - x0) * u, Y = y => top + 10 + (y1 - y) * u;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  for (let x = x0; x <= x1; x++) b += `<line x1="${fmt(X(x))}" x2="${fmt(X(x))}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${GRID}" stroke-width="1"/>`;
  for (let y = y0; y <= y1; y++) b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1))}" y1="${fmt(Y(y))}" y2="${fmt(Y(y))}" stroke="${GRID}" stroke-width="1"/>`;
  const ax = Math.min(Math.max(0, x0), x1), ay = Math.min(Math.max(0, y0), y1);
  b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1))}" y1="${fmt(Y(ay))}" y2="${fmt(Y(ay))}" stroke="${INK}" stroke-width="1.8"/>`;
  b += `<line x1="${fmt(X(ax))}" x2="${fmt(X(ax))}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${INK}" stroke-width="1.8"/>`;
  const every = (x1 - x0) > 12 ? 2 : 1;
  for (let x = x0; x <= x1; x++) if (x !== ax && x % every === 0) b += text(X(x), Y(ay) + 13, x, { size: 11 });
  for (let y = y0; y <= y1; y++) if (y !== ay && y % every === 0) b += text(X(ax) - 9, Y(y), y, { size: 11, anchor: 'end' });
  b += text(X(ax) - 9, Y(ay) + 13, 0, { size: 11, anchor: 'end' });
  b += text(X(x1) + 12, Y(ay), 'x', { size: 13, bold: true }) + text(X(ax), Y(y1) - 10, 'y', { size: 13, bold: true });
  if (c.mirror && c.mirror.x !== undefined) b += `<line x1="${fmt(X(num(c.mirror.x)))}" x2="${fmt(X(num(c.mirror.x)))}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${INK}" stroke-width="2.2" stroke-dasharray="8 5"/>`;
  if (c.mirror && c.mirror.y !== undefined) b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1))}" y1="${fmt(Y(num(c.mirror.y)))}" y2="${fmt(Y(num(c.mirror.y)))}" stroke="${INK}" stroke-width="2.2" stroke-dasharray="8 5"/>`;
  (c.shapes || []).forEach(s => {
    const ps = (s.points || []).map(p => `${fmt(X(num(p.x)))},${fmt(Y(num(p.y)))}`).join(' ');
    b += `<polygon points="${ps}" fill="${s.shade ? 'rgba(0,0,0,0.18)' : 'none'}" stroke="${INK}" stroke-width="2"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
  });
  (c.points || []).forEach(p => {
    const px = X(num(p.x)), py = Y(num(p.y));
    b += `<path d="M${fmt(px - 5)} ${fmt(py - 5)} L${fmt(px + 5)} ${fmt(py + 5)} M${fmt(px + 5)} ${fmt(py - 5)} L${fmt(px - 5)} ${fmt(py + 5)}" stroke="${INK}" stroke-width="2"/>`;
    if (p.label) b += `<text x="${fmt(px + 8)}" y="${fmt(py - 9)}" font-family="${FONT}" font-size="14" font-weight="700" fill="${INK}" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(p.label)}</text>`;
  });
  return svg(Math.round(w), Math.round(h), b, c.title || 'Coordinate grid');
}

/* ── Cuboid with labelled edges ────────────────────────────── */
//   { type: 'cuboid', length: '6 cm', width: '3 cm', height: '4 cm', l?, w?, h? (drawing proportions) }
function cuboid(c) {
  const L = num(c.l, parseFloat(c.length) || 6), W = num(c.w, parseFloat(c.width) || 3), H = num(c.h, parseFloat(c.height) || 4);
  const k = Math.min(200 / (L + W * 0.5), 170 / (H + W * 0.5));
  const dx = W * 0.5 * k * 0.9, dy = W * 0.5 * k * 0.6, lx = L * k, hy = H * k;
  const w = Math.round(lx + dx + 150), h = Math.round(hy + dy + 70);
  const ox = 70, oy = h - 34;
  const f = [[ox, oy], [ox + lx, oy], [ox + lx, oy - hy], [ox, oy - hy]];
  const bk = f.map(([x, y]) => [x + dx, y - dy]);
  const ln = (a, b2, dash) => `<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b2[0])}" y2="${fmt(b2[1])}" stroke="${INK}" stroke-width="1.7"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
  let b = '';
  b += `<polygon points="${f.map(p => p.map(fmt).join(',')).join(' ')}" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;
  b += ln(bk[0], bk[1], true) + ln(bk[0], bk[3], true) + ln(f[0], bk[0], true);   // hidden edges, dashed
  b += ln(f[1], bk[1]) + ln(f[2], bk[2]) + ln(f[3], bk[3]) + ln(bk[1], bk[2]) + ln(bk[2], bk[3]);
  if (c.length) b += text(ox + lx / 2, oy + 16, c.length, { size: 16 });
  if (c.height) b += text(ox - 10, oy - hy / 2, c.height, { size: 16, anchor: 'end' });
  if (c.width) b += text(ox + lx + dx / 2 + 12, oy - dy / 2 + 4, c.width, { size: 16, anchor: 'start' });
  if (c.notToScale !== false) b += notScale(w, h, c);
  return svg(w, h, b, 'Cuboid');
}

/* ── Curves and circles on axes (A level graph sketching) ──── */
//   { type: 'graph', xMin, xMax, yMin, yMax, title?,
//     grid?: true (squared grid with numbered axes) or false (plain sketch axes, the default),
//     step?: 1 (axis numbering when grid is on), equal?: false (true keeps x and y units the same,
//       e.g. for circles; default true when there's a circle),
//     curves: [ one of:
//       { kind: 'poly', coeffs: [a, b, c, ...] }        a·xⁿ + b·xⁿ⁻¹ + ... (highest power first)
//       { kind: 'poly', roots: [-2, 1, 3], a?: 1 }      a(x + 2)(x − 1)(x − 3); repeat a root for a double root
//       { kind: 'recip', a?: 1, h?: 0, k?: 0, power?: 1 }  y = a / (x − h)^power + k (power 1 or 2)
//       { kind: 'line', m, c } or { kind: 'line', x }     y = mx + c, or a vertical line
//       { kind: 'circle', cx, cy, r }
//       { kind: 'exp', a?: 1, b: 2, k?: 0 }               y = a·bˣ + k
//       { kind: 'sin' | 'cos', a?: 1, b?: 1, c?: 0, k?: 0, degrees?: true }  y = a·sin(bx + c) + k
//       { kind: 'points', points: [{x, y}, ...], smooth?: true }  a curve through given points
//     each curve may also have: shift: {x, y}, stretch: {x, y} (y = sy·f((x − dx)/sx) + dy),
//       reflect: 'x' | 'y', dashed?, label? (placed near labelAt: x, or at the right end), from?, to? (x range)
//     ],
//     asymptotes: [{ x } or { y }, label?],   dashed lines
//     points: [{ x, y, label?, open? }],      dots with labels such as "(2, 3)"
//     axisLabels?: { x: 'x', y: 'y' }, origin?: true (writes O) }
// Curves are data, never code: only the kinds above can be drawn.
function curveFn(cv) {
  const n = k => num(cv[k], 0);
  let f;
  switch (cv.kind) {
    case 'poly':
      if (Array.isArray(cv.roots)) { const a = num(cv.a, 1); f = x => cv.roots.reduce((p, r) => p * (x - num(r)), a); }
      else { const co = (cv.coeffs || []).map(v => num(v)); f = x => co.reduce((p, a) => p * x + a, 0); }
      break;
    case 'recip': { const a = num(cv.a, 1), h = n('h'), k = n('k'), pw = num(cv.power, 1) === 2 ? 2 : 1; f = x => a / Math.pow(x - h, pw) + k; break; }
    case 'line': f = x => num(cv.m) * x + num(cv.c); break;
    case 'exp': { const a = num(cv.a, 1), b = num(cv.b, Math.E), k = n('k'); f = x => a * Math.pow(b, x) + k; break; }
    case 'sin': case 'cos': {
      const a = num(cv.a, 1), b = num(cv.b, 1), c = n('c'), k = n('k'), d = cv.degrees === false ? 1 : Math.PI / 180;
      const t = cv.kind === 'sin' ? Math.sin : Math.cos; f = x => a * t((b * x + c) * d) + k; break;
    }
    case 'points': {
      const P = (cv.points || []).map(p => [num(p.x), num(p.y)]).sort((p, q) => p[0] - q[0]);
      if (P.length < 2) return null;
      f = x => {
        if (x < P[0][0] || x > P[P.length - 1][0]) return NaN;
        let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++;
        const [x1, y1] = P[i], [x2, y2] = P[i + 1], t = (x - x1) / ((x2 - x1) || 1);
        if (cv.smooth === false) return y1 + t * (y2 - y1);
        // Cubic Hermite with slopes from neighbours (Catmull-Rom style); flat at turning points
        const slope = j => {
          if (j <= 0) return (P[1][1] - P[0][1]) / ((P[1][0] - P[0][0]) || 1);
          if (j >= P.length - 1) { const m = P.length - 1; return (P[m][1] - P[m - 1][1]) / ((P[m][0] - P[m - 1][0]) || 1); }
          const a = (P[j][1] - P[j - 1][1]), b = (P[j + 1][1] - P[j][1]);
          if (a * b <= 0) return 0;
          return (P[j + 1][1] - P[j - 1][1]) / ((P[j + 1][0] - P[j - 1][0]) || 1);
        };
        const hgap = x2 - x1, m1 = slope(i) * hgap, m2 = slope(i + 1) * hgap, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * y2 + (t3 - t2) * m2;
      };
      break;
    }
    default: return null;
  }
  const sx = num(cv.stretch?.x, 1) || 1, sy = num(cv.stretch?.y, 1), dx = num(cv.shift?.x), dy = num(cv.shift?.y);
  const rx = cv.reflect === 'y' ? -1 : 1, ry = cv.reflect === 'x' ? -1 : 1;
  return x => sy * ry * f(rx * (x - dx) / sx) + dy;
}
function graph(c) {
  const x0 = num(c.xMin, -5), x1 = num(c.xMax, 5), y0 = num(c.yMin, -5), y1 = num(c.yMax, 5);
  const curves = c.curves || [];
  const equal = c.equal ?? curves.some(cv => cv.kind === 'circle');
  const top = c.title ? 28 : 10, pad = 30, maxW = 400, maxH = 320;
  let ux = maxW / ((x1 - x0) || 1), uy = maxH / ((y1 - y0) || 1);
  if (equal) ux = uy = Math.min(ux, uy);
  else { ux = Math.min(ux, uy * 8); uy = Math.min(uy, ux * 8); }
  const pw = (x1 - x0) * ux, ph = (y1 - y0) * uy, w = Math.round(pw + pad * 2 + 10), h = Math.round(ph + top + pad + 10);
  const X = x => pad + (x - x0) * ux, Y = y => top + 10 + (y1 - y) * uy;
  const inX = x => x >= x0 && x <= x1, inY = y => y >= y0 && y <= y1;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  const clipId = 'gc' + Math.random().toString(36).slice(2, 8);
  b += `<defs><clipPath id="${clipId}"><rect x="${fmt(X(x0))}" y="${fmt(Y(y1))}" width="${fmt(pw)}" height="${fmt(ph)}"/></clipPath></defs>`;
  const ax = inX(0) ? 0 : x0, ay = inY(0) ? 0 : y0;
  let nums = '';
  if (c.grid) {
    const st = num(c.step, 1) || 1;
    for (let x = Math.ceil(x0 / st) * st; x <= x1 + 1e-9; x += st) b += `<line x1="${fmt(X(x))}" x2="${fmt(X(x))}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${FAINT}" stroke-width="1"/>`;
    for (let y = Math.ceil(y0 / st) * st; y <= y1 + 1e-9; y += st) b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1))}" y1="${fmt(Y(y))}" y2="${fmt(Y(y))}" stroke="${FAINT}" stroke-width="1"/>`;
    const every = (x1 - x0) / st > 14 ? 2 * st : st;
    nums = '';
    for (let x = Math.ceil(x0 / every) * every; x <= x1 + 1e-9; x += every) if (Math.abs(x - ax) > 1e-9) nums += halo(X(x), Y(ay) + 12, minus(x), 'middle', 11);
    for (let y = Math.ceil(y0 / every) * every; y <= y1 + 1e-9; y += every) if (Math.abs(y - ay) > 1e-9) nums += halo(X(ax) - 6, Y(y), minus(y), 'end', 11);
  }
  // Axes with arrowheads
  const arrow = (xa, ya, dir) => dir === 'r'
    ? `<path d="M${fmt(xa)} ${fmt(ya)} l-8 -4 l0 8 Z" fill="${INK}"/>` : `<path d="M${fmt(xa)} ${fmt(ya)} l-4 8 l8 0 Z" fill="${INK}"/>`;
  b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1) + 6)}" y1="${fmt(Y(ay))}" y2="${fmt(Y(ay))}" stroke="${INK}" stroke-width="1.5"/>` + arrow(X(x1) + 8, Y(ay), 'r');
  b += `<line x1="${fmt(X(ax))}" x2="${fmt(X(ax))}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1) - 6)}" stroke="${INK}" stroke-width="1.5"/>` + arrow(X(ax), Y(y1) - 8, 'u');
  const al = c.axisLabels || {};
  b += text(X(x1) + 14, Y(ay) + 2, al.x || 'x', { size: 14, anchor: 'start' }) + text(X(ax) + 10, Y(y1) - 4, al.y || 'y', { size: 14, anchor: 'start' });
  if (c.origin !== false && ax === 0 && ay === 0) b += text(X(0) - 7, Y(0) + 12, 'O', { size: 12, anchor: 'end' });
  // Asymptotes
  (c.asymptotes || []).forEach(a => {
    if (a.x !== undefined) { const xx = X(num(a.x)); b += `<line x1="${fmt(xx)}" x2="${fmt(xx)}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${INK}" stroke-width="1.3" stroke-dasharray="6 5"/>`; if (a.label) b += halo(xx + 5, Y(y1) + 10, a.label, 'start'); }
    else if (a.y !== undefined) { const yy = Y(num(a.y)); b += `<line x1="${fmt(X(x0))}" x2="${fmt(X(x1))}" y1="${fmt(yy)}" y2="${fmt(yy)}" stroke="${INK}" stroke-width="1.3" stroke-dasharray="6 5"/>`; if (a.label) b += halo(X(x1) - 2, yy - 10, a.label, 'end'); }
  });
  // Curves
  let lines = '', labels = '';
  curves.forEach(cv => {
    const dash = cv.dashed ? ' stroke-dasharray="7 5"' : '';
    if (cv.kind === 'circle') {
      const sxr = ux * num(cv.r, 1), syr = uy * num(cv.r, 1);
      lines += `<ellipse cx="${fmt(X(num(cv.cx)))}" cy="${fmt(Y(num(cv.cy)))}" rx="${fmt(sxr)}" ry="${fmt(syr)}" fill="none" stroke="${INK}" stroke-width="2"${dash}/>`;
      if (cv.label) labels += halo(X(num(cv.cx)) + sxr * 0.75 + 6, Y(num(cv.cy)) - syr * 0.75 - 6, cv.label, 'start');
      return;
    }
    if (cv.kind === 'line' && cv.x !== undefined) {
      const xx = X(num(cv.x)); lines += `<line x1="${fmt(xx)}" x2="${fmt(xx)}" y1="${fmt(Y(y0))}" y2="${fmt(Y(y1))}" stroke="${INK}" stroke-width="2"${dash}/>`;
      if (cv.label) labels += halo(xx + 6, Y(y1) + 12, cv.label, 'start');
      return;
    }
    const f = curveFn(cv); if (!f) return;
    const a = Math.max(x0, num(cv.from, x0)), z = Math.min(x1, num(cv.to, x1)), N = 600;
    const lo = y0 - (y1 - y0) * 3, hi = y1 + (y1 - y0) * 3;
    let d = '', pen = false, prev = null, last = null;
    for (let i = 0; i <= N; i++) {
      const x = a + (z - a) * i / N, y = f(x);
      const ok = Number.isFinite(y) && y > lo && y < hi;
      // A jump across the view (an asymptote) lifts the pen
      if (ok && prev !== null && Math.abs(y - prev) > (y1 - y0) * 1.5) pen = false;
      if (ok) { d += `${pen ? 'L' : 'M'}${fmt(X(x))} ${fmt(Y(y))}`; pen = true; if (inY(y)) last = [x, y]; } else pen = false;
      prev = ok ? y : null;
    }
    if (d) lines += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round"${dash}/>`;
    if (cv.label) {
      let at = cv.labelAt !== undefined ? [num(cv.labelAt), f(num(cv.labelAt))] : last;
      if (at && Number.isFinite(at[1])) labels += halo(X(at[0]) + 6, Y(Math.min(y1, Math.max(y0, at[1]))) - 10, cv.label, cv.labelAt !== undefined ? 'start' : 'end');
    }
  });
  b += `<g clip-path="url(#${clipId})">${lines}</g>`;
  // Points
  (c.points || []).forEach(p => {
    const px = X(num(p.x)), py = Y(num(p.y));
    b += `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="3.6" fill="${p.open ? '#fff' : INK}" stroke="${INK}" stroke-width="1.5"/>`;
    if (p.label) {
      const right = p.side === 'left' ? false : p.side === 'right' ? true : px < X(x1) - 70, up = !(p.below);
      b += halo(px + (right ? 8 : -8), py + (up ? -11 : 14), p.label, right ? 'start' : 'end');
    }
  });
  b += nums + labels;
  return svg(w, h, b, c.title || 'Graph');
}
const minus = n => fmt(n).replace('-', '\u2212');
const halo = (x, y, s, anchor = 'start', size = 14) =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-family="${FONT}" font-size="${size}" fill="${INK}" text-anchor="${anchor}" paint-order="stroke" stroke="#fff" stroke-width="3.5" dy="0.35em">${esc(s)}</text>`;

/* ── Economics diagrams ────────────────────────────────────── */
//   { type: 'econ', title?, xLabel: 'Quantity', yLabel: 'Price', xMax?: 10, yMax?: 10,
//     lines: [ { from: {x, y}, to: {x, y}, label?, labelAt?: 'end' | 'start', dashed? }
//              or { x, label? } (vertical, e.g. LRAS) or { y, label? } (horizontal, e.g. P = AR = MR) ],
//     curves: [ any 'graph' curve kind, with from?/to? and label? ],
//     costs?: { fixed, a, b, c, show: ['MC', 'ATC', 'AVC', 'AFC'], labels?: { ATC: 'AC' } }
//       from total cost TC = fixed + a·q − b·q² + c·q³, so MC always cuts AVC and ATC at their lowest points,
//     points: [ { x, y, drop?: true | 'x' | 'y', xText?: 'Q1', yText?: 'P1', label?, dot?: true } ]
//       (drop draws dashed lines to the axes and writes xText under the x axis, yText left of the y axis),
//     areas: [ { points: [{x, y}, ...], shade?: 'light' | 'dark' | 'hatch' | 'dots', label? } ],
//     arrows: [ { from: {x, y}, to: {x, y}, label? } ]   (shift arrows),
//     notes: [ { x, y, text, anchor? } ],
//     ticks?: { x: [{ at, text }], y: [{ at, text }] }  (numbers or words on the axes) }
//   Units are abstract: 0..xMax across, 0..yMax up. No numbers on the axes unless ticks are given.
function econCosts(k) {
  const F = num(k.fixed), a = num(k.a), b = num(k.b), c = num(k.c);
  return {
    MC: q => a - 2 * b * q + 3 * c * q * q,
    AVC: q => a - b * q + c * q * q,
    ATC: q => a - b * q + c * q * q + F / q,
    AFC: q => F / q,
  };
}
function econ(c) {
  const xm = num(c.xMax, 10) || 10, ym = num(c.yMax, 10) || 10;
  const yTicks = c.ticks?.y || [], xTicks = c.ticks?.x || [];
  const yTextW = Math.max(0, ...(c.points || []).map(p => String(p.yText || '').length), ...yTicks.map(t => String(t.text ?? '').length));
  const left = 30 + Math.min(40, yTextW * 7.5), top = (c.title ? 30 : 6) + (c.yLabel ? 26 : 10), pw = 310, ph = 236;
  const right = 58, bottom = 46, w = Math.round(left + pw + right), h = Math.round(top + ph + bottom);
  const X = x => left + (x / xm) * pw, Y = y => top + ph - (y / ym) * ph;
  const P = p => [X(num(p?.x)), Y(num(p?.y))];
  const id = 'ec' + Math.random().toString(36).slice(2, 8);
  let defs = `<clipPath id="${id}c"><rect x="${left}" y="${top}" width="${pw}" height="${ph}"/></clipPath>` +
    `<pattern id="${id}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#fff"/><line x1="0" y1="0" x2="0" y2="7" stroke="#555" stroke-width="1.6"/></pattern>` +
    `<pattern id="${id}d" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#fff"/><circle cx="3" cy="3" r="1.1" fill="#444"/></pattern>` +
    `<marker id="${id}a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="${INK}"/></marker>`;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  // Shaded areas first, so lines sit on top
  const fills = { light: '#d9d9d9', dark: '#8c8c8c', hatch: `url(#${id}h)`, dots: `url(#${id}d)` };
  let areaLabels = '';
  (c.areas || []).forEach(a => {
    const pts = (a.points || []).map(P);
    if (pts.length < 3) return;
    b += `<polygon points="${pts.map(p => p.map(fmt).join(',')).join(' ')}" fill="${fills[a.shade] || fills.light}" stroke="none"/>`;
    if (a.label) {
      const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cy = pts.reduce((n, p) => n + p[1], 0) / pts.length;
      areaLabels += halo(cx, cy, a.label, 'middle', 15);
    }
  });
  // Dashed guides from points to the axes
  let guides = '', axisText = '';
  (c.points || []).forEach(p => {
    const [px, py] = P(p);
    const dx = p.drop === true || p.drop === 'x', dy = p.drop === true || p.drop === 'y';
    if (dx) guides += `<line x1="${fmt(px)}" y1="${fmt(py)}" x2="${fmt(px)}" y2="${fmt(Y(0))}" stroke="${INK}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
    if (dy) guides += `<line x1="${fmt(px)}" y1="${fmt(py)}" x2="${fmt(X(0))}" y2="${fmt(py)}" stroke="${INK}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
    if (p.xText) axisText += text(px, Y(0) + 15, p.xText, { size: 13 });
    if (p.yText) axisText += text(X(0) - 7, py, p.yText, { size: 13, anchor: 'end' });
  });
  xTicks.forEach(t => { const x = X(num(t.at)); axisText += `<line x1="${fmt(x)}" x2="${fmt(x)}" y1="${fmt(Y(0))}" y2="${fmt(Y(0) + 5)}" stroke="${INK}" stroke-width="1.2"/>` + text(x, Y(0) + 15, t.text ?? t.at, { size: 12 }); });
  yTicks.forEach(t => { const y = Y(num(t.at)); axisText += `<line x1="${fmt(X(0) - 5)}" x2="${fmt(X(0))}" y1="${fmt(y)}" y2="${fmt(y)}" stroke="${INK}" stroke-width="1.2"/>` + text(X(0) - 8, y, t.text ?? t.at, { size: 12, anchor: 'end' }); });
  // Lines and curves (clipped to the plot), labels kept for the end
  let lines = '', labels = '';
  // Label boxes already used (from the text's rough width), so labels don't land on each other
  const placed = [];
  const span = (x, y, s, anchor) => { const wd = String(s).length * 8.5 + 12, x0 = anchor === 'end' ? x - wd : anchor === 'middle' ? x - wd / 2 : x; return [x0 - 6, x0 + wd - 6, y - 8, y + 8]; };
  const clash = (x, y, s, anchor) => { const a = span(x, y, s, anchor); return placed.some(b => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]); };
  const place = (x, y, s, anchor) => placed.push(span(x, y, s, anchor));
  const end = (pt, dir, s) => {
    // Label just beyond the end of a line, pushed outwards along it, kept inside the picture,
    // and nudged down if it would sit on top of another label (curves that end close together)
    const lx = Math.min(w - 4, Math.max(4, pt[0] + dir[0] * 12));
    let ly = Math.min(Y(0) - 9, Math.max(top - 4, pt[1] + dir[1] * 12));   // never on the x axis
    const anchor = dir[0] < -0.3 ? 'end' : dir[0] > 0.3 ? 'start' : 'middle';
    for (let k = 0; k < 6 && clash(lx, ly, s, anchor); k++) ly += 16;
    place(lx, ly, s, anchor);
    return halo(lx, ly, s, anchor, 14);
  };
  (c.lines || []).forEach(l => {
    const dash = l.dashed ? ' stroke-dasharray="7 5"' : '';
    if (l.x !== undefined) {
      const xx = X(num(l.x));
      lines += `<line x1="${fmt(xx)}" x2="${fmt(xx)}" y1="${fmt(Y(0))}" y2="${fmt(Y(ym * 0.94))}" stroke="${INK}" stroke-width="2"${dash}/>`;
      if (l.label) { let ly = Y(ym * 0.94) - 10; for (let k = 0; k < 4 && clash(xx, ly, l.label, 'middle'); k++) ly += 16; place(xx, ly, l.label, 'middle'); labels += halo(xx, ly, l.label, 'middle'); }
      return;
    }
    if (l.y !== undefined) {
      const yy = Y(num(l.y));
      lines += `<line x1="${fmt(X(0))}" x2="${fmt(X(xm * 0.95))}" y1="${fmt(yy)}" y2="${fmt(yy)}" stroke="${INK}" stroke-width="2"${dash}/>`;
      if (l.label) labels += halo(X(xm * 0.95) + 6, yy, l.label, 'start');
      return;
    }
    const A = P(l.from), B = P(l.to);
    lines += `<line x1="${fmt(A[0])}" y1="${fmt(A[1])}" x2="${fmt(B[0])}" y2="${fmt(B[1])}" stroke="${INK}" stroke-width="2"${dash}/>`;
    if (l.label) labels += l.labelAt === 'start' ? end(A, unit(B, A), l.label) : end(B, unit(A, B), l.label);
  });
  const trace = (f, a, z, label, dash, labelAt) => {
    const N = 300; let d = '', pen = false, lastIn = null, prevIn = null;
    for (let i = 0; i <= N; i++) {
      const x = a + (z - a) * i / N, y = f(x);
      const ok = Number.isFinite(y) && y > -ym && y < ym * 3;
      if (ok) { d += `${pen ? 'L' : 'M'}${fmt(X(x))} ${fmt(Y(y))}`; pen = true; if (y >= 0 && y <= ym) { prevIn = lastIn; lastIn = [x, y]; } } else pen = false;
    }
    if (d) lines += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round"${dash ? ' stroke-dasharray="7 5"' : ''}/>`;
    if (label && labelAt !== undefined && Number.isFinite(f(num(labelAt)))) {
      const lx = num(labelAt), A = P({ x: lx, y: f(lx) }), B = P({ x: lx + xm / 100, y: f(lx + xm / 100) });
      const u = unit(A, B);   // write it to the upper right of the curve at that point
      labels += end(A, [Math.abs(u[1]) + 0.35, -Math.abs(u[0]) - 0.2].map(v => v / Math.hypot(Math.abs(u[1]) + 0.35, Math.abs(u[0]) + 0.2)), label);
    } else if (label && lastIn) labels += end(P({ x: lastIn[0], y: lastIn[1] }), prevIn ? unit(P({ x: prevIn[0], y: prevIn[1] }), P({ x: lastIn[0], y: lastIn[1] })) : [1, 0], label);
  };
  (c.curves || []).forEach(cv => {
    const f = curveFn(cv); if (!f) return;
    trace(f, Math.max(0, num(cv.from, 0)), Math.min(xm, num(cv.to, xm)), cv.label, cv.dashed, cv.labelAt);
  });
  if (c.costs) {
    const fn = econCosts(c.costs), names = c.costs.labels || {};
    const from = num(c.costs.from, xm * 0.06), to = Math.min(xm, num(c.costs.to, xm * 0.96));
    (c.costs.show || ['MC', 'ATC', 'AVC']).forEach(k => { if (fn[k]) trace(fn[k], from, to, names[k] || k, false); });
  }
  // Shift arrows
  let arrows = '';
  (c.arrows || []).forEach(a => {
    const A = P(a.from), B = P(a.to);
    arrows += `<line x1="${fmt(A[0])}" y1="${fmt(A[1])}" x2="${fmt(B[0])}" y2="${fmt(B[1])}" stroke="${INK}" stroke-width="1.6" marker-end="url(#${id}a)"/>`;
    if (a.label) { const u = unit(A, B); arrows += halo((A[0] + B[0]) / 2 - u[1] * 12, (A[1] + B[1]) / 2 + u[0] * 12 - 2, a.label, 'middle', 13); }
  });
  // Axes: plain L shape with O, word labels at the ends
  b = `<defs>${defs}</defs>` + b;
  let axes = `<line x1="${fmt(X(0))}" y1="${fmt(Y(ym))}" x2="${fmt(X(0))}" y2="${fmt(Y(0))}" stroke="${INK}" stroke-width="1.8"/>` +
    `<line x1="${fmt(X(0))}" y1="${fmt(Y(0))}" x2="${fmt(X(xm))}" y2="${fmt(Y(0))}" stroke="${INK}" stroke-width="1.8"/>`;
  axes += text(X(0) - 7, Y(0) + 13, 'O', { size: 13, anchor: 'end' });
  if (c.yLabel) axes += text(X(0) - 6, Y(ym) - 14, c.yLabel, { size: 13, anchor: 'start', bold: true });
  if (c.xLabel) axes += text(X(xm), Y(0) + 33, c.xLabel, { size: 13, anchor: 'end', bold: true });
  const dots = (c.points || []).filter(p => p.dot || p.label).map(p => {
    const [px, py] = P(p);
    return (p.dot === false ? '' : `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="3.4" fill="${INK}"/>`) +
      (p.label ? halo(px + (p.side === 'left' ? -8 : 8), py + (p.below ? 13 : -11), p.label, p.side === 'left' ? 'end' : 'start', 14) : '');
  }).join('');
  (c.notes || []).forEach(n => { labels += halo(X(num(n.x)), Y(num(n.y)), n.text, n.anchor || 'middle', 13); });
  b += `<g clip-path="url(#${id}c)">${guides}${lines}</g>` + axes + arrows + dots + axisText + areaLabels + labels;
  return svg(w, h, b, describe(c));
}


/* ══ Statistics, probability and geography (10 Dec) ═════════════ */

// A "nice" step for an axis: 1, 2, 2.5 or 5 times a power of ten
function niceStep(range, target = 6) {
  const raw = Math.abs(range) / target || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
// Values from a to z in steps of s, without floating-point creep
const steps = (a, z, s) => { const out = []; if (!(s > 0)) return out; const n = Math.floor((z - a) / s + 1e-9); for (let i = 0; i <= n && i < 400; i++) out.push(+(a + i * s).toFixed(9)); return out; };
const cross = (x, y, k = 5) => `<path d="M${fmt(x - k)} ${fmt(y - k)} L${fmt(x + k)} ${fmt(y + k)} M${fmt(x + k)} ${fmt(y - k)} L${fmt(x - k)} ${fmt(y + k)}" stroke="${INK}" stroke-width="1.8"/>`;
const uid = p => p + Math.random().toString(36).slice(2, 8);

// Graph-paper plot with numbered axes, as on the statistics papers.
//   o: { x0, x1, xs, y0, y1, ys, minor, left, top, pw, ph, xLabel, yLabel, xNums, yNums, yGrid }
function paperAxes(o) {
  const X = x => o.left + (x - o.x0) / ((o.x1 - o.x0) || 1) * o.pw;
  const Y = y => o.top + o.ph - (y - o.y0) / ((o.y1 - o.y0) || 1) * o.ph;
  const m = Math.max(1, Math.min(10, Math.round(num(o.minor, 2))));
  let b = '';
  const vline = (x, col) => `<line x1="${fmt(X(x))}" x2="${fmt(X(x))}" y1="${fmt(Y(o.y0))}" y2="${fmt(Y(o.y1))}" stroke="${col}" stroke-width="1"/>`;
  const hline = (y, col) => `<line x1="${fmt(X(o.x0))}" x2="${fmt(X(o.x1))}" y1="${fmt(Y(y))}" y2="${fmt(Y(y))}" stroke="${col}" stroke-width="1"/>`;
  if (m > 1) {
    steps(o.x0, o.x1, o.xs / m).forEach(x => { b += vline(x, FAINT); });
    if (o.yGrid !== false) steps(o.y0, o.y1, o.ys / m).forEach(y => { b += hline(y, FAINT); });
  }
  const xt = steps(o.x0, o.x1, o.xs), yt = steps(o.y0, o.y1, o.ys);
  xt.forEach(x => { b += vline(x, GRID); });
  if (o.yGrid !== false) yt.forEach(y => { b += hline(y, GRID); });
  b += `<line x1="${fmt(X(o.x0))}" x2="${fmt(X(o.x1))}" y1="${fmt(Y(o.y0))}" y2="${fmt(Y(o.y0))}" stroke="${INK}" stroke-width="1.6"/>`;
  if (o.yNums !== false || o.yLabel) b += `<line x1="${fmt(X(o.x0))}" x2="${fmt(X(o.x0))}" y1="${fmt(Y(o.y0))}" y2="${fmt(Y(o.y1))}" stroke="${INK}" stroke-width="1.6"/>`;
  const xEvery = xt.length > 11 ? 2 : 1, yEvery = yt.length > 11 ? 2 : 1;
  if (o.xNums !== false) xt.forEach((x, i) => {
    if (i % xEvery) return;
    b += `<line x1="${fmt(X(x))}" x2="${fmt(X(x))}" y1="${fmt(Y(o.y0))}" y2="${fmt(Y(o.y0) + 5)}" stroke="${INK}" stroke-width="1.2"/>` + text(X(x), Y(o.y0) + 16, minus(x), { size: 12 });
  });
  if (o.yNums !== false) yt.forEach((y, i) => {
    if (i % yEvery) return;
    b += `<line x1="${fmt(X(o.x0) - 5)}" x2="${fmt(X(o.x0))}" y1="${fmt(Y(y))}" y2="${fmt(Y(y))}" stroke="${INK}" stroke-width="1.2"/>` + text(X(o.x0) - 8, Y(y), minus(y), { size: 12, anchor: 'end' });
  });
  if (o.xLabel) b += text(o.left + o.pw / 2, Y(o.y0) + 36, o.xLabel, { size: 13 });
  if (o.yLabel) b += text(14, o.top + o.ph / 2, o.yLabel, { size: 13, rotate: -90 });
  return { b, X, Y };
}

/* ── Scatter graphs and cumulative frequency ───────────────── */
//   { type: 'scatter', title?, xMin, xMax, xStep, yMin, yMax, yStep, minor?: 2, xLabel, yLabel,
//     points: [{ x, y, label? }],          crosses (label writes a letter beside one)
//     join?: 'curve' | 'line',             join the points (cumulative frequency: 'curve')
//     line?: { from: { x, y }, to: { x, y }, label? },   e.g. a line of best fit
//     guides?: [{ y } or { x }, label?],   dashed reading lines: from an axis to the curve
//       (or line), then to the other axis (e.g. reading the median off a cumulative frequency curve)
//     dots?: false (no crosses, just the curve) }
function scatter(c) {
  const x0 = num(c.xMin, 0), x1 = num(c.xMax, 10), y0 = num(c.yMin, 0), y1 = num(c.yMax, 10);
  const xs = num(c.xStep, niceStep(x1 - x0)) || 1, ys = num(c.yStep, niceStep(y1 - y0)) || 1;
  const top = c.title ? 34 : 14, left = c.yLabel ? 64 : 46, pw = 330, ph = 240, w = left + pw + 20, h = top + ph + (c.xLabel ? 50 : 30);
  const { b: axes, X, Y } = paperAxes({ x0, x1, xs, y0, y1, ys, minor: c.minor ?? 2, left, top, pw, ph, xLabel: c.xLabel, yLabel: c.yLabel });
  let b = (c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '') + axes;
  const pts = (c.points || []).map(p => ({ x: num(p.x), y: num(p.y), label: p.label })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  // The joined curve or line, as a function, so guides can read off it
  let f = null;
  if (c.join === 'curve' && pts.length > 1) f = curveFn({ kind: 'points', points: pts });
  else if (c.join === 'line' && pts.length > 1) f = curveFn({ kind: 'points', points: pts, smooth: false });
  if (f) {
    const s = [...pts].sort((p, q) => p.x - q.x), a = s[0].x, z = s[s.length - 1].x;
    let d = '';
    for (let i = 0; i <= 300; i++) { const x = a + (z - a) * i / 300, y = f(x); if (Number.isFinite(y)) d += `${d ? 'L' : 'M'}${fmt(X(x))} ${fmt(Y(y))}`; }
    b += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  if (c.line) {
    const A = c.line.from || {}, B = c.line.to || {};
    b += `<line x1="${fmt(X(num(A.x)))}" y1="${fmt(Y(num(A.y)))}" x2="${fmt(X(num(B.x)))}" y2="${fmt(Y(num(B.y)))}" stroke="${INK}" stroke-width="1.8"/>`;
    if (c.line.label) b += halo(X(num(B.x)) + 4, Y(num(B.y)) - 10, c.line.label, 'end', 13);
    if (!f) { const m = (num(B.y) - num(A.y)) / ((num(B.x) - num(A.x)) || 1); f = x => num(A.y) + m * (x - num(A.x)); }
  }
  // Reading lines
  (c.guides || []).forEach(g => {
    if (!f) return;
    let gx, gy;
    if (g.x !== undefined) { gx = num(g.x); gy = f(gx); }
    else if (g.y !== undefined) {
      gy = num(g.y);
      // Where the curve reaches this height (the curve rises, as cumulative frequency does)
      for (let i = 0, prev = null; i <= 2000; i++) {
        const x = x0 + (x1 - x0) * i / 2000, y = f(x);
        if (Number.isFinite(y) && prev && (prev[1] - gy) * (y - gy) <= 0) { gx = prev[0] + (x - prev[0]) * ((gy - prev[1]) / ((y - prev[1]) || 1)); break; }
        if (Number.isFinite(y)) prev = [x, y];
      }
    }
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) return;
    const dash = `stroke="${INK}" stroke-width="1.3" stroke-dasharray="6 4"`;
    b += `<line x1="${fmt(X(x0))}" y1="${fmt(Y(gy))}" x2="${fmt(X(gx))}" y2="${fmt(Y(gy))}" ${dash}/><line x1="${fmt(X(gx))}" y1="${fmt(Y(gy))}" x2="${fmt(X(gx))}" y2="${fmt(Y(y0))}" ${dash}/>`;
    if (g.label) b += halo(X(gx) + 6, Y(y0) - 12, g.label, 'start', 13);
  });
  if (c.dots !== false) pts.forEach(p => {
    b += cross(X(p.x), Y(p.y), 4.5);
    if (p.label) b += halo(X(p.x) + 8, Y(p.y) - 10, p.label, 'start', 14);
  });
  return svg(Math.round(w), Math.round(h), b, describe(c));
}

/* ── Histograms (unequal class widths) ─────────────────────── */
//   { type: 'histogram', title?, xLabel, yLabel?: 'Frequency density',
//     classes: [{ from, to, freq }],     bar heights are worked out: frequency ÷ class width
//     xMin?, xMax?, xStep?, yMax?, yStep?, minor?: 2,
//     yNums?: false (hide the scale, for "use the bar marked ..." questions),
//     hide?: [index]  (leave a bar out, for "complete the histogram"),
//     barLabels?: [{ index, text }]  (a letter or note on a bar) }
function histogram(c) {
  const cls = (c.classes || []).map(k => ({ from: num(k.from), to: num(k.to), freq: num(k.freq) })).filter(k => k.to > k.from);
  const fd = k => k.freq / (k.to - k.from);
  const x0 = num(c.xMin, cls.length ? Math.min(...cls.map(k => k.from)) : 0), x1 = num(c.xMax, cls.length ? Math.max(...cls.map(k => k.to)) : 10);
  const most = Math.max(0.0001, ...cls.map(fd));
  const ys = num(c.yStep, niceStep(most * 1.1, 6)) || 1;
  const y1 = num(c.yMax, Math.ceil((most * 1.08) / ys - 1e-9) * ys);
  const xs = num(c.xStep, niceStep(x1 - x0, 8)) || 1;
  const yLabel = c.yLabel ?? 'Frequency density';
  const top = c.title ? 34 : 14, left = c.yNums === false ? 40 : 66, pw = 330, ph = 230, w = left + pw + 20, h = top + ph + (c.xLabel ? 50 : 30);
  const { b: axes, X, Y } = paperAxes({ x0, x1, xs, y0: 0, y1, ys, minor: c.minor ?? 2, left, top, pw, ph, xLabel: c.xLabel, yLabel, yNums: c.yNums });
  let b = (c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '') + axes;
  const hide = new Set((c.hide || []).map(Number));
  cls.forEach((k, i) => {
    if (hide.has(i)) return;
    const xa = X(k.from), xb = X(k.to), yt = Y(fd(k));
    b += `<rect x="${fmt(xa)}" y="${fmt(yt)}" width="${fmt(xb - xa)}" height="${fmt(Y(0) - yt)}" fill="#c4c4c4" fill-opacity="0.45" stroke="${INK}" stroke-width="1.5"/>`;
  });
  (c.barLabels || []).forEach(l => { const k = cls[num(l.index)]; if (k) b += halo((X(k.from) + X(k.to)) / 2, Math.min(Y(fd(k)) + 16, (Y(fd(k)) + Y(0)) / 2), l.text, 'middle', 14); });
  return svg(Math.round(w), Math.round(h), b, describe(c));
}

/* ── Box plots ─────────────────────────────────────────────── */
//   { type: 'boxplot', title?, min, max, step, minor?: 2, xLabel,
//     plots: [{ label?, min, q1, median, q3, max, outliers?: [values] }] }   (several stack, for comparing;
//     min and max are the whisker ends, outliers are crosses beyond them)
function boxplot(c) {
  const plots = c.plots || [];
  const x0 = num(c.min, 0), x1 = num(c.max, 10), xs = num(c.step, niceStep(x1 - x0, 8)) || 1;
  const labW = Math.min(90, Math.max(0, ...plots.map(p => String(p.label || '').length)) * 7.5);
  const top = c.title ? 34 : 12, left = 20 + labW + (labW ? 8 : 0), pw = 380 - labW, rowH = 62, ph = Math.max(1, plots.length) * rowH + 10;
  const w = left + pw + 22, h = top + ph + (c.xLabel ? 50 : 30);
  const { b: axes, X } = paperAxes({ x0, x1, xs, y0: 0, y1: 1, ys: 1, minor: c.minor ?? 2, left, top, pw, ph, xLabel: c.xLabel, yNums: false, yGrid: false });
  let b = (c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '') + axes;
  plots.forEach((p, i) => {
    const cy = top + 10 + i * rowH + rowH / 2, hh = 16;
    const v = k => X(num(p[k]));
    const ln = (xa, ya, xb, yb) => `<line x1="${fmt(xa)}" y1="${fmt(ya)}" x2="${fmt(xb)}" y2="${fmt(yb)}" stroke="${INK}" stroke-width="1.8"/>`;
    b += ln(v('min'), cy, v('q1'), cy) + ln(v('q3'), cy, v('max'), cy);
    b += ln(v('min'), cy - 9, v('min'), cy + 9) + ln(v('max'), cy - 9, v('max'), cy + 9);
    b += `<rect x="${fmt(v('q1'))}" y="${fmt(cy - hh)}" width="${fmt(v('q3') - v('q1'))}" height="${2 * hh}" fill="#fff" fill-opacity="0.6" stroke="${INK}" stroke-width="1.8"/>`;
    b += ln(v('median'), cy - hh, v('median'), cy + hh);
    (p.outliers || []).forEach(o => { b += cross(X(num(o)), cy, 5); });
    if (p.label) b += text(left - 8, cy, p.label, { size: 13, anchor: 'end', bold: true });
  });
  return svg(Math.round(w), Math.round(h), b, describe(c));
}

/* ── Number lines ──────────────────────────────────────────── */
//   { type: 'numberline', min, max, step?: 1, numbers?: 'all' | n (every n-th tick) | [values] | 'ends' | 'none',
//     regions?: [{ from?, to?, fromOpen?, toOpen? }],  inequalities: open ○ or filled ● circles;
//       leave out from (or to) for an arrow to the end of the line,
//     marks?: [{ at, label }],                        arrows pointing at a place (e.g. "A")
//     title? }
function numberline(c) {
  const lo = num(c.min, -5), hi = num(c.max, 5), st = num(c.step, 1) || 1;
  const regions = c.regions || [], marks = c.marks || [];
  const w = 420, left = 30, right = 30, pw = w - left - right;
  const top = (c.title ? 28 : 6) + (marks.length ? 40 : 0) + regions.length * 18 + 14;
  const ly = top, h = ly + 34;
  const X = v => left + (v - lo) / ((hi - lo) || 1) * pw;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  b += `<line x1="${left - 16}" x2="${w - right + 16}" y1="${ly}" y2="${ly}" stroke="${INK}" stroke-width="1.6"/>`;
  const ticks = steps(lo, hi, st), nn = c.numbers ?? 'all';
  const show = (v, i) => nn === 'all' ? true : nn === 'none' ? false : nn === 'ends' ? (i === 0 || i === ticks.length - 1)
    : Array.isArray(nn) ? nn.some(x => Math.abs(num(x) - v) < 1e-9) : (i % Math.max(1, num(nn, 1)) === 0);
  ticks.forEach((v, i) => {
    b += `<line x1="${fmt(X(v))}" x2="${fmt(X(v))}" y1="${ly - 6}" y2="${ly + 6}" stroke="${INK}" stroke-width="1.3"/>`;
    if (show(v, i)) b += text(X(v), ly + 19, Math.abs(v) >= 1000 ? minus(v).replace(/\d+/, d => Number(d).toLocaleString('en-GB')) : minus(v), { size: 13 });
  });
  regions.forEach((r, i) => {
    const y = ly - 18 - i * 18;
    const a = r.from !== undefined && r.from !== null ? X(num(r.from)) : left - 14;
    const z = r.to !== undefined && r.to !== null ? X(num(r.to)) : w - right + 14;
    b += `<line x1="${fmt(a)}" x2="${fmt(z)}" y1="${y}" y2="${y}" stroke="${INK}" stroke-width="2.2"/>`;
    if (r.from === undefined || r.from === null) b += `<path d="M${fmt(a - 6)} ${y} l9 -5 l0 10 Z" fill="${INK}"/>`;
    else b += `<line x1="${fmt(a)}" x2="${fmt(a)}" y1="${y}" y2="${ly}" stroke="${INK}" stroke-width="1" stroke-dasharray="2 2"/>` +
      `<circle cx="${fmt(a)}" cy="${y}" r="5.5" fill="${r.fromOpen ? '#fff' : INK}" stroke="${INK}" stroke-width="1.8"/>`;
    if (r.to === undefined || r.to === null) b += `<path d="M${fmt(z + 6)} ${y} l-9 -5 l0 10 Z" fill="${INK}"/>`;
    else b += `<line x1="${fmt(z)}" x2="${fmt(z)}" y1="${y}" y2="${ly}" stroke="${INK}" stroke-width="1" stroke-dasharray="2 2"/>` +
      `<circle cx="${fmt(z)}" cy="${y}" r="5.5" fill="${r.toOpen ? '#fff' : INK}" stroke="${INK}" stroke-width="1.8"/>`;
  });
  marks.forEach(m => {
    const x = X(num(m.at)), y2 = ly - 8 - regions.length * 18, y1 = y2 - 22;
    b += `<line x1="${fmt(x)}" x2="${fmt(x)}" y1="${y1}" y2="${y2 - 6}" stroke="${INK}" stroke-width="1.6"/><path d="M${fmt(x)} ${y2} l-5 -8 l10 0 Z" fill="${INK}"/>`;
    if (m.label) b += text(x, y1 - 10, m.label, { size: 15, bold: true });
  });
  return svg(w, Math.round(h), b, describe(c));
}

/* ── Tree diagrams ─────────────────────────────────────────── */
//   { type: 'tree', stages?: ['First counter', 'Second counter'],
//     branches: [{ label: 'Red', p: '3/5', then: [{ label: 'Red', p: '2/4' }, ...] }, ...],
//     outcomes?: true (write each path at the end, e.g. "Red, Red"; a branch's `end` text overrides) }
//   p is text: "3/5" is drawn as a stacked fraction; p: '' draws an empty box to fill in.
function frac(x, y, s, anchor) {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(s));
  if (!m) return halo(x, y, s, anchor, 14);
  const wd = Math.max(m[1].length, m[2].length) * 8 + 4, cx = anchor === 'start' ? x + wd / 2 : anchor === 'end' ? x - wd / 2 : x;
  return `<rect x="${fmt(cx - wd / 2 - 2)}" y="${fmt(y - 17)}" width="${fmt(wd + 4)}" height="34" fill="#fff" opacity="0.85"/>` +
    text(cx, y - 8, m[1], { size: 13 }) + `<line x1="${fmt(cx - wd / 2)}" x2="${fmt(cx + wd / 2)}" y1="${fmt(y)}" y2="${fmt(y)}" stroke="${INK}" stroke-width="1.2"/>` + text(cx, y + 9, m[2], { size: 13 });
}
function tree(c) {
  const root = c.branches || [];
  const leaves = n => (n.then && n.then.length ? n.then.reduce((s, k) => s + leaves(k), 0) : 1);
  const depth = ns => (ns && ns.length ? 1 + Math.max(...ns.map(n => depth(n.then))) : 0);
  const D = Math.max(1, depth(root)), L = root.reduce((s, n) => s + leaves(n), 0) || 1;
  const gap = Math.max(L > 4 ? 46 : 34, Math.min(56, 300 / L)), lineW = D > 2 ? 80 : 98;
  // Room for the longest label at each stage, so labels never run into the next branches
  const labW = Array(D).fill(30);
  const measure = (ns, d) => (ns || []).forEach(n => { labW[d] = Math.max(labW[d], String(n.label ?? '').length * 7.6 + 16); measure(n.then, d + 1); });
  measure(root, 0);
  const xAt = d => 24 + labW.slice(0, d).reduce((s, v) => s + v + lineW, 0);
  const top = (c.title ? 28 : 6) + (c.stages ? 24 : 4);
  const outX = xAt(D) + 6;
  const outLen = c.outcomes ? Math.max(...(function paths(ns, pre) { return ns.flatMap(n => n.then && n.then.length ? paths(n.then, [...pre, n.label]) : [n.end ?? [...pre, n.label].join(', ')]); })(root, []).map(t => String(t).length)) : 0;
  const w = outX + (c.outcomes ? outLen * 7 + 12 : 0), h = top + L * gap + 10;
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  (c.stages || []).slice(0, D).forEach((s, i) => { b += text(xAt(i) + lineW / 2 + 10, top - 12, s, { size: 13, bold: true }); });
  let row = 0, probs = '';
  const draw = (ns, d, y, path) => {
    const x = xAt(d);
    ns.forEach(n => {
      const span = leaves(n), ny = top + (row + span / 2) * gap;
      const xe = x + lineW;
      b += `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(xe)}" y2="${fmt(ny)}" stroke="${INK}" stroke-width="1.6"/>`;
      b += text(xe + 6, ny, n.label, { size: 14, anchor: 'start' });
      // Probability beside the middle of the branch: above it when it goes up, below when it goes down
      const mx = (x + xe) / 2, my = (y + ny) / 2, up = ny < y - 1, down = ny > y + 1;
      const py = my + (up ? -20 : down ? 20 : -18), px = mx - (up || down ? 6 : 0);
      if (n.p === '') probs += `<rect x="${fmt(px - 15)}" y="${fmt(py - 13)}" width="30" height="26" fill="#fff" stroke="${INK}" stroke-width="1.2" stroke-dasharray="3 2"/>`;
      else if (n.p !== undefined && n.p !== null) probs += frac(px, py, n.p, 'middle');
      const here = [...path, n.label];
      if (n.then && n.then.length) draw(n.then, d + 1, ny, here);
      else {
        if (c.outcomes || n.end) b += text(outX, ny, n.end ?? here.join(', '), { size: 13, anchor: 'start' });
        row += 1;
      }
    });
  };
  draw(root, 0, top + L * gap / 2, []);
  return svg(Math.round(w), Math.round(h), b + probs, describe(c));
}

/* ── Venn diagrams ─────────────────────────────────────────── */
//   { type: 'venn', sets: ['A', 'B'] or ['A', 'B', 'C'], universal?: 'ξ' (false: no box),
//     values?: { A: 5, AB: 3, B: 7, out: 2 },   numbers or text in each region
//     shade?: ['AB'],                           regions to shade (hatched, so it prints)
//     title? }
//   Region codes name the circles a region is inside, by position: A first circle, B second, C third,
//   so 'A' is "first circle only", 'AB' is "first and second only", 'ABC' all three, 'out' none.
function venn(c) {
  const names = (c.sets || ['A', 'B']).slice(0, 3), n = names.length === 3 ? 3 : 2;
  const top = c.title ? 28 : 6, w = 400, h = top + (n === 3 ? 300 : 240);
  const bx = 16, by = top + 8, bw = w - 32, bh = h - top - 16;
  const C = n === 2
    ? [[160, by + bh / 2 + 4, 86], [240, by + bh / 2 + 4, 86]]
    : [[163, by + 112, 78], [237, by + 112, 78], [200, by + 178, 78]];
  const letters = ['A', 'B', 'C'].slice(0, n);
  const id = uid('vn');
  const codeOf = s => String(s).toUpperCase() === 'OUT' ? '' : letters.filter(l => String(s).toUpperCase().includes(l)).join('');
  const inside = (x, y, k) => Math.hypot(x - C[k][0], y - C[k][1]) < C[k][2];
  // Centre of a region: the grid point furthest from every edge
  const centre = code => {
    let best = null, bd = -1;
    for (let x = bx + 8; x < bx + bw - 8; x += 4) for (let y = by + 8; y < by + bh - 8; y += 4) {
      let ok = true, d = Math.min(x - bx, bx + bw - x, y - by, by + bh - y);
      for (let k = 0; k < n && ok; k++) { const inn = inside(x, y, k); if (inn !== code.includes(letters[k])) ok = false; d = Math.min(d, Math.abs(Math.hypot(x - C[k][0], y - C[k][1]) - C[k][2])); }
      if (ok && d > bd) { bd = d; best = [x, y]; }
    }
    return best;
  };
  let defs = `<pattern id="${id}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#e4e4e4"/><line x1="0" y1="0" x2="0" y2="7" stroke="#555" stroke-width="1.6"/></pattern>`;
  C.forEach(([x, y, r], k) => { defs += `<clipPath id="${id}c${k}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>`; });
  let shade = '';
  (c.shade || []).forEach((s, si) => {
    const code = codeOf(s), inc = letters.map((l, k) => code.includes(l) ? k : -1).filter(k => k >= 0), exc = letters.map((l, k) => code.includes(l) ? -1 : k).filter(k => k >= 0);
    defs += `<mask id="${id}m${si}"><rect x="0" y="0" width="${w}" height="${h}" fill="#fff"/>${exc.map(k => `<circle cx="${C[k][0]}" cy="${C[k][1]}" r="${C[k][2]}" fill="#000"/>`).join('')}</mask>`;
    let g = `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#${id}h)" mask="url(#${id}m${si})"/>`;
    inc.forEach(k => { g = `<g clip-path="url(#${id}c${k})">${g}</g>`; });
    shade += g;
  });
  let b = `<defs>${defs}</defs>` + (c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '') + shade;
  if (c.universal !== false) b += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="${INK}" stroke-width="1.6"/>` + halo(bx + 8, by + 15, c.universal || 'ξ', 'start', 16);
  C.forEach(([x, y, r]) => { b += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${INK}" stroke-width="1.8"/>`; });
  // Set names just outside each circle
  const namePos = n === 2 ? [[C[0][0] - 64, C[0][1] - 76, 'end'], [C[1][0] + 64, C[1][1] - 76, 'start']]
    : [[C[0][0] - 58, C[0][1] - 62, 'end'], [C[1][0] + 58, C[1][1] - 62, 'start'], [C[2][0] + 70, C[2][1] + 56, 'start']];
  names.forEach((s, k) => { b += halo(namePos[k][0], namePos[k][1], s, namePos[k][2], 15); });
  Object.entries(c.values || {}).forEach(([k, v]) => {
    if (v === null || v === undefined || v === '') return;
    // Outside the circles: bottom right corner of the box, as on the papers
    const p = codeOf(k) === '' ? [bx + bw - 26, by + bh - 18] : centre(codeOf(k));
    if (p) b += halo(p[0], p[1], v, 'middle', 15);
  });
  return svg(w, h, b, describe(c));
}

/* ── Climate graphs ────────────────────────────────────────── */
//   { type: 'climate', title?, temp: [12 numbers °C], rain: [12 numbers mm],
//     tempMin?, tempMax?, tempStep?, rainMax?, rainStep?, months?: ['J', 'F', ...] }
//   Rainfall as bars (right axis, mm), temperature as a line (left axis, °C).
function climate(c) {
  const T = (c.temp || []).map(v => num(v, NaN)), R = (c.rain || []).map(v => num(v, NaN));
  const months = c.months || ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const tLo = num(c.tempMin, Math.min(0, Math.floor(Math.min(...T.filter(Number.isFinite), 0) / 5) * 5));
  const tStep = num(c.tempStep, 5) || 5;
  const tHi = num(c.tempMax, Math.max(tLo + tStep, Math.ceil(Math.max(...T.filter(Number.isFinite), 1) / 5) * 5 + 5));
  const nT = Math.round((tHi - tLo) / tStep);
  const rStep = num(c.rainStep, niceStep(Math.max(...R.filter(Number.isFinite), 10) / nT * 1.05, 1)) || 10;
  const rHi = num(c.rainMax, rStep * nT);
  const top = c.title ? 34 : 14, left = 58, right = 58, pw = 300, ph = 230, w = left + pw + right, h = top + ph + 58;
  const Yt = v => top + ph - (v - tLo) / ((tHi - tLo) || 1) * ph, Yr = v => top + ph - v / (rHi || 1) * ph;
  const slot = pw / months.length, Xm = i => left + slot * (i + 0.5);
  let b = c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '';
  steps(tLo, tHi, tStep).forEach(v => {
    b += `<line x1="${left}" x2="${left + pw}" y1="${fmt(Yt(v))}" y2="${fmt(Yt(v))}" stroke="${GRID}" stroke-width="1"/>`;
    b += text(left - 8, Yt(v), minus(v), { size: 12, anchor: 'end' });
  });
  steps(0, rHi, rStep).forEach(v => { b += text(left + pw + 8, Yr(v), minus(v), { size: 12, anchor: 'start' }); });
  R.forEach((v, i) => {
    if (!Number.isFinite(v) || v <= 0) return;
    const bw = slot * 0.72;
    b += `<rect x="${fmt(Xm(i) - bw / 2)}" y="${fmt(Yr(v))}" width="${fmt(bw)}" height="${fmt(Yr(0) - Yr(v))}" fill="#c9c9c9" stroke="${INK}" stroke-width="1.2"/>`;
  });
  const tp = T.map((v, i) => Number.isFinite(v) ? [Xm(i), Yt(v)] : null).filter(Boolean);
  if (tp.length > 1) b += `<polyline points="${tp.map(p => p.map(fmt).join(',')).join(' ')}" fill="none" stroke="${INK}" stroke-width="2.2"/>`;
  tp.forEach(([x, y]) => { b += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="3.4" fill="${INK}"/>`; });
  b += `<line x1="${left}" x2="${left}" y1="${top}" y2="${top + ph}" stroke="${INK}" stroke-width="1.6"/>`;
  b += `<line x1="${left + pw}" x2="${left + pw}" y1="${top}" y2="${top + ph}" stroke="${INK}" stroke-width="1.6"/>`;
  b += `<line x1="${left}" x2="${left + pw}" y1="${top + ph}" y2="${top + ph}" stroke="${INK}" stroke-width="1.6"/>`;
  months.forEach((m, i) => { b += text(Xm(i), top + ph + 14, m, { size: 12 }); });
  b += text(14, top + ph / 2, 'Temperature (°C)', { size: 13, rotate: -90 }) + text(w - 12, top + ph / 2, 'Rainfall (mm)', { size: 13, rotate: 90 });
  // Key
  const ky = h - 16;
  b += `<rect x="${left}" y="${ky - 7}" width="16" height="14" fill="#c9c9c9" stroke="${INK}" stroke-width="1.2"/>` + text(left + 22, ky, 'Rainfall', { size: 12, anchor: 'start' });
  b += `<line x1="${left + 120}" x2="${left + 144}" y1="${ky}" y2="${ky}" stroke="${INK}" stroke-width="2.2"/><circle cx="${left + 132}" cy="${ky}" r="3.4" fill="${INK}"/>` + text(left + 150, ky, 'Temperature', { size: 12, anchor: 'start' });
  return svg(w, h, b, describe(c));
}

/* ── Population pyramids ───────────────────────────────────── */
//   { type: 'pyramid', title?, groups: ['0–4', '5–9', ...] (youngest first, drawn at the bottom),
//     male: [percentages], female: [percentages], max?: 10, step?: 2, unit?: '%',
//     left?: 'Male', right?: 'Female' }
function pyramid(c) {
  const G = c.groups || [], M = (c.male || []).map(v => num(v)), F = (c.female || []).map(v => num(v));
  const most = Math.max(1, ...M, ...F), ns = niceStep(most, 4), step = num(c.step, ns === 2.5 ? 2 : ns) || 1, max = num(c.max, Math.ceil(most / step) * step);
  const unit = c.unit ?? '%';
  const top = (c.title ? 34 : 12) + 22, rowH = Math.max(13, Math.min(26, 280 / Math.max(1, G.length))), ph = rowH * G.length;
  const mid = 50, half = 160, w = half * 2 + mid + 24, h = top + ph + 54;
  const cxL = 12 + half, cxR = cxL + mid;   // inner edges of the two halves
  const XL = v => cxL - v / max * half, XR = v => cxR + v / max * half;
  let b = c.title ? text(w / 2, 18, c.title, { bold: true, size: 15 }) : '';
  steps(0, max, step).forEach(v => {
    b += `<line x1="${fmt(XL(v))}" x2="${fmt(XL(v))}" y1="${top}" y2="${top + ph}" stroke="${GRID}" stroke-width="1"/><line x1="${fmt(XR(v))}" x2="${fmt(XR(v))}" y1="${top}" y2="${top + ph}" stroke="${GRID}" stroke-width="1"/>`;
    b += text(XL(v), top + ph + 14, fmt(v), { size: 11 }) + text(XR(v), top + ph + 14, fmt(v), { size: 11 });
  });
  const fs = Math.min(12, rowH * 0.78);
  G.forEach((g, i) => {
    const y = top + ph - (i + 1) * rowH;
    if (M[i] > 0) b += `<rect x="${fmt(XL(M[i]))}" y="${fmt(y + 1)}" width="${fmt(cxL - XL(M[i]))}" height="${fmt(rowH - 2)}" fill="#bdbdbd" stroke="${INK}" stroke-width="1"/>`;
    if (F[i] > 0) b += `<rect x="${fmt(cxR)}" y="${fmt(y + 1)}" width="${fmt(XR(F[i]) - cxR)}" height="${fmt(rowH - 2)}" fill="#e8e8e8" stroke="${INK}" stroke-width="1"/>`;
    b += text(cxL + mid / 2, y + rowH / 2, g, { size: fs });
  });
  b += `<line x1="${cxL}" x2="${cxL}" y1="${top}" y2="${top + ph}" stroke="${INK}" stroke-width="1.4"/><line x1="${cxR}" x2="${cxR}" y1="${top}" y2="${top + ph}" stroke="${INK}" stroke-width="1.4"/>`;
  b += `<line x1="${fmt(XL(max))}" x2="${cxL}" y1="${top + ph}" y2="${top + ph}" stroke="${INK}" stroke-width="1.4"/><line x1="${cxR}" x2="${fmt(XR(max))}" y1="${top + ph}" y2="${top + ph}" stroke="${INK}" stroke-width="1.4"/>`;
  b += text(cxL - half / 2, top - 12, c.left || 'Male', { size: 13, bold: true }) + text(cxR + half / 2, top - 12, c.right || 'Female', { size: 13, bold: true }) + text(cxL + mid / 2, top - 12, 'Age', { size: 12 });
  b += text(w / 2, top + ph + 34, `Population${unit ? ` (${unit})` : ''}`, { size: 12 });
  return svg(Math.round(w), Math.round(h), b, describe(c));
}

/* ══ Circle theorems and vectors (FB-87 pass 2, 10 Dec) ═════════ */

// Shared: a name → pixel position table, and labels pushed away from a middle point
const outward = (p, mid, d) => { const [ux, uy] = unit(mid, p); return [p[0] + ux * d, p[1] + uy * d]; };
// A side label: beside the line (at fraction t along it), on the side away from `mid`; flip puts it on the other side
const segLabel = (A, B, mid, s, size = 15, t = 0.5, flip = false) => {
  const mx = A[0] + (B[0] - A[0]) * t, my = A[1] + (B[1] - A[1]) * t, [ux, uy] = unit(A, B);
  let nx = -uy, ny = ux;
  if ((mx + nx - mid[0]) ** 2 + (my + ny - mid[1]) ** 2 < (mx - mid[0]) ** 2 + (my - mid[1]) ** 2) { nx = -nx; ny = -ny; }
  if (flip) { nx = -nx; ny = -ny; }
  const d = 12 + Math.abs(nx) * String(s).length * 3.6;
  return halo(mx + nx * d, my + ny * d, s, 'middle', size);
};

/* ── Circle theorems ───────────────────────────────────────── */
//   { type: 'circle', centre?: 'O' (its name; false for no centre dot),
//     points: [{ name, at } on the circle (degrees, anticlockwise from pointing right)
//              or { name, x, y } anywhere (the radius is 1 and the centre is at 0, 0),
//              label? (text to write instead of the name, e.g. "P(3, 4)"; '' for none), side? (degrees: which way the label goes)],
//     segments: [{ from, to, dashed?, label?, labelAt?: 0.5 (how far along), flip? (label on the other side) }]
//       chords, radii, tangents (a tangent is a segment between two points),
//     angles: [{ at, from, to, label?, right? }],
//     notToScale? }
function circle(c) {
  const pts = {}, defs = c.points || [];
  const centreName = c.centre === false ? null : (c.centre || 'O');
  if (centreName) pts[centreName] = [0, 0];
  defs.forEach(p => {
    if (!p || p.name === undefined) return;
    pts[p.name] = p.at !== undefined ? [Math.cos(deg(num(p.at))), Math.sin(deg(num(p.at)))] : [num(p.x), num(p.y)];
  });
  const all = Object.values(pts).concat([[-1, -1], [1, 1]]);
  const x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
  const longest = Math.max(1, ...defs.map(p => String(p.label ?? p.name ?? '').length));
  const top = c.title ? 28 : 6, pad = 40 + Math.max(0, longest - 2) * 4, k = Math.min(115, (420 - 2 * pad) / (x1 - x0), (300 - 2 * pad) / (y1 - y0));
  const w = Math.round((x1 - x0) * k + 2 * pad), h = Math.round((y1 - y0) * k + 2 * pad + top + 16);
  const P = ([x, y]) => [pad + (x - x0) * k, top + pad + (y1 - y) * k];
  const px = {}; Object.entries(pts).forEach(([n, p]) => { px[n] = P(p); });
  const C = P([0, 0]);
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  b += `<circle cx="${fmt(C[0])}" cy="${fmt(C[1])}" r="${fmt(k)}" fill="none" stroke="${INK}" stroke-width="1.8"/>`;
  let labels = '';
  (c.segments || []).forEach(s => {
    const A = px[s.from], B = px[s.to]; if (!A || !B) return;
    b += `<line x1="${fmt(A[0])}" y1="${fmt(A[1])}" x2="${fmt(B[0])}" y2="${fmt(B[1])}" stroke="${INK}" stroke-width="1.7"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
    if (s.label) labels += segLabel(A, B, C, s.label, 15, s.labelAt !== undefined ? num(s.labelAt) : 0.5, !!s.flip);
  });
  (c.angles || []).forEach(a => {
    const V = px[a.at], A = px[a.from], B = px[a.to]; if (!V || !A || !B) return;
    b += angleMark(V, A, B, a.label, a.right, a.r ? num(a.r) : 20);
  });
  if (centreName) b += `<circle cx="${fmt(C[0])}" cy="${fmt(C[1])}" r="2.8" fill="${INK}"/>`;
  // Point names: outward from the centre (the centre's own name goes below left, or where `side` says)
  Object.keys(px).forEach(n => {
    const def = defs.find(p => p.name === n) || {};
    const s = def.label ?? n; if (s === '') return;
    let L;
    if (def.side !== undefined) { const d = 17 + Math.max(0, String(s).length - 2) * 3.2; L = [px[n][0] + d * Math.cos(deg(num(def.side))), px[n][1] - d * Math.sin(deg(num(def.side)))]; }
    else if (n === centreName) {
      // The way out of the centre that is furthest from every line (and angle) at the centre
      const used = [];
      (c.segments || []).forEach(sg => { const o = sg.from === n ? sg.to : sg.to === n ? sg.from : null; if (o && px[o]) used.push(Math.atan2(px[o][1] - C[1], px[o][0] - C[0])); });
      (c.angles || []).filter(a => a.at === n && px[a.from] && px[a.to]).forEach(a => {
        const u1 = unit(C, px[a.from]), u2 = unit(C, px[a.to]); used.push(Math.atan2(u1[1] + u2[1], u1[0] + u2[0]));
      });
      let best = Math.PI * 0.75, bd = -1;
      for (let i = 0; i < 24; i++) {
        const t = i * Math.PI / 12, d = used.length ? Math.min(...used.map(u => { const x = Math.abs(((t - u) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); return x; })) : (i === 9 ? 9 : 0);
        if (d > bd + 1e-9) { bd = d; best = t; }
      }
      L = [C[0] + 15 * Math.cos(best), C[1] + 15 * Math.sin(best)];
    }
    else L = outward(px[n], C, 15 + Math.max(0, String(s).length - 2) * 3);
    labels += halo(L[0], L[1], s, 'middle', String(s).length > 2 ? 14 : 16);
  });
  b += labels;
  if (c.notToScale !== false) b += notScale(w, h, c);
  return svg(w, h, b, describe(c));
}

/* ── Vectors ───────────────────────────────────────────────── */
//   { type: 'vector', grid?: false (true: squared paper, whole-number points),
//     points: [{ name, x, y, label?, dot?: true }],
//     arrows: [{ from, to, label?, head?: 'mid' | 'end' }]   (head defaults to 'end' on a grid, 'mid' otherwise, as on the papers),
//     segments: [{ from, to, dashed?, label? }],
//     notToScale? (shown when there's no grid) }
//   Arrow labels are written in bold, like the printed a and b on the papers.
function vector(c) {
  const defs = c.points || [];
  const pos = {}; defs.forEach(p => { if (p && p.name !== undefined) pos[p.name] = [num(p.x), num(p.y)]; });
  const all = Object.values(pos);
  if (!all.length) return '';
  let x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
  const top = c.title ? 28 : 6;
  let k, pad, w, h;
  if (c.grid) {
    x0 = Math.floor(x0) - 1; x1 = Math.ceil(x1) + 1; y0 = Math.floor(y0) - 1; y1 = Math.ceil(y1) + 1;
    k = Math.min(34, 380 / (x1 - x0), 300 / (y1 - y0)); pad = 14;
  } else { k = Math.min(70, 320 / ((x1 - x0) || 1), 230 / ((y1 - y0) || 1)); pad = 46; }
  w = Math.round((x1 - x0) * k + 2 * pad); h = Math.round((y1 - y0) * k + 2 * pad + top + (c.grid ? 0 : 16));
  const P = ([x, y]) => [pad + (x - x0) * k, top + pad + (y1 - y) * k];
  const px = {}; Object.entries(pos).forEach(([n, p]) => { px[n] = P(p); });
  const mid = [all.reduce((s, p) => s + P(p)[0], 0) / all.length, all.reduce((s, p) => s + P(p)[1], 0) / all.length];
  let b = c.title ? text(w / 2, 16, c.title, { bold: true, size: 15 }) : '';
  if (c.grid) {
    for (let x = x0; x <= x1; x++) b += `<line x1="${fmt(P([x, y0])[0])}" x2="${fmt(P([x, y0])[0])}" y1="${fmt(P([x, y0])[1])}" y2="${fmt(P([x, y1])[1])}" stroke="${GRID}" stroke-width="1"/>`;
    for (let y = y0; y <= y1; y++) b += `<line x1="${fmt(P([x0, y])[0])}" x2="${fmt(P([x1, y])[0])}" y1="${fmt(P([x0, y])[1])}" y2="${fmt(P([x0, y])[1])}" stroke="${GRID}" stroke-width="1"/>`;
  }
  let labels = '';
  (c.segments || []).forEach(s => {
    const A = px[s.from], B = px[s.to]; if (!A || !B) return;
    b += `<line x1="${fmt(A[0])}" y1="${fmt(A[1])}" x2="${fmt(B[0])}" y2="${fmt(B[1])}" stroke="${INK}" stroke-width="1.7"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
    if (s.label) labels += segLabel(A, B, mid, s.label, 15, s.labelAt !== undefined ? num(s.labelAt) : 0.5, !!s.flip);
  });
  (c.arrows || []).forEach(a => {
    const A = px[a.from], B = px[a.to]; if (!A || !B) return;
    b += `<line x1="${fmt(A[0])}" y1="${fmt(A[1])}" x2="${fmt(B[0])}" y2="${fmt(B[1])}" stroke="${INK}" stroke-width="2"/>`;
    const t = (a.head || (c.grid ? 'end' : 'mid')) === 'end' ? 1 : 0.5, [ux, uy] = unit(A, B);
    const hx = A[0] + (B[0] - A[0]) * t + (t < 1 ? ux * 6 : 0), hy = A[1] + (B[1] - A[1]) * t + (t < 1 ? uy * 6 : 0);
    b += `<path d="M${fmt(hx)} ${fmt(hy)} L${fmt(hx - ux * 12 - uy * 6)} ${fmt(hy - uy * 12 + ux * 6)} L${fmt(hx - ux * 12 + uy * 6)} ${fmt(hy - uy * 12 - ux * 6)} Z" fill="${INK}"/>`;
    if (a.label) {
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      let nx = -uy, ny = ux;
      if ((mx + nx - mid[0]) ** 2 + (my + ny - mid[1]) ** 2 < (mx - mid[0]) ** 2 + (my - mid[1]) ** 2) { nx = -nx; ny = -ny; }
      labels += `<text x="${fmt(mx + nx * 16)}" y="${fmt(my + ny * 16)}" font-family="${FONT}" font-size="17" font-weight="700" fill="${INK}" text-anchor="middle" dy="0.35em" paint-order="stroke" stroke="#fff" stroke-width="3.5">${esc(a.label)}</text>`;
    }
  });
  Object.keys(px).forEach(n => {
    const def = defs.find(p => p.name === n) || {};
    if (def.dot) b += `<circle cx="${fmt(px[n][0])}" cy="${fmt(px[n][1])}" r="3" fill="${INK}"/>`;
    const s = def.label ?? n; if (s === '') return;
    const L = Math.hypot(px[n][0] - mid[0], px[n][1] - mid[1]) < 1 ? [px[n][0] - 12, px[n][1] + 14] : outward(px[n], mid, 15);
    labels += halo(L[0], L[1], s, 'middle', 16);
  });
  b += labels;
  if (!c.grid && c.notToScale !== false) b += notScale(w, h, c);
  return svg(w, h, b, describe(c));
}

const DRAW = { pictogram, bar, line, pie, table, shape, rays, grid, cuboid, graph, econ, scatter, histogram, boxplot, numberline, tree, venn, climate, pyramid, circle, vector, ...SCIENCE };

export function chartSvg(chart) {
  if (!chart || typeof chart !== 'object' || !DRAW[chart.type]) return '';
  try {
    let out = DRAW[chart.type](chart);
    // A written description, when given, replaces the automatic one for screen readers
    if (chart.alt && out.startsWith('<svg')) out = out.replace(/aria-label="[^"]*"/, `aria-label="${esc(chart.alt)}"`);
    return out;
  } catch (e) { console.warn('chart', e); return ''; }
}

// The figure block with the chart in it, ready to drop into a page.
// A drawing type this copy doesn't know yet (made after the page was loaded) asks for a refresh
// instead of showing nothing.
export function chartHtml(chart, cls = 'q-chart') {
  if (chart && typeof chart === 'object' && chart.type && !DRAW[chart.type])
    return `<figure class="${cls} q-chart-missing"><p>This question has a diagram. Refresh the page to see it.</p></figure>`;
  const inner = chartSvg(chart);
  return inner ? `<figure class="${cls}">${inner}</figure>` : '';
}

// Diagrams as the choices in a multiple-choice question: each option is { text, correct, chart }.
// The text is a caption, hidden until the answer is checked, so it doesn't give the answer away.
export const hasChartOptions = q => q?.type === 'mcq' && (q.options || []).some(o => o && o.chart);

// Styles for the table type and the figure; the SVGs carry their own
export const CHART_CSS = `
.q-chart { margin: 14px 0 4px; padding: 10px; background: #fff; border: 1px solid #d0d0d0; border-radius: 10px; overflow-x: auto; }
.q-chart-table { border-collapse: collapse; margin: 0 auto; font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #111; background: #fff; }
.q-chart-table caption { font-weight: 700; padding-bottom: 6px; color: #111; }
.q-chart-table th, .q-chart-table td { border: 1.2px solid #111; padding: 6px 12px; text-align: center; }
.q-chart-table th { font-weight: 700; }
.q-chart-missing p { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #333; text-align: center; padding: 14px 6px; }
.q-opt-chart { margin: 0; padding: 4px; background: #fff; border-radius: 8px; width: 100%; }
.q-opt-chart svg { max-width: 100% !important; }
`;
let styled = false;
export function addChartStyles(doc = document) {
  if (styled || !doc?.head) return;
  const s = doc.createElement('style'); s.textContent = CHART_CSS; doc.head.appendChild(s); styled = true;
}

// Shared with q-chart-sci.js
export { INK, GRID, FONT, esc, num, fmt, text, svg, unit, halo, deg, minus, notScale, angleMark };
