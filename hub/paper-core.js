// ============================================================
// LOBE LIMPET: paper revision (pure helpers, no Firebase)
// Builds a self-contained, printable A4 page from a topic's notes,
// flashcards and questions:
//   notes      key points as tidy revision notes
//   recall     key terms with space to write the meaning (self-test)
//   cards      cut-out flashcards: fronts, then backs mirrored so
//              double-sided printing lines up; or fold-in-half strips
//   quiz       a question sheet with writing space, and a separate
//              answer key for whoever marks it
// The page is opened in its own window to print (see paper.js).
// ============================================================

import { marksOf } from './question-marks.js?v=20261128p';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const LETTERS = 'ABCDEFGHIJ';

export function shuffled(a, rand = Math.random) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/* ── Picking quiz questions ─────────────────────────────────
   A mix of types and topics: take turns between the chosen types,
   and between topics within each type. A match question counts once. */
export const PAPER_TYPES = [
  { id: 'mcq', label: 'Multiple choice' },
  { id: 'tf', label: 'True or false' },
  { id: 'fill', label: 'Fill the gap' },
  { id: 'match', label: 'Match the pairs' },
  { id: 'short', label: 'Written answers' },
];

export function pickQuestions(pool = [], count = 10, types = PAPER_TYPES.map(t => t.id), rand = Math.random) {
  const ok = pool.filter(q => types.includes(q.type) && usable(q));
  const byType = {};
  shuffled(ok, rand).forEach(q => (byType[q.type] = byType[q.type] || []).push(q));
  // Within a type, alternate topics so one topic doesn't fill the paper
  Object.keys(byType).forEach(k => {
    const byTopic = {};
    byType[k].forEach(q => (byTopic[q._topic || ''] = byTopic[q._topic || ''] || []).push(q));
    const lists = Object.values(byTopic), out = [];
    while (lists.some(l => l.length)) lists.forEach(l => l.length && out.push(l.shift()));
    byType[k] = out;
  });
  const order = types.filter(t => byType[t]?.length);
  const picked = [];
  while (picked.length < count && order.some(t => byType[t].length)) {
    for (const t of order) { if (picked.length >= count) break; const q = byType[t].shift(); if (q) picked.push(q); }
  }
  // Easier types first, written answers last, like a real paper
  const rank = { tf: 0, mcq: 1, fill: 2, match: 3, short: 4 };
  return picked.sort((a, b) => rank[a.type] - rank[b.type]);
}

function usable(q) {
  if (q.type === 'mcq') return q.question && (q.options || []).filter(o => o && o.text).length >= 2 && (q.options || []).some(o => o.correct);
  if (q.type === 'tf') return !!q.question;
  if (q.type === 'fill') return !!(q.sentence && q.answer);
  if (q.type === 'match') return (q.pairs || []).filter(p => p.left && p.right).length >= 2;
  if (q.type === 'short') return !!q.question;
  return false;
}

export const markValue = q => q.type === 'match' ? (q.pairs || []).length : q.type === 'short' ? marksOf(q) : 1;

/* ── Page builders ───────────────────────────────────────── */
// topics: [{ name, points: [{ term, explanation, group }] }]
function notesHtml({ title, subject, topics }) {
  return topics.filter(t => t.points.length).map(t => {
    const groups = [];
    t.points.forEach(p => {
      let g = groups.find(x => x.name === (p.group || ''));
      if (!g) groups.push(g = { name: p.group || '', points: [] });
      g.points.push(p);
    });
    return `<section class="sheet notes">
      ${head(subject, 'Revision notes', t.name)}
      <div class="cols">${groups.map(g => `<div class="group">${g.name ? `<h3>${esc(g.name)}</h3>` : ''}
        ${g.points.map(p => `<p class="pt"><strong>${esc(p.term)}</strong>${p.explanation ? ` ${esc(p.explanation)}` : ''}</p>`).join('')}</div>`).join('')}</div>
    </section>`;
  }).join('') || empty('notes');
}

function recallHtml({ subject, topics }) {
  return topics.filter(t => t.points.length).map(t => `<section class="sheet recall">
      ${head(subject, 'Recall sheet', t.name)}
      <p class="how">Cover your notes. Write what each one means, then check and tick the ones you got right.</p>
      <table class="rc"><tbody>${t.points.map(p => `<tr><th>${esc(p.term)}</th><td><div class="ln"></div><div class="ln"></div></td><td class="tick">☐</td></tr>`).join('')}</tbody></table>
    </section>`).join('') || empty('notes');
}

