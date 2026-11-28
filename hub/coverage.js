// ============================================================
// LOBE LIMPET: topic coverage
// Which topics in a subject a student has actually been quizzed on, and
// when. Worked out from their quiz history, so older quizzes count too:
//   each session's questions (sessions[].qs ids) → the question's topic
//   (srs.<id>.t), plus sessions[].tids (newer quizzes) and topicId.
// Used by the quiz topic chooser (quiz.html) and the coverage view on
// Progress (stats.js). The Sunday parent email uses the same rule (Worker).
// ============================================================

export const STALE_DAYS = 21;   // not quizzed for this long: "not lately"
const DAY = 86400000;

// { topicId: last quizzed (ms) } for one subject (packId optional)
export function topicLastQuizzed(profile, subjectId, packId = null) {
  const srs = profile?.srs || {};
  const last = {};
  const note = (t, when) => { if (t && when > (last[t] || 0)) last[t] = when; };
  (profile?.sessions || []).forEach(s => {
    if (!s || !s.date) return;
    if (s.topicId && s.subjectId === subjectId && (!packId || !s.groupId || s.groupId === packId)) note(s.topicId, s.date);
    if (s.subjectId === subjectId && Array.isArray(s.tids)) s.tids.forEach(t => note(t, s.date));
    (s.qs || []).forEach(q => {
      const e = q?.id && srs[q.id];
      if (e && e.s === subjectId && (!packId || e.p === packId)) note(e.t, s.date);
    });
  });
  return last;
}

// 'recent' | 'stale' | 'never'
export function coverageStatus(when, now = Date.now()) {
  if (!when) return 'never';
  return now - when > STALE_DAYS * DAY ? 'stale' : 'recent';
}

export function lastText(when, now = Date.now()) {
  if (!when) return 'Not quizzed yet';
  const days = Math.floor((now - when) / DAY);
  if (days < 1) return 'Quizzed today';
  if (days === 1) return 'Quizzed yesterday';
  if (days < 14) return `Quizzed ${days} days ago`;
  if (days < 60) return `Quizzed ${Math.round(days / 7)} weeks ago`;
  return `Last quizzed ${new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

// topics: [{ id, name, locked }] → summary and rows, stalest first
export function coverageOf(topics, last, now = Date.now()) {
  const rows = topics.filter(t => !t.locked || last[t.id]).map(t => ({ ...t, when: last[t.id] || 0, status: coverageStatus(last[t.id], now) }));
  const count = st => rows.filter(r => r.status === st).length;
  return { rows, total: rows.length, recent: count('recent'), stale: count('stale'), never: count('never') };
}
