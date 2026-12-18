// ============================================================
// LOBE LIMPET: the student's look, by age (Dec 2026)
// One layout, three looks, chosen from the student's level:
//   play   SATs / KS2: bright and playful, big Lobey, stickers
//   core   KS3 and GCSE: confident and lively, small Lobey, XP and badges
//   focus  A level and beyond: clean and calm, no Lobey, progress data
// users/{uid}.look ('play' | 'core' | 'focus') overrides it (Profile → Look);
// no look saved = automatic. A student with no level gets core.
//   applyLook(profile)          sets <body data-look> (looks.css), a default
//                               colour theme if they haven't picked one, and
//                               the Lobey default
//   lookStartHtml / wireLookStart   the first-visit card for each look
//   lookRewardsHtml             stickers (play), week and XP (core), progress
//                               figures (focus)
//   countdownHtml               "12 days to Biology mock" or "Add a test"
//   stickers(profile)           the KS2 sticker book, worked out from what
//                               they've done (nothing extra is saved)
// ============================================================

import { setLobeyFallback, lobeyImg } from './lobey.js?v=20261218v';
import { weekInfo, minsText } from './weekly.js?v=20261218v';
import { getLevelInfo, studyEntries } from './gamification.js?v=20261218v';
import { nextExam, isoDay, daysBetween } from './plan.js?v=20261218v';
import { topicMastery } from './topic-mastery.js?v=20261218v';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const LOOKS = [
  { id: 'play',  name: 'Playful', desc: 'Bright colours, stickers and lots of Lobey', who: 'Made for SATs and KS2' },
  { id: 'core',  name: 'Lively',  desc: 'Colour, streaks, XP and badges', who: 'Made for KS3 and GCSE' },
  { id: 'focus', name: 'Focused', desc: 'Clean and calm, with your progress figures first', who: 'Made for A level and beyond' },
];

// The look that fits their level (or school year)
export function autoLook(profile = {}) {
  const level = profile.studyProfile?.level || '';
  const year = String(profile.schoolYear || '');
  if (level === 'Year 6' || /^Year [1-6]$/.test(year) || /^P[1-7]$/.test(year)) return 'play';
  if (['A level', 'Higher', 'Other'].includes(level) || /^Year 1[23]$/.test(year) || /^S[56]$/.test(year) || /college|university/i.test(year)) return 'focus';
  if (!level && !year && profile.ageBand === '16+') return 'focus';
  return 'core';
}
export function lookFor(profile = {}) {
  return LOOKS.some(l => l.id === profile.look) ? profile.look : autoLook(profile);
}

// Default colour theme for each look, only used when they haven't chosen one
const DEFAULT_THEME = { play: 'light', core: 'light', focus: 'midnight' };
export function applyLook(profile = {}) {
  const look = lookFor(profile);
  document.body.dataset.look = look;
  if (!profile.theme) document.body.setAttribute('data-theme', DEFAULT_THEME[look]);
  setLobeyFallback(look === 'focus' ? 'off' : 'all');
  return look;
}

/* ── Subject colours ───────────────────────────────────────── */
// [strong, tint] pairs; a subject keeps its colour everywhere
const PALETTE = {
  coral: ['#e0623f', 'rgba(255,122,89,0.18)'], teal: ['#1f8a7a', 'rgba(46,158,138,0.18)'],
  sun: ['#b7791f', 'rgba(255,200,87,0.28)'], lilac: ['#6f5fd8', 'rgba(124,108,240,0.16)'],
  sky: ['#2f74b5', 'rgba(59,130,196,0.16)'], berry: ['#c2456f', 'rgba(208,86,125,0.16)'],
};
const BY_NAME = [
  [/math|arith|number/i, 'sun'], [/english|reading|literat|grammar|spelling|language/i, 'coral'],
  [/biolog/i, 'teal'], [/chem/i, 'lilac'], [/physic/i, 'sky'], [/science/i, 'teal'],
  [/econom|business/i, 'coral'], [/histor|religio/i, 'berry'], [/geograph/i, 'sky'],
  [/french|spanish|german|latin/i, 'lilac'], [/comput/i, 'sky'], [/psycholog|sociolog/i, 'berry'],
];
export function subjectColour(name = '') {
  const hit = BY_NAME.find(([re]) => re.test(name));
  if (hit) return PALETTE[hit[1]];
  const keys = Object.keys(PALETTE);
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[keys[h % keys.length]];
}

