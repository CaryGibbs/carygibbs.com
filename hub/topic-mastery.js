// ============================================================
// LOBE LIMPET: how strong a student is on each topic (the Learn map)
// Worked out from data we already keep, nothing new is saved:
//   srs.<questionId> = { b, p, s, t }   box 0 = got it wrong last time,
//                                       1 = right once, 2+ = right again later
//   sessions[]                          when each topic was last quizzed (coverage.js)
//   examInsights[...]                   marks per topic from a marked test paper
// Status uses the same words as test paper insights:
//   'never' Not started · 'focus' Work on this · 'getting' Getting there · 'strong' Strong
// A test result counts until the student quizzes that topic again after it.
// Links between topics: topic.buildsOn = [topicIds] (set on the topic doc);
// topic.mixed = true for a "mixed practice" topic that draws on all the others.
// ============================================================

import { topicLastQuizzed, coverageStatus, lastText } from './coverage.js?v=20261207z2';
import { STRONG, WEAK, MIN_MARKS } from './paper-insights-core.js?v=20261207z2';

export const STATUS = {
  never:   { label: 'Not started',   colour: '#8a8f98', tint: 'rgba(138,143,152,0.14)' },
  focus:   { label: 'Work on this',  colour: '#e2604f', tint: 'rgba(226,96,79,0.16)' },
  getting: { label: 'Getting there', colour: '#e0a43a', tint: 'rgba(224,164,58,0.18)' },
  strong:  { label: 'Strong',        colour: '#2e9e8a', tint: 'rgba(46,158,138,0.18)' },
};
const RANK = { focus: 0, getting: 1, strong: 2 };

const statusOf = pct => pct >= STRONG ? 'strong' : pct < WEAK ? 'focus' : 'getting';

// Quiz score for one question's review box: wrong 0, right once 0.8, right again 1
const boxScore = b => (b >= 2 ? 1 : b >= 1 ? 0.8 : 0);

// The newest marked test result for each topic in this subject: { topicId: { got, of, pct, at, exam } }
export function testByTopic(profile, subjectId, packId = null) {
  const out = {};
  Object.values(profile?.examInsights || {}).forEach(ins => {
    if (!ins || ins.subjectId !== subjectId || (packId && ins.packId && ins.packId !== packId)) return;
    ['strengths', 'getting', 'focus'].forEach(g => (ins[g] || []).forEach(t => {
      if (!t?.id || !(t.of > 0)) return;
      const at = Number(ins.at) || 0;
      if (out[t.id] && out[t.id].at >= at) return;
      out[t.id] = { got: Number(t.got) || 0, of: Number(t.of), pct: (Number(t.got) || 0) / Number(t.of), at, exam: ins.exam || 'Test' };
    }));
  });
  return out;
}

// { topicId: { status, label, colour, tint, answered, right, pct, last, lastText, stale, test, quizzedSinceTest, lastQuiz } }
export function topicMastery(profile, subjectId, packId, topics = [], now = Date.now()) {
  const srs = profile?.srs || {};
  const last = topicLastQuizzed(profile, subjectId, packId);
  const tests = testByTopic(profile, subjectId, packId);
  const byTopic = {};
  Object.values(srs).forEach(e => {
    if (!e || e.s !== subjectId || (packId && e.p && e.p !== packId) || !e.t) return;
    const a = byTopic[e.t] = byTopic[e.t] || { n: 0, right: 0, score: 0 };
    a.n++; if (e.b >= 1) a.right++; a.score += boxScore(e.b);
  });
  // Older quizzes (before reviews) only have a score: the newest one on just this topic
  const lastScore = {};
  (profile?.sessions || []).forEach(x => {
    if (!x || x.subjectId !== subjectId || !(x.total > 0)) return;
    const tid = x.topicId || (Array.isArray(x.tids) && x.tids.length === 1 ? x.tids[0] : null);
    if (tid && (!lastScore[tid] || x.date > lastScore[tid].date)) lastScore[tid] = { date: x.date, score: x.score || 0, total: x.total };
  });
  const out = {};
  topics.forEach(t => {
    const q = byTopic[t.id] || { n: 0, right: 0, score: 0 };
    const ls = lastScore[t.id] || null;
    const qPct = q.n ? q.score / q.n : ls ? ls.score / ls.total : null;
    const test = tests[t.id] || null;
    const when = last[t.id] || 0;
    const quizzedSinceTest = !!(test && when > test.at);
    let status = qPct !== null ? statusOf(qPct) : 'never';
    if (test && test.of >= MIN_MARKS && !quizzedSinceTest) {
      const ts = statusOf(test.pct);
      // a recent test can only pull a topic down, never mark it strong on its own quizzes' behalf
      status = status === 'never' ? ts : (RANK[ts] < RANK[status] ? ts : status);
    }
    out[t.id] = {
      status, ...STATUS[status], answered: q.n, right: q.right, pct: qPct,
      last: when, lastText: lastText(when, now), stale: coverageStatus(when, now) === 'stale',
      test, quizzedSinceTest, lastQuiz: q.n ? null : ls,
    };
  });
  return out;
}

// Topics in learning order: anything a topic builds on comes first; ties keep
// the pack's order; "mixed" topics go last. Returns the topics, re-ordered.
export function routeOrder(topics = []) {
  const ids = new Set(topics.map(t => t.id));
  const deps = new Map(topics.map(t => [t.id, (t.buildsOn || []).filter(id => ids.has(id) && id !== t.id)]));
  const done = new Set(), out = [];
  const plain = topics.filter(t => !t.mixed), mixed = topics.filter(t => t.mixed);
  while (out.length < plain.length) {
    // the earliest topic (pack order) whose prerequisites are all placed
    const next = plain.find(t => !done.has(t.id) && deps.get(t.id).every(d => done.has(d) || mixed.some(m => m.id === d)))
      || plain.find(t => !done.has(t.id));   // a loop in the links: just carry on in pack order
    done.add(next.id); out.push(next);
  }
  return [...out, ...mixed];
}

export const hasLinks = topics => topics.some(t => (t.buildsOn || []).length || t.mixed);

// The topic to do next: the first one (in learning order) to work on, then
// getting there, then not started, then the one quizzed longest ago.
export function nextUp(ordered = [], mastery = {}) {
  const m = t => mastery[t.id] || { status: 'never', last: 0 };
  return ordered.find(t => m(t).status === 'focus')
    || ordered.find(t => m(t).status === 'getting')
    || ordered.find(t => m(t).status === 'never' && !t.mixed)
    || [...ordered].sort((a, b) => m(a).last - m(b).last)[0]
    || null;
}

// The soonest test coming up for this subject that names its topics:
// { name, start, topicIds } or null. Looks up to 8 weeks ahead.
export function upcomingTest(profile, subjectId, packId, today = new Date()) {
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const from = day(today), to = day(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 56));
  return (profile?.plan?.exams || [])
    .filter(e => e && e.start && (e.end || e.start) >= from && e.start <= to && e.subjectId === subjectId
      && (!e.subjectPackId || !packId || e.subjectPackId === packId) && Array.isArray(e.topicIds) && e.topicIds.length)
    .sort((a, b) => (a.start < b.start ? -1 : 1))[0] || null;
}

export function shortDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
