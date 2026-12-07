// ============================================================
// LOBE LIMPET: study plans
// A parent sets each student's plan: exam dates and an intensity.
//   relaxed  🌱  a light daily habit (e.g. Abi between exams)
//   steady   📘  normal term time
//   push     🚀  the run-up to exams
//   final    🔥  the last few days before an exam
// In "auto" the level follows the next exam date: steady until three
// weeks out, push for the final two weeks, final in the last three
// days, and back to relaxed the day after the exams end. During a run of
// exams it stays at final while papers are still to come.
// Saved on the student's record:
//   plan = { mode, exams:[{ id, name, start:'YYYY-MM-DD', end, packId,
//                           subjectId, subjectPackId }],   (subject: one paper)
//            overrides: { day: { level, subjectId, packId, subjectId2, packId2 } },
//            reviewsOff: true }   (a parent turned off "reviews count towards
//                                  the daily goal"; missing = on)
//   planGoals = { 'YYYY-MM-DD': level }   (days the goal was hit)
// Targets can be changed by an admin (settings/plans).
// ============================================================

import { focusForSubject } from './focus.js?v=20261207z2';
import { db } from './firebase-config.js?v=20261207z2';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { dueEntries } from './srs.js?v=20261207z2';

export const LEVEL_DEFAULTS = {
  relaxed: { label: 'Relaxed',   emoji: '🌱', mins: 15, quizzes: 1, reviews: false, either: true,  days: 4, blurb: 'A little and often' },
  steady:  { label: 'Steady',    emoji: '📘', mins: 30, quizzes: 0, reviews: true,  either: false, days: 5, blurb: 'Normal term time' },
  push:    { label: 'Exam push', emoji: '🚀', mins: 60, quizzes: 2, reviews: true,  either: false, days: 7, blurb: 'The run-up to exams' },
  final:   { label: 'Final days', emoji: '🔥', mins: 75, quizzes: 2, reviews: true, either: false, days: 7, blurb: 'The last few days before an exam' },
};
export const LEVELS = JSON.parse(JSON.stringify(LEVEL_DEFAULTS));
// A day off set by a parent: no goal, and it never counts as missed
const REST = { label: 'Rest day', emoji: '😴', mins: 0, quizzes: 0, reviews: false, either: false, days: 0, blurb: 'A day off' };
LEVELS.rest = REST;
export const MODES = [
  { id: 'auto',    label: 'Auto: follow the exam dates' },
  { id: 'relaxed', label: '🌱 Relaxed' },
  { id: 'steady',  label: '📘 Steady' },
  { id: 'push',    label: '🚀 Exam push' },
  { id: 'final',   label: '🔥 Final days' },
];
export const GOAL_XP = 10;

let settingsPromise = null;
export function loadPlanSettings(force = false) {
  if (!settingsPromise || force) {
    settingsPromise = getDoc(doc(db, 'settings', 'plans'))
      .then(s => {
        const d = s.exists() ? s.data() : {};
        Object.keys(LEVEL_DEFAULTS).forEach(k => Object.assign(LEVELS[k], LEVEL_DEFAULTS[k], d[k] || {}));
        LEVELS.rest = REST;
        return d;
      })
      .catch(() => ({}));
  }
  return settingsPromise;
}

export function isoDay(d = new Date(Date.now())) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayTime(day) { const [y, m, d] = String(day).split('-').map(Number); return new Date(y, m - 1, d).getTime(); }
export function daysBetween(a, b) { return Math.round((dayTime(b) - dayTime(a)) / 86400000); }
function addDays(day, n) { const t = new Date(dayTime(day)); t.setDate(t.getDate() + n); return isoDay(t); }

// The next (or current) exam on or after `day`
export function nextExam(profile, day = isoDay()) {
  const exams = (profile?.plan?.exams || []).filter(e => e && e.start && (e.end || e.start) >= day);
  return exams.sort((a, b) => (a.start < b.start ? -1 : 1))[0] || null;
}

