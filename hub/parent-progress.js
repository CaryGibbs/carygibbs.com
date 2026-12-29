// ============================================================
// Lobe Limpet: a student's Progress, as a page for parents (FB-129, Dec 2026)
// parent.html#progress/<student>[/<tab>]
//
// Overview answers three questions first: is the student doing enough
// (a week at a time, with the time studied each day, and earlier weeks
// one tap back), how's it going (last 4 weeks against the 4 before) and
// what needs attention, then one suggested next step. The detail sits in
// tabs: Subjects and topics, Tests, Activity, Rewards. The detail tabs
// reuse the student's own Progress sections (stats.js), moved into place.
// ============================================================

import { statsSectionsHtml, renderStats, fmtTime, scoreTrend } from './stats.js?v=20261229f';
import { getLevelInfo, badgeProgress, lastLoginText } from './gamification.js?v=20261229f';
import { weekInfo, revisionDays, goalFor, goalLabel, minsText, weekMinutes, mondayOf, addDays, dayKey, pausedWeeks } from './weekly.js?v=20261229f';
import { planSummary, planHistory, targetText, behindPlan, isoDay, daysBetween } from './plan.js?v=20261229f';
import { topicLastQuizzed, STALE_DAYS } from './coverage.js?v=20261229f';
import { dueEntries } from './srs.js?v=20261229f';
import { fixCardHtml, wireFixCard, addFixCss, deepDive, fixTopics, fixSummary, nextFixStep, boostedTodayList, perDay, perDayText, loadBoostChoices, saveBoost, topicKey } from './fix-tests.js?v=20261229f';

export const TABS = [
  { id: 'overview', label: 'Overview', icon: 'layout-dashboard' },
  { id: 'subjects', label: 'Subjects and topics', icon: 'library' },
  { id: 'boost', label: '🚀 Boost', icon: 'rocket' },               // Boost weaker areas (fix-tests.js), Dec 2026
  { id: 'tests', label: 'Tests', icon: 'file-text' },
  { id: 'activity', label: 'Activity', icon: 'clock' },
  { id: 'rewards', label: 'Rewards', icon: 'award' },
  { id: 'friends', label: 'Friends', icon: 'users' },        // who they're friends with (Dec 2026; was under Rewards)
  { id: 'settings', label: 'Settings', icon: 'settings' },   // Manage, on the page (parent.html mounts it)
];
const DAY = 86400000;
const WEEKS_BACK = 52;          // how far back the week arrows go (at most)
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const secsOf = s => typeof s.secondsSpent === 'number' ? s.secondsSpent : (s.minutesSpent || 0) * 60;
const isReview = s => !!s.review || s.topic === 'Review today';
const avg = l => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null;
const toDate = day => new Date(day + 'T12:00:00');
const short = day => toDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

let S = null;   // the page on screen: { root, uid, profile, child, ctx, first, week, tab, hideNext }

/* ── Open (or switch tab on) the page ─────────────────────────
   ctx: { uid, child, kids: [{ uid, name }], packNames: [names], tab, reload,
          parentUid, act: { nudge(uid, msg), manage(uid), viewAs(uid), addTest(uid), plan(uid), toast } } */
export async function openProgressPage(root, ctx) {
  const tab = TABS.some(t => t.id === ctx.tab) ? ctx.tab : 'overview';
  if (S && S.root === root && S.uid === ctx.uid && !ctx.reload && root.querySelector('.pp')) { showTab(tab); return false; }
  addCss();
  const first = (ctx.child?.name || 'Your student').split(' ')[0];
  S = { root, uid: ctx.uid, ctx, child: ctx.child || {}, first, week: 0, tab, hideNext: false, profile: null, packs: {} };
  root.innerHTML = `<div class="pp"><div class="pp-loading">Loading ${esc(first)}'s progress…</div></div>`;
  const profile = await ctx.load(ctx.uid).catch(() => null);
  if (!S || S.uid !== ctx.uid) return;          // moved on while loading
  S.profile = profile || {};
  if (!S.profile.sessions && S.child.sessions) S.profile.sessions = S.child.sessions;
  S.profile.__uid = ctx.uid;
  render();
  showTab(tab);
  return true;
}
export function closeProgressPage() { closeQuiz(); S = null; }
export function progressTab() { return S ? S.tab : null; }

function render() {
  const { root, ctx, first, profile, child } = S;
  const year = profile.schoolYear || child.schoolYear || '';
  const packs = (ctx.packNames || []).filter(Boolean);
  const kids = (ctx.kids || []).filter(k => k.uid);
  root.innerHTML = `<div class="pp">
    <div class="pp-top">
      <a class="pp-back" href="#home"><i data-icon="arrow-left"></i> Back to Home</a>
      ${kids.length > 1 ? `<div class="pp-switch-wrap"><span class="pp-switch-l" id="pp-switch-l">Students</span><div class="pp-switch" role="group" aria-labelledby="pp-switch-l">${kids.map(k => `<a href="#progress/${esc(k.uid)}/${esc(S.tab)}" class="${k.uid === S.uid ? 'on' : ''}"${k.uid === S.uid ? ' aria-current="page"' : ''}>${esc((k.name || '').split(' ')[0] || 'Student')}</a>`).join('')}</div></div>` : ''}
    </div>
    <div class="pp-head">
      <div class="pp-titles">
        <h1>${esc(first)}</h1>
        <div class="pp-login"><i data-icon="log-in"></i> ${esc(lastLoginText({ ...child, ...profile }))}</div>
        <div class="pp-sub" id="pp-packline">${[year, packs.length ? `Revision packs: ${packs.map(esc).join(', ')}` : 'No revision packs yet'].filter(Boolean).join(' · ')} <button type="button" class="pp-edit" data-manage="packs">${packs.length ? 'Change' : 'Choose packs'}</button></div>
      </div>
      <div class="pp-actions">
        <button type="button" class="btn btn-secondary" data-act="viewas"><i data-icon="eye"></i> View as ${esc(first)}</button>
        <div class="more-wrap"><button type="button" class="btn btn-secondary" aria-haspopup="menu" aria-expanded="false" onclick="toggleMore(this)">More ▾</button>
          <div class="more-menu" role="menu" hidden>
            <button type="button" role="menuitem" data-act="addtest">📝 Add a test</button>
            <button type="button" role="menuitem" data-act="addmarked">📄 Add a marked test</button>
            <button type="button" role="menuitem" data-act="plan">🗓️ Day-by-day plan</button>
            <button type="button" role="menuitem" data-act="print">🖨️ Print notes, cards or a quiz</button>
            <button type="button" role="menuitem" data-act="paper">📝 Log paper quiz results</button>
          </div></div>
        <button type="button" class="btn btn-primary" data-act="nudge"><i data-icon="send"></i> Send a nudge</button>
      </div>
    </div>
    <div class="pp-tabs" role="tablist" aria-label="${esc(first)}'s progress">
      ${TABS.map(t => `<button type="button" role="tab" id="pptab-${t.id}" data-tab="${t.id}" aria-controls="pppanel-${t.id}" aria-selected="false" tabindex="-1"${t.id === 'settings' ? ' class="pp-tab-settings"' : ''}>${t.id === 'settings' ? '<i data-icon="settings"></i> ' : ''}${esc(t.label)}</button>`).join('')}
    </div>
    <section class="pp-panel" role="tabpanel" id="pppanel-overview" aria-labelledby="pptab-overview" hidden><div id="pp-newfriend"></div>${overviewHtml()}</section>
    <section class="pp-panel" role="tabpanel" id="pppanel-subjects" aria-labelledby="pptab-subjects" hidden>
      <p class="pp-intro">How each subject is going, with time spent and the score trend. Open a subject to see its topics, weakest first, and the questions most often got wrong. <button type="button" class="pp-edit" data-manage="packs">Change revision packs</button></p>
    </section>
    <section class="pp-panel" role="tabpanel" id="pppanel-boost" aria-labelledby="pptab-boost" hidden>
      <p class="pp-intro">Put weaker areas first for the next few days or weeks: the weak spots from marked tests, the weakest topics from quizzes, whole subjects or topics you pick. They come first in ${esc(first)}'s Today's plan, straight after reviews.</p>
      <div id="pp-fix"></div>
    </section>
    <section class="pp-panel" role="tabpanel" id="pppanel-tests" aria-labelledby="pptab-tests" hidden><div id="pp-boostlink"></div>${testsTopHtml()}</section>
    <section class="pp-panel" role="tabpanel" id="pppanel-activity" aria-labelledby="pptab-activity" hidden>
      <div class="plan-week" id="pp-plan"></div>
    </section>
    <section class="pp-panel" role="tabpanel" id="pppanel-rewards" aria-labelledby="pptab-rewards" hidden>${rewardsTopHtml()}</section>
    <section class="pp-panel" role="tabpanel" id="pppanel-friends" aria-labelledby="pptab-friends" hidden>${friendsTabHtml()}</section>
    <section class="pp-panel" role="tabpanel" id="pppanel-settings" aria-labelledby="pptab-settings" hidden></section>
  </div>`;

  // The student's own Progress sections, each moved into its tab
  const tmp = document.createElement('div');
  tmp.innerHTML = statsSectionsHtml();
  const move = (id, panel) => { const el = tmp.querySelector('#' + id); if (el) root.querySelector('#pppanel-' + panel).appendChild(el); };
  move('subjects', 'subjects'); move('flashcards', 'subjects');
  move('tests', 'tests');
  move('time', 'activity');
  move('goals', 'rewards'); move('badges', 'rewards');
  root.querySelector('#pppanel-activity').insertAdjacentHTML('beforeend', `<section class="st-section" id="recent">
      <div class="st-title"><i data-icon="clipboard-list"></i> Recent quizzes <small>newest first</small></div>
      <div class="pp-setting" style="margin-bottom:10px">Show me how hints on wrong answers: <b>${profile.hintsOff ? 'off' : 'on'}</b> <button type="button" class="pp-edit" data-manage="goals">Change</button></div>
      <div class="sessions-list pp-sessions" id="sessions-list"></div></section>`);
  const st = root.querySelector('#subjects .st-title');
  if (st) st.innerHTML = '<i data-icon="library"></i> Subjects, topic by topic';

  renderStats(profile, { goalLimit: 4, paper: { studentUid: S.uid, me: ctx.parentUid, adult: true, toast: ctx.act.toast } });
  // Always first on the Tests tab, above the latest result (renderStats moves that to the top)
  root.querySelector('#pppanel-tests')?.insertAdjacentHTML('afterbegin', `<div class="pp-marked"><span><b>Had a test back?</b> Add photos of the marked paper to see what to work on next.</span><button type="button" class="btn btn-primary" data-addmarked><i data-icon="camera"></i> Add a marked test</button></div>`);
  // No marked tests yet: say so (renderStats hides the section)
  const tsec = root.querySelector('#tests');
  if (tsec && tsec.hidden) tsec.insertAdjacentHTML('afterend', `<div class="pp-empty" id="pp-no-results">No test results yet. When a test comes back, add the marked paper to see strengths and areas to work on here.</div>`);
  renderPlan();
  renderSessions();
  renderWeek();
  mountFriends();
  renderFix();
  loadPackKinds().then(() => { showPackKinds(); renderFix(); }).catch(e => console.warn('Pack kinds', e.message));

  // Wiring
  root.querySelector('.pp-actions').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = ctx.act;
    if (window.closeMores) window.closeMores();
    if (b.dataset.act === 'viewas') a.viewAs(S.uid);
    else if (b.dataset.act === 'nudge') a.nudge(S.uid);
    else if (b.dataset.act === 'addtest') a.addTest(S.uid);
    else if (b.dataset.act === 'addmarked') a.addMarked(S.uid);
    else if (b.dataset.act === 'plan') a.plan(S.uid);
    else if (b.dataset.act === 'print') a.print(S.uid);
    else if (b.dataset.act === 'paper') a.paper(S.uid);
  });
  const bar = root.querySelector('.pp-tabs');
  bar.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) goTab(b.dataset.tab); });
  bar.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const ids = TABS.map(t => t.id), cur = ids.indexOf(document.activeElement?.dataset?.tab); if (cur < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (cur + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
    goTab(ids[next]); root.querySelector('#pptab-' + ids[next])?.focus();
  });
  root.addEventListener('click', e => {
    // Subjects at a glance: a subject opens its topics on Subjects and topics
    const sub = e.target.closest('[data-subject]');
    if (sub && !e.target.closest('.pp-ptag')) { e.preventDefault(); goTab('subjects'); window.scrollTo(0, 0); openSubjectRow({ subject: sub.dataset.subject }); return; }
    const go = e.target.closest('[data-go]'); if (go) { e.preventDefault(); goTab(go.dataset.go); window.scrollTo(0, 0); return; }
    if (e.target.closest('[data-boost-open]')) { openBoost(true); return; }
    const bt = e.target.closest('[data-boost-topic]'); if (bt) { e.preventDefault(); e.stopPropagation(); boostTopic(bt); return; }
    if (e.target.closest('[data-act-nudge-boost]')) { const nx = nextFixStep(S.profile); ctx.act.nudge(S.uid, nx ? `Got 10 minutes for ${nx.t.name} (Boost weaker areas) today?` : 'Got 15 minutes to boost one of your weaker areas?'); return; }
    const w = e.target.closest('[data-week]'); if (w && !w.disabled) { S.week = Math.max(0, Math.min(maxWeeksBack(), S.week + Number(w.dataset.week))); S.day = null; renderWeek(); return; }
    const dy = e.target.closest('[data-day]'); if (dy) { S.day = S.day === dy.dataset.day ? null : dy.dataset.day; renderWeek(); S.root.querySelector(`[data-day="${S.day || dy.dataset.day}"]`)?.focus(); return; }
    const dq = e.target.closest('[data-dquiz]'); if (dq) { openQuiz(Number(dq.dataset.dquiz)); return; }
    const n = e.target.closest('[data-nudge]'); if (n) { ctx.act.nudge(S.uid, n.dataset.nudge || ''); return; }
    if (e.target.closest('[data-hide-next]')) { S.hideNext = true; root.querySelector('#pp-next')?.remove(); return; }
    if (e.target.closest('[data-startnow]')) { ctx.act.startGoalNow && ctx.act.startGoalNow(S.uid); return; }
    const m = e.target.closest('[data-manage]'); if (m) { ctx.act.manage(S.uid, m.dataset.manage); return; }
    const p = e.target.closest('[data-plan]'); if (p) { ctx.act.plan(S.uid); return; }
    if (e.target.closest('[data-addmarked]')) { ctx.act.addMarked(S.uid); return; }
    const t = e.target.closest('[data-addtest]'); if (t) { ctx.act.addTest(S.uid); return; }
  });
}

