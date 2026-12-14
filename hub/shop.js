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
// in step. Earned = (level - 1) × PEARLS_PER_LEVEL + badges × PEARLS_PER_BADGE
// + tidePearls (from Tide Tasks, tide.js) + leaguePearls (friends league prizes, friends.js).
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
  { id: 'hat',     name: 'Hats' },
  { id: 'bg',      name: 'Background' },
  { id: 'extra',   name: 'Extras' },
  { id: 'frame',   name: 'Frame' },
  { id: 'title',   name: 'Title' },
];

// level: free once you reach that level · price: pearls
// perk: only for families with that status, never sold: 'ambassador'
// (a founding ambassador parent) or 'beta' (beta testers), see familyPerks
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
  I('s_founder',  'shell', 'Founding gold',  { perk: 'ambassador', colour: '#f2c14e' }),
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
  // Hats and things on top: they change the outline, so they show even when small
  I('h_none',     'hat', 'No hat',           { level: 1 }),
  I('h_beanie',   'hat', 'Bobble hat',       { level: 2 }),
  I('h_grad',     'hat', 'Mortarboard',      { level: 6 }),
  I('h_cap',      'hat', 'Cap',              { price: 40 }),
  I('h_bow',      'hat', 'Bow',              { price: 40 }),
  I('h_shades',   'hat', 'Shades',           { price: 50 }),
  I('h_party',    'hat', 'Party hat',        { price: 60 }),
  I('h_sunhat',   'hat', 'Sun hat',          { price: 60 }),
  I('h_phones',   'hat', 'Headphones',       { price: 80 }),
  I('h_snorkel',  'hat', 'Snorkel',          { price: 90 }),
  I('h_crown',    'hat', 'Kraken crown',     { level: 32 }),
  // Backgrounds (behind your picture)
  I('b_pool',     'bg', 'Rock pool',         { level: 1, colour: '#d6eff2' }),
  I('b_sand',     'bg', 'Sand',              { level: 1, colour: '#f6e6c4' }),
  I('b_sea',      'bg', 'Open sea',          { level: 2, colour: '#9fd3f0' }),
  I('b_kelp',     'bg', 'Kelp forest',       { price: 40, colour: '#bfe3b0' }),
  I('b_coral',    'bg', 'Coral',             { price: 40, colour: '#ffc9bd' }),
  I('b_sunset',   'bg', 'Sunset',            { price: 50, colour: '#ffd28a' }),
  I('b_lilac',    'bg', 'Lilac',             { price: 50, colour: '#dccdf7' }),
  I('b_night',    'bg', 'Night tide',        { price: 80, colour: '#24345a' }),
  I('b_gold',     'bg', 'Gold',              { price: 120, colour: '#ffe27a' }),
  // Frames (around your picture)
  I('f_rank',     'frame', 'Rank ring',      { level: 1, note: 'Your rank colour from level 7' }),
  I('f_none',     'frame', 'No frame',       { level: 1 }),
  I('f_rope',     'frame', 'Rope',           { level: 4 }),
  I('f_bubbles',  'frame', 'Bubbles',        { price: 50 }),
  I('f_waves',    'frame', 'Waves',          { price: 80 }),
  I('f_shells',   'frame', 'Shells',         { price: 100 }),
  I('f_gold',     'frame', 'Gold',           { price: 200 }),
  I('f_founding', 'frame', 'Founding Family',{ perk: 'ambassador' }),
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
  I('t_founding', 'title', 'Founding Family',{ perk: 'ambassador' }),
  I('t_beta',     'title', 'Beta Crew',      { perk: 'beta' }),
];
export const item = id => CATALOGUE.find(c => c.id === id) || null;
// The priced items, as the rules hold them
export const PRICES = Object.fromEntries(CATALOGUE.filter(c => c.price).map(c => [c.id, c.price]));

export const DEFAULT_LIMPET = { shell: 's_coral', pattern: 'p_plain', hat: 'h_none', bg: 'b_pool', extra: 'x_none', frame: 'f_rank', title: 't_none' };

