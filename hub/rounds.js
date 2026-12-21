// ============================================================
// LOBE LIMPET: picture rounds (Dec 2026, project doc claude/trivia-section.md)
// Questions made by code from the picture sets in pics.js: no AI, so every
// answer is right, they cost nothing, and there's always another round.
//   makeQuestion(setId, rng, { level, used }) → { q, opts, a, why, pic, key }
// Wrong answers are picked to be close (same continent, same kind of sign,
// nearby times), so a round isn't just guessing the odd one out.
// Page: pictures.html (rounds-page.js).
// ============================================================
import { SIGNS, SIGNS_CHECKED, HAZARDS, ELEMENTS } from './pics.js?v=20261221d';
import { PLACES, WELL_KNOWN, COUNTRIES, LOOKALIKES } from './place-names.js?v=20261221d';
import { MAP_META } from './map-meta.js?v=20261221d';

// A seeded random number generator (the Daily Dip is the same for everyone)
export function rngFrom(seed) {
  let a = 0; for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 1) | 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const shuffle = (rng, list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Right answer plus three different wrong ones, shuffled
function four(rng, right, pool) {
  const wrong = shuffle(rng, [...new Set(pool.filter(x => x && x !== right))]).slice(0, 3);
  if (wrong.length < 3) return null;
  const opts = shuffle(rng, [right, ...wrong]);
  return { opts, a: opts.indexOf(right) };
}

// ── Places ──────────────────────────────────────────────────
// Only UN member states are called countries; flag rounds add England, Scotland, Wales, the EU and the UN.
// Maps and shapes only use countries with undisputed borders (MAP_META), and shapes skip tiny islands.
const EXTRA_FLAGS = ['gb-eng', 'gb-sct', 'gb-wls', 'eu', 'un'];
const name = c => PLACES[c][0], cont = c => PLACES[c][1];
const looksLike = (a, b) => LOOKALIKES.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
function placePool(kind, level) {
  let all = kind === 'flag' ? [...COUNTRIES, ...EXTRA_FLAGS] : Object.keys(MAP_META).filter(c => COUNTRIES.has(c));
  if (kind === 'outline') all = all.filter(c => Math.min(MAP_META[c][2], MAP_META[c][3]) >= 4);
  if (level === 'easy') all = all.filter(c => WELL_KNOWN.includes(c));
  return all;
}
// Wrong answers: the same kind of place, from the same continent where possible, never a look-alike flag
function placeWrong(c, pool, kind) {
  const special = EXTRA_FLAGS.includes(c);
  const ok = x => x !== c && !looksLike(x, c) && (special ? true : COUNTRIES.has(x)) && (kind === 'flag' || MAP_META[x]);
  if (c.startsWith('gb-')) return ['England', 'Scotland', 'Wales', 'Northern Ireland', 'Ireland', 'Isle of Man'].filter(n => n !== name(c));
  if (c === 'eu' || c === 'un') return ['The European Union', 'The United Nations', 'NATO', 'The Commonwealth', 'The African Union'].filter(n => n !== label(c));
  let near = pool.filter(x => ok(x) && cont(x) === cont(c));
  if (near.length < 3) near = near.concat([...COUNTRIES].filter(x => ok(x) && cont(x) === cont(c)));
  if (near.length < 3) near = near.concat(pool.filter(ok));
  return near.map(name);
}
const label = c => c === 'eu' ? 'The European Union' : c === 'un' ? 'The United Nations' : name(c);
function placeQ(kind, rng, level, used) {
  const pool = placePool(kind, level);
  const fresh = pool.filter(c => !used.has(`${kind}:${c}`));
  const c = pick(rng, fresh.length ? fresh : pool);
  // Look-alike flags can't both be options: drop any wrong answer that names one
  const f = four(rng, label(c), placeWrong(c, pool, kind)); if (!f) return null;
  const q = kind === 'flag' ? (c === 'eu' || c === 'un' ? 'Whose flag is this?' : c.startsWith('gb-') ? 'Which part of the UK has this flag?' : "Which country's flag is this?")
    : kind === 'outline' ? 'Which country has this shape?' : 'Which country is picked out on the map?';
  return { q, ...f, why: '', pic: { t: kind, c }, key: `${kind}:${c}` };
}

// ── Road signs ──────────────────────────────────────────────
// Kinds, so wrong answers come from signs that look alike
const SIGN_KIND = c => /^speed-|^min-speed|^end-min/.test(c) ? 'speed'
  : ['crossroads', 't-junction', 'side-road-right', 'side-road-left', 'staggered-junction', 'bend-right', 'bend-left', 'roundabout', 'road-narrows-both', 'road-narrows-right', 'road-narrows-left', 'two-way-traffic', 'traffic-signals', 'steep-hill-down', 'steep-hill-up', 'uneven-road', 'other-danger'].includes(c) ? 'warning'
  : ['ahead-only', 'turn-left-ahead', 'turn-right-ahead', 'keep-left', 'keep-right', 'mini-roundabout', 'one-way'].includes(c) ? 'blue' : 'red';
// The fact after the answer: by shape and colour, with the signs that don't follow the pattern named
const SIGN_FACT = { stop: 'STOP is the only eight-sided sign, so it can be recognised even from behind.', 'give-way': 'Give way is the only upside-down triangle.',
  nsl: 'The national speed limit depends on the type of road and vehicle.', 'one-way': 'Rectangles give information. This one shows the way traffic must go.' };
const SIGN_WHY = { warning: 'Triangles warn you of something ahead.', red: 'Red circles mostly tell you what you must not do.', blue: 'Blue circles tell you what you must do.', speed: 'Red circles give a limit; blue circles give a minimum speed.' };
function signQ(rng, level, used) {
  let codes = Object.keys(SIGNS).filter(c => SIGNS_CHECKED.includes(c));   // only signs checked against the Highway Code
  if (codes.length < 8) return null;
  if (level === 'easy') codes = codes.filter(c => !/^speed-(10|20|50)$/.test(c));
  const fresh = codes.filter(c => !used.has(`sign:${c}`)), c = pick(rng, fresh.length ? fresh : codes);
  const kind = SIGN_KIND(c), same = codes.filter(x => SIGN_KIND(x) === kind && x !== c);
  if (!codes.length) return null;
  const pool = (same.length >= 3 ? same : codes).map(x => SIGNS[x][0]);
  const f = four(rng, SIGNS[c][0], pool); if (!f) return null;
  return { q: 'What does this road sign mean?', ...f, why: SIGN_FACT[c] || SIGN_WHY[kind], pic: { t: 'sign', c }, key: `sign:${c}` };
}

// ── Hazard symbols ──────────────────────────────────────────
function hazardQ(rng, level, used) {
  const codes = Object.keys(HAZARDS), fresh = codes.filter(c => !used.has(`hazard:${c}`)), c = pick(rng, fresh.length ? fresh : codes);
  const f = four(rng, HAZARDS[c], Object.values(HAZARDS)); if (!f) return null;
  return { q: 'What does this hazard symbol mean?', ...f, why: 'These are the GHS hazard symbols used on chemical labels.', pic: { t: 'hazard', c }, key: `hazard:${c}` };
}

// ── Elements ────────────────────────────────────────────────
function elementQ(rng, level, used) {
  const top = level === 'easy' ? 20 : level === 'hard' ? 92 : 56;
  const zs = Array.from({ length: top }, (_, i) => i + 1), fresh = zs.filter(z => !used.has(`element:${z}`)), z = pick(rng, fresh.length ? fresh : zs);
  const [sym, nm] = ELEMENTS[z - 1], near = zs.filter(x => x !== z && Math.abs(x - z) <= 12);
  const askName = rng() < 0.5;
  const pool = (near.length >= 3 ? near : zs.filter(x => x !== z)).map(x => ELEMENTS[x - 1][askName ? 1 : 0]);
  const f = four(rng, askName ? nm : sym, pool); if (!f) return null;
  return { q: askName ? 'Which element is this?' : "What is this element's symbol?", ...f, why: `${nm} is element number ${z}, symbol ${sym}.`,
    pic: { t: 'element', z, hide: askName ? 'name' : 'symbol' }, key: `element:${z}` };
}

// ── Telling the time ────────────────────────────────────────
const hm = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
const wrap = h => ((h - 1 + 12) % 12) + 1;
function clockQ(rng, level, used) {
  const step = level === 'easy' ? 15 : level === 'hard' ? 1 : 5;
  let h, m, k = 0;
  do { h = 1 + Math.floor(rng() * 12); m = step * Math.floor(rng() * (60 / step)); } while (used.has(`clock:${h}:${m}`) && ++k < 20);
  // Common mistakes: hands swapped, the wrong hour near the next one, five minutes out
  const swapM = (h % 12) * 5, swapH = m === 0 ? 12 : Math.round(m / 5) || 12;
  const pool = [hm(wrap(swapH), swapM), hm(wrap(h + 1), m), hm(wrap(h - 1), m), hm(h, (m + 5) % 60), hm(h, (m + 55) % 60), hm(h, (m + 30) % 60)];
  const f = four(rng, hm(h, m), pool); if (!f) return null;
  return { q: 'What time does this clock show?', ...f, why: 'The short hand shows the hour, the long hand the minutes.', pic: { t: 'clock', h, m }, key: `clock:${h}:${m}` };
}

// ── Fractions ───────────────────────────────────────────────
function fractionQ(rng, level, used) {
  const maxD = level === 'easy' ? 6 : 12;
  let d, n, k = 0;
  do { d = 2 + Math.floor(rng() * (maxD - 1)); n = 1 + Math.floor(rng() * (d - 1)); } while (used.has(`fraction:${n}/${d}`) && ++k < 20);
  const s = rng() < 0.5 ? 'pie' : 'bar';
  const pool = [`${d - n}/${d}`, `${n}/${d + 1}`, `${n}/${d - n}`, `${n + 1}/${d}`, `${Math.max(1, n - 1)}/${d}`, `${d}/${n}`].filter(x => x !== `${n}/${d}`);
  const f = four(rng, `${n}/${d}`, pool); if (!f) return null;
  return { q: 'What fraction is shaded?', ...f, why: `${n} of the ${d} equal parts are shaded.`, pic: { t: 'fraction', n, d, s }, key: `fraction:${n}/${d}` };
}

export const SETS = {
  flags:    { title: 'Flags of the world', icon: '🏳️', blurb: 'Name the country from its flag.', make: (r, l, u) => placeQ('flag', r, l, u), theme: 'geography' },
  map:      { title: 'Find it on the map', icon: '🗺️', blurb: 'Which country is picked out?', make: (r, l, u) => placeQ('map', r, l, u), theme: 'geography' },
  outlines: { title: 'Country shapes', icon: '🧭', blurb: 'Name the country from its outline.', make: (r, l, u) => placeQ('outline', r, l, u), theme: 'geography' },
  signs:    { ready: () => SIGNS_CHECKED.length >= 8, title: 'UK road signs', icon: '🚦', blurb: 'Know your Highway Code?', make: signQ, theme: 'quiz' },
  hazards:  { title: 'Hazard symbols', icon: '⚠️', blurb: 'The symbols on chemical labels.', make: hazardQ, theme: 'science' },
  elements: { title: 'Periodic table', icon: '⚗️', blurb: 'Elements and their symbols.', make: elementQ, theme: 'science' },
  clocks:   { young: true, title: 'Telling the time', icon: '🕒', blurb: 'Read the clock.', make: clockQ, theme: 'maths' },
  fractions:{ young: true, title: 'Fractions', icon: '🍕', blurb: 'What fraction is shaded?', make: fractionQ, theme: 'maths' },
};

// Sets that can be played now (road signs wait until they've been checked). Telling the time and
// fractions are primary school skills: shown only to students on the KS2 (playful) look, so the page
// people share doesn't make Lobe Limpet look young (Cary, 19 Dec 2026). A direct link still works.
export const readySets = ({ young = false } = {}) => Object.keys(SETS).filter(id => (!SETS[id].ready || SETS[id].ready()) && (young || !SETS[id].young));
export const playable = id => !!SETS[id] && (!SETS[id].ready || SETS[id].ready());
export function makeQuestion(setId, rng, { level = 'mixed', used = new Set() } = {}) {
  const set = SETS[setId]; if (!set || (set.ready && !set.ready())) return null;
  for (let k = 0; k < 6; k++) { const q = set.make(rng, level, used); if (q) { used.add(q.key); return { ...q, set: setId }; } }
  return null;
}
// A round of n questions (the Daily Dip mixes sets, seeded by the date)
export function makeRound(setId, n, rng, opts = {}) {
  const used = opts.used || new Set(), out = [];
  for (let i = 0; i < n; i++) {
    const id = setId === 'mixed' ? pick(rng, opts.mix || readySets()) : setId;   // the Daily Dip never includes the KS2 sets
    const q = makeQuestion(id, rng, { ...opts, used }); if (q) out.push(q);
  }
  return out;
}
// Which picture set fits a challenge topic (for "Keep going" after a challenge)
export function setForTopic(text) {
  const t = String(text || '').toLowerCase();
  if (/flag/.test(t)) return 'flags';
  if (/road sign|highway code|driving/.test(t)) return readySets().includes('signs') ? 'signs' : '';
  if (/hazard|chemical label/.test(t)) return 'hazards';
  if (/element|periodic/.test(t)) return 'elements';
  if (/telling the time|clock/.test(t)) return 'clocks';
  if (/fractions? of (a )?shapes?|shaded fraction/.test(t)) return 'fractions';
  if (/map|countr|capital|geograph|world|continent/.test(t)) return 'map';
  return '';
}
