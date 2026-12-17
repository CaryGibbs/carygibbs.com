// ============================================================
// LOBE LIMPET: areas to work on from marked test papers (paper-insights.js)
// For two weeks after a paper is added (examInsights[...].focusUntil), or
// while it's in a Fix my tests deep dive, its
// areas to work on come first: due reviews on those topics are picked first
// (srs.js), the subject comes up more in the study plan (plan.js), and the
// hub shows a "Practise these" card (exam-results.js). No imports, so any
// file can use it.
// ============================================================

// The topics a paper focuses on: its areas to work on, or if it has none,
// the ones "getting there" (so a paper with no weak topics still gets practised)
export function focusTopics(ins) {
  const work = (ins?.focus || []).filter(t => t && t.id);
  return work.length ? work : (ins?.getting || []).filter(t => t && t.id);
}
export const focusIsGetting = ins => !(ins?.focus || []).some(t => t && t.id) && focusTopics(ins).length > 0;

// A test in a Fix my tests deep dive (users.fixTests, fix-tests.js) stays in focus
// until the deep dive ends: stopped, or a week past its finish date.
// allTests: every marked test from the last 120 days is in it.
const boostLive = (f, now) => !!f && !f.stoppedAt && (!f.until || new Date(f.until + 'T23:59:59').getTime() + 7 * 86400000 > now);
export function inDeepDive(profile, key, now = Date.now()) {
  const f = profile?.fixTests;
  if (!boostLive(f, now)) return false;
  if (Array.isArray(f.keys) && f.keys.includes(key)) return true;
  return !!f.allTests && (Number(profile?.examInsights?.[key]?.at) || 0) >= now - 120 * 86400000;
}

// Insights still being focused on, newest first (only those with topics to focus on)
export function activeFocus(profile, now = Date.now()) {
  return Object.entries(profile?.examInsights || {})
    .map(([key, ins]) => ({ key, ...ins }))
    .filter(ins => ins && (Number(ins.focusUntil) > now || inDeepDive(profile, ins.key, now)) && ins.packId && ins.subjectId && focusTopics(ins).length)
    .sort((a, b) => (b.at || 0) - (a.at || 0));
}

// "pack/subject/topic" for every topic being worked on
export function focusTopicKeys(profile, now = Date.now()) {
  const out = new Set();
  activeFocus(profile, now).forEach(ins => focusTopics(ins).forEach(t => out.add(`${ins.packId}/${ins.subjectId}/${t.id}`)));
  // Topics picked for a boost (weakest from quizzes, chosen topics and subjects)
  const f = profile?.fixTests;
  if (boostLive(f, now)) (f.picks || []).forEach(p => { if (p && p.id) out.add(`${p.packId}/${p.subjectId}/${p.id}`); });
  return out;
}

// For a subject (pack + id): the newest paper with areas to work on in it, or null
export function focusForSubject(profile, subjectId, packId = null, now = Date.now()) {
  return activeFocus(profile, now).find(ins => ins.subjectId === subjectId && (!packId || !ins.packId || ins.packId === packId)) || null;
}

// Has the student quizzed any of these topics since the paper was added?
export function practisedSince(profile, ins) {
  const ids = new Set(focusTopics(ins).map(t => t.id));
  return (profile?.sessions || []).filter(x => x && x.date > (ins?.at || 0) && x.subjectId === ins.subjectId
    && ((x.topicId && ids.has(x.topicId)) || (Array.isArray(x.tids) && x.tids.some(t => ids.has(t))))).length;
}