/* ── Pearls ───────────────────────────────────────────────── */
export function pearlsEarned(level, badges, tidePearls = 0, leaguePearls = 0) {
  return Math.max(0, (level || 1) - 1) * PEARLS_PER_LEVEL + (badges?.length || 0) * PEARLS_PER_BADGE + (tidePearls || 0) + (leaguePearls || 0);
}
export function pearlBalance(profile, level) {
  return Math.max(0, pearlsEarned(level, profile?.badges, profile?.tidePearls, profile?.leaguePearls) - (profile?.pearlsSpent || 0));
}

/* ── What you have ────────────────────────────────────────── */
// Family perks: a Set of 'ambassador' and/or 'beta', from the student's own
// record and their parents' (users.ambassador, users.betaTester: only admins
// and the Worker set these). Worked out on the page (profile.html).
export function perksOf(...records) {
  const p = new Set();
  records.filter(Boolean).forEach(r => { if (r.ambassador === true) p.add('ambassador'); if (r.betaTester === true) p.add('beta'); });
  return p;
}
export const PERK_TEXT = { ambassador: '🌟 Founding families', beta: '🧪 Beta testers' };

export function owns(profile, level, id, perks) {
  const it = item(id); if (!it) return false;
  if (it.perk) return !!perks?.has?.(it.perk);
  if (it.level) return (level || 1) >= it.level;
  return (profile?.shopOwned || []).includes(id);
}
// What's worn, falling back to the defaults for anything not owned
// (so a record edited by hand still only shows what was earned)
export function wornLimpet(profile, level, perks) {
  const want = { ...DEFAULT_LIMPET, ...(profile?.limpet || {}) };
  const out = {};
  for (const k of KINDS.map(k => k.id)) {
    const id = want[k];
    out[k] = item(id)?.kind === k && owns(profile, level, id, perks) ? id : DEFAULT_LIMPET[k];
  }
  out.on = profile?.limpet?.on;
  return out;
}
export const titleText = (profile, level, perks) => { const t = wornLimpet(profile, level, perks).title; return t === 't_none' ? '' : item(t).name; };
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
  const g = (inner, extra = '') => `<g fill="none" stroke="${ink}" stroke-linecap="round" ${extra}>${inner}</g>`;
  switch (p) {
    case 'p_ridges': return g([6, 26, 74, 94].map(x => `<path d="M50 12 Q${(50 + x) / 2} 40 ${x} 88"/>`).join(''), 'stroke-width="5" opacity=".6"');
    case 'p_speckles': {
      const pts = [[22,40],[32,28],[64,24],[76,34],[84,52],[15,58],[87,70],[18,78],[48,20],[80,80],[28,84],[60,84]];
      return `<g fill="${ink}" opacity=".85">${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 2.4 : 3.2}"/>`).join('')}</g>`;
    }
    case 'p_spots': return `<g fill="${ink}" opacity=".7"><circle cx="22" cy="44" r="8"/><circle cx="78" cy="44" r="8"/><circle cx="50" cy="24" r="7"/><circle cx="16" cy="76" r="6"/><circle cx="84" cy="76" r="6"/></g>`;
    case 'p_rings': return g([20, 40, 60].map(r => `<ellipse cx="50" cy="94" rx="${r + 12}" ry="${r + 8}"/>`).join(''), 'stroke-width="6" opacity=".6"');
    case 'p_zigzag': return g([28, 46].map(y => `<path d="M2 ${y} ${Array.from({ length: 9 }, (_, i) => `L${8 + i * 11} ${y + (i % 2 ? -7 : 7)}`).join(' ')}"/>`).join(''), 'stroke-width="5" stroke-linejoin="round" opacity=".7"');
    case 'p_waves': return g([26, 44].map(y => `<path d="M-4 ${y} q8 -9 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/>`).join(''), 'stroke-width="5" opacity=".7"');
    case 'p_stars': {
      const st = (x, y, r) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z"/>`;
      return `<g fill="${ink}" opacity=".9">${st(22, 44, 8)}${st(78, 42, 9)}${st(50, 23, 7)}${st(16, 76, 6)}${st(85, 74, 6)}</g>`;
    }
    default: return '';
  }
}

