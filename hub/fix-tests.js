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
  return f && Array.isArray(f.keys) && f.keys.length && !f.stoppedAt ? f : null;
}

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
  testsWithWork(profile, { keys: keys || (dive ? dive.keys : null), now }).forEach(({ key, ins }) => {
    const add = (t, level) => {
      if (!t?.id) return;
      const k = topicKey(ins.packId, ins.subjectId, t.id);
      const o = map.get(k) || { key: k, packId: ins.packId, subjectId: ins.subjectId, subject: ins.subject || '', id: t.id, name: t.name || 'Topic', level, tests: [], since: 0 };
      if (level === 'work') o.level = 'work';
      o.tests.push({ key, exam: ins.exam || 'Test', at: ins.at || 0 });
      o.since = Math.max(o.since, ins.at || 0);   // the newest test that showed it
      map.set(k, o);
    };
    (ins.focus || []).forEach(t => add(t, 'work'));
    (ins.getting || []).forEach(t => add(t, 'getting'));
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
  // Still to fix first (to work on before getting there, newest test first), fixed last
  return list.sort((a, b) => a.fixed - b.fixed || (a.level === 'work' ? 0 : 1) - (b.level === 'work' ? 0 : 1) || b.since - a.since || a.name.localeCompare(b.name));
}

export function fixSummary(list) {
  return { total: list.length, fixed: list.filter(t => t.fixed).length };
}

// Links for each step of a topic
export function stepHref(t, step) {
  const base = { groupId: t.packId, subjectId: t.subjectId, subjectName: t.subject || 'Subject' };
  if (step === 'notes') return url('mindmap.html', { ...base, scope: t.id, view: 'outline' });
  if (step === 'cards') return url('mindmap.html', { ...base, scope: t.id, view: 'cards' });
  return url('quiz.html', { ...base, topicId: t.id, topicName: t.name, test: step === 'check' ? `Boost: check back on ${t.name}` : step === 'again' ? `Boost: keep ${t.name} strong` : `Boost: ${t.name}` });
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
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  if ((profile?.sessions || []).some(x => x && x.date >= start.getTime() && x.subjectId === t.subjectId)) p += 15;
  return p;
}
export const byPriority = (list, profile, now = Date.now()) => [...list].sort((a, b) => fixPriority(a, profile, now) - fixPriority(b, profile, now) || b.since - a.since || a.name.localeCompare(b.name));

// What was boosted today (a step opened or a quiz on a topic), for Today's plan: the topic or null
export function boostedToday(profile, now = Date.now()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); const t0 = start.getTime();
  return fixTopics(profile, { now }).find(t => (t.notes > t0) || (t.cards > t0)
    || (profile?.sessions || []).some(x => x && x.date >= t0 && x.subjectId === t.subjectId && (x.topicId === t.id || (x.tids || []).includes(t.id)))) || null;
}

// The next thing to do, for Today's plan: { t, step, title, sub, href, ready, readyOn } or null
export function nextFixStep(profile, now = Date.now()) {
  const list = fixTopics(profile, { now });
  const sum = fixSummary(list);
  const todo = byPriority(list.filter(t => !t.fixed), profile, now);
  // A step you can do now: anything but a check-back that isn't due yet
  const t = todo.find(x => x.next !== 'check' || x.checkFrom <= now) || todo[0];
  if (!t) return null;
  const ready = t.next !== 'check' || t.checkFrom <= now;
  return { t, step: t.next, ready, readyOn: ready ? null : t.checkFrom,
    title: `${STEP_TEXT[t.next]}: ${t.name}`,
    sub: `Boost weaker areas · ${sum.fixed} of ${sum.total} topic${sum.total === 1 ? '' : 's'} boosted${t.tests[0] ? ` · from ${t.tests[0].exam}` : ''}`,
    href: stepHref(t, t.next) };
}