// cards: [{ front, back, image, topic }]
function cardsHtml({ subject, setName, cards, layout }) {
  if (!cards.length) return empty('cards');
  const size = (s, big) => { const n = words(s); return n <= 3 ? (big ? 'xl' : 'l') : n <= 10 ? 'l' : n <= 25 ? 'm' : n <= 45 ? 's' : 'xs'; };
  const face = (text, img, cls, label) => `<div class="card ${cls}"><div class="cbody">
      ${img ? `<img src="${esc(img)}" alt="">` : ''}${text ? `<div class="ctext t-${size(text, cls === 'front')}">${esc(text)}</div>` : ''}</div>
      <div class="cfoot">${esc(label)}</div></div>`;
  const label = c => [setName || subject, c.topic && c.topic !== setName ? c.topic : ''].filter(Boolean).join(' · ');
  let out = '';
  if (layout === 'fold') {
    // 4 strips a page: front on the left, answer on the right, fold down the middle
    for (let i = 0; i < cards.length; i += 4) {
      out += `<section class="sheet fold">${cards.slice(i, i + 4).map(c =>
        `<div class="strip">${face(c.front, c.image, 'front', label(c))}${face(c.back, '', 'back', 'Answer')}</div>`).join('')}</section>`;
    }
    return `<p class="tip no-print">Cut along the dashed lines, then fold each strip down the middle.</p>${out}`;
  }
  // 8 cards a page; the back page is mirrored left to right
  for (let i = 0; i < cards.length; i += 8) {
    const page = cards.slice(i, i + 8);
    while (page.length < 8) page.push(null);
    out += `<section class="sheet grid">${page.map(c => c ? face(c.front, c.image, 'front', label(c)) : '<div class="card blank"></div>').join('')}</section>`;
    const backs = [];
    for (let r = 0; r < 4; r++) backs.push(page[r * 2 + 1], page[r * 2]);
    out += `<section class="sheet grid backs">${backs.map(c => c ? face(c.back, '', 'back', label(c)) : '<div class="card blank"></div>').join('')}</section>`;
  }
  return `<p class="tip no-print">Print double-sided, flipping on the long edge, so each answer lands behind its card. Then cut along the dashed lines.</p>${out}`;
}

// questions: picked quiz questions (with _topic)
function quizHtml({ subject, title, questions, rand = Math.random }) {
  if (!questions.length) return empty('quiz');
  const total = questions.reduce((n, q) => n + markValue(q), 0);
  const key = [];
  const items = questions.map((q, i) => {
    const n = i + 1, m = markValue(q);
    const marks = `<span class="mk">[${m} mark${m === 1 ? '' : 's'}]</span>`;
    const pic = q.imageUrl ? `<img class="qimg" src="${esc(q.imageUrl)}" alt="">` : '';
    if (q.type === 'mcq') {
      const opts = shuffled((q.options || []).filter(o => o && o.text), rand);
      const right = opts.findIndex(o => o.correct);
      key.push({ n, a: `${LETTERS[right]}  ${opts[right].text}`, m });
      return `<li class="q">${pic}<p>${esc(q.question)} ${marks}</p>
        <ol class="opts">${opts.map((o, j) => `<li><span class="bub">${LETTERS[j]}</span>${esc(o.text)}</li>`).join('')}</ol></li>`;
    }
    if (q.type === 'tf') {
      const t = q.answer === true || String(q.answer).toLowerCase() === 'true';
      key.push({ n, a: t ? 'True' : 'False', note: q.explanation, m });
      return `<li class="q"><p>${esc(q.question)} ${marks}</p><p class="tf"><span class="bub">T</span>True <span class="bub">F</span>False</p></li>`;
    }
    if (q.type === 'fill') {
      const alts = (q.alternatives || []).filter(a => a && a.toLowerCase() !== String(q.answer).toLowerCase());
      key.push({ n, a: q.answer, note: alts.length ? `Also accept: ${alts.join(', ')}` : '', m });
      const parts = String(q.sentence).split(/_{3,}/);
      const s = parts.length > 1 ? parts.map(esc).join('<span class="gap"></span>') : `${esc(q.sentence)} <span class="gap"></span>`;
      return `<li class="q">${pic}<p>${s} ${marks}</p></li>`;
    }
    if (q.type === 'match') {
      const pairs = (q.pairs || []).filter(p => p.left && p.right);
      const rights = shuffled(pairs.map(p => p.right), rand);
      key.push({ n, a: pairs.map((p, j) => `${j + 1}–${LETTERS[rights.indexOf(p.right)]}`).join(', '), m });
      return `<li class="q"><p>${esc(q.instruction || 'Match each one on the left to the right answer. Write the letter in the box.')} ${marks}</p>
        <table class="match"><tbody>${pairs.map((p, j) => `<tr><td class="ml"><span class="num">${j + 1}</span>${esc(p.left)}</td><td class="box"></td><td class="mr"><span class="bub">${LETTERS[j]}</span>${esc(rights[j])}</td></tr>`).join('')}</tbody></table></li>`;
    }
    // Written answer: about two lines a mark, between 3 and 14
    const lines = Math.min(14, Math.max(3, m * 2));
    key.push({ n, a: q.markScheme || q.modelAnswer || 'Use your judgement: check it covers the key points in the notes.', m, written: true });
    return `<li class="q written">${pic}<p>${esc(q.question)} ${marks}</p>${'<div class="ln"></div>'.repeat(lines)}</li>`;
  });
  return `<section class="sheet quiz">
      ${head(subject, 'Practice quiz', title)}
      <div class="who"><span>Name</span><span>Date</span><span>Score &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;/ ${total}</span></div>
      <ol class="qs">${items.join('')}</ol>
    </section>
    <section class="sheet key">
      ${head(subject, 'Answer key', title)}
      <p class="how">For whoever is marking. Written answers: give a mark for each point covered, in the student's own words. Total: ${total} marks.</p>
      <ol class="keys">${key.map(k => `<li value="${k.n}"><span class="ka${k.written ? ' w' : ''}">${esc(k.a)}</span> <span class="mk">[${k.m}]</span>${k.note ? `<span class="kn">${esc(k.note)}</span>` : ''}</li>`).join('')}</ol>
    </section>`;
}

