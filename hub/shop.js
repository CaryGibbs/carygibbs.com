// ═══════════════════════════════════════════════════════════
// YOUR LIMPET: pearls, unlocks and the shell shop (FB-16, Dec 2026)
// Every student has their own limpet to dress up: shell colour, pattern,
// an extra, a frame for their picture and a title under their name.
// Some things unlock by level; the rest are bought with pearls.
//
// Pearls are earned, never sold: 10 for every level, 5 for every badge
// (repeats and rank badges count too). They're cosmetic only and never
// buy anything for revision. Spending is checked by the database rules
// (shopOK in firestore.rules), which hold the same PRICES: keep the two
// in step. Earned = (level - 1) × PEARLS_PER_LEVEL + badges × PEARLS_PER_BADGE.
//
// Saved on users/{uid}:
//   shopOwned   ['p_spots', …]   bought items (rules: only grows, one at a time)
//   pearlsSpent 40               total spent (rules: grows by the item's price)
//   lastBuy     'p_spots'        the item just bought (rules check it)
//   limpet      { shell, pattern, extra, frame, title, on }   what's worn
//
// No imports here, so the rules tests can read the catalogue too.
// ═══════════════════════════════════════════════════════════

export const PEARLS_PER_LEVEL = 10;
export const PEARLS_PER_BADGE = 5;

export const KINDS = [
  { id: 'shell',   name: 'Shell' },
  { id: 'pattern', name: 'Pattern' },
  { id: 'extra',   name: 'Extras' },
  { id: 'frame',   name: 'Frame' },
  { id: 'title',   name: 'Title' },
];

// level: free once you reach that level · price: pearls
const I = (id, kind, name, opts) => ({ id, kind, name, ...opts });
export const CATALOGUE = [
  // Shells
  I('s_coral',    'shell', 'Lobey coral',    { level: 1,  colour: '#ff7a59' }),
  I('s_sand',     'shell', 'Sandy',          { level: 1,  colour: '#e9c48a' }),
  I('s_seaglass', 'shell', 'Sea glass',      { level: 3,  colour: '#7fcfbd' }),
  I('s_lagoon',   'shell', 'Lagoon',         { level: 5,  colour: '#4aa3df' }),
  I('s_kelp',     'shell', 'Kelp',           { price: 40,  colour: '#6a9a3c' }),
  I('s_sunset',   'shell', 'Sunset',         { price: 50,  colour: '#f2a33a' }),
  I('s_rose',     'shell', 'Rose',           { price: 50,  colour: '#ef7fa8' }),
  I('s_violet',   'shell', 'Sea violet',     { price: 70,  colour: '#8f6fd8' }),
  I('s_midnight', 'shell', 'Midnight',       { price: 100, colour: '#3a4766' }),
  I('s_pearl',    'shell', 'Mother of pearl',{ price: 150, colour: '#efe4ee' }),
  // One for each deep-water rank (gamification.js RANKS: level 7, then every 5)
  I('s_reef',     'shell', 'Reef Diver',     { level: 7,  colour: '#14b8a6', rank: true }),
  I('s_ranger',   'shell', 'Kelp Ranger',    { level: 12, colour: '#22a05a', rank: true }),
  I('s_deep',     'shell', 'Deep Diver',     { level: 17, colour: '#2563eb', rank: true }),
  I('s_trench',   'shell', 'Trench Explorer',{ level: 22, colour: '#7c3aed', rank: true }),
  I('s_abyss',    'shell', 'Abyss Voyager',  { level: 27, colour: '#1d4f86', rank: true }),
  I('s_kraken',   'shell', 'Kraken',         { level: 32, colour: '#c026d3', rank: true }),
  // Patterns
  I('p_plain',    'pattern', 'Plain',        { level: 1 }),
  I('p_ridges',   'pattern', 'Ridges',       { level: 2 }),
  I('p_speckles', 'pattern', 'Speckles',     { level: 4 }),
  I('p_spots',    'pattern', 'Spots',        { price: 40 }),
  I('p_rings',    'pattern', 'Rings',        { price: 60 }),
  I('p_zigzag',   'pattern', 'Zigzag',       { price: 80 }),
  I('p_waves',    'pattern', 'Waves',        { price: 100 }),
  I('p_stars',    'pattern', 'Starry',       { price: 120 }),
  // Extras
  I('x_none',     'extra', 'Nothing',        { level: 1 }),
  I('x_pebbles',  'extra', 'Pebbles',        { level: 3 }),
  I('x_barnacles','extra', 'Barnacles',      { price: 50 }),
  I('x_seaweed',  'extra', 'Seaweed',        { price: 60 }),
  I('x_bucket',   'extra', 'Bucket',         { price: 80 }),
  I('x_starfish', 'extra', 'Starfish friend',{ price: 90 }),
  I('x_crab',     'extra', 'Crab friend',    { price: 120 }),
  I('x_crown',    'extra', 'Kraken crown',   { level: 32 }),
  // Frames (around your picture)
  I('f_rank',     'frame', 'Rank ring',      { level: 1, note: 'Your rank colour from level 7' }),
  I('f_none',     'frame', 'No frame',       { level: 1 }),
  I('f_rope',     'frame', 'Rope',           { level: 4 }),
  I('f_bubbles',  'frame', 'Bubbles',        { price: 50 }),
  I('f_waves',    'frame', 'Waves',          { price: 80 }),
  I('f_shells',   'frame', 'Shells',         { price: 100 }),
  I('f_gold',     'frame', 'Gold',           { price: 200 }),
  // Titles (under your name)
  I('t_none',     'title', 'No title',       { level: 1 }),
  I('t_rookie',   'title', 'Revision Rookie',{ level: 1 }),
  I('t_tide',     'title', 'Tide Turner',    { level: 4 }),
  I('t_legend',   'title', 'Legend of the Shore', { level: 6 }),
  I('t_deep',     'title', 'Deep Thinker',   { level: 10 }),
  I('t_kraken',   'title', 'Kraken of Knowledge', { level: 32 }),
  I('t_regular',  'title', 'Rock Pool Regular', { price: 40 }),
  I('t_crab',     'title', 'Quiz Crab',      { price: 50 }),
  I('t_fish',     'title', 'Flashcard Fish', { price: 50 }),
  I('t_seaweed',  'title', 'Seaweed Scholar',{ price: 70 }),
  I('t_barnacle', 'title', 'Barnacle Brain', { price: 70 }),
  I('t_unstick',  'title', 'Unstickable',    { price: 150 }),
];
export const item = id => CATALOGUE.find(c => c.id === id) || null;
// The priced items, as the rules hold them
export const PRICES = Object.fromEntries(CATALOGUE.filter(c => c.price).map(c => [c.id, c.price]));

