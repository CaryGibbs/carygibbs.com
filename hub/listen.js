// ============================================================
// LOBE LIMPET: Listen (FB-157, from Igor and Rhys)
// A speaker button that reads questions, choices, reading texts, hints,
// explanations, Learn notes and flashcards aloud, for any student who
// finds listening helps. It uses the voice built into the device, so it
// costs nothing and the words never leave the device: online voices
// (some browsers send the text to Microsoft or Google) are never picked.
//
// - It only reads what's on the screen. Picture and diagram descriptions
//   are never read, as they can give the answer away.
// - Formulas, units and gaps are turned into words first (speakable).
// - French and Spanish (FB-159): listen-lang.js finds which words are which,
//   and each part is read by its own voice. Other languages aren't offered
//   yet: their words in an English voice would teach the wrong sounds.
// - users.readAloud true: each quiz question is read when it opens.
//   The student or their parent can change it. Speed is kept per device.
// ============================================================

/* ── Words a voice can read ──────────────────────────────── */
const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-', 'ⁿ': 'n', 'ˣ': 'x', '⁽': '(', '⁾': ')' };
const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', '₊': '+', '₋': '-', 'ₙ': 'n', 'ₓ': 'x' };
const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣ⁽⁾', SUBS = '₀₁₂₃₄₅₆₇₈₉₊₋ₙₓ';
const plain = (s, map) => [...s].map(c => map[c] ?? c).join('');
const sayNum = s => s.replace(/-/g, ' minus ').replace(/\+/g, ' plus ').replace(/\//g, ' over ').replace(/\s+/g, ' ').trim();
const power = p => p === '2' ? ' squared' : p === '3' ? ' cubed' : ` to the power of ${sayNum(p)}`;

const ELEMENTS = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd W Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Pu').split(' '));
// "2Mg", "MgCl₂", "Ca(OH)₂", "Mg²⁺", "NaCl" → "2 M G", "M G C L 2" …  null if it isn't a formula
function formula(tok) {
  const m = tok.match(new RegExp(`^(\\d*)((?:[A-Z][a-z]?[${SUBS}]*|\\((?:[A-Z][a-z]?[${SUBS}]*)+\\)[${SUBS}]*)+)([${SUPS}]*[⁺⁻])?$`));
  if (!m) return null;
  const syms = m[2].match(/[A-Z][a-z]?/g) || [];
  if (!syms.every(s => ELEMENTS.has(s))) return null;
  const marked = !!m[3] || new RegExp(`[${SUBS}]`).test(m[2]);
  const mixed = syms.length > 1 && /[a-z]/.test(m[2]);            // NaCl, HCl, NaOH
  const counted = !!m[1] && /[a-z]/.test(m[2]);                   // 2Mg
  if (!marked && !mixed && !counted) return null;
  const body = plain(m[2], SUB).replace(/[()]/g, ' ').replace(/[A-Za-z]|\d+/g, x => x.toUpperCase() + ' ');
  const charge = m[3] ? ' ' + sayNum(plain(m[3], SUP).replace(/([+-])/, ' $1')) : '';
  return `${m[1] ? m[1] + ' ' : ''}${body}${charge}`.replace(/\s+/g, ' ').trim();
}

// [singular, plural]
const UNITS = {
  km: ['kilometre', 'kilometres'], cm: ['centimetre', 'centimetres'], mm: ['millimetre', 'millimetres'], dm: ['decimetre', 'decimetres'], nm: ['nanometre', 'nanometres'], 'µm': ['micrometre', 'micrometres'], m: ['metre', 'metres'],
  kg: ['kilogram', 'kilograms'], mg: ['milligram', 'milligrams'], g: ['gram', 'grams'], ml: ['millilitre', 'millilitres'], mL: ['millilitre', 'millilitres'],
  mol: ['mole', 'moles'], kJ: ['kilojoule', 'kilojoules'], J: ['joule', 'joules'], kN: ['kilonewton', 'kilonewtons'], N: ['newton', 'newtons'], kW: ['kilowatt', 'kilowatts'], MW: ['megawatt', 'megawatts'], W: ['watt', 'watts'],
  kPa: ['kilopascal', 'kilopascals'], Pa: ['pascal', 'pascals'], kHz: ['kilohertz', 'kilohertz'], MHz: ['megahertz', 'megahertz'], Hz: ['hertz', 'hertz'], mA: ['milliamp', 'milliamps'], kV: ['kilovolt', 'kilovolts'], V: ['volt', 'volts'],
  ms: ['millisecond', 'milliseconds'], s: ['second', 'seconds'], min: ['minute', 'minutes'], h: ['hour', 'hours'], 'Ω': ['ohm', 'ohms'],
};
const U = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const withPower = (u, p, many) => (p === '²' || p === '2' ? 'square ' : p === '³' || p === '3' ? 'cubic ' : '') + UNITS[u][many ? 1 : 0];
function units(t) {
  // mol/dm³, m/s², N/kg (after a number or not)
  t = t.replace(new RegExp(`(^|[\\s\\d(])(${U})([²³]?)/(${U})([²³]?)(?![A-Za-zµΩ${SUPS}${SUBS}/])`, 'g'),
    (m, b, u1, p1, u2, p2) => `${b}${/\d/.test(b) ? ' ' : ''}${withPower(u1, p1, true)} per ${u2 === 's' && p2 === '²' ? 'second squared' : withPower(u2, p2, false)}`);
  // 20 cm³, 5 m, 12kg: a lone letter needs the space, as 5m can be algebra
  t = t.replace(new RegExp(`(\\d)(\\s?)(${U})([²³]?)(?![A-Za-zµΩ${SUPS}${SUBS}'’(])`, 'g'), (m, d, sp, u, p, at, all) => {
    if (u.length === 1 && !sp && u !== 'Ω') return m;
    const one = d === '1' && !/[\d.,]/.test(all[at - 1] || '');
    return `${d} ${withPower(u, p, !one)}`;
  });
  // "in cm²"
  return t.replace(new RegExp(`(^|[\\s(])(km|cm|mm|dm|nm|m)([²³])(?![A-Za-z${SUPS}])`, 'g'), (m, b, u, p) => b + withPower(u, p, true));
}

const FRACTIONS = { '½': 'a half', '⅓': 'a third', '⅔': 'two thirds', '¼': 'a quarter', '¾': 'three quarters', '⅕': 'a fifth', '⅖': 'two fifths', '⅗': 'three fifths', '⅘': 'four fifths', '⅙': 'a sixth', '⅛': 'an eighth', '⅜': 'three eighths', '⅝': 'five eighths', '⅞': 'seven eighths' };
const SYMBOLS = [
  [/⇌/g, ' reacts reversibly to make '], [/≡/g, ' is identical to '], [/≠/g, ' is not equal to '], [/≈/g, ' is about '], [/≤/g, ' is less than or equal to '], [/≥/g, ' is greater than or equal to '],
  [/±/g, ' plus or minus '], [/×/g, ' times '], [/÷/g, ' divided by '], [/∪/g, ' union '], [/∩/g, ' intersection '], [/∈/g, ' is in '], [/∝/g, ' is proportional to '], [/∞/g, ' infinity '],
  [/π/g, ' pi '], [/θ/g, ' theta '], [/λ/g, ' lambda '], [/ρ/g, ' rho '], [/[Δ∆]/g, ' delta '], [/α/g, ' alpha '], [/β/g, ' beta '], [/γ/g, ' gamma '], [/ξ/g, ' the universal set '], [/Ω/g, ' ohms '], [/[µμ]/g, ' micro '],
];

export function speakable(text) {
  let t = String(text ?? '').replace(/\r/g, '');
  if (!t.trim()) return '';
  t = t.replace(/μ/g, 'µ').replace(/_{2,}/g, ' blank ');
  t = t.replace(/(\d)\s?:\s?(\d)(?![\d:])/g, '$1 to $2');   // ratios (3:1), not times (10:30)
  t = t.replace(/\b(e\.g\.|eg\.)/gi, 'for example').replace(/\bi\.e\./gi, 'that is').replace(/\bvs\.?(?=\s)/gi, 'versus');
  t = units(t);
  // Chemistry, one word at a time
  const eq = /→|⇌/.test(t);
  t = t.replace(new RegExp(`[A-Za-z0-9()${SUBS}${SUPS}]+`, 'g'), w => {
    const whole = w.match(/^\(([^()]+)\)$/) && formula(w.slice(1, -1)); if (whole) return `(${whole})`;
    const f = formula(w); if (f) return f;
    // "(HCl", "NaOH)", "(NaCl)"
    for (const [a, b] of [[1, 0], [0, 1]]) {
      if ((a && w[0] !== '(') || (b && !w.endsWith(')'))) continue;
      const g = formula(w.slice(a, w.length - b)); if (g) return (a ? '(' : '') + g + (b ? ')' : '');
    }
    return w;
  });
  t = t.replace(/→/g, eq && /\+/.test(t) ? ' makes ' : ' goes to ');
  t = t.replace(/°(?=\s(angle|turn|rotation|bend))/g, ' degree').replace(/°\s?C\b/g, ' degrees Celsius').replace(/°\s?F\b/g, ' degrees Fahrenheit').replace(/°/g, ' degrees');
  // Powers: x², 10⁻³, x^2, 8^(2/3)
  t = t.replace(/([A-Za-z0-9)\]])\^\(([^()]*)\)/g, (m, b, p) => b + power(p)).replace(/([A-Za-z0-9)\]])\^([-−]?[A-Za-z0-9.]+)/g, (m, b, p) => b + power(p.replace('−', '-')));
  // Brackets that are part of a sum, before the powers after them become words
  t = t.replace(/\(([^()]{1,40})\)/g, (m, x, at, all) => {
    const sum = /[+\-−×÷/=√]|[²³]/.test(x) && /[\dA-Za-z]/.test(x) && !/[A-Za-z]{2,}/.test(x.replace(/\b(squared|cubed|to|the|power|of|minus|plus|over)\b/g, ''));
    const joined = /([A-Za-z0-9)]|[=+\-−×÷/√(]\s*)$/.test(all.slice(0, at)) || new RegExp(`^([A-Za-z0-9(/^${SUPS}]|\\s*[+−×÷/=])`).test(all.slice(at + m.length));
    return sum && (joined || !at) ? ` open bracket ${x} close bracket ` : m;
  });
  t = t.replace(new RegExp(`([A-Za-z0-9)\\]]|close bracket )([${SUPS}]+)`, 'g'), (m, b, p) => b.trim() + power(plain(p, SUP)));
  t = t.replace(new RegExp(`[${SUPS}]+`, 'g'), p => ` ${sayNum(plain(p, SUP))} `).replace(new RegExp(`[${SUBS}]+`, 'g'), p => ` ${sayNum(plain(p, SUB))} `);
  t = t.replace(/√\s?/g, ' the square root of ').replace(/∛\s?/g, ' the cube root of ');
  t = t.replace(/(\d)\s?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅛⅜⅝⅞])/g, (m, d, f) => `${d} and ${FRACTIONS[f]} `).replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅛⅜⅝⅞]/g, f => FRACTIONS[f] + ' ');
  // Fractions, but not dates like 12/11/2026
  t = t.replace(/\d+(?:\s?\/\s?\d+)+/g, m => m.split('/').length === 2 ? m.replace(/\s?\/\s?/, ' over ') : m.replace(/\s?\/\s?/g, '\u2215')).replace(/([A-Za-z0-9)])\s?\/\s?(?=the square root|open bracket|\d)/g, '$1 over ');
  // Minus, ranges and dashes
  t = t.replace(/(\d)\s?–\s?(?=[£\d])/g, '$1 to ').replace(/−/g, ' minus ').replace(/(^|[\s(=,])-(?=\d)/g, '$1minus ')
    .replace(/([\dA-Za-z)])\s-\s(?=\d)/g, '$1 minus ').replace(/\s[–—-]\s/g, ', ').replace(/[—]/g, ', ');
  t = t.replace(/\u2215/g, '/');
  SYMBOLS.forEach(([re, w]) => { t = t.replace(re, w); });
  t = t.replace(/(\d)\s?\*\s?(?=\d)/g, '$1 times ').replace(/\s?=\s?/g, ' equals ').replace(/(^|\s)\+\s?/g, '$1plus ').replace(/([\dA-Za-z)])\+(?=[\dA-Za-z(])/g, '$1 plus ')
    .replace(/(^|\s)<\s?(?=[\dA-Za-z])/g, '$1 is less than ').replace(/(^|\s)>\s?(?=[\dA-Za-z])/g, '$1 is greater than ');
  t = t.replace(/([A-Z]'?)\s?\|\s?(?=[A-Z])/g, '$1 given ').replace(/plus plus/g, 'plus, plus');
  t = t.replace(/[·•]/g, ', ').replace(/[*#|~`]/g, ' ');
  try { t = t.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ''); } catch (e) { /* older browser: leave them */ }
  return t.replace(/[ \t]+/g, ' ').replace(/ +([,.;:?!])/g, '$1').trim();
}

/* ── What a quiz question says ───────────────────────────── */
const LANGUAGES = /\b(french|spanish|german|italian|latin|greek|mandarin|chinese|japanese|korean|arabic|urdu|bengali|punjabi|gujarati|hindi|polish|portuguese|russian|turkish|welsh|irish|gaelic|dutch|hebrew|persian|farsi|mfl|modern (foreign )?languages?)\b/i;
const NOT_A_LANGUAGE = /histor|civili[sz]ation|cuisine|revolution/i;
// 'fr' or 'es' when the subject is French or Spanish (not both), else null
export function subjectLang(...names) {
  const all = names.map(n => String(n || '')).filter(n => !NOT_A_LANGUAGE.test(n)).join(' · ');
  const fr = /\bfrench\b|français/i.test(all), es = /\bspanish\b|español|castellano/i.test(all);
  return fr === es ? null : fr ? 'fr' : 'es';
}
// A language Listen can't read yet
export const otherLanguage = (...names) => !subjectLang(...names) && names.some(n => LANGUAGES.test(String(n || '')) && !NOT_A_LANGUAGE.test(String(n || '')));

const bare = s => { const t = String(s || '').toLowerCase().trim(); return /[\d=+×÷√²³]/.test(t) ? t : t.replace(/[\s.,'’‘"“”!?:;()\-–—…]/g, ''); };
// Should the choices be read? Not when hearing them is no help (which spelling is
// right?), and not pictures: their captions stay hidden until it's answered.
// French endings that sound the same: arrivé, arrivée, arrivés, arriver
const frenchSound = s => bareFr(s).replace(/(?:er|ez|ées|ée|és|é)(?= |$)/g, 'é').replace(/([a-zà-ÿ]{3,}?)(?:ent|es|e|s|t|x|d)(?= |$)/g, '$1');
const bareFr = s => String(s || '').toLowerCase().replace(/[^a-zà-ÿœ ]/g, '').trim();
export function readsChoices(q, { drawn = false, lang = null } = {}) {
  if (q?.type !== 'mcq' || drawn) return false;
  const ask = `${q.question || ''} ${q.instruction || ''}`;
  if (/\bspel(l|t|ling|lings|led)\b|\bmisspel/i.test(ask)) return false;
  if (lang && /\baccents?\b|\baccented\b/i.test(ask)) return false;
  if (lang === 'fr') { const f = (q.options || []).map(o => frenchSound(o.text)).filter(Boolean); if (new Set(f).size < f.length) return false; }
  const texts = (q.options || []).map(o => bare(o.text)).filter(Boolean);
  return new Set(texts).size === texts.length;   // the same words with different punctuation sound the same
}

/* ── The voice ───────────────────────────────────────────── */
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
export const canListen = () => !!synth && typeof window.SpeechSynthesisUtterance === 'function';
const SPEED_KEY = 'll_listen_speed';
export const SPEEDS = [['slow', 'Slower', 0.8], ['normal', 'Normal', 1], ['fast', 'Faster', 1.2]];
export function listenSpeed() { try { const v = localStorage.getItem(SPEED_KEY); return SPEEDS.some(s => s[0] === v) ? v : 'normal'; } catch (e) { return 'normal'; } }
export function setListenSpeed(v) { try { localStorage.setItem(SPEED_KEY, v); } catch (e) { /* private window */ } }

// Voices: only ones on the device. Britain, France or Spain always comes first, even if its
// voice is a basic one, because the accent is part of what's being learnt (FB-167, from Igor).
// A voice the student has chosen in Profile, Settings beats all of that. Kept per device.
const BASIC = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;   // Apple's robotic set
const JOKE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
const HOME = { en: 'GB', fr: 'FR', es: 'ES' }, LANG_NAME = { en: 'English', fr: 'French', es: 'Spanish' };
export const HOME_NAME = { en: 'British', fr: 'France', es: 'Spain' };
// Some Android browsers write spa-ESP or es_ES for es-ES
const THREE = { eng: 'en', fra: 'fr', fre: 'fr', spa: 'es', GBR: 'GB', USA: 'US', FRA: 'FR', CAN: 'CA', BEL: 'BE', CHE: 'CH', ESP: 'ES', MEX: 'MX', ARG: 'AR', COL: 'CO', AUS: 'AU', IRL: 'IE', IND: 'IN', ZAF: 'ZA' };
const codes = v => { const [l = '', ...r] = String(v.lang || '').split(/[-_]/), reg = (r.find(x => /^([a-z]{2,3}|\d{3})$/i.test(x)) || '').toUpperCase();
  return { l: THREE[l.toLowerCase()] || l.toLowerCase(), r: THREE[reg] || reg }; };
const basic = v => BASIC.test(v.name || '') || /eloquence/i.test(v.voiceURI || ''), joke = v => JOKE.test(v.name || '');
const isHome = (v, lang) => codes(v).r === HOME[lang];
const VOICE_KEY = 'll_listen_voices', idOf = v => `${v.name}|${v.lang}`;
function chosen() { try { return JSON.parse(localStorage.getItem(VOICE_KEY) || '{}') || {}; } catch (e) { return {}; } }
export function setListenVoice(lang, id) { try { const c = chosen(); if (id) c[lang] = id; else delete c[lang]; localStorage.setItem(VOICE_KEY, JSON.stringify(c)); } catch (e) { /* private window */ } }
// undefined: the list hasn't loaded. null: no voice for the language here that keeps the words on the device.
export function pickVoice(list = synth?.getVoices?.() || [], lang = 'en', want = chosen()[lang]) {
  if (!list.length) return undefined;
  const all = list.filter(v => v.localService && codes(v).l === lang), mine = want && all.find(v => idOf(v) === want);
  if (mine) return mine;
  // Safari marks every voice as the default, so leave out the basic and joke ones before looking at that
  const best = l => { for (const ok of [v => !basic(v) && !joke(v), v => !joke(v), () => true]) { const f = l.filter(ok); if (f.length) return f.find(v => v.default) || f[0]; } return null; };
  return best(all.filter(v => isHome(v, lang))) || best(all);
}
const REGION = { GB: 'British', US: 'American', '419': 'Latin America' };
function accentOf(v) {
  const { r } = codes(v);
  if (!r) return 'Other';
  if (REGION[r] && (codes(v).l === 'en' || r === '419')) return REGION[r];
  try { return new Intl.DisplayNames(['en-GB'], { type: 'region' }).of(r); } catch (e) { return r; }
}
// "Microsoft Helena - Spanish (Spain)" → "Helena"
const shortName = v => String(v.name || '').replace(/^Microsoft\s+/i, '').replace(/\s+Desktop\b/i, '').replace(/\s+[-–]\s+.*$/, '').replace(/\s*\(.*$/, '').trim() || 'Voice';
// The voices to choose from, our accent first: { auto: 'Spain, Mónica', chosen, groups: [[accent, [{ id, name }]]] }
export function voiceChoices(lang, list = synth?.getVoices?.() || []) {
  const seen = new Set(), by = new Map();
  const all = list.filter(v => v.localService && codes(v).l === lang && !joke(v) && !seen.has(idOf(v)) && seen.add(idOf(v)));
  all.sort((x, y) => isHome(y, lang) - isHome(x, lang) || accentOf(x).localeCompare(accentOf(y)) || basic(x) - basic(y));
  all.forEach(v => { const a = accentOf(v); if (!by.has(a)) by.set(a, []); by.get(a).push({ id: idOf(v), name: shortName(v) + (basic(v) ? ' (basic)' : '') }); });
  const auto = pickVoice(list, lang, null), want = chosen()[lang];
  return { loaded: list.length > 0, groups: [...by], home: all.some(v => isHome(v, lang)),
    auto: auto ? `${accentOf(auto)}, ${shortName(auto)}` : '', chosen: all.some(v => idOf(v) === want) ? want : '' };
}
export function onVoices(fn) { synth?.addEventListener?.('voiceschanged', fn); }

// How to add a voice, for the device being used
export function addVoiceSteps(lang) {
  const want = lang === 'en' ? 'English (United Kingdom)' : `${LANG_NAME[lang]} (${HOME_NAME[lang]})`, ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android/i.test(ua)) return `Open your device's Settings, then Accessibility, then Text-to-speech output. Tap the cog next to the preferred engine, then Install voice data, and choose ${want}. Names vary a little between phones. Then close and reopen your browser.`;
  if (/Windows/i.test(ua)) return `Open Settings, then Time and language, then Speech. Under Manage voices, press Add voices and choose ${want}. When it's finished, close and reopen your browser.`;
  if (/CrOS/i.test(ua)) return `Open Settings, then Accessibility, then Text-to-speech, and look for ${want}. Then close and reopen your browser.`;
  const apple = 'Then close and reopen your browser. Safari doesn\'t always offer voices you add, so if nothing changes, try another device.';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return `Open Settings, then Accessibility, then Read & Speak (Spoken Content on older versions), then Voices, and choose ${want}. ${apple}`;
  if (/Macintosh/i.test(ua)) return `Open System Settings, then Accessibility, then Read & Speak (Spoken Content on older versions). Open the voice menu, choose Manage Voices and add ${want}. ${apple}`;
  return `Look in your device's settings under speech or text to speech, and add ${want}. Then close and reopen your browser.`;
}
// A small card over the top of the page, so nothing underneath moves
function voiceNote(html, lang, done) {
  document.getElementById('ll-voice-note')?.remove(); addListenStyles();
  const n = document.createElement('div'); n.id = 'll-voice-note'; n.setAttribute('role', 'status');
  n.innerHTML = `<p>${html}</p><p class="how" hidden></p><div><button type="button" data-how aria-expanded="false">How to add one</button><button type="button" data-ok>OK</button></div>`;
  n.onclick = e => { e.stopPropagation();
    if (e.target.closest('[data-ok]')) { n.remove(); done?.(); }
    const h = e.target.closest('[data-how]'); if (h) { n.querySelector('.how').textContent = addVoiceSteps(lang); n.querySelector('.how').hidden = false; h.remove(); n.querySelector('[data-ok]').focus(); } };
  n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { n.remove(); done?.(); } };
  document.body.appendChild(n);
}
// French or Spanish in another accent, and not by choice: say so until they press OK, once a page
const told = new Set();
function accentNote(lang, voice) {
  if (lang === 'en' || isHome(voice, lang) || chosen()[lang] === idOf(voice) || told.has(lang)) return;
  told.add(lang);
  const key = `ll_listen_accent_${lang}`;
  try { if (localStorage.getItem(key)) return; } catch (e) { /* private window */ }
  const latin = lang === 'es' && codes(voice).r, from = accentOf(voice);
  const what = latin ? 'This is a Latin American voice' : from === 'Other' ? `This ${LANG_NAME[lang]} voice may not have an accent from ${HOME_NAME[lang]}` : `This ${LANG_NAME[lang]} voice is from ${from}`;
  voiceNote(`<strong>${what}.</strong> This device doesn't have one from ${HOME_NAME[lang]}. It's fine to carry on with this one, or you can add one.`, lang,
    () => { try { localStorage.setItem(key, '1'); } catch (e) { /* private window */ } });
}
function voicesReady() {
  if ((synth.getVoices() || []).length) return Promise.resolve();
  return new Promise(done => {
    let t; const go = () => { clearTimeout(t); synth.removeEventListener?.('voiceschanged', go); done(); };
    synth.addEventListener?.('voiceschanged', go); t = setTimeout(go, 1200);
  });
}

// Long text in short pieces: some browsers stop part-way through a long one
export function pieces(text, max = 220) {
  const out = [];
  const lines = String(text).replace(/([.!?;]["'”’)]*)\s+/g, '$1\n').replace(/\b(Dr|Mr|Mrs|Ms|St|Prof|No|Fig)\.\n/g, '$1. ').split(/\n+/);
  for (let rest of lines) {
    rest = rest.trim();
    while (rest.length > max) {
      let cut = rest.lastIndexOf(',', max);
      if (cut < 60) cut = rest.lastIndexOf(' ', max);
      if (cut < 1) cut = max;
      out.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim();
    }
    out.push(rest);
  }
  return out.filter(t => /[A-Za-z0-9À-ÿ]/.test(t));
}

let run = 0, playing = null, keep = [];   // keep: some browsers drop an utterance nobody holds
const FACE = { play: ['volume-2', 'Listen'], stop: ['square', 'Stop'] };
function face(btn, on) {
  if (!btn) return;
  const [icon, word] = on ? FACE.stop : FACE.play;
  btn.innerHTML = `<i data-icon="${icon}"></i> <span>${word}</span>`;
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-label', on ? 'Stop reading' : (btn.dataset.say || 'Listen'));
}
const unmark = () => document.querySelectorAll('.ll-reading').forEach(el => el.classList.remove('ll-reading'));

export function stopListening() {
  run++;
  if (!canListen()) return;
  if (playing) { face(playing.btn, false); playing = null; }
  unmark(); keep = [];
  if (synth.speaking || synth.pending) synth.cancel();
}
export const isListening = () => !!playing;

// French and Spanish: fetched the first time a language subject is opened
let langMod = null;
export async function readyLang(lang) {
  if (lang && !langMod) { try { langMod = await import('./listen-lang.js?v=20261230g'); } catch (e) { console.warn('Listen languages', e); } }
}
// Words for a French or Spanish voice: it says its own numbers, so only tidy up
const speakableIn = t => { let s = String(t).replace(/\s*→\s*|\s*\/\s*(?=\D)|\s[–—-]\s/g, ', ').replace(/[«»“”"()[\]*#|~`]/g, ' ').replace(/(^|\s)-(?=[A-Za-zÀ-ÿ])/g, '$1');
  try { s = s.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ''); } catch (e) { /* older browser */ }
  return s.replace(/\s+/g, ' ').trim(); };
// What to say, in order, and in which language
export function script(parts, lang) {
  // only: words that are all in one language, such as the samples in Settings
  if (parts[0]?.only) return parts.flatMap(p => pieces(p.only === 'en' ? speakable(p.text) : speakableIn(p.text)).map(text => ({ text, el: p.el, lang: p.only })));
  if (!lang) return parts.flatMap(p => pieces(speakable(`${p.pre ? p.pre + ' ' : ''}${p.text}`)).map(text => ({ text, el: p.el, lang: 'en' })));
  const groups = {};
  parts.forEach(p => { if (p.group) (groups[p.group] = groups[p.group] || []).push(p.text); });
  for (const g in groups) groups[g] = langMod.lean(groups[g], lang);
  return parts.flatMap(p => [
    ...(p.pre ? [{ text: p.pre, el: p.el, lang: 'en' }] : []),
    ...langMod.split(p.text, lang, { bias: p.like ? langMod.lean(p.like, lang) : groups[p.group] ?? 0 })
      .flatMap(s => pieces(s.lang === 'en' ? speakable(s.text) : speakableIn(s.text)).map(text => ({ text, el: p.el, lang: s.lang }))),
  ]);
}

// parts: [{ text, el, pre, group, like }]. el is lit up while its words are read. pre is
// always English ("A:"). group: texts that go together, such as the choices. like: others
// of the same kind that aren't being read, such as that side of the whole set of cards.
export async function listen(parts, { btn = null, onPart = null, quiet = false, onProblem = null, lang = null } = {}) {
  if (!canListen()) return false;
  const busy = synth.speaking || synth.pending;
  stopListening();
  const me = ++run;
  if (lang && !langMod) { await readyLang(lang); if (me !== run) return false; if (!langMod) { if (!quiet) onProblem?.("Couldn't read that aloud just now. Try again in a moment."); return false; } }
  const queue = script(parts, lang);
  if (!queue.length) return false;
  playing = { btn }; face(btn, true);
  const problem = msg => { if (me !== run) return; stopListening(); if (!quiet && msg) onProblem?.(msg); };
  if (!(synth.getVoices() || []).length) { await voicesReady(); if (me !== run) return false; }
  const voices = {};
  for (const l of new Set(queue.map(x => x.lang))) {
    voices[l] = pickVoice(undefined, l);
    if (!voices[l]) { const n = LANG_NAME[l], m = `This device doesn't have ${n === 'English' ? 'an' : 'a'} ${n} voice to read with.`; problem(''); if (!quiet) voiceNote(`<strong>${m}</strong>`, l); return false; }
  }
  for (const l in voices) accentNote(l, voices[l]);
  const rate = (SPEEDS.find(s => s[0] === listenSpeed()) || SPEEDS[1])[2];
  let i = 0, started = false;
  const next = () => {
    if (me !== run) return;
    if (i >= queue.length) { stopListening(); return; }
    const { text, el, lang: l } = queue[i++], voice = voices[l];
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = rate;
    u.onstart = () => { if (me !== run) return; started = true; unmark(); el?.classList.add('ll-reading'); onPart?.(); };
    u.onend = () => { if (me === run) { onPart?.(); next(); } };
    u.onerror = e => {
      if (me !== run || e.error === 'canceled' || e.error === 'interrupted') return;
      // Reading on its own can be refused until the page has been tapped: stay quiet about it
      problem(e.error === 'not-allowed' ? 'Tap Listen again to start.' : "Couldn't read that aloud just now. Try again in a moment.");
    };
    keep = [u];
    synth.speak(u);
  };
  if (synth.paused) synth.resume();
  // Straight after a stop, some browsers swallow the next words: give them a moment
  if (busy) setTimeout(next, 90); else next();
  // Nothing after a few seconds: don't leave the button stuck on Stop
  setTimeout(() => { if (me === run && !started && !synth.speaking) problem("Couldn't read that aloud just now. Try again in a moment."); }, 5000);
  return true;
}

// iPhones only let a page speak by itself once it has spoken during a tap.
// Called when questions are read automatically: the first tap says nothing, silently.
export function readyToRead() {
  if (!canListen()) return;
  document.addEventListener('click', () => {
    if (playing || synth.speaking) return;
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u);
  }, { once: true, capture: true });
}

/* ── Buttons ─────────────────────────────────────────────── */
export const listenBtn = (id, say = 'Listen', cls = '') =>
  `<button type="button" class="ll-listen${cls ? ' ' + cls : ''}"${id ? ` id="${id}"` : ''} data-say="${say}" aria-label="${say}"><i data-icon="volume-2"></i> <span>Listen</span></button>`;
// getParts runs on each tap, so it always reads what's on the screen now
export function wireListen(btn, getParts, opts = {}) {
  if (!btn) return;
  if (!canListen()) { btn.hidden = true; return; }
  btn.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    if (playing?.btn === btn) { stopListening(); return; }
    listen(getParts(), { ...opts, btn, lang: typeof opts.lang === 'function' ? opts.lang() : opts.lang });
  };
}
// The words in some elements, skipping anything hidden, buttons and small print
export function partsOf(root, selector) {
  return [...(root?.querySelectorAll(selector) || [])].filter(el => !el.hidden && el.offsetParent !== null)
    .map(el => { const c = el.cloneNode(true); c.querySelectorAll('button, svg, [hidden], .hn').forEach(x => x.remove());
      c.querySelectorAll('.ht, .ans-label, .ans-qnum, .fc-context, strong, h3, li, p').forEach(x => x.append('. '));
      return { el, text: c.textContent.replace(/([:?!.])\s*\.\s/g, '$1 ').replace(/\s+/g, ' ') }; })
    .filter(p => p.text.trim());
}

export const LISTEN_CSS = `
  .ll-listen { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; min-height: 34px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface);
    color: var(--color-text-muted); font-family: var(--font-ui); font-size: 0.82rem; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .ll-listen:hover, .ll-listen:focus-visible, .ll-listen.on { border-color: var(--color-primary); color: var(--color-primary); }
  .ll-listen.on { background: var(--color-primary-glow); }
  .ll-listen[hidden] { display: none; }
  .ll-reading { background: var(--color-primary-glow) !important; box-shadow: 0 0 0 4px var(--color-primary-glow); border-radius: 6px; }
  #ll-voice-note { position: fixed; z-index: 9990; top: calc(env(safe-area-inset-top, 0px) + 12px); left: 50%; transform: translateX(-50%); width: min(440px, calc(100vw - 24px)); box-sizing: border-box; max-height: 80vh; overflow: auto;
    padding: 14px 16px; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-primary); border-radius: 14px; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22); font-family: var(--font-ui); font-size: 0.9rem; line-height: 1.5; text-align: left; }
  #ll-voice-note p { margin: 0 0 10px; }
  #ll-voice-note div { display: flex; gap: 8px; justify-content: flex-end; }
  #ll-voice-note button { min-height: 38px; padding: 6px 14px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); font: inherit; font-weight: 700; cursor: pointer; }
  #ll-voice-note [data-ok] { border-color: var(--color-primary); color: var(--color-primary); }
  .option-btn.ll-reading, .match-item.ll-reading { box-shadow: 0 0 0 2px var(--color-primary); border-radius: var(--radius-card); }
`;
export function addListenStyles() {
  if (document.getElementById('ll-listen-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="ll-listen-css">${LISTEN_CSS}</style>`);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopListening);
}