// Tabs change the address, so Back works and a tab can be linked to
function goTab(tab) {
  const h = `#progress/${S.uid}/${tab}`;
  if (location.hash !== h) location.hash = h; else showTab(tab);
}
function showTab(tab) {
  if (!S) return;
  S.tab = tab;
  TABS.forEach(t => {
    const b = S.root.querySelector('#pptab-' + t.id), p = S.root.querySelector('#pppanel-' + t.id), on = t.id === tab;
    if (!b || !p) return;
    b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; p.hidden = !on;
  });
  // On a phone the tab bar scrolls sideways: keep the open tab in view
  const bar = S.root.querySelector('.pp-tabs'), on = S.root.querySelector('#pptab-' + tab);
  if (bar && on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = Math.max(0, on.offsetLeft - 16);
  S.root.querySelectorAll('.pp-switch a').forEach(a => { a.href = `#progress/${a.href.split('#progress/')[1].split('/')[0]}/${tab}`; });
}

/* ── Overview ──────────────────────────────────────────────── */
function overviewHtml() {
  const { first } = S;
  return `<div class="pp-grid">
      <div class="pp-card pp-week" id="pp-week" aria-live="polite"></div>
      ${goingHtml()}
      <div class="pp-col">${attentionHtml()}<div id="pp-boostcard">${boostOverviewHtml()}</div></div>
    </div>
    ${nextStepHtml()}
    <div class="pp-row">
      <div class="pp-card pp-subjects">${subjectsTableHtml()}</div>
      <div class="pp-side">
        ${comingHtml()}
        ${rewardsStripHtml()}
      </div>
    </div>`;
}

// How far back the week arrows can go: to the first week with any revision
function maxWeeksBack() {
  const days = [...revisionDays(S.profile)].sort();
  if (!days.length) return 0;
  const n = Math.round((toDate(mondayOf()) - toDate(mondayOf(days[0]))) / (7 * DAY));
  return Math.max(0, Math.min(WEEKS_BACK, n));
}

// One week, Monday to Sunday: days revised against the goal, and the time each day
function weekData(profile, monday) {
  const today = dayKey();
  const revised = revisionDays(profile);
  const names = profile.studySubjects || {};
  const bySubject = {};
  const days = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    let quiz = 0, study = 0, quizzes = 0;
    (profile.sessions || []).forEach(s => {
      if (!s?.date || dayKey(s.date) !== day) return;
      const secs = secsOf(s); quiz += secs; quizzes++;
      if (!isReview(s)) { const n = s.subject || 'Other'; bySubject[n] = (bySubject[n] || 0) + secs; }
      else bySubject.Reviews = (bySubject.Reviews || 0) + secs;
    });
    Object.entries(profile.study?.[day] || {}).forEach(([sid, secs]) => {
      if (!(secs > 0)) return;
      study += secs;
      const n = names[sid] || 'Other'; bySubject[n] = (bySubject[n] || 0) + secs;
    });
    days.push({ day, quiz, study, secs: quiz + study, quizzes, revised: revised.has(day) && day <= today, today: day === today, future: day > today });
  }
  const goal = goalFor(profile, monday);
  const target = goal.days;
  const done = days.filter(d => d.revised).length;
  const total = days.reduce((a, d) => a + d.secs, 0);
  const mins = weekMinutes(profile, monday, today);   // the same sum the goal uses
  return { monday, days, goal, target, done, mins, met: goal.kind === 'time' ? mins >= goal.mins : done >= target, total,
    paused: pausedWeeks(profile).has(monday),
    subjects: Object.entries(bySubject).sort((a, b) => b[1] - a[1]) };
}

function weekTitle(n, monday) {
  if (n === 0) return 'This week';
  if (n === 1) return 'Last week';
  const sun = addDays(monday, 6);
  const sameMonth = toDate(monday).getMonth() === toDate(sun).getMonth();
  return `${sameMonth ? toDate(monday).getDate() : short(monday)} to ${short(sun)}`;
}

// What the student did on one day: each quiz (opens it), reviews, and studying by subject
function dayDetailHtml(d) {
  const { profile, first } = S;
  if (!d) return `<div class="pp-dhint">Tap a day to see what ${esc(first)} did.</div>`;
  const wd = toDate(d.day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const all = profile.sessions || [];
  const quizzes = all.map((s, i) => ({ s, i })).filter(({ s }) => s?.date && dayKey(s.date) === d.day).sort((a, b) => a.s.date - b.s.date);
  const names = profile.studySubjects || {};
  const study = Object.entries(profile.study?.[d.day] || {}).filter(([, secs]) => secs > 0).map(([sid, secs]) => [names[sid] || 'Other', secs]).sort((a, b) => b[1] - a[1]);
  const time = t => t ? new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }) : '';
  const rows = quizzes.map(({ s, i }) => {
    const pct = s.pct || 0, cls = pct >= 80 ? 'score-good' : pct >= 50 ? 'score-mid' : 'score-low';
    const review = isReview(s);
    const what = review ? `Review${s.subject ? ` · mostly ${s.subject}` : ''}` : (s.topic && s.subject && s.topic !== s.subject ? `${s.subject} · ${s.topic}` : (s.topic || s.subject || 'Quiz'));
    const secs = secsOf(s);
    return `<button type="button" class="pp-drow" data-dquiz="${i}">
      <span class="pp-dk">${review ? 'Review' : 'Quiz'}</span>
      <span class="pp-dw"><b>${esc(what)}</b><small>${esc([time(s.date), secs ? fmtTime(secs) : '', `${s.score ?? '?'}/${s.total ?? '?'} correct`].filter(Boolean).join(' · '))}</small></span>
      <span class="session-score ${cls}">${pct}%<span class="pp-qgo" aria-hidden="true">›</span></span></button>`;
  }).join('') + study.map(([n, secs]) => `<div class="pp-drow pp-dstudy">
      <span class="pp-dk pp-dk-st">Studying</span>
      <span class="pp-dw"><b>${esc(n)}</b><small>Notes, cards, maps and cheat sheets</small></span>
      <span class="pp-dtime">${fmtTime(secs)}</span></div>`).join('');
  return `<div class="pp-dpanel">
    <div class="pp-dhead"><b>${esc(wd)}</b><span>${d.secs ? fmtTime(d.secs) : ''}</span><button type="button" class="pp-edit" data-day="${d.day}">Close</button></div>
    ${rows || `<div class="pp-dhint">${d.revised ? `${esc(first)} revised this day, but there's no time or quiz to show.` : `Nothing logged this day.`}</div>`}
  </div>`;
}

function renderWeek() {
  const box = S.root.querySelector('#pp-week'); if (!box) return;
  const { profile, first } = S;
  const n = S.week, back = maxWeeksBack();
  const monday = addDays(mondayOf(), -7 * n);
  const w = weekData(profile, monday);
  const prev = weekData(profile, addDays(monday, -7));
  const wi = n === 0 ? weekInfo(profile) : null;
  const max = Math.max(30 * 60, ...w.days.map(d => d.secs));
  const range = `${short(monday)} to ${short(addDays(monday, 6))}`;

  let status;
  if (w.paused && !w.met) status = `<span class="pp-pill">Paused week</span> It doesn't count against the weekly streak.`;
  else if (w.met) status = `<span class="pp-pill good">Goal hit</span>${n === 0 && wi ? ` ${wi.weekStreak}-week streak${wi.bestWeekStreak > wi.weekStreak ? ` (best ${wi.bestWeekStreak})` : ''}.` : ''}`;
  else if (n === 0 && wi && wi.kind === 'time') status = `${minsText(wi.neededMins)} more to hit the goal, with ${wi.daysLeft} day${wi.daysLeft === 1 ? '' : 's'} left including today.`;
  else if (n === 0 && wi) status = wi.needed ? `${wi.needed} more day${wi.needed === 1 ? '' : 's'} to hit the goal, with ${wi.daysLeft} day${wi.daysLeft === 1 ? '' : 's'} left including today.` : '';
  else status = `Goal was ${goalLabel(w.goal).replace(' a week', '')}.`;

  const cmp = prev.total || w.total ? (n === 0 ? `Last week: ${fmtTime(prev.total)}` : `The week before: ${fmtTime(prev.total)}`) : '';
  const subj = w.subjects.slice(0, 3).map(([name, secs]) => `${esc(name)} ${fmtTime(secs)}`).join(' · ');

  box.innerHTML = `
    <div class="pp-card-k">Is ${esc(first)} doing enough?</div>
    <div class="pp-weeknav">
      <button type="button" class="pp-arrow" data-week="1" ${n >= back ? 'disabled' : ''} aria-label="Previous week"><i data-icon="chevron-right" class="pp-flip"></i></button>
      <div class="pp-weekname"><b>${esc(weekTitle(n, monday))}</b>${n <= 1 ? `<small>${esc(range)}</small>` : ''}</div>
      <button type="button" class="pp-arrow" data-week="-1" ${n === 0 ? 'disabled' : ''} aria-label="Next week"><i data-icon="chevron-right"></i></button>
      ${n > 1 ? `<button type="button" class="pp-today" data-week="-${n}">This week</button>` : ''}
    </div>
    <div class="pp-big">${w.goal.kind === 'time'
      ? `<b>${minsText(w.mins)} of ${minsText(w.goal.mins)}</b><span>${n === 0 ? 'so far' : 'revised'}</span><span class="pp-total">on ${w.done} day${w.done === 1 ? '' : 's'}</span>`
      : `${w.done > w.target ? `<b>${w.done}</b><span>days${n === 0 ? ' so far' : ''} (goal ${w.target})</span>` : `<b>${w.done} of ${w.target}</b><span>days${n === 0 ? ' so far' : ''}</span>`}<span class="pp-total">${fmtTime(w.total)} in total</span>`}</div>
    <div class="pp-status">${status}</div>
    <div class="pp-days" role="list" aria-label="Time studied each day">
      ${w.days.map(d => {
        const wd = toDate(d.day).toLocaleDateString('en-GB', { weekday: 'short' });
        const h = d.secs ? Math.max(6, Math.round(d.secs / max * 100)) : 0;
        const label = d.future ? '' : d.secs ? fmtTime(d.secs) : d.revised ? '✓' : '–';
        const title = d.future ? `${wd} ${short(d.day)}` : `${wd} ${short(d.day)}: ${d.secs ? fmtTime(d.secs) : 'no time logged'}${d.secs ? ` (quizzes ${fmtTime(d.quiz)}, studying ${fmtTime(d.study)})` : ''}${d.quizzes ? `, ${d.quizzes} quiz${d.quizzes === 1 ? '' : 'zes'}` : ''}`;
        const tag = d.future ? 'div' : 'button';
        const on = S.day === d.day;
        return `<div role="listitem" class="pp-dcell"><${tag}${d.future ? '' : ` type="button" data-day="${d.day}" aria-pressed="${on}"`} class="pp-day${d.today ? ' today' : ''}${d.future ? ' future' : ''}${d.revised ? ' revised' : ''}${on ? ' on' : ''}" title="${esc(title)}${d.future ? '' : '. Tap to see what ' + esc(first) + ' did'}" aria-label="${esc(title)}">
          <span class="pp-dval">${label}</span>
          <div class="pp-dbar">${h ? `<div class="pp-dstack" style="height:${h}%">${d.study ? `<i class="st" style="flex:${d.study}"></i>` : ''}${d.quiz ? `<i class="qz" style="flex:${d.quiz}"></i>` : ''}</div>` : ''}</div>
          <span class="pp-dname">${d.today ? 'Today' : wd}</span>
        </${tag}></div>`;
      }).join('')}
    </div>
    <div class="pp-legend"><span><i class="qz"></i>Quizzes and reviews</span><span><i class="st"></i>Studying</span>${cmp ? `<span class="pp-cmp">${cmp}</span>` : ''}</div>
    <div id="pp-dayd">${dayDetailHtml(w.days.find(d => d.day === S.day))}</div>
    ${subj ? `<div class="pp-line">Most time on: ${subj}</div>` : `<div class="pp-line pp-muted">No revision logged ${n === 0 ? 'yet this week' : 'this week'}.</div>`}
    <div class="pp-setting">${n === 0 && wi?.pending
      ? `Weekly goal this week: <b>${esc(goalLabel(w.goal))}</b>. Changing to <b>${esc(wi.pending.label)}</b> from Monday ${esc(short(wi.pending.from))}, as ${esc(first)} had already revised this week. <button type="button" class="pp-edit" data-startnow>Start it this week instead</button>`
      : `Weekly goal: <b>${esc(goalLabel(w.goal))}</b>`} <button type="button" class="pp-edit" data-manage="goals">Change goal or pause a week</button></div>`;
}

