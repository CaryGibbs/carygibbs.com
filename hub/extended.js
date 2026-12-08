// ============================================================
// LOBE LIMPET: exam-style (extended) questions, marked in levels
// A longer written answer (type 'short', usually 6 marks or more) can carry
// an exam-board-style mark scheme:
//   levels:     [{ lvl: 3, from: 5, to: 6, desc: 'What a level 3 answer does' }, …] (top first)
//   indicative: ['a point a good answer might make', …]   (not a checklist)
//   topBand:    an example answer that would reach the top level (written by us,
//               never copied from an exam board)
//   ext: true   (shown as "Exam-style" in the quiz type picker)
// markScheme still holds a plain-text version, so older copies of the app
// (and anything else that reads markScheme) keep working.
// Used by quiz.html (marking, the top-band answer) and exam-questions.js
// (Admin: writing, checking and approving them).
// ============================================================

export const isExtended = q => q?.type === 'short' && Array.isArray(q.levels) && q.levels.length > 0;

// Levels, top first, cleaned: [{ lvl, from, to, desc }]
export function levelsOf(q) {
  return (q?.levels || [])
    .map(l => ({ lvl: Math.round(Number(l.lvl)) || 0, from: Math.max(0, Math.round(Number(l.from)) || 0), to: Math.round(Number(l.to)) || 0, desc: String(l.desc || '').trim() }))
    .filter(l => l.lvl > 0 && l.to >= l.from && l.desc)
    .sort((a, b) => b.lvl - a.lvl);
}

// "Level 3 (5–6 marks): descriptor", one a line (the Admin editor's text box)
export function levelsToText(levels = []) {
  return levels.map(l => `Level ${l.lvl} (${l.from === l.to ? l.from : `${l.from}–${l.to}`} mark${l.to === 1 ? '' : 's'}): ${l.desc}`).join('\n');
}
export function levelsFromText(text = '') {
  const out = [];
  String(text).split('\n').map(s => s.trim()).filter(Boolean).forEach(line => {
    const m = line.match(/^(?:level|l)\s*(\d+)\s*[(\[]?\s*(\d+)\s*(?:[-–—to]+\s*(\d+))?\s*(?:marks?)?\s*[)\]]?\s*[:.\-–—]?\s*(.+)$/i);
    if (m) out.push({ lvl: +m[1], from: +m[2], to: +(m[3] || m[2]), desc: m[4].trim() });
  });
  return out.sort((a, b) => b.lvl - a.lvl);
}

// Problems with a level scheme (for the editor and the checks): [] if fine
export function levelProblems(levels, marks) {
  const p = [];
  const ls = levelsOf({ levels });
  if (!ls.length) return ['No levels'];
  if (ls[0].to !== marks) p.push(`The top level should end at ${marks} marks`);
  const asc = ls.slice().reverse();
  if (asc[0].from > 1) p.push('The bottom level should start at 1 mark (0 is for no creditworthy material)');
  for (let i = 1; i < asc.length; i++) if (asc[i].from !== asc[i - 1].to + 1) p.push(`Level ${asc[i].lvl} should start at ${asc[i - 1].to + 1}`);
  return p;
}

// Plain-text mark scheme from the levels and indicative content (stored in markScheme)
export function plainScheme(q) {
  const ind = (q.indicative || []).filter(Boolean);
  return [ind.length ? 'Indicative content: ' + ind.join('; ') + '.' : '', levelsToText(levelsOf(q))].filter(Boolean).join('\n');
}

// Which model marks it: longer answers need the more careful model
export const EXT_MODEL = 'claude-sonnet-5-5';
export const extModelFor = q => (Number(q?.marks) >= 9 ? EXT_MODEL : null);   // null: the task's chosen model

/* ── Marking ─────────────────────────────────────────────────
   As examiners do: decide the level that best fits the whole answer, then
   the mark within it (top of the level if it fully meets the descriptor,
   bottom if it only just does). Indicative content is a guide, not a
   checklist: other valid points get credit. The score is kept inside the
   chosen level's range afterwards (see clampToLevel). */
