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
//   curves and circles on axes: { type: 'graph' }
//   (see each function below for its fields).
//
// chartSvg(chart) returns an SVG (or HTML table) string; the data is only ever
// written as escaped text, never as markup, so it's safe in any pack.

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
  else { ux = Math.min(ux, uy * 2.2); uy = Math.min(uy, ux * 2.2); }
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

const DRAW = { pictogram, bar, line, pie, table, shape, rays, grid, cuboid, graph };

export function chartSvg(chart) {
  if (!chart || typeof chart !== 'object' || !DRAW[chart.type]) return '';
  try { return DRAW[chart.type](chart); } catch (e) { console.warn('chart', e); return ''; }
}

// The figure block with the chart in it, ready to drop into a page
export function chartHtml(chart, cls = 'q-chart') {
  const inner = chartSvg(chart);
  return inner ? `<figure class="${cls}">${inner}</figure>` : '';
}

// Styles for the table type and the figure; the SVGs carry their own
export const CHART_CSS = `
.q-chart { margin: 14px 0 4px; padding: 10px; background: #fff; border: 1px solid #d0d0d0; border-radius: 10px; overflow-x: auto; }
.q-chart-table { border-collapse: collapse; margin: 0 auto; font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #111; background: #fff; }
.q-chart-table caption { font-weight: 700; padding-bottom: 6px; color: #111; }
.q-chart-table th, .q-chart-table td { border: 1.2px solid #111; padding: 6px 12px; text-align: center; }
.q-chart-table th { font-weight: 700; }
`;
let styled = false;
export function addChartStyles(doc = document) {
  if (styled || !doc?.head) return;
  const s = doc.createElement('style'); s.textContent = CHART_CSS; doc.head.appendChild(s); styled = true;
}
