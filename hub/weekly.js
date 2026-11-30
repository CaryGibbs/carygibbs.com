// ============================================================
// LOBE LIMPET: weekly goal and weekly streak
// The headline habit measure: "revise on N days this week". A week
// counts when the goal is hit; the weekly streak is the number of
// weeks in a row that counted. Everything is worked out from the
// student's activity (quizzes, reviews, study time), so nothing has to
// be moved over: existing students get their weekly streak straight
// away from what they've already done.
//
// Stored on users/{uid}:
//   weeklyGoal    { log: [{ from, days, by, byName, prev, at }] }
//                 from = the Monday (YYYY-MM-DD) the goal starts. A
//                 change starts this week if nothing has been revised
//                 yet this week, otherwise next Monday (so the goal
//                 can't be lowered on Saturday to save the week).
//   weeklyGoalMin the parent's minimum for an under 16 (students can't
//                 change this field: firestore.rules)
// Weeks run Monday to Sunday. Before any goal is set it's 3 days.
// The Worker has its own copy of the sums (weeklyFor in ai-proxy.js)
// for the Sunday email and reminders: keep the two in step.
// ============================================================

import { db } from './firebase-config.js?v=20261130t';
import { logEvent } from './log.js?v=20261130t';
import { doc, updateDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export let WEEKLY_DEFAULT = 3;
// The starting goal for anyone who hasn't set one, from Admin → Settings →
// Weekly goals (settings/weekly.log: [{ from: Monday, days, at }]). Dated, so
// changing it only affects weeks from then on.
let defaultLog = [];
let weeklyPromise = null;
export function loadWeeklySettings(force = false) {
  if (!weeklyPromise || force) {
    weeklyPromise = getDoc(doc(db, 'settings', 'weekly')).then(s => {
      defaultLog = ((s.exists() ? s.data().log : null) || []).filter(e => e && e.from && e.days).sort((a, b) => (a.from < b.from ? -1 : 1));
      WEEKLY_DEFAULT = defaultFor(mondayOf());
      return defaultLog;
    }).catch(() => defaultLog);
  }
  return weeklyPromise;
}
export function weeklyDefaultLog() { return defaultLog.slice(); }
function defaultFor(monday) {
  let t = 3;
  defaultLog.forEach(e => { if (e.from <= monday) t = Math.max(1, Math.min(7, Math.round(Number(e.days) || 3))); });
  return t;
}
export const WEEKLY_MILESTONES = [2, 4, 8, 12, 20, 30, 52];
const DAY = 86400000;

/* ── Days ──────────────────────────────────────────────────── */
export function dayKey(d = new Date(Date.now())) {
  d = new Date(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const toDate = day => { const [y, m, d] = String(day).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export function addDays(day, n) { const d = toDate(day); d.setDate(d.getDate() + n); return dayKey(d); }
export function mondayOf(day = dayKey()) { const d = toDate(day); return addDays(day, -((d.getDay() + 6) % 7)); }
const gap = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);

// Every day with any revision: quizzes, reviews, study time (Learn,
// flashcards, cheat sheets) and paper quizzes logged in the app
export function revisionDays(profile) {
  const p = profile || {}, days = new Set();
  (p.sessions || []).forEach(s => { if (s && s.date) days.add(dayKey(s.date)); });
  Object.entries(p.study || {}).forEach(([day, subs]) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Object.values(subs || {}).some(v => v > 0)) days.add(day);
  });
  if (p.lastRevisionDate) days.add(dayKey(p.lastRevisionDate));
  return days;
}

/* ── The goal ──────────────────────────────────────────────── */
const clampDays = n => Math.max(1, Math.min(7, Math.round(Number(n) || WEEKLY_DEFAULT)));
export function goalLog(profile) {
  return ((profile?.weeklyGoal?.log) || []).filter(e => e && e.from && e.days).slice().sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : (a.at || 0) - (b.at || 0)));
}
// The goal for the week starting `monday`
export function targetFor(profile, monday) {
  let t = defaultFor(monday);
  goalLog(profile).forEach(e => { if (e.from <= monday) t = clampDays(e.days); });
  return t;
}
// The parent's minimum (under 16s only; 0 = none)
export function goalMin(profile) {
  const m = Number(profile?.weeklyGoalMin) || 0;
  return m > 0 && !isOlder(profile) ? clampDays(m) : 0;
}
export function isOlder(profile) { return profile?.ageBand === '16+'; }
export function hasParent(profile) { return !!(profile?.parentUid || (profile?.guardianIds || []).length); }

