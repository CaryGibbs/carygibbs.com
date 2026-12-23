// ============================================================
// Lobe Limpet: Boost weaker areas (was "Fix my tests", Dec 2026)
// A deep dive on the topics a student's marked test papers showed they
// were weakest in (users.examInsights: focus = to work on, getting =
// getting there). Each topic has a short route:
//   1 Notes (key points)  2 Cards  3 Quiz (with Show me how)  4 Check back
//   (a quiz on it again at least 3 days after the first). A topic is fixed
//   when a check-back quiz scores 70% or more.
// Steps 3 and 4 come from the student's quizzes (nothing extra saved);
// steps 1 and 2 are saved when they're opened from here.
// A deep dive (users.fixTests) is started by a parent or the student:
//   { keys: [examKey], from, until: 'YYYY-MM-DD', by, byName, at,
//     steps: { 'pack~subject~topic': { notes, cards } }, stoppedAt, doneAt }
// While it runs, its tests stay "in focus" (focus.js), so their topics
// lead in Today's plan, reviews and the study plan, past the usual 2 weeks.
// Parents can also have practice questions written in the style of the
// marks lost on the paper, added to the topic (Plus, or the free try).
//
// Priorities (17 Dec 2026): a boost can also hold topics that didn't come
// from a test, so a parent (or the student) can say what comes first for the
// next few days:
//   allTests: true   every marked test with weaker areas (last 120 days,
//                    including tests added while it runs)
//   picks: [{ k, packId, subjectId, subject, id, name, src, by, at }]
//          src 'weak' (weakest from quizzes, "Work on this" / "Getting there"),
//          'topic' (hand-picked), 'subject' (a whole subject's topics not yet strong)
//          by 'parent' | 'student'. Quizzes count from the pick's date.
// A parent's boost comes first: the student can add their own topics but
// can't remove the parent's. Topics a parent set come before the student's.
// ============================================================

export const CHECK_DAYS = 3;        // the check-back quiz: at least this many days after the first
export const FIX_PCT = 70;          // a check-back at or over this: fixed
export const LOOKBACK_DAYS = 120;   // marked tests this recent are listed without a deep dive
const DAY = 86400000;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const url = (page, params) => `${page}?${new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')))}`;
export const topicKey = (packId, subjectId, topicId) => `${packId}~${subjectId}~${topicId}`;
const dayText = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// The deep dive in progress (started, not stopped), or null
export function deepDive(profile) {
  const f = profile?.fixTests;
  return f && !f.stoppedAt && ((Array.isArray(f.keys) && f.keys.length) || f.allTests || (Array.isArray(f.picks) && f.picks.length)) ? f : null;
}
export const MAX_PICKS = 60;
// The tests in a boost: every recent one with weaker areas (allTests), plus any ticked
export function diveTestKeys(profile, now = Date.now()) {
  const f = deepDive(profile); if (!f) return null;
  const keys = new Set(Array.isArray(f.keys) ? f.keys : []);
  if (f.allTests) testsWithWork(profile, { now }).forEach(x => keys.add(x.key));
  return [...keys];
}
// Who set the boost, for the student: "Cary" (first name), or ''
export const setterName = f => String(f?.byName || '').trim().split(/\s+/)[0] || '';

// Marked tests with topics to work on: [{ key, ins }], newest first.
// keys: only these tests (a deep dive); otherwise every one in the last LOOKBACK_DAYS
export function testsWithWork(profile, { keys = null, now = Date.now() } = {}) {
  return Object.entries(profile?.examInsights || {})
    .map(([key, ins]) => ({ key, ins }))
    .filter(({ key, ins }) => ins && ins.packId && ins.subjectId && ((ins.focus || []).some(t => t?.id) || (ins.getting || []).some(t => t?.id))
      && (keys ? keys.includes(key) : (ins.at || 0) >= now - LOOKBACK_DAYS * DAY))
    .sort((a, b) => (b.ins.at || 0) - (a.ins.at || 0));
}

// Quizzes on one topic since a date, oldest first
function topicQuizzes(profile, subjectId, topicId, since) {
  return (profile?.sessions || []).filter(x => x && x.date > since && !x.review && x.subjectId === subjectId
    && (x.topicId === topicId || (Array.isArray(x.tids) && x.tids.includes(topicId)))).sort((a, b) => a.date - b.date);
}

/* Every topic to fix, with where it's got to:
   [{ key, packId, subjectId, subject, id, name, level: 'work'|'getting', tests: [{ key, exam, at }],
      since, notes, cards, quiz: { at, pct } | null, check: { at, pct } | null, checkFrom, fixed, next }] */
export function fixTopics(profile, { keys = null, now = Date.now() } = {}) {
  const dive = deepDive(profile);
  const steps = profile?.fixTests?.steps || {};
  const map = new Map();
  const keyBy = dive?.keyBy || {};
  testsWithWork(profile, { keys: keys || (dive ? diveTestKeys(profile, now) : null), now }).forEach(({ key, ins }) => {
    const add = (t, level) => {
      if (!t?.id) return;
      const k = topicKey(ins.packId, ins.subjectId, t.id);
      const o = map.get(k) || { key: k, packId: ins.packId, subjectId: ins.subjectId, subject: ins.subject || '', id: t.id, name: t.name || 'Topic', level, tests: [], since: 0, srcs: [], by: keyBy[key] || dive?.by || '' };
      if (keyBy[key] !== 'student' && dive?.by === 'parent') o.by = 'parent';
      if (level === 'work') o.level = 'work';
      o.tests.push({ key, exam: ins.exam || 'Test', at: ins.at || 0 });
      o.since = Math.max(o.since, ins.at || 0);   // the newest test that showed it
      map.set(k, o);
    };
    (ins.focus || []).forEach(t => add(t, 'work'));
    (ins.getting || []).forEach(t => add(t, 'getting'));
  });
  // Topics picked for the boost (weakest from quizzes, hand-picked, whole subjects)
  if (dive && !keys) (dive.picks || []).forEach(p => {
    if (!p?.id || !p.packId || !p.subjectId) return;
    const k = topicKey(p.packId, p.subjectId, p.id);
    const o = map.get(k);
    if (o) { o.srcs.push(p.src); if (p.by === 'parent') o.by = 'parent'; return; }
    map.set(k, { key: k, packId: p.packId, subjectId: p.subjectId, subject: p.subject || '', id: p.id, name: p.name || 'Topic',
      level: p.level === 'getting' ? 'getting' : p.level === 'work' ? 'work' : 'picked', tests: [], since: Number(p.at) || 0, srcs: [p.src || 'topic'], by: p.by || dive.by || '', picked: true });
  });
  const list = [...map.values()].map(o => {
    const qs = topicQuizzes(profile, o.subjectId, o.id, o.since);
    const first = qs[0] || null;
    const checkFrom = first ? first.date + CHECK_DAYS * DAY : null;
    const checks = first ? qs.filter(x => x.date >= checkFrom) : [];
    const best = checks.reduce((m, x) => (!m || (x.pct || 0) > (m.pct || 0) ? x : m), null);
    const st = steps[o.key] || {};
    const learnt = (profile?.learned?.[o.id] || []).length > 0;
    const r = { ...o,
      notes: st.notes || (learnt ? 1 : 0), cards: st.cards || 0,
      quiz: first ? { at: first.date, pct: first.pct || 0 } : null,
      check: best ? { at: best.date, pct: best.pct || 0 } : null,
      checkFrom, fixed: !!(best && (best.pct || 0) >= FIX_PCT) };
    // Once there's been a quiz, what's left is the check back (notes and cards are the way in, not a must)
    r.next = r.fixed ? null : r.quiz ? 'check' : !r.notes ? 'notes' : !r.cards ? 'cards' : 'quiz';
    return r;
  });
  // Still to fix first (a parent's before the student's own, to work on before getting there, newest first), fixed last
  const mine = t => (dive?.by === 'parent' && t.by === 'student' ? 1 : 0);
  return list.sort((a, b) => a.fixed - b.fixed || mine(a) - mine(b) || (a.level === 'work' ? 0 : 1) - (b.level === 'work' ? 0 : 1) || b.since - a.since || a.name.localeCompare(b.name));
}

export function fixSummary(list) {
  return { total: list.length, fixed: list.filter(t => t.fixed).length };
}

/* Weaker areas from marked tests that aren't a topic in the pack yet (no id: the paper
   reader couldn't match them), in the tests the boost covers (or the last LOOKBACK_DAYS).
   They can't be boosted until they're matched to a topic or added as one.
   [{ key, examKey, field: 'focus'|'getting', idx, name, level, exam, packId, subjectId, subject }] */
export function unmatchedAreas(profile, now = Date.now()) {
  const dive = deepDive(profile);
  const keys = dive && !dive.allTests ? (Array.isArray(dive.keys) ? dive.keys : []) : null;
  return Object.entries(profile?.examInsights || {})
    .filter(([k, ins]) => ins && ins.packId && ins.subjectId && (keys ? keys.includes(k) : (ins.at || 0) >= now - LOOKBACK_DAYS * DAY))
    .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
    .flatMap(([k, ins]) => [['focus', 'work'], ['getting', 'getting']].flatMap(([field, level]) => (ins[field] || [])
      .map((t, idx) => ({ t, idx })).filter(x => x.t && !x.t.id && x.t.name)
      .map(({ t, idx }) => ({ key: `${k}|${field}|${idx}`, examKey: k, field, idx, name: t.name, level, exam: ins.exam || 'Test',
        packId: ins.packId, subjectId: ins.subjectId, subject: ins.subject || '' }))));
}

/* Today's boost topics, as Today's plan shows them (today-plan.js): the ones done
   today, then the next ones up to the day's number. [{ t, done }] */
export function todayBoost(profile, now = Date.now()) {
  if (!deepDive(profile)) return [];
  const n = perDay(profile);
  const did = boostedTodayList(profile, now);
  const out = did.slice(0, n).map(t => ({ t, done: true }));
  const skip = new Set(did.map(t => t.key));
  for (let i = did.length; i < n; i++) {
    const nx = nextFixStep(profile, now, { skip });
    if (!nx || !nx.ready) break;
    skip.add(nx.t.key); out.push({ t: nx.t, done: false });
  }
  return out;
}

