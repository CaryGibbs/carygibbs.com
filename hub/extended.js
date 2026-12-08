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
5. Judge against what a strong student can write in the time the real exam allows (roughly a minute and a half per mark), not against a perfect answer. If an answer meets the top level's descriptor overall, it belongs in the top level even if some points could be developed further; use the mark within the level to reflect that.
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

// Subject-specific rules for writing and checking (lessons from the 8 Dec content run)
// Eduqas A level set-product topic names (the pack's own topics)
const EDUQAS_SET_PRODUCT = /\b(tide|kiss of the vampire|daily mirror|the times|super\.? ?human|wateraid)\b/i;

export function subjectRules(subj = {}, topic = '') {
  const name = `${subj?.name || ''}`, level = `${subj?.level || ''}`, board = `${subj?.examBoard || ''}`;
  const rules = ['Any data, figures or tables must be internally consistent and realistic: check every number against the others and against the science or economics.'];
  if (/gcse/i.test(level) && /(science|biology|chemistry|physics)/i.test(name)) rules.push('GCSE: the question must not need Higher-tier-only content for the top level. Higher-only points may appear in indicative content marked "(Higher tier)" as optional credit.');
  // Eduqas: the pack has a topic for each set product, so a question on that topic may name it (8 Dec 2026, Cary).
  // Only that product, and only features that don't depend on a dated edition.
  const eduqasSet = /media/i.test(name) && /eduqas|wjec/i.test(board) && EDUQAS_SET_PRODUCT.test(`${topic}`);
  if (eduqasSet) rules.push(`Media Studies (Eduqas): this topic is a set product ("${topic}"), so the question may name it and ask students to analyse it, and the top-band answer must analyse it closely and accurately, with specific detail, linked to theory and context. Use only features that are stable across editions: for print adverts and film posters, the product itself; for newspapers, the paper as a whole (ownership, industry, regulation, audiences, political stance, typical style and content), never a dated front page or edition. Never name or depend on any other set product.`);
  else if (/media/i.test(name)) rules.push('Media Studies: the set (close study) products change, so never name, quote or depend on a specific set product. Use either an unseen product described in words within the question, or ask the student to refer to set products they have studied. Where the top-band answer refers to set products, describe them in general terms without naming them, and put the close analysis into the unseen product or the theory.');
  return rules.length ? `\nSubject rules:\n- ${rules.join('\n- ')}\n` : '';
}