export const DEFAULT_LIMPET = { shell: 's_coral', pattern: 'p_plain', extra: 'x_none', frame: 'f_rank', title: 't_none' };

/* ── Pearls ───────────────────────────────────────────────── */
export function pearlsEarned(level, badges) {
  return Math.max(0, (level || 1) - 1) * PEARLS_PER_LEVEL + (badges?.length || 0) * PEARLS_PER_BADGE;
}
export function pearlBalance(profile, level) {
  return Math.max(0, pearlsEarned(level, profile?.badges) - (profile?.pearlsSpent || 0));
}

/* ── What you have ────────────────────────────────────────── */
export function owns(profile, level, id) {
  const it = item(id); if (!it) return false;
  if (it.level) return (level || 1) >= it.level;
  return (profile?.shopOwned || []).includes(id);
}
// What's worn, falling back to the defaults for anything not owned
// (so a record edited by hand still only shows what was earned)
export function wornLimpet(profile, level) {
  const want = { ...DEFAULT_LIMPET, ...(profile?.limpet || {}) };
  const out = {};
  for (const k of KINDS.map(k => k.id)) {
    const id = want[k];
    out[k] = item(id)?.kind === k && owns(profile, level, id) ? id : DEFAULT_LIMPET[k];
  }
  out.on = profile?.limpet?.on;
  return out;
}
export const titleText = (profile, level) => { const t = wornLimpet(profile, level).title; return t === 't_none' ? '' : item(t).name; };
// Whether their picture shows the limpet: their choice, else on unless
// they use the focused look (A level and beyond starts with initials)
export function limpetIsPicture(profile, look) {
  const on = profile?.limpet?.on;
  return on === true || (on !== false && look !== 'focus');
}

/* ── Drawing ──────────────────────────────────────────────── */
let uid = 0;
function shade(hex, f) {          // f < 0 darker, f > 0 lighter
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f));
  return '#' + ch.map(c => c.toString(16).padStart(2, '0')).join('');
}
const lum = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };

const SHELL = 'M8 83 C7 42 26 14 50 13 C74 14 93 42 92 83 Q87 88 82 83 Q77 88 72 83 Q67 88 61.5 83 Q56 88 50 83 Q44 88 38.5 83 Q33 88 28 83 Q23 88 18 83 Q13 88 8 83 Z';