/* ── Terms (England and Wales pattern; near enough for Scotland and NI) ── */
function termOf(day) {
  const [y, m] = day.split('-').map(Number);
  if (m >= 9) return { name: 'this term', start: `${y}-09-01` };
  if (m <= 3) return { name: 'this term', start: `${y}-01-01` };
  return { name: 'this term', start: `${y}-04-01` };
}

/* ── Everything the screens show ──────────────────────────────
   { target, done, met, needed, daysLeft, revisedToday, onTrack,
     weekDays: [{ day, label, revised, today, future }],
     weekStreak, bestWeekStreak, weeksMet,
     termDays, pending: { days, from } | null, min, setBy, lastChange } */
export function weekInfo(profile, today = dayKey()) {
  const days = revisionDays(profile);
  const monday = mondayOf(today);
  const target = targetFor(profile, monday);
  const weekDays = [];
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    const revised = days.has(day) && day <= today;
    if (revised) done++;
    weekDays.push({ day, label: 'MTWTFSS'[i], revised, today: day === today, future: day > today });
  }
  const revisedToday = days.has(today);
  const daysLeft = gap(today, addDays(monday, 6)) + 1;               // today to Sunday, both counted
  const needed = Math.max(0, target - done);
  const chances = daysLeft - (revisedToday ? 1 : 0);                 // days still to come that could count
  const met = done >= target;

  // Weeks in a row that hit the goal: last week backwards, plus this week once it's hit
  const sorted = [...days].sort();
  const firstMonday = sorted.length ? mondayOf(sorted[0]) : monday;
  const weekMet = m => {
    const t = targetFor(profile, m);
    let n = 0; for (let i = 0; i < 7; i++) if (days.has(addDays(m, i))) n++;
    return n >= t;
  };
  let weekStreak = 0;
  for (let m = addDays(monday, -7); m >= firstMonday; m = addDays(m, -7)) {
    if (!weekMet(m)) break;
    weekStreak++;
  }
  if (met) weekStreak++;
  let bestWeekStreak = 0, run = 0, weeksMet = 0;
  for (let m = firstMonday; m < monday; m = addDays(m, 7)) {
    if (weekMet(m)) { run++; weeksMet++; bestWeekStreak = Math.max(bestWeekStreak, run); } else run = 0;
  }
  if (met) { run++; weeksMet++; }
  bestWeekStreak = Math.max(bestWeekStreak, run, weekStreak);

  const term = termOf(today);
  const termDays = sorted.filter(d => d >= term.start && d <= today).length;

  const log = goalLog(profile);
  const pendingEntry = log.filter(e => e.from > monday).pop();
  const current = log.filter(e => e.from <= monday).pop();
  const lastChange = log.slice().sort((a, b) => (a.at || 0) - (b.at || 0)).pop() || null;

  return {
    target, done, met, needed, daysLeft, revisedToday,
    onTrack: met || needed <= chances,
    weekDays, weekStreak, bestWeekStreak, weeksMet,
    termDays, termName: term.name,
    pending: pendingEntry ? { days: clampDays(pendingEntry.days), from: pendingEntry.from, by: pendingEntry.by } : null,
    min: goalMin(profile),
    setBy: current?.by || null,
    lastChange,
  };
}