// Last 4 weeks against the 4 before, and a small bar for each of the last 8 weeks
function goingHtml() {
  const { profile, first } = S;
  const now = Date.now();
  const q = (profile.sessions || []).filter(s => s?.date && !isReview(s));
  const recent = q.filter(s => s.date >= now - 28 * DAY), before = q.filter(s => s.date < now - 28 * DAY && s.date >= now - 56 * DAY);
  const r = avg(recent.map(s => s.pct || 0)), b = avg(before.map(s => s.pct || 0));
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const m = addDays(mondayOf(), -7 * i), e = addDays(m, 7);
    const l = q.filter(s => { const d = dayKey(s.date); return d >= m && d < e; }).map(s => s.pct || 0);
    weeks.push({ m, v: avg(l), n: l.length });
  }
  // Strongest and most improved subject (at least 2 quizzes in each window)
  const by = {};
  q.forEach(s => { const n = s.subject || 'Other'; const o = by[n] = by[n] || { r: [], b: [] };
    if (s.date >= now - 28 * DAY) o.r.push(s.pct || 0); else if (s.date >= now - 56 * DAY) o.b.push(s.pct || 0); });
  const subs = Object.entries(by).map(([n, o]) => ({ n, r: o.r.length >= 2 ? avg(o.r) : null, d: o.r.length >= 2 && o.b.length >= 2 ? avg(o.r) - avg(o.b) : null }));
  const strong = subs.filter(x => x.r !== null).sort((x, y) => y.r - x.r)[0];
  const improved = subs.filter(x => x.d !== null && x.d >= 5).sort((x, y) => y.d - x.d)[0];
  const lines = [strong ? `Strongest: ${esc(strong.n)} (${strong.r}%).` : '', improved && improved.n !== strong?.n ? `Most improved: ${esc(improved.n)}, up ${improved.d} points.` : ''].filter(Boolean).join(' ');

  if (recent.length < 2) return `<div class="pp-card">
      <div class="pp-card-k">How's it going?</div>
      <div class="pp-big"><b>${r === null ? '–' : r + '%'}</b><span>last 4 weeks</span></div>
      <p class="pp-line pp-muted">Not enough quizzes in the last 4 weeks to show how it's going. Once ${esc(first)} has done a few, the score and its trend show here.</p>
      <a href="#progress/${esc(S.uid)}/subjects" data-go="subjects" class="pp-link">See every subject <i data-icon="arrow-right"></i></a>
    </div>`;
  const diff = b === null ? null : r - b;
  const chip = diff === null ? '' : diff >= 5 ? `<span class="pp-chip up">up from ${b}%</span>` : diff <= -5 ? `<span class="pp-chip down">down from ${b}%</span>` : `<span class="pp-chip">steady (was ${b}%)</span>`;
  const label = `Average score each week for the last 8 weeks: ${weeks.map(w => w.v === null ? 'none' : w.v + '%').join(', ')}`;
  return `<div class="pp-card">
      <div class="pp-card-k">How's it going?</div>
      <div class="pp-big"><b>${r}%</b><span>last 4 weeks · ${recent.length} quizzes</span>${chip}</div>
      <div class="pp-spark" role="img" aria-label="${esc(label)}">
        ${weeks.map((w, i) => `<div class="pp-sbar${i >= 4 ? ' now' : ''}${w.v === null ? ' none' : ''}" style="height:${w.v === null ? 4 : Math.max(8, w.v)}%" title="Week of ${esc(short(w.m))}: ${w.v === null ? 'no quizzes' : `${w.v}% over ${w.n} quiz${w.n === 1 ? '' : 'zes'}`}"></div>`).join('')}
      </div>
      <div class="pp-sparkkey"><span>8 weeks ago</span><span>This week</span></div>
      ${lines ? `<div class="pp-line">${lines}</div>` : ''}
      <a href="#progress/${esc(S.uid)}/subjects" data-go="subjects" class="pp-link">See every subject <i data-icon="arrow-right"></i></a>
    </div>`;
}

// Things worth a parent's attention, most pressing first: [{ p, text, sub, nudge, kind }]
function attentionItems() {
  const { profile, first } = S;
  const now = Date.now(), today = isoDay();
  const items = [];
  // Tests coming up (next 6 weeks), with how much of the test has been revised lately
  (profile.plan?.exams || []).filter(e => e?.start && (e.end || e.start) >= today).sort((a, b) => (a.start < b.start ? -1 : 1)).slice(0, 2).forEach(e => {
    const n = daysBetween(today, e.start); if (n > 42) return;
    const cov = examCoverage(e);
    items.push({ p: n <= 14 ? 0 : 4, kind: 'exam', exam: e,
      text: `<b>${esc(e.name || 'Test')}</b> ${n <= 0 ? 'is on now' : n === 1 ? 'is tomorrow' : `in ${n} days`}.`,
      sub: cov ? `${cov.done} of ${cov.total} topics revised in the last ${STALE_DAYS / 7} weeks.` : '' });
  });
  // Behind the study plan
  const ps = planSummary(profile);
  const behind = behindPlan(profile);
  if (behind && ps.level !== 'relaxed') items.push({ p: ps.level === 'push' || ps.level === 'final' ? 0.5 : 2.5, kind: 'plan', text: `Behind ${ps.exam ? 'the exam plan' : 'the study plan'}: ${esc(behind)}.` });
  // Not revised for a few days
  const lastDay = [...revisionDays(profile)].sort().pop();
  const off = lastDay ? daysBetween(lastDay, today) : null;
  if (off === null) items.push({ p: 1, kind: 'quiet', text: `${esc(first)} hasn't started revising yet.`, nudge: "Got 10 minutes for a quick quiz later?" });
  else if (off >= 3) items.push({ p: 1, kind: 'quiet', text: `No revision since ${off === 3 ? '3 days ago' : short(lastDay)}.`, nudge: 'Got 10 minutes for a quick quiz later?' });
  // A shaky topic: 2+ quizzes in the last 4 weeks averaging under 60%
  const topics = {};
  const CHOSEN = /^\d+ of \d+ topics?: /;   // quiz.html names a quiz on chosen topics "2 of 12 topics: Coasts, Rivers"
  (profile.sessions || []).filter(s => s?.date >= now - 28 * DAY && !isReview(s) && (s.topicId || (s.topic && s.topic !== s.subject))).forEach(s => {
    let name = s.topic || 'A topic', k = s.topicId || s.topic;
    if (CHOSEN.test(name)) {
      if (!(Array.isArray(s.tids) && s.tids.length === 1) || /^1 of/.test(name) === false) return;   // several topics: not one topic's score
      name = name.replace(CHOSEN, ''); k = s.tids[0];
    }
    const t = topics[k] = topics[k] || { name, subject: s.subject || '', l: [] }; t.l.push(s.pct || 0);
  });
  const weak = Object.values(topics).filter(t => t.l.length >= 2).map(t => ({ ...t, a: avg(t.l) })).filter(t => t.a < 60).sort((a, b) => a.a - b.a)[0];
  if (weak) items.push({ p: 2, kind: 'topic', topic: weak,
    text: `<b>${esc(weak.name)}</b>${weak.subject ? ` (${esc(weak.subject)})` : ''} is shaky: ${weak.a}% over the last ${weak.l.length} quizzes.`,
    nudge: `Fancy a quick ${weak.name} quiz today?` });
  // A subject gone quiet: revised in the last 2 months, but not for 10 days or more
  const lastBy = {};
  (profile.sessions || []).filter(s => s?.date && !isReview(s)).forEach(s => { const n = s.subject || ''; if (n) lastBy[n] = Math.max(lastBy[n] || 0, s.date); });
  const quiet = Object.entries(lastBy).filter(([, t]) => t >= now - 60 * DAY && t < now - 10 * DAY).sort((a, b) => a[1] - b[1])[0];
  if (quiet && off !== null && off < 10) { const d = Math.floor((now - quiet[1]) / DAY);
    items.push({ p: 3, kind: 'subject', text: `<b>${esc(quiet[0])}</b> not practised for ${d} days.`, nudge: `Got 10 minutes for some ${quiet[0]} later?` }); }
  // Reviews piling up
  const due = dueEntries(profile).length;
  if (due >= 10) items.push({ p: 3.5, kind: 'reviews', text: `${due} review questions are due.`, nudge: 'Got 10 minutes for your reviews later?' });
  return items.sort((a, b) => a.p - b.p);
}

function examCoverage(e) {
  const ids = e.topicIds || [];
  if (!e.subjectId || !ids.length) return null;
  const last = topicLastQuizzed(S.profile, e.subjectId, e.subjectPackId || null);
  const done = ids.filter(t => last[t] && Date.now() - last[t] <= STALE_DAYS * DAY).length;
  return { done, total: ids.length };
}

function attentionHtml() {
  const items = attentionItems().slice(0, 3);
  return `<div class="pp-card">
    <div class="pp-card-k">What needs attention?</div>
    ${items.length ? `<ul class="pp-att">${items.map(i => `<li class="${i.p <= 1 ? 'hi' : ''}"><span>${i.text}${i.sub ? ` ${esc(i.sub)}` : ''}</span></li>`).join('')}</ul>`
      : `<p class="pp-line pp-muted">Nothing needs you right now.</p>`}
  </div>`;
}

// One suggestion, from the most pressing item that a nudge helps with
function nextStepHtml() {
  if (S.hideNext) return '';
  const { first } = S;
  const items = attentionItems();
  const it = items.find(i => i.nudge || i.kind === 'exam');
  let text, nudge;
  if (it?.kind === 'exam') {
    text = `Send ${esc(first)} a nudge to do some revision for ${esc(it.exam.name || 'the test')}.`;
    nudge = `Got 10 minutes for a quick quiz to get ready for ${it.exam.name || 'your test'}?`;
    const weak = items.find(i => i.kind === 'topic');
    if (weak) { text = `Send ${esc(first)} a nudge to try a ${esc(weak.topic.name)} quiz before ${esc(it.exam.name || 'the test')}.`; nudge = weak.nudge; }
  } else if (it) {
    text = it.kind === 'topic' ? `Send ${esc(first)} a nudge to try a ${esc(it.topic.name)} quiz.`
      : it.kind === 'subject' ? `Send ${esc(first)} a nudge to pick ${it.text.match(/<b>(.*?)<\/b>/)?.[1] || 'that subject'} back up.`
      : it.kind === 'reviews' ? `Send ${esc(first)} a nudge to clear their reviews.`
      : `Send ${esc(first)} a friendly nudge to get going again.`;
    nudge = it.nudge;
  } else {
    const wk = weekData(S.profile, mondayOf());
    if (!wk.done) return '';
    text = wk.met ? `${esc(first)} has hit this week's goal. A quick well done goes a long way.` : `${esc(first)} has been putting the time in this week. Worth a well done.`;
    nudge = wk.met ? 'Nice work this week 👏' : "Saw you've been putting the time in. Nice one.";
  }
  return `<div class="pp-next" id="pp-next">
    <div><div class="pp-card-k">Suggested next step</div><p>${text}</p></div>
    <div class="pp-next-btns"><button type="button" class="btn btn-secondary" data-hide-next>Not now</button><button type="button" class="btn btn-primary" data-nudge="${esc(nudge)}"><i data-icon="send"></i> Send a nudge</button></div>
  </div>`;
}