// The next (or current) run of exams: exams within 3 days of each other
// count as one run, so separate papers on separate days (Geography Mon,
// Biology Tue...) work like one week-long span. Returns
// { start, end, name, exams } or null.
export function examRun(profile, day = isoDay()) {
  const exams = (profile?.plan?.exams || []).filter(e => e && e.start).sort((a, b) => (a.start < b.start ? -1 : 1));
  const runs = [];
  exams.forEach(e => {
    const end = e.end && e.end >= e.start ? e.end : e.start;
    const r = runs[runs.length - 1];
    if (r && daysBetween(r.end, e.start) <= 3) { r.exams.push(e); if (end > r.end) r.end = end; }
    else runs.push({ start: e.start, end, exams: [e] });
  });
  const run = runs.find(r => r.end >= day);
  if (!run) return null;
  const span = run.exams.find(e => !e.subjectId);
  run.name = span ? span.name : run.exams.length === 1 ? run.exams[0].name : 'exams';
  return run;
}

// Which level applies on a given day (a parent's change for that day wins)
export function levelFor(profile, day = isoDay()) {
  const ov = profile?.plan?.overrides?.[day];
  if (ov?.level && LEVELS[ov.level]) return ov.level;
  const mode = profile?.plan?.mode || 'auto';
  if (mode !== 'auto') return mode;
  const ex = examRun(profile, day);
  if (!ex) return 'relaxed';
  const to = daysBetween(day, ex.start);
  if (to <= 0) {
    // During the exams: Final days while papers are still to come
    // (Monday's paper shouldn't drop Friday's revision), then ease off.
    if (ex.exams.some(e => e.start > day)) return 'final';
    return ex.end > day ? 'steady' : 'relaxed';   // a span with no paper dates, or the last day
  }
  if (to <= 3) return 'final';
  if (to <= 14) return 'push';
  return 'steady';
}

// What a student did on a given day
export function dayActivity(profile, day = isoDay()) {
  const studySecs = Object.values(profile?.study?.[day] || {}).reduce((a, b) => a + (b || 0), 0);
  const sessions = (profile?.sessions || []).filter(s => s.date && isoDay(new Date(s.date)) === day);
  const quizSecs = sessions.reduce((a, s) => a + (typeof s.secondsSpent === 'number' ? s.secondsSpent : (s.minutesSpent || 0) * 60), 0);
  return { mins: Math.floor((studySecs + quizSecs) / 60), quizzes: sessions.length };
}

// Does clearing due reviews count towards this student's goal? On unless a
// parent has switched it off (plan.reviewsOff)
export function reviewsRequired(profile, L) {
  return !!L?.reviews && !profile?.plan?.reviewsOff;
}

// Progress towards the goal on a day (reviews only checked for today)
export function goalStatus(profile, day = isoDay()) {
  const level = levelFor(profile, day);
  const L = LEVELS[level];
  const a = dayActivity(profile, day);
  const isToday = day === isoDay();
  const needRev = reviewsRequired(profile, L);
  const reviewsLeft = needRev && isToday ? dueEntries(profile).length : 0;
  const minsOk = a.mins >= L.mins, quizOk = a.quizzes >= L.quizzes, revOk = reviewsLeft === 0;
  if (level === 'rest') return { level, L, ...a, reviewsLeft: 0, needRev: false, minsOk: true, quizOk: true, revOk: true, rest: true, done: false, pct: 0 };
  const done = L.either ? (minsOk || (L.quizzes > 0 && quizOk)) : (minsOk && quizOk && revOk);
  const pct = L.either
    ? Math.min(1, Math.max(a.mins / L.mins, L.quizzes ? a.quizzes / L.quizzes : 0))
    : Math.min(1, ((Math.min(a.mins, L.mins) / L.mins) + (L.quizzes ? Math.min(a.quizzes, L.quizzes) / L.quizzes : 1) + (needRev ? (revOk ? 1 : 0) : 0)) / (needRev ? 3 : 2));
  return { level, L, ...a, reviewsLeft, needRev, minsOk, quizOk, revOk, done: done || !!profile?.planGoals?.[day], pct: done ? 1 : pct };
}