/* ── Exam countdown ───────────────────────────────────────── */
export function countdownHtml(profile) {
  const ex = nextExam(profile);
  if (!ex) return `<button type="button" class="lk-chip" data-lk-addtest><i data-icon="calendar"></i> Add a test or exam for a countdown</button>`;
  const today = isoDay();
  const n = ex.start <= today ? 0 : daysBetween(today, ex.start);
  const name = ex.name || 'your exams';
  return `<button type="button" class="lk-chip on" data-lk-plan><i data-icon="calendar"></i> ${n === 0 ? `${esc(name)}: today` : `<b>${n}</b> day${n === 1 ? '' : 's'} to ${esc(name)}`}</button>`;
}

/* ── First visit: one card per look ───────────────────────── */
// subjects: [{ name, emoji, src }] in order (the first is the suggested start)
// extra: HTML to show after the main card (core, focus) or the tiles (play), e.g. lookRewardsHtml
export function lookStartHtml(look, { name = '', subjects = [], extra = '' } = {}) {
  const first = subjects[0];
  if (!first) return '';
  const add = `<div class="lk-add"><span>Want to add your own?</span>
    <a href="cards.html?new=1">Make flashcards</a><button type="button" data-sh="borrow">Borrow a set</button><a href="admin.html?mine=student&start=newpack">Make a pack</a></div>`;
  const shown = subjects.slice(0, 6);
  const more = subjects.length - shown.length;
  const moreText = more > 0 ? `<p class="lk-more">And ${more} more under More to explore.</p>` : '';

  if (look === 'play') {
    const lobey = lobeyImg('hello', 112);
    return `<div class="lk-start lk-play">
      <div class="lk-hello">${lobey ? `<div class="lk-lobey">${lobey}</div>` : ''}
        <div class="lk-bubble"><b>Hi ${esc(name)}!</b><span>Shall we do your very first quiz?</span></div></div>
      <button type="button" class="lk-big" data-lk-quiz="0"><i data-icon="play"></i> Start my first quiz</button>
      <div class="lk-bigsub">${esc(first.name)} · about 5 minutes</div>
      <h2 class="lk-h">My subjects</h2>
      <div class="lk-tiles">${shown.map((s, i) => { const [c, t] = subjectColour(s.name); return `<div class="lk-tile" style="--sc:${c};--st:${t}">
        <span class="lk-emoji" aria-hidden="true">${esc(s.emoji || '📚')}</span><b>${esc(s.name)}</b>
        <button type="button" class="lk-tile-quiz" data-lk-quiz="${i}">Quiz</button>
        <button type="button" class="lk-tile-learn" data-lk-learn="${i}">Learn first</button></div>`; }).join('')}</div>
      ${moreText}${extra}${add}</div>`;
  }

  const rows = shown.map((s, i) => { const [c, t] = subjectColour(s.name); return `<div class="lk-row" style="--sc:${c};--st:${t}">
    ${look === 'focus' ? '<span class="lk-dot" aria-hidden="true"></span>' : `<span class="lk-ico" aria-hidden="true">${esc(s.emoji || '📚')}</span>`}
    <span class="lk-row-t"><b>${esc(s.name)}</b>${s.src ? `<small>${esc(s.src)}</small>` : ''}</span>
    <button type="button" class="btn btn-secondary" data-lk-learn="${i}">Learn</button>
    <button type="button" class="btn btn-primary" data-lk-quiz="${i}">Quiz</button></div>`; }).join('');

  if (look === 'focus') {
    return `<div class="lk-start lk-focus">
      <div class="lk-card">
        <div class="lk-kicker">Recommended first step</div>
        <div class="lk-title">${esc(first.name)} diagnostic</div>
        <p class="lk-sub">Up to 15 questions across the subject, one topic at a time. Then you'll see your weak topics, and your plan and reviews bring them up.</p>
        <button type="button" class="btn btn-primary lk-go" data-lk-diag="0">Start · about 10 min</button>
        <button type="button" class="lk-link" data-lk-quiz="0">Or a normal quiz</button>
      </div>${extra}
      <h2 class="lk-h">Subjects</h2><div class="lk-rows">${rows}</div>${moreText}${add}</div>`;
  }

  return `<div class="lk-start lk-core">
    <div class="lk-card">
      <div class="lk-kicker">Start here</div>
      <div class="lk-title">${esc(first.name)}</div>
      <p class="lk-sub">10 questions · about 5 minutes${first.src ? ` · ${esc(first.src.toLowerCase())}` : ''}</p>
      <button type="button" class="btn btn-primary lk-go" data-lk-quiz="0"><i data-icon="zap"></i> Start quiz</button>
      <button type="button" class="lk-link" data-lk-learn="0">Learn it first</button>
    </div>${extra}
    <h2 class="lk-h">Your subjects</h2><div class="lk-rows">${rows}</div>${moreText}${add}</div>`;
}
export function wireLookStart(el, { onQuiz, onLearn, onDiag, onBorrow } = {}) {
  el.querySelectorAll('[data-lk-quiz]').forEach(b => b.addEventListener('click', () => onQuiz && onQuiz(+b.dataset.lkQuiz)));
  el.querySelectorAll('[data-lk-learn]').forEach(b => b.addEventListener('click', () => onLearn && onLearn(+b.dataset.lkLearn)));
  el.querySelectorAll('[data-lk-diag]').forEach(b => b.addEventListener('click', () => onDiag && onDiag(+b.dataset.lkDiag)));
  el.querySelector('[data-sh="borrow"]')?.addEventListener('click', () => onBorrow && onBorrow());
}