// Links for each step of a topic
export function stepHref(t, step) {
  const base = { groupId: t.packId, subjectId: t.subjectId, subjectName: t.subject || 'Subject' };
  if (step === 'notes') return url('mindmap.html', { ...base, scope: t.id, view: 'outline' });
  if (step === 'cards') return url('mindmap.html', { ...base, scope: t.id, view: 'cards' });
  return url('quiz.html', { ...base, topicId: t.id, topicName: t.name, test: step === 'check' ? `Boost: check back on ${t.name}` : step === 'again' ? `Boost: keep ${t.name} strong` : `Boost: ${t.name}` });
}
// Where a topic in the boost came from, in a few words
export function srcText(t, { adult = false, first = 'They', setter = '' } = {}) {
  const parts = [];
  if (t.tests?.length) parts.push(`${t.level === 'work' ? 'to work on' : 'getting there'} in ${t.tests.map(x => x.exam).join(', ')}`);
  const srcs = new Set(t.srcs || []);
  const who = t.by === 'student' ? (adult ? `${first} added it` : 'you added it') : (adult ? 'you chose it' : `${setter || 'your parent'} chose it`);
  if (srcs.has('weak')) parts.push(`${t.level === 'getting' ? 'getting there' : 'work on this'} from quizzes`);
  if (srcs.has('subject')) parts.push(`all of ${t.subject || 'the subject'}${t.tests?.length ? '' : `, ${who}`}`);
  else if (srcs.has('topic')) parts.push(who);
  return parts.join(' · ');
}
const STEP_TEXT = { notes: 'Read the notes', cards: 'Go through the cards', quiz: 'Take the quiz', check: 'Check back' };

/* Which topic to do next (lower comes first). In order of weight:
   1 a check back that's due (the step that shows it has stuck, and it's time-bound)
   2 a topic already started (notes or cards done, no quiz yet): finish it
   3 a test coming up in that subject in the next 3 weeks (more if the topic is in it)
   4 "to work on" before "getting there"
   5 not the subject already boosted today (spread it out), then the newest test */
export function fixPriority(t, profile, now = Date.now()) {
  let p = 0;
  if (t.next === 'check' && t.checkFrom <= now) p -= 100;
  else if (t.next === 'check') p += 200;                       // waiting: can't be done yet
  if (!t.quiz && (t.notes || t.cards)) p -= 50;
  const today = new Date(now).toISOString().slice(0, 10), soon = new Date(now + 21 * DAY).toISOString().slice(0, 10);
  const exam = (profile?.plan?.exams || []).filter(e => e && e.subjectId === t.subjectId && e.start && (e.end || e.start) >= today && e.start <= soon && !e.skipped)
    .sort((a, b) => (a.start < b.start ? -1 : 1))[0];
  if (exam) p -= (exam.topicIds || []).includes(t.id) ? 40 : 25;
  if (t.level === 'work') p -= 20;
  else if (t.level === 'picked') p -= 10;
  // A parent's priority comes before topics the student added themselves
  if (profile?.fixTests?.by === 'parent' && t.by === 'student') p += 60;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  if ((profile?.sessions || []).some(x => x && x.date >= start.getTime() && x.subjectId === t.subjectId)) p += 15;
  return p;
}
export const byPriority = (list, profile, now = Date.now()) => [...list].sort((a, b) => fixPriority(a, profile, now) - fixPriority(b, profile, now) || b.since - a.since || a.name.localeCompare(b.name));

// What was boosted today (a step opened or a quiz on a topic), for Today's plan: the topic or null
export function boostedToday(profile, now = Date.now()) {
  return boostedTodayList(profile, now)[0] || null;
}
export function boostedTodayList(profile, now = Date.now()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); const t0 = start.getTime();
  return fixTopics(profile, { now }).filter(t => (t.notes > t0) || (t.cards > t0)
    || (profile?.sessions || []).some(x => x && x.date >= t0 && x.subjectId === t.subjectId && (x.topicId === t.id || (x.tids || []).includes(t.id))));
}
// How many topics to boost a day (set with the boost; 0 = all of them, 2 if not set)
export const PER_DAY = [1, 2, 3, 4, 5, 0];
export const perDayValue = profile => { const v = deepDive(profile)?.perDay; const n = Number(v); return v !== undefined && v !== null && PER_DAY.includes(n) ? n : 2; };
export const perDay = profile => perDayValue(profile) || Infinity;
export const perDayText = profile => perDayValue(profile) ? `${perDayValue(profile)} a day` : 'all of them each day';

// The next thing to do, for Today's plan: { t, step, title, sub, href, ready, readyOn } or null
// skip: topic keys to leave out (ones already in today's plan)
export function nextFixStep(profile, now = Date.now(), { skip = null } = {}) {
  const list = fixTopics(profile, { now });
  const sum = fixSummary(list);
  const todo = byPriority(list.filter(t => !t.fixed && !(skip && skip.has(t.key))), profile, now);
  // A step you can do now: anything but a check-back that isn't due yet
  const t = todo.find(x => x.next !== 'check' || x.checkFrom <= now) || (skip && skip.size ? null : todo[0]);
  if (!t) return null;
  const ready = t.next !== 'check' || t.checkFrom <= now;
  return { t, step: t.next, ready, readyOn: ready ? null : t.checkFrom,
    title: `${STEP_TEXT[t.next]}: ${t.name}`,
    sub: `Boost weaker areas · ${sum.fixed} of ${sum.total} topic${sum.total === 1 ? '' : 's'} boosted${t.tests[0] ? ` · from ${t.tests[0].exam}` : ` · ${srcText(t, { adult: false, setter: setterName(profile?.fixTests) })}`}`,
    href: stepHref(t, t.next) };
}

