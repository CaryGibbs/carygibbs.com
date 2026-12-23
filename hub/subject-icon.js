// ============================================================
// LOBE LIMPET: subject icons (Dec 2026)
// One line icon with a soft fill per subject, in that subject's colour
// (the palette here), instead of whatever emoji the pack was saved with.
//   subjectIcon(name, emoji)  the icon alone (falls back to the emoji, which
//                             emoji-icons.js turns into a line icon)
//   subjectTile(name, emoji)  the icon on a tinted rounded tile
// The colours follow the text on dark themes (see .si-tile in the CSS below).
// ============================================================
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* ── Subject colours ───────────────────────────────────────── */
// [strong, tint] pairs; a subject keeps its colour everywhere
const PALETTE = {
  coral: ['#e0623f', 'rgba(255,122,89,0.18)'], teal: ['#1f8a7a', 'rgba(46,158,138,0.18)'],
  sun: ['#b7791f', 'rgba(255,200,87,0.28)'], lilac: ['#6f5fd8', 'rgba(124,108,240,0.16)'],
  sky: ['#2f74b5', 'rgba(59,130,196,0.16)'], berry: ['#c2456f', 'rgba(208,86,125,0.16)'],
};
const BY_NAME = [
  [/math|arith|number/i, 'sun'], [/english|reading|literat|grammar|spelling|language/i, 'coral'],
  [/biolog/i, 'teal'], [/chem/i, 'lilac'], [/physic/i, 'sky'], [/science/i, 'teal'],
  [/econom|business/i, 'coral'], [/histor|religio/i, 'berry'], [/geograph/i, 'sky'],
  [/french|spanish|german|latin/i, 'lilac'], [/comput/i, 'sky'], [/psycholog|sociolog/i, 'berry'],
];
export function subjectColour(name = '') {
  const hit = BY_NAME.find(([re]) => re.test(name));
  if (hit) return PALETTE[hit[1]];
  const keys = Object.keys(PALETTE);
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[keys[h % keys.length]];
}