// Each subject: last 4 weeks against the 4 before, time, last practised
function subjectsTableHtml() {
  const { profile, first } = S;
  const now = Date.now();
  const rows = {};
  const row = n => rows[n] = rows[n] || { quizzes: [], secs: 0, last: 0, packs: new Set() };
  // Newest first, so the score and trend match the Subjects and topics tab (stats.js scoreTrend)
  (profile.sessions || []).slice().reverse().forEach(s => {
    if (!s?.date || isReview(s)) return;
    const o = row(s.subject || 'Other');
    o.quizzes.push(s);
    if (s.groupId) o.packs.add(s.groupId);
    if (s.date >= now - 28 * DAY) o.secs += secsOf(s);
    o.last = Math.max(o.last, s.date);
  });
  const names = profile.studySubjects || {};
  Object.entries(profile.study || {}).forEach(([day, subs]) => {
    const t = toDate(day).getTime(); if (!t) return;
    Object.entries(subs || {}).forEach(([sid, secs]) => { if (!(secs > 0)) return; const o = row(names[sid] || 'Other'); if (t >= now - 28 * DAY) o.secs += secs; o.last = Math.max(o.last, t); });
  });
  // Flashcard sets after revision packs; within each, most time first
  const isCards = o => o.packs.size > 0 && [...o.packs].every(id => id === profile.myPackId);
  // Subjects only from packs no longer on the account: left out here, named under the table
  const cur = new Set([...(profile.groupIds || []), ...(profile.groupId ? [profile.groupId] : []), ...(profile.packIds || []), ...(profile.selfPackIds || []),
    ...Object.values(profile.classPacks || {}).flat(), ...(profile.myPackId ? [profile.myPackId] : [])].filter(Boolean));
  const isEarlier = o => o.packs.size > 0 && ![...o.packs].some(id => cur.has(id));
  const earlierNames = Object.entries(rows).filter(([, o]) => o.last >= now - 120 * DAY && isEarlier(o)).map(([n]) => n).sort();
  const earlierLine = earlierNames.length ? `<p class="pp-line pp-muted" style="padding:0 18px 14px;font-size:.84rem">Earlier ${earlierNames.length === 1 ? 'subject' : 'subjects'} not in ${esc(first)}'s packs now: ${earlierNames.map(esc).join(', ')}. <a href="#progress/${esc(S.uid)}/subjects" data-go="subjects" class="pp-link">See the history</a></p>` : '';
  const list = Object.entries(rows).filter(([, o]) => o.last >= now - 120 * DAY && !isEarlier(o)).sort((a, b) => isCards(a[1]) - isCards(b[1]) || b[1].secs - a[1].secs || b[1].last - a[1].last);
  const head = `<div class="pp-card-h"><h2>Subjects at a glance</h2><a href="#progress/${esc(S.uid)}/subjects" data-go="subjects" class="pp-link">Topic by topic <i data-icon="arrow-right"></i></a></div>`;
  if (!list.length) return `${head}<p class="pp-line pp-muted" style="padding:0 18px 18px">Subjects show here once ${esc(first)} has done a quiz or some learning.</p>${earlierLine}`;
  const lastText = t => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? `${d} days ago` : short(dayKey(t)); };
  return `${head}<div class="pp-tablewrap"><table class="pp-table">
    <thead><tr><th scope="col">Subject</th><th scope="col">Recent score</th><th scope="col">Trend</th><th scope="col">Time (4 weeks)</th><th scope="col">Last practised</th></tr></thead>
    <tbody>${list.map(([n, o]) => {
      const t = scoreTrend(o.quizzes);
      const r = t.n ? t.recent : null;
      const d = t.dir ? t.recent - t.before : null;
      const trend = d === null ? '<span class="pp-muted">Too early</span>' : t.dir === 'up' ? `<span class="pp-up">Up ${d}</span>` : t.dir === 'down' ? `<span class="pp-down">Down ${-d}</span>` : '<span class="pp-muted">Steady</span>';
      const stale = now - o.last >= 10 * DAY;
      return `<tr class="pp-subrow" data-subject="${esc(n)}"><th scope="row"><a href="#progress/${esc(S.uid)}/subjects" class="pp-sublink" data-subject="${esc(n)}">${esc(n)}</a>${packTagsHtml([...o.packs])}</th><td>${r === null ? '<span class="pp-muted">No quizzes</span>' : `${r}% <small class="pp-muted">${esc(t.basis)}</small>`}</td><td>${trend}</td><td>${o.secs ? fmtTime(o.secs) : '<span class="pp-muted">–</span>'}</td><td${stale ? ' class="pp-down"' : ''}>${lastText(o.last)}</td></tr>`;
    }).join('')}</tbody></table></div>${earlierLine}`;
}

function upcomingExams() {
  const today = isoDay();
  return (S.profile.plan?.exams || []).filter(e => e?.start && (e.end || e.start) >= today).sort((a, b) => (a.start < b.start ? -1 : 1));
}
function examRowHtml(e) {
  const today = isoDay(), n = daysBetween(today, e.start);
  const cov = examCoverage(e);
  const pct = cov ? Math.round(cov.done / cov.total * 100) : null;
  const when = `${toDate(e.start).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${n <= 0 ? 'now' : n === 1 ? 'tomorrow' : `${n} days`}`;
  return `<div class="pp-exam">
    <div class="pp-exam-top"><b>${esc(e.name || 'Test')}</b><span>${esc(when)}</span></div>
    ${cov ? `<div class="pp-cov" role="img" aria-label="${cov.done} of ${cov.total} topics revised lately"><i style="width:${Math.max(3, pct)}%" class="${pct < 50 ? 'low' : ''}"></i></div>
      <small>${cov.done} of ${cov.total} topics revised in the last ${STALE_DAYS / 7} weeks</small>`
      : `<small>${e.subjectId ? 'Whole subject' : 'All subjects'}${e.end && e.end !== e.start ? ` · until ${esc(short(e.end))}` : ''}</small>`}
  </div>`;
}
function comingHtml() {
  const list = upcomingExams();
  return `<div class="pp-card">
    <div class="pp-card-h"><h2>Coming up</h2><a href="#progress/${esc(S.uid)}/tests" data-go="tests" class="pp-link">All tests <i data-icon="arrow-right"></i></a></div>
    ${list.length ? list.slice(0, 3).map(examRowHtml).join('') + `<button type="button" class="pp-edit" data-manage="exams" style="align-self:flex-start">Edit tests</button>` : `<p class="pp-line pp-muted">No tests added yet.</p><button type="button" class="btn btn-secondary pp-small" data-addtest>📝 Add a test</button>`}
  </div>`;
}

function rewardsStripHtml() {
  const { profile } = S;
  const { current } = getLevelInfo(profile.xp || 0);
  const earned = badgeProgress(profile).filter(b => b.earned).length;
  const wi = weekInfo(profile);
  return `<div class="pp-card">
    <div class="pp-card-h"><h2>Rewards</h2><a href="#progress/${esc(S.uid)}/rewards" data-go="rewards" class="pp-link">See all <i data-icon="arrow-right"></i></a></div>
    <p class="pp-line">${current.icon} Level ${current.level} · ${earned} badge${earned === 1 ? '' : 's'} · ${wi.weekStreak}-week streak</p>
  </div>`;
}

/* ── Tests tab (top): what's coming up ─────────────────────── */
function testsTopHtml() {
  const list = upcomingExams();
  return `<section class="st-section">
    <div class="st-title"><i data-icon="calendar"></i> Coming up <small>${list.length ? `${list.length} test${list.length === 1 ? '' : 's'}` : ''}</small></div>
    ${list.length ? `<div class="pp-exams">${list.map(examRowHtml).join('')}</div>` : `<p class="pp-empty">No tests coming up. Adding a test steps up the daily goal as it gets closer, and shows ${esc(S.first)} what to revise for it.</p>`}
    <div class="pp-btns"><button type="button" class="btn btn-secondary" data-addtest>📝 Add a test</button><button type="button" class="btn btn-secondary" data-manage="exams"><i data-icon="square-pen"></i> Edit tests and add results</button><button type="button" class="btn btn-secondary" data-plan><i data-icon="calendar"></i> Day-by-day plan</button></div>
  </section>`;
}

/* ── Boost on the Overview (and a line on the Tests tab) ──────
   Running: how far it's got, today's boosts, next step. Not running: how many
   weaker topics there are (tests now, quizzes once loaded), and a way in. */
const dayShort = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
function boostOverviewHtml() {
  const { profile, first } = S, F = esc(first);
  const dive = deepDive(profile);
  const list = fixTopics(profile), sum = fixSummary(list);
  if (dive) {
    const n = perDay(profile), did = boostedTodayList(profile).length;
    const nx = nextFixStep(profile);
    const today = n === Infinity ? `${did} boosted today` : `${Math.min(did, n)} of ${n} done today`;
    return `<div class="pp-card pp-boost">
      <div class="pp-card-h"><div class="pp-card-k">🚀 Boost weaker areas</div><a href="#progress/${esc(S.uid)}/boost" data-go="boost" class="pp-link">See the boost <i data-icon="arrow-right"></i></a></div>
      <div class="pp-boost-h">${F} is boosting ${sum.total} topic${sum.total === 1 ? '' : 's'}${dive.until ? ` until ${esc(dayShort(dive.until))}` : ''}</div>
      <div class="pp-boost-bar" role="img" aria-label="${sum.fixed} of ${sum.total} boosted"><i style="width:${sum.total ? Math.max(3, Math.round(sum.fixed / sum.total * 100)) : 0}%"></i></div>
      <div class="pp-line"><b>${sum.fixed} of ${sum.total} boosted</b> · ${esc(perDayText(profile))} · ${esc(today)}${nx ? `<br>Next: ${esc(nx.title)}${nx.t.subject ? ` (${esc(nx.t.subject)})` : ''}` : ''}</div>
      <div class="pp-btns"><button type="button" class="btn btn-secondary" data-boost-open="setup">Change what's boosted</button>${sum.fixed < sum.total ? `<button type="button" class="btn btn-ghost" data-act-nudge-boost>💬 Nudge ${F}</button>` : ''}</div>
    </div>`;
  }
  const testN = list.filter(t => !t.fixed).length;
  return `<div class="pp-card pp-boost pp-boost-off">
      <div class="pp-card-k">🚀 Boost weaker areas</div>
      <div class="pp-boost-h">Put ${F}'s weaker areas first for the next few days</div>
      <div class="pp-line" id="pp-boost-found">${testN ? `<b>${testN}</b> weaker topic${testN === 1 ? '' : 's'} from marked tests. ` : ''}<span class="pp-muted">Checking quiz results…</span></div>
      <div class="pp-btns"><button type="button" class="btn btn-primary" data-boost-open="setup">Choose what to boost</button></div>
    </div>`;
}
// Not running: count the weak quiz topics once the subjects load (the same read the form uses)
function fillBoostFound() {
  const el = S.root.querySelector('#pp-boost-found'); if (!el) return;
  const uid = S.uid;
  loadBoostChoices(S.profile).then(subs => {
    if (!S || S.uid !== uid) return;
    const el2 = S.root.querySelector('#pp-boost-found'); if (!el2) return;
    const testN = fixTopics(S.profile).filter(t => !t.fixed).length;
    const w = subs.reduce((a, s) => a + s.topics.filter(t => t.status === 'focus').length, 0);
    const g = subs.reduce((a, s) => a + s.topics.filter(t => t.status === 'getting').length, 0);
    const bits = [testN ? `<b>${testN}</b> from marked tests` : '', w ? `<b>${w}</b> "Work on this"` : '', g ? `<b>${g}</b> "Getting there"` : ''].filter(Boolean);
    el2.innerHTML = bits.length ? `Weaker topics found: ${bits.join(', ')}. Choose which to put first, for how long and how many a day.`
      : `No weaker topics showing yet. You can still choose subjects or topics to put first.`;
  }).catch(() => { el.querySelector('.pp-muted')?.remove(); });
}
function renderBoostBits() {
  const card = S.root.querySelector('#pp-boostcard'); if (card) card.innerHTML = boostOverviewHtml();
  fillBoostFound();
  const link = S.root.querySelector('#pp-boostlink');
  if (link) {
    const dive = deepDive(S.profile), sum = fixSummary(fixTopics(S.profile));
    link.innerHTML = `<div class="pp-boostline">🚀 <span>${dive ? `Boosting ${sum.total} topic${sum.total === 1 ? '' : 's'}: ${sum.fixed} boosted so far.` : sum.total ? `${sum.total} weaker topic${sum.total === 1 ? '' : 's'} from marked tests to boost.` : 'Put weaker areas first with Boost.'}</span> <a href="#progress/${esc(S.uid)}/boost" data-go="boost" class="pp-link">${dive ? 'See the boost' : 'Choose what to boost'} <i data-icon="arrow-right"></i></a></div>`;
  }
  markSubjectTopics();
}
// Open the Boost tab, with the form open if asked
function openBoost(setup) {
  goTab('boost'); window.scrollTo(0, 0);
  if (setup) setTimeout(() => { if (!S.root.querySelector('#pp-fix .fx-setup')) S.root.querySelector('#pp-fix [data-fx-setup]')?.click(); }, 50);
}