export function extWritePrompt({ topic, notes, subj, pack, count = 2, avoid = [] }) {
  const about = [subj?.level, subj?.examBoard, subj?.name].filter(Boolean).join(' ') || 'GCSE';
  return `You are a senior examiner writing ORIGINAL exam-style extended questions for ${about}${pack?.specCode ? ` (specification ${pack.specCode})` : ''}, topic "${topic}".

Topic notes (stay within this content and the specification; do not drift into neighbouring topics):
${notes}

Write ${count} different extended questions on this topic, in the style and command words of this board's real papers, but written by you: never copy or closely paraphrase a real past paper question, mark scheme or examiner's exemplar. ${TARIFF_HINT}
${subjectRules(subj, topic)}${avoid.length ? `\nThe topic already has these extended questions, so write different ones:\n- ${avoid.slice(0, 20).join('\n- ')}\n` : ''}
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

${subjectRules(subj, topic)}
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
  {
    name: 'AQA GCSE Biology · 6 marks', subj: { level: 'GCSE', examBoard: 'AQA', name: 'Biology' },
    q: { type: 'short', ext: true, marks: 6, question: 'Describe how a student could investigate the effect of light intensity on the rate of photosynthesis in pondweed.',
      levels: [
        { lvl: 3, from: 5, to: 6, desc: 'A coherent, detailed method that would produce valid results: how light intensity is changed, how the rate is measured, and at least two control variables, in a logical order.' },
        { lvl: 2, from: 3, to: 4, desc: 'A method with the main steps that could produce some results: changes light intensity and measures something, with some control of variables. Some steps may be missing or out of order.' },
        { lvl: 1, from: 1, to: 2, desc: 'Simple, relevant statements about the investigation, but not a workable method.' }],
      indicative: ['place pondweed in a test tube or beaker of water', 'lamp placed at different distances, e.g. 10, 20, 30, 40 cm, measured with a ruler', 'leave to adjust for a few minutes at each distance', 'count bubbles per minute, or collect gas in a measuring cylinder or gas syringe', 'keep temperature constant, e.g. water bath or heat shield, or LED lamp', 'add sodium hydrogencarbonate so carbon dioxide is not limiting', 'same pondweed, same length', 'repeat and calculate a mean'] },
    cases: [
      { expect: 6, tol: 1, level: 3, answer: 'Put a 5 cm piece of pondweed in a boiling tube of water with a little sodium hydrogencarbonate so carbon dioxide is not limiting. Place a lamp 10 cm away, measured with a ruler, and put a beaker of water between the lamp and the tube as a heat shield so the temperature stays the same. Leave it for 5 minutes to adjust, then count the number of bubbles released in 1 minute, or collect the oxygen in an upturned measuring cylinder and read the volume. Repeat with the lamp at 20, 30, 40 and 50 cm. Use the same piece of pondweed and the same lamp throughout, and keep the room dark apart from the lamp. Repeat each distance three times and calculate a mean rate.' },
      { expect: 3, tol: 1, level: 2, answer: 'Put some pondweed in water and shine a lamp on it. Count the bubbles for a minute. Then move the lamp further away and count the bubbles again. Keep the temperature the same.' },
      { expect: 1, tol: 1, level: 1, answer: 'Plants need light to photosynthesise so more light means more photosynthesis.' },
    ],
  },
  {
    name: 'AQA GCSE Chemistry · 6 marks', subj: { level: 'GCSE', examBoard: 'AQA', name: 'Chemistry' },
    q: { type: 'short', ext: true, marks: 6, question: 'Describe how to make pure, dry crystals of copper sulfate from copper oxide and dilute sulfuric acid.',
      levels: [
        { lvl: 3, from: 5, to: 6, desc: 'A coherent method in a logical order that would produce pure, dry crystals: reacting excess copper oxide with warmed acid, removing the excess by filtering, and crystallising and drying the product.' },
        { lvl: 2, from: 3, to: 4, desc: 'A method with most of the main steps that would produce crystals, but with a step missing or out of order, or little detail.' },
        { lvl: 1, from: 1, to: 2, desc: 'Simple, relevant statements, e.g. that the reactants are mixed or that the solution is heated, but not a workable method.' }],
      indicative: ['measure dilute sulfuric acid into a beaker and warm it gently', 'add copper oxide a little at a time, stirring', 'until it is in excess / no more dissolves', 'filter to remove the excess copper oxide', 'heat the filtrate in an evaporating basin to evaporate some water, until crystals start to form', 'leave to cool and crystallise', 'pat crystals dry with filter paper or leave in a warm place'] },
    cases: [
      { expect: 6, tol: 1, level: 3, answer: 'Measure 50 cm³ of dilute sulfuric acid into a beaker and warm it gently on a tripod and gauze. Add copper oxide one spatula at a time, stirring, until no more dissolves and some black solid is left, so the copper oxide is in excess and all the acid has reacted. Filter the mixture to remove the excess copper oxide, collecting the blue copper sulfate solution in an evaporating basin. Heat the solution gently to evaporate some of the water until crystals start to form at the edge, then leave it to cool so crystals form slowly. Pour off the remaining solution and pat the crystals dry between filter paper.' },
      { expect: 3, tol: 1, level: 2, answer: 'Add copper oxide to sulfuric acid and stir. Filter it. Then heat the solution and leave it to form crystals.' },
      { expect: 1, tol: 1, level: 1, answer: 'Mix the copper oxide and the acid together and you get copper sulfate and water.' },
    ],
  },
  {
    name: 'AQA GCSE Physics · 6 marks', subj: { level: 'GCSE', examBoard: 'AQA', name: 'Physics' },
    q: { type: 'short', ext: true, marks: 6, question: 'Describe how a student could find the specific heat capacity of a metal block using an electric heater.',
      levels: [
        { lvl: 3, from: 5, to: 6, desc: 'A coherent, detailed method that would give a valid result: the measurements needed and how to take them, and how the specific heat capacity is calculated from them, including reducing energy losses.' },
        { lvl: 2, from: 3, to: 4, desc: 'A method with the main measurements (mass, temperature change, energy or power and time), but with some detail missing, or no clear link to how the result is calculated.' },
        { lvl: 1, from: 1, to: 2, desc: 'Simple, relevant statements, e.g. heat the block and measure the temperature, but not a workable method.' }],
      indicative: ['measure the mass of the block on a balance', 'heater and thermometer in the holes in the block', 'measure the starting temperature', 'joulemeter, or ammeter and voltmeter with a stopwatch (E = VIt or E = Pt)', 'heat for a set time, e.g. 10 minutes, and record the final temperature', 'insulate the block to reduce energy losses', 'c = ΔE ÷ (m × Δθ)'] },
    cases: [
      { expect: 6, tol: 1, level: 3, answer: 'Measure the mass of the metal block with a balance. Put the heater and a thermometer into the holes in the block, with a drop of water in the thermometer hole for good contact, and wrap the block in insulation to reduce energy lost to the surroundings. Record the starting temperature. Connect the heater to a power supply with an ammeter in series and a voltmeter in parallel, switch on and start a stopwatch. After 10 minutes, record the current, the potential difference and the highest temperature reached. Work out the energy transferred using E = V × I × t, and the temperature change. Then calculate the specific heat capacity using c = E ÷ (m × temperature change).' },
      { expect: 3, tol: 1, level: 2, answer: 'Weigh the block. Put the heater and thermometer in it and measure the temperature. Turn on the heater for 10 minutes and measure the temperature again. Use the joulemeter to find the energy. Then work out the specific heat capacity.' },
      { expect: 1, tol: 1, level: 1, answer: 'Heat the block with the heater and see how hot it gets.' },
    ],
  },
  {
    name: 'AQA A level Economics · 9 marks', subj: { level: 'A level', examBoard: 'AQA', name: 'Economics' },
    q: { type: 'short', ext: true, marks: 9, question: 'Explain how a tax on sugary drinks could reduce the market failure caused by their overconsumption. Refer to a diagram in your answer.',
      levels: [
        { lvl: 3, from: 7, to: 9, desc: 'A well-developed explanation with a clear chain of reasoning: identifies the market failure (negative externality of consumption or demerit good), explains why the free market overconsumes, and explains how the tax raises price and moves consumption towards the social optimum, with an accurate diagram described. Good use of economic terms.' },
        { lvl: 2, from: 4, to: 6, desc: 'Some explanation of the market failure and of how the tax affects price and quantity, but the chain of reasoning is incomplete, or the diagram is missing or not clearly linked. Some economic terms used correctly.' },
        { lvl: 1, from: 1, to: 3, desc: 'Limited understanding: simple statements, e.g. that the tax makes drinks dearer so people buy fewer, with little or no link to market failure.' }],
      indicative: ['negative externality of consumption: health costs to third parties, e.g. NHS', 'demerit good: imperfect information, consumers underestimate the harm', 'free market quantity where MPB = MPC is above the socially optimal quantity where MSB = MSC', 'welfare loss triangle', 'tax shifts supply left by the amount of the tax, price rises, quantity falls towards the social optimum', 'ideally the tax equals the marginal external cost', 'effect depends on price elasticity of demand: inelastic demand means a small fall in quantity', 'tax revenue could fund health education'] },
    cases: [
      { expect: 8, tol: 1, level: 3, answer: 'Sugary drinks are a demerit good with a negative externality of consumption. Consumers base decisions on their marginal private benefit, but drinking a lot of sugar leads to obesity and tooth decay, which impose costs on third parties such as the NHS and taxpayers, and on lost output. So the marginal social benefit is below the marginal private benefit. Consumers may also underestimate the long-run harm (imperfect information). On a diagram with price on the vertical axis and quantity on the horizontal, the free market is at Q1 where MPB meets supply (MPC), but the social optimum is Q* where MSB meets MPC, which is lower. The gap gives a welfare loss triangle between MPB and MSB from Q* to Q1. A tax shifts the supply curve up and to the left by the amount of the tax, raising the price from P1 to P2 and cutting quantity from Q1 towards Q*. If the tax is set equal to the marginal external cost at Q*, the welfare loss is removed. However, the fall in quantity depends on price elasticity: demand for sugary drinks may be fairly inelastic, so the tax may mainly raise revenue, which could be used for health campaigns.' },
      { expect: 5, tol: 1, level: 2, answer: 'Sugary drinks cause obesity which costs the NHS money, so there is a negative externality and they are overconsumed in the free market. A tax increases the cost to firms so the supply curve shifts to the left. This makes the price go up and the quantity demanded falls, so people drink fewer sugary drinks. On the diagram, supply shifts from S1 to S2 and the price rises from P1 to P2. This reduces the market failure because fewer drinks are consumed.' },
      { expect: 2, tol: 1, level: 1, answer: 'A tax makes sugary drinks more expensive so people will buy less of them, which is better for their health.' },
    ],
  },
  {
    name: 'AQA A level Economics · 15 marks', subj: { level: 'A level', examBoard: 'AQA', name: 'Economics' },
    q: { type: 'short', ext: true, marks: 15, question: 'Assess the likely effects of a large increase in the national minimum wage on the market for low-paid workers.',
      levels: [
        { lvl: 5, from: 13, to: 15, desc: 'Well-organised, developed analysis of the likely effects, using relevant theory, with perceptive evaluation that weighs the factors the outcome depends on and reaches a supported conclusion.' },
        { lvl: 4, from: 10, to: 12, desc: 'Good analysis of the likely effects using relevant theory, with some reasoned evaluation, though it may not be fully developed or balanced.' },
        { lvl: 3, from: 7, to: 9, desc: 'Reasonable analysis of some effects with some evaluation, though the analysis may be one-sided or the evaluation limited and asserted.' },
        { lvl: 2, from: 4, to: 6, desc: 'Some relevant analysis but with weaknesses, e.g. confused use of theory, and little or no evaluation.' },
        { lvl: 1, from: 1, to: 3, desc: 'Limited understanding: simple statements with little or no relevant analysis.' }],
      indicative: ['minimum wage set above equilibrium: quantity of labour demanded falls, supply rises, unemployment / excess supply of labour', 'size of effect depends on wage elasticity of demand for labour (share of labour costs, substitutes, elasticity of demand for the product)', 'monopsony employers: a minimum wage can raise both wages and employment', 'higher incomes for those in work, less poverty, more incentive to work', 'productivity / efficiency wage effects, lower staff turnover', 'firms may cut hours, training or benefits, raise prices, or automate', 'young and low-skilled workers and low-wage regions most affected', 'depends on size of rise relative to median wage and state of the economy; UK evidence suggests small employment effects so far'] },
    cases: [
      { expect: 14, tol: 1, level: 5, answer: 'In a competitive labour market, a minimum wage set above the equilibrium wage creates an excess supply of labour. Firms move up their demand curve and employ fewer workers, while more people want to work at the higher wage, so unemployment rises from the gap between the quantity supplied and demanded. Those who keep their jobs gain higher incomes, which reduces in-work poverty and strengthens incentives to work rather than claim benefits. How much employment falls depends on the wage elasticity of demand for labour. In sectors such as hospitality, labour is a large share of costs and machines like self-service kiosks are a close substitute, so demand is elastic and job losses could be significant; in care work, where labour is hard to replace, demand is more inelastic. Firms might also respond by cutting hours, training or overtime rather than jobs, or by passing costs on as higher prices, which could reduce demand for their products and so derived demand for labour. However, many low-paid labour markets have monopsony features: a large employer such as a supermarket in a small town faces an upward-sloping supply curve and pays below the marginal revenue product. A minimum wage set between the monopsony wage and the competitive wage can raise both pay and employment, because the firm no longer has to raise wages for everyone to attract an extra worker. Higher pay may also raise productivity and lower staff turnover, as efficiency wage theory suggests, offsetting part of the cost. Overall, the effect depends on how large the rise is relative to the median wage, how much monopsony power employers have, and the state of the economy. UK evidence since 1999 suggests employment effects have been small, but a very large rise, especially for young workers in low-wage regions, is more likely to cause job losses, so the size and pace of the increase matter most.' },
      { expect: 8, tol: 1, level: 3, answer: 'If the minimum wage rises above the equilibrium wage, firms will demand less labour because it costs more, and more people will want to work, so there will be unemployment. On a diagram the wage rises from W1 to W2 and the quantity of labour demanded falls from Q1 to Q2. However workers who keep their jobs will earn more, which reduces poverty and may make them more motivated and productive. Firms might also put up their prices to cover the higher wages, which could cause inflation. Some firms could replace workers with machines. On the other hand, if the rise is small it may not have much effect on unemployment. Overall a large increase is likely to cause some unemployment but helps low-paid workers who keep their jobs.' },
      { expect: 3, tol: 1, level: 1, answer: 'A higher minimum wage means workers get paid more so they are better off. But firms might have to sack some workers because they cannot afford them.' },
    ],
  },
  {
    name: 'AQA A level Economics · 25 marks', subj: { level: 'A level', examBoard: 'AQA', name: 'Economics' },
    q: { type: 'short', ext: true, marks: 25, question: 'Evaluate the view that the Bank of England should rely mainly on changes in interest rates to achieve the government\'s macroeconomic objectives.',
      levels: [
        { lvl: 5, from: 21, to: 25, desc: 'A well-organised answer with developed, relevant analysis of the issues and sustained, perceptive evaluation throughout. Strengths and weaknesses of interest rate policy are weighed against alternatives, reaching a well-supported judgement. Good use of theory and relevant evidence.' },
        { lvl: 4, from: 16, to: 20, desc: 'Good analysis of the issues with evaluation that is reasoned, though it may not be sustained or fully balanced. A judgement is reached with some support.' },
        { lvl: 3, from: 11, to: 15, desc: 'Reasonable analysis of some of the issues, with some evaluation, but it may be one-sided, lack depth or be asserted rather than reasoned.' },
        { lvl: 2, from: 6, to: 10, desc: 'Some relevant knowledge and analysis, with weaknesses in the use of theory and little or no evaluation.' },
        { lvl: 1, from: 1, to: 5, desc: 'Limited knowledge and understanding, mostly simple descriptive statements with little analysis.' }],
      indicative: ['objectives: low and stable inflation (2% CPI target), growth, low unemployment, balance of payments', 'transmission mechanism: borrowing, saving, asset prices and wealth, exchange rate, expectations, AD', 'strengths: MPC independence and credibility, flexible, can change quickly, anchors expectations', 'weaknesses: time lags (up to 18 to 24 months), uncertain transmission, zero lower bound', 'cannot deal well with cost-push / supply shocks (e.g. 2022 energy prices): trade-off between inflation and growth', 'conflicts: higher rates strengthen pound, worsen trade balance, raise mortgage costs, affect distribution', 'alternatives: quantitative easing / tightening, fiscal policy, supply-side policies for long-run growth', 'judgement: interest rates suit demand-side inflation control but need fiscal and supply-side policy alongside'] },
    cases: [
      { expect: 23, tol: 2, level: 5, answer: 'The government\'s main macroeconomic objectives are low and stable inflation, with a 2% CPI target set for the Bank of England, steady economic growth, low unemployment and a sustainable balance of payments. Since 1997 the independent Monetary Policy Committee has used Bank Rate as its main tool. Changing interest rates affects aggregate demand through several channels. A rise in Bank Rate increases the cost of borrowing for households and firms, so consumption on credit and investment fall. It increases the reward for saving, raises mortgage payments for those on variable rates, and reduces asset prices such as houses and shares, creating a negative wealth effect. It also tends to attract hot money and appreciate the pound, making exports dearer and imports cheaper. Together these shift AD to the left, reducing demand-pull inflation. Because the MPC is independent, its decisions are credible and help anchor inflation expectations, which keeps wage demands moderate and makes the target self-reinforcing. Interest rates can also be changed at each meeting, which is far quicker than changing taxes or spending.\n\nHowever, there are strong reasons not to rely mainly on interest rates. First, there are long and variable time lags: the full effect on inflation can take 18 months to two years, so the Bank may be responding to yesterday\'s problem. Second, the transmission mechanism is uncertain: with more mortgages on fixed rates, a rise in Bank Rate now takes longer to affect spending. Third, interest rates are poorly suited to cost-push inflation. In 2022, inflation rose above 11% mainly because of energy and food prices after the invasion of Ukraine. Raising rates could not lower world gas prices; it reduced inflation mainly by cutting demand, which risked recession and higher unemployment, showing a short-run trade-off between objectives along the Phillips curve. Fourth, at the zero lower bound, as after 2009 and in 2020, rates could not be cut further, so the Bank had to use quantitative easing to lower long-term interest rates and support demand. Higher rates also have distributional effects, hurting mortgage holders and helping savers, and a stronger pound can worsen the current account.\n\nOther policies are needed alongside. Fiscal policy can target support at particular groups, such as the Energy Price Guarantee, and can be more powerful in a deep recession when monetary policy is constrained, though it is slower and can raise government debt. Supply-side policies, such as investment in skills and infrastructure, shift LRAS to the right and are the only way to raise the trend rate of growth and reduce inflationary pressure in the long run, though they take years to work.\n\nIn conclusion, interest rates should remain the main tool for keeping inflation close to target when inflation is caused by excess demand, because they are flexible, credible and politically independent. But relying mainly on them is not enough to achieve all the objectives: they are blunt, slow and weak against supply shocks, and cannot raise long-run growth. The best approach is interest rates for short-run demand management, supported by QE at the lower bound, fiscal policy in severe downturns and supply-side policies for long-term growth.' },
      { expect: 13, tol: 2, level: 3, answer: 'The Bank of England uses interest rates to control inflation, which has a target of 2%. If inflation is too high, the Bank raises interest rates. This makes borrowing more expensive, so people and firms borrow and spend less, and saving becomes more attractive. This lowers consumption and investment, so aggregate demand falls and inflation comes down. It can also make the pound stronger, which makes imports cheaper. Interest rates are good because the Bank is independent from the government, so it can make decisions without worrying about elections, and rates can be changed quickly.\n\nHowever, interest rates have problems. They take a long time to work, maybe up to two years. Raising interest rates can also lower economic growth and increase unemployment, so there is a conflict between objectives. In 2022 inflation was very high because of energy prices, and raising interest rates did not stop energy prices rising. When interest rates were already near zero after 2008, the Bank could not cut them any more, so it used quantitative easing instead.\n\nThe government can also use fiscal policy, such as changing taxes and spending, and supply-side policies like training to improve growth.\n\nIn conclusion, interest rates are useful for controlling inflation but the Bank should not rely only on them, and other policies are needed too.' },
      { expect: 4, tol: 2, level: 1, answer: 'The Bank of England changes interest rates. Higher interest rates mean people spend less and save more. This is good for stopping inflation. The government also wants growth and low unemployment. I think the Bank should use interest rates because they work.' },
    ],
  },
  {
    name: 'Eduqas A level Media Studies · 15 marks', subj: { level: 'A level', examBoard: 'Eduqas', name: 'Media Studies' },
    q: { type: 'short', ext: true, marks: 15, question: 'Unseen print product: a full-page magazine advert for a fictional outdoor clothing brand, Ridgeline. A young woman in a red waterproof jacket stands alone on a snowy mountain summit at sunrise, arms raised, looking out at the view. She takes up the right-hand third of the page; the rest is open sky and peaks. The brand name RIDGELINE is in bold white capitals across the top. The slogan "Go further." is in small, handwritten-style script at the bottom left, above the website address. A small logo of a mountain outline sits in the bottom right corner.\n\nExplore how media language creates meaning in this advert. Refer to Barthes\' ideas about semiotics in your answer.',
      levels: [
        { lvl: 5, from: 13, to: 15, desc: 'Excellent, detailed analysis of how media language creates meaning, covering a range of elements (images, layout, typography, colour, codes and conventions). Barthes\' ideas are applied accurately and purposefully to explain connotation and myth. Precise terminology throughout.' },
        { lvl: 4, from: 10, to: 12, desc: 'Good, clear analysis of how several elements of media language create meaning. Barthes\' ideas are applied with some accuracy. Mostly accurate terminology.' },
        { lvl: 3, from: 7, to: 9, desc: 'Satisfactory analysis of some elements of media language, with some explanation of meaning, though it may lapse into description. Some reference to Barthes, which may be generalised. Some appropriate terminology.' },
        { lvl: 2, from: 4, to: 6, desc: 'Basic analysis, mostly descriptive, with limited explanation of meaning. Little or no relevant use of Barthes. Limited terminology.' },
        { lvl: 1, from: 1, to: 3, desc: 'Minimal analysis; largely description of the advert with little understanding of how meaning is made.' }],
      indicative: ['denotation and connotation: summit, sunrise, raised arms connote achievement, freedom, new beginnings', 'red jacket against white snow and blue sky: colour contrast draws the eye, connotes energy and boldness', 'use of negative space and rule of thirds: the vast landscape connotes adventure and scale', 'lone figure: individualism; the brand is positioned as helping the consumer achieve', 'bold sans-serif capitals connote strength and reliability; handwritten slogan connotes personal, authentic voice', 'imperative slogan "Go further." directly addresses the audience', 'conventions of print advertising: brand name, slogan, logo, website, anchoring image', 'Barthes: myth of adventure and self-improvement naturalised; the jacket is linked to an ideology of freedom; anchorage of the image by the slogan'] },
    // Strong answer on the Level 4/5 boundary: judged on the mark only
    cases: [
      { expect: 13, tol: 1, level: null, answer: 'The advert uses media language to construct the brand as the key to achievement and freedom. At the level of denotation, Barthes would say the image simply shows a woman on a mountain at sunrise, but its connotations are much richer. The summit connotes the end of a difficult journey and success, while the sunrise connotes a new beginning and optimism. Her raised arms are a conventional code of triumph, so the image tells a micro-narrative of challenge and victory without any words. The red jacket is the only strong warm colour in a palette of white snow and blue sky, so it becomes the focal point. Red connotes energy, confidence and danger overcome, and it also quietly foregrounds the product. The layout follows the rule of thirds, placing her in the right-hand third and leaving a large area of negative space filled with sky and peaks. This connotes scale, openness and the possibility of adventure, and makes the viewer share her view. Because she is alone, the advert draws on an ideology of individualism: success is personal and earned. Typography reinforces this. RIDGELINE is in bold, white sans-serif capitals, connoting strength, clarity and reliability, qualities we want in outdoor clothing. In contrast, the slogan "Go further." is in a handwritten-style script, which connotes a personal, authentic voice, as if it were advice from a friend. The imperative mode addresses the reader directly and invites them to identify with the woman. The slogan also acts as anchorage, fixing the preferred reading of the image as being about pushing your limits. The advert follows the conventions of print advertising, with a brand name, slogan, logo and web address, and the small mountain logo echoes the landscape, creating a brand identity. Overall, in Barthes\' terms the advert creates a myth: that buying a jacket is linked to freedom, courage and self-improvement, and it makes this consumerist message seem natural.' },
      { expect: 8, tol: 1, level: 3, answer: 'The advert shows a woman standing on top of a mountain with her arms in the air. This shows she has achieved something and makes the audience feel inspired. Barthes said images have denotations and connotations. The denotation is a woman on a mountain and the connotation is success and freedom. The red jacket stands out against the white snow, which makes us look at the product. The brand name is in big white capital letters at the top so it is the first thing you see, and the slogan "Go further." tells the audience what to do. The sunrise could connote a new start. There is a lot of empty space in the picture which shows how big the mountains are. The logo and website are at the bottom, which is a convention of adverts. The advert wants people to buy the jacket so they can have adventures too.' },
      { expect: 2, tol: 1, level: 1, answer: 'The advert is for a clothing brand called Ridgeline. There is a woman on a mountain in a red coat. It is sunrise. The name is at the top and the slogan says go further. It makes you want to buy the coat.' },
    ],
  },
  {
    name: 'Eduqas A level Media Studies · 30 marks', subj: { level: 'A level', examBoard: 'Eduqas', name: 'Media Studies' },
    q: { type: 'short', ext: true, marks: 30, question: 'Evaluate the view that magazines construct representations of gender that reflect the social and cultural contexts in which they were produced. Refer to the set magazine products you have studied and to relevant theory in your answer.',
      levels: [
        { lvl: 5, from: 25, to: 30, desc: 'Excellent, sustained evaluation with a coherent line of reasoning. Detailed, accurate analysis of representations in the set products, with perceptive links to social and cultural contexts. Theory is used critically and purposefully. A well-supported judgement on the view.' },
        { lvl: 4, from: 19, to: 24, desc: 'Good evaluation with a clear line of reasoning. Representations in the set products are analysed with relevant examples and links to contexts. Theory is applied accurately. A supported judgement.' },
        { lvl: 3, from: 13, to: 18, desc: 'Satisfactory evaluation that may be uneven. Some analysis of representations with examples, and some links to contexts, though these may be generalised. Some relevant use of theory. A judgement may be asserted rather than supported.' },
        { lvl: 2, from: 7, to: 12, desc: 'Basic, mostly descriptive response with limited evaluation. Few relevant examples and little link to context. Theory is missing or misunderstood.' },
        { lvl: 1, from: 1, to: 6, desc: 'Minimal response with little understanding of representation or context.' }],
      indicative: ['historical mainstream women\'s magazines: domestic femininity, homemaking, beauty and romance, reflecting post-war expectations and the economic role of advertisers', 'changing contexts: second-wave feminism, women in work, later consumer culture and individualism', 'contemporary or alternative magazines may challenge or negotiate dominant ideologies of gender', 'selection and construction: cover images, cover lines, mode of address, advertising, features', 'theory: Gauntlett (identity, pick and mix), van Zoonen (gender as discourse), hooks (intersectionality), Hall (representation and stereotyping), Butler (performativity)', 'evaluation: representations reflect contexts but also shape them; industry and audience factors (advertising revenue, target audience) also matter', 'judgement on how far the view holds'] },
    cases: [
      // Without naming set products (they change), close detail is limited, so this sits in Level 4
      { expect: 21, tol: 2, level: 4, answer: 'The view is largely persuasive, because the representations of gender in the set magazines are clearly shaped by the values of their time, but it needs qualifying: magazines do not simply reflect contexts, they actively construct and reinforce them, and industry pressures matter just as much.\n\nThe 1960s mainstream women\'s magazine I studied constructs femininity around the home, appearance and romance. The cover shows a smiling, conventionally attractive young woman in direct address, and the cover lines promise recipes, knitting patterns and advice on keeping a husband happy. Inside, features on cooking and housework sit beside advertisements for cleaning products and cosmetics. This reflects the post-war context, when many women were expected to leave work on marriage and the ideal of the housewife was promoted by government, advertisers and the wider culture. Using Hall, we can see these representations as constructions that make one version of womanhood seem natural, and van Zoonen would argue that gender here is a discourse that changes over time: the magazine presents domestic femininity as common sense. However, the magazine is also a product of its industry. Its income depended on advertisers selling domestic and beauty products, so it had an economic incentive to address women as consumers in the home. The representation reflects context, but it also serves commercial interests.\n\nIn contrast, the more recent alternative magazine I studied represents gender as diverse and fluid, with features on identity, activism and non-binary people, and a mode of address that treats the reader as politically engaged. This reflects a context of fourth-wave feminism, social media activism and greater visibility of LGBTQ+ identities. Gauntlett\'s idea that audiences construct identities from a range of media messages helps to explain why such magazines offer multiple ways of being rather than one ideal. bell hooks\' work on intersectionality is useful too: the magazine considers how gender interacts with race and class, which the 1960s magazine ignores entirely, reflecting the narrow, white, middle-class assumptions of its time. Butler\'s idea of gender as performative is close to the magazine\'s own ideology.\n\nYet the view has limits. Even in the 1960s, the magazine was beginning to include features about women\'s careers and independence, showing that it negotiated change rather than simply mirroring a fixed context. Similarly, the alternative magazine does not reflect the mainstream context of its time, where many popular magazines still sell beauty ideals; it deliberately challenges it, because its niche audience and different funding model allow it to. So representations reflect the context of the magazine\'s target audience and business model as much as society as a whole.\n\nOverall, magazines do construct gender in ways that reflect their social and cultural contexts, but they also help to shape those contexts, and the industry and audience behind each publication determine which aspects of a context are reflected.' },
      { expect: 15, tol: 2, level: 3, answer: 'I agree with this view to a large extent. The old women\'s magazine from the 1960s shows women as housewives. The cover has a smiling woman and the cover lines are about cooking, knitting and fashion. This reflects the time because women were expected to stay at home and look after the family and not have careers. There are also lots of adverts for things like washing powder and make-up, which shows that women were seen as consumers.\n\nHall said that representations are constructed and are not just reality. This shows the magazine chose to show women in this way. Van Zoonen says gender is constructed and changes over time, which fits because women today are shown differently.\n\nThe newer magazine I studied shows gender in a more modern way, with articles about different identities and politics. This reflects the modern context where people are more accepting of different genders and sexualities. Gauntlett says people pick and mix their identities from the media.\n\nHowever, not all magazines reflect their contexts in the same way, because some magazines today still show women in stereotypical ways. So I think the view is mostly true but magazines are also trying to sell to an audience.' },
      { expect: 4, tol: 2, level: 1, answer: 'Magazines show men and women in different ways. Old magazines had women cooking and cleaning. New magazines are more modern. This is because times have changed. I agree with the statement.' },
    ],
  },,
  // Set-product question (8 Dec 2026): naming the set product lets a strong answer analyse it closely,
  // so the top-band answer we wrote should now reach Level 5
  {
    "name": "Eduqas A level Media Studies · set product · 30 marks",
    "subj": {
      "level": "A level",
      "examBoard": "Eduqas",
      "name": "Media Studies"
    },
    "q": {
      "type": "short",
      "ext": true,
      "marks": 30,
      "question": "Read the description of an unseen film poster. 'Hunger Moon' (2023) is a British vampire film released on a streaming service. Its poster shows a young woman vampire in a red leather jacket standing in the centre of the frame, looking straight at the viewer, with a crossbow resting on her shoulder. Behind her is a city skyline at night under a full moon. A young man stands slightly behind her, glancing nervously over his shoulder. The colours are deep blue and neon red. The title is in clean, white sans-serif capitals, with a single drop of blood falling from the first O in MOON. The tagline reads: 'She was never the one who needed saving.' A '15' certificate and the streaming service's logo appear in the credits block at the bottom.\n\nTo what extent do the representations of power and vulnerability in the set film poster for Kiss of the Vampire (1963) and the Hunger Moon poster reflect the social and cultural contexts in which they were made? In your answer you should compare the two posters, make judgements and draw conclusions, and refer to relevant theories.",
      "levels": [
        {
          "lvl": 5,
          "from": 25,
          "to": 30,
          "desc": "Excellent, perceptive comparison of the representations of power and vulnerability in both posters, with detailed, accurate analysis of the set product and the unseen poster. Contexts are explained in depth and integrated throughout. Judgements and conclusions are well reasoned and fully supported. Theory is applied accurately and purposefully."
        },
        {
          "lvl": 4,
          "from": 19,
          "to": 24,
          "desc": "Good, clear comparison with accurate, relevant detail from both posters. Contexts are explained and mostly well linked to the representations. Judgements and conclusions are reasoned and supported. Theory is applied with understanding."
        },
        {
          "lvl": 3,
          "from": 13,
          "to": 18,
          "desc": "Satisfactory comparison with some relevant detail, which may be uneven between the two posters. Some explanation of context. Judgements and conclusions are attempted but only partly supported. Some relevant use of theory."
        },
        {
          "lvl": 2,
          "from": 7,
          "to": 12,
          "desc": "Basic, mostly descriptive response with limited comparison and limited, sometimes inaccurate, detail. Little explanation of context. Judgements are asserted rather than supported. Theory is minimal or misapplied."
        },
        {
          "lvl": 1,
          "from": 1,
          "to": 6,
          "desc": "Minimal response with little relevant reference to either poster and little or no comparison, context or theory."
        }
      ],
      "indicative": [
        "Kiss of the Vampire: the female vampire bares her teeth, raises an arm in a fist-like gesture and bites a kneeling male victim with throat exposed, so female power is linked with monstrosity",
        "the women in pale dresses, one held by the arm, are passive and vulnerable (Van Zoonen)",
        "the male vampire's defensive gesture and the submissive male victim disturb expected male dominance",
        "early 1960s context: the contraceptive pill, more women in paid work, campaigns for equal pay; anxiety about change",
        "Hammer gothic horror for a mass cinema audience; male stars billed first",
        "Hunger Moon: central position, direct address and crossbow make the woman the active hero; the nervous young man is vulnerable",
        "contemporary context: fourth-wave feminism, #MeToo, demand for female-led genre films, streaming audiences",
        "anchorage: the tagline rejects the damsel-in-distress convention; the 1963 title stresses 'kiss'",
        "both repeat genre conventions (moon, blood, red against dark colours) with difference (Neale)",
        "judgement: the 1963 powerful woman is monstrous, Hunger Moon's is heroic; 'empowerment' is also a selling point"
      ]
    },
    "cases": [
      {
        "expect": 27,
        "tol": 3,
        "level": 5,
        "answer": "Both posters represent women as powerful and men as vulnerable, which might suggest little has changed since 1963. However, I would argue that the meaning of that power is very different in each poster, and that the difference reflects the social and cultural contexts in which they were made.\n\nIn Kiss of the Vampire, the female vampire is the most active figure. She bares her teeth and raises one arm in a fist-like gesture as she bites a male victim, who kneels with his head thrown back and his throat exposed. This reverses the usual horror convention of a male monster attacking a woman, and the male vampire's defensive gesture, with his arm thrown across his body, adds to the sense that conventional male power is under threat. Yet her power is represented as monstrous: it is bloody, animalistic and dangerous. The other women, in pale dresses, one held by the arm, are passive and vulnerable, so the poster still relies on the stereotype of the woman as victim. The title emphasises 'kiss', linking female power to seduction rather than strength.\n\nThis reflects the early 1960s. Women were beginning to gain sexual freedom with the arrival of the contraceptive pill, more were entering paid work and campaigns for equal pay were growing. Van Zoonen argues that representations of gender are constructed and change with context, and the poster can be read as expressing anxiety about these changes: the newly powerful woman appears as a threat to men. Hammer was targeting a mass cinema audience with familiar gothic thrills, and the billing of male stars first shows that the industry still placed men at the top.\n\nHunger Moon also places a woman at the centre, but her power is heroic. She stands in the middle of the frame and looks directly at the viewer, a confident mode of address, and the crossbow on her shoulder makes her the hunter rather than the hunted. The young man glancing nervously behind her takes the vulnerable role that women usually occupy. The tagline, 'She was never the one who needed saving', anchors this preferred reading, directly rejecting the damsel-in-distress convention that Kiss of the Vampire still uses for its other women.\n\nThis reflects a contemporary context shaped by fourth-wave feminism and the #MeToo movement, and by audience demand for female-led action and horror. Gauntlett argues that the media now offer a wider range of identities and role models, and the Hunger Moon heroine offers young women an active, admirable model of power rather than a warning.\n\nThere are continuities, though. Both posters use the conventions of the vampire genre, such as the moon, blood and red set against dark colours, so in Neale's terms each repeats familiar codes to reassure the audience about the genre while offering a difference. In Kiss of the Vampire the difference is the powerful female vampire; in Hunger Moon it is the female vampire as hero. Using Lévi-Strauss, both are built on an opposition between powerful and vulnerable, but Hunger Moon reverses which gender sits on each side without making the woman monstrous.\n\nIt is also important not to overstate the progress. Hunger Moon is a commercial product, and 'empowerment' is a selling point for a streaming audience, so its representation reflects what will appeal to its target audience as well as wider social change. Its heroine is still young and stylishly dressed, so some traditional expectations about how women should look remain.\n\nIn conclusion, both posters reflect their contexts to a large extent. Kiss of the Vampire shows female power through the lens of early 1960s anxiety, as something exciting but dangerous, while Hunger Moon shows it through contemporary feminist values, as something heroic. The comparison suggests that what has changed most is not whether women are shown as powerful, but whether that power is represented as a threat or as something to admire."
      },
      {
        "expect": 15,
        "tol": 2,
        "level": 3,
        "answer": "Both posters show women with power but in different ways. In Kiss of the Vampire the female vampire is biting a man, which is unusual because normally the man is the monster and the woman is the victim. This shows women having power. But the other women are wearing pale dresses and look scared, so they are shown as weak and stereotypical. The poster uses bats, a castle and blood, which are conventions of horror.\n\nThis reflects the 1960s because women were starting to get more freedom then, for example more women were working. Van Zoonen says gender is constructed and changes over time.\n\nIn Hunger Moon the woman is in the centre holding a crossbow and looking at the audience, so she is shown as strong and in control. The man behind her looks nervous, so he is the weak one. The tagline 'She was never the one who needed saving' shows that she is not a damsel in distress. This reflects today's society where there is more equality and feminism. Gauntlett says the media now gives more varied role models.\n\nBoth posters use red and the moon to show they are vampire films. Overall I think both posters reflect their contexts, but Hunger Moon shows women as more powerful than Kiss of the Vampire does."
      },
      {
        "expect": 3,
        "tol": 2,
        "level": 1,
        "answer": "Both posters are about vampires. In the old poster there are bats and a castle. In the new poster there is a woman with a crossbow. The new one is more modern because women are stronger now. I think they both reflect their time."
      }
    ]
  }
];

// Is a check result close enough?
export function checkPassed(c, r) {
  return Math.abs((r.score ?? -99) - c.expect) <= (c.tol ?? 1) && (c.level == null || r.level === c.level);
}