/* ── Saving ─────────────────────────────────────────────── */
async function fs() {
  const [{ db }, f] = await Promise.all([import('./firebase-config.js?v=20261223g'), import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js')]);
  return { db, ...f };
}
// A step opened from Fix my tests (notes or cards)
export async function markStep(uid, profile, key, step) {
  if (!['notes', 'cards'].includes(step)) return;
  const { db, doc, updateDoc, FieldPath } = await fs();
  const at = Date.now();
  await updateDoc(doc(db, 'users', uid), new FieldPath('fixTests', 'steps', key, step), at).catch(e => console.warn('Fix step not saved', e.message));
  profile.fixTests = profile.fixTests || {};
  profile.fixTests.steps = profile.fixTests.steps || {};
  profile.fixTests.steps[key] = { ...(profile.fixTests.steps[key] || {}), [step]: at };
}
// A click on a step link: save the step, then follow the link (a write left
// running when the page changes can be lost, so wait up to 1.5s for it)
export function stepClick(e, uid, profile) {
  const a = e.target.closest('[data-fx-step]');
  if (!a || !a.getAttribute('href') || a.getAttribute('href') === '#') return false;
  if (!['notes', 'cards'].includes(a.dataset.fxStep) || e.metaKey || e.ctrlKey || e.shiftKey) return false;
  e.preventDefault();
  const go = () => { location.href = a.href; };
  Promise.race([markStep(uid, profile, a.dataset.fxKey, a.dataset.fxStep), new Promise(r => setTimeout(r, 1500))]).then(go, go);
  return true;
}
// Start (or change) a deep dive. by: 'parent' | 'student'
export async function startDeepDive(uid, profile, { keys, until = '', by, byName = '' }) {
  return saveBoost(uid, profile, { keys, allTests: false, picks: deepDive(profile)?.picks || [], until, by, byName });
}
/* Save a boost (start or change). mode 'add': the student adding their own
   topics to a parent's boost: who set it, the date and the tests stay as they are. */
export async function saveBoost(uid, profile, { keys = [], allTests = false, picks = [], until = '', by, byName = '', mode = 'full', keyBy = null, perDay: per = 2 }) {
  const { db, doc, updateDoc } = await fs();
  const was = profile.fixTests || {};
  const live = deepDive(profile);
  const clean = picks.filter(x => x && x.id && x.packId && x.subjectId).slice(0, MAX_PICKS).map(x => ({
    k: topicKey(x.packId, x.subjectId, x.id), packId: x.packId, subjectId: x.subjectId, subject: String(x.subject || '').slice(0, 80), id: x.id,
    name: String(x.name || 'Topic').slice(0, 120), src: x.src || 'topic', level: x.level || '', by: x.by || by, at: Number(x.at) || Date.now() }));
  const base = { steps: was.steps || {}, qs: was.qs || {}, stoppedAt: null, from: live ? (was.from || Date.now()) : Date.now() };
  const fixTests = mode === 'add' && live
    ? { ...was, ...base, picks: clean, at: Date.now() }
    : { ...base, keys: [...new Set(keys)].slice(0, 20), keyBy: keyBy || {}, allTests: !!allTests, picks: clean, until: until || null,
        by, byName: String(byName).slice(0, 60), perDay: PER_DAY.includes(Number(per)) ? Number(per) : 2, at: Date.now() };
  await updateDoc(doc(db, 'users', uid), { fixTests });
  profile.fixTests = fixTests;
  return fixTests;
}
/* A weaker area from a marked test that wasn't matched: link it to a topic.
   The area keeps its name as written on the paper (area), and takes the topic's name and id. */
export async function linkArea(uid, profile, a, topic) {
  const { db, doc, updateDoc, FieldPath } = await fs();
  const arr = (profile?.examInsights?.[a.examKey]?.[a.field] || []).slice();
  const cur = arr[a.idx];
  if (!cur || cur.id || cur.name !== a.name) throw new Error('The test results have changed. Please reload.');
  arr[a.idx] = { ...cur, id: topic.id, name: topic.name || cur.name, area: cur.name };
  await updateDoc(doc(db, 'users', uid), new FieldPath('examInsights', a.examKey, a.field), arr);
  profile.examInsights[a.examKey][a.field] = arr;
}
// The topics in an area's subject, for Match to a topic: [{ id, name }]
export async function subjectTopics(a) {
  const { db, collection, getDocs } = await fs();
  const snap = await getDocs(collection(db, `content/${a.packId}/subjects/${a.subjectId}/topics`));
  const list = []; snap.forEach(d => { const t = d.data() || {}; if (!t.mixed) list.push({ id: d.id, name: t.name || 'Topic', order: t.order ?? 999 }); });
  return list.sort((x, y) => x.order - y.order || x.name.localeCompare(y.name));
}
// Add the area as a new (empty) topic in the pack (pack owners only), then link it
export async function addAreaTopic(uid, profile, a) {
  const { db, collection, addDoc, serverTimestamp } = await fs();
  const existing = await subjectTopics(a);
  const ref = await addDoc(collection(db, `content/${a.packId}/subjects/${a.subjectId}/topics`), {
    name: a.name, order: existing.length ? Math.max(...existing.map(t => t.order === 999 ? 0 : t.order)) + 1 : 0, keyPoints: [], createdAt: serverTimestamp() });
  await linkArea(uid, profile, a, { id: ref.id, name: a.name });
  return ref.id;
}

export async function stopDeepDive(uid, profile) {
  const { db, doc, updateDoc } = await fs();
  const fixTests = { ...(profile.fixTests || {}), stoppedAt: Date.now() };
  await updateDoc(doc(db, 'users', uid), { fixTests });
  profile.fixTests = fixTests;
}

/* ── The card (student Tests tab, and the parent's view of it) ──
   opts: { adult, first, preview, canWrite: t => bool (practice questions) }
   Topics are grouped: ready to do now, waiting for the check back, fixed.
   Each row says in plain words what happens next. */
const nextText = (t, now, adult, first) => {
  const who = adult ? first : 'You';
  if (t.fixed) return `Boosted: ${t.check.pct}% on the check back${t.check.at ? ` (${dayText(t.check.at)})` : ''}. ${adult ? `${first} can keep it strong with another quiz any time` : 'Keep it strong: quiz again any time'}, and it stays in ${adult ? 'their' : 'your'} reviews.`;
  if (t.next === 'check') {
    if (t.checkFrom > now) return `Next: a check-back quiz from ${dayText(t.checkFrom)}`;
    return t.check ? `Check back scored ${t.check.pct}%: needs another go (${FIX_PCT}% boosts it)` : 'Next: the check-back quiz, ready now';
  }
  return { notes: 'Next: read the notes', cards: 'Next: go through the cards', quiz: 'Next: take the quiz' }[t.next] + (adult ? '' : '');
};
export function fixCardHtml(profile, { adult = false, first = 'They', preview = false, now = Date.now(), canWrite = null, studentUid = '' } = {}) {
  const dive = deepDive(profile);
  const list = fixTopics(profile, { now });
  const F = esc(first), her = adult ? `${F}'s` : 'your';
  // Nothing to boost yet: a way in, to choose topics or subjects to put first
  if (!list.length && !dive) return preview ? '' : `<div class="fx-card fx-empty" id="fix-my-tests">
      <div class="fx-k">🚀 Boost weaker areas</div>
      <div class="fx-h">${adult ? `Choose what ${F} works on first` : 'Choose what to work on first'}</div>
      <p class="fx-sub">Pick weaker topics, whole subjects, or the weak spots from marked tests, for the next few days or longer. ${adult ? 'They come' : 'They come'} first in Today's plan, straight after reviews.</p>
      <div class="fx-acts"><button type="button" class="btn btn-primary btn-sm" data-fx-setup>Choose what to boost</button></div>${preview ? '' : (() => { const l = unmatchedAreas(profile, now); return l.length ? `<p class="fx-sub fx-warn">${l.length === 1 ? `"${esc(l[0].name)}"` : `${l.length} weaker areas`} from marked tests ${l.length === 1 ? "isn't" : "aren't"} a topic in the pack yet, so ${l.length === 1 ? "it can't" : "they can't"} be boosted until ${l.length === 1 ? "it's" : "they're"} matched to a topic or added as one. Start a boost with all weaker test areas to sort ${l.length === 1 ? 'it' : 'them'} out.</p>` : ''; })()}</div>`;
  const sum = fixSummary(list);
  const until = dive?.until ? new Date(dive.until + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const overdue = !!(dive?.until && new Date(dive.until + 'T23:59:59').getTime() < now);
  const tests = testsWithWork(profile, { keys: dive ? diveTestKeys(profile, now) : null, now });
  const setter = setterName(dive);
  const parentSet = dive?.by === 'parent';
  // Where the topics came from, in one line
  const picks = dive?.picks || [];
  const subjNames = [...new Set(picks.filter(x => x.src === 'subject').map(x => x.subject).filter(Boolean))];
  const from = [];
  const testNames = tests.map(x => esc(x.ins.exam || 'a test'));
  const testsText = testNames.length > 3 ? `${testNames.slice(0, 3).join(', ')} and ${testNames.length - 3} more` : testNames.join(', ');
  if (dive?.allTests && tests.length) from.push(`the weaker areas in every marked test (${testsText})`);
  else if (tests.length) from.push(`the weakest topics from ${testsText}`);
  if (picks.some(x => x.src === 'weak')) from.push('the weakest topics from quizzes');
  if (subjNames.length) from.push(`all of ${esc(subjNames.join(', '))}`);
  if (picks.some(x => x.src === 'topic' && x.by !== 'student')) from.push(adult ? 'topics you chose' : `topics ${esc(setter || 'your parent')} chose`);
  if (picks.some(x => x.src !== 'weak' && x.by === 'student') && parentSet) from.push(adult ? `topics ${F} added` : 'topics you added');
  else if (picks.some(x => x.src === 'topic' && x.by === 'student')) from.push(adult ? `topics ${F} chose` : 'topics you chose');
  const fromText = from.length > 1 ? `${from.slice(0, -1).join(', ')} and ${from[from.length - 1]}` : from[0] || '';
  // How it works: for parents, who does what. Open until something's been fixed.
  const how = adult
    ? `<details class="fx-how"${sum.fixed ? '' : ' open'}><summary>How this works</summary><div class="fx-how-g">
        <div><b>What ${F} does</b><span>Works through each topic: reads the notes, goes through the cards, takes a quiz, then a check-back quiz ${CHECK_DAYS} days later. ${F} sees this on their Tests tab, and the next step is in Today's plan every day, straight after reviews.</span></div>
        <div><b>What comes first</b><span>A check back that's due, then a topic already started, then subjects with a test in the next 3 weeks, then "to work on" before "getting there". Topics you set come before any ${F} adds. One subject a day where possible.</span></div>
        <div><b>When a topic is boosted</b><span>${FIX_PCT}% or more on the check-back quiz. Under that, it stays on the list for another go. Boosted topics can still be practised, and stay in ${F}'s reviews.</span></div>
        <div><b>What you can do</b><span>Choose what to boost (weaker test areas, the weakest topics from quizzes, chosen topics or whole subjects) and for how long, keep an eye on this list, send a nudge about a topic, and for test topics in packs you made, add practice questions in the style of the test. ${F} can add their own topics, but can't take yours off.</span></div>
      </div></details>`
    : `<details class="fx-how"${sum.fixed || list.some(t => t.quiz) ? '' : ' open'}><summary>How this works</summary><div class="fx-how-g">
        <div><b>For each topic</b><span>Read the notes, go through the cards, take a quiz, then a quick check-back quiz ${CHECK_DAYS} days later. Know it already? Go straight to the quiz.</span></div>
        <div><b>Where it shows</b><span>Here, and in Today's plan each day (straight after reviews), then the rest of your plan as usual. Check backs that are due come first, then topics you've started, then subjects with a test coming up, then "to work on" before "getting there".${parentSet ? ` Topics ${esc(setter || 'your parent')} chose come before any you add.` : ''}</span></div>
        <div><b>Boosted</b><span>${FIX_PCT}% or more on the check back. Still a gap or two? Quiz again any time: boosted topics stay in your reviews too.</span></div>
      </div></details>`;
  const T = n => `${n} topic${n === 1 ? '' : 's'}`;
  // Progress for the headline: started = notes, cards or a quiz done but not yet boosted
  const isStarted = t => !t.fixed && !!(t.quiz || t.notes || t.cards);
  const prog = (() => {
    const started = list.filter(isStarted).length;
    const checks = list.filter(t => !t.fixed && t.next === 'check').sort((a, b) => a.checkFrom - b.checkFrom);
    const due = checks.filter(t => t.checkFrom <= now);
    const nextCheck = due.length ? `Check back ready now: ${due.map(t => t.name).slice(0, 3).join(', ')}${due.length > 3 ? ` and ${due.length - 3} more` : ''}.`
      : checks.length ? `Next check back: ${checks[0].name}, ${new Date(checks[0].checkFrom).toDateString() === new Date(now).toDateString() ? `ready from ${new Date(checks[0].checkFrom).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })} today` : `from ${dayText(checks[0].checkFrom)}`}.` : '';
    return { started, todo: list.length - started - sum.fixed, nextCheck };
  })();
  const pctW = n => sum.total && n ? Math.max(3, Math.round(n / sum.total * 100)) : 0;
  const head = dive
    ? `<div class="fx-k">🚀 Boost weaker areas${!adult && parentSet ? ` · set by ${esc(setter || 'your parent')}` : ''}</div>
       <div class="fx-h">${adult ? `${F} is boosting ${T(sum.total)}` : parentSet ? `Your priority: ${T(sum.total)}` : `You're boosting ${T(sum.total)}`}${until && !overdue ? ` until ${esc(until)}` : ''}</div>
       <div class="fx-prog"><span class="fx-p fx-p-ok"><b>${sum.fixed}</b> boosted</span><span class="fx-p fx-p-on"><b>${prog.started}</b> started</span><span class="fx-p"><b>${prog.todo}</b> not started yet</span></div>
       <div class="fx-bar" role="img" aria-label="${sum.fixed} boosted, ${prog.started} started, ${prog.todo} not started, of ${sum.total} topics"><i style="width:${pctW(sum.fixed)}%"></i><i class="fx-bar-on" style="width:${pctW(prog.started)}%"></i></div>
       <p class="fx-meta-sub">${prog.nextCheck ? `${esc(prog.nextCheck)} ` : ''}A topic is boosted when ${adult ? F : 'you'} score${adult ? 's' : ''} ${FIX_PCT}% or more on its check-back quiz, ${CHECK_DAYS} days after the first quiz.</p>
       <div class="fx-meta">${perDayText(profile)} in Today's plan${adult ? ` · set by ${dive.by === 'student' ? F : 'you'}` : ''}</div>
       <p class="fx-sub">${fromText ? `From ${fromText}. ` : ''}${adult ? 'They come' : 'They come'} first in Today's plan each day, straight after reviews.</p>
       ${overdue && (adult || !parentSet) ? `<p class="fx-sub fx-warn">The finish date (${esc(until)}) has passed. Carry on, change the date, or end it.</p>` : ''}`
    : `<div class="fx-k">🚀 Boost weaker areas</div>
       <div class="fx-h">${sum.total - sum.fixed} topic${sum.total - sum.fixed === 1 ? '' : 's'} from ${her} marked tests to boost${sum.fixed ? ` <small>(${sum.fixed} already boosted)</small>` : ''}</div>
       <p class="fx-sub">${adult ? `Choose what to boost (these, the weakest topics from quizzes, or subjects and topics you pick) and ${F} gets a short route through each topic, first in Today's plan every day until they're boosted.` : "Choose what to boost (these, your weakest topics from quizzes, or subjects and topics you pick) and you'll get a short route through each topic, first in Today's plan every day until they're boosted."}</p>`;
  // A parent can look at each step through practice mode (not in the demo family)
  const peek = adult && !preview && !!studentUid && typeof window !== 'undefined' && !window.LL_DEMO;
  const peekHref = (t, s) => `${stepHref(t, s)}&practice=${encodeURIComponent(studentUid)}`;
  // Their own pack: straight to the topic in My packs, to see or edit the questions
  const editHref = t => url('admin.html', { mine: 'parent', pack: t.packId, subject: t.subjectId, topic: t.id });
  const stepPill = (t, s, label) => {
    const done = s === 'notes' ? t.notes : s === 'cards' ? t.cards : s === 'quiz' ? !!t.quiz : t.fixed;
    const skipped = (s === 'notes' || s === 'cards') && !done && !!t.quiz;
    const wait = s === 'check' && t.quiz && !t.fixed && t.checkFrom > now;
    const isNext = t.next === s && !wait;
    const extra = s === 'quiz' && t.quiz ? ` ${t.quiz.pct}%` : s === 'check' && t.check ? ` ${t.check.pct}%` : wait ? ` from ${dayText(t.checkFrom)}` : '';
    const cls = `fx-step${done ? ' done' : ''}${isNext ? ' next' : ''}${wait ? ' wait' : ''}${skipped ? ' skip' : ''}`;
    const text = `${done ? '✓ ' : ''}${label}${extra}`;
    const title = skipped ? ' title="Skipped: went straight to the quiz"' : '';
    // Parents: open the step as the student sees it, in practice mode (new window, nothing saved)
    if (adult && peek && !wait && !(s === 'check' && !t.quiz)) {
      const tip = title || ` title="Opens ${F}'s ${label.toLowerCase()} in practice mode: nothing is saved to ${F}'s account"`;
      return `<a class="${cls}" href="${esc(peekHref(t, s))}" target="clasp-view-${esc(studentUid)}" rel="opener"${tip}>${esc(text)}</a>`;
    }
    if (adult || preview || wait || (s === 'check' && !t.quiz)) return `<span class="${cls}"${title}>${esc(text)}</span>`;
    return `<a class="${cls}" href="${esc(stepHref(t, s))}" data-fx-step="${s}" data-fx-key="${esc(t.key)}"${title}>${esc(text)}</a>`;
  };
  const qs = profile?.fixTests?.qs || {};
  const row = t => {
    const q = qs[t.key];
    const parentActs = adult ? `<div class="fx-racts">
        <button type="button" class="fx-btn" data-fx-nudge="${esc(t.key)}">💬 Nudge ${F}</button>
        ${!t.fixed && t.tests.length && canWrite && canWrite(t) ? (q
          ? `<span class="fx-done">✓ ${q.n} practice question${q.n === 1 ? '' : 's'} added ${esc(dayText(q.at))}, in ${F}'s quizzes on this topic</span><a class="fx-btn" href="${esc(editHref(t))}">See or edit them</a>${peek ? `<a class="fx-btn" href="${esc(peekHref(t, 'quiz'))}" target="clasp-view-${esc(studentUid)}" rel="opener" title="Opens the quiz as ${F} sees it, in practice mode: nothing is saved">Try the quiz</a>` : ''}<button type="button" class="fx-btn" data-fx-ai="${esc(t.key)}">Add more</button>`
          : `<button type="button" class="fx-btn" data-fx-ai="${esc(t.key)}" title="About 8 questions aimed at where marks were lost on the paper, added to this topic in your pack">✨ Add practice questions like the test</button>`) : ''}
      </div>` : !adult && (q || (t.fixed && !preview)) ? `<div class="fx-racts">${q ? `<span class="fx-done">✨ ${q.n} new practice question${q.n === 1 ? '' : 's'} added for this topic</span>` : ''}${t.fixed && !preview
        ? `<a class="fx-btn" href="${esc(stepHref(t, 'again'))}">Quiz again</a><a class="fx-btn" href="${esc(stepHref(t, 'notes'))}">Notes</a>` : ''}</div>` : '';
    return `<div class="fx-row${t.fixed ? ' fixed' : ''}" data-fx-subj="${esc(t.subject || '')}">
      <div class="fx-top"><div><b>${esc(t.name)}</b><small>${esc([t.subject, srcText(t, { adult, first, setter })].filter(Boolean).join(' · '))}</small></div>${!adult && parentSet && t.by === 'student' ? '<span class="fx-tag">Added by you</span>' : ''}</div>
      <div class="fx-next${t.fixed ? ' ok' : ''}">${esc(nextText(t, now, adult, first))}</div>
      <div class="fx-steps">${stepPill(t, 'notes', 'Notes')}${stepPill(t, 'cards', 'Cards')}${stepPill(t, 'quiz', 'Quiz')}${stepPill(t, 'check', 'Check back')}</div>
      ${parentActs}
    </div>`;
  };
  const ready = byPriority(list.filter(t => !t.fixed && !(t.next === 'check' && t.checkFrom > now)), profile, now);
  const waiting = list.filter(t => !t.fixed && t.next === 'check' && t.checkFrom > now);
  const fixed = list.filter(t => t.fixed);
  const group = (title, sub, l) => l.length ? `<div class="fx-g"><div class="fx-gh">${title} <span>${l.length}</span></div>${sub ? `<p class="fx-gsub">${sub}</p>` : ''}${l.map(row).join('')}</div>` : '';
  const rows = group(adult ? `Ready for ${F} to do now` : 'Ready to do now', '', ready)
    + group('Waiting for the check back', `The check-back quiz opens ${CHECK_DAYS} days after the first quiz, to see if it has stuck.`, waiting)
    + group('Boosted', adult ? `${F} can still practise these to close any gaps left.` : 'Still a gap or two? Quiz again or look at the notes any time.', fixed);
  // Weaker areas that aren't topics yet: matched to a topic (anyone) or added as one (whoever owns the pack)
  const loose = preview ? [] : unmatchedAreas(profile, now);
  const looseRow = a => {
    const canAdd = adult && canWrite && canWrite({ packId: a.packId });
    return `<div class="fx-row fx-lrow" data-fx-subj="${esc(a.subject)}" data-fx-loose="${esc(a.key)}">
      <div class="fx-top"><div><b>${esc(a.name)}</b><small>${esc([a.subject, `${a.level === 'work' ? 'to work on' : 'getting there'} in ${a.exam}`].join(' · '))}</small></div><span class="fx-tag fx-tag-warn">Not a topic yet</span></div>
      <div class="fx-next">${canAdd ? `Not a topic in ${esc(a.subject || 'this subject')} yet, so there's nothing to practise. Match it to a topic, or add it as one.`
        : `Not a topic in ${esc(a.subject || 'this subject')} yet, so there's nothing to practise. Match it to a topic${adult ? '' : ', or ask whoever made the pack to add it'}.`}</div>
      <div class="fx-racts"><button type="button" class="fx-btn" data-fx-match>🔗 Match to a topic</button>${canAdd ? '<button type="button" class="fx-btn" data-fx-newtopic>➕ Add as a topic</button>' : ''}</div>
      <div class="fx-lpick"></div>
    </div>`;
  };
  const looseHtml = loose.length ? `<div class="fx-g fx-loose"><div class="fx-gh">Not in the boost yet <span>${loose.length}</span></div>
      <p class="fx-gsub">${loose.length === 1 ? 'This weaker area' : 'These weaker areas'} from marked tests ${loose.length === 1 ? "isn't" : "aren't"} a topic in the pack yet, so ${loose.length === 1 ? "it can't" : "they can't"} be boosted.</p>${loose.map(looseRow).join('')}</div>` : '';
  // Parents: one line per subject (topics, boosted, in today's plan, areas that need a topic), and today's list
  const today = adult && dive ? todayBoost(profile, now) : [];
  // Parents: grouped by subject. Each subject is one line (open it to see its topics); each topic
  // is one line with where it's got to (open it for the steps and buttons)
  const todayKeys = new Map(today.map(x => [x.t.key, x.done]));
  const status = t => {
    if (t.fixed) return { cls: 'ok', text: `✓ Boosted${t.check ? ` · check back ${t.check.pct}%` : ''}` };
    if (t.next === 'check' && t.checkFrom > now) {
      const sameDay = new Date(t.checkFrom).toDateString() === new Date(now).toDateString();
      return { cls: 'wait', text: `Quiz ${t.quiz.pct}% · check back ${sameDay ? `from ${new Date(t.checkFrom).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })} today` : `from ${dayText(t.checkFrom)}`}` };
    }
    if (t.next === 'check') return { cls: 'due', text: t.check ? `Check back ${t.check.pct}% · needs another go` : `Quiz ${t.quiz.pct}% · check back ready now` };
    if (isStarted(t)) return { cls: 'on', text: `Started · next: ${t.next === 'cards' ? 'the cards' : t.next === 'quiz' ? 'the quiz' : 'the notes'}` };
    return { cls: 'new', text: 'Not started' };
  };
  const groups = (() => {
    if (!adult || (!list.length && !loose.length)) return '';
    const by = new Map();
    const get = n => { if (!by.has(n)) by.set(n, { n, topics: [], loose: [], fixed: 0, started: 0, today: 0 }); return by.get(n); };
    [...ready, ...waiting, ...fixed].forEach(t => { const o = get(t.subject || 'Other'); o.topics.push(t); if (t.fixed) o.fixed++; else if (isStarted(t)) o.started++; if (todayKeys.has(t.key)) o.today++; });
    loose.forEach(x => get(x.subject || 'Other').loose.push(x));
    const trow = t => {
      const st = status(t), q = qs[t.key];
      const td = todayKeys.has(t.key) ? `<span class="fx-tb fx-tb-today">${todayKeys.get(t.key) ? '✓ Done today' : 'In today\'s plan'}</span>` : '';
      return `<details class="fx-trow" data-fx-subj="${esc(t.subject || '')}"><summary><span class="fx-tn">${esc(t.name)}</span><span class="fx-tb fx-st-${st.cls}">${esc(st.text)}</span>${td}${q ? `<span class="fx-tq" title="Practice questions written from the test">${q.n} questions from the test</span>` : ''}</summary>${row(t)}</details>`;
    };
    const lrow = x => `<details class="fx-trow" open data-fx-subj="${esc(x.subject || '')}"><summary><span class="fx-tn">${esc(x.name)}</span><span class="fx-tb fx-st-warn">Not a topic yet</span></summary>${looseRow(x)}</details>`;
    const secs = [...by.values()].sort((a, b) => b.loose.length - a.loose.length || b.today - a.today || b.topics.length - a.topics.length || a.n.localeCompare(b.n)).map(o => {
      const bits = [T(o.topics.length), `${o.started} started`, `${o.fixed} boosted`].join(' · ');
      return `<details class="fx-subsec"${o.loose.length ? ' open' : ''}><summary><span class="fx-sn">${esc(o.n)}</span><span class="fx-sbits">${bits}</span>${o.today ? `<span class="fx-tb fx-tb-today">${o.today} today</span>` : ''}${o.loose.length ? `<span class="fx-tb fx-st-warn">${o.loose.length} not a topic yet</span>` : ''}</summary>
        <div class="fx-subbody">${o.loose.map(lrow).join('')}${o.topics.map(trow).join('')}</div></details>`;
    }).join('');
    const todayLine = dive ? (today.length
      ? `<p class="fx-today"><b>In ${F}'s Today's plan today:</b> ${today.map(x => `${x.done ? '✓ ' : ''}${esc(x.t.name)} <small>(${esc(x.t.subject || '')})</small>`).join(', ')}</p>`
      : `<p class="fx-today"><b>Nothing to boost today:</b> the rest are waiting for their check back.</p>`) : '';
    return `<div class="fx-sum">${todayLine}<div class="fx-gh">By subject <small class="fx-ghs">Tap a subject to see its topics, and a topic for its steps</small></div><div class="fx-subsecs">${secs}</div></div>`;
  })();
  const next = !adult ? nextFixStep(profile, now) : null;
  const go = next && next.ready && !preview ? `<a class="btn btn-primary fx-go" href="${esc(next.href)}" data-fx-step="${next.step}" data-fx-key="${esc(next.t.key)}">${esc(next.title)}</a>` : '';
  const acts = adult
    ? `<div class="fx-acts">${dive ? `<button type="button" class="btn btn-secondary btn-sm" data-fx-setup>Change what's boosted or the date</button><button type="button" class="btn btn-ghost btn-sm" data-fx-stop>End the boost</button>` : `<button type="button" class="btn btn-primary btn-sm" data-fx-setup>Choose what to boost</button>`}</div>`
    : `<div class="fx-acts">${go}${preview ? '' : !dive ? `<button type="button" class="btn ${go ? 'btn-secondary' : 'btn-primary'} btn-sm" data-fx-setup>Choose what to boost</button>`
        : parentSet ? `<button type="button" class="btn btn-secondary btn-sm" data-fx-add>Add my own topics</button>`
        : `<button type="button" class="btn btn-secondary btn-sm" data-fx-setup>Change</button><button type="button" class="btn btn-ghost btn-sm" data-fx-stop>End the boost</button>`}</div>`;
  const listHtml = rows || (loose.length ? '' : `<p class="fx-sub">Nothing to boost in what was chosen.</p>`);
  // Parents: the summary first, then the topic-by-topic list folded underneath
  const body = adult && groups
    ? `<div class="fx-list fx-grouped">${groups}</div>`
    : `<div class="fx-list">${looseHtml}${listHtml}</div>`;
  return `<div class="fx-card" id="fix-my-tests">${head}${how}${acts}${body}</div>`;
}

// Practice questions written for a topic: kept on the deep dive so the row can say so
export async function notePractice(uid, profile, key, n) {
  const { db, doc, updateDoc, FieldPath } = await fs();
  const was = profile.fixTests?.qs?.[key];
  const rec = { n: (was && was.n || 0) + n, at: Date.now() };
  await updateDoc(doc(db, 'users', uid), new FieldPath('fixTests', 'qs', key), rec);
  profile.fixTests = profile.fixTests || {};
  profile.fixTests.qs = { ...(profile.fixTests.qs || {}), [key]: rec };
}

/* ── Choosing what to boost ─────────────────────────────────
   One form, three parts:
   1 Weaker areas from marked tests: all of them (and new ones as they come), some, or none
   2 The weakest topics from quizzes, and subjects or topics to choose (loaded after it opens)
   3 How long for: 3 days to 3 weeks, or a date
   mode 'add' (a student adding to a parent's boost): part 2 only. */
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const DURATIONS = [[3, '3 days'], [5, '5 days'], [7, 'A week'], [14, '2 weeks'], [21, '3 weeks']];
export function setupHtml(profile, { now = Date.now(), mode = 'full', adult = false, first = 'They' } = {}) {
  const dive = deepDive(profile);
  const F = esc(first);
  const all = Object.entries(profile?.examInsights || {}).map(([key, ins]) => ({ key, ins }))
    .filter(({ ins }) => ins && ins.packId && ins.subjectId && ((ins.focus || []).length || (ins.getting || []).length))
    .sort((a, b) => (b.ins.at || 0) - (a.ins.at || 0));
  const recent = testsWithWork(profile, { now });
  const tmode = dive ? (dive.allTests ? 'all' : (dive.keys || []).length ? 'pick' : 'none') : recent.length ? 'all' : 'none';
  const chosen = new Set(dive ? (dive.keys || []) : recent.map(x => x.key));
  const nTopics = new Set(recent.flatMap(({ ins }) => [...(ins.focus || []), ...(ins.getting || [])].filter(t => t?.id).map(t => `${ins.subjectId}~${t.id}`))).size;
  const tests = mode === 'add' ? '' : `<div class="fx-sec"><div class="fx-sh">Weaker areas from marked tests</div>
    ${all.length ? `
      <label class="fx-opt"><input type="radio" name="fx-tmode" value="all"${tmode === 'all' ? ' checked' : ''}> <span><b>All weaker test areas</b> <small>${recent.length ? `${nTopics} topic${nTopics === 1 ? '' : 's'} from ${recent.length} test${recent.length === 1 ? '' : 's'}, plus any marked test added while it runs` : 'Any marked test added while it runs'}</small></span></label>
      <label class="fx-opt"><input type="radio" name="fx-tmode" value="pick"${tmode === 'pick' ? ' checked' : ''}> <span><b>Choose tests</b></span></label>
      <div class="fx-tests"${tmode === 'pick' ? '' : ' hidden'}>
        ${all.map(({ key, ins }) => `<label class="fx-test"><input type="checkbox" value="${esc(key)}"${chosen.has(key) ? ' checked' : ''}> <span><b>${esc(ins.exam || 'Test')}</b> <small>${esc(ins.subject || '')}${ins.at ? ` · added ${esc(dayText(ins.at))}` : ''} · ${(ins.focus || []).length} to work on, ${(ins.getting || []).length} getting there</small></span></label>`).join('')}
      </div>
      <label class="fx-opt"><input type="radio" name="fx-tmode" value="none"${tmode === 'none' ? ' checked' : ''}> <span><b>None</b> <small>Just the topics chosen below</small></span></label>`
    : `<p class="fx-sub">No marked tests with topics to work on yet. Once a marked paper is added to a test, its weaker areas can go in here too.</p>`}
  </div>`;
  const kept = (dive?.picks || []);
  const locked = x => mode === 'add' && x.by !== 'student';
  const keptHtml = kept.length ? `<div class="fx-sec"><div class="fx-sh">${mode === 'add' ? 'In the boost already' : 'Chosen already'} <small>Untick to take one off</small></div><div class="fx-chips">
      ${kept.map(x => `<label class="fx-chip${locked(x) ? ' locked' : ''}"${locked(x) ? ` title="Set by ${esc(setterName(dive) || 'your parent')}: only they can take it off"` : ''}><input type="checkbox" data-fx-keep="${esc(x.k || topicKey(x.packId, x.subjectId, x.id))}" checked${locked(x) ? ' disabled' : ''}> ${esc(x.name)} <small>${esc(x.subject || '')}${x.by === 'student' && dive?.by === 'parent' ? (adult ? ` · ${F} added` : ' · you added') : ''}</small></label>`).join('')}
    </div></div>` : '';
  const def = new Date(now + 7 * DAY);
  const untilVal = dive?.until || isoDay(def);
  const length = mode === 'add' ? '' : `<div class="fx-sec"><div class="fx-sh">For how long?</div>
    <div class="fx-chips">${DURATIONS.map(([d, l]) => `<button type="button" class="fx-dur${isoDay(new Date(now + d * DAY)) === untilVal ? ' on' : ''}" data-fx-days="${d}">${l}</button>`).join('')}</div>
    <label class="fx-date">Until <input type="date" id="fx-until" value="${esc(untilVal)}" min="${isoDay(new Date(now))}"></label>
    <div class="fx-sh" style="margin-top:6px">How many topics a day?</div>
    <div class="fx-chips">${PER_DAY.map(n => `<button type="button" class="fx-dur${perDayValue(profile) === n ? ' on' : ''}" data-fx-per="${n}">${n ? `${n} a day` : 'All of them'}</button>`).join('')}</div>
    <p class="fx-sub" style="margin:0">Each topic step is about 8 minutes. "All of them" suits a few small topics; with lots of topics it makes a long day.</p>
  </div>`;
  const lead = mode === 'add'
    ? `<p class="fx-sub">${esc(setterName(dive) || 'Your parent')}'s topics stay first. Add anything else you'd like to boost: it comes after theirs.</p>`
    : `<p class="fx-sub">${adult ? `Whatever you choose comes first in ${F}'s Today's plan` : 'Whatever you choose comes first in your Today\'s plan'}, straight after reviews, then the usual plan carries on.</p>`;
  return `<div class="fx-setup">
    ${lead}${tests}${keptHtml}
    <div class="fx-sec" id="fx-more"><div class="fx-sh">Weakest topics and chosen subjects</div><p class="fx-sub">Loading ${adult ? `${F}'s` : 'your'} subjects…</p></div>
    ${length}
    <div class="fx-acts"><button type="button" class="btn btn-primary btn-sm" data-fx-save>${mode === 'add' ? 'Add to the boost' : dive ? 'Save' : 'Start boosting'}</button><button type="button" class="btn btn-ghost btn-sm" data-fx-cancel>Cancel</button></div>
  </div>`;
}
export const pickedTests = el => [...el.querySelectorAll('.fx-test input:checked')].map(i => i.value);

/* Every subject the student has, with each topic's strength:
   [{ packId, id, name, packName, topics: [{ id, name, status }] }] (Plus-locked topics left out) */
export async function loadBoostChoices(profile) {
  const [{ loadPlanSubjects }, { topicMastery, routeOrder }, { topicLocked }, { db, collection, getDocs }] = await Promise.all([
    import('./plan-view.js?v=20261223g'), import('./topic-mastery.js?v=20261223g'), import('./access.js?v=20261223g'),
    fs()]);
  const { groups, multi } = await loadPlanSubjects(profile, { content: false });
  const subs = groups.flatMap(g => g.subjects);
  const out = await Promise.all(subs.map(async s => {
    const snap = await getDocs(collection(db, `content/${s.packId}/subjects/${s.id}/topics`)).catch(() => null);
    const list = []; snap?.forEach(d => list.push({ id: d.id, ...d.data() }));
    list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.name || '').localeCompare(String(b.name || '')));
    const usable = list.filter(t => !topicLocked(t, profile) && (!t.cardSet || (t.keyPoints || []).length));
    const m = topicMastery(profile, s.id, s.packId, usable);
    const topics = routeOrder(usable).filter(t => !t.mixed)
      .map(t => ({ id: t.id, name: t.name || 'Topic', status: m[t.id]?.status || 'never', ready: !!((t.keyPoints || []).length || m[t.id]?.answered || m[t.id]?.last) }));
    return { packId: s.packId, id: s.id, name: s.name || 'Subject', emoji: s.emoji || '', packName: multi ? s.packName : '', topics };
  }));
  return out.filter(s => s.topics.length);
}
const DOT = { focus: '#e2604f', getting: '#e0a43a', strong: '#2e9e8a', never: '#8a8f98' };
const LABEL = { focus: 'Work on this', getting: 'Getting there', strong: 'Strong', never: 'Not started' };
export function choicesHtml(subjects, { adult = false, first = 'They' } = {}) {
  if (!subjects.length) return `<div class="fx-sh">Weakest topics and chosen subjects</div><p class="fx-sub">No subjects with topics yet.</p>`;
  const weak = subjects.flatMap(s => s.topics.filter(t => t.status === 'focus').map(t => ({ ...t, s })));
  const getting = subjects.flatMap(s => s.topics.filter(t => t.status === 'getting').map(t => ({ ...t, s })));
  const names = l => l.slice(0, 4).map(t => esc(t.name)).join(', ') + (l.length > 4 ? ` and ${l.length - 4} more` : '');
  const auto = `<div class="fx-sh">Weakest topics from quizzes</div>
    ${weak.length || getting.length ? `
      ${weak.length ? `<label class="fx-opt"><input type="checkbox" data-fx-weak="focus"> <span><b><i class="fx-dot" style="background:${DOT.focus}"></i>${weak.length === 1 ? 'The' : `All ${weak.length}`} "Work on this" topic${weak.length === 1 ? '' : 's'}</b> <small>${names(weak)}</small></span></label>` : ''}
      ${getting.length ? `<label class="fx-opt"><input type="checkbox" data-fx-weak="getting"> <span><b><i class="fx-dot" style="background:${DOT.getting}"></i>${getting.length === 1 ? 'The' : `All ${getting.length}`} "Getting there" topic${getting.length === 1 ? '' : 's'}</b> <small>${names(getting)}</small></span></label>` : ''}`
    : `<p class="fx-sub">No weaker topics from quizzes yet: they show up once ${adult ? `${esc(first)} has` : "you've"} done a few quizzes.</p>`}`;
  const subj = `<div class="fx-sh" style="margin-top:10px">Choose subjects or topics</div>
    <div class="fx-subjs">${subjects.map((s, i) => {
      const notStrong = s.topics.filter(t => t.status !== 'strong').length;
      return `<details class="fx-subj"><summary><span>${esc(s.emoji || '📚')} ${esc(s.name)}${s.packName ? ` <small>${esc(s.packName)}</small>` : ''}</span><small>${s.topics.length} topic${s.topics.length === 1 ? '' : 's'}</small></summary>
        <label class="fx-opt fx-whole"><input type="checkbox" data-fx-subject="${i}"> <span><b>The whole subject</b> <small>${notStrong && notStrong < s.topics.length ? `its ${notStrong} topic${notStrong === 1 ? '' : 's'} not yet strong` : `all ${s.topics.length} topic${s.topics.length === 1 ? '' : 's'}`}</small></span></label>
        <div class="fx-tlist">${s.topics.map((t, j) => `<label class="fx-topic"><input type="checkbox" data-fx-topic="${i}:${j}"> <i class="fx-dot" style="background:${DOT[t.status]}" title="${LABEL[t.status]}"></i>${esc(t.name)}</label>`).join('')}</div>
      </details>`; }).join('')}</div>
    <p class="fx-key">${['focus', 'getting', 'strong', 'never'].map(k => `<span><i class="fx-dot" style="background:${DOT[k]}"></i>${LABEL[k]}</span>`).join('')}</p>`;
  return auto + subj;
}
// What's ticked in the form: new picks (each tagged with where it came from)
export function readChoices(box, subjects, by) {
  const out = [], at = Date.now();
  const add = (s, t, src, level = '') => out.push({ packId: s.packId, subjectId: s.id, subject: s.name, id: t.id, name: t.name, src, level, by, at });
  box.querySelectorAll('[data-fx-weak]:checked').forEach(i => subjects.forEach(s => s.topics.filter(t => t.status === i.dataset.fxWeak)
    .forEach(t => add(s, t, 'weak', i.dataset.fxWeak === 'focus' ? 'work' : 'getting'))));
  box.querySelectorAll('[data-fx-subject]:checked').forEach(i => {
    const s = subjects[+i.dataset.fxSubject]; if (!s) return;
    const open = s.topics.filter(t => t.status !== 'strong');
    (open.length ? open : s.topics).forEach(t => add(s, t, 'subject'));
  });
  box.querySelectorAll('[data-fx-topic]:checked').forEach(i => {
    const [a, b] = i.dataset.fxTopic.split(':').map(Number); const s = subjects[a]; const t = s?.topics[b];
    if (t) add(s, t, 'topic');
  });
  return out;
}
// Old picks kept (ticked) plus new ones, one per topic (the first wins, so a parent's stays theirs)
export function mergePicks(kept, fresh) {
  const seen = new Set(), out = [];
  [...kept, ...fresh].forEach(x => { const k = topicKey(x.packId, x.subjectId, x.id); if (seen.has(k)) return; seen.add(k); out.push(x); });
  return out;
}

/* ── Practice questions in the style of the marks lost (Plus or the free try) ──
   Adds about 8 questions to the topic, marked source 'fix'. Returns how many. */
export async function writePracticeQuestions(t, profile) {
  const ins = t.tests.map(x => profile?.examInsights?.[x.key]).find(Boolean) || {};
  const { db, doc, getDoc, getDocs, addDoc, collection, serverTimestamp } = await fs();
  const path = `content/${t.packId}/subjects/${t.subjectId}/topics/${t.id}`;
  const [tSnap, sSnap] = await Promise.all([getDoc(doc(db, path)), getDoc(doc(db, `content/${t.packId}/subjects/${t.subjectId}`))]);
  const kps = tSnap.data()?.keyPoints || [];
  const tw = await import('./topic-wizard.js?v=20261223g');
  const notes = tw.notesToText(kps);
  if (!notes) throw new Error(`${t.name} has no notes yet, so there's nothing to write questions from. Add notes to the topic first.`);
  const lost = (ins.lost || []).slice(0, 4).map(x => `${x.name} (${x.marks} mark${x.marks === 1 ? '' : 's'})`);
  const skills = (ins.skills || []).filter(x => x.of > 0 && x.got / x.of < 0.6).slice(0, 3).map(x => x.name);
  const written = (ins.lost || []).some(x => /explain|describe|evaluat|extended|longer|6|written|answer/i.test(x.name || '')) || skills.some(n => /explain|evaluat|extended|apply/i.test(n));
  const types = written ? ['short', 'mcq', 'fill'] : ['mcq', 'short', 'fill', 'tf'];
  const sd = sSnap.data() || {};
  const context = [sd.level, sd.examBoard, sd.name || t.subject, t.name].filter(Boolean).join(' ');
  const style = `\n\nThese questions are for a student who lost marks on this topic in a school test (${ins.exam || 'a test'}).`
    + (lost.length ? ` Marks were lost on: ${lost.join('; ')}.` : '')
    + (skills.length ? ` Weakest skills: ${skills.join(', ')}.` : '')
    + ((ins.fixes || []).length ? ` The teacher's or marker's points to fix: ${(ins.fixes || []).slice(0, 4).join('; ')}.` : '')
    + (ins.tip ? ` Exam tip given: ${ins.tip}.` : '')
    + ' Write questions in the style of a school test that practise exactly these weaknesses for this topic (for example, if marks were lost explaining, ask the student to explain).';
  // Questions already on the topic: don't repeat them
  const textOf = q => q.question || q.sentence || q.instruction || '';
  const saved = [];
  (await getDocs(collection(db, `${path}/questions`)).catch(() => null))?.forEach(d => { const x = textOf(d.data()); if (x) saved.push(x); });
  const avoid = saved.length ? `\n\nQuestions already written. Do NOT repeat these:\n${saved.slice(-80).map(x => '- ' + x).join('\n')}` : '';
  const { askClaude, textOf: replyText, findArrayLoose } = await import('./ai.js?v=20261223g');
  const isQ = q => q && tw.QUESTION_TYPES.some(x => x.id === q.type);
  let qs = [];
  for (let i = 0; i < 2 && !qs.length; i++) {
    const data = await askClaude('generation', tw.questionsPrompt(notes + style + avoid, 8, types, context), 8000);
    qs = findArrayLoose(replyText(data), isQ);
  }
  if (!qs.length) throw new Error('Nothing came back. Please try again.');
  qs.forEach(q => { if (q.type === 'tf' && typeof q.answer !== 'boolean') q.answer = String(q.answer).trim().toLowerCase() === 'true'; });
  const col = collection(db, `${path}/questions`);
  await Promise.all(qs.slice(0, 10).map(q => addDoc(col, { ...q, createdAt: serverTimestamp(), source: 'fix', fixFor: t.tests[0]?.key || '' })));
  return Math.min(qs.length, 10);
}

export const FIX_CSS = `
.fx-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 14px); padding: 18px; margin: 0 0 16px; box-shadow: var(--shadow-card); }
.fx-k { font-size: .8rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; letter-spacing: .04em; }
.fx-h { font-family: var(--font-heading); font-weight: 800; font-size: 1.15rem; margin: 4px 0 6px; color: var(--color-text); }
.fx-sub { font-size: .86rem; color: var(--color-text-muted); line-height: 1.5; margin: 6px 0 0; }
.fx-bar { height: 8px; border-radius: 4px; background: var(--color-surface-2); overflow: hidden; }
.fx-bar i { display: block; height: 100%; background: var(--color-success, #0e9f6e); border-radius: 4px; }
.fx-meta { font-size: .9rem; color: var(--color-text); margin: 0 0 8px; }
.fx-prog { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: .9rem; margin: 2px 0 6px; color: var(--color-text-muted); }
.fx-p b { font-size: 1.05rem; color: var(--color-text); margin-right: 3px; }
.fx-p::before { content: ''; display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--color-surface-2); border: 1px solid var(--color-border); margin-right: 6px; vertical-align: 1px; }
.fx-p-ok::before { background: var(--color-success, #0e9f6e); border-color: transparent; }
.fx-p-on::before { background: #e0a43a; border-color: transparent; }
.fx-bar { display: flex; }
.fx-bar i.fx-bar-on { background: #e0a43a; border-radius: 0 4px 4px 0; }
.fx-meta-sub { font-size: .8rem; color: var(--color-text-muted); margin: 6px 0 4px; }
.fx-how { margin: 12px 0 0; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface-2); }
.fx-how summary { cursor: pointer; padding: 10px 14px; font-weight: 700; font-size: .88rem; color: var(--color-text); }
.fx-how-g { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 18px; padding: 0 14px 12px; }
.fx-how-g b { display: block; font-size: .85rem; color: var(--color-text); margin-bottom: 2px; }
.fx-how-g span { font-size: .84rem; color: var(--color-text-muted); line-height: 1.45; }
.fx-g { margin-top: 14px; }
.fx-gh { font-family: var(--font-heading); font-weight: 800; font-size: .95rem; color: var(--color-text); padding-bottom: 6px; }
.fx-gh span { display: inline-block; min-width: 22px; padding: 0 7px; border-radius: 999px; background: var(--color-surface-2); font-size: .78rem; text-align: center; margin-left: 4px; color: var(--color-text-muted); }
.fx-gsub { font-size: .8rem; color: var(--color-text-muted); margin: -2px 0 4px; }
.fx-next { font-size: .86rem; font-weight: 700; color: var(--color-primary); margin-top: 4px; }
.fx-next.ok { color: var(--color-success, #0e9f6e); }
.fx-step.skip { opacity: .5; text-decoration: line-through; }
.fx-racts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 10px; }
.fx-btn { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 999px; padding: 5px 12px; font: 600 .82rem var(--font-ui); color: var(--color-text); cursor: pointer; }
.fx-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.fx-btn:disabled { opacity: .6; cursor: wait; }
.fx-done { font-size: .82rem; font-weight: 600; color: var(--color-success, #0e9f6e); }
.fx-acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 4px; }
.fx-list { display: flex; flex-direction: column; margin-top: 8px; }
.fx-row { padding: 12px 0; border-top: 1px solid var(--color-border); }
.fx-tag-warn { background: #fdecea; color: #b5442f; }
.fx-loose .fx-gh { color: #b5442f; }
.fx-lform { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
.fx-lsel { padding: 6px 8px; border-radius: 8px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); font: .85rem var(--font-ui); max-width: 100%; }
.fx-sum { margin: 14px 0 6px; }
.fx-today { font-size: .86rem; margin: 0 0 8px; line-height: 1.5; }
.fx-today small { color: var(--color-text-muted); }
.fx-ss-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
.fx-ss { text-align: left; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 12px; padding: 9px 12px; cursor: pointer; font: inherit; color: var(--color-text); }
.fx-ss:hover, .fx-ss.on { border-color: var(--color-primary); }
.fx-ss b { display: block; font-size: .92rem; }
.fx-ss small { color: var(--color-text-muted); font-size: .78rem; line-height: 1.4; }
.fx-ss-today { color: var(--color-primary); font-weight: 700; }
.fx-ss-warn { color: #b5442f; font-weight: 700; }
.fx-linkbtn { background: none; border: 0; padding: 0; color: var(--color-primary); font: inherit; font-weight: 700; cursor: pointer; text-decoration: underline; }
.fx-all { margin-top: 10px; }
.fx-ghs { font: 400 .78rem var(--font-ui); color: var(--color-text-muted); margin-left: 6px; }
.fx-subsecs { border: 1px solid var(--color-border); border-radius: 12px; overflow: hidden; }
.fx-subsec + .fx-subsec { border-top: 1px solid var(--color-border); }
.fx-subsec > summary { list-style: none; cursor: pointer; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 12px 14px; background: var(--color-surface); }
.fx-subsec > summary::-webkit-details-marker, .fx-trow > summary::-webkit-details-marker { display: none; }
.fx-subsec > summary::before, .fx-trow > summary::before { content: '›'; display: inline-block; width: 12px; color: var(--color-text-muted); font-weight: 700; transition: transform .15s; }
.fx-subsec[open] > summary::before, .fx-trow[open] > summary::before { transform: rotate(90deg); }
.fx-sn { font-weight: 800; font-size: .98rem; }
.fx-sbits { font-size: .82rem; color: var(--color-text-muted); }
.fx-subbody { padding: 0 14px 6px 14px; }
.fx-trow { border-top: 1px solid var(--color-border); }
.fx-trow > summary { list-style: none; cursor: pointer; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 10px 0 10px 12px; }
.fx-tn { font-weight: 700; font-size: .9rem; margin-right: 4px; }
.fx-tb { font: 700 .74rem var(--font-ui); padding: 2px 9px; border-radius: 999px; background: var(--color-surface-2); color: var(--color-text-muted); white-space: nowrap; }
.fx-tb-today { background: rgba(13,138,124,.12); color: var(--color-primary); }
.fx-st-ok { background: rgba(14,159,110,.14); color: #0b7a55; }
.fx-st-wait { background: rgba(224,164,58,.16); color: #9a6a12; }
.fx-st-due { background: rgba(226,96,79,.14); color: #b5442f; }
.fx-st-on { background: rgba(224,164,58,.16); color: #9a6a12; }
.fx-st-warn { background: #fdecea; color: #b5442f; }
.fx-tq { font-size: .76rem; color: var(--color-text-muted); }
.fx-trow .fx-row { border-top: 0; padding: 0 0 12px 32px; }
.fx-trow .fx-row .fx-top b, .fx-trow .fx-row .fx-tag-warn { display: none; }
.fx-grouped { margin-top: 4px; }
.fx-filter-note[hidden], .fx-list [hidden] { display: none !important; }
.fx-all > summary { cursor: pointer; font-weight: 700; font-size: .9rem; padding: 6px 0; color: var(--color-primary); }
.fx-row.fixed .fx-steps { opacity: .7; }
a.fx-btn { text-decoration: none; }
.fx-top { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.fx-top b { display: block; color: var(--color-text); }
.fx-top small { font-size: .78rem; color: var(--color-text-muted); }
.fx-steps { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.fx-step { font-size: .8rem; font-weight: 600; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--color-border); color: var(--color-text-muted); text-decoration: none; background: var(--color-surface); }
a.fx-step:hover { border-color: var(--color-primary); color: var(--color-primary); }
.fx-step.done { background: color-mix(in srgb, var(--color-success, #0e9f6e) 14%, transparent); border-color: transparent; color: var(--color-text); }
.fx-step.next { border-color: var(--color-primary); color: var(--color-primary); font-weight: 800; }
.fx-step.wait { border-style: dashed; }
.fx-setup { margin: 12px 0 4px; padding: 12px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface-2); display: flex; flex-direction: column; gap: 8px; }
.fx-test { display: flex; gap: 8px; align-items: flex-start; font-size: .88rem; cursor: pointer; }
.fx-test input { margin-top: 3px; }
.fx-test small { color: var(--color-text-muted); }
.fx-sec { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--color-border); }
.fx-setup > .fx-sub:first-child { margin: 0 0 2px; }
.fx-sh { font-family: var(--font-heading); font-weight: 800; font-size: .92rem; color: var(--color-text); }
.fx-sh small { font-family: var(--font-ui); font-weight: 500; font-size: .76rem; color: var(--color-text-muted); margin-left: 6px; }
.fx-opt { display: flex; gap: 8px; align-items: flex-start; font-size: .88rem; cursor: pointer; }
.fx-opt input { margin-top: 3px; }
.fx-opt small { display: block; color: var(--color-text-muted); font-size: .78rem; }
.fx-tests { display: flex; flex-direction: column; gap: 6px; margin: 0 0 4px 24px; }
.fx-tests[hidden] { display: none; }
.fx-date input { width: auto; max-width: 190px; padding: 6px 10px; }
.fx-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fx-chip { display: inline-flex; align-items: center; gap: 6px; font-size: .82rem; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface); cursor: pointer; }
.fx-chip small { color: var(--color-text-muted); }
.fx-chip.locked { opacity: .75; cursor: default; }
.fx-dur { font: 600 .82rem var(--font-ui); padding: 5px 12px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); cursor: pointer; }
.fx-dur.on { border-color: var(--color-primary); color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)); }
.fx-subjs { display: flex; flex-direction: column; gap: 6px; }
.fx-subj { border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface); }
.fx-subj summary { cursor: pointer; padding: 8px 12px; display: flex; justify-content: space-between; gap: 10px; font-weight: 700; font-size: .88rem; }
.fx-subj summary small { font-weight: 500; color: var(--color-text-muted); }
.fx-subj .fx-whole { padding: 0 12px 6px; }
.fx-tlist { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 4px 12px; padding: 4px 12px 10px; border-top: 1px dashed var(--color-border); }
.fx-topic { display: flex; align-items: center; gap: 6px; font-size: .84rem; cursor: pointer; }
.fx-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; vertical-align: middle; flex-shrink: 0; }
.fx-key { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .74rem; color: var(--color-text-muted); margin: 2px 0 0; }
.fx-tag { font-size: .72rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--color-surface-2); color: var(--color-text-muted); white-space: nowrap; }
.fx-warn { color: var(--color-warning, #b7791f); font-weight: 600; }
.fx-date { font-size: .88rem; font-weight: 600; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
`;
export function addFixCss() {
  if (document.getElementById('fx-css')) return;
  const s = document.createElement('style'); s.id = 'fx-css'; s.textContent = FIX_CSS; document.head.appendChild(s);
}

/* Wire the card (and the set-up form) in a box. opts: { uid, profile, adult, first, by, byName, preview,
   onChange (redraw), toast, canWrite, onWrite(t) } */
export function wireFixCard(box, opts) {
  if (!box) return;
  const { uid, profile, toast = () => {} } = opts;
  let choices = null;   // subjects and topics for the form, once loaded
  box.onclick = async e => {
    if (e.target.closest('[data-fx-step]')) { if (!opts.preview) stepClick(e, uid, profile); return; }
    // By subject: show one subject's rows (opens the list), or all of them again
    const flt = e.target.closest('[data-fx-filter]');
    if (flt) {
      const n = flt.dataset.fxFilter;
      const all = box.querySelector('.fx-all'); if (all && n) all.open = true;
      box.querySelectorAll('.fx-list .fx-row').forEach(r => { r.hidden = !!n && r.dataset.fxSubj !== n; });
      box.querySelectorAll('.fx-list .fx-g').forEach(g => { g.hidden = !!n && ![...g.querySelectorAll('.fx-row')].some(r => !r.hidden); });
      box.querySelectorAll('[data-fx-filter]').forEach(b => b.classList.toggle('on', !!n && b.dataset.fxFilter === n));
      const note = box.querySelector('.fx-filter-note'); if (note) note.hidden = !n;
      if (n && all) all.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    // A weaker area that isn't a topic yet: match it to one, or add it as one
    const lrow = e.target.closest('[data-fx-loose]');
    if (lrow && !opts.preview) {
      const area = unmatchedAreas(profile).find(a => a.key === lrow.dataset.fxLoose); if (!area) return;
      const pick = lrow.querySelector('.fx-lpick');
      if (e.target.closest('[data-fx-match]')) {
        pick.innerHTML = '<p class="fx-sub">Loading the topics…</p>';
        try {
          const topics = await subjectTopics(area);
          pick.innerHTML = topics.length ? `<div class="fx-lform"><select class="fx-lsel" aria-label="Topic for ${esc(area.name)}"><option value="">Choose a topic in ${esc(area.subject || 'the subject')}…</option>${topics.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>
            <button type="button" class="btn btn-primary btn-sm" data-fx-link>Match</button><button type="button" class="btn btn-ghost btn-sm" data-fx-lcancel>Cancel</button></div>`
            : `<p class="fx-sub">There are no topics in ${esc(area.subject || 'this subject')} yet.</p>`;
          pick._topics = topics;
        } catch (err) { pick.innerHTML = '<p class="fx-sub">Couldn\'t load the topics just now. Please try again.</p>'; }
        return;
      }
      if (e.target.closest('[data-fx-lcancel]')) { pick.innerHTML = ''; return; }
      if (e.target.closest('[data-fx-link]')) {
        const id = pick.querySelector('.fx-lsel')?.value; const t = (pick._topics || []).find(x => x.id === id);
        if (!t) { toast('Choose a topic first', 'error'); return; }
        e.target.disabled = true;
        try { await linkArea(uid, profile, area, t); toast(`${area.name} is now matched to ${t.name}, and in the boost`, 'success'); opts.onChange && opts.onChange(); }
        catch (err) { e.target.disabled = false; toast(err.message?.includes('reload') ? err.message : 'Could not save. Please try again.', 'error'); }
        return;
      }
      if (e.target.closest('[data-fx-newtopic]')) {
        if (!confirm(`Add "${area.name}" as a new topic in ${area.subject || 'this subject'}? It starts empty: you can then add notes and questions to it.`)) return;
        e.target.disabled = true;
        try {
          const tid = await addAreaTopic(uid, profile, area);
          const href = url('admin.html', { mine: 'parent', pack: area.packId, subject: area.subjectId, topic: tid });
          lrow.querySelector('.fx-racts').innerHTML = `<span class="fx-done">✓ Topic added and in the boost. Add notes and questions so there's something to practise.</span><a class="fx-btn" href="${esc(href)}">Add notes and questions</a><button type="button" class="fx-btn" data-fx-ldone>Done</button>`;
          pick.innerHTML = '';
        } catch (err) { e.target.disabled = false; toast('Could not add the topic. Please try again.', 'error'); }
        return;
      }
      if (e.target.closest('[data-fx-ldone]')) { opts.onChange && opts.onChange(); return; }
    }
    const setupBtn = e.target.closest('[data-fx-setup], [data-fx-add]');
    if (setupBtn) {
      const card = box.querySelector('.fx-card'); if (!card || card.querySelector('.fx-setup')) return;
      const mode = setupBtn.matches('[data-fx-add]') ? 'add' : 'full';
      card.querySelector('.fx-acts').insertAdjacentHTML('afterend', setupHtml(profile, { mode, adult: !!opts.adult, first: opts.first || 'They' }));
      const form = card.querySelector('.fx-setup');
      form.dataset.mode = mode;
      form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      choices = null;
      loadBoostChoices(profile).then(list => {
        choices = list;
        const more = form.querySelector('#fx-more'); if (more) more.innerHTML = choicesHtml(list, { adult: !!opts.adult, first: opts.first || 'They' });
      }).catch(err => {
        console.warn('Boost choices not loaded', err);
        const more = form.querySelector('#fx-more'); if (more) more.innerHTML = `<p class="fx-sub">Couldn't load the subjects just now. Please close this and try again.</p>`;
      });
      return;
    }
    const tm = e.target.closest('input[name="fx-tmode"]');
    if (tm) { const l = box.querySelector('.fx-tests'); if (l) l.hidden = tm.value !== 'pick'; return; }
    const dur = e.target.closest('[data-fx-days]');
    if (dur) {
      const d = new Date(Date.now() + Number(dur.dataset.fxDays) * DAY);
      const inp = box.querySelector('#fx-until'); if (inp) inp.value = isoDay(d);
      box.querySelectorAll('[data-fx-days]').forEach(b => b.classList.toggle('on', b === dur));
      return;
    }
    const per = e.target.closest('[data-fx-per]');
    if (per) { box.querySelectorAll('[data-fx-per]').forEach(b => b.classList.toggle('on', b === per)); return; }
    if (e.target.closest('[data-fx-cancel]')) { box.querySelector('.fx-setup')?.remove(); return; }
    if (e.target.closest('[data-fx-save]')) {
      const form = box.querySelector('.fx-setup'); if (!form) return;
      const mode = form.dataset.mode || 'full';
      const dive = deepDive(profile);
      const by = opts.by;
      const keepKeys = new Set([...form.querySelectorAll('[data-fx-keep]')].filter(i => i.checked || i.disabled).map(i => i.dataset.fxKeep));
      const kept = (dive?.picks || []).filter(x => keepKeys.has(x.k || topicKey(x.packId, x.subjectId, x.id)));
      const fresh = choices ? readChoices(form, choices, mode === 'add' ? 'student' : by) : [];
      const picks = mergePicks(kept, fresh);
      if (picks.length > MAX_PICKS) toast(`That's a lot to boost: the first ${MAX_PICKS} topics are kept. Fewer at a time works better.`, 'info');
      let save;
      if (mode === 'add') {
        if (!fresh.length && kept.length === (dive?.picks || []).length) { toast('Tick a topic or subject to add', 'error'); return; }
        save = { picks, mode: 'add', by };
      } else {
        const tmode = form.querySelector('input[name="fx-tmode"]:checked')?.value || 'none';
        const keys = tmode === 'pick' ? pickedTests(form) : [];
        if (tmode === 'pick' && !keys.length) { toast('Tick at least one test, or choose another option', 'error'); return; }
        if (tmode !== 'all' && !keys.length && !picks.length) { toast('Choose something to boost: test areas, weakest topics, a subject or topics', 'error'); return; }
        // A student's change to their own boost keeps any tests the parent had ticked as theirs
        const keyBy = {}; keys.forEach(k => { keyBy[k] = dive?.keyBy?.[k] || by; });
        const perEl = form.querySelector('[data-fx-per].on'); const perOn = perEl ? Number(perEl.dataset.fxPer) : 2;
        save = { keys, allTests: tmode === 'all', picks, until: form.querySelector('#fx-until')?.value || '', by, byName: opts.byName || '', keyBy, perDay: perOn };
      }
      const btn = form.querySelector('[data-fx-save]'); btn.disabled = true;
      try {
        await saveBoost(uid, profile, save);
        toast(mode === 'add' ? 'Added to the boost' : dive ? 'Boost saved' : 'Boost started: it comes first in Today\'s plan', 'success');
        opts.onChange && opts.onChange();
      } catch (err) { btn.disabled = false; toast('Could not save. Please try again.', 'error'); }
      return;
    }
    if (e.target.closest('[data-fx-stop]')) {
      if (!confirm('End this boost? What has been done stays in the progress, and any tests in it drop back to the usual two weeks of focus.')) return;
      try { await stopDeepDive(uid, profile); toast('Boost ended', 'info'); opts.onChange && opts.onChange(); } catch (err) { toast('Could not save. Please try again.', 'error'); }
      return;
    }
    const nu = e.target.closest('[data-fx-nudge]');
    if (nu && opts.onNudge) { const t = fixTopics(profile).find(x => x.key === nu.dataset.fxNudge); if (t) opts.onNudge(t); return; }
    const ai = e.target.closest('[data-fx-ai]');
    if (ai && opts.onWrite) {
      const t = fixTopics(profile).find(x => x.key === ai.dataset.fxAi); if (!t) return;
      ai.disabled = true; const was = ai.innerHTML; ai.textContent = '✨ Writing questions… about a minute';
      let n = 0;
      try { n = await opts.onWrite(t); } finally { ai.disabled = false; ai.innerHTML = was; }
      if (n) {
        await notePractice(uid, profile, t.key, n).catch(err => console.warn('Practice note not saved', err.message));
        opts.onChange && opts.onChange();
      }
    }
  };
}