/* ── Subjects tab: a Boost button on weaker topics ───────────
   Topic rows (stats.js) carry content/<pack>/subjects/<subject>/topics/<topic>/questions.
   Under 70% recently: add it to the boost (or start one with it, a week, 2 a day). */
function markSubjectTopics() {
  const dive = deepDive(S.profile);
  const inBoost = new Set(fixTopics(S.profile).filter(t => !t.fixed).map(t => t.key));
  S.root.querySelectorAll('#subjects details.tr-topic[data-qpath]').forEach(d => {
    const m = d.dataset.qpath.match(/^content\/([^/]+)\/subjects\/([^/]+)\/topics\/([^/]+)\/questions$/); if (!m) return;
    const key = topicKey(m[1], m[2], m[3]);
    const pct = parseInt(d.querySelector('.tr-topic-stats > span')?.textContent || '100', 10);
    d.querySelector('.pp-boostbtn')?.remove();
    const sum = d.querySelector('summary .tr-topic-stats'); if (!sum) return;
    if (inBoost.has(key)) sum.insertAdjacentHTML('beforeend', `<span class="pp-boostbtn in" title="In the boost">🚀 In the boost</span>`);
    else if (pct < 70) sum.insertAdjacentHTML('beforeend', `<button type="button" class="pp-boostbtn" data-boost-topic="${esc(key)}" title="${dive ? 'Add this topic to the boost' : 'Start a boost with this topic'}">🚀 Boost</button>`);
  });
}
async function boostTopic(btn) {
  const [packId, subjectId, id] = btn.dataset.boostTopic.split('~');
  const row = btn.closest('details.tr-topic'), subjRow = btn.closest('details.subject-row');
  const name = btn.dataset.boostName || row?.querySelector('.tr-topic-name')?.textContent || 'Topic';
  const subject = btn.dataset.boostSubject || (subjRow?.querySelector('.subject-name')?.firstChild?.textContent || '').trim();
  const dive = deepDive(S.profile);
  const pick = { packId, subjectId, subject, id, name, src: 'topic', by: 'parent', at: Date.now() };
  if (!dive && !confirm(`Start a boost with ${name}? It comes first in ${S.first}'s Today's plan for a week, 2 topics a day. You can add more and change the dates on the Boost tab.`)) return;
  btn.disabled = true;
  try {
    if (dive) {
      // Added to the boost as it is (who set it, dates and tests stay the same)
      await saveBoost(S.uid, S.profile, { picks: [...(dive.picks || []), pick], mode: 'add', by: 'parent' });
    } else {
      const d = new Date(Date.now() + 7 * DAY), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      await saveBoost(S.uid, S.profile, { picks: [pick], allTests: false, keys: [], until: iso, by: 'parent', byName: S.ctx.parentName || '', perDay: 2 });
    }
    S.ctx.act.toast(`${name} added to ${S.first}'s boost`, 'success');
    renderFix();
  } catch (e) { btn.disabled = false; S.ctx.act.toast('Could not save. Please try again.', 'error'); }
}

/* ── Tests tab: Fix my tests (fix-tests.js) ─────────────────
   The weak topics from marked papers, how far each has got, and the
   deep dive the parent can start, change or end. Practice questions
   in the style of the lost marks can be written into topics in the
   parent's own packs (packs they don't own can't be changed). */
function renderFix() {
  const box = S.root.querySelector('#pp-fix'); if (!box) return;
  addFixCss();
  const canWrite = S.ctx.act.writeQuestions ? t => S.packs?.[t.packId]?.k === 'mine' : null;
  const html = fixCardHtml(S.profile, { adult: true, first: S.first, canWrite, studentUid: S.uid });
  box.innerHTML = html;
  renderBoostBits();
  wireFixCard(box, { uid: S.uid, profile: S.profile, adult: true, first: S.first, by: 'parent', byName: S.ctx.parentName || '', toast: S.ctx.act.toast,
    onChange: () => renderFix(),
    onNudge: t => {
      const step = t.next === 'check' ? `the check-back quiz on ${t.name}` : t.next === 'quiz' ? `the ${t.name} quiz` : `${t.name} (Boost weaker areas)`;
      S.ctx.act.nudge(S.uid, `Got 10 minutes for ${step} today?`);
    },
    onWrite: async t => {
      const n = await S.ctx.act.writeQuestions(t, S.profile);
      if (n) S.ctx.act.toast(`${n} practice questions added to ${t.name}. They'll come up in ${S.first}'s quizzes on it.`, 'success');
      return n;
    } });
}

/* ── Activity tab: study plan week and recent quizzes ──────── */
function renderPlan() {
  const box = S.root.querySelector('#pp-plan'); if (!box) return;
  const profile = S.profile;
  const ps = planSummary(profile);
  const days = planHistory(profile, 7);
  const met = days.filter(d => d.done).length;
  box.innerHTML = `<div class="plan-week-head"><span><strong>${esc(ps.text)}</strong></span><span>Target ${esc(targetText(ps.L))} · goal hit ${met} of the last 7 days</span>
      <span class="pp-btns"><button type="button" class="btn btn-secondary" style="padding:5px 11px;font-size:0.78rem" data-manage="goals"><i data-icon="settings"></i> Change study plan</button><button type="button" class="btn btn-secondary" style="padding:5px 11px;font-size:0.78rem" data-plan><i data-icon="calendar"></i> Day-by-day plan</button></span></div>
    <div class="plan-days">${days.map(d => {
      const h = Math.round(Math.min(1, d.mins / Math.max(1, d.L.mins)) * 100);
      const wd = toDate(d.day).toLocaleDateString('en-GB', { weekday: 'short' });
      return `<div class="plan-day${d.done ? ' met' : ''}" title="${wd}: ${d.mins} min, ${d.quizzes} quiz${d.quizzes === 1 ? '' : 'zes'} (target ${d.L.mins} min, ${d.L.label})">
        <div class="bar"><i style="height:${h}%"></i></div><span class="mark">${d.done ? '✓' : d.mins ? d.mins + 'm' : '–'}</span><br>${d.today ? 'Today' : wd}</div>`;
    }).join('')}</div>`;
}

const TYPE_NAMES = { mcq: 'Multiple choice', tf: 'True/false', fill: 'Fill blank', match: 'Match pairs', short: 'Written' };
function renderSessions() {
  const list = S.root.querySelector('#sessions-list'); if (!list) return;
  const sessions = (S.profile.sessions || []).slice().reverse();
  if (!sessions.length) { list.innerHTML = `<div class="no-sessions">No quizzes yet. Encourage ${esc(S.first)} to try one!</div>`; return; }
  const all = S.profile.sessions || [];
  list.innerHTML = sessions.slice(0, 30).map((s, i) => {
    const pct = s.pct || 0;
    const cls = pct >= 80 ? 'score-good' : pct >= 50 ? 'score-mid' : 'score-low';
    const date = s.date ? new Date(s.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
    const secs = secsOf(s);
    const meta = [date, s.subject && s.topic && s.subject !== s.topic ? s.subject : '', secs ? fmtTime(secs) : '', `${s.score ?? '?'}/${s.total ?? '?'} correct`].filter(Boolean).join(' · ');
    const types = (s.types || []).map(t => TYPE_NAMES[t] || t).join(', ');
    // Show me how (FB-75): worked through wrong answers a step at a time
    const hu = s.hints?.used || 0, hh = s.hints?.helped || 0;
    const hints = hu ? `💡 Worked through ${hu} question${hu === 1 ? '' : 's'} with Show me how${hh ? `, and got ${hh === hu ? (hu === 1 ? 'it' : 'them all') : hh} right after` : ''}` : '';
    return `<div class="session-row pp-qrow" role="button" tabindex="0" data-quiz="${all.length - 1 - i}" aria-label="Open ${esc(s.topic || s.subject || 'quiz')}, ${esc(date)}, to see each question"${i >= 10 ? ' hidden' : ''}>
      <div>
        <div class="session-topic">${esc(s.topic || s.subject || 'Quiz')}</div>
        <div class="session-meta">${esc(meta)}</div>
        ${types ? `<div class="session-types">${esc(types)}</div>` : ''}
        ${hints ? `<div class="session-types">${esc(hints)}</div>` : ''}
      </div>
      <div class="session-score ${cls}">${pct}%<span class="pp-qgo" aria-hidden="true">›</span></div>
    </div>`;
  }).join('') + (sessions.length > 10 ? `<button type="button" class="st-toggle" id="pp-more-quizzes">Show ${Math.min(30, sessions.length) - 10} more</button>` : '');
  const more = list.querySelector('#pp-more-quizzes');
  if (more) more.onclick = () => { list.querySelectorAll('.session-row[hidden]').forEach(r => { r.hidden = false; }); more.remove(); };
  if (!list.dataset.qWired) {
    list.dataset.qWired = '1';
    const open = e => { const r = e.target.closest('[data-quiz]'); if (r) openQuiz(Number(r.dataset.quiz)); };
    list.addEventListener('click', open);
    list.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-quiz]')) { e.preventDefault(); open(e); } });
  }
}

/* ── One quiz, opened from Recent quizzes ────────────────────
   Each question with the right answer and the explanation, wrong ones first.
   Quizzes keep each question's id and whether it was right (`qs`); from 17 Dec
   2026 also what was answered on wrong ones (`a`) and Show me how (`h`). The
   question is found where the review schedule says it lives (srs: pack, subject,
   topic), else in the quiz's own subject and topics. */
