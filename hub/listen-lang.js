// ============================================================
// LOBE LIMPET: Listen in French and Spanish (FB-159)
// Questions mix languages mid-sentence, usually with nothing to mark the
// switch: "What does la vivienda mean?". split() finds which words are
// French or Spanish, so each stretch is read by the right voice.
//
// Every word gets a score (listen-words.js), then the cheapest way of
// switching between the two languages wins: switching costs less at a
// quote mark, bracket or comma, so single stray words rarely flip it.
// Loaded only for language subjects.
// ============================================================
import * as WORDS from './listen-words.js?v=20261229k';

const tables = {};
function table(lang) {
  if (tables[lang]) return tables[lang];
  const open = o => { const m = new Map(); for (const [s, ks] of Object.entries(o)) for (const k of ks.split(' ')) m.set(k, s / 10); return m; };
  return (tables[lang] = { g: open(WORDS[lang].g), w: open(WORDS[lang].w) });
}
const CLAMP = 3;
// Plus: French or Spanish. Minus: English
export function wordScore(word, lang, starts = false) {
  const { g, w } = table(lang);
  const lower = word.toLowerCase().replace(/[’‘]/g, "'");
  // Everyday words that only one of the two uses ("and", "mean", "avec") are as good as certain
  if (/^[A-ZÀ-Ý]{2,}$/.test(word)) return 0;   // CDD, PSOE, AI: go with the words round it
  // laïcité, télétravail, étudier: accents settle it, unless it looks like a name
  if (/[àâæçèéêëîïôœùûÿáíóúñ]/.test(lower) && (starts || !/^[A-ZÀ-Ý]/.test(word)) && !(w.get(lower) < 1)) return 4.6;
  if (w.has(lower)) { const v = w.get(lower); return Math.abs(v) >= 1.9 ? v * 1.8 : v; }
  // l'opéra, qu'il, d'accord
  const el = lang === 'fr' && lower.match(/^(l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu)'(.*)$/);
  if (el) return 3.5;
  let s = /[àâäæçèéêëîïôœùûüÿáíóúñ]/.test(lower) ? 1.2 : 0;
  const t = `^${lower}$`;
  for (let i = 0; i < t.length - 2; i++) s += g.get(t.slice(i, i + 3)) || 0;
  s = Math.max(-CLAMP, Math.min(CLAMP, s));
  // An unknown word with a capital is probably a name: go with the words round it
  return /^[A-ZÀ-Ý]/.test(word) && !starts ? s * 0.35 : s;
}

const TOKEN = /_{2,}|[A-Za-zÀ-ÖØ-öø-ÿŒœ]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿŒœ]+)*(?:['’](?=_))?|[^A-Za-zÀ-ÖØ-öø-ÿŒœ_]+|_/g;
// How French or Spanish a group (a column, a set of choices, one side of a set of cards)
// is overall. Used to lean single words that could be either: "pan", "ser", "plus".
export function lean(texts, lang) {
  let s = 0, n = 0;
  for (const t of texts) for (const w of String(t || '').match(/[A-Za-zÀ-ÖØ-öø-ÿŒœ'’]+/g) || []) { s += wordScore(w, lang); n++; }
  return n ? Math.max(-1.2, Math.min(1.2, (s / n) * 1.2)) : 0;
}

// → [{ text, lang }] in order; lang is 'en' or the subject's language
export function split(text, lang, { bias = 0 } = {}) {
  const toks = [];
  for (const m of String(text || '').matchAll(TOKEN)) {
    const s = m[0], word = /[A-Za-zÀ-ÖØ-öø-ÿŒœ]/.test(s);
    if (/^_{2,}$/.test(s)) toks.push({ s, gap: true });
    else toks.push({ s, word, score: word ? wordScore(s, lang, !toks.length || /[.!?:«“"(¿¡]\s*$|\s['‘]$/.test(toks[toks.length - 1].s)) + bias : 0 });
  }
  // Cost of being English (0) or the other language (1) at each token
  let a = bias > 0 ? 0.5 : 0, b = bias > 0 ? 0 : 0.8;
  const back = [];
  let inGuillemets = false, sw = 0;   // start: switching is free
  for (const t of toks) {
    if (!t.word && !t.gap) {
      if (/«/.test(t.s)) inGuillemets = true;
      if (/»/.test(t.s)) inGuillemets = false;
      sw = /[«»“”"¿¡]|\s['‘]|['’](\s|[,.)?]|$)|^['‘]$/.test(t.s) ? 0.4 : /[():;=→?!]|\n|\.\s/.test(t.s) ? 0.9 : /[,–—/…]/.test(t.s) ? 1.5 : 2.1;
      back.push(null); continue;
    }
    const sc = t.gap ? 0 : t.score + (inGuillemets ? 2.5 : 0);
    const fromA = Math.min(a, b + sw), fromB = Math.min(b, a + sw);
    back.push([a <= b + sw ? 0 : 1, b <= a + sw ? 1 : 0]);
    a = fromA + Math.max(0, sc); b = fromB + Math.max(0, -sc);
    sw = 2.1;
  }
  let st = b < a ? 1 : 0;
  for (let i = toks.length - 1; i >= 0; i--) { if (!back[i]) continue; toks[i].st = st; st = back[i][st]; }
  const out = [];
  const add = (s, l) => { const last = out[out.length - 1]; if (last && last.lang === l) last.text += s; else out.push({ text: s, lang: l }); };
  let hold = '';
  for (const t of toks) {
    if (t.st === undefined && !t.gap) { hold += t.s; continue; }   // spaces and punctuation go with what's before, openings with what's next
    if (t.gap) { if (out.length) out[out.length - 1].text += hold; else if (hold.trim()) add(hold, 'en'); hold = ''; add(' ' + t.s + ' ', 'en'); continue; }
    const l = t.st ? lang : 'en', last = out[out.length - 1];
    if (last && last.lang === l) last.text += hold + t.s;
    else { const cut = hold.search(/[«“"(¿¡‘]|(^|\s)'/), at = cut < 0 ? hold.length : cut; if (last) last.text += hold.slice(0, at); add((last ? hold.slice(at) : hold) + t.s, l); }
    hold = '';
  }
  if (hold) { if (out.length) out[out.length - 1].text += hold; else add(hold, 'en'); }
  return out.filter(p => p.text.trim());
}
