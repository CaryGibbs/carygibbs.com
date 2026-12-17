// ============================================================
// LOBE LIMPET DEMO: the Sunday parent email, made in the browser.
// BUILT FILE: copied from workers/ai-proxy.js by tools/demo/build_email.py.
// Don't edit here: change the Worker, then run the script again.
// ============================================================
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const rolesOf = d => { const r = new Set(Array.isArray(d?.roles) ? d.roles : []); if (d?.role) r.add(d.role); return r; };
const EMAIL_FROM_DEFAULT = 'Lobe Limpet <hello@lobelimpet.com>';
const EMAIL_REPLY_TO = 'support@lobelimpet.com';
const LOGO_URL = 'https://lobelimpet.com/assets/images/brand/email-logo.png';   // transparent Lobey (no tile)
const escH = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const WEEKLY_CRON = '0 17,18 * * SUN';
const WORKER_URL = 'https://curly-recipe-8b84.clasp-hub-app.workers.dev';
const WEEKLY_FIELDS = ['name', 'email', 'role', 'roles', 'parentUid', 'guardianIds', 'sessions', 'study', 'streak',
  'lastRevisionDate', 'shields', 'srs', 'plan', 'planGoals', 'emailPrefs', 'createdAt', 'teacherIds', 'deleted', 'weeklyGoal', 'weeklyGoalMin',
  'betaTester', 'tier', 'plusUntil', 'plusFrom', 'examInsights', 'fixTests',
  // ageBand: news and beta updates go to student-only accounts only when it's '16+' (newsAgeOK)
  'ageBand'];

const dayAdd = (day, n) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dayGap = (a, b) => { const t = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((t(b) - t(a)) / 86400000); };
const dayLabel = (day, opts) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts }); };
const londonHour = (d = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }).format(d));
const fmtMins = mins => { const h = Math.floor(mins / 60), m = mins % 60; return h ? `${h}h${m ? ` ${String(m).padStart(2, '0')}m` : ''}` : `${m}m`; };
const listAnd = a => a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

// Everyone, with just the fields the summary needs

/* ── Weekly goal (same sums as hub/weekly.js: keep in step) ──
   Goal = days a week (default 3), from weeklyGoal.log entries
   { from: Monday, days, by, prev, at }, or a time a week when an entry has
   kind: 'time' and mins (all revision time counts: quizzes, reviews, learning). A week counts when the goal is
   hit; the weekly streak is weeks in a row that counted. Paused weeks
   (weeklyGoal.pauses [{ week: Monday, by, at }], holiday or illness) that
   weren't hit are skipped: they neither break nor add to the streak. */
