// ============================================================
// LOBE LIMPET: "Show me how" (FB-75, Medly gap 4)
// On a wrong answer in a practice quiz or review, a student can ask for up
// to three steps instead of the answer straight away:
//   1. a nudge to the right idea (from the topic's notes)
//   2. the next step (multiple choice: also why the option they picked is wrong)
//   3. the full route, ending with the answer
// They try again after each step. Right after a hint counts as "right with
// help": not right for the daily review, so the question comes back sooner.
// The hints come from the AI Worker (action 'hint'), which checks Plus or the
// free tries, and keeps hints written once and checked (hints/{p~s~t~q}).
// Not a chat: nothing the student types is sent to write them.
// Not in Exam mode or timed papers while they run; in their results instead.
// Off for a student when users.hintsOff is true (a parent's setting, or the
// student's own if they have no parent).
// ============================================================

import { auth } from './firebase-config.js?v=20261230b';
import { PROXY_URL } from './ai.js?v=20261230b';
import { isSchemed } from './methodmark.js?v=20261230b';

export const HINT_TYPES = ['mcq', 'fill', 'method'];
export const FREE_HINTS_DEFAULT = 2;
export const hintsOn = profile => profile?.hintsOff !== true;

// Can this question have Show me how? (exam-style maths with a mark scheme
// already shows each mark and a worked method, so it doesn't)
export function hintable(q, profile) {
  if (!hintsOn(profile) || !q || !HINT_TYPES.includes(q.type)) return false;
  if (!q.id || !q.loc?.p || !q.loc?.s || !q.loc?.t) return false;
  if (q.type === 'method' && isSchemed(q)) return false;
  if (q.type === 'mcq' && (q.options || []).length < 3) return false;
  return true;
}

// Ask the Worker for the hints: { steps: [3], why, words, covered, plus, cap, left }
// Throws with .code: hints_used_up, hints_off, hints_unavailable, hints_allowance, ai_busy, ai_paused
export async function fetchHints(q, chosen = '') {
  const h = { 'Content-Type': 'application/json' };
  try { const t = await auth.currentUser?.getIdToken(); if (t) h.Authorization = `Bearer ${t}`; } catch (e) {}
  const r = await fetch(PROXY_URL, {
    method: 'POST', headers: h,
    body: JSON.stringify({ action: 'hint', p: q.loc.p, s: q.loc.s, t: q.loc.t, q: q.id, chosen: String(chosen || '').slice(0, 300) }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) {
    const e = new Error(data.error?.message || "Show me how isn't available right now.");
    e.code = data.error?.code || ''; e.cap = data.error?.cap; e.status = r.status;
    throw e;
  }
  return data;
}

export const STEP_TITLES = ['Where to start', 'Next step', 'How to get there'];
export const hintTriesText = n => `${n} free ${n === 1 ? 'try' : 'tries'} left this week`;

export const HINT_CSS = `
  .hint-box { margin-top: var(--space-md, 14px); padding: 14px 16px; border-radius: 14px; background: rgba(13,138,124,0.07); border: 1px solid rgba(13,138,124,0.28); }
  .hint-box[hidden] { display: none; }
  .hint-lead { font-size: 0.92rem; margin: 0 0 10px; color: var(--color-text, inherit); line-height: 1.45; }
  .hint-steps { display: flex; flex-direction: column; gap: 10px; }
  .hint-steps:empty { display: none; }
  .hint-step { display: flex; gap: 10px; align-items: flex-start; font-size: 0.93rem; line-height: 1.5; animation: hintIn .25s ease; }
  .hint-step .hn { flex-shrink: 0; width: 24px; height: 24px; border-radius: 50%; background: #0d8a7c; color: #fff; font-weight: 800; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; margin-top: 1px; }
  .hint-step .ht { display: block; font-family: var(--font-ui, inherit); font-weight: 700; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.03em; color: #0d8a7c; margin-bottom: 1px; }
  .hint-note-box { font-size: 0.86rem; padding: 8px 10px; border-radius: 10px; background: rgba(13,138,124,0.1); line-height: 1.45; margin-left: 34px; }
  .hint-why { font-size: 0.88rem; padding: 8px 10px; border-radius: 10px; background: rgba(255,107,107,0.08); line-height: 1.45; }
  .ww { font-style: normal; font-weight: 800; color: color-mix(in srgb, var(--color-danger) 80%, var(--color-text)); text-decoration: underline wavy; text-decoration-thickness: 1.5px; text-underline-offset: 4px; }
  .hint-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
  .hint-acts .btn { padding: 8px 14px; font-size: 0.88rem; }
  .hint-acts[hidden], .hint-acts .btn[hidden] { display: none; }
  .hint-plus { font-family: var(--font-ui, inherit); font-size: 0.66rem; font-weight: 800; letter-spacing: 0.04em; color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); padding: 2px 7px; border-radius: 999px; margin-left: 4px; }
  .hint-note { font-size: 0.8rem; color: var(--color-text-muted, #666); margin-top: 8px; }
  .hint-note:empty { display: none; }
  .hint-busy { display: inline-flex; align-items: center; gap: 8px; font-size: 0.88rem; color: var(--color-text-muted, #666); }
  .ans-item.helped .ans-mark { background: rgba(13,138,124,0.15); color: #0d8a7c; }
  .ans-hints { margin-top: 10px; }
  .ans-hints .hint-steps { margin-top: 8px; }
  @keyframes hintIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
`;

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Some text with the words that make it wrong in red and underlined (FB-161).
// Only where those exact words are there; otherwise the text as it is
export function redWordsHtml(text, words) {
  const t = String(text ?? ''), i = words ? t.indexOf(words) : -1;
  return i < 0 ? esc(t) : `${esc(t.slice(0, i))}<em class="ww">${esc(words)}</em>${esc(t.slice(i + words.length))}`;
}
// The steps shown so far, numbered
// why: (multiple choice) why the option they first picked is wrong
// words: the words in it that make it wrong, shown in red
// note: the note step 1's idea comes from ({ term, text, at }), shown under step
// note.at (1, or 3 when the note would give the answer away)
export function stepsHtml(steps, shown, why = '', picked = '', note = null, words = '') {
  return steps.slice(0, shown).map((s, i) => `<div class="hint-step"><span class="hn">${i + 1}</span><span><span class="ht">${STEP_TITLES[i] || 'Step'}</span>${esc(s)}</span></div>`
    + (i === Math.min(3, Math.max(1, Number(note?.at) || 1)) - 1 && note?.text ? `<div class="hint-note-box">📖 <strong>From the notes: ${esc(note.term)}.</strong> ${esc(note.text)}</div>` : '')
    + (i === 1 && why ? `<div class="hint-why"><strong>${picked ? `Why not "${redWordsHtml(picked, words)}"?` : 'Why not your answer?'}</strong> ${esc(why)}</div>` : '')).join('');
}