// On top of the shell: hats, shades, headphones (they change the outline)
function hatSvg(h) {
  switch (h) {
    case 'h_beanie': return `<g><path d="M27 31 C28 6 72 6 73 31 Z" fill="#e5533d"/><path d="M38 13 V29 M50 10 V29 M62 13 V29" stroke="#c43c28" stroke-width="2.4" opacity=".6"/><rect x="24" y="26" width="52" height="9" rx="4.5" fill="#f3f0ea"/><circle cx="50" cy="5" r="7" fill="#f3f0ea"/></g>`;
    case 'h_grad': return `<g><path d="M33 27 Q50 34 67 27 V18 H33 Z" fill="#1f2a44"/><path d="M18 17 L50 4 L82 17 L50 30 Z" fill="#2c3a5c" stroke="#1f2a44" stroke-width="1.6" stroke-linejoin="round"/><path d="M50 17 L76 21 V34" fill="none" stroke="#ffcf3f" stroke-width="2.2" stroke-linecap="round"/><circle cx="76" cy="36" r="3" fill="#ffcf3f"/></g>`;
    case 'h_cap': return `<g><path d="M28 30 C29 8 71 8 72 30 Z" fill="#2b6cb0"/><path d="M64 26 Q90 22 98 31 Q82 35 64 32 Z" fill="#1e4f86"/><circle cx="50" cy="10" r="2.6" fill="#1e4f86"/><path d="M50 10 C44 16 44 24 45 30 M50 10 C56 16 56 24 55 30" stroke="#1e4f86" stroke-width="1.4" fill="none" opacity=".7"/></g>`;
    case 'h_bow': return `<g transform="translate(66 22) rotate(18)"><path d="M0 0 L-15 -10 Q-19 0 -15 10 Z M0 0 L15 -10 Q19 0 15 10 Z" fill="#ff6fa3" stroke="#d94a84" stroke-width="1.8" stroke-linejoin="round"/><circle cx="0" cy="0" r="4.5" fill="#ff8fbb" stroke="#d94a84" stroke-width="1.8"/></g>`;
    case 'h_shades': return `<g><path d="M24 55 H76" stroke="#123a4a" stroke-width="3" stroke-linecap="round"/><rect x="26" y="53" width="22" height="16" rx="7" fill="#123a4a"/><rect x="52" y="53" width="22" height="16" rx="7" fill="#123a4a"/><path d="M30 57 L36 57 M56 57 L62 57" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></g>`;
    case 'h_party': return `<g transform="rotate(-10 50 18)"><path d="M38 24 L50 -12 L62 24 Z" fill="#8f6fd8"/><path d="M41 15 L59 15 M44 6 L56 6 M47 -3 L53 -3" stroke="#ffcf3f" stroke-width="3.2"/><circle cx="50" cy="-13" r="5" fill="#ff6fa3"/></g>`;
    case 'h_sunhat': return `<g><ellipse cx="50" cy="25" rx="40" ry="8" fill="#e9c46a" stroke="#c9a03f" stroke-width="1.6"/><path d="M31 25 C32 3 68 3 69 25 Z" fill="#f2d27e" stroke="#c9a03f" stroke-width="1.6"/><path d="M32 20 Q50 26 68 20 L68 24 Q50 30 32 24 Z" fill="#ef7fa8"/></g>`;
    case 'h_phones': return `<g><path d="M14 58 C12 6 88 6 86 58" fill="none" stroke="#2f2f3a" stroke-width="6" stroke-linecap="round"/><rect x="5" y="48" width="15" height="24" rx="7" fill="#6c63ff" stroke="#2f2f3a" stroke-width="2.4"/><rect x="80" y="48" width="15" height="24" rx="7" fill="#6c63ff" stroke="#2f2f3a" stroke-width="2.4"/></g>`;
    case 'h_snorkel': return `<g><rect x="25" y="50" width="50" height="24" rx="11" fill="#9be7ff" fill-opacity=".45" stroke="#ff9f1c" stroke-width="4"/><path d="M50 50 V74" stroke="#ff9f1c" stroke-width="3"/><path d="M76 62 H84 V6" fill="none" stroke="#ff9f1c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="80" y="0" width="8" height="8" rx="2" fill="#3a86ff"/></g>`;
    case 'h_crown': return `<g transform="translate(50 6) scale(1.5)"><path d="M-12 8 L-13 -4 L-6 2 L0 -7 L6 2 L13 -4 L12 8 Z" fill="#ffcf3f" stroke="#c99200" stroke-width="1.4" stroke-linejoin="round"/><circle cx="0" cy="3" r="2" fill="#c026d3"/></g>`;
    default: return '';
  }
}