// "2 of 3 days" as filled and empty circles (extra days past the goal as +N)
export function goalDots(info) {
  const filled = Math.min(info.done, info.target);
  const extra = Math.max(0, info.done - info.target);
  return '●'.repeat(filled) + '○'.repeat(info.target - filled) + (extra ? ` +${extra}` : '');
}
const dateText = day => toDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const weeksText = n => `${n} week${n === 1 ? '' : 's'}`;

// A student's own change in the last `withinDays` days, for their parent:
// { text, at } or null
export function studentGoalChange(profile, withinDays = 7) {
  const e = goalLog(profile).filter(x => x.by === 'student' && x.at && Date.now() - x.at <= withinDays * DAY).sort((a, b) => a.at - b.at).pop();
  if (!e) return null;
  const first = String(profile?.name || 'Your student').split(' ')[0];
  const from = e.prev ? `from ${e.prev} to ${e.days}` : `to ${e.days}`;
  const start = e.from <= mondayOf() ? 'this week' : `from ${dateText(e.from)}`;
  return { text: `${first} changed their weekly goal ${from} day${e.days === 1 ? '' : 's'} a week (${start})`, at: e.at };
}

/* ── Changing the goal ────────────────────────────────────── */
// The new weeklyGoal value for a change to `days`, and when it starts
export function planGoalChange(profile, days, { by, byName = '' } = {}) {
  days = clampDays(days);
  const today = dayKey(), monday = mondayOf(today);
  const info = weekInfo(profile, today);
  const from = info.done === 0 ? monday : addDays(monday, 7);
  const prev = info.pending ? info.pending.days : info.target;
  const log = goalLog(profile).filter(e => e.from < from);
  // Same as what's already in force from then: nothing to add
  const inForce = log.length ? clampDays(log[log.length - 1].days) : defaultFor(from);
  if (inForce !== days || log.length === 0) log.push({ from, days, by, byName: String(byName).slice(0, 60), prev, at: Date.now() });
  return { weeklyGoal: { log: log.slice(-30) }, from, prev, startsNow: from === monday };
}

// Save a change. as = 'student' | 'parent'. A parent's goal for an under
// 16 is also their minimum. Returns { from, startsNow }.
export async function saveWeeklyGoal(uid, profile, days, { as, byName = '', studentName = '' } = {}) {
  days = clampDays(days);
  if (as === 'student' && days < goalMin(profile)) throw new Error(`Your parent or carer set a minimum of ${goalMin(profile)} days a week.`);
  const ch = planGoalChange(profile, days, { by: as, byName });
  const updates = { weeklyGoal: ch.weeklyGoal };
  if (as === 'parent') updates.weeklyGoalMin = isOlder(profile) ? null : days;
  await updateDoc(doc(db, 'users', uid), updates);
  Object.assign(profile, updates);
  logEvent('student.weekly_goal', {
    target: studentName || profile.name || '', targetId: uid,
    detail: `Weekly goal ${ch.prev} → ${days} days${ch.startsNow ? ' (this week)' : ` (from ${ch.from})`}${as === 'parent' && !isOlder(profile) ? ', as the minimum' : ''}`,
  });
  return ch;
}