export function extMarkingPrompt(q, answer, subj, { plus, spellingRules = '', spag = false } = {}) {
  const ls = levelsOf(q), marks = Number(q.marks) || ls[0]?.to || 6;
  const level = subj?.level || 'GCSE';
  const about = [level, subj?.examBoard, subj?.name].filter(Boolean).join(' ');
  const ind = (q.indicative || []).filter(Boolean);
  const format = `{"level":2,"score":${Math.ceil(marks / 2)},"outOf":${marks},"feedback":"2-3 sentences: why it is in this level, naming what the answer does well and what holds it back."${plus
    ? `,"covered":["each creditworthy point or skill the answer shows, in a few words"],"missed":["the most important things missing or underdeveloped"],"toFull":"One or two sentences: exactly what would lift this answer to the top of the top level."`
    : ''}${spag ? `,"spag":{"band":"High, Intermediate, Threshold or Not yet","feedback":"One or two sentences, with one specific example to fix."}` : ''}}`;
  return `You are an experienced ${about} examiner, marking a student's answer to an extended exam-style question with a levels-based mark scheme.

Question (${marks} marks): ${q.question}

Levels-based mark scheme:
${ls.map(l => `Level ${l.lvl} (${l.from}-${l.to} marks): ${l.desc}`).join('\n')}
0 marks: nothing worthy of credit.
${ind.length ? `\nIndicative content (a guide to points a good answer might make; it is NOT a checklist, and other valid points get credit):\n- ${ind.join('\n- ')}\n` : ''}
Student's answer:
"""
${answer}
"""

How to mark:
1. Read the whole answer. Decide which level descriptor best fits it overall (best fit, as examiners do: an answer does not need every feature of a level). An answer that is wrong, irrelevant or blank gets 0.
2. Then choose the mark within that level: the top of the level if it fully meets the descriptor, the bottom if it only just does.
3. Judge the quality of the knowledge, application, analysis and evaluation the descriptors ask for, not the length. Do not reward repetition or padding.
4. Be fair but rigorous, like a real examiner. Don't be generous to be kind.
${spellingRules}${spag ? `
Also assess spelling, punctuation and grammar (SPaG) separately: High, Intermediate, Threshold or Not yet. SPaG does not change the ${marks}-mark score.` : ''}

Respond ONLY with a JSON object in this exact format (no markdown, no backticks):
${format}`;
}

// Keep a mark inside the level the marker chose (and inside 0..marks)
export function clampToLevel(q, r) {
  const ls = levelsOf(q), marks = Number(q.marks) || ls[0]?.to || 6;
  let score = Math.max(0, Math.min(marks, Math.round(Number(r.score) || 0)));
  const lv = ls.find(l => l.lvl === Math.round(Number(r.level)));
  if (lv && score > 0) score = Math.max(lv.from, Math.min(lv.to, score));
  const level = score === 0 ? 0 : (ls.find(l => score >= l.from && score <= l.to)?.lvl ?? (lv?.lvl || 0));
  return { ...r, score, outOf: marks, level };
}

/* ── Writing them (Admin) ───────────────────────────────────── */
// The mark tariffs each subject's papers use for extended answers, as a guide
// for the writer (it picks what fits the subject and level).
export const TARIFF_HINT = `Use the extended mark tariffs this board actually sets for this subject and level, for example: GCSE sciences 6 marks (levels of response); OCR A level Biology A and Chemistry A 6 marks (level of response, Papers 1 to 3); GCSE Geography (AQA) 6 and 9 marks; GCSE History (AQA) 8, 12 and 16 marks; GCSE English Literature (AQA) 30 marks; A level Economics (AQA) 9, 15 and 25 marks; A level Economics A (Edexcel) 8, 10, 12, 15 and 25 marks; A level Media Studies 15 to 30 marks. Never set extended levels questions for maths.`;

export function extWritePrompt({ topic, notes, subj, pack, count = 2, avoid = [] }) {
  const about = [subj?.level, subj?.examBoard, subj?.name].filter(Boolean).join(' ') || 'GCSE';
  return `You are a senior examiner writing ORIGINAL exam-style extended questions for ${about}${pack?.specCode ? ` (specification ${pack.specCode})` : ''}, topic "${topic}".

Topic notes (stay within this content and the specification; do not drift into neighbouring topics):
${notes}

Write ${count} different extended questions on this topic, in the style and command words of this board's real papers, but written by you: never copy or closely paraphrase a real past paper question, mark scheme or examiner's exemplar. ${TARIFF_HINT}
${avoid.length ? `\nThe topic already has these extended questions, so write different ones:\n- ${avoid.slice(0, 20).join('\n- ')}\n` : ''}
For each question give:
- "question": the question as it would appear on the paper, with any short context or data it needs. No mark value in the text.
- "marks": the mark value.
- "levels": the levels-based mark scheme in this board's style, top level first, covering 1 to "marks" with no gaps or overlaps (e.g. 6 marks: Level 3 5-6, Level 2 3-4, Level 1 1-2). Each descriptor says what an answer at that level does (knowledge, application, analysis, evaluation and the quality of the line of reasoning, as this board describes them).
- "indicative": 5 to 10 indicative content points, accurate and on the specification.
- "topBand": an example answer that would get full marks: accurate, specific, written as a strong student would write it in the time available (roughly 25 to 40 words per mark), using the subject's terminology. It must meet the top level descriptor.
- "cmd": the command word (e.g. Explain, Evaluate, Discuss, Assess, "To what extent").

Respond ONLY with JSON (no markdown, no backticks): {"questions":[{"question":"…","marks":6,"cmd":"Explain","levels":[{"lvl":3,"from":5,"to":6,"desc":"…"},{"lvl":2,"from":3,"to":4,"desc":"…"},{"lvl":1,"from":1,"to":2,"desc":"…"}],"indicative":["…"],"topBand":"…"}]}`;
}