function patternSvg(p, ink) {
  const g = (s, extra = '') => `<g fill="none" stroke="${ink}" stroke-linecap="round" ${extra}>${s}</g>`;
  switch (p) {
    case 'p_ridges': return g([10, 22, 34, 66, 78, 90].map(x => `<path d="M50 14 Q${(50 + x) / 2} 40 ${x} 86"/>`).join(''), 'stroke-width="3.4" opacity=".6"');
    case 'p_speckles': {
      const pts = [[22,40],[30,30],[63,24],[74,34],[83,52],[16,60],[86,70],[20,78],[47,22],[38,20],[69,78],[30,80],[80,40],[56,18],[13,72],[88,62]];
      return `<g fill="${ink}" opacity=".8">${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.8 : 2.6}"/>`).join('')}</g>`;
    }
    case 'p_spots': return `<g fill="${ink}" opacity=".6"><circle cx="24" cy="46" r="5.5"/><circle cx="76" cy="46" r="5.5"/><circle cx="50" cy="25" r="4.5"/><circle cx="17" cy="72" r="4"/><circle cx="83" cy="72" r="4"/><circle cx="34" cy="29" r="3"/><circle cx="66" cy="29" r="3"/><circle cx="50" cy="84" r="3.5"/></g>`;
    case 'p_rings': return g([22, 36, 52, 68].map(r => `<ellipse cx="50" cy="92" rx="${r + 10}" ry="${r + 6}"/>`).join(''), 'stroke-width="3.6" opacity=".55"');
    case 'p_zigzag': return g([30, 48, 80].map(y => `<path d="M4 ${y} ${Array.from({ length: 12 }, (_, i) => `L${8 + i * 8} ${y + (i % 2 ? -5 : 5)}`).join(' ')}"/>`).join(''), 'stroke-width="3.4" stroke-linejoin="round" opacity=".6"');
    case 'p_waves': return g([28, 46, 80].map(y => `<path d="M2 ${y} q6 -6 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0"/>`).join(''), 'stroke-width="3.4" opacity=".6"');
    case 'p_stars': {
      const st = (x, y, r) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z"/>`;
      return `<g fill="${ink}" opacity=".85">${st(24, 44, 5)}${st(77, 40, 6)}${st(52, 24, 4)}${st(16, 74, 4)}${st(86, 72, 4.5)}${st(36, 26, 3)}${st(66, 80, 3)}</g>`;
    }
    default: return '';
  }
}

function extraSvg(x, front) {
  if (!front) {   // behind the limpet
    if (x === 'x_seaweed') return `<g fill="none" stroke-linecap="round" stroke-width="5"><path d="M4 90 C-6 72 10 64 0 46 C-6 36 2 28 0 20" stroke="#3f8f4e"/><path d="M12 88 C6 76 16 70 10 58" stroke="#5aae62" stroke-width="4"/></g>`;
    return '';
  }
  switch (x) {
    case 'x_pebbles': return `<g><ellipse cx="12" cy="88" rx="6" ry="3.6" fill="#c9c2b6"/><ellipse cx="21" cy="90.5" rx="4" ry="2.6" fill="#9fa8a3"/><ellipse cx="88" cy="89" rx="5" ry="3" fill="#b7ab98"/></g>`;
    case 'x_barnacles': {
      const b = (cx, cy, r) => `<g><ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.85}" fill="#e8e2d8" stroke="#a39d92" stroke-width="1.2"/><ellipse cx="${cx}" cy="${cy - r * 0.15}" rx="${r * 0.45}" ry="${r * 0.3}" fill="#7d776d"/></g>`;
      return b(17, 73, 6.5) + b(26, 79, 4.5) + b(83, 71, 6) + b(71, 31, 4.5) + b(29, 33, 3.5);
    }
    case 'x_bucket': return `<g transform="translate(78 64)"><path d="M2 8 H22 L19 26 H5 Z" fill="#4aa3df" stroke="#2b6f9e" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 8 Q12 -4 21 8" fill="none" stroke="#2b6f9e" stroke-width="1.6"/><rect x="2" y="7" width="20" height="3.4" rx="1.5" fill="#ffd166"/></g>`;
    case 'x_starfish': return `<g transform="translate(88 84) rotate(-12)"><path d="M0 -10 L2.9 -3.4 L9.5 -3.1 L4.4 1.4 L6 8.1 L0 4.4 L-6 8.1 L-4.4 1.4 L-9.5 -3.1 L-2.9 -3.4 Z" fill="#ff9e5e" stroke="#d96d2f" stroke-width="1.4" stroke-linejoin="round"/><circle cx="-1.5" cy="-1" r="1" fill="#123a4a"/><circle cx="1.8" cy="-1" r="1" fill="#123a4a"/></g>`;
    case 'x_crab': return `<g transform="translate(12 85)"><path d="M-8 -2 l-4 -6 M8 -2 l4 -6" stroke="#c94a28" stroke-width="2" stroke-linecap="round"/><circle cx="-12.5" cy="-9" r="2.6" fill="#e5533d"/><circle cx="12.5" cy="-9" r="2.6" fill="#e5533d"/><path d="M-6 3 l-5 4 M-4 4 l-3 5 M6 3 l5 4 M4 4 l3 5" stroke="#c94a28" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="0" cy="0" rx="9" ry="6" fill="#e5533d"/><circle cx="-3" cy="-6" r="2" fill="#fff"/><circle cx="3" cy="-6" r="2" fill="#fff"/><circle cx="-3" cy="-6" r="1" fill="#123a4a"/><circle cx="3" cy="-6" r="1" fill="#123a4a"/></g>`;
    case 'x_crown': return `<g transform="translate(50 6)"><path d="M-12 8 L-13 -4 L-6 2 L0 -7 L6 2 L13 -4 L12 8 Z" fill="#ffcf3f" stroke="#c99200" stroke-width="1.6" stroke-linejoin="round"/><circle cx="0" cy="3" r="2" fill="#c026d3"/></g>`;
    default: return '';
  }
}

