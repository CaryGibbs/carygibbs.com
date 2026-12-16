// ============================================================
// LOBE LIMPET: test paper insights, the parts with no Firebase or page
// (so they can be tested on their own). Used by paper-insights.js.
//   readingPrompt   what the AI is asked for each batch of pages
//   mergeBatches    the batches' replies as one list of questions
//   topicStats      marks per topic, and a first sort into Strengths,
//                   Getting there and Areas to work on
//   resultText      "34/50 (68%)" for the exam's "How did it go?"
//   skillStats / lostStats  how marks were lost: by kind of question, and why
// ============================================================

export const MIN_MARKS = 3;        // a topic needs at least this many marks before it's sorted
export const STRONG = 0.7;         // 70% or more of its marks: a strength
export const WEAK = 0.5;           // under 50%: an area to work on
export const FOCUS_DAYS = 14;      // areas to work on are focused on for two weeks

// Kinds of question, and why marks were lost (the AI picks one of each per question)
export const SKILLS = {
  recall: 'Recall and multiple choice', calculation: 'Calculations', explanation: 'Explaining',
  graphs: 'Graphs, charts and diagrams', practical: 'Practical and methods', writing: 'Longer writing', other: 'Other',
};
export const REASONS = {
  knowledge: "Didn't know it yet", incomplete: 'Explanation not finished', misread: "Didn't do what the question asked",
  presentation: 'How it was set out (chart, working, units)', slip: 'Small slip', blank: 'Not attempted',
};

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n * 2) / 2 : null; };

// The question label as printed, tidied so the same question matches however it's written:
// "Q3 (b)(ii)", "3bii", "3.b.ii" -> "3.b.ii"; AQA's "01.2" -> "1.2" (kept apart from "12")
export function qKey(q) {
  const s = String(q ?? '').toLowerCase().replace(/^\s*q(uestion)?\.?\s*/, '');
  const out = [];
  (s.match(/\d+|[a-z]+/g) || []).forEach(t => {
    if (/^\d+$/.test(t)) { out.push(String(Number(t))); return; }
    // "bii" is part b, (ii); a run that's all roman numerals ("ii", "iv") stays as it is
    if (t.length > 1 && !/^[ivx]+$/.test(t) && /^[a-z][ivx]+$/.test(t)) { out.push(t[0], t.slice(1)); return; }
    out.push(t);
  });
  return out.join('.');
}
// Is question key a covered by b? The same, or one is a part of the other ("3" and "3.b")
const covers = (a, b) => a === b || a.startsWith(b + '.') || b.startsWith(a + '.');


