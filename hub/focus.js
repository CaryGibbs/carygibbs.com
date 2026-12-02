// ============================================================
// LOBE LIMPET: areas to work on from marked test papers (paper-insights.js)
// For two weeks after a paper is added (examInsights[...].focusUntil), its
// areas to work on come first: due reviews on those topics are picked first
// (srs.js), the subject comes up more in the study plan (plan.js), and the
// hub shows a "Practise these" card (exam-results.js). No imports, so any
// file can use it.
// ============================================================

// Insights still being focused on, newest first (only those with topics to work on)
export function activeFocus(profile, now = Date.now()) {
  return Object.entries(profile?.examInsights || {})
    .map(([key, ins]) => ({ key, ...ins }))
    .filter(ins => ins && Number(ins.focusUntil) > now && ins.packId && ins.subjectId && (ins.focus || []).some(t => t.id))
    .sort((a, b) => (b.at || 0) - (a.at || 0));
}

// "pack/subject/topic" for every topic being worked on
export function focusTopicKeys(profile, now = Date.now()) {
  const out = new Set();
  activeFocus(profile, now).forEach(ins => (ins.focus || []).forEach(t => { if (t.id) out.add(`${ins.packId}/${ins.subjectId}/${t.id}`); }));
  return out;
}

// For a subject (pack + id): the newest paper with areas to work on in it, or null
export function focusForSubject(profile, subjectId, packId = null, now = Date.now()) {
  return activeFocus(profile, now).find(ins => ins.subjectId === subjectId && (!packId || !ins.packId || ins.packId === packId)) || null;
}

// Has the student quizzed any of these topics since the paper was added?
export function practisedSince(profile, ins) {
  const ids = new Set((ins?.focus || []).map(t => t.id).filter(Boolean));
  return (profile?.sessions || []).filter(x => x && x.date > (ins?.at || 0) && x.subjectId === ins.subjectId
    && ((x.topicId && ids.has(x.topicId)) || (Array.isArray(x.tids) && x.tids.some(t => ids.has(t))))).length;
}