function extraSvg(x, front) {
  if (!front) {   // behind the limpet
    if (x === 'x_seaweed') return `<g fill="none" stroke-linecap="round" stroke-width="6"><path d="M14 90 C2 72 18 62 8 44 C2 34 10 26 6 16" stroke="#3f8f4e"/><path d="M88 90 C98 76 84 68 94 52 C98 44 92 38 96 30" stroke="#5aae62" stroke-width="5"/></g>`;
    return '';
  }
  switch (x) {
    case 'x_pebbles': return `<g><ellipse cx="22" cy="89" rx="8" ry="5" fill="#d8d0c2"/><ellipse cx="33" cy="92" rx="5.5" ry="3.6" fill="#9fa8a3"/><ellipse cx="76" cy="90" rx="7" ry="4.4" fill="#b7ab98"/></g>`;
    case 'x_barnacles': {
      const b = (cx, cy, r) => `<g><ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.85}" fill="#e8e2d8" stroke="#a39d92" stroke-width="1.2"/><ellipse cx="${cx}" cy="${cy - r * 0.15}" rx="${r * 0.45}" ry="${r * 0.3}" fill="#7d776d"/></g>`;
      return b(17, 73, 6.5) + b(26, 79, 4.5) + b(83, 71, 6) + b(71, 31, 4.5) + b(29, 33, 3.5);
    }
    case 'x_bucket': return `<g transform="translate(66 60) scale(1.25)"><path d="M2 8 H22 L19 26 H5 Z" fill="#4aa3df" stroke="#2b6f9e" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 8 Q12 -4 21 8" fill="none" stroke="#2b6f9e" stroke-width="1.6"/><rect x="2" y="7" width="20" height="3.4" rx="1.5" fill="#ffd166"/></g>`;
    case 'x_starfish': return `<g transform="translate(78 84) rotate(-12) scale(1.5)"><path d="M0 -10 L2.9 -3.4 L9.5 -3.1 L4.4 1.4 L6 8.1 L0 4.4 L-6 8.1 L-4.4 1.4 L-9.5 -3.1 L-2.9 -3.4 Z" fill="#ff9e5e" stroke="#d96d2f" stroke-width="1.4" stroke-linejoin="round"/><circle cx="-1.5" cy="-1" r="1" fill="#123a4a"/><circle cx="1.8" cy="-1" r="1" fill="#123a4a"/></g>`;
    case 'x_crab': return `<g transform="translate(26 86) scale(1.4)"><path d="M-8 -2 l-4 -6 M8 -2 l4 -6" stroke="#c94a28" stroke-width="2" stroke-linecap="round"/><circle cx="-12.5" cy="-9" r="2.6" fill="#e5533d"/><circle cx="12.5" cy="-9" r="2.6" fill="#e5533d"/><path d="M-6 3 l-5 4 M-4 4 l-3 5 M6 3 l5 4 M4 4 l3 5" stroke="#c94a28" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="0" cy="0" rx="9" ry="6" fill="#e5533d"/><circle cx="-3" cy="-6" r="2" fill="#fff"/><circle cx="3" cy="-6" r="2" fill="#fff"/><circle cx="-3" cy="-6" r="1" fill="#123a4a"/><circle cx="3" cy="-6" r="1" fill="#123a4a"/></g>`;
    default: return '';
  }
}