/* ── Sticker book (play look) ─────────────────────────────── */
// Worked out from what they've done, so nothing new is saved
export function stickers(profile = {}) {
  const ses = profile.sessions || [];
  const quizzes = ses.filter(s => !s.review);
  const days = new Set([...ses.map(s => s.date && isoDay(new Date(s.date))).filter(Boolean), ...studyEntries(profile).map(e => e.day)]);
  const subjects = new Set(quizzes.map(s => s.subjectId || s.subject).filter(Boolean));
  const w = weekInfo(profile);
  return [
    { e: '🌟', name: 'First quiz', how: 'Finish your first quiz', got: quizzes.length >= 1 },
    { e: '📖', name: 'Bookworm', how: 'Learn a topic before a quiz', got: studyEntries(profile).length >= 1 },
    { e: '🔁', name: 'Comeback', how: 'Do a review', got: ses.some(s => s.review) },
    { e: '💯', name: 'Full marks', how: 'Get every question right', got: ses.some(s => s.pct === 100) },
    { e: '📅', name: 'Two days', how: 'Revise on two different days', got: days.size >= 2 },
    { e: '🎯', name: 'Goal hit', how: "Hit your week's goal", got: w.met || w.weeksMet >= 1 },
    { e: '🚀', name: 'Five quizzes', how: 'Finish 5 quizzes', got: quizzes.length >= 5 },
    { e: '🌈', name: 'All-rounder', how: 'Quiz on 3 different subjects', got: subjects.size >= 3 },
    { e: '🐚', name: 'Rock pool', how: 'Revise on 10 different days', got: days.size >= 10 },
    { e: '🏅', name: 'Twenty quizzes', how: 'Finish 20 quizzes', got: quizzes.length >= 20 },
    { e: '🔥', name: 'Two weeks', how: 'Hit your goal 2 weeks in a row', got: w.bestWeekStreak >= 2 },
    { e: '👑', name: 'Limpet legend', how: 'Revise on 30 different days', got: days.size >= 30 },
  ];
}

