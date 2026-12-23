// ============================================================
// LOBE LIMPET: pictures on challenge questions (Dec 2026)
// A question can carry `pic`. Every picture comes from the site's own files or
// is drawn here from numbers, never from the AI or a user:
//   { t: 'flag', c: 'np' }            assets/flags/{c}.svg (flag-icons, MIT)
//   { t: 'outline', c: 'it' }         assets/maps/outlines/{c}.svg (Natural Earth, public domain)
//   { t: 'map', c: 'it' }             world map zoomed in, with the country picked out
//   { t: 'hazard', c: 'ghs01' }       assets/hazards (GHS pictograms, MIT package of the UN set)
//   { t: 'sign', c: 'speed-30' }      UK road signs, drawn here (SIGNS below)
//   { t: 'clock', h: 3, m: 45 }       a clock face
//   { t: 'fraction', n: 3, d: 8, s: 'pie' | 'bar' }   shaded parts
//   { t: 'element', z: 6, hide: '' | 'symbol' | 'name' | 'number' }  a periodic table tile
//   { t: 'chart', chart: {...} }      any q-chart.js drawing (bar, line, pie, graph, shape ...)
// picHtml(pic, { small }) returns safe HTML, or '' for anything it doesn't know.
// The Worker checks the same list (chPic in ai-proxy.js), so the two must match.
// ============================================================
import { MAP_META } from './map-meta.js?v=20261223a';
import { chartSvg } from './q-chart.js?v=20261223a';

const CODE = /^[a-z]{2}(-[a-z]{3})?$/;
const n = (v, lo, hi) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ELEMENTS = ('H Hydrogen,He Helium,Li Lithium,Be Beryllium,B Boron,C Carbon,N Nitrogen,O Oxygen,F Fluorine,Ne Neon,' +
  'Na Sodium,Mg Magnesium,Al Aluminium,Si Silicon,P Phosphorus,S Sulfur,Cl Chlorine,Ar Argon,K Potassium,Ca Calcium,' +
  'Sc Scandium,Ti Titanium,V Vanadium,Cr Chromium,Mn Manganese,Fe Iron,Co Cobalt,Ni Nickel,Cu Copper,Zn Zinc,' +
  'Ga Gallium,Ge Germanium,As Arsenic,Se Selenium,Br Bromine,Kr Krypton,Rb Rubidium,Sr Strontium,Y Yttrium,Zr Zirconium,' +
  'Nb Niobium,Mo Molybdenum,Tc Technetium,Ru Ruthenium,Rh Rhodium,Pd Palladium,Ag Silver,Cd Cadmium,In Indium,Sn Tin,' +
  'Sb Antimony,Te Tellurium,I Iodine,Xe Xenon,Cs Caesium,Ba Barium,La Lanthanum,Ce Cerium,Pr Praseodymium,Nd Neodymium,' +
  'Pm Promethium,Sm Samarium,Eu Europium,Gd Gadolinium,Tb Terbium,Dy Dysprosium,Ho Holmium,Er Erbium,Tm Thulium,Yb Ytterbium,' +
  'Lu Lutetium,Hf Hafnium,Ta Tantalum,W Tungsten,Re Rhenium,Os Osmium,Ir Iridium,Pt Platinum,Au Gold,Hg Mercury,' +
  'Tl Thallium,Pb Lead,Bi Bismuth,Po Polonium,At Astatine,Rn Radon,Fr Francium,Ra Radium,Ac Actinium,Th Thorium,' +
  'Pa Protactinium,U Uranium,Np Neptunium,Pu Plutonium,Am Americium,Cm Curium,Bk Berkelium,Cf Californium,Es Einsteinium,Fm Fermium,' +
  'Md Mendelevium,No Nobelium,Lr Lawrencium,Rf Rutherfordium,Db Dubnium,Sg Seaborgium,Bh Bohrium,Hs Hassium,Mt Meitnerium,Ds Darmstadtium,' +
  'Rg Roentgenium,Cn Copernicium,Nh Nihonium,Fl Flerovium,Mc Moscovium,Lv Livermorium,Ts Tennessine,Og Oganesson').split(',').map(x => x.split(' '));