/* ── Saving ─────────────────────────────────────────────── */
async function fs() {
  const [{ db }, f] = await Promise.all([import('./firebase-config.js?v=20261216r'), import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js')]);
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
  const { db, doc, updateDoc } = await fs();
  const was = profile.fixTests || {};
  const fixTests = { keys: [...new Set(keys)].slice(0, 20), from: was.keys && !was.stoppedAt ? (was.from || Date.now()) : Date.now(), until: until || null,
    by, byName: String(byName).slice(0, 60), at: Date.now(), steps: was.steps || {}, qs: was.qs || {}, stoppedAt: null };
  await updateDoc(doc(db, 'users', uid), { fixTests });
  profile.fixTests = fixTests;
  return fixTests;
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
  if (!list.length && !dive) return '';
  const sum = fixSummary(list);
  const until = dive?.until ? new Date(dive.until + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const tests = testsWithWork(profile, { keys: dive ? dive.keys : null, now });
  const F = esc(first), her = adult ? `${F}'s` : 'your';
  const testNames = tests.map(x => esc(x.ins.exam || 'a test'));
  const testsText = testNames.length > 3 ? `${testNames.slice(0, 3).join(', ')} and ${testNames.length - 3} more` : testNames.join(', ');
  // How it works: for parents, who does what. Open until something's been fixed.
  const how = adult
    ? `<details class="fx-how"${sum.fixed ? '' : ' open'}><summary>How this works</summary><div class="fx-how-g">
        <div><b>What ${F} does</b><span>Works through each topic: reads the notes, goes through the cards, takes a quiz, then a check-back quiz ${CHECK_DAYS} days later. ${F} sees this on their Tests tab, and the next step is in Today's plan every day, straight after reviews.</span></div>
        <div><b>What comes first</b><span>A check back that's due, then a topic already started, then subjects with a test in the next 3 weeks, then "to work on" before "getting there". One subject a day where possible.</span></div>
        <div><b>When a topic is boosted</b><span>${FIX_PCT}% or more on the check-back quiz. Under that, it stays on the list for another go. Boosted topics can still be practised, and stay in ${F}'s reviews.</span></div>
        <div><b>What you can do</b><span>Keep an eye on this list, send a nudge about a topic, and for topics in packs you made, add practice questions in the style of the test.</span></div>
      </div></details>`
    : `<details class="fx-how"${sum.fixed || list.some(t => t.quiz) ? '' : ' open'}><summary>How this works</summary><div class="fx-how-g">
        <div><b>For each topic</b><span>Read the notes, go through the cards, take a quiz, then a quick check-back quiz ${CHECK_DAYS} days later. Know it already? Go straight to the quiz.</span></div>
        <div><b>Where it shows</b><span>Here, and as step 2 of Today's plan each day (straight after reviews). Check backs that are due come first, then topics you've started, then subjects with a test coming up, then "to work on" before "getting there".</span></div>
        <div><b>Boosted</b><span>${FIX_PCT}% or more on the check back. Still a gap or two? Quiz again any time: boosted topics stay in your reviews too.</span></div>
      </div></details>`;
  const head = dive
    ? `<div class="fx-k">🚀 Boost weaker areas</div>
       <div class="fx-h">${adult ? `${F} is boosting` : "You're boosting"} ${sum.total} weaker topic${sum.total === 1 ? '' : 's'} from ${her} tests</div>
       <div class="fx-meta"><b>${sum.fixed} of ${sum.total} boosted</b>${until ? ` · aiming to finish by ${esc(until)}` : ''}${adult ? ` · started by ${dive.by === 'student' ? F : 'you'}` : ''}</div>
       <div class="fx-bar" role="img" aria-label="${sum.fixed} of ${sum.total} topics boosted"><i style="width:${sum.total ? Math.max(3, Math.round(sum.fixed / sum.total * 100)) : 0}%"></i></div>
       <p class="fx-sub">The weakest topics from ${testsText || 'the marked tests'}.</p>`
    : `<div class="fx-k">🚀 Boost weaker areas</div>
       <div class="fx-h">${sum.total - sum.fixed} topic${sum.total - sum.fixed === 1 ? '' : 's'} from ${her} marked tests to boost${sum.fixed ? ` <small>(${sum.fixed} already boosted)</small>` : ''}</div>
       <p class="fx-sub">${adult ? `Start a deep dive and ${F} gets a short route through each topic, with the next step in Today's plan every day until they're boosted.` : "Start a deep dive and you'll get a short route through each topic, with the next step in Today's plan every day until they're boosted."}</p>`;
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
        ${!t.fixed && canWrite && canWrite(t) ? (q
          ? `<span class="fx-done">✓ ${q.n} practice question${q.n === 1 ? '' : 's'} added ${esc(dayText(q.at))}, in ${F}'s quizzes on this topic</span><a class="fx-btn" href="${esc(editHref(t))}">See or edit them</a>${peek ? `<a class="fx-btn" href="${esc(peekHref(t, 'quiz'))}" target="clasp-view-${esc(studentUid)}" rel="opener" title="Opens the quiz as ${F} sees it, in practice mode: nothing is saved">Try the quiz</a>` : ''}<button type="button" class="fx-btn" data-fx-ai="${esc(t.key)}">Add more</button>`
          : `<button type="button" class="fx-btn" data-fx-ai="${esc(t.key)}" title="About 8 questions aimed at where marks were lost on the paper, added to this topic in your pack">✨ Add practice questions like the test</button>`) : ''}
      </div>` : !adult && (q || (t.fixed && !preview)) ? `<div class="fx-racts">${q ? `<span class="fx-done">✨ ${q.n} new practice question${q.n === 1 ? '' : 's'} added for this topic</span>` : ''}${t.fixed && !preview
        ? `<a class="fx-btn" href="${esc(stepHref(t, 'again'))}">Quiz again</a><a class="fx-btn" href="${esc(stepHref(t, 'notes'))}">Notes</a>` : ''}</div>` : '';
    return `<div class="fx-row${t.fixed ? ' fixed' : ''}">
      <div class="fx-top"><div><b>${esc(t.name)}</b><small>${esc(t.subject)} · ${t.level === 'work' ? 'to work on' : 'getting there'} in ${esc(t.tests.map(x => x.exam).join(', '))}</small></div></div>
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
  const next = !adult ? nextFixStep(profile, now) : null;
  const go = next && next.ready && !preview ? `<a class="btn btn-primary fx-go" href="${esc(next.href)}" data-fx-step="${next.step}" data-fx-key="${esc(next.t.key)}">${esc(next.title)}</a>` : '';
  const acts = adult
    ? `<div class="fx-acts">${dive ? `<button type="button" class="btn btn-secondary btn-sm" data-fx-setup>Change tests or date</button><button type="button" class="btn btn-ghost btn-sm" data-fx-stop>End the deep dive</button>` : `<button type="button" class="btn btn-primary btn-sm" data-fx-setup>Start a deep dive</button>`}</div>`
    : `<div class="fx-acts">${go}${!dive && !preview ? `<button type="button" class="btn ${go ? 'btn-secondary' : 'btn-primary'} btn-sm" data-fx-start>Start a deep dive</button>` : ''}</div>`;
  return `<div class="fx-card" id="fix-my-tests">${head}${how}${acts}<div class="fx-list">${rows || `<p class="fx-sub">No topics to work on in the chosen tests.</p>`}</div></div>`;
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

// The form to start or change a deep dive: which tests, and a finish date
export function setupHtml(profile, { now = Date.now() } = {}) {
  const dive = deepDive(profile);
  const all = Object.entries(profile?.examInsights || {}).map(([key, ins]) => ({ key, ins }))
    .filter(({ ins }) => ins && ins.packId && ins.subjectId && ((ins.focus || []).length || (ins.getting || []).length))
    .sort((a, b) => (b.ins.at || 0) - (a.ins.at || 0));
  if (!all.length) return `<p class="fx-sub">No marked tests with topics to work on yet. Add a marked paper to a past test first.</p>`;
  const chosen = new Set(dive ? dive.keys : all.filter(({ ins }) => (ins.at || 0) >= now - LOOKBACK_DAYS * DAY).map(x => x.key));
  const def = new Date(now + 21 * DAY); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `<div class="fx-setup">
    <div class="fx-h" style="font-size:.95rem">Which tests?</div>
    ${all.map(({ key, ins }) => `<label class="fx-test"><input type="checkbox" value="${esc(key)}"${chosen.has(key) ? ' checked' : ''}> <span><b>${esc(ins.exam || 'Test')}</b> <small>${esc(ins.subject || '')}${ins.at ? ` · added ${esc(dayText(ins.at))}` : ''} · ${(ins.focus || []).length} to work on, ${(ins.getting || []).length} getting there</small></span></label>`).join('')}
    <label class="fx-date">Aim to finish by <input type="date" id="fx-until" value="${esc(dive?.until || iso(def))}" min="${iso(new Date(now))}"></label>
    <div class="fx-acts"><button type="button" class="btn btn-primary btn-sm" data-fx-save>${dive ? 'Save' : 'Start the deep dive'}</button><button type="button" class="btn btn-ghost btn-sm" data-fx-cancel>Cancel</button></div>
  </div>`;
}
export const pickedTests = el => [...el.querySelectorAll('.fx-test input:checked')].map(i => i.value);

/* ── Practice questions in the style of the marks lost (Plus or the free try) ──
   Adds about 8 questions to the topic, marked source 'fix'. Returns how many. */
export async function writePracticeQuestions(t, profile) {
  const ins = t.tests.map(x => profile?.examInsights?.[x.key]).find(Boolean) || {};
  const { db, doc, getDoc, getDocs, addDoc, collection, serverTimestamp } = await fs();
  const path = `content/${t.packId}/subjects/${t.subjectId}/topics/${t.id}`;
  const [tSnap, sSnap] = await Promise.all([getDoc(doc(db, path)), getDoc(doc(db, `content/${t.packId}/subjects/${t.subjectId}`))]);
  const kps = tSnap.data()?.keyPoints || [];
  const tw = await import('./topic-wizard.js?v=20261216r');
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
  const { askClaude, textOf: replyText, findArrayLoose } = await import('./ai.js?v=20261216r');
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
  box.onclick = async e => {
    if (e.target.closest('[data-fx-step]')) { if (!opts.preview) stepClick(e, uid, profile); return; }
    if (e.target.closest('[data-fx-setup], [data-fx-start]')) {
      const card = box.querySelector('.fx-card'); if (!card || card.querySelector('.fx-setup')) return;
      card.querySelector('.fx-acts').insertAdjacentHTML('afterend', setupHtml(profile));
      return;
    }
    if (e.target.closest('[data-fx-cancel]')) { box.querySelector('.fx-setup')?.remove(); return; }
    if (e.target.closest('[data-fx-save]')) {
      const keys = pickedTests(box), until = box.querySelector('#fx-until')?.value || '';
      if (!keys.length) { toast('Tick at least one test', 'error'); return; }
      try { await startDeepDive(uid, profile, { keys, until, by: opts.by, byName: opts.byName || '' }); toast('Deep dive saved', 'success'); opts.onChange && opts.onChange(); }
      catch (err) { toast('Could not save. Please try again.', 'error'); }
      return;
    }
    if (e.target.closest('[data-fx-stop]')) {
      if (!confirm('End this deep dive? What has been done stays in their progress, and their tests drop back to the usual two weeks of focus.')) return;
      try { await stopDeepDive(uid, profile); toast('Deep dive ended', 'info'); opts.onChange && opts.onChange(); } catch (err) { toast('Could not save. Please try again.', 'error'); }
      return;
    }
    const nu = e.target.closest('[data-fx-nudge]');
    if (nu && opts.onNudge) { const t = fixTopics(profile).find(x => x.key === nu.dataset.fxNudge); if (t) opts.onNudge(t); return; }
    const ai = e.target.closest('[data-fx-ai]');
    if (ai && opts.onWrite) {
      const t = fixTopics(profile).find(x => x.key === ai.dataset.fxAi); if (!t) return;
      ai.disabled = true; const was = ai.textContent; ai.textContent = '✨ Writing questions… about a minute';
      let n = 0;
      try { n = await opts.onWrite(t); } finally { ai.disabled = false; ai.textContent = was; }
      if (n) {
        await notePractice(uid, profile, t.key, n).catch(err => console.warn('Practice note not saved', err.message));
        opts.onChange && opts.onChange();
      }
    }
  };
}
