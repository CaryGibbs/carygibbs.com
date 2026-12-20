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

import { marksOf } from './question-marks.js?v=20261220j';
import { chartHtml, CHART_CSS } from './q-chart.js?v=20261220j';
import { picHtml } from './pics.js?v=20261220j';
import { BRAND_MARK } from './brand-mark.js?v=20261220j';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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
  { id: 'method', label: 'Show your method' },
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
  const rank = { tf: 0, mcq: 1, fill: 2, match: 3, method: 4, short: 5 };
  return picked.sort((a, b) => rank[a.type] - rank[b.type]);
}

function usable(q) {
  if (q.type === 'mcq') return q.question && (q.options || []).filter(o => o && o.text).length >= 2 && (q.options || []).some(o => o.correct);
  if (q.type === 'tf') return !!q.question;
  if (q.type === 'fill') return !!(q.sentence && q.answer);
  if (q.type === 'match') return (q.pairs || []).filter(p => p.left && p.right).length >= 2;
  if (q.type === 'method') return !!(q.question && String(q.answer ?? '').trim());
  if (q.type === 'short') return !!q.question;
  return false;
}

export const markValue = q => q.type === 'match' ? (q.pairs || []).length : q.type === 'short' ? marksOf(q)
  : q.type === 'method' ? Math.max(1, Number(q.marks) || 2) : Math.max(1, Number(q.marks) || 1);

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

// A printed quiz, planned once so the paper and the saved answer key match:
// options and match answers are shuffled here. Each entry:
// { n, q, type, marks, opts, rights, key, note, written }
export function planQuiz(questions = [], rand = Math.random) {
  return questions.map((q, i) => {
    const n = i + 1, marks = markValue(q);
    const e = { n, q, type: q.type, marks };
    if (q.type === 'mcq') {
      e.opts = shuffled((q.options || []).filter(o => o && o.text), rand);
      const right = e.opts.findIndex(o => o.correct);
      e.key = `${LETTERS[right]}  ${e.opts[right].text}`;
    } else if (q.type === 'tf') {
      e.key = q.answer === true || String(q.answer).toLowerCase() === 'true' ? 'True' : 'False';
      e.note = q.explanation || '';
    } else if (q.type === 'fill') {
      const alts = (q.alternatives || []).filter(a => a && a.toLowerCase() !== String(q.answer).toLowerCase());
      e.key = q.answer; e.note = [alts.length ? `Also accept: ${alts.join(', ')}.` : '', q.anyForm ? 'Accept any equivalent fraction, mixed number or exact decimal.' : ''].filter(Boolean).join(' ');
    } else if (q.type === 'match') {
      const pairs = (q.pairs || []).filter(p => p.left && p.right);
      e.pairs = pairs;
      e.rights = shuffled(pairs.map(p => p.right), rand);
      e.key = pairs.map((p, j) => `${j + 1}–${LETTERS[e.rights.indexOf(p.right)]}`).join(', ');
    } else if (q.type === 'method') {
      // Show your method: the answer, and when to give the method mark
      const alts = (q.alternatives || []).filter(a => a && String(a) !== String(q.answer));
      e.key = String(q.answer);
      e.note = [alts.length ? `Also accept: ${alts.join(', ')}.` : '',
        `Wrong answer? Give ${marks - 1} mark${marks - 1 === 1 ? '' : 's'} for a complete, correct method with no more than one arithmetic error.`,
        q.method ? `Method: ${String(q.method).replace(/\n+/g, '; ')}` : ''].filter(Boolean).join(' ');
    } else {
      e.written = true;
      e.key = q.markScheme || q.modelAnswer || 'Use your judgement: check it covers the key points in the notes.';
    }
    return e;
  });
}

// The question text as it reads on paper (for saving and marking)
export function questionText(e) {
  const q = e.q;
  if (e.type === 'mcq') return `${q.question} ${e.opts.map((o, j) => `${LETTERS[j]}) ${o.text}`).join('  ')}`;
  if (e.type === 'fill') return String(q.sentence).replace(/_{3,}/g, '_____');
  if (e.type === 'match') return `${q.instruction || 'Match the pairs'}: ${e.pairs.map((p, j) => `${j + 1} ${p.left}`).join('; ')} | ${e.rights.map((r, j) => `${LETTERS[j]} ${r}`).join('; ')}`;
  return q.question;
}