const head = (subject, kind, name) => `<header class="ph"><div class="kick">${esc(subject)} · ${esc(kind)}</div><h2>${esc(name)}</h2><div class="brand">Lobe Limpet</div></header>`;
const empty = what => `<section class="sheet"><p class="how">${what === 'quiz' ? 'There are no questions to print for this yet.' : what === 'cards' ? 'There are no flashcards to print for this yet.' : 'There are no notes to print for this yet.'}</p></section>`;

/* ── The whole printable page ─────────────────────────────
   opts: { title, subject, setName, parts: { notes, recall, cards, quiz },
           layout: 'double' | 'fold', topics, cards, questions, accent } */
export function paperPage(opts) {
  const p = opts.parts || {};
  const body = [
    p.notes ? notesHtml(opts) : '',
    p.recall ? recallHtml(opts) : '',
    p.cards ? cardsHtml(opts) : '',
    p.quiz ? quizHtml(opts) : '',
  ].join('');
  const css = PAPER_CSS.replaceAll('ACCENT', opts.accent || '#0f766e');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(opts.title)} · Lobe Limpet</title><style>${css}</style></head>
    <body><div class="print-bar no-print"><button class="primary" onclick="window.print()">Print or save as PDF</button><button onclick="window.close()">Close</button></div>
    ${body}
    <script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 400); });<\/script></body></html>`;
}

const PAPER_CSS = `
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Inter, -apple-system, "Segoe UI", system-ui, sans-serif; color: #111; background: #fff; font-size: 10.5pt; line-height: 1.4; }
  .sheet { break-after: page; page-break-after: always; }
  .sheet:last-child { break-after: auto; page-break-after: auto; }
  .ph { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; border-bottom: 2px solid ACCENT; padding-bottom: 6px; margin-bottom: 10px; }
  .ph .kick { width: 100%; font-size: 8.5pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: ACCENT; }
  .ph h2 { flex: 1; font-size: 17pt; letter-spacing: -.01em; }
  .ph .brand { font-size: 8pt; color: #888; }
  .how { color: #444; font-size: 9.5pt; margin-bottom: 10px; }
  .notes .cols { column-count: 2; column-gap: 8mm; }
  .notes .group { break-inside: avoid-column; margin-bottom: 8px; }
  .notes h3 { font-size: 11pt; color: ACCENT; margin: 2px 0 4px; break-after: avoid; }
  .notes .pt { margin-bottom: 5px; font-size: 10pt; break-inside: avoid; }
  .notes .pt strong { display: block; }
  .rc { width: 100%; border-collapse: collapse; }
  .rc tr { break-inside: avoid; }
  .rc th { width: 32%; text-align: left; vertical-align: top; padding: 6px 8px 6px 0; font-size: 10pt; border-bottom: 1px solid #ddd; }
  .rc td { vertical-align: bottom; padding: 4px 0; border-bottom: 1px solid #ddd; }
  .rc .tick { width: 8mm; text-align: center; font-size: 13pt; color: #999; }
  .ln { border-bottom: 1px solid #bbb; height: 8mm; }
  .grid { display: grid; grid-template-columns: 95mm 95mm; grid-template-rows: repeat(4, 69mm); justify-content: center; }
  .card { border: 1px dashed #999; margin: -0.5px; padding: 5mm 5mm 3mm; display: flex; flex-direction: column; overflow: hidden; position: relative; }
  .card.blank { border-color: #ddd; }
  .cbody { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 3mm; overflow: hidden; min-height: 0; }
  .cbody img { max-width: 100%; max-height: 38mm; object-fit: contain; }
  .ctext { white-space: pre-line; overflow-wrap: anywhere; }
  .front .ctext { font-weight: 700; }
  .t-xl { font-size: 20pt; } .t-l { font-size: 14pt; } .t-m { font-size: 11pt; } .t-s { font-size: 9.5pt; } .t-xs { font-size: 8pt; text-align: left; }
  .cfoot { font-size: 6.5pt; color: #999; text-align: center; padding-top: 1.5mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .back .cfoot { color: #bbb; }
  .fold .strip { display: grid; grid-template-columns: 95mm 95mm; height: 69mm; justify-content: center; }
  .fold .strip .card:first-child { border-right: 1px dotted #ccc; }
  .who { display: flex; gap: 10mm; margin: 0 0 10px; font-size: 10pt; }
  .who span { flex: 1; border-bottom: 1px solid #999; padding-bottom: 2px; }
  .who span:last-child { flex: 0 0 34mm; }
  .qs { padding-left: 7mm; }
  .q { margin-bottom: 12px; break-inside: avoid; }
  .q > p { margin-bottom: 4px; }
  .q.written { break-inside: auto; }
  .q.written .ln { break-inside: avoid; }
  .mk { color: #777; font-size: 8.5pt; white-space: nowrap; }
  .qimg { display: block; max-width: 70mm; max-height: 50mm; margin: 0 0 4px; }
  .opts { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10mm; }
  .opts li { display: flex; gap: 6px; align-items: baseline; }
  .bub { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 5.5mm; height: 5.5mm; border: 1px solid #777; border-radius: 50%; font-size: 8pt; font-weight: 700; margin-right: 4px; }
  .tf .bub { margin-left: 2px; } .tf .bub:nth-child(2) { margin-left: 10mm; }
  .gap { display: inline-block; width: 40mm; border-bottom: 1px solid #555; margin: 0 3px; }
  .match { border-collapse: separate; border-spacing: 0 4px; width: 100%; }
  .match td { vertical-align: middle; font-size: 10pt; }
  .match .ml { width: 42%; } .match .mr { width: 50%; padding-left: 4mm; }
  .match .box { width: 9mm; height: 7mm; border: 1px solid #777; }
  .num { font-weight: 700; margin-right: 6px; }
  .keys { padding-left: 8mm; }
  .keys li { margin-bottom: 6px; break-inside: avoid; }
  .ka { font-weight: 700; } .ka.w { font-weight: 400; white-space: pre-line; }
  .kn { display: block; color: #555; font-size: 9pt; }
  .tip { text-align: center; color: #555; font-size: 13px; margin: 0 auto 12px; max-width: 640px; }
  .print-bar { display: flex; justify-content: center; gap: 8px; margin: 14px 0; }
  .print-bar button { font: 600 14px Inter, system-ui, sans-serif; padding: 10px 16px; border-radius: 8px; border: 1px solid #ccc; background: #fff; cursor: pointer; }
  .print-bar button.primary { background: ACCENT; border-color: ACCENT; color: #fff; }
  @media print { .no-print { display: none !important; } }
  @media screen { body { background: #e9e9e9; padding-bottom: 20px; } .sheet { background: #fff; width: 210mm; min-height: 297mm; padding: 10mm; margin: 0 auto 12px; box-shadow: 0 2px 10px rgba(0,0,0,.15); } }
`;
