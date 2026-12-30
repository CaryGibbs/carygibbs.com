// ============================================================
// LOBE LIMPET: tests coming up, with their topics
// A test is an exam row in the study plan (plan.exams) for one subject
// with topicIds: the topics it covers (set by a parent in Manage student →
// Study plan). In the hub, tests in the next 5 weeks get a card: when it
// is, each topic with how recently it was quizzed, and "Revise for this
// test", a quiz with just those topics chosen (quiz.html ?topics=…&test=…),
// and "Exam mode", a timed exam on those topics (Plus; &exam=1).
// ============================================================

import { db } from './firebase-config.js?v=20261230e';
import { hasPlus } from './auth.js?v=20261230e';
import { topicLastQuizzed, coverageStatus, lastText } from './coverage.js?v=20261230e';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const AHEAD_DAYS = 35;

// Tests with chosen topics, from today to AHEAD_DAYS ahead, soonest first
export function upcomingTests(profile, days = AHEAD_DAYS) {
  const today = londonDay(), until = londonDay(new Date(Date.now() + days * 86400000));
  return (profile?.plan?.exams || [])
    .filter(e => e && e.subjectId && (e.topicIds || []).length && e.start && (e.end || e.start) >= today && e.start <= until)
    .sort((a, b) => (a.start < b.start ? -1 : 1));
}
function whenText(day) {
  const today = londonDay();
  const n = Math.round((new Date(day + 'T12:00:00') - new Date(today + 'T12:00:00')) / 86400000);
  const date = new Date(day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return n <= 0 ? `today (${date})` : n === 1 ? `tomorrow (${date})` : `in ${n} days (${date})`;
}

// The card (or nothing). packOf: the pack a subject is in, for older exam rows without subjectPackId
export async function mountUpcomingTests(el, profile, { packOf = () => null, preview = false } = {}) {
  if (!el) return;
  const tests = upcomingTests(profile);
  if (!tests.length) { el.innerHTML = ''; return; }
  addCss();
  const rows = await Promise.all(tests.slice(0, 4).map(async e => {
    const p = e.subjectPackId || packOf(e.subjectId);
    if (!p) return null;
    const [sSnap, ...tSnaps] = await Promise.all([
      getDoc(doc(db, `content/${p}/subjects/${e.subjectId}`)).catch(() => null),
      ...e.topicIds.map(t => getDoc(doc(db, `content/${p}/subjects/${e.subjectId}/topics/${t}`)).catch(() => null)),
    ]);
    if (!sSnap?.exists?.()) return null;
    const last = topicLastQuizzed(profile, e.subjectId, p);
    const topics = tSnaps.map((s, i) => s?.exists?.() ? { id: e.topicIds[i], name: s.data().name || 'Topic', when: last[e.topicIds[i]] } : null).filter(Boolean);
    if (!topics.length) return null;
    const subjectName = sSnap.data().name || 'Subject';
    const href = `quiz.html?${new URLSearchParams({ groupId: p, subjectId: e.subjectId, subjectName, topics: topics.map(t => t.id).join(','), test: e.name || subjectName })}`;
    return { e, subjectName, topics, href };
  }));
  const list = rows.filter(Boolean);
  if (!list.length) { el.innerHTML = ''; return; }
  const plus = hasPlus(profile);
  el.innerHTML = `<div class="tests-card">
    <div class="tc-k">📝 Coming up</div>
    ${list.map(r => {
      const gaps = r.topics.filter(t => coverageStatus(t.when) !== 'recent').length;
      return `<div class="tc-row">
        <div class="tc-head"><div><strong>${esc(r.e.name || r.subjectName)}</strong>${r.e.name && r.e.name !== r.subjectName ? ` <span class="tc-subj">${esc(r.subjectName)}</span>` : ''}
          <div class="tc-when">${esc(whenText(r.e.start))}${gaps ? ` · ${gaps} topic${gaps === 1 ? '' : 's'} not quizzed lately` : ' · every topic quizzed lately'}</div></div>
          <div class="tc-btns"><a class="btn btn-secondary tc-go" href="${esc(r.href + '&exam=1')}"><i data-icon="timer"></i> Exam mode${plus ? '' : ' <span class="tc-plus">PLUS</span>'}</a><a class="btn btn-primary tc-go" href="${esc(r.href)}"><i data-icon="zap"></i> Revise for this test</a></div></div>
        <div class="tc-topics">${r.topics.map(t => `<span class="tc-t ${coverageStatus(t.when)}" title="${esc(lastText(t.when))}">${esc(t.name)}</span>`).join('')}</div>
      </div>`; }).join('')}
  </div>`;
}

function addCss() {
  if (document.getElementById('tests-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="tests-css">
  .tests-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 16px); padding: 16px 18px; margin-bottom: var(--space-lg, 24px); }
  .tests-card .tc-k { font-family: var(--font-ui); font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-primary); margin-bottom: 8px; }
  .tests-card .tc-row { display: block; }
  .tests-card .tc-row + .tc-row { border-top: 1px solid var(--color-border); margin-top: 12px; padding-top: 12px; }
  .tests-card .tc-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .tests-card .tc-head strong { font-family: var(--font-ui); font-size: 1.05rem; }
  .tests-card .tc-subj { font-size: 0.8rem; color: var(--color-text-muted); margin-left: 4px; }
  .tests-card .tc-when { font-size: 0.85rem; color: var(--color-text-muted); margin-top: 2px; }
  .tests-card .tc-topics { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .tests-card .tc-t { font-size: 0.8rem; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface-2); }
  .tests-card .tc-t.recent::before { content: '✓ '; color: var(--color-success, #1f9d6b); font-weight: 700; }
  .tests-card .tc-t.never { border-style: dashed; }
  .tests-card .tc-t.stale { border-color: #e0a43f; }
  .tests-card .tc-btns { display: flex; gap: 8px; flex-wrap: wrap; }
  .tests-card .tc-plus { font-size: 0.64rem; font-weight: 800; color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); padding: 2px 6px; border-radius: 999px; margin-left: 2px; }
  @media (max-width: 560px) { .tests-card .tc-btns { width: 100%; } .tests-card .tc-go { flex: 1; justify-content: center; } }
  </style>`);
}