// Reading texts used by the questions, each printed once before the questions
function passagesHtml(plan) {
  const seen = new Map();
  plan.forEach(e => { const p = e.q?.passage; if (p?.text && !seen.has(p.title || p.text)) seen.set(p.title || p.text, p); });
  if (!seen.size) return '';
  return `<div class="psgs"><p class="how">Read ${seen.size === 1 ? 'the text' : 'the texts'} first, then answer the questions.</p>${[...seen.values()].map(p =>
    `<div class="psg">${p.title ? `<h3>${esc(p.title)}</h3>` : ''}<div class="psg-text">${esc(p.text)}</div></div>`).join('')}</div>`;
}

function quizHtml({ subject, title, plan, code, logUrl }) {
  if (!plan || !plan.length) return empty('quiz');
  const total = plan.reduce((n, e) => n + e.marks, 0);
  const items = plan.map(e => {
    const q = e.q, m = e.marks;
    const marks = `<span class="mk">[${m} mark${m === 1 ? '' : 's'}]</span>`;
    const pic = q.imageUrl ? `<img class="qimg" src="${esc(q.imageUrl)}" alt="">` : ''
    const chart = picHtml(q.pic) + chartHtml(q.chart);   // pictures: pics.js
    // Diagram choices print as a grid of drawings; the captions go in the answer key only
    if (e.type === 'mcq' && e.opts.some(o => o.chart)) return `<li class="q">${pic}<p>${esc(q.question)} ${marks}</p>${chart}
        <ol class="opts opts-drawn">${e.opts.map((o, j) => `<li><span class="bub">${LETTERS[j]}</span>${o.chart ? chartHtml(o.chart) : esc(o.text)}</li>`).join('')}</ol></li>`;
    if (e.type === 'mcq') return `<li class="q">${pic}<p>${esc(q.question)} ${marks}</p>${chart}
        <ol class="opts">${e.opts.map((o, j) => `<li><span class="bub">${LETTERS[j]}</span>${esc(o.text)}</li>`).join('')}</ol></li>`;
    if (e.type === 'tf') return `<li class="q"><p>${esc(q.question)} ${marks}</p>${chart}<p class="tf"><span class="bub">T</span>True <span class="bub">F</span>False</p></li>`;
    if (e.type === 'fill') {
      const parts = String(q.sentence).split(/_{3,}/);
      const s = parts.length > 1 ? parts.map(esc).join('<span class="gap"></span>') : `${esc(q.sentence)} <span class="gap"></span>`;
      return `<li class="q">${pic}${chart}<p>${s} ${marks}</p></li>`;
    }
    if (e.type === 'method') return `<li class="q method">${pic}<p>${esc(q.question)} ${marks}</p>${chart}
        <div class="wk"><span>Show your method</span></div><p class="ansline">Answer: <span class="gap"></span></p></li>`;
    if (e.type === 'match') return `<li class="q"><p>${esc(q.instruction || 'Match each one on the left to the right answer. Write the letter in the box.')} ${marks}</p>${chart}
        <table class="match"><tbody>${e.pairs.map((p, j) => `<tr><td class="ml"><span class="num">${j + 1}</span>${esc(p.left)}</td><td class="box"></td><td class="mr"><span class="bub">${LETTERS[j]}</span>${esc(e.rights[j])}</td></tr>`).join('')}</tbody></table></li>`;
    // Written answer: about two lines a mark, between 3 and 14
    const lines = Math.min(14, Math.max(3, m * 2));
    return `<li class="q written">${pic}<p>${esc(q.question)} ${marks}</p>${chart}${'<div class="ln"></div>'.repeat(lines)}</li>`;
  });
  const codeTag = code ? `<div class="pq-code">Quiz code <strong>${esc(code)}</strong></div>` : '';
  const logLine = code ? `<p class="pq-log">Marked it? Log the score in Lobe Limpet so it counts towards progress and review: go to <strong>${esc(logUrl)}</strong> and enter code <strong>${esc(code)}</strong>.</p>` : '';
  return `<section class="sheet quiz">
      ${head(subject, 'Practice quiz', title)}${codeTag}
      <div class="who"><span>Name</span><span>Date</span><span>Score &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;/ ${total}</span></div>
      ${passagesHtml(plan)}<ol class="qs">${items.join('')}</ol>
    </section>
    <section class="sheet key">
      ${head(subject, 'Answer key', title)}${codeTag}
      <p class="how">For whoever is marking. Written answers: give a mark for each point covered, in the student's own words. Total: ${total} marks.</p>
      <ol class="keys">${plan.map(k => `<li value="${k.n}"><span class="ka${k.written ? ' w' : ''}">${esc(k.key)}</span> <span class="mk">[${k.marks}]</span>${k.note ? `<span class="kn">${esc(k.note)}</span>` : ''}</li>`).join('')}</ol>
      ${logLine}
    </section>`;
}

