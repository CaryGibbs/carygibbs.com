// ============================================================
// LOBE LIMPET: logging printed quizzes (pure helpers, no Firebase)
// Used by paper-results.html: tidy a typed code, decide right/wrong from
// marks, and ask AI to read and mark a photo of handwritten answers.
// ============================================================

// "pq 7kq2m", "PQ7KQ2M" or "7KQ2M" -> "PQ-7KQ2M"
export function normCode(s = '') {
  const t = String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = t.length === 7 && t.startsWith('PQ') ? t.slice(2) : t;
  return body.length === 5 ? 'PQ-' + body : String(s).toUpperCase().trim();
}

// Counts as right in progress and review: full marks on a 1-mark question,
// or 60% or more of the marks (the same line as AI marking in the app)
export const okFromMarks = (got, marks) => marks <= 1 ? got >= 1 : got / marks >= 0.6;

export function markingPrompt(quiz) {
  const qs = quiz.items.map(it => `${it.n}. [${it.type}, ${it.marks} mark${it.marks === 1 ? '' : 's'}] ${it.text}\n   Answer key: ${it.key}${it.note ? ` (${it.note})` : ''}`).join('\n');
  return `These photos show a UK student's handwritten answers to a printed practice quiz ("${quiz.title || 'Practice quiz'}", ${quiz.subject || 'revision'}). The questions are numbered on the sheet. Here are the questions and the answer key:

${qs}

For each question you can find on the photos:
- "read": what the student wrote or circled, copied as it is (for multiple choice the letter they circled or ticked; for match the letters they wrote; "" if blank).
- "marks": the marks to award, from 0 to the question's marks. Mark like a fair GCSE examiner: credit answers in the student's own words that give the key point, ignore spelling mistakes unless the word becomes a different science term, give a mark for each mark-scheme point covered. For match, one mark per correct pair. For multiple choice and true or false, full marks only if the right one is clearly chosen.
- "note": one short, encouraging tip (under 20 words) on what was missing, or "" if full marks.
Leave out any question you can't find or can't read. Don't guess.

Reply with JSON only: {"answers":[{"n":1,"read":"...","marks":1,"note":""}]}`;
}

// The AI's reply, checked against the quiz (numbers that exist, marks in range)
export function readMarks(reply, items = []) {
  const list = Array.isArray(reply) ? reply : Array.isArray(reply?.answers) ? reply.answers : [];
  const byN = Object.fromEntries(items.map(it => [it.n, it]));
  const seen = new Set(), out = [];
  list.forEach(a => {
    const n = Number(a?.n), it = byN[n];
    if (!it || seen.has(n)) return;
    const m = Math.round(Number(a.marks));
    if (!Number.isFinite(m)) return;
    seen.add(n);
    out.push({ n, marks: Math.max(0, Math.min(it.marks, m)), read: String(a.read ?? '').slice(0, 400), note: String(a.note ?? '').slice(0, 200) });
  });
  return out.sort((a, b) => a.n - b.n);
}