// A second pass that checks each question before an admin sees it
export function extCheckPrompt({ topic, subj, pack, questions }) {
  const about = [subj?.level, subj?.examBoard, subj?.name].filter(Boolean).join(' ') || 'GCSE';
  return `You are a principal examiner checking draft exam-style questions for ${about}${pack?.specCode ? ` (${pack.specCode})` : ''}, topic "${topic}", before students see them. Be strict.

For each question, check:
1. On the specification for this board and level, and in this topic (not a neighbouring one).
2. The command word and mark value fit this board's real papers for this subject.
3. The levels are in this board's style, cover 1 to the mark value with no gaps or overlaps, and each descriptor is clear.
4. Every indicative content point is accurate.
5. The example top-band answer is accurate throughout and would genuinely reach the top of the top level.
6. It reads as original, not a copy of a real past paper question.

Drafts:
${JSON.stringify(questions.map((q, i) => ({ n: i + 1, question: q.question, marks: q.marks, levels: q.levels, indicative: q.indicative, topBand: q.topBand })))}

Rules for your reply:
- "issues" lists PROBLEMS only. Never list things that are correct or fine (no "the data are correct", "the level is right", "it does not copy a past paper").
- Don't list a missing Level 0 or "no creditworthy response" band: the app always gives 0 marks for that.
- A point is only an issue if it is inaccurate, off the specification, would make a marker give the wrong mark, or makes the question unanswerable or unfair. Wording preferences and small tightenings that wouldn't change a mark are not issues.
- "ok" is true when there are no issues.

Respond ONLY with JSON (no markdown, no backticks): {"checks":[{"n":1,"ok":true,"issues":["each real problem, specific; empty if none"],"fix":"one sentence on the fix, or empty"}]}`;
}

// Tidy what the writer sent back into stored fields
export function tidyDraft(d) {
  const marks = Math.max(2, Math.min(40, Math.round(Number(d.marks)) || 6));
  const levels = levelsOf({ levels: d.levels });
  const indicative = (Array.isArray(d.indicative) ? d.indicative : []).map(s => String(s).trim()).filter(Boolean).slice(0, 14);
  const q = { type: 'short', ext: true, question: String(d.question || '').trim(), marks, marksBy: 'ai', levels, indicative,
    topBand: String(d.topBand || '').trim(), cmd: String(d.cmd || '').trim().slice(0, 40) };
  q.markScheme = plainScheme(q);
  return q;
}

/* ── Marking check (Admin → Settings) ────────────────────────
   Answers we wrote at known marks, run through the real marking prompt
   whenever the prompt or the model changes. Passes if the level matches
   and the mark is within the tolerance. */