/* ── Leitner box kit: spaced review on paper ──────────────── */
// Same rhythm as Review today in the app: right moves a card up a box,
// wrong sends it back to Box 1.
export const LEITNER = [
  { box: 1, when: 'Every day', every: 1 },
  { box: 2, when: 'Every 3 days', every: 3 },
  { box: 3, when: 'Once a week', every: 7 },
  { box: 4, when: 'Every 2 weeks', every: 14 },
  { box: 5, when: 'Every 4 weeks', every: 28 },
];
// Boxes due on day d (1 to 28) of the 4-week plan
export const boxesDue = d => LEITNER.filter(b => (d - 1) % b.every === 0).map(b => b.box);

function leitnerHtml({ subject }) {
  const labels = LEITNER.map(b => `<div class="lb"><div class="lb-n">Box ${b.box}</div><div class="lb-w">${b.when}</div>
      <div class="lb-r">${b.box === 1 ? 'New cards and any you got wrong start here' : b.box === 5 ? 'Nearly there: right here and you know it' : `Right in Box ${b.box - 1}? It moves here`}</div></div>`).join('');
  const days = Array.from({ length: 28 }, (_, i) => i + 1);
  const grid = [0, 1, 2, 3].map(w => `<tr><th>Week ${w + 1}</th>${days.slice(w * 7, w * 7 + 7).map(d =>
    `<td><div class="dn">Day ${d}</div><div class="bx">${boxesDue(d).map(b => `<span class="bb b${b}">${b}</span>`).join('')}</div><div class="tk">☐</div></td>`).join('')}</tr>`).join('');
  return `<section class="sheet leitner">
      ${head(subject || 'Any subject', 'Leitner boxes', 'Spaced review on paper')}
      <div class="rules">
        <div><h3>How it works</h3><ol>
          <li>Put all your flashcards in <strong>Box 1</strong>.</li>
          <li>Each day, check the planner below to see which boxes to test.</li>
          <li>Read the front, say or write the answer, then flip it.</li>
          <li><strong>Right?</strong> Move it up one box. <strong>Wrong?</strong> Back to Box 1, wherever it was.</li>
          <li>Right in Box 5? You know it. Keep it to one side for a final check before the exam.</li></ol></div>
        <div><h3>Why it works</h3><p>Cards you find hard come round every day; cards you know come round less and less. Testing yourself just before you'd forget is what makes it stick. It's the same idea as Review today in the app.</p>
        <p class="small">Use five envelopes, boxes or elastic bands. Cut out the labels below and stick one on each.</p></div>
      </div>
      <div class="labels">${labels}</div>
    </section>
    <section class="sheet leitner">
      ${head(subject || 'Any subject', 'Leitner boxes', '4-week planner')}
      <p class="how">Start on any day. Test the boxes shown for that day, then tick it off. After Day 28, start again at Day 1.</p>
      <table class="plan"><tbody>${grid}</tbody></table>
      <div class="key">${LEITNER.map(b => `<span><span class="bb b${b.box}">${b.box}</span> Box ${b.box}: ${b.when.toLowerCase()}</span>`).join('')}</div>
    </section>`;
}

const head = (subject, kind, name) => `<header class="ph"><div class="kick">${esc(subject)} · ${esc(kind)}</div><h2>${esc(name)}</h2><div class="brand">${BRAND_MARK}<span>Lobe Limpet · lobelimpet.com</span></div></header>`;
const empty = what => `<section class="sheet"><p class="how">${what === 'quiz' ? 'There are no questions to print for this yet.' : what === 'cards' ? 'There are no flashcards to print for this yet.' : 'There are no notes to print for this yet.'}</p></section>`;

/* ── The whole printable page ─────────────────────────────
   opts: { title, subject, setName, parts: { notes, recall, cards, quiz, leitner },
           layout: 'double' | 'fold', topics, cards, plan (from planQuiz), code, logUrl, accent } */