// The limpet on its rock. viewBox is square with room for extras.
export function limpetSvg(limpet = DEFAULT_LIMPET, { size = 96, still = false, label = 'Your limpet' } = {}) {
  const l = { ...DEFAULT_LIMPET, ...limpet };
  const colour = item(l.shell)?.colour || '#ff7a59';
  const dark = lum(colour) < 95;
  const fold = dark ? shade(colour, 0.35) : shade(colour, -0.3);
  const ink = dark || lum(colour) < 150 ? shade(colour, 0.7) : shade(colour, -0.5);
  const id = 'lp' + (++uid);
  return `<svg class="limpet-svg${still ? ' still' : ''}" xmlns="http://www.w3.org/2000/svg" viewBox="-8 -4 116 108" width="${size}" height="${Math.round(size * 108 / 116)}" role="img" aria-label="${label}">
    <defs><clipPath id="${id}"><path d="${SHELL}"/></clipPath></defs>
    ${extraSvg(l.extra, false)}
    <path d="M2 89 Q5 81 16 81 H84 Q95 81 98 89 V93 a4 4 0 0 1 -4 4 H6 a4 4 0 0 1 -4 -4 Z" fill="#5d7c89"/>
    <ellipse cx="50" cy="83" rx="40" ry="2.5" fill="#123a4a" opacity=".18"/>
    <g class="limpet-body">
      <path d="${SHELL}" fill="${colour}"/>
      <g clip-path="url(#${id})">${patternSvg(l.pattern, ink)}</g>
      <path d="M20 54 C21 40 27 30 35 23" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="5" stroke-linecap="round"/>
      <g fill="none" stroke="${fold}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="${l.pattern === 'p_plain' ? 1 : 0.6}">
        <path d="M50 15 C46 23 54 30 50 37 C47 42 52 45 50 48"/><path d="M31 30 C34 25 40 26 40 30 C40 34 45 34 45 28"/><path d="M69 30 C66 25 60 26 60 30 C60 34 55 34 55 28"/><path d="M24 47 C25 41 31 40 33 44 C35 48 41 46 40 40"/><path d="M76 47 C75 41 69 40 67 44 C65 48 59 46 60 40"/>
      </g>
      <ellipse cx="28" cy="70" rx="5.5" ry="3.4" fill="#ffc2b0" opacity=".85"/><ellipse cx="72" cy="70" rx="5.5" ry="3.4" fill="#ffc2b0" opacity=".85"/>
      <circle cx="39" cy="62" r="7.5" fill="#123a4a"/><circle cx="36.5" cy="59" r="2.8" fill="#fff"/><circle cx="41.5" cy="65" r="1.2" fill="#fff"/>
      <circle cx="61" cy="62" r="7.5" fill="#123a4a"/><circle cx="58.5" cy="59" r="2.8" fill="#fff"/><circle cx="63.5" cy="65" r="1.2" fill="#fff"/>
      <path d="M43.5 68.5 Q50 79 56.5 68.5 Z" fill="#123a4a" stroke="#123a4a" stroke-width="1.5" stroke-linejoin="round"/><path d="M46.5 73.5 Q50 71.5 53.5 73.5 Q50 77 46.5 73.5 Z" fill="#ff9e8a"/>
      ${l.extra === 'x_crown' || l.extra === 'x_barnacles' ? extraSvg(l.extra, true) : ''}
    </g>
    ${l.extra !== 'x_crown' && l.extra !== 'x_barnacles' ? extraSvg(l.extra, true) : ''}
  </svg>`;
}