/* ── Subject icons ─────────────────────────────────────────── */
// f = softly filled shape, the rest are lines. Drawn on a 24 grid.
const f = d => `<path class="si-f" d="${d}"/>`, l = d => `<path d="${d}"/>`;
const ART = {
  maths: f('M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z') + l('M8 7h8v3H8zM8 14h.01M12 14h.01M16 14v3M8 17h.01M12 17h.01'),
  english: f('M12 7C10.5 5.5 8 5 3 5v13c5 0 7.500.5 9 2 1.500-1.500 4-2 9-2V5c-5 0-7.500.5-9 2z') + l('M12 7v13M6 9.200c1 .1 2 .2 3 .5M6 12.700c1 .1 2 .2 3 .5M18 9.200c-1 .1-2 .2-3 .5M18 12.700c-1 .1-2 .2-3 .5'),
  science: f('M7.500 14h9l3.200 5.300A1.200 1.200 0 0 1 18.700 21H5.300a1.200 1.200 0 0 1-1-1.700z') + l('M8.500 3h7M10 3v6.500L4.300 19.300a1.200 1.200 0 0 0 1 1.700h13.400a1.200 1.200 0 0 0 1-1.700L14 9.500V3M7.500 14h9M10.500 17.500h.01M14 18h.01'),
  biology: f('M11 20A7 7 0 0 1 9.800 6.100C15.500 5 17 4.500 19 2c1 2 2 4.200 2 8 0 5.500-4.800 10-10 10z') + l('M2 21c0-3 1.900-5.400 5.100-6 2.400-.5 4.900-2 5.900-3'),
  chemistry: f('M6.200 14h11.600a6 6 0 0 1-11.600 0z') + l('M9.500 3h5M10.500 3v5.700a6.200 6.200 0 1 0 3 0V3M6.200 14h11.600M10 17h.01M13.500 16.500h.01'),
  physics: '<circle class="si-f" cx="12" cy="12" r="2.200"/><ellipse cx="12" cy="12" rx="10" ry="4.200"/><ellipse cx="12" cy="12" rx="10" ry="4.200" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.200" transform="rotate(120 12 12)"/>',
  history: f('M12 3l9 5H3z') + l('M5.500 11v6M10 11v6M14 11v6M18.500 11v6M4 17.500h16M3 21h18'),
  geography: '<circle class="si-f" cx="12" cy="12" r="9"/>' + l('M3 12h18M12 3c2.600 2.500 3.800 5.500 3.800 9s-1.200 6.500-3.800 9c-2.600-2.500-3.800-5.500-3.800-9S9.400 5.500 12 3z'),
  languages: f('M4 4h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z') + l('M6 7.700h7M6 10.500h4.500M20 9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-.5v3l-4-3H12'),
  computing: f('M5 4h14a1.500 1.500 0 0 1 1.500 1.500V16h-17V5.500A1.500 1.500 0 0 1 5 4z') + l('M2 19.500h20M10 8l-2 2 2 2M14 8l2 2-2 2'),
  religion: f('M12 21s-8-4.700-8-10.800A4.200 4.200 0 0 1 12 8a4.200 4.200 0 0 1 8 2.200C20 16.300 12 21 12 21z') + l('M12 2.500V5M7 3.500l.8 1.800M17 3.500l-.8 1.800'),
  business: f('M4 7.500h16a1.500 1.500 0 0 1 1.500 1.500v9.500A1.500 1.500 0 0 1 20 20H4a1.500 1.500 0 0 1-1.500-1.500V9A1.500 1.500 0 0 1 4 7.500z') + l('M8.500 7.500V5.500A1.500 1.500 0 0 1 10 4h4a1.500 1.500 0 0 1 1.500 1.500v2M2.500 13h19M12 12v2'),
  economics: f('M4 20v-6h4v6zM10 20v-9h4v9zM16 20V8h4v12z') + l('M3 20h18M4 9l5-4 4 2 6-5M19 5V2h-3'),
  art: f('M12 3a9 9 0 0 0 0 18c1.200 0 1.800-.8 1.800-1.700 0-1.200-.9-1.500-.9-2.600 0-1 .8-1.700 1.800-1.700H17a4 4 0 0 0 4-4c0-4.500-4-8-9-8z') + l('M7.500 11.500h.01M10 7.500h.01M14.500 7.500h.01M17 11h.01'),
};
const WHICH = [[/further math|math|statist|arith|number/i, 'maths'], [/biolog/i, 'biology'], [/chem/i, 'chemistry'], [/physics/i, 'physics'], [/computer|computing|\bict\b/i, 'computing'],
  [/science/i, 'science'], [/french|spanish|german|italian|latin|mandarin|welsh|languages/i, 'languages'], [/english|reading|literat|grammar|spelling/i, 'english'],
  [/histor/i, 'history'], [/geograph/i, 'geography'], [/religio|\bre\b|\brs\b|ethics/i, 'religion'], [/econom/i, 'economics'], [/business/i, 'business'], [/\bart\b|design/i, 'art']];
export function subjectIcon(name = '', emoji = '') {
  const hit = WHICH.find(([re]) => re.test(name));
  return hit ? `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[hit[1]]}</svg>` : esc(emoji || '📚');
}
export function subjectTile(name = '', emoji = '') {
  addCss();
  const [c, t] = subjectColour(name);
  return `<span class="si-tile" style="--sc:${c};--st:${t}" aria-hidden="true">${subjectIcon(name, emoji)}</span>`;
}
export function addCss() {
  if (document.getElementById('si-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="si-css">
    .si { width: 1em; height: 1em; display: block; overflow: visible; }
    .si-f { fill: currentColor; fill-opacity: 0.22; }
    .si-tile { display: inline-grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: 12px; font-size: 1.450rem; line-height: 1; background: var(--st); color: var(--sc); }
    body[data-theme="edge"] .si-tile, body[data-theme="midnight"] .si-tile, body[data-theme="cosmic"] .si-tile { color: color-mix(in srgb, var(--sc) 55%, #fff); }
  </style>`);
}
