/* ── Fading words: the working parts (no page needed, so they can be tested) ──
   Words in a short text fade out a few at a time until the student can say or
   type the whole thing. Nothing here uses AI. */
import { editDistance, slipsAllowed } from './spelling.js?v=20261230f';
import { sameMeaning } from './same-words.js?v=20261230f';

export const MIN_WORDS = 3;        // shorter than this is an ordinary flashcard
export const PART_WORDS = 32;      // longer texts are learnt a part at a time
export const MAX_CHARS = 1500;

export const ORDERS = [
  ['small', 'Small words first', 'Words like "the" and "of" go first. The easier way in.'],
  ['big', 'Big words first', 'The key words go first. Harder, but great for key terms.'],
  ['mix', 'A mix', 'Any word can go.'],
];

// Little words in English, French and Spanish: joining words, not what the text is about.
// "not", "never", "no", "only", "all" and the like are left out on purpose: they carry the meaning.
const SMALL = {
  en: 'a an the and or but so as at by for from in into of on onto off out over to up with than that this these those it its is are was were be been being am do does did has have had he she they we you i his her their our your my me him them us who whom which what when where while if then there here can could may might will would shall should also such about through',
  fr: "le la les l un une des du de d au aux à a et ou où mais donc or car en dans sur sous par pour avec chez vers ce cet cette ces c ça se s sa son ses leur leurs mon ma mes ton ta tes notre nos votre vos je j tu il elle on nous vous ils elles me m te t y qui que qu dont est sont était été être ai as ont avait avoir si lui",
  es: 'el la los las lo un una unos unas de del al a y e o u pero en con por para sobre entre desde hasta se su sus mi mis tu tus nuestro nuestra yo él ella nosotros ellos ellas me te nos le les que quien cual cuyo donde cuando como si es son era fue ser está están ha han había hay',
};
const sets = {};
const small = lang => sets[lang] || (sets[lang] = new Set([...SMALL.en.split(' '), ...(SMALL[lang] || '').split(' ')].filter(Boolean)));

const bare = s => String(s || '').toLowerCase().normalize('NFC').replace(/[‘’]/g, "'").replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}'%°£$€]+/gu, '').replace(/^'+|'+$/g, '');
const flat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* The text as tokens: { pre, word, post, br }. pre and post are punctuation, which always
   stays; word is '' for things like "=" or "→", which stay too. br: a new line follows. */
export function tokens(text) {
  const out = [];
  String(text || '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean).forEach((line, li, all) => {
    // A dash with no spaces joins two words ("night—and"): let each go separately
    line.replace(/([\p{L}\p{N}])([—–])(?=\p{L})/gu, '$1$2 ').split(/\s+/).forEach(t => {
      const m = t.match(/^([^\p{L}\p{N}£$€]*)([\s\S]*?)([^\p{L}\p{N}%°]*)$/u);
      const word = m && /[\p{L}\p{N}]/u.test(m[2]) ? m[2] : '';
      out.push(word ? { pre: m[1], word, post: m[3], br: false } : { pre: t, word: '', post: '', br: false });
    });
    if (li < all.length - 1) out[out.length - 1].br = true;
  });
  return out;
}
export const wordCount = text => tokens(text).filter(t => t.word).length;
export const canFade = text => String(text || '').length <= MAX_CHARS && wordCount(text) >= MIN_WORDS;

/* Long texts in parts of about PART_WORDS words, broken at the ends of lines or sentences,
   then at commas if a sentence is very long. Returns lists of tokens. */