// Starting goal: settings/weekly.log [{ from: Monday, days }] (Admin → Settings → Weekly goals)
let weeklyDefaults = null;
const weeklyDefaultFor = mon => { let t = 3; (weeklyDefaults || []).forEach(e => { if (e.from <= mon) t = Math.max(1, Math.min(7, Math.round(Number(e.days) || 3))); }); return t; };
const WEEKLY_DEFAULT = 3;
const mondayOfDay = day => { const [y, m, d] = day.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return dayAdd(day, -((wd + 6) % 7)); };
function weeklyFor(st, today) {
  const days = new Set();
  (st.sessions || []).forEach(s => { if (s && s.date) days.add(londonDay(new Date(s.date))); });
  Object.entries(st.study || {}).forEach(([day, subs]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Object.values(subs || {}).some(v => v > 0)) days.add(day); });
  if (st.lastRevisionDate) days.add(londonDay(new Date(st.lastRevisionDate)));
  const log = ((st.weeklyGoal && st.weeklyGoal.log) || []).filter(e => e && e.from && e.days).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : (a.at || 0) - (b.at || 0)));
  const clamp = n => Math.max(1, Math.min(7, Math.round(Number(n) || WEEKLY_DEFAULT)));
  const isTime = e => e && e.kind === 'time' && Number(e.mins) > 0;
  const clampMins = n => Math.max(15, Math.min(1200, Math.round(Number(n) || 120)));
  const goalFor = mon => { let g = { kind: 'days', days: weeklyDefaultFor(mon), mins: 0 }; log.forEach(e => { if (e.from <= mon) g = isTime(e) ? { kind: 'time', days: clamp(e.days), mins: clampMins(e.mins) } : { kind: 'days', days: clamp(e.days), mins: 0 }; }); return g; };
  const targetFor = mon => goalFor(mon).days;
  const countWeek = (mon, upto = '9999') => { let n = 0; for (let i = 0; i < 7; i++) { const d = dayAdd(mon, i); if (d <= upto && days.has(d)) n++; } return n; };
  // Minutes revised in a week (quizzes, reviews and learning), up to `upto`
  const minsWeek = (mon, upto = '9999') => {
    const end = dayAdd(mon, 6) < upto ? dayAdd(mon, 6) : upto;
    let secs = 0;
    (st.sessions || []).forEach(s => { if (!s || !s.date) return; const d = londonDay(new Date(s.date)); if (d >= mon && d <= end) secs += typeof s.secondsSpent === 'number' ? s.secondsSpent : (s.minutesSpent || 0) * 60; });
    Object.entries(st.study || {}).forEach(([d, subs]) => { if (d >= mon && d <= end) secs += Object.values(subs || {}).reduce((a, b) => a + (b > 0 ? b : 0), 0); });
    return Math.floor(secs / 60);
  };
  const hitWeek = (mon, upto) => { const g = goalFor(mon); return g.kind === 'time' ? minsWeek(mon, upto) >= g.mins : countWeek(mon, upto) >= g.days; };
  const monday = mondayOfDay(today);
  const goal = goalFor(monday);
  const target = goal.days, done = countWeek(monday, today), doneMins = goal.kind === 'time' ? minsWeek(monday, today) : 0;
  const met = goal.kind === 'time' ? doneMins >= goal.mins : done >= target;
  const first = [...days].sort()[0];
  const firstMon = first ? mondayOfDay(first) : monday;
  const pauseList = ((st.weeklyGoal && st.weeklyGoal.pauses) || []).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.week || ''));
  const paused = new Set(pauseList.map(e => e.week));
  let weekStreak = 0;
  for (let m = dayAdd(monday, -7); m >= firstMon; m = dayAdd(m, -7)) {
    if (hitWeek(m)) { weekStreak++; continue; }
    if (paused.has(m)) continue;
    break;
  }
  if (met) weekStreak++;
  const pausedNow = paused.has(monday) && !met;
  const daysLeft = dayGap(today, dayAdd(monday, 6)) + 1;
  // The student's own change in the last 7 days (their parent hears about it)
  const DAYMS = 86400000;
  const ch = log.filter(e => e.by === 'student' && e.at && Date.now() - Number(e.at) <= 7 * DAYMS).sort((a, b) => a.at - b.at).pop() || null;
  const change = ch ? { days: clamp(ch.days), prev: ch.prev ? clamp(ch.prev) : null, from: ch.from, startsThisWeek: ch.from <= monday,
    mins: isTime(ch) ? clampMins(ch.mins) : 0, prevMins: ch.prevKind === 'time' ? clampMins(ch.prevMins) : 0 } : null;
  // The student's own pauses in the last 7 days (this week, last week or ahead)
  const pauses = pauseList.filter(e => e.by === 'student' && e.at && Date.now() - Number(e.at) <= 7 * DAYMS && e.week >= dayAdd(monday, -7)).map(e => e.week).sort();
  return { kind: goal.kind, mins: goal.mins, doneMins, target, done, met, needed: pausedNow || goal.kind === 'time' ? 0 : Math.max(0, target - done), daysLeft, revisedToday: days.has(today), weekStreak, change, paused: pausedNow, pauses };
}
const pauseText = (name, weeks, today) => {
  const mon = mondayOfDay(today);
  const label = w => w === mon ? 'this week' : w === dayAdd(mon, -7) ? 'last week' : w === dayAdd(mon, 7) ? 'next week' : `the week of ${dayLabel(w, { day: 'numeric', month: 'long' })}`;
  return `${name} paused their weekly goal for ${listAnd(weeks.map(label))} (holiday or illness). A paused week doesn't break their weekly streak.`;
};
const goalWords = (days, mins) => mins ? `${fmtMins(mins)} a week` : `${days} day${days === 1 ? '' : 's'} a week`;
const goalChangeText = (name, c) => `${name} changed their weekly goal ${c.prev || c.prevMins ? `from ${goalWords(c.prev, c.prevMins)} ` : ''}to ${goalWords(c.days, c.mins)}${c.startsThisWeek ? '' : `, starting ${dayLabel(c.from, { weekday: 'long', day: 'numeric', month: 'long' })}`}.`;

