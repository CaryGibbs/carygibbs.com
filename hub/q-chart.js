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

const DRAW = { pictogram, bar, line, pie, table };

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
