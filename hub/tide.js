// ═══════════════════════════════════════════════════════════
// TIDE TASKS (FB-16 step 2, Dec 2026): three small tasks a day inside
// Today's plan, picked towards what the student does least (written
// answers, weak topics, mixing question types, reviews). A bonus, never
// a requirement: missing a day costs nothing.
//   10 pearls a task, 15 more for all three ("Full tide").
// Progress is worked out from what the app already records (today's quiz
// sessions and study time), so nothing else needs to report in.
// The day's three are fixed the first time Home opens that day.
//
// Also keeps the weekly league points that friend leagues will use
// (weekPoints): effort, accuracy and improvement, capped each day so
// piling on easy quizzes doesn't win.
//
// Saved on users/{uid}:
//   tide        { day, ids, target, done, full }   today's three
//   tideLog     { 'yyyy-mm-dd': tasks done }        last 3 weeks
//   tidePearls  total pearls from Tide Tasks (rules: grows by 45 at most a write)
//   tideFull    number of Full tides (badges)
//   league      { week: Monday 'yyyy-mm-dd', pts, at }, leaguePrev (last week's)
// No imports, so it can be tested on its own.
// ═══════════════════════════════════════════════════════════

export const TIDE_PEARLS = 10;
export const FULL_TIDE_BONUS = 15;
export const LEAGUE_DAY_CAP = 150;

export function isoDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function mondayOf(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return isoDay(x);
}
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = (page, params) => `${page}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''))}`;
const real = s => s && !s.diag;                                   // diagnostics don't count
const quizOnly = s => real(s) && !s.review && !s.timedPaper;      // an ordinary quiz
const secsOf = s => s.secondsSpent || (s.minutesSpent || 0) * 60;

// Today's sessions, earlier sessions, and the best score on each topic before today
function split(profile, day) {
  const all = (profile.sessions || []).filter(s => s && s.date).sort((a, b) => a.date - b.date);
  const today = all.filter(s => isoDay(new Date(s.date)) === day);
  const before = all.filter(s => isoDay(new Date(s.date)) < day);
  const best = {};
  before.filter(quizOnly).forEach(s => { if (s.topicId) best[s.topicId] = Math.max(best[s.topicId] ?? -1, s.pct || 0); });
  return { all, today, before, best };
}
function minutesToday(profile, today, day) {
  const study = Object.values(profile.study?.[day] || {}).reduce((a, v) => a + (v || 0), 0);
  return Math.floor((today.reduce((a, s) => a + secsOf(s), 0) + study) / 60);
}

/* The tasks. have/need for the progress, href when there's an obvious place to go. */
const TASKS = {
  written:  { emoji: '✍️', title: 'Try a written answer', sub: 'A quiz with at least one write-your-own answer', need: 1,
              have: c => c.today.filter(quizOnly).some(s => (s.types || []).includes('short')) ? 1 : 0 },
  weak:     { emoji: '💪', title: t => `Score 70%+ on ${t?.name || 'a tricky topic'}`, sub: 'A topic that hasn\'t gone well yet', need: 1,
              have: (c, t) => c.today.filter(quizOnly).some(s => s.topicId === t?.topicId && (s.pct || 0) >= 70) ? 1 : 0,
              href: t => t ? url('quiz.html', { groupId: t.groupId, subjectId: t.subjectId, subjectName: t.subject, topicId: t.topicId, topicName: t.name }) : '' },
  review:   { emoji: '🔁', title: 'Do today\'s reviews', sub: 'Questions back at just the right time', need: 1,
              have: c => c.today.some(s => s.review) ? 1 : 0 },
  mix:      { emoji: '🎲', title: 'Use 3 question types in one quiz', sub: 'Pick a mix when you start a quiz', need: 1,
              have: c => c.today.filter(quizOnly).some(s => (s.types || []).length >= 3) ? 1 : 0 },
  minutes:  { emoji: '⏱️', title: 'Revise for 15 minutes', sub: 'Quizzes, reviews and learning all count', need: 15,
              have: c => Math.min(15, c.mins) },
  score80:  { emoji: '⭐', title: 'Score 80% or more in a quiz', sub: 'Any topic you like', need: 1,
              have: c => c.today.filter(quizOnly).some(s => (s.pct || 0) >= 80) ? 1 : 0 },
  twoQuiz:  { emoji: '✌️', title: 'Finish 2 quizzes', sub: 'Short ones count', need: 2,
              have: c => Math.min(2, c.today.filter(quizOnly).length) },
  newTopic: { emoji: '🧭', title: 'Quiz a topic you haven\'t tried', sub: 'Something new from your subjects', need: 1,
              have: c => c.today.filter(quizOnly).some(s => s.topicId && !(s.topicId in c.best) && !c.before.some(b => (b.tids || []).includes(s.topicId))) ? 1 : 0 },
  improve:  { emoji: '📈', title: 'Beat your best on a topic', sub: 'Go back to one you\'ve done before', need: 1,
              have: c => c.today.filter(quizOnly).some(s => s.topicId && s.topicId in c.best && (s.pct || 0) > c.best[s.topicId] && c.best[s.topicId] < 100) ? 1 : 0 },
};
const EASY = ['minutes', 'score80', 'twoQuiz'];