// The last n days (oldest first), for the week view
export function planHistory(profile, n = 7, today = isoDay()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const g = goalStatus(profile, day);
    out.push({ day, ...g, today: i === 0 });
  }
  return out;
}

// Is the student behind their plan? Returns a short reason, or null
export function behindPlan(profile, today = isoDay()) {
  const level = levelFor(profile, today);
  const past = planHistory(profile, 8, today).slice(0, 7).filter(d => !d.rest);   // last 7 days, not today, not rest days
  const met = past.filter(d => d.done).length;
  if (level === 'push' || level === 'final') {
    const last4 = past.slice(-4).filter(d => !d.done).length;
    return last4 >= 2 ? `${last4} of the last 4 days below target` : null;
  }
  if (level === 'steady') return met < LEVELS.steady.days - 2 ? `goal hit on ${met} of the last 7 days` : null;
  const any = past.some(d => d.mins > 0 || d.quizzes > 0);
  return any ? null : 'nothing in the last 7 days';
}

// Short line about the plan, e.g. "🚀 Exam push · exams in 7 days"
export function planSummary(profile, today = isoDay()) {
  const level = levelFor(profile, today);
  const L = LEVELS[level];
  const ex = examRun(profile, today);
  let when = '';
  if (ex) {
    const to = daysBetween(today, ex.start);
    when = to > 1 ? `${ex.name || 'Exams'} in ${to} days` : to === 1 ? `${ex.name || 'Exams'} tomorrow` : `${ex.name || 'Exams'} now`;
  }
  return { level, L, exam: ex, when, text: `${L.emoji} ${L.label}${when ? ' · ' + when : ''}` };
}

// How much a subject needs attention: weak average, reviews due, time
// since last revised. Returns { score, why: [reasons], started }.
// Sessions match on subject ID and pack (copied packs share subject IDs);
// older sessions saved only the subject's name, so those match by name.
export function sessionIsFor(x, s) {
  if (!x.subjectId) return x.subject === s.name;
  return x.subjectId === s.id && (!x.groupId || !s.packId || x.groupId === s.packId);
}
// A marked test paper's areas to work on (focus.js) push its subject up for two weeks:
// a little in the overall ranking, and in the day-by-day plan it leads every other day
// (unless another subject has an exam the next day)
const FOCUS_BOOST = 30;
const FOCUS_LEAD = 400;
export function subjectNeed(profile, s, packId, today = isoDay()) {
  const ses = (profile?.sessions || []).filter(x => !x.review && sessionIsFor(x, s));
  const recent = ses.slice(-6);
  const avg = recent.length ? recent.reduce((a, x) => a + (x.pct || 0), 0) / recent.length : null;
  const dueN = dueEntries(profile, s.packId || packId).filter(e => e.s === s.id).length;
  const lastQuiz = Math.max(0, ...ses.map(x => x.date || 0));
  const studyDays = Object.keys(profile?.study || {}).filter(d => (profile.study[d] || {})[s.id] > 0).sort();
  const last = Math.max(lastQuiz ? dayTime(isoDay(new Date(lastQuiz))) : 0, studyDays.length ? dayTime(studyDays[studyDays.length - 1]) : 0);
  const since = last ? daysBetween(isoDay(new Date(last)), today) : 30;
  const focus = focusForSubject(profile, s.id, s.packId || packId);
  const score = (avg === null ? 40 : 100 - avg) + dueN * 3 + Math.min(since, 14) * 4 + (focus ? FOCUS_BOOST : 0);
  const why = [];
  if (focus) why.push(`areas to work on from ${focus.exam || 'a recent test'}`);
  if (s.learnOnly) why.push('notes ready, no quiz questions yet');
  if (avg !== null && avg < 65) why.push(`average ${Math.round(avg)}%`);
  if (dueN) why.push(`${dueN} review${dueN === 1 ? '' : 's'} due`);
  if (since >= 3) why.push(last ? `not revised for ${since} days` : 'not started yet');
  if (!why.length) why.push(avg !== null ? `keep it ticking over (${Math.round(avg)}% average)` : 'keep every subject ticking over');
  return { score, why, avg, dueN, since, started: !!last, focus: !!focus, focusUntil: focus ? isoDay(new Date(Number(focus.focusUntil))) : null };
}