// A frame drawn round a round picture (0–100 box)
function frameSvg(f, rankColour) {
  const ring = (c, w) => `<circle cx="50" cy="50" r="${48 - w / 2}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const around = (n, fn) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return fn(50 + 46 * Math.cos(a), 50 + 46 * Math.sin(a), a * 180 / Math.PI, i); }).join('');
  switch (f) {
    case 'f_rank': return rankColour ? ring(rankColour, 4) : '';
    case 'f_rope': return ring('#c9a36b', 5) + `<circle cx="50" cy="50" r="45.5" fill="none" stroke="#8d6a38" stroke-width="5" stroke-dasharray="3 5" opacity=".55"/>`;
    case 'f_bubbles': return around(16, (x, y, a, i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 2.6 : 4}" fill="#e6f6ff" stroke="#6fb8e0" stroke-width="1.3"/>`);
    case 'f_waves': {
      const pts = Array.from({ length: 121 }, (_, i) => { const a = i / 120 * Math.PI * 2, r = 46 + 2.2 * Math.sin(a * 12); return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`; });
      return `<path d="M${pts.join(' L')} Z" fill="none" stroke="#1fa6a0" stroke-width="3.4" stroke-linejoin="round"/>`;
    }
    case 'f_shells': return ring('#f3d9c9', 3) + around(10, (x, y, a) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + 90).toFixed(0)})"><path d="M0 -5 L-5 3 Q0 6 5 3 Z" fill="#f7b59b" stroke="#d27c5c" stroke-width="1"/><path d="M0 -5 V4 M0 -5 L-2.5 4 M0 -5 L2.5 4" stroke="#d27c5c" stroke-width=".7"/></g>`);
    case 'f_gold': return ring('#e0a800', 5) + `<circle cx="50" cy="50" r="44" fill="none" stroke="#ffe27a" stroke-width="1.5"/>` + around(4, (x, y) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff6c9" stroke="#c99200" stroke-width="1"/>`);
    default: return '';
  }
}

// A round picture: their limpet (or initials) with their frame.
//   opts: size, initials, colour (initials colour), rankColour (from level 7),
//         picture (show the limpet?), limpet (worn items)
export function avatarHtml({ size = 80, initials = '?', colour = '#ff7a59', rankColour = null, picture = true, limpet = DEFAULT_LIMPET } = {}) {
  injectCss();
  const frame = frameSvg(limpet.frame || 'f_rank', rankColour);
  const inner = picture
    ? `<span class="lp-av-pic">${limpetSvg(limpet, { size: Math.round(size * 0.86), still: true })}</span>`
    : `<span class="lp-av-ini" style="color:${colour};font-size:${Math.round(size * 0.4)}px">${initials}</span>`;
  return `<span class="lp-av" style="width:${size}px;height:${size}px;background:${picture ? '#dff1f4' : colour + '22'}">${inner}${frame ? `<svg class="lp-av-frame" viewBox="0 0 100 100" aria-hidden="true">${frame}</svg>` : ''}</span>`;
}

export function pearlIcon(size = 16) {
  return `<svg class="pearl-ico" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#f3ecf1" stroke="#c9b3c4" stroke-width="1.4"/><path d="M4.5 13 A6.5 6.5 0 0 0 15.5 13" fill="none" stroke="#d9c6d3" stroke-width="2" stroke-linecap="round"/><circle cx="7.3" cy="7" r="2.2" fill="#fff"/></svg>`;
}

let cssDone = false;
function injectCss() {
  if (cssDone || typeof document === 'undefined') return; cssDone = true;
  const s = document.createElement('style');
  s.textContent = `
  .lp-av { position: relative; display: inline-grid; place-items: center; border-radius: 50%; overflow: visible; flex-shrink: 0; }
  .lp-av-pic { display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; overflow: hidden; }
  .lp-av-pic svg { margin-top: 6%; }
  .lp-av-ini { font-weight: 800; font-family: var(--font-heading); }
  .lp-av-frame { position: absolute; inset: -7%; width: 114%; height: 114%; pointer-events: none; }
  .pearl-ico { vertical-align: -3px; display: inline-block; }
  .limpet-svg .limpet-body { transform-box: view-box; transform-origin: 50px 84px; animation: lpBob 2.6s ease-in-out infinite; }
  .limpet-svg.still .limpet-body { animation: none; }
  @keyframes lpBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }
  @media (prefers-reduced-motion: reduce) { .limpet-svg .limpet-body { animation: none; } }`;
  document.head.appendChild(s);
}