// One student's week, ending on `today` (a London day)
function studentWeek(st, today) {
  const start = dayAdd(today, -6), prevStart = dayAdd(today, -13);
  const inRange = (day, a, b) => day >= a && day <= b;
  const sessions = (st.sessions || []).filter(s => s && s.date).map(s => ({ ...s, day: londonDay(new Date(s.date)) }));
  const secsOf = s => typeof s.secondsSpent === 'number' ? s.secondsSpent : (s.minutesSpent || 0) * 60;
  const study = st.study || {};
  const secsBetween = (a, b) => {
    let t = 0;
    Object.entries(study).forEach(([day, subs]) => { if (inRange(day, a, b)) Object.values(subs || {}).forEach(v => { t += Number(v) || 0; }); });
    sessions.forEach(s => { if (inRange(s.day, a, b)) t += secsOf(s); });
    return t;
  };
  const mins = Math.round(secsBetween(start, today) / 60);
  const prevMins = Math.round(secsBetween(prevStart, dayAdd(start, -1)) / 60);
  const days = new Set();
  Object.entries(study).forEach(([day, subs]) => { if (inRange(day, start, today) && Object.values(subs || {}).some(v => v > 0)) days.add(day); });
  sessions.forEach(s => { if (inRange(s.day, start, today)) days.add(s.day); });
  const week = sessions.filter(s => inRange(s.day, start, today));
  const quizzes = week.filter(s => !s.review);
  const reviews = week.filter(s => s.review).length;
  const avg = quizzes.length ? Math.round(quizzes.reduce((a, s) => a + (Number(s.pct) || 0), 0) / quizzes.length) : null;
  // Topics this week: average score per topic
  const byTopic = {};
  quizzes.forEach(s => {
    const name = String(s.topic || s.subject || '').trim(); if (!name) return;
    (byTopic[name] = byTopic[name] || []).push(Number(s.pct) || 0);
  });
  const topics = Object.entries(byTopic).map(([name, a]) => ({ name, pct: Math.round(a.reduce((x, y) => x + y, 0) / a.length) }));
  const good = topics.filter(t => t.pct >= 80).sort((a, b) => b.pct - a.pct).slice(0, 2);
  const weak = topics.filter(t => t.pct < 65).sort((a, b) => a.pct - b.pct).slice(0, 2);
  // Streak (as the app shows it: only if they revised recently enough)
  const cover = Math.min(Number(st.shields) || 0, 2);
  const lastRev = st.lastRevisionDate ? londonDay(new Date(st.lastRevisionDate)) : null;
  const streak = lastRev && dayGap(lastRev, today) <= 1 + cover ? (Number(st.streak) || 0) : 0;
  const waiting = Object.values(st.srs || {}).filter(e => e && e.d && e.d <= today).length;
  // Last time they revised at all
  const allDays = [...Object.keys(study).filter(d => Object.values(study[d] || {}).some(v => v > 0)), ...sessions.map(s => s.day)].sort();
  const lastDay = allDays.length ? allDays[allDays.length - 1] : null;
  const lastSession = sessions.filter(s => s.day === lastDay).pop();
  // Plan: next exam within 60 days, and daily goals hit this week
  const exams = (st.plan?.exams || []).filter(e => e && e.start && (e.end || e.start) >= today).sort((a, b) => (a.start < b.start ? -1 : 1));
  const exam = exams[0] && dayGap(today, exams[0].start) <= 60 ? exams[0] : null;
  const goals = st.plan && typeof st.plan === 'object' ? Object.keys(st.planGoals || {}).filter(d => inRange(d, start, today)).length : null;
  const goal = weeklyFor(st, today);
  // Marked test papers (examInsights): ones added this week, and ones whose
  // areas to work on are still in focus, with how often they've been practised
  const nowMs = Date.now(), weekAgo = nowMs - 7 * 86400000;
  const diveKeys = st.fixTests && !st.fixTests.stoppedAt && Array.isArray(st.fixTests.keys) ? new Set(st.fixTests.keys) : new Set();
  const inDive = i => Object.entries(st.examInsights || {}).some(([k, v]) => v === i && diveKeys.has(k));
  const papers = Object.values(st.examInsights || {}).filter(i => i && typeof i === 'object' && (Number(i.at) > weekAgo || Number(i.focusUntil) > nowMs || inDive(i)))
    .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).slice(0, 2).map(i => {
      // Areas to work on, or if there are none, the topics "getting there" (as the app focuses on)
      const workOn = (Array.isArray(i.focus) ? i.focus : []).filter(t => t && t.id);
      const focusList = workOn.length ? workOn : (Array.isArray(i.getting) ? i.getting : []).filter(t => t && t.id);
      const ids = new Set(focusList.map(t => t.id));
      const practised = ids.size ? sessions.filter(x => x.date > Number(i.at) && x.subjectId === i.subjectId
        && ((x.topicId && ids.has(x.topicId)) || (Array.isArray(x.tids) && x.tids.some(t => ids.has(t))))).length : 0;
      const ex = (st.plan?.exams || []).find(e => e && ((i.examId && e.id === i.examId) || (!i.examId && e.name === i.exam)));
      const names = l => (Array.isArray(l) ? l : []).map(t => String(t?.name || '')).filter(Boolean);
      return { exam: String(i.exam || 'A test'), subject: String(i.subject || ''), isNew: Number(i.at) > weekAgo,
        result: String(ex?.result || (Number(i.of) > 0 ? `${i.got}/${i.of}` : '')), strengths: names(i.strengths).slice(0, 3),
        focus: names(workOn.length ? i.focus : focusList).slice(0, 3), focusLabel: workOn.length ? 'To work on' : 'Getting there',
        inFocus: (Number(i.focusUntil) > nowMs || inDive(i)) && focusList.length > 0, practised, tip: String(i.tip || '') };
    });
  const fix = deepDiveFor(st, sessions);
  return { mins, prevMins, days: days.size, quizzes: quizzes.length, reviews, avg, good, weak, topics, streak, waiting, goal, papers, fix,
    lastDay, lastSubject: lastSession?.subject || '', exam, goals, recent: !!lastDay && dayGap(lastDay, today) <= 28 };
}