export function paperPage(opts) {
  const p = opts.parts || {};
  const body = [
    p.notes ? notesHtml(opts) : '',
    p.recall ? recallHtml(opts) : '',
    p.cards ? cardsHtml(opts) : '',
    p.quiz ? quizHtml(opts) : '',
    p.leitner ? leitnerHtml(opts) : '',
  ].join('');
  const css = PAPER_CSS.replaceAll('ACCENT', opts.accent || '#0f766e') + CHART_CSS +
    '.pic { display: block; width: 45mm; height: auto; margin: 2mm 0; } .pic svg { width: 100%; height: auto; display: block; } .pic-map { width: 80mm; } ' +
    '.q-chart { border: none; padding: 0; margin: 2mm 0; break-inside: avoid; } .q-chart svg { max-width: 120mm !important; margin: 0 !important; }' +
    '.opts.opts-drawn { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; break-inside: avoid; } .opts-drawn li { display: flex; align-items: flex-start; gap: 2mm; } .opts-drawn .q-chart { margin: 0; flex: 1; } .opts-drawn .q-chart svg { max-width: 80mm !important; }' +
    '.psgs { margin: 0 0 6mm; } .psg { border: 1px solid #999; border-radius: 3mm; padding: 3mm 5mm; margin: 0 0 4mm; } .psg h3 { margin: 0 0 2mm; font-size: 12pt; } .psg-text { white-space: pre-line; font-family: Georgia, serif; font-size: 11pt; line-height: 1.5; }';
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
  .ph .brand { display: inline-flex; align-items: center; gap: 4px; font-size: 8pt; color: #888; }
  .ph .brand .cs-logo { width: 12px; height: 12px; }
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
  .q.method { break-inside: avoid; }
  .wk { border: 1px solid #999; border-radius: 2mm; height: 42mm; margin: 2mm 0; padding: 1.5mm 2.5mm; }
  .wk span { font-size: 8pt; color: #777; text-transform: uppercase; letter-spacing: .05em; }
  .ansline { text-align: right; }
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
  .pq-code { margin: -4px 0 10px; font-size: 9.5pt; color: #333; } .pq-code strong { letter-spacing: .06em; font-size: 11pt; }
  .pq-log { margin-top: 14px; padding: 8px 10px; border: 1px solid #ccc; border-radius: 6px; font-size: 9pt; color: #333; }
  .leitner .rules { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; font-size: 10pt; margin-bottom: 10mm; }
  .leitner h3 { font-size: 11pt; color: ACCENT; margin-bottom: 4px; }
  .leitner ol { padding-left: 5mm; } .leitner li { margin-bottom: 3px; } .leitner p + p { margin-top: 6px; } .leitner .small { color: #555; font-size: 9pt; }
  .labels { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
  .lb { border: 1px dashed #999; margin: -0.5px; height: 42mm; padding: 5mm; display: flex; flex-direction: column; justify-content: center; text-align: center; }
  .lb-n { font-size: 26pt; font-weight: 800; color: ACCENT; line-height: 1.1; } .lb-w { font-size: 13pt; font-weight: 700; margin-top: 2px; } .lb-r { font-size: 8.5pt; color: #666; margin-top: 4px; }
  .plan { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .plan th { width: 15mm; font-size: 8.5pt; text-align: left; color: #555; }
  .plan td { border: 1px solid #bbb; height: 32mm; vertical-align: top; padding: 2mm; position: relative; }
  .plan .dn { font-size: 8pt; color: #777; } .plan .bx { margin-top: 2mm; display: flex; flex-wrap: wrap; gap: 1.5mm; }
  .plan .tk { position: absolute; right: 2mm; bottom: 1mm; font-size: 12pt; color: #999; }
  .bb { display: inline-flex; align-items: center; justify-content: center; width: 6.5mm; height: 6.5mm; border-radius: 50%; font-size: 9pt; font-weight: 700; color: #fff; }
  .b1 { background: ACCENT; } .b2 { background: #2a9d8f; } .b3 { background: #e9a23b; } .b4 { background: #e76f51; } .b5 { background: #6d597a; }
  .leitner .key { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: 9pt; } .leitner .key > span { display: inline-flex; align-items: center; gap: 4px; }
  @media print { .no-print { display: none !important; } }
  @media screen { body { background: #e9e9e9; padding-bottom: 20px; } .sheet { background: #fff; width: 210mm; min-height: 297mm; padding: 10mm; margin: 0 auto 12px; box-shadow: 0 2px 10px rgba(0,0,0,.15); } }
`;