// ── UK road signs, drawn in the Highway Code style ───────────
const RED = '#c8102e', BLUE = '#0b5cad', K = '#111', WH = '#fff';
const S = (body, vb = '0 0 200 200') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" class="pic-svg">${body}</svg>`;
const ring = inner => `<circle cx="100" cy="100" r="94" fill="${RED}"/><circle cx="100" cy="100" r="72" fill="${WH}"/>${inner}`;
const blue = inner => `<circle cx="100" cy="100" r="94" fill="${BLUE}" stroke="${WH}" stroke-width="4"/>${inner}`;
const tri = inner => `<path d="M100 10 L192 176 Q195 184 186 184 L14 184 Q5 184 8 176 Z" fill="${RED}"/><path d="M100 42 L166 164 L34 164 Z" fill="${WH}"/>${inner}`;
const num = (t, size = 70, fill = K) => `<text x="100" y="100" dy="0.36em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${size}" fill="${fill}">${t}</text>`;
const arrow = (rot = 0, col = WH, w = 18) => `<g transform="rotate(${rot} 100 100)"><path d="M100 40 L128 74 L110 74 L110 160 L90 160 L90 74 L72 74 Z" fill="${col}"/></g>`;
const bar = `<path d="M38 38 L162 162" stroke="${RED}" stroke-width="16"/>`;   // the red bar runs top left to bottom right
const k = (d, w = 10) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w}" stroke-linecap="butt" stroke-linejoin="miter"/>`;
const tk = (d, w = 9) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w}"/>`;
// Three arrows going clockwise round a circle, as on UK roundabout signs (traffic goes clockwise)
function circling(cx, cy, r, col, w) {
  const P = (a, rr = r) => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)], f = v => v.toFixed(1);
  return [0, 1, 2].map(i => {
    const a0 = (i * 120 + 20) * Math.PI / 180, a1 = a0 + 75 * Math.PI / 180;
    const [x0, y0] = P(a0), [x1, y1] = P(a1), tx = Math.cos(a1), ty = Math.sin(a1);   // clockwise direction at the end
    const [ox, oy] = P(a1, r + w * 1.1), [ix, iy] = P(a1, r - w * 1.1);
    return `<path d="M${f(x0)} ${f(y0)} A${r} ${r} 0 0 1 ${f(x1)} ${f(y1)}" fill="none" stroke="${col}" stroke-width="${w}"/>` +
      `<path d="M${f(ox)} ${f(oy)} L${f(x1 + tx * w * 1.6)} ${f(y1 + ty * w * 1.6)} L${f(ix)} ${f(iy)} Z" fill="${col}"/>`;
  }).join('');
}
const SPEEDS = [10, 20, 30, 40, 50, 60, 70];
export const SIGNS = {
  ...Object.fromEntries(SPEEDS.map(s => [`speed-${s}`, [`${s} mph speed limit`, () => S(ring(num(s)))]])),
  'nsl': ['National speed limit applies', () => S(`<circle cx="100" cy="100" r="94" fill="${WH}" stroke="${K}" stroke-width="3"/><path d="M40 140 L140 40 L160 60 L60 160 Z" fill="${K}"/>`)],
  'stop': ['Stop and give way', () => S(`<path d="M59 6 H141 L194 59 V141 L141 194 H59 L6 141 V59 Z" fill="${RED}" stroke="${WH}" stroke-width="6"/>${num('STOP', 54, WH)}`)],
  'give-way': ['Give way to traffic on the major road', () => S(`<path d="M8 22 Q4 14 14 14 H186 Q196 14 192 22 L106 180 Q100 190 94 180 Z" fill="${RED}"/><path d="M40 36 H160 L100 146 Z" fill="${WH}"/><text x="100" y="66" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="22" fill="${K}">GIVE</text><text x="100" y="88" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="22" fill="${K}">WAY</text>`)],
  'no-entry': ['No entry for vehicular traffic', () => S(`<circle cx="100" cy="100" r="94" fill="${RED}"/><rect x="34" y="84" width="132" height="32" fill="${WH}"/>`)],
  'no-vehicles': ['No vehicles', () => S(ring(''))],
  'no-right-turn': ['No right turn', () => S(ring(k('M80 160 V92 Q80 76 96 76 H140', 18) + `<path d="M136 56 L164 76 L136 96 Z" fill="${K}"/>` + bar))],
  'no-left-turn': ['No left turn', () => S(ring(k('M120 160 V92 Q120 76 104 76 H60', 18) + `<path d="M64 56 L36 76 L64 96 Z" fill="${K}"/>` + bar))],
  'no-u-turn': ['No U-turns', () => S(ring(k('M130 160 V90 Q130 60 100 60 Q70 60 70 90 V118', 18) + `<path d="M50 112 L90 112 L70 144 Z" fill="${K}"/>` + bar))],
  'no-stopping': ['No stopping (clearway)', () => S(`<circle cx="100" cy="100" r="94" fill="${RED}"/><circle cx="100" cy="100" r="72" fill="${BLUE}"/><path d="M50 50 L150 150 M150 50 L50 150" stroke="${RED}" stroke-width="16"/>`)],
  'no-waiting': ['No waiting', () => S(`<circle cx="100" cy="100" r="94" fill="${RED}"/><circle cx="100" cy="100" r="72" fill="${BLUE}"/><path d="M150 50 L50 150" stroke="${RED}" stroke-width="16"/>`)],
  'ahead-only': ['Ahead only', () => S(blue(arrow(0)))],
  'turn-left-ahead': ['Turn left ahead', () => S(blue(`<path d="M120 160 V100 Q120 84 104 84 H80" fill="none" stroke="${WH}" stroke-width="20"/><path d="M84 56 L46 84 L84 112 Z" fill="${WH}"/>`))],
  'turn-right-ahead': ['Turn right ahead', () => S(blue(`<path d="M80 160 V100 Q80 84 96 84 H120" fill="none" stroke="${WH}" stroke-width="20"/><path d="M116 56 L154 84 L116 112 Z" fill="${WH}"/>`))],
  'keep-left': ['Keep left', () => S(blue(arrow(-135)))],
  'keep-right': ['Keep right', () => S(blue(arrow(135)))],
  'mini-roundabout': ['Mini-roundabout (give way to traffic from the immediate right)', () => S(blue(circling(100, 100, 46, WH, 14)))],
  'min-speed-30': ['Minimum speed 30 mph', () => S(blue(num(30, 70, WH)))],
  'end-min-speed': ['End of minimum speed', () => S(blue(num(30, 70, WH) + bar))],
  'one-way': ['One-way traffic', () => S(`<rect x="4" y="54" width="192" height="92" rx="6" fill="${BLUE}" stroke="${WH}" stroke-width="4"/><path d="M28 92 H130 V70 L172 100 L130 130 V108 H28 Z" fill="${WH}"/>`)],
  'crossroads': ['Crossroads', () => S(tri(k('M100 74 V156 M68 120 H132', 11)))],
  't-junction': ['T-junction', () => S(tri(k('M100 156 V104 M60 104 H140', 11)))],
  'side-road-right': ['Side road on the right', () => S(tri(k('M96 156 V70 M96 112 H134', 11)))],
  'side-road-left': ['Side road on the left', () => S(tri(k('M104 156 V70 M104 112 H66', 11)))],
  'staggered-junction': ['Staggered junction', () => S(tri(k('M100 156 V70 M100 132 H134 M100 98 H66', 11)))],
  'bend-right': ['Bend to the right', () => S(tri(k('M84 156 V124 Q84 100 104 88 L114 82', 11) + `<path d="M104 66 L130 74 L118 98 Z" fill="${K}"/>`))],
  'bend-left': ['Bend to the left', () => S(tri(k('M116 156 V124 Q116 100 96 88 L86 82', 11) + `<path d="M96 66 L70 74 L82 98 Z" fill="${K}"/>`))],
  'roundabout': ['Roundabout ahead', () => S(tri(circling(100, 122, 24, K, 8)))],
  'road-narrows-both': ['Road narrows on both sides', () => S(tri(k('M80 156 V136 L90 116 V76 M120 156 V136 L110 116 V76', 8)))],
  'road-narrows-right': ['Road narrows on the right', () => S(tri(k('M84 156 V76 M120 156 V136 L104 116 V76', 8)))],
  'road-narrows-left': ['Road narrows on the left', () => S(tri(k('M116 156 V76 M80 156 V136 L96 116 V76', 8)))],
  'two-way-traffic': ['Two-way traffic straight ahead', () => S(tri(`<path d="M86 156 V96" stroke="${K}" stroke-width="9"/><path d="M74 100 L86 78 L98 100 Z" fill="${K}"/><path d="M114 78 V138" stroke="${K}" stroke-width="9"/><path d="M102 134 L114 156 L126 134 Z" fill="${K}"/>`))],
  'traffic-signals': ['Traffic signals ahead', () => S(tri(`<rect x="86" y="74" width="28" height="80" rx="6" fill="${K}"/><circle cx="100" cy="90" r="9" fill="${RED}"/><circle cx="100" cy="114" r="9" fill="#f5b400"/><circle cx="100" cy="138" r="9" fill="#1d9a50"/>`))],
  'steep-hill-down': ['Steep hill downwards', () => S(tri(`<path d="M50 156 L150 156 L50 118 Z" fill="${K}"/><text x="114" y="130" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="19" fill="${K}">10%</text>`))],
  'steep-hill-up': ['Steep hill upwards', () => S(tri(`<path d="M50 156 L150 156 L150 118 Z" fill="${K}"/><text x="86" y="130" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="19" fill="${K}">10%</text>`))],
  'uneven-road': ['Uneven road', () => S(tri(`<path d="M44 152 H62 Q76 120 90 152 H110 Q124 120 138 152 H156" fill="none" stroke="${K}" stroke-width="9"/>`))],
  'other-danger': ['Other danger (a plate says what)', () => S(tri(`<rect x="92" y="78" width="16" height="50" rx="3" fill="${K}"/><circle cx="100" cy="144" r="9" fill="${K}"/>`))],
};

