// ============================================================
// LOBE LIMPET: maths questions marked for method (Medly gap 5)
// A "show your method" question (type 'method') can carry a mark scheme in
// the style of GCSE and A level maths papers:
//   scheme: [{ code: 'M1', desc: 'what earns it' }, { code: 'A1', desc: '…' }, { code: 'B1', … }]
//     M = method (a correct method, even if the arithmetic slips)
//     A = accuracy (a correct answer that depends on the method mark before it)
//     B = independent (a correct result on its own)
//     the number is the marks it's worth (M2 = 2 marks)
//   marks: total, answer (final answer, if there is one; '' for "show that"),
//   method: a full worked solution.
// Students type their working, or (Plus) take a photo of handwritten working,
// which is read and marked against the scheme. Used by quiz.html and the
// Admin tools in exam-questions.js.
// ============================================================

export const isSchemed = q => q?.type === 'method' && Array.isArray(q.scheme) && q.scheme.length > 0;
export const codeMarks = code => Math.max(1, Number(String(code || '').match(/(\d+)\s*$/)?.[1]) || 1);
export const schemeTotal = scheme => (scheme || []).reduce((n, s) => n + codeMarks(s.code), 0);

export function schemeToText(scheme = []) { return scheme.map(s => `${s.code}: ${s.desc}`).join('\n'); }
export function schemeFromText(text = '') {
  return String(text).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^([MAB]\d+)\s*[:.\-–—)]\s*(.+)$/i);
    return m ? { code: m[1].toUpperCase(), desc: m[2].trim() } : null;
  }).filter(Boolean);
}
// Problems with a scheme: [] if fine
export function schemeProblems(scheme, marks) {
  const p = [];
  if (!scheme?.length) return ['No mark scheme'];
  if (schemeTotal(scheme) !== Number(marks)) p.push(`The marks in the scheme add up to ${schemeTotal(scheme)}, not ${marks}`);
  if (scheme.some(s => !/^[MAB]\d+$/.test(s.code))) p.push('Each mark needs a code like M1, A1 or B1');
  return p;
}

const RULES = `How maths examiners mark (follow exactly):
- M marks are for a correct method applied to the right numbers or expressions. A slip in arithmetic after a correct method keeps the M mark.
- A marks are for correct answers or results. An A mark can only be given if the M mark it follows was given (it "depends" on it).
- B marks are for a correct result on its own, independent of method.
- Follow-through: if an earlier value is wrong but the later method is correct and used consistently, the later M marks can still be given (not the A marks that need the correct value).
- A correct final answer with no working: give the marks only if the question doesn't ask for working ("show that", "show your working", "use algebra", "prove" questions need the working). For "show that" questions, the answer is given, so all the marks are for the working.
- Don't give marks for a step that isn't shown or clearly implied. Judge the mathematics, not the layout or notation: typed working may use * or x for times, / for divide, ^ for powers, sqrt(), and may be on one line.`;

const FORMAT = (q, photo) => `{${photo ? '"transcript":"the working exactly as written in the photo, line by line (use \\\\n between lines); write [unclear] for anything you can\'t read",' : ''}"awarded":[${(q.scheme || []).map(s => `{"code":"${s.code}","got":true,"why":"a few words"}`).join(',')}],"feedback":"2-3 sentences for the student: what was right, and exactly where it went wrong (quote the step), and the next step to fix it."}`;