/* ── Picker (student Profile) ─────────────────────────────── */
// el: where to draw it. opts: { uid, profile, readOnly, onSaved }
export function mountWeeklyGoal(el, { uid, profile, readOnly = false, onSaved } = {}) {
  if (!el) return;
  const draw = () => {
    const info = weekInfo(profile);
    const shown = info.pending ? info.pending.days : info.target;
    const min = info.min;
    const opts = [1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}"${n === shown ? ' selected' : ''}${n < min ? ' disabled' : ''}>${n} day${n === 1 ? '' : 's'} a week${n === 3 ? ' (a good start)' : n === 5 ? ' (exam season)' : ''}</option>`).join('');
    const notes = [];
    if (info.pending) notes.push(`Changes to ${info.pending.days} days from Monday ${dateText(info.pending.from).replace(/^\w+ /, '')}. This week stays at ${info.target}.`);
    if (min) notes.push(`Your parent or carer set a minimum of ${min} day${min === 1 ? '' : 's'} a week. You can always aim higher.`);
    else if (info.setBy === 'parent') notes.push('Your parent or carer set this goal. You can change it, and they\'ll see that you did.');
    else if (hasParent(profile)) notes.push('If you change it, your parent or carer will see the new goal.');
    el.innerHTML = `
      <p class="card-length-help">How many days a week you aim to revise. Hit it and the week counts towards your weekly streak, so a day off never undoes your effort. A change starts straight away if you haven't revised yet this week, otherwise next Monday.</p>
      <select class="field" id="weekly-goal-select" style="max-width:320px"${readOnly ? ' disabled' : ''}>${opts}</select>
      <div class="card-length-help" id="weekly-goal-note" style="margin-top:8px;margin-bottom:0">${notes.join(' ')}</div>`;
    const sel = el.querySelector('#weekly-goal-select');
    if (readOnly) return;
    sel.onchange = async () => {
      const n = Number(sel.value);
      sel.disabled = true;
      try {
        const ch = await saveWeeklyGoal(uid, profile, n, { as: 'student', byName: profile.name || '' });
        draw();
        onSaved && onSaved(ch);
      } catch (e) {
        el.querySelector('#weekly-goal-note').textContent = e.message || 'Could not save. Please try again.';
        sel.disabled = false;
      }
    };
  };
  draw();
}

/* ── The weekly card (Profile, parent preview) ────────────── */
export function weeklyCardHtml(profile, { run = 0, bestRun = 0 } = {}) {
  const w = weekInfo(profile);
  const dots = w.weekDays.map(d => `<span class="wg-day${d.revised ? ' on' : ''}${d.today ? ' today' : ''}${d.future ? ' future' : ''}" title="${dateText(d.day)}${d.revised ? ': revised' : ''}">${d.label}</span>`).join('');
  let line;
  if (w.met) line = `Weekly goal done${w.weekStreak >= 2 ? `: ${weeksText(w.weekStreak)} in a row` : ''}. Anything more is a bonus.`;
  else if (w.done === 0) line = `New week, fresh start: 0 of ${w.target} so far.`;
  else line = `${w.needed} more day${w.needed === 1 ? '' : 's'} to hit this week's goal.`;
  const stats = [
    [weeksText(w.weekStreak), 'weekly streak'],
    [weeksText(w.bestWeekStreak), 'best weekly streak'],
    [String(w.termDays), `days revised ${w.termName}`],
  ];
  if (run >= 2) stats.push([`${run} days`, 'in a row now']);
  if (bestRun >= 2) stats.push([`${bestRun} days`, 'best run in a row']);
  return `<div class="wg-card">
    <div class="wg-top"><div><div class="wg-big">${w.done} of ${w.target} days</div><div class="wg-line">${line}</div></div>
    <div class="wg-days">${dots}</div></div>
    <div class="wg-stats">${stats.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  </div>`;
}
export const WEEKLY_CSS = `
  .wg-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: var(--space-md) var(--space-lg); margin-bottom: var(--space-md); }
  .wg-top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); flex-wrap: wrap; }
  .wg-big { font-family: var(--font-heading); font-weight: 800; font-size: 1.35rem; color: var(--color-text); }
  .wg-line { font-size: 0.9rem; color: var(--color-text-muted); }
  .wg-days { display: flex; gap: 6px; }
  .wg-day { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-family: var(--font-ui); font-size: 0.75rem; font-weight: 700;
    background: var(--color-surface-2); color: var(--color-text-muted); border: 2px solid transparent; }
  .wg-day.on { background: var(--color-primary); color: #fff; }
  .wg-day.today { border-color: var(--color-primary); }
  .wg-day.future { opacity: 0.55; }
  .wg-stats { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border); }
  .wg-stats b { display: block; font-family: var(--font-heading); font-size: 1.05rem; color: var(--color-text); }
  .wg-stats span { font-family: var(--font-ui); font-size: 0.75rem; color: var(--color-text-muted); }
`;