// Road signs are drawn here, not official artwork, so each one must be checked against the
// Highway Code before it's used anywhere students see it. Only these codes are used (picture
// rounds, AI questions); the Worker's CH_SIGNS_OK must match. Cary checked all 43 on 19 Dec 2026;
// a new or redrawn sign must be checked again before it goes in this list.
export const SIGNS_CHECKED = ['speed-10', 'speed-20', 'speed-30', 'speed-40', 'speed-50', 'speed-60', 'speed-70', 'nsl', 'stop', 'give-way', 'no-entry', 'no-vehicles', 'no-right-turn', 'no-left-turn', 'no-u-turn', 'no-stopping', 'no-waiting', 'ahead-only', 'turn-left-ahead', 'turn-right-ahead', 'keep-left', 'keep-right', 'mini-roundabout', 'min-speed-30', 'end-min-speed', 'one-way', 'crossroads', 't-junction', 'side-road-right', 'side-road-left', 'staggered-junction', 'bend-right', 'bend-left', 'roundabout', 'road-narrows-both', 'road-narrows-right', 'road-narrows-left', 'two-way-traffic', 'traffic-signals', 'steep-hill-down', 'steep-hill-up', 'uneven-road', 'other-danger'];
export const HAZARDS = { ghs01: 'Explosive', ghs02: 'Flammable', ghs03: 'Oxidising', ghs04: 'Gas under pressure', ghs05: 'Corrosive',
  ghs06: 'Acute toxicity (toxic)', ghs07: 'Harmful or irritant (health hazard)', ghs08: 'Serious health hazard', ghs09: 'Hazardous to the environment' };

