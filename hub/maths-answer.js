// ============================================================
// LOBE LIMPET: maths answers and "show your method" questions
// (pure helpers, no Firebase, so they can be tested on their own)
//
// Number answers are compared as numbers, not letters, so "1,000",
// "1000" and "£1000.00" all match 1000, and "½" matches "1/2". Fractions
// are compared as written (3/4 is not 6/8): a question that accepts an
// equivalent fraction or a decimal lists it in its alternatives, the way
// KS2 mark schemes spell out what to accept.
//
// A "show your method" question (type 'method') has an answer box and a
// working box, like a 2-mark KS2 question:
//   right answer            → full marks (no AI needed)
//   wrong answer + working  → the AI checks the working for the method mark
//   wrong answer, no working → 0, and a nudge to show the method next time
// ============================================================

const VULGAR = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
  '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅐': '1/7', '⅑': '1/9', '⅒': '1/10' };

// Tidy a typed maths answer: no spaces in numbers, no thousands commas, no £ or
// units words, a proper minus sign, unicode fractions spelt out
export function tidyMaths(s = '') {
  let t = String(s).trim().toLowerCase()
    .replace(/[−–—]/g, '-');                    // minus signs
  // "1½" → "1 1/2"
  t = t.replace(/(\d)\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞⅐⅑⅒])/g, (m, d, f) => `${d} ${VULGAR[f]}`)
       .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞⅐⅑⅒]/g, f => VULGAR[f]);
  t = t.replace(/^£\s*/, '').replace(/\s*(p|pence|£)$/, '')
       .replace(/\s*(cm|mm|km|m|kg|g|ml|l|litres?|metres?|grams?|kilograms?|°c?|degrees)$/, '')
       .replace(/\s*%$/, '%');
  t = t.replace(/(\d),(?=\d{3}\b)/g, '$1')        // 1,000 → 1000
       .replace(/(\d) (?=\d{3}\b)(?!\d*\/)/g, '$1') // 1 000 → 1000 (not "1 1/2")
       .replace(/\s*\/\s*/g, '/')                 // 3 / 4 → 3/4
       .replace(/\s+/g, ' ').replace(/[.!]+$/, '').trim();
  return t;
}

// A plain number (whole or decimal, maybe negative or a percentage) → its value; else null
function numberValue(t) {
  const m = t.match(/^(-?)(\d*)(?:\.(\d+))?(%?)$/);
  if (!m || (!m[2] && !m[3])) return null;
  return Number(`${m[1]}${m[2] || '0'}${m[3] ? '.' + m[3] : ''}`);
}

// A fraction or mixed number, kept as written: "3/4", "2 1/3", "-1/2" → { w, n, d, neg }
function fractionParts(t) {
  const m = t.match(/^(-?)(?:(\d+) )?(\d+)\/(\d+)$/);
  if (!m || Number(m[4]) === 0) return null;
  return { neg: !!m[1], w: Number(m[2] || 0), n: Number(m[3]), d: Number(m[4]) };
}

// Is this answer a number or fraction (so it's compared as maths, not spelling)?
export function isMathsAnswer(a) {
  const t = tidyMaths(a);
  return numberValue(t) !== null || !!fractionParts(t);
}

// The value of a number, fraction or mixed number (not percentages); else null
function anyValue(t) {
  if (t.endsWith('%')) return null;
  const v = numberValue(t);
  if (v !== null) return v;
  const f = fractionParts(t);
  return f ? (f.neg ? -1 : 1) * (f.w + f.n / f.d) : null;
}

// Does the typed answer match one of the accepted answers?
// Numbers by value ("4.50" = "4.5"); fractions and mixed numbers exactly as written,
// apart from spacing ("2 1/3" = "2  1 / 3"); anything else after tidying.
// anyForm (a question's anyForm: true): any equivalent fraction, mixed number or
// exact decimal counts, as KS2 arithmetic mark schemes allow ("accept equivalent
// fractions or exact decimal equivalents"). Not for "simplify" questions.
export function sameMaths(typed, answers = [], { anyForm = false } = {}) {
  const t = tidyMaths(typed);
  if (!t) return false;
  const tv = numberValue(t), tf = fractionParts(t), ta = anyForm ? anyValue(t) : null;
  return answers.filter(a => a != null && String(a).trim() !== '').some(a => {
    const x = tidyMaths(a);
    if (ta !== null) { const xa = anyValue(x); if (xa !== null) return Math.abs(xa - ta) < 1e-9; }
    if (tv !== null) { const xv = numberValue(x); return xv !== null && Math.abs(xv - tv) < 1e-9 && (x.endsWith('%') === t.endsWith('%')); }
    if (tf) { const xf = fractionParts(x); return !!xf && xf.neg === tf.neg && xf.w === tf.w && xf.n === tf.n && xf.d === tf.d; }
    return x === t;
  });
}

// The method mark, the way KS2 mark schemes describe it
export const METHOD_RULE = 'If the final answer is wrong, award the method mark for a complete, correct method with no more than one arithmetic error. No method mark for a method that is incomplete, uses the wrong operation or misplaces place value (for example, forgetting the zero when multiplying by the tens digit).';

// Prompt for the AI: did this wrong answer's working earn the method mark?
// (Only asked when the answer is wrong and there is some working.)
export function methodPrompt(q, answer, working, about = 'Year 6 KS2 SATs maths') {
  const outOf = Math.max(1, (Number(q.marks) || 2) - 1);   // the answer was wrong, so at most this
  return `You are marking a ${about} question, the way a KS2 SATs marker would.

Question: ${q.question}
Correct answer: ${q.answer}
A correct method: ${q.method || '(not given)'}
${q.markScheme ? `What earns the method mark here: ${q.markScheme}\n` : ''}
The student's final answer was ${JSON.stringify(String(answer || '(none)'))}, which is wrong.
The student's working: ${JSON.stringify(String(working || ''))}

${METHOD_RULE}
The working was typed on a phone or computer, so it may be untidy, on one line, or use * or x for times and / for divide. Judge the mathematics, not the layout. Working that is only the final answer, or a guess, gets no mark.

Award up to ${outOf} method mark${outOf === 1 ? '' : 's'}. Then, in one or two short sentences a 10 year old understands, say what went right and exactly where it went wrong (quote the step, for example "36 × 4 is 144, not 134").

Respond ONLY with a JSON object in this exact format (no markdown, no backticks):
{"score":0,"outOf":${outOf},"feedback":"..."}`;
}

// Score a method question once the AI has replied (or not): { got, of, how, feedback }
export function methodResult(q, answerRight, ai = null) {
  const of = Math.max(1, Number(q.marks) || 2);
  if (answerRight) return { got: of, of, how: 'answer', feedback: '' };
  if (!ai) return { got: 0, of, how: 'none', feedback: '' };
  const got = Math.max(0, Math.min(of - 1, Math.round(Number(ai.score) || 0)));
  return { got, of, how: 'ai', feedback: String(ai.feedback || '') };
}