// pages: [{ n, role }] for this batch (n counts from 1 across the whole paper)
// again (optional, a second look at the same pages): { read: ["1a", …] already read, missing: ["4c", …], cutOff }
export function readingPrompt({ subject = '', level = '', test = '', topics = [], testTopicIds = [], pages = [], total = 0, again = null }) {
  const inTest = new Set(testTopicIds || []);
  const list = topics.map(t => `${t.id}: ${clip(t.name, 80)}${inTest.has(t.id) ? ' (in this test)' : ''}`).join('\n');
  const first = pages[0]?.n || 1, last = pages[pages.length - 1]?.n || first;
  return `You're helping a UK family understand how a student did on a marked school test.
Subject: ${clip(subject, 80) || 'not given'}${level ? ` (${clip(level, 40)})` : ''}. Test: ${clip(test, 80) || 'a school test'}.
These are page${first === last ? ` ${first}` : `s ${first} to ${last}`} of ${total || last}. Each page is labelled: "marked answers" (the student's work with the teacher's marking), "working / extra pages" (working out or extra answer space, often at the end: match it to its questions by the question numbers), "typed answers (no marks)" (answers the student typed separately; the teacher's marks for them are on the marked pages), "question paper" (questions only), "mark scheme" or "whole page (overview)" (a smaller view of a page whose photos are also sent close up: use it for handwriting written beside the photos and to see how they fit together, but read marks from the close-ups). Labels can be wrong (a page from a OneNote or Teams export may all be labelled "marked answers"): if a picture is clearly a mark scheme or a question paper, treat it as one. Some pictures show two pages of the paper side by side, or a printed sheet of the student's typed answers with the teacher's marking on it.

The student's topics for this subject (id: name):
${list || '(none listed)'}

Read the teacher's marking. Go through the paper in order and list EVERY question or part whose marks are shown on these pages; don't stop early or skip any, including ones with 0 marks. List each part (e.g. 2a, 2b) separately when each part has its own mark; if the teacher only gave one mark for the whole question, list the question once. Keep "note" short so the whole list fits. For each one, give:
- "q": the question number as printed, e.g. "3b"
- "got": the marks the teacher gave
- "of": the marks it was worth (often printed like [4] or (4 marks)); 0 if you can't tell
- "topic": the id of the topic above it belongs to, or "" if none fits
- "newTopic": if no topic fits, a short name for what it's about (3 to 6 words), otherwise ""
- "note": what went well or was missing, from the marking or the teacher's comments, in under 12 words, or ""
- "skill": the kind of question, one of: "recall" (facts, multiple choice, one-word answers), "calculation", "explanation" (explain, describe, give reasons), "graphs" (drawing or reading graphs, charts, diagrams), "practical" (methods, experiments, measurements), "writing" (longer answers, 6 marks or more), "other"
- "lost": if any marks were lost, the main reason, one of: "knowledge" (didn't know or had it wrong), "incomplete" (right idea, but the explanation wasn't finished), "misread" (didn't do what the question asked, e.g. gave a number when it asked for a word), "presentation" (how it was set out: chart, working, units), "slip" (a small mistake), "blank" (not attempted); "" if full marks
Answers may be handwritten, typed on a separate page (for example on a word processor) or both. Take marks only from the teacher's marking on "marked answers" and "working / extra pages" pages, never from "typed answers (no marks)" pages, and use the teacher's latest marking where marks were changed. When a question's answer space is blank or says "see typed answers" but the teacher has given it a mark, still list it with that mark: never leave a question out because its answer is on another page. Use the typed answers to understand what the student wrote (for "note", "lost" and "fixes").
Only include questions where you can see the marks given. Don't guess marks. Question paper and mark scheme pages help you work out what a question is about and what it's worth, but only list a question when the student's marks for it are visible.

Also give:
- "paper": every question or part printed or marked on these pages with the marks it's worth, whether or not you could read the student's marks, as {"q": "3b", "of": 4} ("of": 0 if you can't tell). This is how we check nothing was missed.
- "total": {"got": n, "of": n} if an overall total is written on these pages (often on the front), otherwise null
- "grade": a grade or level the teacher wrote (e.g. "6", "B", "Working towards"), otherwise ""
- "comments": up to 3 of the teacher's written comments to the student, each under 25 words. Leave out the names of the student, the teacher and the school.
- "fixes": up to 4 of the most useful things to fix, from questions where marks were lost on these pages. Each is {"q": "3b", "point": what went wrong and the right idea, in under 25 words, "model": a short model answer that would get full marks, in under 30 words}. Prefer mistakes in understanding over small slips.
- "tip": if there's a pattern in how marks were lost (for example explanations left half-finished, or not doing what the question asked), one practical exam technique tip in under 30 words; otherwise "".
Write for a student and their parent: clear, kind and specific. Don't comment on the student's handwriting, spelling, health or any special needs, or compare them with others.

${again ? `\nTHIS IS A SECOND LOOK at the same pages. ${again.cutOff ? 'The first reply was cut off before it finished. ' : ''}These were already read, so DON'T list them again: ${again.read.join(', ') || '(none)'}.${again.missing?.length ? ` Look especially for these, which seem to be on the paper but weren't read: ${again.missing.join(', ')}.` : ''} List only questions not read yet in "questions". Give "paper" in full again; "comments", "fixes" and "tip" can be empty.\n` : ''}
Reply with JSON only, "questions" first: {"questions":[{"q":"1a","got":2,"of":3,"topic":"","newTopic":"","note":"","skill":"calculation","lost":"slip"}],"paper":[{"q":"1a","of":3}],"total":null,"grade":"","comments":[],"fixes":[{"q":"1a","point":"","model":""}],"tip":""}`;
}

// The questions the paper seems to have (from every reply's "paper" list) that weren't read:
// [{ q, of }] in paper order. questions: merged questions; listed: [{ q, of }]
export function missingQuestions(questions = [], listed = []) {
  const read = questions.map(x => qKey(x.q)).filter(Boolean);
  const seen = new Set(), out = [];
  listed.forEach(x => {
    const k = qKey(x?.q); if (!k || seen.has(k)) return; seen.add(k);
    if (!read.some(r => covers(k, r))) out.push({ q: clip(x.q, 12), of: num(x.of) || 0 });
  });
  // Leave out a question whose parts are listed too ("3" when "3a" and "3b" are there)
  return out.filter(x => !out.some(y => y !== x && qKey(y.q).startsWith(qKey(x.q) + '.')));
}

// replies: the parsed JSON of each batch, in page order. topicIds: valid ids.
// Returns { questions: [{ q, got, of, topic, newTopic, note, skill, lost }], total, grade, comments, fixes, tip,
//   listed (the paper's questions, from "paper"), missing (listed but not read: [{ q, of }]) }
export function mergeBatches(replies = [], topicIds = []) {
  const valid = new Set(topicIds);
  const byKey = new Map(), order = [];
  let total = null, grade = '', tip = '';
  const comments = [], fixes = [], listed = [];
  replies.forEach(r => {
    if (!r || typeof r !== 'object') return;
    const qs = Array.isArray(r.questions) ? r.questions : Array.isArray(r) ? r : [];
    qs.forEach(x => {
      const k = qKey(x?.q); const got = num(x?.got); let of = num(x?.of);
      if (!k || got === null) return;
      if (of !== null && of > 0 && got > of) of = got;   // a misread "of": never less than the marks given
      const item = { q: clip(x.q, 12), got, of: of || 0, topic: valid.has(String(x.topic || '')) ? String(x.topic) : '',
        newTopic: valid.has(String(x.topic || '')) ? '' : clip(x.newTopic, 60), note: clip(x.note, 140),
        skill: SKILLS[x.skill] ? x.skill : 'other', lost: of && got < of && REASONS[x.lost] ? x.lost : (of && got < of ? 'knowledge' : '') };
      const had = byKey.get(k);
      if (!had) { byKey.set(k, item); order.push(k); return; }
      // The same question seen twice (it ran across two batches): keep the fuller one
      if ((item.of && !had.of) || (item.of === had.of && item.got > had.got)) byKey.set(k, { ...item, note: item.note || had.note, topic: item.topic || had.topic });
      else if (!had.topic && item.topic) byKey.set(k, { ...had, topic: item.topic, newTopic: '' });
    });
    const t = r.total;
    if (!total && t && num(t.got) !== null && num(t.of) > 0 && num(t.got) <= num(t.of)) total = { got: num(t.got), of: num(t.of) };
    if (!grade && r.grade) grade = clip(r.grade, 20);
    (Array.isArray(r.comments) ? r.comments : []).forEach(c => { const v = clip(c, 160); if (v && comments.length < 3 && !comments.includes(v)) comments.push(v); });
    (Array.isArray(r.fixes) ? r.fixes : []).forEach(f => {
      const point = clip(f?.point, 200), model = clip(f?.model, 240), q = clip(f?.q, 12);
      if (point && fixes.length < 5 && !fixes.some(x => x.point === point || (q && x.q === q))) fixes.push({ q, point, model });
    });
    if (!tip && r.tip) tip = clip(r.tip, 220);
    (Array.isArray(r.paper) ? r.paper : []).forEach(x => { if (x && qKey(x.q)) listed.push({ q: clip(x.q, 12), of: num(x.of) || 0 }); });
  });
  const questions = order.map(k => byKey.get(k));
  return { questions, total, grade, comments, fixes, tip, listed, missing: missingQuestions(questions, listed) };
}

// Marks added up from the questions (only those with a known "of")
export function sumQuestions(questions = []) {
  return questions.reduce((a, x) => (x.of > 0 ? { got: a.got + x.got, of: a.of + x.of } : a), { got: 0, of: 0 });
}

// Per topic: [{ key, id, name, got, of, n, pct, group }], group 'strength' | 'getting' | 'focus' | 'few'
// topics: [{ id, name }]. Questions with no matching topic are grouped by newTopic (id '').
export function topicStats(questions = [], topics = []) {
  const nameOf = Object.fromEntries(topics.map(t => [t.id, t.name]));
  const m = new Map();
  questions.forEach(x => {
    if (!(x.of > 0)) return;
    const key = x.topic ? `t:${x.topic}` : x.newTopic ? `n:${x.newTopic.toLowerCase()}` : '';
    if (!key) return;
    const s = m.get(key) || { key, id: x.topic || '', name: x.topic ? (nameOf[x.topic] || 'Topic') : x.newTopic, got: 0, of: 0, n: 0, notes: [] };
    s.got += x.got; s.of += x.of; s.n++;
    if (x.note && s.notes.length < 3) s.notes.push(x.note);
    m.set(key, s);
  });
  return [...m.values()].map(s => {
    const pct = s.of ? s.got / s.of : 0;
    const group = s.of < MIN_MARKS ? 'few' : pct >= STRONG ? 'strength' : pct < WEAK ? 'focus' : 'getting';
    return { ...s, pct, group };
  }).sort((a, b) => a.pct - b.pct || b.of - a.of);
}

// "34/50 (68%)", with a grade if there is one, at most 30 characters
export function resultText({ got = null, of = null, grade = '' } = {}) {
  const g0 = clip(grade, 20);
  const g = /^[A-Z0-9*+-]{1,3}$/i.test(g0) ? `Grade ${g0}` : g0;   // "6" -> "Grade 6"; "Working towards" as it is
  const marks = got !== null && of > 0 ? `${got}/${of} (${Math.round(got / of * 100)}%)` : '';
  const t = marks && g ? `${marks} · ${g}` : marks || g;
  return t.length <= 30 ? t : marks || t.slice(0, 30);
}

// A key for an exam row that's safe as a map key (older rows have no id)
export const examKeyOf = e => String(e?.id || `${e?.name || ''}_${e?.start || ''}`).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) || 'exam';

// Split long text (a Word file) into page-sized pieces, so it's counted fairly
export function textPages(text, per = 4000) {
  const t = String(text || '').trim(); if (!t) return [];
  const out = []; let rest = t;
  while (rest.length > per) {
    let cut = rest.lastIndexOf('\n', per); if (cut < per * 0.5) cut = rest.lastIndexOf(' ', per); if (cut < per * 0.5) cut = per;
    out.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// Pages into batches of up to `size` pages each, keeping their order
export function batchesOf(pages = [], size = 4) {
  const out = [];
  for (let i = 0; i < pages.length; i += size) out.push(pages.slice(i, i + size));
  return out;
}

// Marks by kind of question: [{ skill, name, got, of }], weakest first
export function skillStats(questions = []) {
  const m = {};
  questions.forEach(x => { if (!(x.of > 0)) return; const k = SKILLS[x.skill] ? x.skill : 'other'; m[k] = m[k] || { skill: k, name: SKILLS[k], got: 0, of: 0 }; m[k].got += x.got; m[k].of += x.of; });
  return Object.values(m).sort((a, b) => a.got / a.of - b.got / b.of || b.of - a.of);
}
// Marks lost, by reason: [{ reason, name, marks }], most first
export function lostStats(questions = []) {
  const m = {};
  questions.forEach(x => { const lost = (x.of || 0) - (x.got || 0); if (!(x.of > 0) || lost <= 0) return; const k = REASONS[x.lost] ? x.lost : 'knowledge'; m[k] = (m[k] || 0) + lost; });
  return Object.entries(m).map(([reason, marks]) => ({ reason, name: REASONS[reason], marks })).sort((a, b) => b.marks - a.marks);
}

/* ── Past tests with a result or a marked paper, for Progress, the parent's
   home and the hub (no Firebase). ── */
const todayLondon = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
// A result as a fraction (0 to 1): from the paper's marks, or "34/50", "68%" in the result text
export function pctOf(e, ins) {
  if (ins && Number(ins.of) > 0 && ins.got !== null && ins.got !== undefined) return Number(ins.got) / Number(ins.of);
  const r = String(e?.result || '');
  let m = r.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/); if (m && Number(m[2]) > 0) return Number(m[1]) / Number(m[2]);
  m = r.match(/(\d+(?:\.\d+)?)\s*%/); if (m) return Number(m[1]) / 100;
  return null;
}
// [{ e, ins, key, pct, day, subjectId, at }], latest first
export function pastTests(profile, today = todayLondon()) {
  const all = profile?.examInsights || {};
  return (profile?.plan?.exams || []).filter(e => e && e.start && (e.end || e.start) < today)
    .map(e => { const key = examKeyOf(e), ins = all[key] || null; return { e, ins, key, pct: pctOf(e, ins), day: e.end || e.start, subjectId: ins?.subjectId || e.subjectId || '', at: Number(ins?.at) || Number(e.resultAt) || 0 }; })
    .filter(t => t.e.result || t.ins)
    .sort((a, b) => (b.day > a.day ? 1 : b.day < a.day ? -1 : b.at - a.at));
}
// The newest test, if it's recent (its date, or when its paper or result was added, in the last `days`
// days) or its areas to work on are still in focus. Adds prev: the test before it in the same subject.
export function latestTest(profile, days = 30, now = Date.now()) {
  const list = pastTests(profile);
  const t = list.find(x => {
    const dayMs = new Date(x.day + 'T12:00:00').getTime();
    return now - Math.max(dayMs, x.at) < days * 86400000 || Number(x.ins?.focusUntil) > now;
  });
  if (!t) return null;
  return withPrev(t, list);
}
// The test before it in the same subject, and the change since
function withPrev(t, list) {
  const prev = t.subjectId && t.pct !== null ? list.find(x => x !== t && x.subjectId === t.subjectId && x.pct !== null && x.day <= t.day) : null;
  return { ...t, prev: prev || null, delta: prev ? Math.round((t.pct - prev.pct) * 100) : null };
}
// The latest round of tests, not just the newest one (Dec 2026): schools often test several
// subjects over the same week or two, so this is every test within `span` days of the newest
// recent one, plus any older one whose areas to work on are still in focus. Latest first.
export function recentTests(profile, { days = 30, span = 14, now = Date.now() } = {}) {
  const list = pastTests(profile);
  const latest = latestTest(profile, days, now);
  if (!latest) return [];
  const from = new Date(latest.day + 'T12:00:00').getTime() - span * 86400000;
  return list.filter(x => new Date(x.day + 'T12:00:00').getTime() >= from || Number(x.ins?.focusUntil) > now)
    .map(x => withPrev(x, list));
}
