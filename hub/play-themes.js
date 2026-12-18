// ============================================================
// LOBE LIMPET PLAY: a look for each quiz (Dec 2026, Cary)
// Line illustrations and colours matched to what the quiz is about:
// the Christmas quiz gets pine green, gold and gentle snow; challenges
// pick a theme from their subject (revision) or their title and topic (fun).
// Drawn as simple line art (no emoji "smart art"). Used by play.js.
// ============================================================

// Line art on a 64×64 grid, drawn in currentColor
const ART = {
  christmas: `<path d="M32 6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/><path d="M32 22l-10 12h6l-11 12h7L13 56h38l-11-10h7L36 34h6z"/><path d="M28 56v4h8v-4"/><circle cx="26" cy="40" r="2"/><circle cx="38" cy="45" r="2"/><circle cx="30" cy="50" r="2"/><circle cx="34" cy="33" r="1.6"/>`,
  science: `<path d="M24 6h16M27 6v18L12 52a5 5 0 0 0 4.5 7h31a5 5 0 0 0 4.5-7L37 24V6"/><path d="M18 42h28"/><circle cx="28" cy="50" r="2"/><circle cx="37" cy="47" r="1.5"/>`,
  maths: `<path d="M8 56L56 56 8 8z"/><path d="M8 44a12 12 0 0 1 12 12"/><path d="M40 14h16M48 6v16M40 30l16 0"/>`,
  history: `<path d="M10 56h44M14 50h36M12 18h40L32 8z"/><path d="M18 22v24M28 22v24M36 22v24M46 22v24"/>`,
  geography: `<circle cx="32" cy="32" r="24"/><path d="M8 32h48M32 8c-8 8-8 40 0 48M32 8c8 8 8 40 0 48"/><path d="M13 20h38M13 44h38"/>`,
  english: `<path d="M32 16c-6-5-14-6-24-5v40c10-1 18 0 24 5 6-5 14-6 24-5V11c-10-1-18 0-24 5z"/><path d="M32 16v40M14 22h10M14 30h10M40 22h10M40 30h10"/>`,
  music: `<path d="M24 46V12l28-6v34"/><circle cx="17" cy="46" r="7"/><circle cx="45" cy="40" r="7"/><path d="M24 22l28-6"/>`,
  sport: `<circle cx="32" cy="32" r="24"/><path d="M32 22l9 6.5-3.4 10.5H26.4L23 28.5z"/><path d="M32 8v14M41 28.5l13-4M37.6 39l8 11M26.4 39l-8 11M23 28.5l-13-4"/>`,
  food: `<path d="M14 30h36l-4 26H18z"/><path d="M14 30c0-10 8-16 18-16s18 6 18 16"/><path d="M32 14V8M24 38v10M32 38v10M40 38v10"/>`,
  nature: `<path d="M12 52C12 24 30 10 54 10c0 24-14 42-42 42z"/><path d="M12 52L40 24M24 40h10M30 34v-9"/>`,
  space: `<circle cx="32" cy="32" r="13"/><ellipse cx="32" cy="32" rx="28" ry="9" transform="rotate(-20 32 32)"/><path d="M50 8l1.5 3 3 1.5-3 1.5L50 17l-1.5-3-3-1.5 3-1.5zM12 50l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>`,
  languages: `<path d="M8 12h30v20H20l-8 7v-7H8z"/><path d="M26 38v6h18l8 7v-7h4V24H44"/><path d="M15 20h16M15 26h10"/>`,
  tech: `<rect x="12" y="12" width="40" height="28" rx="3"/><path d="M6 50h52l-4-10H10z"/><path d="M26 22l-6 4 6 4M38 22l6 4-6 4"/>`,
  pop: `<path d="M8 22h48v32H8z"/><path d="M8 22l6-12 8 12M22 10l8 12M30 10l8 12M38 10l8 12M46 10l8 12"/><path d="M28 32v14l11-7z"/>`,
  quiz: `<circle cx="32" cy="32" r="24"/><path d="M24 25a8 8 0 1 1 11 7.4c-2 .9-3 2.4-3 4.6v2"/><circle cx="32" cy="46" r="1.6"/>`
};

// Colours: background top glow, base, cards, the kicker and the main button
const LOOK = {
  christmas: { glow: '#245c45', bg: '#0f2a21', card: '#173a2e', card2: '#1e4739', kick: '#ffd166', btn: '#e5484d', btn2: '#f0656a' },
  science:   { glow: '#1d5a6e', kick: '#7ee0c9' },
  maths:     { glow: '#2b4a7a', bg: '#0e1f38', card: '#16304f', card2: '#1d3b5f', kick: '#8fb8ff' },
  history:   { glow: '#5a4528', bg: '#231a10', card: '#33261a', card2: '#3e2f20', kick: '#e9c27a' },
  geography: { glow: '#1f5f52', kick: '#7fe3b0' },
  english:   { glow: '#4d2f5c', bg: '#1d1226', card: '#2b1d38', card2: '#352545', kick: '#e2a6ff' },
  music:     { glow: '#5b2b55', bg: '#1f0f1e', card: '#2e1a2c', card2: '#3a2238', kick: '#ff9ed2' },
  sport:     { glow: '#235c2f', bg: '#0e2414', card: '#16351e', card2: '#1d4126', kick: '#a6f08a' },
  food:      { glow: '#6a3a22', bg: '#26150d', card: '#3a2216', card2: '#46291b', kick: '#ffb37a' },
  nature:    { glow: '#2f5e2a', bg: '#11240f', card: '#1a3517', card2: '#21411d', kick: '#b7e98a' },
  space:     { glow: '#2a2f6e', bg: '#0b0d24', card: '#151a3a', card2: '#1c2247', kick: '#b4b8ff' },
  languages: { glow: '#245a6a', kick: '#8be0f0' },
  tech:      { glow: '#1f4a5e', bg: '#0b1d26', card: '#132c38', card2: '#193644', kick: '#7ed4ff' },
  pop:       { glow: '#5e2440', bg: '#210c17', card: '#331626', card2: '#3e1c2e', kick: '#ff9bbf' },
  quiz:      {}
};