// A topic that hasn't gone well: lowest best score under 60%, from earlier quizzes
function weakTopic(c) {
  let pick = null;
  c.before.filter(quizOnly).forEach(s => {
    if (!s.topicId || !s.subjectId || !s.groupId) return;
    const b = c.best[s.topicId];
    if (b < 60 && (!pick || b < pick.best)) pick = { topicId: s.topicId, name: s.topic, subjectId: s.subjectId, subject: s.subject, groupId: s.groupId, best: b };
  });
  if (pick) delete pick.best;
  return pick;
}

// Seeded so the same student gets the same three all day
function seeded(str) {
  let h = 2166136261;
  for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
function choose(profile, c, { uid, due }) {
  const recent = c.before.filter(quizOnly).slice(-20);
  const share = f => recent.length ? recent.filter(f).length / recent.length : 0;
  const target = weakTopic(c);
  const weights = {
    written: share(s => (s.types || []).includes('short')) < 0.3 ? 3 : 1,
    weak: target ? 3 : 0,
    review: due > 0 ? 3 : 0,
    mix: share(s => (s.types || []).length >= 3) < 0.3 ? 2 : 1,
    minutes: 2, score80: 1, twoQuiz: 1,
    newTopic: recent.length ? 1 : 0,
    improve: Object.keys(c.best).length ? 1 : 0,
  };
  const rnd = seeded(`${uid}|${c.day}`);
  const pool = Object.keys(weights).filter(k => weights[k] > 0);
  const ids = [];
  while (ids.length < 3 && pool.length) {
    const total = pool.reduce((a, k) => a + weights[k], 0);
    let r = rnd() * total, i = 0;
    while (r >= weights[pool[i]] && i < pool.length - 1) { r -= weights[pool[i]]; i++; }
    ids.push(pool.splice(i, 1)[0]);
  }
  // Always one easy one, so a short day can still fill the tide
  if (!ids.some(k => EASY.includes(k))) ids[ids.length - 1] = EASY.find(k => !ids.includes(k));
  return { ids, target: ids.includes('weak') ? target : null };
}

/* Today's tasks and what to save.
   Returns { day, tasks: [{ id, emoji, title, sub, have, need, done, href }], doneN, full,
             update: fields to save (null if nothing changed), newly: ids just done, pearlsNow } */
export function tideToday(profile, { uid = '', due = 0, now = new Date() } = {}) {
  const day = isoDay(now);
  const c = split(profile, day);
  c.day = day;
  c.mins = minutesToday(profile, c.today, day);
  const saved = profile.tide?.day === day ? profile.tide : null;
  const pick = saved ? { ids: saved.ids || [], target: saved.target || null } : choose(profile, c, { uid, due });
  const tasks = pick.ids.filter(id => TASKS[id]).map(id => {
    const T = TASKS[id];
    const have = T.have(c, pick.target);
    return { id, emoji: T.emoji, title: typeof T.title === 'function' ? T.title(pick.target) : T.title, sub: T.sub,
      have, need: T.need, done: have >= T.need, href: T.href ? T.href(pick.target) : '' };
  });
  const wasDone = new Set(saved?.done || []);
  const newly = tasks.filter(t => t.done && !wasDone.has(t.id)).map(t => t.id);
  const doneIds = tasks.filter(t => t.done || wasDone.has(t.id)).map(t => t.id);
  const full = tasks.length > 0 && doneIds.length >= tasks.length;
  const fullNow = full && !saved?.full;
  const pearlsNow = newly.length * TIDE_PEARLS + (fullNow ? FULL_TIDE_BONUS : 0);

  let update = null;
  if (!saved || newly.length || fullNow) {
    const log = Object.fromEntries(Object.entries(profile.tideLog || {}).filter(([d]) => d >= isoDay(new Date(now.getTime() - 21 * 86400000))));
    log[day] = doneIds.length;
    update = {
      tide: { day, ids: pick.ids, target: pick.target, done: doneIds, full },
      tideLog: log,
    };
    if (pearlsNow) update.tidePearls = (profile.tidePearls || 0) + pearlsNow;
    if (fullNow) update.tideFull = (profile.tideFull || 0) + 1;
  }
  // Weekly league points, saved when they change
  const after = update ? { ...profile, ...update } : profile;
  const week = mondayOf(now);
  const pts = weekPoints(after, now);
  if (profile.league?.week !== week || profile.league?.pts !== pts) {
    update = { ...(update || {}), league: { week, pts, at: Date.now() } };
    // Keep last week's total for the friend league prizes (friends.js)
    if (profile.league?.week && profile.league.week !== week) update.leaguePrev = { week: profile.league.week, pts: profile.league.pts || 0 };
  }
  return { day, tasks, doneN: doneIds.length, full, update, newly, fullNow, pearlsNow };
}

/* League points for the week (Monday to Sunday), for friend leagues.
   Each quiz: 2 a correct answer; +5 with a written answer; +5 at 80%+;
   +10 for beating your best on a topic. Reviews: 2 a correct answer.
   Tide Tasks: 10 each, +10 for a Full tide. At most 150 a day. */
export function weekPoints(profile, now = new Date()) {
  const start = mondayOf(now);
  const best = {}, perDay = {};
  (profile.sessions || []).filter(s => s && s.date && real(s)).sort((a, b) => a.date - b.date).forEach(s => {
    const day = isoDay(new Date(s.date));
    let p = 0;
    if (day >= start) {
      p += 2 * (s.score || 0);
      if (!s.review) {
        if ((s.types || []).includes('short')) p += 5;
        if ((s.pct || 0) >= 80) p += 5;
        if (s.topicId && s.topicId in best && (s.pct || 0) > best[s.topicId]) p += 10;
      }
      perDay[day] = (perDay[day] || 0) + p;
    }
    if (!s.review && s.topicId) best[s.topicId] = Math.max(best[s.topicId] ?? -1, s.pct || 0);
  });
  Object.entries(profile.tideLog || {}).forEach(([day, n]) => {
    if (day >= start) perDay[day] = (perDay[day] || 0) + n * 10 + (n >= 3 ? 10 : 0);
  });
  return Object.values(perDay).reduce((a, p) => a + Math.min(LEAGUE_DAY_CAP, p), 0);
}

/* Subject boards (Dec 2026, Milly's request): this week's points per subject,
   by subject name. Same quiz rules as weekPoints (no Tide Tasks, which aren't
   tied to a subject), at most 150 a day per subject. Mixed reviews don't
   count; a subject review does. Returns { 'Biology': 84, ... }. */
export const SUBJECT_DAY_CAP = 150;
export function weekSubjectPoints(profile, now = new Date()) {
  const start = mondayOf(now);
  const best = {}, perDay = {};
  (profile.sessions || []).filter(s => s && s.date && real(s)).sort((a, b) => a.date - b.date).forEach(s => {
    const day = isoDay(new Date(s.date));
    const subj = String(s.subject || '').trim();
    const counts = subj && (!s.review || s.reviewScope);
    if (day >= start && counts) {
      let p = 2 * (s.score || 0);
      if (!s.review) {
        if ((s.types || []).includes('short')) p += 5;
        if ((s.pct || 0) >= 80) p += 5;
        if (s.topicId && s.topicId in best && (s.pct || 0) > best[s.topicId]) p += 10;
      }
      const k = `${subj}|${day}`;
      perDay[k] = (perDay[k] || 0) + p;
    }
    if (!s.review && s.topicId) best[s.topicId] = Math.max(best[s.topicId] ?? -1, s.pct || 0);
  });
  const out = {};
  Object.entries(perDay).forEach(([k, p]) => { const subj = k.slice(0, k.lastIndexOf('|')); out[subj] = (out[subj] || 0) + Math.min(SUBJECT_DAY_CAP, p); });
  return out;
}

/* Time board (Dec 2026): this week's ACTIVE revision minutes. Learn time is
   already active-only (study-timer.js pauses after 2 idle minutes). Quiz time
   is start to finish, so each quiz counts at most 90 seconds a question
   (a timed paper: its time plus half again), so leaving a quiz open doesn't
   win. At most 480 minutes (8 hours) a day: only a safety limit, since idle
   time is already left out (FB-133, 18 Dec 2026; was 3 hours). */
export const MINUTES_DAY_CAP = 480;
export function quizActiveSecs(s) {
  const secs = secsOf(s);
  if (s.timedPaper?.minutes) return Math.min(secs, s.timedPaper.minutes * 90);
  const n = s.qs?.length || s.total || 0;
  return Math.min(secs, Math.max(1, n) * 90);
}
export function weekMinutes(profile, now = new Date()) {
  const start = mondayOf(now);
  const perDay = {};
  (profile.sessions || []).filter(s => s && s.date && !s.diag).forEach(s => {
    const day = isoDay(new Date(s.date));
    if (day >= start) perDay[day] = (perDay[day] || 0) + quizActiveSecs(s);
  });
  Object.entries(profile.study || {}).forEach(([day, bySubj]) => {
    if (day >= start) perDay[day] = (perDay[day] || 0) + Object.values(bySubj || {}).reduce((a, v) => a + (v || 0), 0);
  });
  return Object.values(perDay).reduce((a, secs) => a + Math.min(MINUTES_DAY_CAP, Math.floor(secs / 60)), 0);
}

/* The Tide Tasks part of Today's plan */
export function tideHtml(t, { pearlIcon = '' } = {}) {
  if (!t?.tasks?.length) return '';
  const rows = t.tasks.map(k => {
    const prog = k.done ? '<span class="tt-ok">✓</span>' : k.need > 1 ? `<span class="tt-prog">${k.have}/${k.need}${k.id === 'minutes' ? ' min' : ''}</span>` : '';
    const inner = `<span class="tt-emoji" aria-hidden="true">${k.emoji}</span><span class="tt-text"><span class="tt-title">${esc(k.title)}</span><span class="tt-sub">${esc(k.sub)}</span></span>${prog}`;
    return `<li class="tt-task${k.done ? ' done' : ''}">${k.href && !k.done ? `<a href="${esc(k.href)}">${inner}</a>` : `<div>${inner}</div>`}</li>`;
  }).join('');
  return `<div class="tide-tasks${t.full ? ' full' : ''}">
    <div class="tt-head"><span class="tt-name">🌊 Tide Tasks</span>
      <span class="tt-count">${t.full ? 'Full tide! 🎉' : `${t.doneN} of ${t.tasks.length}`} · ${pearlIcon}${TIDE_PEARLS} each, +${FULL_TIDE_BONUS} for all three</span></div>
    <ul class="tt-list">${rows}</ul>
    <div class="tt-note">A bonus for today. Nothing's lost if you skip them.</div>
  </div>`;
}

export const TIDE_CSS = `
.tide-tasks { margin: 0 0 var(--space-lg, 24px); padding: 14px 18px; border-radius: 14px; background: linear-gradient(180deg, color-mix(in srgb, #4aa3df 12%, var(--color-surface)) 0%, var(--color-surface-2) 100%); border: 1px solid color-mix(in srgb, #4aa3df 35%, var(--color-border)); }
.tide-tasks.full { border-color: #2e9e6a; }
.tt-head { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 2px 10px; margin-bottom: 8px; }
.tt-name { font-family: var(--font-ui); font-weight: 800; font-size: 0.92rem; }
.tt-count { font-size: 0.78rem; color: var(--color-text-muted); display: inline-flex; align-items: center; gap: 4px; }
.tt-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.tt-task > a, .tt-task > div { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 10px; background: var(--color-surface); text-decoration: none; color: inherit; }
.tt-task > a:hover { outline: 2px solid var(--color-primary); }
.tt-task.done .tt-title { text-decoration: line-through; opacity: .65; }
.tt-emoji { font-size: 1.1rem; width: 24px; text-align: center; flex-shrink: 0; }
.tt-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.tt-title { font-family: var(--font-ui); font-weight: 700; font-size: 0.88rem; }
.tt-sub { font-size: 0.76rem; color: var(--color-text-muted); }
.tt-prog { font-family: var(--font-ui); font-weight: 700; font-size: 0.78rem; color: var(--color-text-muted); white-space: nowrap; }
.tt-ok { width: 22px; height: 22px; border-radius: 50%; background: #2e9e6a; color: #fff; display: inline-grid; place-items: center; font-size: 0.8rem; font-weight: 800; flex-shrink: 0; }
.tt-note { font-size: 0.74rem; color: var(--color-text-muted); margin-top: 8px; }
`;