// The limpet on its rock. viewBox is square with room for extras.
export function limpetSvg(limpet = DEFAULT_LIMPET, { size = 96, still = false, label = 'Your limpet', crop = false } = {}) {
  const l = { ...DEFAULT_LIMPET, ...limpet };
  const colour = item(l.shell)?.colour || '#ff7a59';
  const dark = lum(colour) < 95;
  const fold = dark ? shade(colour, 0.35) : shade(colour, -0.3);
  const ink = dark || lum(colour) < 150 ? shade(colour, 0.7) : shade(colour, -0.5);
  const id = 'lp' + (++uid);
  return `<svg class="limpet-svg${still ? ' still' : ''}" xmlns="http://www.w3.org/2000/svg" viewBox="${crop ? '-6 -10 112 112' : '-10 -16 120 116'}" width="${size}" height="${crop ? size : Math.round(size * 116 / 120)}" role="img" aria-label="${label}">
    <defs><clipPath id="${id}"><path d="${SHELL}"/></clipPath></defs>
    ${extraSvg(l.extra, false)}
    <path d="M2 89 Q5 81 16 81 H84 Q95 81 98 89 V93 a4 4 0 0 1 -4 4 H6 a4 4 0 0 1 -4 -4 Z" fill="#5d7c89"/>
    <ellipse cx="50" cy="83" rx="40" ry="2.5" fill="#123a4a" opacity=".18"/>
    <g class="limpet-body">
      <path d="${SHELL}" fill="${colour}"/>
      <g clip-path="url(#${id})">${patternSvg(l.pattern, ink)}</g>
      <path d="M20 54 C21 40 27 30 35 23" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="5" stroke-linecap="round"/>
      <g fill="none" stroke="${fold}" stroke-width="${l.pattern === 'p_plain' ? 3.4 : 2.4}" stroke-linecap="round" stroke-linejoin="round" opacity="${l.pattern === 'p_plain' ? 1 : 0.3}">
        <path d="M50 15 C46 23 54 30 50 37 C47 42 52 45 50 48"/><path d="M31 30 C34 25 40 26 40 30 C40 34 45 34 45 28"/><path d="M69 30 C66 25 60 26 60 30 C60 34 55 34 55 28"/><path d="M24 47 C25 41 31 40 33 44 C35 48 41 46 40 40"/><path d="M76 47 C75 41 69 40 67 44 C65 48 59 46 60 40"/>
      </g>
      <ellipse cx="28" cy="70" rx="5.5" ry="3.4" fill="#ffc2b0" opacity=".85"/><ellipse cx="72" cy="70" rx="5.5" ry="3.4" fill="#ffc2b0" opacity=".85"/>
      <circle cx="39" cy="62" r="7.5" fill="#123a4a"/><circle cx="36.5" cy="59" r="2.8" fill="#fff"/><circle cx="41.5" cy="65" r="1.2" fill="#fff"/>
      <circle cx="61" cy="62" r="7.5" fill="#123a4a"/><circle cx="58.5" cy="59" r="2.8" fill="#fff"/><circle cx="63.5" cy="65" r="1.2" fill="#fff"/>
      <path d="M43.5 68.5 Q50 79 56.5 68.5 Z" fill="#123a4a" stroke="#123a4a" stroke-width="1.5" stroke-linejoin="round"/><path d="M46.5 73.5 Q50 71.5 53.5 73.5 Q50 77 46.5 73.5 Z" fill="#ff9e8a"/>
      ${l.extra === 'x_barnacles' ? extraSvg(l.extra, true) : ''}
      ${hatSvg(l.hat)}
    </g>
    ${l.extra !== 'x_barnacles' ? extraSvg(l.extra, true) : ''}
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
    case 'f_founding': return ring('#14b8a6', 4) + around(6, (x, y) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path d="M0 -6 L1.8 -1.9 L6 -1.6 L2.8 1.3 L3.7 5.4 L0 3.2 L-3.7 5.4 L-2.8 1.3 L-6 -1.6 L-1.8 -1.9 Z" fill="#f2c14e" stroke="#b8860b" stroke-width="1" stroke-linejoin="round"/></g>`);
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
    ? `<span class="lp-av-pic">${limpetSvg(limpet, { size, still: true, crop: true })}</span>`
    : `<span class="lp-av-ini" style="color:${colour};font-size:${Math.round(size * 0.4)}px">${initials}</span>`;
  return `<span class="lp-av" style="width:${size}px;height:${size}px;background:${picture ? (item(limpet.bg)?.colour || '#d6eff2') : colour + '22'}">${inner}${frame ? `<svg class="lp-av-frame" viewBox="0 0 100 100" aria-hidden="true">${frame}</svg>` : ''}</span>`;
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
  .lp-av-ini { font-weight: 800; font-family: var(--font-heading); }
  .lp-av-frame { position: absolute; inset: -7%; width: 114%; height: 114%; pointer-events: none; }
  .pearl-ico { vertical-align: -3px; display: inline-block; }
  .limpet-svg .limpet-body { transform-box: view-box; transform-origin: 50px 84px; animation: lpBob 2.6s ease-in-out infinite; }
  .limpet-svg.still .limpet-body { animation: none; }
  @keyframes lpBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }
  @media (prefers-reduced-motion: reduce) { .limpet-svg .limpet-body { animation: none; } }`;
  document.head.appendChild(s);
}