// A subject is its pack + ID (copied packs share subject IDs)
export const subjectKey = s => `${s?.packId || ''}/${s?.id}`;
export function findSubject(list, id, packId) {
  if (!id) return null;
  return list.find(s => s.id === id && (!packId || s.packId === packId)) || list.find(s => s.id === id) || null;
}
// Is this exam paper for this subject?
const paperIs = (p, s) => p.subjectId === s.id && (!p.subjectPackId || !s.packId || p.subjectPackId === s.packId);

// Day-by-day plan from a few days ago up to the end of the next run of
// exams (or two weeks ahead when there are none). Each future day gets one
// suggested subject, or two on Exam push and Final days. Weaker subjects
// come up more often; a subject with a paper in the next few days gets a
// boost, the day before its paper it comes first, and once its last paper
// is done it drops out. A parent's choices (plan.overrides) win.
// `subjects` are the rotation (every pack the student has, or the exam's
// pack during a run of whole-pack exams); `extra` are every subject the
// student has, used for a parent's choice or a dated paper.
// Subjects in Lobe Limpet (official) packs that haven't been started yet
// count as less urgent than ones in progress, so a big ready-made pack
// doesn't crowd out a subject the parent or student set up.
export function planSchedule(profile, subjects = [], packId = null, { back = 3, extra = [] } = {}) {
  const today = isoDay();
  const ex = examRun(profile, today);
  const last = ex ? ex.end : addDays(today, 13);
  const first = addDays(today, -back);
  const known = [...subjects, ...extra.filter(e => !subjects.some(s => subjectKey(s) === subjectKey(e)))];
  const find = (id, pk) => findSubject(known, id, pk);
  const exams = (profile?.plan?.exams || []).filter(e => e && e.start);
  const papers = exams.filter(e => e.subjectId);
  // The rotation, plus any subject with a paper still to come. When the
  // next exams are all single-subject papers (no week-long span), only the
  // subjects being examined are revised.
  let pool = [...subjects];
  papers.forEach(p => {
    if (p.start <= today) return;
    const s = find(p.subjectId, p.subjectPackId);
    if (s && !pool.some(x => subjectKey(x) === subjectKey(s))) pool.push(s);
  });
  if (ex && ex.exams.every(e => e.subjectId)) pool = pool.filter(s => ex.exams.some(e => paperIs(e, s)));
  const need = Object.fromEntries(pool.map(s => [subjectKey(s), subjectNeed(profile, s, s.packId || packId, today)]));
  const ranked = pool.map(s => ({ s, ...need[subjectKey(s)] })).sort((a, b) => b.score - a.score);
  const nextPaper = (s, day) => papers.filter(p => paperIs(p, s) && p.start > day).sort((a, b) => (a.start < b.start ? -1 : 1))[0] || null;
  // Done with its exams: only during the current (or next) run of exams. Papers from
  // a run that's over don't count, or every subject examined then would stay out of the plan.
  const finished = (s, day) => !!ex && ex.exams.some(p => paperIs(p, s)) && !nextPaper(s, day);
  const lastPick = {};
  const score = (s, day) => {
    const k = subjectKey(s);
    const n = need[k] || { avg: null, dueN: 0, since: 30 };
    const gap = lastPick[k] ? daysBetween(lastPick[k], day) : n.since + daysBetween(today, day);
    // weakness, reviews due, and days since it last came up (so every subject gets a turn);
    // an official subject not started yet tops out lower
    let sc = (s.official && !n.started)
      ? 30 + Math.min(gap, 4) * 8
      : (n.avg === null ? 40 : 100 - n.avg) + n.dueN * 3 + Math.min(gap, 10) * 15 + (n.focus ? FOCUS_BOOST : 0);
    // Areas to work on from a recent test: this subject leads unless it came up yesterday
    if (n.focus && n.focusUntil && day <= n.focusUntil) sc += gap >= 2 ? FOCUS_LEAD : 0;
    const p = nextPaper(s, day), to = p ? daysBetween(day, p.start) : null;
    if (to === 1) sc += 1000; else if (to !== null && to <= 5) sc += (6 - to) * 45;
    return sc;
  };
  const examWhy = (s, day) => {
    const p = nextPaper(s, day), to = p ? daysBetween(day, p.start) : null;
    return to === 1 ? `${s.name} exam tomorrow` : to !== null && to <= 5 ? `${s.name} exam in ${to} days` : null;
  };
  const out = [];
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const ov = profile?.plan?.overrides?.[day] || {};
    const g = goalStatus(profile, day);
    const dayExams = exams.filter(e => day >= e.start && day <= (e.end || e.start));
    const isPast = day < today;
    let picks = [];
    if (isPast) {
      // what they actually spent most time on that day (two if both had 10+ minutes)
      const st = Object.entries(profile?.study?.[day] || {}).filter(([id]) => find(id)).sort((a, b) => b[1] - a[1]);
      picks = st.filter(([, secs], i) => i === 0 || (i === 1 && secs >= 600)).map(([id]) => find(id));
    } else if (g.level !== 'rest') {
      const ov1 = find(ov.subjectId, ov.packId), ov2 = ov.subjectId2 === '-' ? null : find(ov.subjectId2, ov.packId2);
      const slots = ov.subjectId2 === '-' ? 1 : ov2 ? 2 : (g.level === 'push' || g.level === 'final') ? 2 : 1;
      const cands = pool.filter(s => !finished(s, day)).map(s => ({ s, sc: score(s, day) })).sort((a, b) => b.sc - a.sc);
      const best = (not) => cands.find(c => !not.includes(subjectKey(c.s)))?.s || null;
      const one = ov1 || best([]);
      if (one) picks.push(one);
      if (slots === 2) {
        const two = ov2 || best(picks.map(subjectKey));
        if (two && !picks.some(s => subjectKey(s) === subjectKey(two))) picks.push(two);
      }
      picks.forEach(s => { lastPick[subjectKey(s)] = day; });
    }
    out.push({ day, ...g, past: isPast, today: day === today, exam: dayExams[0] || null, exams: dayExams,
      subject: picks[0] || null, subjects: picks, reasons: picks.map(s => isPast ? null : examWhy(s, day)), override: ov,
      status: isPast ? (g.rest ? 'rest' : g.done ? 'met' : (g.mins || g.quizzes) ? 'part' : 'missed') : (day === today ? (g.done ? 'met' : 'today') : 'ahead') });
  }
  return { days: out, exam: ex, ranked };
}