const qText = q => q.question || q.sentence || q.statement || q.instruction || q.prompt || (q.type === 'match' ? 'Match the pairs' : 'Question');
function qRight(q) {
  if (q.type === 'mcq') return (q.options || []).find(o => o.correct)?.text || '';
  if (q.type === 'tf') return (q.answer === true || String(q.answer).trim().toLowerCase() === 'true') ? 'True' : 'False';
  if (q.type === 'match') return '';
  if (q.type === 'short') { const t = String(q.modelAnswer || q.markScheme || ''); return t.length > 260 ? t.slice(0, 257) + '…' : t; }
  return String(q.answer ?? '');
}
async function findQuestions(s) {
  const [{ db }, fs] = await Promise.all([
    import('./firebase-config.js?v=20261229f'),
    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js'),
  ]);
  const srs = S.profile.srs || {};
  const fallback = [];
  if (s.groupId && s.subjectId) [s.topicId, ...(s.tids || [])].filter(Boolean).forEach(t => { if (!fallback.includes(t)) fallback.push(t); });
  const topicNames = {};
  const found = await Promise.all((s.qs || []).map(async x => {
    if (!x?.id) return null;
    const tries = [];
    const e = srs[x.id];
    if (e?.p && e?.s && e?.t) tries.push([e.p, e.s, e.t]);
    fallback.forEach(t => { if (!tries.some(r => r[0] === s.groupId && r[1] === s.subjectId && r[2] === t)) tries.push([s.groupId, s.subjectId, t]); });
    for (const [p, sid, t] of tries) {
      const snap = await fs.getDoc(fs.doc(db, `content/${p}/subjects/${sid}/topics/${t}/questions/${x.id}`)).catch(() => null);
      if (snap?.exists?.()) { const k = `${p}/${sid}/${t}`; topicNames[k] = topicNames[k] || null; return { ...snap.data(), _k: k }; }
    }
    return null;
  }));
  // Topic names, for quizzes that mixed topics (reviews, several chosen topics)
  await Promise.all(Object.keys(topicNames).map(async k => {
    const [p, sid, t] = k.split('/');
    const snap = await fs.getDoc(fs.doc(db, `content/${p}/subjects/${sid}/topics/${t}`)).catch(() => null);
    topicNames[k] = snap?.exists?.() ? (snap.data().name || '') : '';
  }));
  return { found, topicNames };
}
function closeQuiz() {
  const o = document.getElementById('pp-quiz'); if (!o) return;
  o.remove(); document.removeEventListener('keydown', quizKeys);
  if (S?.quizFrom) { S.quizFrom.focus?.(); S.quizFrom = null; }
}
function quizKeys(e) { if (e.key === 'Escape') closeQuiz(); }
async function openQuiz(idx) {
  const s = (S.profile.sessions || [])[idx]; if (!s) return;
  closeQuiz();
  S.quizFrom = document.activeElement;
  const pct = s.pct || 0;
  const cls = pct >= 80 ? 'score-good' : pct >= 50 ? 'score-mid' : 'score-low';
  const date = s.date ? new Date(s.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const secs = secsOf(s);
  const title = s.topic || s.subject || 'Quiz';
  const meta = [date, s.subject && s.subject !== title ? s.subject : '', secs ? fmtTime(secs) : '', `${s.score ?? '?'}/${s.total ?? '?'} correct`].filter(Boolean).join(' · ');
  const o = document.createElement('div');
  o.id = 'pp-quiz'; o.className = 'pp-qover';
  o.innerHTML = `<div class="pp-qbox" role="dialog" aria-modal="true" aria-labelledby="pp-qtitle">
    <div class="pp-qhead">
      <div><div class="pp-qtitle" id="pp-qtitle">${esc(title)}</div><div class="pp-qmeta">${esc(meta)}</div></div>
      <div class="session-score ${cls}">${pct}%</div>
      <button type="button" class="pp-qx" data-qclose aria-label="Close"><i data-icon="x"></i></button>
    </div>
    <div class="pp-qbody"><div class="pp-qnote">Loading the questions…</div></div>
  </div>`;
  document.body.appendChild(o);
  document.addEventListener('keydown', quizKeys);
  o.addEventListener('click', e => {
    if (e.target === o || e.target.closest('[data-qclose]')) { closeQuiz(); return; }
    const f = e.target.closest('[data-qfilter]');
    if (f) { o.querySelectorAll('[data-qfilter]').forEach(b => b.setAttribute('aria-pressed', b === f ? 'true' : 'false')); o.querySelector('.pp-qlist').dataset.show = f.dataset.qfilter; return; }
    if (e.target.closest('[data-qsubjects]')) { closeQuiz(); goTab('subjects'); window.scrollTo(0, 0); openSubjectRow(s); return; }
    const bt = e.target.closest('[data-boost-topic]');
    if (bt) { e.preventDefault(); boostTopic(bt).then(() => { if (bt.disabled) bt.textContent = '🚀 Added to the boost'; }); }
  });
  o.querySelector('[data-qclose]').focus();

  const body = o.querySelector('.pp-qbody');
  if (!(s.qs || []).length) {
    body.innerHTML = `<div class="pp-qnote">The questions weren't saved with this quiz, so there's nothing more to show for it.</div>${quizActions(s)}`;
    return;
  }
  let res;
  try { res = await findQuestions(s); }
  catch (e) { console.warn('Quiz questions', e.message); body.innerHTML = `<div class="pp-qnote">Couldn't load the questions just now. Please try again.</div>`; return; }
  if (!document.body.contains(o)) return;
  const { found, topicNames } = res;
  const multi = new Set(found.filter(Boolean).map(q => q._k)).size > 1;
  const items = s.qs.map((x, i) => ({ x, q: found[i], i }));
  const nWrong = items.filter(it => !it.x.ok).length, nRight = items.length - nWrong;
  const anyYours = items.some(it => it.x.a);
  const row = ({ x, q, i }) => {
    const mark = x.ok ? '<span class="pp-qmark ok" aria-label="Right">✓</span>' : '<span class="pp-qmark no" aria-label="Wrong">✗</span>';
    if (!q) return `<li class="pp-q ${x.ok ? 'is-ok' : 'is-no'}">${mark}<div><div class="pp-qq pp-qgone">Question ${i + 1} has since been changed or removed.</div></div></li>`;
    const right = qRight(q);
    const pairs = q.type === 'match' ? `<ul class="pp-qpairs">${(q.pairs || []).map(p => `<li>${esc(p.left)} <span aria-hidden="true">→</span> ${esc(p.right)}</li>`).join('')}</ul>` : '';
    const topic = multi && topicNames[q._k] ? `<div class="pp-qtopic">${esc(topicNames[q._k])}</div>` : '';
    return `<li class="pp-q ${x.ok ? 'is-ok' : 'is-no'}">${mark}<div>
      ${topic}<div class="pp-qq">${esc(qText(q))}</div>
      ${!x.ok && x.a ? `<div class="pp-qa"><span>${esc(S.first)} answered</span> ${esc(x.a)}</div>` : ''}
      ${right ? `<div class="pp-qa pp-qright"><span>${q.type === 'short' ? 'A good answer' : 'Answer'}</span> ${esc(right)}</div>` : ''}${pairs}
      ${!x.ok && q.explanation ? `<div class="pp-qwhy">${esc(q.explanation)}</div>` : ''}
      ${x.h ? `<div class="pp-qhint">💡 Used Show me how</div>` : ''}
    </div></li>`;
  };
  const show = nWrong ? 'wrong' : 'all';
  body.innerHTML = `${nWrong && nRight ? `<div class="pp-qfilters" role="group" aria-label="Show">
      <button type="button" data-qfilter="wrong" aria-pressed="${show === 'wrong'}">Got wrong (${nWrong})</button>
      <button type="button" data-qfilter="all" aria-pressed="${show === 'all'}">All (${items.length})</button></div>` : ''}
    <ol class="pp-qlist" data-show="${show}">${[...items.filter(it => !it.x.ok), ...items.filter(it => it.x.ok)].map(row).join('')}</ol>
    ${nWrong && !anyYours ? `<div class="pp-qnote small">${esc(S.first)}'s own answers are kept from 17 Dec 2026, so they show on quizzes after that.</div>` : ''}
    ${quizActions(s)}`;
}
// Under the questions: this topic in Subjects and topics, and Boost when it's shaky
function quizActions(s) {
  const review = isReview(s);
  const one = !review && s.groupId && s.subjectId && s.topicId && !(s.tids && s.tids.length > 1);
  let boost = '';
  if (one && (s.pct || 0) < 70) {
    const key = topicKey(s.groupId, s.subjectId, s.topicId);
    const inBoost = fixTopics(S.profile).some(t => !t.fixed && t.key === key);
    const name = String(s.topic || '').replace(/^\d+ of \d+ topics?: /, '');
    boost = inBoost ? `<span class="pp-boostbtn in">🚀 In the boost</span>`
      : `<button type="button" class="btn btn-secondary" data-boost-topic="${esc(key)}" data-boost-name="${esc(name)}" data-boost-subject="${esc(s.subject || '')}">🚀 Boost ${esc(name)}</button>`;
  }
  const subj = !review && s.subject ? `<button type="button" class="btn btn-secondary" data-qsubjects>See all of ${esc(s.subject)}</button>` : '';
  return boost || subj ? `<div class="pp-qacts">${boost}${subj}</div>` : '';
}
// Open the quiz's subject (and topic) on the Subjects and topics tab
function openSubjectRow(s) {
  setTimeout(() => {
    const rows = [...S.root.querySelectorAll('#subjects details.subject-row')];
    const r = rows.find(d => (d.querySelector('.subject-name')?.firstChild?.textContent || '').trim() === s.subject);
    if (!r) return;
    r.open = true;
    const t = s.topicId && [...r.querySelectorAll('details.tr-topic[data-qpath]')].find(d => d.dataset.qpath.includes(`/topics/${s.topicId}/`));
    if (t) t.open = true;
    (t || r).scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, 60);
}

/* ── Rewards tab (top): level, streaks, friends ────────────── */
function rewardsTopHtml() {
  const { profile, first } = S;
  const { current, next, xpIntoLevel, xpNeeded } = getLevelInfo(profile.xp || 0);
  const wi = weekInfo(profile);
  const pct = next ? Math.min(100, Math.round(xpIntoLevel / Math.max(1, xpNeeded) * 100)) : 100;
  return `<div class="pp-rgrid">
      <div class="pp-card">
        <div class="pp-card-k">Level</div>
        <div class="pp-big"><b>${current.icon} ${current.level}</b><span>${esc(current.name)} · ${profile.xp || 0} XP</span></div>
        <div class="pp-cov"><i style="width:${Math.max(3, pct)}%"></i></div>
        <small class="pp-muted">${next ? `${xpIntoLevel} of ${xpNeeded} XP to ${esc(next.name)}` : 'Top level'}</small>
      </div>
      <div class="pp-card">
        <div class="pp-card-k">Weekly goal: ${esc(wi.goalLabel)}</div>
        <div class="pp-big"><b>${wi.weekStreak}</b><span>week${wi.weekStreak === 1 ? '' : 's'} in a row</span></div>
        <p class="pp-line">Best run ${wi.bestWeekStreak} week${wi.bestWeekStreak === 1 ? '' : 's'} · ${wi.termDays} days revised ${esc(wi.termName)}</p>
        <button type="button" class="pp-edit" data-manage="goals">Change the weekly goal</button>
      </div>
    </div>
    <p class="pp-intro" style="margin-top:14px"><a href="#progress/${esc(S.uid)}/friends" data-go="friends" class="pp-link">See who ${esc(first)} is friends with <i data-icon="arrow-right"></i></a></p>`;
}
// The full friends league table, from the Worker (parents can't read friends' cards
// directly). Only what friends already see of each other. Keeps the summary if it fails.
async function loadParentLeague(uid, lg) {
  let r = null;
  try { r = await (await import('./ai.js?v=20261229f')).workerAction('parentLeague', { student: uid }); } catch (e) { console.warn('Friends league', e.message); return; }
  if (!S || S.uid !== uid || !r?.cards?.length) return;
  const wk = mondayOf();
  const rows = r.cards.map(c => ({ ...c, pts: c.week === wk ? c.pts || 0 : 0, mins: c.week === wk ? c.mins || 0 : 0 }))
    .sort((a, b) => b.pts - a.pts || b.mins - a.mins || (a.me ? -1 : b.me ? 1 : 0) || a.name.localeCompare(b.name));
  let rank = 0, last = null;
  const ranked = rows.map((c, i) => { if (c.pts !== last) { rank = i + 1; last = c.pts; } return { ...c, rank }; });
  lg.innerHTML = `<div class="pp-card"><div class="pp-card-k">Friends league this week</div>
    <div class="pp-tablewrap"><table class="pp-table pp-league">
      <thead><tr><th scope="col">Place</th><th scope="col">Name</th><th scope="col">Level</th><th scope="col">Points</th><th scope="col">Revised</th></tr></thead>
      <tbody>${ranked.map(c => `<tr${c.me ? ' class="pp-league-me"' : ''}><td>${c.pts ? c.rank : '–'}</td><td><b>${esc(c.name)}</b></td><td>${c.level ? `${esc(c.icon || '')} ${c.level}` : '–'}</td><td>${c.pts}</td><td>${c.mins ? fmtTime(c.mins * 60) : '–'}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="pp-line pp-muted">Points come from revising; the top 3 each week get pearls. A friend who hasn't opened Lobe Limpet this week shows 0 until they do.</p></div>`;
}
/* ── Friends tab: who they're friends with, their league week, what friends see ── */
function friendsTabHtml() {
  const { first } = S;
  return `<div id="pp-league"></div>
    <div id="pp-friends"></div>
    <p class="pp-empty" id="pp-nofriends" hidden>${esc(first)} hasn't added any friends yet. Students add friends with a friend code, from the Friends tab on their Home page.</p>
    <div class="pp-card pp-fsee">
      <div class="pp-card-k">What friends can see</div>
      <p class="pp-line">First name and initial, limpet picture, level, weekly league points and time revised this week, plus league points in subjects they both study. Not quiz scores, tests or subjects they don't share, and there are no messages. You get an email when ${esc(first)} and someone become friends.</p>
    </div>`;
}
function mountFriends() {
  const box = S.root.querySelector('#pp-friends'), none = S.root.querySelector('#pp-nofriends');
  const uid = S.uid;
  import('./friends.js?v=20261229f')
    .then(m => m.mountParentFriends(box, { studentId: uid, first: S.first, toast: S.ctx.act.toast }))
    .then(r => {
      if (!S || S.uid !== uid) return;
      if (none) none.hidden = !!box.innerHTML.trim();
      const pairs = r?.pairs || [], card = r?.card;
      const nameOf = p => p.names?.[p.members.find(m => m !== uid)] || 'A friend';
      // Her own league week (parents can read their student's card, not the friends')
      const lg = S.root.querySelector('#pp-league');
      const accepted = pairs.filter(p => p.status === 'accepted');
      const thisWeek = card && card.week === mondayOf();
      if (lg && card && accepted.length) lg.innerHTML = `<div class="pp-card"><div class="pp-card-k">Friends league this week</div>
        <div class="pp-big"><b>${thisWeek ? card.pts || 0 : 0}</b><span>league points${thisWeek && card.mins ? ` · ${fmtTime(card.mins * 60)} revised` : ''}</span></div>
        <p class="pp-line pp-muted">Racing ${accepted.length} friend${accepted.length === 1 ? '' : 's'}. Points come from revising; the top 3 each week get pearls.</p></div>`;
      if (lg && accepted.length) loadParentLeague(uid, lg);
      // Overview: new friends in the last 7 days
      const fresh = accepted.filter(p => p.at && p.at >= Date.now() - 7 * DAY);
      const nf = S.root.querySelector('#pp-newfriend');
      if (nf && fresh.length) nf.innerHTML = `<p class="pp-newfriend"><i data-icon="users"></i> New friend${fresh.length === 1 ? '' : 's'} this week: ${fresh.map(p => esc(nameOf(p))).join(', ')}. <a href="#progress/${esc(uid)}/friends" data-go="friends" class="pp-link">See ${esc(S.first)}'s friends</a></p>`;
    })
    .catch(e => console.warn('Friends', e.message));
}

/* ── Where each pack comes from (Dec 2026) ──────────────────
   Lobe Limpet pack, your own pack, one the student made, their
   flashcards, from their teacher, shared, or another parent's. */
async function loadPackKinds() {
  const p = S.profile, uid = S.uid;
  const classIds = new Set(Object.values(p.classPacks || {}).flat());
  const ids = new Set([...(p.packIds || []), ...(p.groupIds || []), ...classIds, ...(p.myPackId ? [p.myPackId] : []),
    ...(p.sessions || []).map(x => x && x.groupId).filter(Boolean)]);
  const [{ db }, fs] = await Promise.all([import('./firebase-config.js?v=20261229f'), import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js')]);
  const out = {};
  await Promise.all([...ids].map(async id => {
    const sn = await fs.getDoc(fs.doc(db, 'content', id)).catch(() => null);
    out[id] = packKind(id, sn && sn.exists() ? sn.data() : null, classIds);
  }));
  if (S && S.uid === uid) S.packs = out;
}
function packKind(id, d, classIds) {
  const first = S.first;
  if (id === S.profile.myPackId) return { k: 'cards', label: `${first}'s flashcards`, name: (d && d.name) || 'Flashcards' };
  if (!d) return null;
  if (d.visibility === 'official' || !d.ownerUid) return { k: 'official', label: 'Lobe Limpet pack', name: d.name || 'Pack' };
  if (d.visibility === 'library') return { k: 'library', label: 'Shared pack', name: d.name || 'Pack' };
  // Who made it comes first: a parent who is also a teacher has their own packs in a class too
  if (d.ownerUid === S.ctx.parentUid) return { k: 'mine', label: 'Your own pack', name: d.name || 'Pack' };
  if (d.ownerUid === S.uid) return { k: 'student', label: `Made by ${first}`, name: d.name || 'Pack' };
  const parents = [S.profile.parentUid, ...(S.profile.guardianIds || [])].filter(Boolean);
  if (parents.includes(d.ownerUid)) return { k: 'other', label: 'Made by another parent', name: d.name || 'Pack' };
  if (classIds.has(id)) return { k: 'teacher', label: 'From their teacher', name: d.name || 'Pack' };
  return { k: 'other', label: 'Shared with them', name: d.name || 'Pack' };
}
function packTagsHtml(ids) {
  const seen = new Set();
  return ids.map(id => S.packs[id]).filter(x => x && !seen.has(x.k) && seen.add(x.k))
    .map(x => `<span class="pp-ptag pp-ptag-${x.k}">${esc(x.label)}</span>`).join('');
}
function showPackKinds() {
  if (!S || !S.root) return;
  const p = S.profile;
  // Header: each pack with where it's from, and their flashcards
  const line = S.root.querySelector('#pp-packline');
  if (line) {
    const classIds = Object.values(p.classPacks || {}).flat();
    const ids = [...new Set([...(p.groupIds || (p.groupId ? [p.groupId] : [])), ...classIds])].filter(id => id !== p.myPackId && S.packs[id]);
    const year = p.schoolYear || S.child.schoolYear || '';
    const chips = ids.map(id => `<span class="pp-pchip">${esc(S.packs[id].name)} <span class="pp-ptag pp-ptag-${S.packs[id].k}">${esc(S.packs[id].label)}</span></span>`);
    if (p.myPackId && S.packs[p.myPackId]) chips.push(`<span class="pp-pchip"><span class="pp-ptag pp-ptag-cards">${esc(S.packs[p.myPackId].label)}</span></span>`);
    line.innerHTML = `${year ? `<span>${esc(year)} ·</span>` : ''}${chips.length ? `<span>Revision packs:</span>${chips.join('')}` : '<span>No revision packs yet</span>'}<button type="button" class="pp-edit" data-manage="packs">${chips.length ? 'Change' : 'Choose packs'}</button>`;
    line.classList.add('pp-packs');
  }
  // Overview table
  const tbl = S.root.querySelector('.pp-subjects');
  if (tbl) tbl.innerHTML = subjectsTableHtml();
  // Subjects and topics tab: a tag on each subject (stats.js rows carry their pack)
  const byName = {};
  (p.sessions || []).forEach(x => { if (x && x.groupId && x.subject) (byName[x.subject] = byName[x.subject] || new Set()).add(x.groupId); });
  S.root.querySelectorAll('#subjects details.subject-row').forEach(row => {
    const nameEl = row.querySelector('.subject-name');
    if (!nameEl || nameEl.querySelector('.pp-ptag')) return;
    const pid = row.querySelector('.tr-cov')?.dataset.p;
    const ids = pid ? [pid] : [...(byName[(nameEl.firstChild?.textContent || '').trim()] || [])];
    if (ids.length) nameEl.insertAdjacentHTML('beforeend', packTagsHtml(ids));
  });
}

/* ── Styles ────────────────────────────────────────────────── */
function addCss() {
  if (document.getElementById('pp-css')) return;
  const css = document.createElement('style'); css.id = 'pp-css';
  css.textContent = `
.pp { display: flex; flex-direction: column; gap: 20px; }
.pp-loading { padding: 40px 0; color: var(--color-text-muted); }
.pp-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; }
.pp-titles { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pp-back { font-size: .88rem; color: var(--color-text-muted); text-decoration: none; display: inline-flex; align-items: center; gap: 4px; width: fit-content; }
.pp-back:hover { color: var(--color-primary); }
.pp-back svg { width: 15px; height: 15px; }
.pp h1 { font-family: var(--font-heading); font-size: 1.9rem; font-weight: 800; margin: 2px 0 0; line-height: 1.15; }
.pp-sub { font-size: .9rem; color: var(--color-text-muted); }
.pp-login { font-size: .86rem; color: var(--color-text-muted); display: inline-flex; align-items: center; gap: 5px; }
.pp-login svg { width: 14px; height: 14px; }
.pp-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pp-actions .btn { padding: 9px 14px; font-size: .86rem; }
.pp-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; margin-bottom: -10px; }
.pp-switch-wrap { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; }
.pp-switch-l { font-size: .8rem; font-weight: 600; color: var(--color-text-muted); }
@media (max-width: 600px) { .pp-switch-wrap { width: 100%; } }
.pp-league-me td { background: color-mix(in srgb, var(--color-primary) 8%, transparent); }
.pp-league td:first-child, .pp-league th:first-child { width: 64px; }
.pp-newfriend { margin: 0 0 14px; padding: 10px 14px; border-radius: 12px; background: var(--color-surface); border: 1px solid var(--color-border); font-size: .88rem; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pp-newfriend svg { width: 16px; height: 16px; color: var(--color-primary); }
#pppanel-friends .pp-card { margin-bottom: 14px; }
.pp-fsee .pp-line { font-size: .86rem; color: var(--color-text-muted); }
.pp-switch { display: inline-flex; flex-wrap: wrap; max-width: 100%; gap: 3px; background: var(--color-surface-2); border-radius: 18px; padding: 3px; }
.pp-switch a { padding: 7px 13px; border-radius: 999px; font-size: .84rem; font-weight: 600; color: var(--color-text-muted); text-decoration: none; }
.pp-switch a.on { background: var(--color-surface); color: var(--color-text); box-shadow: var(--shadow-card); }
.pp-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--color-border); overflow-x: auto; scrollbar-width: none; }
.pp-tabs::-webkit-scrollbar { display: none; }
.pp-tabs button { background: none; border: 0; border-bottom: 3px solid transparent; padding: 11px 14px; font: 500 .95rem var(--font-ui); color: var(--color-text-muted); cursor: pointer; white-space: nowrap; }
.pp-tabs button:hover { color: var(--color-text); }
.pp-tabs button[aria-selected="true"] { color: var(--color-primary); border-bottom-color: var(--color-primary); font-weight: 700; }
.pp-tabs .pp-tab-settings { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
.pp-tabs .pp-tab-settings svg { width: 16px; height: 16px; }
.pp-tabs button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px 6px 0 0; }
.pp-panel { display: flex; flex-direction: column; gap: 18px; }
.pp-panel[hidden] { display: none; }
.pp-intro { color: var(--color-text-muted); font-size: .9rem; margin: 0; }
.pp-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 18px; display: flex; flex-direction: column; gap: 10px; min-width: 0; box-shadow: var(--shadow-card); }
.pp-card-k { font-size: .8rem; font-weight: 700; color: var(--color-text-muted); }
.pp-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.pp-col > * { min-width: 0; }
.pp-boost { border-left: 4px solid var(--color-primary); }
.pp-boost .pp-btns .btn { padding: 8px 14px; font-size: .86rem; }
.pp-boost .pp-card-k { color: var(--color-primary); }
.pp-boost .pp-card-h { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.pp-boost-h { font-family: var(--font-heading); font-weight: 800; font-size: 1.08rem; color: var(--color-text); }
.pp-boost-bar { height: 8px; border-radius: 4px; background: var(--color-surface-2); overflow: hidden; }
.pp-boost-bar i { display: block; height: 100%; background: var(--color-success, #0e9f6e); border-radius: 4px; }
.pp-boost .pp-btns { display: flex; flex-wrap: wrap; gap: 8px; }
.pp-boostline { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 12px 16px; margin: 0 0 16px; border: 1px solid var(--color-border); border-radius: var(--radius-card); background: var(--color-surface); font-size: .9rem; }
.pp-boostbtn { margin-left: 8px; font: 700 .74rem var(--font-ui); padding: 3px 10px; border-radius: 999px; border: 1px solid var(--color-primary); color: var(--color-primary); background: var(--color-surface); cursor: pointer; white-space: nowrap; }
.pp-boostbtn:hover { background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)); }
.pp-boostbtn.in { border-color: transparent; background: var(--color-surface-2); color: var(--color-text-muted); cursor: default; }
.pp-card-h { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.pp-card-h h2 { font-family: var(--font-heading); font-size: 1.05rem; margin: 0; }
.pp-grid { display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 14px; align-items: start; }
@media (max-width: 1180px) { .pp-grid { grid-template-columns: 1fr 1fr; } .pp-week { grid-column: 1 / -1; } }
@media (max-width: 680px) { .pp-grid { grid-template-columns: 1fr; } }
.pp-big { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 8px; }
.pp-big b { font-family: var(--font-heading); font-size: 2rem; font-weight: 800; line-height: 1.1; }
.pp-big span { font-size: .9rem; color: var(--color-text-muted); }
.pp-big .pp-total { margin-left: auto; font-weight: 700; color: var(--color-text); }
.pp-line { font-size: .88rem; line-height: 1.5; margin: 0; }
.pp-muted { color: var(--color-text-muted); }
.pp-link { font-size: .86rem; font-weight: 700; color: var(--color-primary); text-decoration: none; display: inline-flex; align-items: center; gap: 4px; width: fit-content; }
.pp-link svg { width: 14px; height: 14px; }
.pp-link:hover { text-decoration: underline; }
.pp-pill { display: inline-block; font-size: .74rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: var(--color-surface-2); color: var(--color-text-muted); margin-right: 4px; }
.pp-pill.good { background: color-mix(in srgb, var(--color-success) 14%, transparent); color: #0b7a55; }
.pp-status { font-size: .86rem; color: var(--color-text-muted); min-height: 1.3em; }
.pp-weeknav { display: flex; align-items: center; gap: 6px; }
.pp-weekname { display: flex; flex-direction: column; min-width: 120px; text-align: center; }
.pp-weekname b { font-size: .95rem; }
.pp-weekname small { font-size: .74rem; color: var(--color-text-muted); }
.pp-arrow { width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
.pp-arrow svg { width: 18px; height: 18px; }
.pp-arrow .pp-flip { transform: rotate(180deg); }
.pp-arrow:hover:not(:disabled) { border-color: var(--color-primary); color: var(--color-primary); }
.pp-arrow:disabled { opacity: .35; cursor: default; }
.pp-today { margin-left: auto; background: none; border: 0; color: var(--color-primary); font: 700 .82rem var(--font-ui); cursor: pointer; padding: 6px; }
.pp-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; align-items: end; margin-top: 4px; }
.pp-dcell { min-width: 0; display: flex; }
.pp-day { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; width: 100%; }
button.pp-day { background: none; border: 0; padding: 2px 0; margin: 0; font: inherit; color: inherit; cursor: pointer; border-radius: 8px; }
button.pp-day:hover .pp-dbar { box-shadow: inset 0 0 0 2px var(--color-border); }
button.pp-day:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.pp-day.on .pp-dbar, .pp-day.on:hover .pp-dbar { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.pp-day.on .pp-dname { color: var(--color-primary); font-weight: 700; }
.pp-dhint { font-size: .8rem; color: var(--color-text-muted); margin-top: 8px; }
.pp-dpanel { margin-top: 12px; border-top: 1px solid var(--color-border); padding-top: 10px; display: flex; flex-direction: column; gap: 6px; }
.pp-dhead { display: flex; align-items: baseline; gap: 10px; font-size: .9rem; margin-bottom: 2px; }
.pp-dhead span { color: var(--color-text-muted); font-size: .82rem; }
.pp-dhead .pp-edit { margin-left: auto; }
.pp-drow { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: var(--color-surface-2); border: 0; border-radius: 8px; padding: 8px 12px; font: inherit; color: inherit; }
button.pp-drow { cursor: pointer; }
button.pp-drow:hover { background: color-mix(in srgb, var(--color-primary) 6%, var(--color-surface-2)); }
.pp-dk { flex: none; width: 64px; font: 600 .7rem var(--font-ui); text-transform: uppercase; letter-spacing: .04em; color: var(--color-primary); }
.pp-dk.pp-dk-st { color: var(--color-text-muted); }
.pp-dw { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pp-dw b { font-size: .86rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-dw small { font-size: .76rem; color: var(--color-text-muted); }
.pp-drow .session-score { font-size: .95rem; white-space: nowrap; }
.pp-dtime { font-size: .84rem; font-weight: 600; white-space: nowrap; }
@media (max-width: 600px) { .pp-dk { width: auto; } .pp-drow { flex-wrap: wrap; } .pp-dw { flex-basis: 60%; } }
.pp-dval { font-size: .74rem; font-weight: 700; white-space: nowrap; min-height: 1.1em; }
.pp-day:not(.revised) .pp-dval { color: var(--color-text-muted); font-weight: 500; }
.pp-dbar { width: 100%; max-width: 44px; height: 84px; background: var(--color-surface-2); border-radius: 6px; display: flex; align-items: flex-end; overflow: hidden; }
.pp-dstack { width: 100%; display: flex; flex-direction: column; }
.pp-dstack i { display: block; min-height: 2px; }
.qz { background: var(--color-primary); } .st { background: #7fb3bd; }
.pp-legend i.qz, .pp-legend i.st { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
.pp-dname { font-size: .74rem; color: var(--color-text-muted); }
.pp-day.today .pp-dname { color: var(--color-primary); font-weight: 700; }
.pp-day.today .pp-dbar { box-shadow: inset 0 0 0 2px var(--color-primary-glow); }
.pp-day.future .pp-dbar { background: transparent; border: 1px dashed var(--color-border); }
.pp-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .76rem; color: var(--color-text-muted); }
.pp-legend .pp-cmp { margin-left: auto; }
.pp-spark { display: flex; align-items: flex-end; gap: 5px; height: 56px; }
.pp-sbar { flex: 1; background: color-mix(in srgb, var(--color-primary) 22%, transparent); border-radius: 3px 3px 0 0; }
.pp-sbar.now { background: var(--color-primary); }
.pp-sbar.none { background: var(--color-surface-2); }
.pp-sparkkey { display: flex; justify-content: space-between; font-size: .72rem; color: var(--color-text-muted); margin-top: -4px; }
.pp-chip { font-size: .76rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: var(--color-surface-2); color: var(--color-text-muted); }
.pp-chip.up { background: color-mix(in srgb, var(--color-success) 14%, transparent); color: #0b7a55; }
.pp-chip.down { background: rgba(217,119,6,.14); color: #9a4a06; }
.pp-up { color: #0b7a55; font-weight: 700; } .pp-down { color: #b45309; font-weight: 700; }
.pp-att { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.pp-att li { display: flex; gap: 10px; font-size: .88rem; line-height: 1.5; padding: 9px 0; border-bottom: 1px solid var(--color-border); }
.pp-att li:last-child { border-bottom: 0; padding-bottom: 0; }
.pp-att li:first-child { padding-top: 0; }
.pp-att li::before { content: ''; flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; background: #a8a29e; }
.pp-att li.hi::before { background: #d97706; }
.pp-next { background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface)); border: 1px solid color-mix(in srgb, var(--color-primary) 22%, transparent); border-radius: var(--radius-card); padding: 14px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.pp-next .pp-card-k { color: var(--color-primary); }
.pp-next p { margin: 3px 0 0; font-size: .98rem; }
.pp-next-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.pp-next-btns .btn { padding: 9px 14px; font-size: .86rem; }
.pp-row { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
.pp-subjects { flex: 999 1 520px; padding: 18px 0 4px; }
.pp-subjects .pp-card-h { padding: 0 18px; }
.pp-side { flex: 1 1 280px; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.pp-tablewrap { overflow-x: auto; }
.pp-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: .88rem; min-width: 520px; }
.pp-table th, .pp-table td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--color-border); white-space: nowrap; }
.pp-table thead th { font-size: .74rem; font-weight: 700; color: var(--color-text-muted); background: var(--color-surface-2); }
.pp-table tbody th { font-weight: 700; white-space: normal; }
.pp-subrow { cursor: pointer; }
.pp-panel details.subject-row, .pp-panel details.tr-topic { scroll-margin-top: 96px; }
.pp-subrow:hover th, .pp-subrow:hover td { background: color-mix(in srgb, var(--color-primary) 5%, transparent); }
.pp-sublink { color: var(--color-primary); text-decoration: none; }
.pp-subrow:hover .pp-sublink, .pp-sublink:focus-visible { text-decoration: underline; }
.pp-table tbody tr:last-child th, .pp-table tbody tr:last-child td { border-bottom: 0; }
.pp-exam { display: flex; flex-direction: column; gap: 6px; padding: 10px 0; border-top: 1px solid var(--color-border); }
.pp-card-h + .pp-exam { border-top: 0; padding-top: 0; }
.pp-exam-top { display: flex; justify-content: space-between; gap: 10px; font-size: .9rem; }
.pp-exam-top span { color: var(--color-text-muted); font-size: .82rem; white-space: nowrap; }
.pp-exam small { font-size: .78rem; color: var(--color-text-muted); }
.pp-exams { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 6px 18px; margin-bottom: 12px; }
.pp-exams .pp-exam:first-child { border-top: 0; }
.pp-cov { height: 6px; border-radius: 3px; background: var(--color-surface-2); overflow: hidden; }
.pp-cov i { display: block; height: 100%; background: var(--color-primary); border-radius: 3px; }
.pp-cov i.low { background: #d97706; }
.pp-small { align-self: flex-start; padding: 7px 12px !important; font-size: .82rem !important; }
.pp-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.pp-marked { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; margin-bottom: 18px; padding: 12px 16px; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface); font-size: .92rem; }
.pp-marked span { flex: 1 1 220px; }
.pp-empty { background: var(--color-surface); border: 1px dashed var(--color-border); border-radius: var(--radius-card); padding: 16px 18px; color: var(--color-text-muted); font-size: .88rem; line-height: 1.5; margin: 0 0 12px; }
.pp-edit { background: none; border: 0; padding: 2px 0; margin-left: 4px; font: 700 .82rem var(--font-ui); color: var(--color-primary); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.pp-edit:hover { color: var(--color-primary-dark); }
.pp-setting { font-size: .84rem; color: var(--color-text-muted); }
.pp-setting b { color: var(--color-text); }
.pp-ptag { display: inline-block; vertical-align: 2px; margin-left: 8px; padding: 1px 8px; border-radius: 999px; font: 600 .7rem var(--font-ui); white-space: nowrap; background: var(--color-surface-2); color: var(--color-text-muted); }
.pp-ptag-official { background: color-mix(in srgb, var(--color-primary) 12%, transparent); color: var(--color-primary); }
.pp-ptag-mine { background: rgba(217,119,6,.12); color: #9a4a06; }
.pp-ptag-student { background: rgba(124,58,237,.10); color: #6d28d9; }
.pp-ptag-cards { background: rgba(37,99,235,.10); color: #1d4ed8; }
.pp-ptag-teacher { background: rgba(14,159,110,.12); color: #0b7a55; }
.pp-packs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.pp-pchip { display: inline-flex; align-items: center; color: var(--color-text); font-size: .88rem; }
.pp-pchip .pp-ptag { margin-left: 6px; }
.pp-pchip > .pp-ptag:first-child { margin-left: 0; }
.pp-rgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
.pp-panel .st-section { margin-bottom: 8px; }
.pp-panel .goal-list { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
.pp-panel .badges-grid { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); }
.pp-sessions { max-height: none; }
.pp-sessions .session-row[hidden] { display: none; }
.pp-sessions .st-toggle { align-self: flex-start; }
.pp-qrow { cursor: pointer; transition: background .15s, box-shadow .15s; }
.pp-qrow:hover { background: color-mix(in srgb, var(--color-primary) 6%, var(--color-surface-2)); }
.pp-qrow:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.pp-qgo { margin-left: 10px; color: var(--color-text-muted); font-weight: 400; }
.pp-qover { position: fixed; inset: 0; z-index: 210; background: rgba(0,0,0,.45); display: flex; align-items: flex-start; justify-content: center; padding: 5vh 16px 16px; }
.pp-qbox { background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: var(--radius-card); width: 100%; max-width: 640px; max-height: 90vh; max-height: 90dvh; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.2); }
.pp-qhead { display: flex; align-items: flex-start; gap: 14px; padding: 18px 20px 14px; border-bottom: 1px solid var(--color-border); }
.pp-qhead > div:first-child { flex: 1; min-width: 0; }
.pp-qtitle { font: 700 1.05rem var(--font-ui); }
.pp-qmeta { font-size: .84rem; color: var(--color-text-muted); margin-top: 3px; }
.pp-qx { background: none; border: 0; color: var(--color-text-muted); cursor: pointer; padding: 2px; display: inline-flex; }
.pp-qx svg { width: 20px; height: 20px; }
.pp-qbody { overflow-y: auto; padding: 14px 20px 18px; }
.pp-qfilters { display: inline-flex; gap: 4px; padding: 3px; border-radius: 999px; background: var(--color-surface-2); margin-bottom: 12px; }
.pp-qfilters button { border: 0; background: none; border-radius: 999px; padding: 5px 12px; font: 600 .8rem var(--font-ui); color: var(--color-text-muted); cursor: pointer; }
.pp-qfilters button[aria-pressed="true"] { background: var(--color-surface); color: var(--color-text); box-shadow: 0 1px 3px rgba(0,0,0,.1); }
.pp-qlist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.pp-qlist[data-show="wrong"] .is-ok { display: none; }
.pp-q { display: flex; gap: 12px; padding: 12px 14px; border-radius: 10px; background: var(--color-surface-2); }
.pp-qmark { flex: none; width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: .8rem; }
.pp-qmark.ok { background: rgba(14,159,110,.14); color: #0b7a55; }
.pp-qmark.no { background: rgba(220,38,38,.12); color: #b91c1c; }
.pp-qtopic { font: 600 .72rem var(--font-ui); text-transform: uppercase; letter-spacing: .04em; color: var(--color-text-muted); margin-bottom: 2px; }
.pp-qq { font-weight: 600; line-height: 1.4; }
.pp-qgone { font-weight: 400; color: var(--color-text-muted); }
.pp-qa { font-size: .88rem; margin-top: 6px; line-height: 1.4; }
.pp-qa span { font: 600 .74rem var(--font-ui); color: var(--color-text-muted); margin-right: 4px; }
.pp-qright { color: #0b7a55; }
.pp-qpairs { margin: 6px 0 0; padding-left: 18px; font-size: .86rem; color: #0b7a55; }
.pp-qwhy { font-size: .85rem; color: var(--color-text-muted); margin-top: 6px; line-height: 1.45; }
.pp-qhint { font-size: .8rem; color: var(--color-text-muted); margin-top: 6px; }
.pp-qnote { font-size: .88rem; color: var(--color-text-muted); }
.pp-qnote.small { font-size: .8rem; margin-top: 12px; }
.pp-qacts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
@media (max-width: 600px) { .pp-qover { padding: 12px 8px; } .pp-qbox { max-height: calc(100dvh - 24px); } .pp-qhead { padding: 14px 14px 12px; } .pp-qbody { padding: 12px 14px 16px; } }
@media (max-width: 680px) {
  .pp h1 { font-size: 1.5rem; }
  .pp-actions { width: 100%; }
  .pp-actions .btn { flex: 1 1 auto; justify-content: center; }
  .pp-big b { font-size: 1.7rem; }
  .pp-dbar { height: 70px; }
  .pp-dval { font-size: .68rem; }
  .pp-next-btns { width: 100%; } .pp-next-btns .btn { flex: 1; justify-content: center; }
}
@media print { .pp-actions, .pp-tabs, .pp-next, .pp-back { display: none !important; } }
`;
  document.head.appendChild(css);
}