// The marking prompt (text). For a photo, use photoContent() to add the picture.
export function schemedPrompt(q, answer, working, subj = {}, { photo = false } = {}) {
  const about = [subj.level, subj.examBoard, subj.name].filter(Boolean).join(' ') || 'maths';
  return `You are an experienced ${about} examiner, marking one question against its mark scheme.

Question (${q.marks} marks): ${q.question}
${q.answer ? `Correct final answer: ${q.answer}${(q.alternatives || []).length ? ` (also accept: ${q.alternatives.join('; ')})` : ''}\n` : ''}Mark scheme:
${(q.scheme || []).map(s => `${s.code}: ${s.desc}`).join('\n')}
${q.method ? `A worked solution: ${q.method}\n` : ''}
${RULES}

The student's final answer: ${JSON.stringify(String(answer || '(none given)'))}
${photo ? "The student's working is in the photo. First read it carefully into the transcript, then mark what you read. If the photo is unreadable or isn't maths working for this question, give no marks and say so in the feedback." : `The student's working (typed): ${JSON.stringify(String(working || '(none)'))}`}

For each mark in the scheme, say whether it is awarded. Respond ONLY with a JSON object in this exact format (no markdown, no backticks):
${FORMAT(q, photo)}`;
}
export function photoContent(prompt, jpegBase64) {
  return [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpegBase64 } }, { type: 'text', text: prompt }];
}

// Turn the marker's reply into a score, enforcing the scheme (A marks need their M mark)
export function scoreSchemed(q, r) {
  const scheme = q.scheme || [];
  // Match the marker's list to the scheme in order (codes repeat: M1, A1, M1, A1…)
  const left = (r?.awarded || []).filter(a => a && a.code).map(a => ({ code: String(a.code).toUpperCase(), got: !!a.got, why: String(a.why || '') }));
  let lastM = true, score = 0;
  const lines = scheme.map(s => {
    const k = left.findIndex(a => a.code === s.code.toUpperCase());
    const g = k >= 0 ? left.splice(k, 1)[0] : { got: false, why: '' };
    let ok = g.got;
    if (s.code[0] === 'M') lastM = ok;
    if (s.code[0] === 'A' && !lastM) ok = false;   // an A mark depends on the M mark before it
    if (ok) score += codeMarks(s.code);
    return { code: s.code, desc: s.desc, got: ok, why: g.why };
  });
  const outOf = schemeTotal(scheme) || Number(q.marks) || 1;
  return { score: Math.min(score, outOf), outOf, lines, feedback: String(r?.feedback || ''), transcript: String(r?.transcript || '') };
}

// Shrink a photo to a JPEG (base64, no prefix), longest side ~1600px
export function shrinkPhoto(file, long = 1600) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, long / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
    };
    img.onerror = () => rej(new Error("That photo couldn't be opened. Try a JPG or PNG."));
    img.src = URL.createObjectURL(file);
  });
}

/* ── Writing them (Admin) ─────────────────────────────────── */
export function methodWritePrompt({ topic, notes, subj, pack, count = 2, avoid = [] }) {
  const about = [subj?.level, subj?.examBoard, subj?.name].filter(Boolean).join(' ') || 'GCSE Maths';
  return `You are a senior examiner writing ORIGINAL multi-mark maths questions for ${about}${pack?.specCode ? ` (specification ${pack.specCode})` : ''}, topic "${topic}".

Topic notes (stay within this content and the specification):
${notes}

Write ${count} different questions in the style of this board's real papers, but your own: never copy or closely paraphrase a real past paper question or mark scheme. Each is worth 3 to 8 marks and needs working (solve, find, show that, prove, a short multi-step problem). Use numbers that work out cleanly. No diagrams: if a figure is needed, describe it fully in words.
${avoid.length ? `\nThe topic already has these questions, so write different ones:\n- ${avoid.slice(0, 20).join('\n- ')}\n` : ''}
For each give:
- "question": the question as printed, with any data it needs. No marks in the text. Use plain text maths: x^2, sqrt(3), (2x + 1)/(x - 3), pi, ln, e^x, integral notation in words if needed.
- "marks": the total.
- "answer": the final answer in its simplest exact form, or "" for a "show that" or "prove" question.
- "alternatives": other forms of the answer that would be accepted (e.g. a decimal to 3 s.f.), may be empty.
- "scheme": the mark scheme in this board's style, a list of marks with codes M1, A1, B1 (or M2, B2 for 2-mark steps) and what earns each, in order. The marks must add up to "marks". Each A mark follows the M mark it depends on.
- "method": a full, correct worked solution, step by step, matching the scheme.
- "cmd": the command word (Solve, Find, Show that, Prove, Calculate, Determine).

Check your own mathematics carefully: every answer and every step must be correct.

Respond ONLY with JSON (no markdown, no backticks): {"questions":[{"question":"…","marks":5,"answer":"…","alternatives":[],"scheme":[{"code":"M1","desc":"…"},{"code":"A1","desc":"…"}],"method":"…","cmd":"Solve"}]}`;
}

export function methodCheckPrompt({ topic, subj, pack, questions }) {
  const about = [subj?.level, subj?.examBoard, subj?.name].filter(Boolean).join(' ') || 'GCSE Maths';
  return `You are a principal examiner checking draft maths questions for ${about}${pack?.specCode ? ` (${pack.specCode})` : ''}, topic "${topic}", before students see them.

For each question, FIRST solve it yourself from scratch, independently, without looking at the given answer. Then compare.
Check:
1. Your answer matches the given answer (or the "show that" result is true and provable as set).
2. The worked solution is correct at every step.
3. The mark scheme fits the question and the worked solution, the codes are M/A/B in this board's style, A marks follow their M marks, and the marks add up to the total.
4. It is on the specification for this board and level, and in this topic.
5. The question is clear, answerable without a diagram, and original.

Drafts:
${JSON.stringify(questions.map((q, i) => ({ n: i + 1, question: q.question, marks: q.marks, answer: q.answer, scheme: q.scheme, method: q.method })))}

Rules for your reply:
- "issues" lists PROBLEMS only, never things that are correct or fine.
- Wording preferences that wouldn't change a mark are not issues.
- "ok" is true when there are no issues.

Respond ONLY with JSON (no markdown, no backticks): {"checks":[{"n":1,"yourAnswer":"…","ok":true,"issues":["each real problem; empty if none"],"fix":"one sentence, or empty"}]}`;
}

export function tidyMethodDraft(d) {
  const scheme = (Array.isArray(d.scheme) ? d.scheme : []).map(s => ({ code: String(s.code || '').toUpperCase().trim(), desc: String(s.desc || '').trim() })).filter(s => /^[MAB]\d+$/.test(s.code) && s.desc);
  const marks = Math.max(2, Math.min(15, Math.round(Number(d.marks)) || schemeTotal(scheme) || 4));
  return { type: 'method', question: String(d.question || '').trim(), marks, answer: String(d.answer ?? '').trim(),
    alternatives: (Array.isArray(d.alternatives) ? d.alternatives : []).map(String).map(s => s.trim()).filter(Boolean).slice(0, 6),
    scheme, method: String(d.method || '').trim(), cmd: String(d.cmd || '').trim().slice(0, 40),
    markScheme: scheme.map(s => `${s.code}: ${s.desc}`).join('\n') };
}

/* ── Maths marking check (Admin) ─────────────────────────────
   Working we wrote, marked by us, run through the real marking. Pass = the
   same total, or within 1 on 6+ mark questions. */
export const METHOD_CHECKS = [
  {
    name: 'A level Maths · quadratic inequality · 5 marks', subj: { level: 'A level', examBoard: 'Edexcel', name: 'Maths' },
    q: { type: 'method', marks: 5, question: 'Find the set of values of x for which 2x^2 - 5x - 3 > 0 and 3x - 2 < 10.', answer: 'x < -1/2 or 3 < x < 4', alternatives: ['{x : x < -0.5} ∪ {x : 3 < x < 4}'],
      scheme: [{ code: 'M1', desc: 'Attempts to find the critical values of 2x^2 - 5x - 3 = 0 (factorises or uses the formula)' }, { code: 'A1', desc: 'Critical values x = -1/2 and x = 3' }, { code: 'M1', desc: 'Chooses the outside region for the quadratic: x < -1/2 or x > 3' }, { code: 'B1', desc: 'Solves 3x - 2 < 10 to get x < 4' }, { code: 'A1', desc: 'Correct combined set: x < -1/2 or 3 < x < 4' }],
      method: '2x^2 - 5x - 3 = (2x + 1)(x - 3) = 0, so x = -1/2 or x = 3. The quadratic is positive outside the roots: x < -1/2 or x > 3. 3x - 2 < 10 gives 3x < 12, so x < 4. Both: x < -1/2 or 3 < x < 4.' },
    cases: [
      { expect: 5, tol: 0, answer: 'x < -1/2 or 3 < x < 4', working: '2x^2 - 5x - 3 = (2x+1)(x-3) so roots -1/2 and 3. positive outside so x < -1/2 or x > 3. 3x - 2 < 10 -> 3x < 12 -> x < 4. combine: x < -1/2 or 3 < x < 4' },
      { expect: 3, tol: 1, answer: '-1/2 < x < 3', working: '(2x+1)(x-3) > 0, x = -1/2, x = 3, so -1/2 < x < 3. And 3x < 12 so x < 4.' },
      { expect: 0, tol: 0, answer: 'x > 4', working: 'x > 4' },
    ],
  },
  {
    name: 'A level Maths · differentiation, stationary point · 6 marks', subj: { level: 'A level', examBoard: 'AQA', name: 'Maths' },
    q: { type: 'method', marks: 6, question: 'A curve has equation y = x^3 - 6x^2 + 9x + 2. Find the coordinates of the stationary points of the curve and determine the nature of each one.', answer: '(1, 6) maximum and (3, 2) minimum', alternatives: [],
      scheme: [{ code: 'M1', desc: 'Differentiates: at least two terms of dy/dx correct' }, { code: 'A1', desc: 'dy/dx = 3x^2 - 12x + 9' }, { code: 'M1', desc: 'Sets dy/dx = 0 and solves the quadratic' }, { code: 'A1', desc: 'x = 1 and x = 3, with y = 6 and y = 2' }, { code: 'M1', desc: 'Uses the second derivative (or a sign test) to find the nature' }, { code: 'A1', desc: '(1, 6) is a maximum and (3, 2) is a minimum, with correct reasoning' }],
      method: 'dy/dx = 3x^2 - 12x + 9 = 3(x - 1)(x - 3) = 0, so x = 1 or 3. y(1) = 1 - 6 + 9 + 2 = 6; y(3) = 27 - 54 + 27 + 2 = 2. d2y/dx2 = 6x - 12: at x = 1 it is -6 < 0, so maximum; at x = 3 it is 6 > 0, so minimum.' },
    cases: [
      { expect: 6, tol: 1, answer: '(1,6) max, (3,2) min', working: 'dy/dx = 3x^2 - 12x + 9 = 0 -> x^2 - 4x + 3 = 0 -> (x-1)(x-3)=0 so x=1, x=3. y = 1-6+9+2 = 6, y = 27-54+27+2 = 2. d2y/dx2 = 6x - 12. x=1: -6 so max. x=3: 6 so min.' },
      { expect: 4, tol: 1, answer: '(1,6) and (3,2)', working: 'dy/dx = 3x^2 - 12x + 9, = 0 when x = 1 or x = 3. y = 6 and y = 2.' },
      { expect: 2, tol: 1, answer: 'x = 2', working: 'dy/dx = 3x^2 - 12x + 9 = 0, x^2 - 4x + 3 = 0, x = 2' },
    ],
  },
];
export function methodCheckPassed(c, r) { return Math.abs((r?.score ?? -99) - c.expect) <= (c.tol ?? 0); }