// Revision subjects and fun-challenge words → theme (first match wins)
const WORDS = [
  ['christmas', /christmas|xmas|santa|festive|reindeer|advent|nativity|\belf\b|\belves\b|carol\b|winter/],
  ['space', /space|planet|astronom|solar system|galax|star wars|nasa|moon|rocket/],
  ['science', /science|physics|chemistry|biology|chemical|atom|\bcells?\b|element|periodic|forces?\b|electric|energy|human body|medicine|psycholog/],
  ['maths', /math|algebra|geometry|fraction|equation|number|statistic|calcul|times table|arithmetic/],
  ['history', /histor|\bwars?\b|tudor|roman|egypt|victorian|medieval|ancient|empire|\bkings?\b|\bqueens?\b|revolution|century/],
  ['geography', /geograph|capital|countr|flag|map|continent|river|mountain|ocean|volcano|earthquake|climate|weather|travel|world/],
  ['english', /english|literature|shakespeare|macbeth|poem|poetry|novel|book|author|dickens|grammar|spelling|word|carol/],
  ['languages', /french|spanish|german|latin|italian|mandarin|language|vocab/],
  ['music', /music|song|singer|\bband\b|album|pop star|taylor|\brap\b|lyric|instrument|orchestra|eurovision/],
  ['sport', /sport|football|premier league|rugby|cricket|tennis|olympic|f1|formula|athlet|netball|basketball|golf|\bpe\b/],
  ['food', /food|cook|baking|bake|cake|chocolate|pizza|fruit|vegetable|recipe|cuisine|nutrition|food tech/],
  ['nature', /nature|animal|wildlife|dinosaur|plant|tree|bird|insect|ocean life|ecolog|environment|\bpets?\b/],
  ['tech', /comput|coding|program|tech|internet|gaming|video game|minecraft|roblox|\bai\b|robot|ict/],
  ['pop', /film|movie|\btv\b|television|celebrit|pop culture|netflix|disney|marvel|anime|cartoon|tiktok|youtube|meme|drama/]
];

export function themeFor(C, official) {
  if (official?.theme && LOOK[official.theme]) return official.theme;
  const text = `${C.subject || ''} ${C.title || ''} ${C.topic || ''}`.toLowerCase();
  for (const [key, re] of WORDS) if (re.test(text)) return key;
  return 'quiz';
}

const svg = (key, cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[key] || ART.quiz}</svg>`;

// A faint pattern of the theme's line art behind everything
function patternUrl(key) {
  const a = ART[key] || ART.quiz, extra = key === 'christmas'
    ? `<g transform="translate(150 40) scale(.45)"><path d="M32 6v52M8 20l48 24M8 44l48-24M26 10l6 6 6-6M26 54l6-6 6 6"/></g>`
    : '';
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240" fill="none" stroke="#ffffff" stroke-opacity=".05" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(24 120) scale(.7)">${a}</g><g transform="translate(140 150) rotate(-12) scale(.5)">${a}</g>${extra}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;
}

// Put the look on the page: colours, the pattern, and snow at Christmas
export function applyTheme(key) {
  const L = LOOK[key] || {}, b = document.body, s = b.style;
  b.dataset.theme = key;
  const set = (v, x) => x && s.setProperty(v, x);
  set('--p-bg', L.bg); set('--p-card', L.card); set('--p-card2', L.card2); set('--p-sea', L.kick); set('--p-coral', L.btn); set('--p-coral2', L.btn2);
  s.setProperty('--p-glow', L.glow || '#1d5a6e');
  s.setProperty('--p-pattern', patternUrl(key));
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta && L.bg) meta.content = L.bg;
  if (key === 'christmas' && !document.querySelector('.p-snow') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const snow = document.createElement('div'); snow.className = 'p-snow'; snow.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 28; k++) {
      const f = document.createElement('i'), size = 2 + Math.random() * 4;
      f.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${9 + Math.random() * 10}s;animation-delay:${-Math.random() * 18}s;opacity:${0.25 + Math.random() * 0.45}`;
      snow.appendChild(f);
    }
    b.prepend(snow);
  }
}

// The illustration at the top of the intro and result
export const heroArt = key => `<div class="p-art p-art-${key}">${svg(key)}</div>`;

// For the story picture: the line art as an image in a given colour
export function artImage(key, colour) {
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512" fill="none" stroke="${colour}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ART[key] || ART.quiz}</svg>`;
  return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:image/svg+xml,' + encodeURIComponent(src); });
}
export const lookOf = key => ({ bg: '#0c2a36', glow: '#1d5a6e', kick: '#5fd6c0', btn: '#ff7a59', ...(LOOK[key] || {}) });
