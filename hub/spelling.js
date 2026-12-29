/* ── Spelling: mark like a teacher would ──────────────────────
   Exam boards accept a misspelt word when it's recognisable and the
   meaning is clear ("vicer" for vicar), unless the slip makes it a
   different word, or spelling is the point (languages, spelling tests).

   Each subject has a spelling setting:
     'relaxed' (default) — near-misses count, with a gentle spelling note
     'strict'            — the answer must be spelt correctly
   Language subjects default to strict. */

const LANGUAGE_RE = /\b(french|spanish|german|italian|latin|greek|mandarin|chinese|japanese|korean|arabic|urdu|bengali|punjabi|gujarati|hindi|polish|portuguese|russian|turkish|welsh|irish|gaelic|dutch|hebrew|persian|farsi|mfl|modern (foreign )?languages?|spelling|spellings|vocab(ulary)?)\b/i;

export const isLanguageSubject = (name = '') => LANGUAGE_RE.test(String(name));

// The subject's setting, or the default for its name
export function spellingMode(subject = {}) {
  if (subject.spelling === 'strict' || subject.spelling === 'relaxed') return subject.spelling;
  return isLanguageSubject(subject.name) ? 'strict' : 'relaxed';
}

const stripAccents = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// Lower case, single spaces, no quotes or full stop at the end
export function normaliseAnswer(s = '', { accents = true } = {}) {
  let t = String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')   // no œ key on most keyboards
    .replace(/\s+/g, ' ').trim()
    .replace(/^["']+|["']+$/g, '').replace(/[.!?,;:]+$/, '').trim();
  if (!accents) t = stripAccents(t);
  return t;
}

// Letters out, counting a swapped pair of letters as one slip
export function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;   // never close enough, skip the work
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

// How many slips a word of this length can have: none for very short words
export const slipsAllowed = len => (len <= 3 ? 0 : len <= 7 ? 1 : 2);

const digits = s => (s.match(/\d+/g) || []).join(' ');

/* Check a typed answer.
   answers: the right answer and accepted alternatives
   sentence: the question with its gap, so words printed beside it can be repeated
   lang:    'fr' or 'es' (accentLang), to forgive an accent when it isn't the point
   isRealWord: only where small slips are forgiven in French and Spanish (forgivesSlips)
   others:  answers to other questions nearby (so "affect" isn't taken for "effect")
   Returns { correct, nearMiss, accent, answer } — answer is the spelling to show. */
export function checkTyped(typed, answers = [], opts = {}) {
  const first = checkOne(typed, answers, opts);
  if (first.correct || !opts.sentence) return first;
  // "los nietos" for "… is los _____.": words already printed beside the gap don't count against them
  for (const t of withoutPrinted(typed, opts.sentence)) {
    const c = checkOne(t, answers, opts);
    if (c.correct) return c;
  }
  return first;
}

// What's left of an answer once words printed right beside the gap are taken off it
export function withoutPrinted(typed, sentence) {
  const m = String(sentence || '').split(/_{2,}/);
  if (m.length !== 2) return [];
  const flat = s => normaliseAnswer(s).normalize('NFC');
  const t = flat(typed), out = [];
  const before = m[0].toLowerCase().replace(/[‘’]/g, "'").match(/[^\s"“”«»(),;:.!?¡¿]+/g) || [];
  // Only what follows directly: not the next sentence, nor a note in brackets
  const after = (m[1].toLowerCase().replace(/[‘’]/g, "'").match(/^[^"“”«»(),;:.!?¡¿]*/) || [''])[0].trim().split(/\s+/).filter(Boolean);
  const starts = [''], ends = [''];
  for (let n = 1; n <= Math.min(5, before.length); n++) starts.push(before.slice(-n).join(' '));
  for (let n = 1; n <= Math.min(5, after.length); n++) ends.push(after.slice(0, n).join(' '));
  for (const a of starts) for (const b of ends) {
    if (!a && !b) continue;
    const pre = a && !a.endsWith("'") ? a + ' ' : a, post = b ? ' ' + b : '';
    if (t.length > pre.length + post.length && t.startsWith(pre) && t.endsWith(post)) out.push(t.slice(pre.length, t.length - post.length).trim());
  }
  return [...new Set(out)].filter(Boolean);
}

/* Accents in French and Spanish: a missing or wrong accent still counts, with
   "Watch the accent", unless the accent is the point:
   - the question is about verb forms, spelling or accents
   - without it, it's a different word (si and sí, ou and où, esta and está)
   - it's the stressed last vowel of a verb form or participle (habló, passé)
   ñ is a letter of its own, so it always has to be there. */
const ACCENT_POINT = /accent|spel(l|t)|subjunctive|preterite|imperfect|conditional|future|futur\b|perfect|tense|participle|gerund|conjugat|infinitive|command|imperative|(form|forms) of|verb form|correct form|\bform\b|subjonctif|imparfait|conditionnel|passé composé/i;
const TWINS = new Set('si tu el mi te se de mas aun solo este ese esta estas que quien cual como cuando donde papa ou a la du sur mur cru des pres tache peche cote jeune notre votre foret'.split(' '));
const keepN = s => s.normalize('NFC').replace(/ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'ñ');
export function accentLang(name = '') {
  const fr = /\bfrench\b|français/i.test(name), es = /\bspanish\b|español/i.test(name);
  return fr === es ? '' : fr ? 'fr' : 'es';
}
function accentSlip(typed, answer, { lang = '', sentence = '', others = [] }) {
  if (!lang || ACCENT_POINT.test(sentence)) return false;
  const t = normaliseAnswer(typed).normalize('NFC'), a = normaliseAnswer(answer).normalize('NFC');
  if (t === a || keepN(t) !== keepN(a)) return false;
  const tw = t.split(/\s+/), aw = a.split(/\s+/);
  for (let i = 0; i < aw.length; i++) {
    if (tw[i] === aw[i]) continue;
    if (TWINS.has(keepN(aw[i]))) return false;
    if (lang === 'es' && /[áéíóú]$/.test(aw[i])) return false;
    if (lang === 'fr' && /é(e?s?)$/.test(aw[i]) && !/[a-zà-ÿ]{3,}té$/.test(aw[i])) return false;
  }
  return !others.some(o => normaliseAnswer(String(o || '')).normalize('NFC') === t);
}

/* Small spelling slips in French and Spanish, Edexcel only. Its mark schemes let a
   misspelling go if it isn't grammatical, isn't ambiguous and isn't in the wrong
   language; AQA's don't, so other boards stay exact. A slip counts when:
   - the question isn't about verb forms, spelling or accents
   - one letter is out (two in words of 9 or more), and the ending is right
   - what was typed isn't a real French, Spanish or English word (isRealWord) */
export const forgivesSlips = (board = '', lang = '') => !!lang && /edexcel|pearson/i.test(board);
function smallSlip(typed, answer, { lang, sentence = '', others = [], isRealWord }) {
  if (!isRealWord || !lang || ACCENT_POINT.test(sentence)) return false;
  const tw = keepN(normaliseAnswer(typed)).split(/\s+/), aw = keepN(normaliseAnswer(answer)).split(/\s+/);
  if (tw.length !== aw.length) return false;
  let slips = 0;
  for (let i = 0; i < aw.length; i++) {
    const t = tw[i], a = aw[i];
    if (t === a) continue;
    if (a.length < 5 || /\d/.test(t + a) || t.slice(-2) !== a.slice(-2)) return false;
    if (editDistance(t, a) > (a.length >= 9 ? 2 : 1) || isRealWord(t, lang)) return false;
    if (++slips > 1) return false;
  }
  if (!slips) return false;
  const flat = tw.join(' '), right = aw.join(' ');
  return !others.map(o => keepN(normaliseAnswer(String(o || '')))).some(o => o && o !== right && editDistance(flat, o) <= editDistance(flat, right));
}

function checkOne(typed, answers = [], { mode = 'relaxed', others = [], lang = '', sentence = '', isRealWord = null } = {}) {
  const strict = mode === 'strict';
  const list = answers.filter(a => a != null && String(a).trim() !== '').map(String);
  const t = normaliseAnswer(typed);
  if (!t || !list.length) return { correct: false, nearMiss: false, answer: list[0] || '' };

  // Exactly right (ignoring capitals, spaces and a full stop)
  const exact = list.find(a => normaliseAnswer(a) === t);
  if (exact) {
    // Listed without its accent: right, with a reminder of the accent
    const full = lang && list.find(a => normaliseAnswer(a).normalize('NFC') !== t.normalize('NFC') && normaliseAnswer(a, { accents: false }) === t);
    return full ? { correct: true, nearMiss: true, accent: true, answer: full } : { correct: true, nearMiss: false, answer: exact };
  }
  if (strict) {
    const slip = list.find(a => accentSlip(typed, a, { lang, sentence, others }));
    if (slip) return { correct: true, nearMiss: true, accent: true, answer: slip };
    const near = list.find(a => smallSlip(typed, a, { lang, sentence, others, isRealWord }));
    return near ? { correct: true, nearMiss: true, answer: near } : { correct: false, nearMiss: false, answer: list[0] };
  }

  // Right apart from accents: fine outside languages
  const tPlain = normaliseAnswer(typed, { accents: false });
  const noAccent = list.find(a => normaliseAnswer(a, { accents: false }) === tPlain);
  if (noAccent) return { correct: true, nearMiss: false, answer: noAccent };

  // A small slip: close to a right answer, numbers exactly right, and not
  // closer (or as close) to a different answer from the same set
  let best = null;
  for (const a of list) {
    const n = normaliseAnswer(a, { accents: false });
    if (digits(n) !== digits(tPlain)) continue;
    const dist = editDistance(tPlain, n);
    if (dist <= slipsAllowed(n.length) && (!best || dist < best.dist)) best = { a, dist };
  }
  if (!best) return { correct: false, nearMiss: false, answer: list[0] };
  const rightSet = new Set(list.map(a => normaliseAnswer(a, { accents: false })));
  const clash = others.map(o => normaliseAnswer(String(o || ''), { accents: false }))
    .filter(o => o && !rightSet.has(o))
    .some(o => o === tPlain || editDistance(tPlain, o) <= best.dist);
  if (clash) return { correct: false, nearMiss: false, answer: list[0] };
  return { correct: true, nearMiss: true, answer: best.a };
}

// Words for the marking prompt, so the AI marks spelling like an examiner
export function markingSpellingRules(mode = 'relaxed', lang = '', board = '') {
  if (mode === 'strict' && forgivesSlips(board, lang)) {
    return `Mark spelling the way Edexcel does in languages: a small misspelling or a wrong accent does not lose a mark if the word is still clear, isn't another word and isn't the English spelling. Verb endings and agreement must be right, and are never treated as spelling slips. If the question tests a verb form, spelling or accents, it must be exact. Give the correct spelling in your feedback.`;
  }
  if (mode === 'strict') {
    return `${lang ? 'A missing or wrong accent alone does not lose a mark, unless the question is testing verb forms or accents, or it makes a different word: credit it and give the right accent in your feedback. ' : ''}Spelling counts in this subject: a misspelt key word or answer is not credited, though you can still credit other correct points. If the answer has spelling mistakes, name the correct spellings in your feedback.`;
  }
  return `Mark spelling the way a GCSE or A level examiner would: do not take marks off for spelling, punctuation or grammar. Credit a misspelt word when it is recognisable and the meaning is clear (for example "vicer" for "vicar", "photosynthisis" for "photosynthesis"). Only refuse credit when the misspelling turns it into a different subject word or makes the meaning unclear (for example "mitosis" written where "meiosis" is needed). If you credited a misspelt word, end your feedback with one short, friendly note giving the correct spelling, e.g. "Watch the spelling: vicar."`;
}