// ── Drawn from numbers ──────────────────────────────────────
function clock(h, m) {
  const ang = (deg, r) => [100 + r * Math.sin(deg * Math.PI / 180), 100 - r * Math.cos(deg * Math.PI / 180)].map(v => v.toFixed(1));
  let s = `<circle cx="100" cy="100" r="92" fill="${WH}" stroke="${K}" stroke-width="5"/>`;
  for (let i = 0; i < 60; i++) { const [x1, y1] = ang(i * 6, 86), [x2, y2] = ang(i * 6, i % 5 ? 81 : 75); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${K}" stroke-width="${i % 5 ? 1.5 : 3}"/>`; }
  for (let i = 1; i <= 12; i++) { const [x, y] = ang(i * 30, 62); s += `<text x="${x}" y="${y}" dy="0.36em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700" fill="${K}">${i}</text>`; }
  const [hx, hy] = ang((h % 12) * 30 + m / 2, 44), [mx, my] = ang(m * 6, 70);
  s += `<line x1="100" y1="100" x2="${hx}" y2="${hy}" stroke="${K}" stroke-width="7" stroke-linecap="round"/><line x1="100" y1="100" x2="${mx}" y2="${my}" stroke="${K}" stroke-width="4" stroke-linecap="round"/><circle cx="100" cy="100" r="5" fill="${K}"/>`;
  return S(s);
}
function fraction(nu, d, style) {
  const fill = '#ff7a59';
  if (style === 'bar') {
    const w = 180 / d;
    return S(Array.from({ length: d }, (_, i) => `<rect x="${(10 + i * w).toFixed(1)}" y="70" width="${w.toFixed(1)}" height="60" fill="${i < nu ? fill : WH}" stroke="${K}" stroke-width="3"/>`).join(''));
  }
  if (d === 1) return S(`<circle cx="100" cy="100" r="88" fill="${nu ? fill : WH}" stroke="${K}" stroke-width="3"/>`);
  const pt = a => [100 + 88 * Math.sin(a), 100 - 88 * Math.cos(a)].map(v => v.toFixed(1));
  return S(Array.from({ length: d }, (_, i) => { const a0 = i * 2 * Math.PI / d, a1 = (i + 1) * 2 * Math.PI / d, [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    return `<path d="M100 100 L${x0} ${y0} A88 88 0 0 1 ${x1} ${y1} Z" fill="${i < nu ? fill : WH}" stroke="${K}" stroke-width="3"/>`; }).join(''));
}
function element(z, hide) {
  const [sym, name] = ELEMENTS[z - 1], q = s => (hide === s ? '?' : null);
  const t = (y, s, size, w = 700) => `<text x="100" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="${w}" font-size="${size}" fill="${K}">${esc(s)}</text>`;
  return S(`<rect x="22" y="12" width="156" height="176" rx="10" fill="#e8f6f2" stroke="${K}" stroke-width="4"/>` +
    t(46, q('number') ?? z, 26, 600) + t(118, q('symbol') ?? sym, 66) + t(160, q('name') ?? name, name.length > 10 ? 17 : 21, 600));
}
function worldMap(c) {
  const b = MAP_META[c]; if (!b) return '';
  const [x, y, w, h, cx, cy] = b;
  const W = Math.max(w * 1.8, 170), H = Math.max(h * 1.8, W * 0.66), vw = Math.max(W, H / 0.66);
  const vx = Math.min(Math.max(x + w / 2 - vw / 2, 0), 1000 - vw), vy = Math.min(Math.max(y + h / 2 - H / 2, 0), 520 - H);
  const sw = (vw / 1000 * 1.6).toFixed(2), small = Math.min(w, h) < 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx.toFixed(0)} ${vy.toFixed(0)} ${vw.toFixed(0)} ${H.toFixed(0)}" class="pic-svg pic-map">` +
    `<rect x="0" y="0" width="1000" height="520" fill="#9fd3e6"/>` +
    `<use href="assets/maps/world.svg#land" fill="#e9e2cf" stroke="#7a8c8f" stroke-width="${sw}"/>` +
    `<use href="assets/maps/world.svg#${c}" fill="#ff7a59" stroke="#7a2b17" stroke-width="${sw}"/>` +
    (small ? `<circle cx="${cx}" cy="${cy}" r="${(vw / 1000 * 14).toFixed(1)}" fill="none" stroke="#c8102e" stroke-width="${(vw / 1000 * 4).toFixed(2)}"/>` : '') + `</svg>`;
}

// Is it a picture we can show? Returns a tidy copy, or null
export function cleanPic(p) {
  if (!p || typeof p !== 'object') return null;
  const t = p.t, c = String(p.c || '').toLowerCase();
  if (t === 'flag' || t === 'outline' || t === 'map') return CODE.test(c) && (t === 'flag' || MAP_META[c]) ? { t, c } : null;
  if (t === 'hazard') return HAZARDS[c] ? { t, c } : null;
  if (t === 'sign') return SIGNS[c] && (SIGNS_CHECKED.includes(c) || p.preview === true) ? { t, c } : null;   // preview: the admin check sheet only
  if (t === 'clock') { const h = n(p.h, 1, 12), m = n(p.m, 0, 59); return h != null && m != null ? { t, h: Math.round(h), m: Math.round(m) } : null; }
  if (t === 'fraction') { const d = n(p.d, 1, 12), nu = n(p.n, 0, 12); return d != null && nu != null && nu <= d ? { t, n: Math.round(nu), d: Math.round(d), s: p.s === 'bar' ? 'bar' : 'pie' } : null; }
  if (t === 'element') { const z = n(p.z, 1, 118); return z != null ? { t, z: Math.round(z), hide: ['symbol', 'name', 'number'].includes(p.hide) ? p.hide : '' } : null; }
  if (t === 'chart') return p.chart && typeof p.chart === 'object' && typeof p.chart.type === 'string' ? { t, chart: p.chart } : null;
  return null;
}

// The picture as HTML (alt text never gives the answer away)
export function picHtml(raw, { small = false } = {}) {
  const p = cleanPic(raw); if (!p) return '';
  const cls = `pic pic-${p.t}${small ? ' pic-small' : ''}`;
  const img = (src, alt) => `<img class="${cls}" src="${src}" alt="${alt}" decoding="async" onerror="this.remove()">`;   // a code with no file just shows no picture
  if (p.t === 'flag') return img(`assets/flags/${p.c}.svg`, 'A flag');
  if (p.t === 'outline') return img(`assets/maps/outlines/${p.c}.svg`, 'The outline of a country');
  if (p.t === 'hazard') return img(`assets/hazards/${p.c}.svg`, 'A hazard symbol');
  const box = (inner, label) => `<div class="${cls}" role="img" aria-label="${label}">${inner}</div>`;
  if (p.t === 'map') return box(worldMap(p.c), 'A map with one country picked out');
  if (p.t === 'sign') return box(SIGNS[p.c][1](), 'A road sign');
  if (p.t === 'clock') return box(clock(p.h, p.m), 'A clock');
  if (p.t === 'fraction') return box(fraction(p.n, p.d, p.s), 'A shape with some parts shaded');
  if (p.t === 'element') return box(element(p.z, p.hide), 'A periodic table tile');
  if (p.t === 'chart') { try { const s = chartSvg(p.chart); return s ? `<div class="${cls}">${s}</div>` : ''; } catch (e) { return ''; } }
  return '';
}
// Where a picture's file lives, to load the next one early
export const picSrc = raw => { const p = cleanPic(raw); if (!p) return '';
  return p.t === 'flag' ? `assets/flags/${p.c}.svg` : p.t === 'outline' ? `assets/maps/outlines/${p.c}.svg` : p.t === 'hazard' ? `assets/hazards/${p.c}.svg` : p.t === 'map' ? 'assets/maps/world.svg' : ''; };
// Old questions kept a flag code on its own
export const picOf = q => q?.pic || (q?.flag ? { t: 'flag', c: q.flag } : null);