// The pack of a whole-pack exam in the current run of exams (its subjects
// are the rotation until the exams are over), else null
export function examPackId(profile) {
  return examRun(profile)?.exams.find(e => e.packId && !e.subjectId)?.packId || null;
}

// Which pack the plan is for: the next exam's pack if one is set, else the
// pack the student is currently using
export function planPack(profile) {
  // (a single-subject paper's pack doesn't count: the subject sets its own)
  return examPackId(profile) || profile?.currentPackId || (profile?.groupIds || [])[0] || Object.values(profile?.classPacks || {}).flat()[0] || null;
}

// Every revision pack the student has, the plan's pack first (not their
// own flashcard sets)
export function planPacks(profile) {
  const ids = [planPack(profile), profile?.currentPackId, ...(profile?.groupIds || []), profile?.groupId,
    ...(profile?.packIds || []), ...Object.values(profile?.classPacks || {}).flat()];
  return [...new Set(ids.filter(id => id && id !== profile?.myPackId))];
}

export function targetText(L) {
  if (L === REST || L.label === 'Rest day') return 'day off';
  const parts = [`${L.mins} min`];
  if (L.quizzes) parts.push(`${L.quizzes} quiz${L.quizzes === 1 ? '' : 'zes'}`);
  if (L.reviews) parts.push('reviews cleared');
  return L.either ? `${L.mins} min or ${L.quizzes || 1} quiz` : parts.join(' + ');
}