/* ── Rewards block for each look ─────────────────────────── */
// subjects/topics (optional): the hub's loaded subjects and { 'pack/subject': topics }
export function lookRewardsHtml(look, profile = {}, { subjects = [], topics = {}, fresh = false } = {}) {
  const w = weekInfo(profile);
  if (look === 'play') {
    const st = stickers(profile);
    const got = st.filter(x => x.got).length;
    const next = st.find(x => !x.got);
    return `<div class="lk-rewards lk-play">
      <div class="lk-panel lk-stickers">
        <div class="lk-panel-h"><h2>My sticker book</h2><span>${got} of ${st.length}</span></div>
        <div class="lk-sticker-grid">${st.map(x => `<div class="lk-sticker${x.got ? ' got' : ''}" title="${esc(x.got ? x.name : `${x.name}: ${x.how}`)}">
          <span aria-hidden="true">${x.got ? x.e : '?'}</span><small>${esc(x.name)}</small></div>`).join('')}</div>
        ${next ? `<p class="lk-next">Next sticker: <b>${esc(next.name)}</b>. ${esc(next.how)}!</p>` : '<p class="lk-next">You\'ve collected every sticker. Amazing!</p>'}
      </div>
      <div class="lk-panel lk-stars">
        <div class="lk-panel-h"><h2>This week</h2><span>${w.kind === 'time' ? w.goalText : `${Math.min(w.done, w.target)} of ${w.target} days`}</span></div>
        ${w.kind === 'time'
          ? `<div class="lk-star-row" aria-label="${w.goalText} revised this week">${Array.from({ length: 5 }, (_, i) => `<span class="lk-star${i < Math.floor(5 * w.doneMins / Math.max(1, w.targetMins)) ? ' on' : ''}" aria-hidden="true">★</span>`).join('')}</div>
        <p class="lk-next">${w.met ? 'All your stars this week. Brilliant!' : `Revise for ${minsText(w.targetMins)} this week to fill your stars.`}</p>`
          : `<div class="lk-star-row" aria-label="${w.done} of ${w.target} days revised this week">${Array.from({ length: w.target }, (_, i) => `<span class="lk-star${i < w.done ? ' on' : ''}" aria-hidden="true">★</span>`).join('')}</div>
        <p class="lk-next">${w.met ? 'All your stars this week. Brilliant!' : `Revise on ${w.target} days to fill your stars.`}</p>`}
      </div>
    </div>`;
  }
  if (look === 'focus') {
    let total = 0, covered = 0, weak = 0;
    subjects.forEach(s => {
      const list = (topics[(s.packId || '') + '/' + s.id] || []).filter(t => !t.cardSet);
      if (!list.length) return;
      const m = topicMastery(profile, s.id, s.packId, list);
      total += list.length;
      list.forEach(t => { const x = m[t.id]; if (x && x.status !== 'never') covered++; if (x?.status === 'focus') weak++; });
    });
    const pct = total ? Math.round(covered / total * 100) : 0;
    return `<div class="lk-rewards lk-focus"><div class="lk-figs">
      <div class="lk-fig"><b>${pct}%</b><span>Spec covered</span></div>
      <div class="lk-fig"><b>${w.goalCompact}</b><span>${w.kind === 'time' ? 'Time this week' : 'Days this week'}</span></div>
      <div class="lk-fig"><b>${fresh && !covered ? '–' : weak}</b><span>Weak topics</span></div>
    </div></div>`;
  }
  // core: the week at a glance, level and the next badge
  const L = getLevelInfo(profile.xp || 0);
  const quizzes = (profile.sessions || []).filter(s => !s.review).length;
  return `<div class="lk-rewards lk-core"><div class="lk-panel">
    <div class="lk-panel-h"><h2>This week</h2><span>${w.goalText}</span></div>
    <div class="lk-week">${w.weekDays.map(d => `<div class="lk-day${d.revised ? ' on' : ''}${d.today ? ' today' : ''}"><span></span>${d.label}</div>`).join('')}</div>
    <div class="lk-xp"><b>Level ${L.current.level}</b><div class="lk-xp-bar"><span style="width:${Math.max(3, L.progress)}%"></span></div><small>${L.next ? `${L.xpIntoLevel} / ${L.xpNeeded} XP` : 'Top level!'}</small></div>
    ${quizzes ? '' : '<p class="lk-next">1 quiz to your first badge</p>'}
  </div></div>`;
}