export function parts(text) {
  const all = tokens(text), n = l => l.filter(t => t.word).length;
  if (n(all) <= PART_WORDS + 8) return [all];
  const cut = (list, ends) => { const out = [[]]; list.forEach(t => { out[out.length - 1].push(t); if (ends(t)) out.push([]); }); return out.filter(x => x.length); };
  const bits = cut(all, t => t.br || /[.!?;:]["”’')\]]*$/.test(t.word ? t.post : t.pre))
    .flatMap(b => n(b) > PART_WORDS + 8 ? cut(b, t => /,/.test(t.post)) : [b])
    .flatMap(b => { if (n(b) <= PART_WORDS + 8) return [b]; const o = []; for (let i = 0; i < b.length; i += PART_WORDS) o.push(b.slice(i, i + PART_WORDS)); return o; });
  const out = [];
  bits.forEach(b => { const last = out[out.length - 1]; if (last && n(last) + n(b) <= PART_WORDS) last.push(...b); else out.push([...b]); });
  // A scrap at the end joins the part before it
  if (out.length > 1 && n(out[out.length - 1]) < 5) { const tail = out.pop(); out[out.length - 1].push(...tail); }
  return out;
}

/* The order words go in: a list of positions in the token list. */
export function fadeOrder(list, how = 'small', lang = null, rand = Math.random) {
  const at = list.map((t, i) => i).filter(i => list[i].word);
  const isSmall = i => small(lang).has(bare(list[i].word));
  const shuffled = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (how === 'mix') return shuffled(at);
  const little = shuffled(at.filter(isSmall));
  // Roughly by length, with a little luck so it isn't the same every time
  const key = new Map(at.map(i => [i, bare(list[i].word).length + rand() * 2]));
  const large = at.filter(i => !isSmall(i)).sort((a, b) => key.get(a) - key.get(b));
  return how === 'big' ? [...large.reverse(), ...little] : [...little, ...large];
}

/* The steps: how many words are hidden in each. 'letters' shows first letters only.
   Always starts with everything showing and ends with nothing. */
export function steps(n) {
  const out = [{ hide: 0 }];
  [0.25, 0.5, 0.75].forEach(f => { const h = Math.round(n * f); if (h > out[out.length - 1].hide && h < n) out.push({ hide: h }); });
  if (n >= 5) out.push({ hide: n, letters: true });
  out.push({ hide: n });
  return out;
}
export const firstLetter = word => (String(word).match(/[£$€]?[\p{L}\p{N}]/u) || [''])[0];

/* What they typed against the text, word by word and in order.
   Returns { marks: per token 'right' | 'close' | 'same' | 'missed' | null, right, total, extra, used }.
   same (only with meaning: true): another word that means the same. It counts, and used says
   which word they put, by position. Quotes need the exact words, so they leave it off.
   Capitals and punctuation don't matter. close = right word, small spelling or accent slip
   (it counts). Numbers must be exact. */
export function compare(list, typed, { meaning = false } = {}) {
  const want = list.map((t, i) => ({ i, w: bare(t.word) })).filter(x => x.w);
  const got = tokens(typed).map(t => bare(t.word)).filter(Boolean);
  const score = (a, b) => {
    if (a === b) return 3;
    if (/\d/.test(a + b)) return 0;
    if (flat(a) === flat(b) || a.replace(/'/g, '') === b.replace(/'/g, '')) return 2;
    // A little word is never a slip for another ("form" for "from" would be, but "on" isn't "in")
    const s = slipsAllowed(Math.min(a.length, b.length));
    if (s && editDistance(flat(a), flat(b)) <= s && a[0] === b[0]) return 2;
    return meaning && sameMeaning(a, b) ? 1 : 0;
  };
  const m = want.length, n = got.length;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) {
    const s = score(want[i].w, got[j]);
    d[i][j] = Math.max(d[i + 1][j], d[i][j + 1], s ? s + 10 + d[i + 1][j + 1] : 0);
  }
  const marks = list.map(() => null); want.forEach(x => { marks[x.i] = 'missed'; });
  const used = {}; let i = 0, j = 0, right = 0;
  while (i < m && j < n) {
    const s = score(want[i].w, got[j]);
    if (s && d[i][j] === s + 10 + d[i + 1][j + 1]) { marks[want[i].i] = s === 3 ? 'right' : s === 2 ? 'close' : 'same'; if (s === 1) used[want[i].i] = got[j]; right++; i++; j++; }
    else if (d[i][j] === d[i + 1][j]) i++; else j++;
  }
  return { marks, right, total: m, extra: n - right, used };
}