/* ── Topic coverage for the Sunday email ──
   For each subject quizzed in the last 4 weeks: topics that haven't been
   quizzed in the last 3 weeks (same rule as the app, hub/coverage.js).
   Older quizzes count: each session's questions → topic via srs.<id>.t.
   Leaves out Plus only topics they've never had and topics with no
   questions. Adds w.gaps = [{ subject, names, more, never }] (max 2 subjects). */
const COVER_STALE_DAYS = 21;

// Fix my tests (hub/fix-tests.js): a deep dive on the weak topics from chosen
// marked papers. A topic is fixed when a quiz on it at least 3 days after the
// first one since the paper scores 70% or more. null when there's no deep dive.
function deepDiveFor(st, sessions) {
  const f = st.fixTests;
  const picks = f && Array.isArray(f.picks) ? f.picks.filter(x => x && x.id && x.subjectId) : [];
  if (!f || f.stoppedAt || !((Array.isArray(f.keys) && f.keys.length) || f.allTests || picks.length)) return null;
  const map = new Map();
  // The tests in it: the ticked ones, or every marked test from the last 120 days (allTests)
  const keys = new Set(Array.isArray(f.keys) ? f.keys : []);
  if (f.allTests) Object.entries(st.examInsights || {}).forEach(([k, i]) => { if (i && typeof i === 'object' && Number(i.at) >= Date.now() - 120 * 86400000) keys.add(k); });
  keys.forEach(k => {
    const i = st.examInsights?.[k]; if (!i || typeof i !== 'object' || !i.subjectId) return;
    [...(Array.isArray(i.focus) ? i.focus : []), ...(Array.isArray(i.getting) ? i.getting : [])].forEach(t => {
      if (!t || !t.id) return;
      const key = `${i.subjectId}~${t.id}`;
      const o = map.get(key) || { subjectId: i.subjectId, id: t.id, name: String(t.name || 'Topic'), since: 0 };
      o.since = Math.max(o.since, Number(i.at) || 0); map.set(key, o);
    });
  });
  // Topics picked for the boost (weakest from quizzes, chosen topics and subjects): quizzes count from when they were picked
  picks.forEach(x => {
    const key = `${x.subjectId}~${x.id}`;
    if (!map.has(key)) map.set(key, { subjectId: x.subjectId, id: x.id, name: String(x.name || 'Topic'), since: Number(x.at) || 0 });
  });
  const list = [...map.values()].map(o => {
    const qs = sessions.filter(x => x.date > o.since && !x.review && x.subjectId === o.subjectId && (x.topicId === o.id || (Array.isArray(x.tids) && x.tids.includes(o.id)))).sort((a, b) => a.date - b.date);
    const first = qs[0];
    const fixed = !!first && qs.some(x => x.date >= first.date + 3 * 86400000 && (Number(x.pct) || 0) >= 70);
    return { name: o.name, fixed, started: !!first };
  });
  if (!list.length) return null;
  return { total: list.length, fixed: list.filter(t => t.fixed).length, left: list.filter(t => !t.fixed).map(t => t.name).slice(0, 3),
    until: typeof f.until === 'string' ? f.until : '' };
}
function fixLine(fx, html) {
  const e = html ? escH : (x => x);
  const body = fx.fixed === fx.total ? `all ${fx.total} topics boosted. Well done!`
    : `${fx.fixed} of ${fx.total} topics boosted${fx.until ? `, aiming to finish by ${dayLabel(fx.until, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}. Still to do: ${e(fx.left.join(', '))}${fx.total - fx.fixed > fx.left.length ? ' and more' : ''}.`;
  return html ? `<strong style="color:#123a4a;">Boosting weaker areas:</strong> ${body}` : `Boosting weaker areas: ${body}`;
}

// One line about a marked test paper: its result, what went well, what to work on and practice since
function paperLine(p, first, html) {
  const e = html ? escH : (x => x);
  const head = `${p.isNew ? 'New test result' : 'Working on'}${p.subject ? ` (${e(p.subject)})` : ''}:`;
  const parts = [`${e(p.exam)}${p.result ? `, ${e(p.result)}` : ''}.`];
  if (p.strengths.length && p.isNew) parts.push(`Went well: ${e(p.strengths.join(', '))}.`);
  if (p.focus.length) parts.push(`${p.focusLabel || 'To work on'}: ${e(p.focus.join(', '))}.`);
  if (p.inFocus) parts.push(p.practised ? `${e(first)} has practised these ${p.practised === 1 ? 'once' : `${p.practised} times`} since.` : `Not practised yet: it's in Boost weaker areas on ${e(first)}'s Tests tab.`);
  return html ? `<strong style="color:#123a4a;">${head}</strong> ${parts.join(' ')}` : `${head} ${parts.join(' ')}`;
}

function studentCard(st, w, today) {
  const first = escH(firstName(st.name) || 'Your student');
  const verdict = w.days >= 4 || w.mins >= 90 ? ['A strong week', '#1d7a4f'] : w.days >= 2 ? ['A steady week', '#123a4a'] : w.days === 1 ? ['A quiet week', '#8a6d1f'] : ['No revision this week', '#8a6d1f'];
  const diff = w.mins - w.prevMins;
  const change = w.prevMins || w.mins ? (diff > 0 ? `<span style="color:#1d7a4f;">▲ ${fmtMins(diff)}</span>` : diff < 0 ? `<span style="color:#b4502f;">▼ ${fmtMins(-diff)}</span>` : 'same as last week') : '&nbsp;';
  const tile = (val, label, colour = '#123a4a') => `<td width="25%" align="center" style="background:#fff;border-radius:10px;padding:10px 4px;"><div style="font-size:20px;font-weight:800;color:${colour};">${val}</div><div style="font-size:12px;color:#5d7c89;">${label}</div></td>`;
  const g = w.goal;
  const fourth = g.paused
    ? tile('Paused', `weekly goal<br>${g.weekStreak ? `${g.weekStreak}-week streak safe` : 'this week'}`, '#123a4a')
    : tile(g.kind === 'time' ? `${fmtMins(g.doneMins)} of ${fmtMins(g.mins)}` : `${Math.min(g.done, g.target)} of ${g.target}`, `weekly goal<br>${g.met ? (g.weekStreak >= 2 ? `✓ ${g.weekStreak} weeks running` : '✓ hit') : g.weekStreak ? `${g.weekStreak}-week streak` : '&nbsp;'}`, g.met ? '#1d7a4f' : '#123a4a');
  const lines = [];
  if (g.change) lines.push(`<strong style="color:#123a4a;">Weekly goal:</strong> ${escH(goalChangeText(firstName(st.name) || 'Your student', g.change))}`);
  if (g.pauses && g.pauses.length) lines.push(`<strong style="color:#123a4a;">Weekly goal:</strong> ${escH(pauseText(firstName(st.name) || 'Your student', g.pauses, today))}`);
  if (w.good.length) lines.push(`<strong style="color:#1d7a4f;">Going well:</strong> ${w.good.map(t => `${escH(t.name)} (${t.pct}%)`).join(', ')}`);
  if (w.weak.length) lines.push(`<strong style="color:#b4502f;">Worth another look:</strong> ${w.weak.map(t => `${escH(t.name)} (${t.pct}%)`).join(', ')}`);
  (w.gaps || []).forEach(g => lines.push(`<strong style="color:#8a6d1f;">Not quizzed in 3 weeks or more (${escH(g.subject)}):</strong> ${escH(g.names.join(', '))}${g.more ? ` and ${g.more} more` : ''}.`));
  (w.papers || []).forEach(p => lines.push(paperLine(p, firstName(st.name) || 'Your student', true)));
  if (w.fix) lines.push(fixLine(w.fix, true));
  const plan = [];
  if (w.exam) { const n = dayGap(today, w.exam.start); plan.push(n <= 0 ? `${escH(w.exam.name || 'Exams')} now` : n === 1 ? `${escH(w.exam.name || 'Exams')} tomorrow` : `${escH(w.exam.name || 'Exams')} in ${n} days`); }
  if (w.goals !== null && w.days) plan.push(`Daily goal hit on ${w.goals} of 7 days`);
  if (plan.length) lines.push(`<strong style="color:#123a4a;">Plan:</strong> ${plan.join('. ')}.`);
  if (w.days <= 1 && w.lastDay) lines.push(`<strong style="color:#123a4a;">Last revised:</strong> ${dayGap(w.lastDay, today) < 7 ? dayLabel(w.lastDay, { weekday: 'long' }) : dayLabel(w.lastDay, { day: 'numeric', month: 'long' })}${w.lastSubject ? `, ${escH(w.lastSubject)}` : ''}.`);
  let tip;
  if (w.days >= 2 && w.weak.length) tip = `<strong>Try this:</strong> ask ${first} to explain ${escH(w.weak[0].name)} to you. Teaching something is one of the best ways to make it stick.`;
  else if (w.days >= 4) tip = `<strong>Try this:</strong> a good week to say well done. Noticing the effort keeps it going.`;
  else if (w.waiting) tip = `Busy weeks happen. A 10-minute review would clear ${w.waiting > 15 ? 'some' : 'most'} of what's waiting and get things moving again.`;
  else if (w.days <= 1) tip = `Busy weeks happen. A short quiz early in the week is an easy way to get going again.`;
  // Quiet week: a one-tap way to send an encouraging message (opens Send a nudge)
  if (w.days <= 1 && st.id) tip = `${tip ? `${tip}<br>` : ''}<a href="https://lobelimpet.com/parent.html?nudge=${encodeURIComponent(st.id)}" style="color:#b4502f;font-weight:700;text-decoration:underline;">Send ${first} a nudge</a>`;
  return `<tr><td style="padding:0 20px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6fafb;border:1px solid #e3ecee;border-radius:14px;">
<tr><td style="padding:18px 18px 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td style="font-size:20px;font-weight:800;color:#123a4a;">${first}</td>
  <td align="right" style="font-size:14px;font-weight:700;color:${verdict[1]};">${verdict[0]}</td></tr></table></td></tr>
<tr><td style="padding:6px 12px 2px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="6"><tr>
  ${tile(fmtMins(w.mins), `revising<br>${change}`)}${tile(`${w.days} of 7`, 'days<br>&nbsp;')}${tile(String(w.quizzes), `quiz${w.quizzes === 1 ? '' : 'zes'}<br>${w.avg !== null ? `${w.avg}% average` : '&nbsp;'}`)}${fourth}
</tr></table></td></tr>
${lines.length ? `<tr><td style="padding:10px 18px ${tip ? 4 : 14}px;font-size:15px;line-height:1.55;">${lines.map(l => `<p style="margin:0 0 8px;">${l}</p>`).join('')}</td></tr>` : ''}
${tip ? `<tr><td style="padding:${lines.length ? 0 : 10}px 18px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff3ee;border-radius:10px;"><tr><td style="padding:12px 14px;font-size:14px;line-height:1.5;color:#7a3a22;">${tip}</td></tr></table></td></tr>` : ''}
</table></td></tr>`;
}
function studentText(st, w, today) {
  const out = [`${firstName(st.name) || 'Your student'}: ${fmtMins(w.mins)} revising on ${w.days} of 7 days, ${w.quizzes} quiz${w.quizzes === 1 ? '' : 'zes'}${w.avg !== null ? ` (${w.avg}% average)` : ''}, weekly goal ${w.goal.paused ? 'paused' : (w.goal.kind === 'time' ? `${fmtMins(w.goal.doneMins)} of ${fmtMins(w.goal.mins)}` : `${Math.min(w.goal.done, w.goal.target)} of ${w.goal.target} days`)}${w.goal.met ? ' (hit)' : ''}${w.goal.weekStreak >= 2 ? `, ${w.goal.weekStreak} weeks in a row` : ''}${w.waiting ? `, ${w.waiting} reviews waiting` : ''}.`];
  if (w.goal.change) out.push(goalChangeText(firstName(st.name) || 'Your student', w.goal.change));
  if (w.goal.pauses && w.goal.pauses.length) out.push(pauseText(firstName(st.name) || 'Your student', w.goal.pauses, today));
  if (w.good.length) out.push(`Going well: ${w.good.map(t => `${t.name} (${t.pct}%)`).join(', ')}`);
  if (w.weak.length) out.push(`Worth another look: ${w.weak.map(t => `${t.name} (${t.pct}%)`).join(', ')}`);
  (w.gaps || []).forEach(g => out.push(`Not quizzed in 3 weeks or more (${g.subject}): ${g.names.join(', ')}${g.more ? ` and ${g.more} more` : ''}.`));
  (w.papers || []).forEach(p => out.push(paperLine(p, firstName(st.name) || 'Your student', false)));
  if (w.fix) out.push(fixLine(w.fix, false));
  return out.join('\n');
}

async function unsubToken(env, uid, kind = 'weekly') {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${sa.private_key_id || ''}:${sa.private_key}:weekly`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${uid}:${kind}`)));
  return [...sig].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function weeklyEmail(env, parent, students, today) {
  const site = 'https://lobelimpet.com';
  const start = dayAdd(today, -6);
  const sameMonth = start.slice(0, 7) === today.slice(0, 7);
  const range = `${dayLabel(start, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} to ${dayLabel(today, { day: 'numeric', month: 'long' })}`;
  const firsts = students.map(s => firstName(s.st.name) || 'your student');
  const who = listAnd(firsts);
  const q = `u=${encodeURIComponent(parent.id)}&k=${await unsubToken(env, parent.id)}`;
  const unsub = `${site}/unsubscribe.html?${q}`;              // the link people click
  const oneClick = `${WORKER_URL}/email/unsubscribe?${q}`;    // what mail apps call directly
  const hi = firstName(parent.name) ? `Hi ${escH(firstName(parent.name))}, here's` : `Here's`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your week in revision</title></head>
<body style="margin:0;padding:0;background:#eef5f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef5f6;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f3440;">
<tr><td style="padding:28px 28px 4px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
  <td style="padding-right:10px;"><img src="${LOGO_URL}" width="40" height="40" alt="" style="display:block;"></td>
  <td style="font-size:22px;font-weight:800;color:#123a4a;">lobe <span style="color:#e8603e;">limpet</span></td></tr></table></td></tr>
<tr><td style="padding:14px 28px 0;">
  <p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5d7c89;">Week of ${escH(range)}</p>
  <h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#123a4a;">Your week in revision</h1>
  <p style="margin:0 0 18px;font-size:16px;line-height:1.55;">${hi} how ${escH(who)} got on this week.</p>
</td></tr>
${students.map(s => studentCard(s.st, s.w, today)).join('\n')}
<tr><td style="padding:4px 28px 8px;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;"><tr><td style="background:#123a4a;border-radius:10px;">
    <a href="${site}/parent.html${students.length === 1 && students[0].st.id ? `#progress/${encodeURIComponent(students[0].st.id)}` : '#students'}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">${students.length === 1 ? `See ${escH(firstName(students[0].st.name) || 'their')}'s page` : 'See full progress'}</a></td></tr></table>
  <p style="margin:0 0 16px;font-size:15px;line-height:1.55;">The Lobe Limpet team</p>
</td></tr>
<tr><td style="padding:8px 28px 26px;border-top:1px solid #e3ecee;">
  <p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#5d7c89;">You get this every Sunday because you look after ${escH(who)} on Lobe Limpet. <a href="${unsub}" style="color:#5d7c89;">Turn off these emails</a>, or change it any time in Account settings.</p>
</td></tr></table>
<p style="margin:14px 0 0;font-size:12px;color:#7d97a1;font-family:Arial,sans-serif;">Lobe Limpet · Knowledge that sticks.</p>
</td></tr></table></body></html>`;
  const text = [`Your week in revision (${range})`, `${firstName(parent.name) ? `Hi ${firstName(parent.name)}, here's` : `Here's`} how ${who} got on this week.`,
    ...students.map(s => studentText(s.st, s.w, today)), `See full progress: ${site}/parent.html${students.length === 1 && students[0].st.id ? `#progress/${encodeURIComponent(students[0].st.id)}` : '#students'}`, 'The Lobe Limpet team',
    `Turn off these emails: ${unsub}`].join('\n\n');
  let subject = `${firsts.length > 3 ? 'Your students' : who}'s week on Lobe Limpet`.replace(/s's week/, "s' week");
  subject = subject[0].toUpperCase() + subject.slice(1);
  return { from: env.EMAIL_FROM || EMAIL_FROM_DEFAULT, to: [parent.email], reply_to: EMAIL_REPLY_TO, subject, html, text,
    headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    tags: [{ name: 'kind', value: 'weekly' }] };
}

export { studentWeek, weeklyEmail };