export const MARKING_CHECKS = [
  {
    name: 'OCR A level Biology A · 6 marks', subj: { level: 'A level', examBoard: 'OCR', name: 'Biology A' },
    q: { type: 'short', ext: true, marks: 6, question: 'A student investigated the effect of temperature on the activity of the enzyme trypsin, which digests the protein casein in milk. Explain how temperature affects the rate of this reaction, and describe how the student could carry out a valid investigation.',
      levels: [
        { lvl: 3, from: 5, to: 6, desc: 'A detailed explanation of the effect of temperature using kinetic energy, collisions and denaturation of the active site AND a detailed, valid method with the independent, dependent and controlled variables. The line of reasoning is clear and logically structured.' },
        { lvl: 2, from: 3, to: 4, desc: 'Explains the effect of temperature with some reference to collisions or denaturation AND describes a method with some control of variables. The line of reasoning has some structure.' },
        { lvl: 1, from: 1, to: 2, desc: 'A simple statement about temperature and rate OR a basic method. The information is basic and communicated in an unstructured way.' }],
      indicative: ['as temperature rises, molecules have more kinetic energy', 'more frequent successful collisions between enzyme and substrate, more enzyme-substrate complexes', 'above the optimum, hydrogen and ionic bonds break and the tertiary structure changes', 'the active site changes shape so the substrate no longer fits (denatured)', 'water baths at a range of temperatures, e.g. 20-60 °C', 'time for the milk to go clear, or use a colorimeter', 'control pH with a buffer, same volumes and concentrations of enzyme and casein', 'equilibrate solutions before mixing, repeats and means'] },
    cases: [
      { expect: 6, tol: 1, level: 3, answer: 'As temperature increases, the enzyme and casein molecules gain kinetic energy, so they move faster and collide more often. More successful collisions form more enzyme-substrate complexes, so the rate increases up to the optimum. Above the optimum, the extra vibration breaks the hydrogen and ionic bonds holding the tertiary structure, so the active site changes shape and is no longer complementary to casein. The enzyme is denatured and the rate falls quickly. To investigate, set up water baths at 20, 30, 40, 50 and 60 °C. Put separate tubes of 5 cm³ of 1% trypsin and 5 cm³ of milk in each bath for 5 minutes so they reach the temperature, then mix and time how long it takes for the milk to go clear, or measure absorbance with a colorimeter. Keep the pH constant with a pH 8 buffer and use the same volumes and concentrations each time. Repeat three times at each temperature and calculate a mean, then work out the rate as 1/time.' },
      { expect: 3, tol: 1, level: 2, answer: 'When it gets hotter the enzyme works faster because the molecules collide more. If it gets too hot the enzyme is denatured and stops working. The student should put the milk and trypsin in water baths at different temperatures and time how long it takes for the milk to go clear. They should keep the amount of milk the same.' },
      { expect: 1, tol: 1, level: 1, answer: 'Enzymes work best at body temperature. The student could heat the milk.' },
    ],
  },
  {
    name: 'AQA GCSE Geography · 9 marks', subj: { level: 'GCSE', examBoard: 'AQA', name: 'Geography' },
    q: { type: 'short', ext: true, marks: 9, question: '"The effects of a tectonic hazard are always greater in a lower income country than in a higher income country." Use examples to evaluate this statement.',
      levels: [
        { lvl: 3, from: 7, to: 9, desc: 'Thorough evaluation of the statement, weighing primary and secondary effects in places at different levels of development. Detailed, well-chosen examples are used throughout to support a clear, justified judgement about how far the statement is true.' },
        { lvl: 2, from: 4, to: 6, desc: 'Clear understanding of the effects of tectonic hazards and how development can affect them, with some evaluation. Examples are used but may lack detail or be unevenly developed. A judgement may be given but is only partly supported.' },
        { lvl: 1, from: 1, to: 3, desc: 'Basic understanding of the effects of tectonic hazards with limited or no evaluation. Examples are vague or missing. Any judgement is simple and unsupported.' }],
      indicative: ['primary effects (deaths, injuries, buildings destroyed) and secondary effects (disease, fires, unemployment)', 'LIC example, e.g. Nepal 2015: about 9,000 deaths, poorer building standards', 'HIC example, e.g. Japan 2011 or Italy 2009: higher economic cost', 'economic cost is often higher in HICs because property and infrastructure are worth more', 'loss of life is usually higher in LICs: weaker building codes, fewer emergency services', 'magnitude, depth, population density and time of day also matter', 'judgement: largely true for loss of life, less true for economic cost, so "always" is too strong'] },
    cases: [
      { expect: 8, tol: 1, level: 3, answer: 'The statement is largely true for the human effects but not for economic effects, so "always" is too strong. In Nepal (an LIC) in 2015, a magnitude 7.8 earthquake killed about 9,000 people because many buildings were made of unreinforced brick and rescue teams struggled to reach remote villages, and secondary effects like landslides and lack of clean water made it worse. In comparison, Italy (an HIC) had a magnitude 6.3 earthquake at L\'Aquila in 2009 and about 300 people died, because buildings and emergency services were better, although some older buildings still collapsed. However, the economic cost was much higher in Japan in 2011, around $235 billion, because the tsunami destroyed expensive infrastructure and the Fukushima nuclear plant, while Nepal\'s cost was about $5 billion. Other factors also matter: Japan\'s tsunami was so powerful that over 15,000 people died even in a rich country with good preparation. Overall, LICs usually suffer greater loss of life and longer recovery, but HICs often have greater economic losses, so the statement is only partly true.' },
      { expect: 5, tol: 1, level: 2, answer: 'I mostly agree. In Nepal in 2015 thousands of people died because the buildings were not built well and it is a poor country so it could not afford to help people quickly. In a richer country like Japan, buildings are made to withstand earthquakes and people practise drills so fewer people die. However richer countries can lose more money because their buildings cost more. So it is mostly true.' },
      { expect: 2, tol: 1, level: 1, answer: 'Poor countries have worse effects because they have less money and the houses fall down. Rich countries are fine.' },
    ],
  },
];

// Is a check result close enough?
export function checkPassed(c, r) {
  return Math.abs((r.score ?? -99) - c.expect) <= (c.tol ?? 1) && (c.level == null || r.level === c.level);
}
