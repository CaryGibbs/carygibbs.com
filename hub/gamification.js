// ============================================================
// CLASP — Gamification Engine
// XP, levels, badges, streaks
// ============================================================

import { db } from './firebase-config.js?v=20261218d';
import { logEvent } from './log.js?v=20261218d';
import { goalStatus, loadPlanSettings, isoDay as planDay, GOAL_XP } from './plan.js?v=20261218d';
import { weekInfo, loadWeeklySettings } from './weekly.js?v=20261218d';
import {
  doc, getDoc, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── XP values ───────────────────────────────────────────── */
export const XP = {
  QUIZ_BASE:      10,
  QUIZ_SCORE_MAX: 10,   // bonus scales with score %
  MINDMAP_VIEW:    2,
  STREAK_BONUS:    5,
  TIME_PER_5MIN:   1,
  LEARN_POINT:     2,   // marking a key point as learnt
  CHEATSHEET:      3,   // first time reading a topic's cheat sheet
};

/* ── Level thresholds ────────────────────────────────────── */
export const LEVELS = [
  { level: 1, name: 'Beginner',  xpRequired: 0,    icon: '🌱', colour: '#8888aa' },
  { level: 2, name: 'Explorer',  xpRequired: 100,  icon: '🧭', colour: '#6c63ff' },
  { level: 3, name: 'Scholar',   xpRequired: 250,  icon: '📚', colour: '#0ea5e9' },
  { level: 4, name: 'Expert',    xpRequired: 500,  icon: '🔬', colour: '#12b886' },
  { level: 5, name: 'Master',    xpRequired: 1000, icon: '⭐', colour: '#f59f00' },
  { level: 6, name: 'Legend',    xpRequired: 2500, icon: '🏆', colour: '#ff6b6b' },
];

/* ── Endless levels: deep-water ranks (FB-116, Dec 2026) ─────
   After Legend, levels never stop. Every 5 levels is a new rank, going
   deeper into the sea, each with its own ring colour; inside a rank the
   levels are numbered (Reef Diver I to V). Kraken is the last rank and
   keeps counting (Kraken 6, 7, …). Level 7 is at 3,000 XP; each level
   after needs 100 XP more than the one before, up to 2,000 a level. */
export const RANKS = [
  { name: 'Reef Diver',      icon: '🐠', colour: '#14b8a6' },
  { name: 'Kelp Ranger',     icon: '🌿', colour: '#22a05a' },
  { name: 'Deep Diver',      icon: '🤿', colour: '#2563eb' },
  { name: 'Trench Explorer', icon: '🦑', colour: '#7c3aed' },
  { name: 'Abyss Voyager',   icon: '🐋', colour: '#0f3d6e' },
  { name: 'Kraken',          icon: '🐙', colour: '#c026d3' },
];
const RANK_START = LEVELS.length + 1;   // level 7
const RANK_SIZE = 5;
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const levelGap = n => Math.min(2000, 500 + 100 * (n - RANK_START));   // XP from level n to n+1 (n ≥ 7)

const levelCache = {};
export function levelAt(n) {
  if (n <= LEVELS.length) return LEVELS[Math.max(1, n) - 1];
  if (levelCache[n]) return levelCache[n];
  const xpRequired = n === RANK_START ? 3000 : levelAt(n - 1).xpRequired + levelGap(n - 1);
  const r = Math.min(RANKS.length - 1, Math.floor((n - RANK_START) / RANK_SIZE));
  const rank = RANKS[r];
  const step = n - RANK_START - r * RANK_SIZE;   // 0-based within the rank (Kraken keeps going)
  const last = r === RANKS.length - 1;
  const name = last ? (step === 0 ? rank.name : `${rank.name} ${step + 1}`) : `${rank.name} ${ROMAN[step]}`;
  return (levelCache[n] = { level: n, name, icon: rank.icon, colour: rank.colour, xpRequired, rank: rank.name, rankStart: step === 0 });
}
export const rankOf = n => n < RANK_START ? null : RANKS[Math.min(RANKS.length - 1, Math.floor((n - RANK_START) / RANK_SIZE))];
// The level a rank starts at (0-based rank index)
export const rankLevel = i => RANK_START + i * RANK_SIZE;

/* ── Level helpers ───────────────────────────────────────── */
export function getLevelInfo(totalXp) {
  totalXp = Math.max(0, totalXp || 0);
  let n = 1;
  if (totalXp >= levelAt(RANK_START).xpRequired) {
    n = RANK_START;
    while (totalXp >= levelAt(n + 1).xpRequired) n++;
  } else {
    for (let i = LEVELS.length - 1; i >= 0; i--) if (totalXp >= LEVELS[i].xpRequired) { n = LEVELS[i].level; break; }
  }
  const current = levelAt(n), next = levelAt(n + 1);
  const xpIntoLevel = totalXp - current.xpRequired;
  const xpNeeded    = next.xpRequired - current.xpRequired;
  const progress    = Math.min(100, Math.round((xpIntoLevel / xpNeeded) * 100));
  return { current, next, xpIntoLevel, xpNeeded, progress };
}

export function calcQuizXp(pct) {
  return XP.QUIZ_BASE + Math.round((pct / 100) * XP.QUIZ_SCORE_MAX);
}

/* ── Streak helpers ──────────────────────────────────────── */
// Whole calendar days between two times (local time), e.g. 23:00 yesterday
// to 07:00 today is 1, even though it's only 8 hours.
export function calendarDaysBetween(earlier, later = Date.now()) {
  const a = new Date(earlier), b = new Date(later);
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db_ = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db_ - da) / 86400000);
}

// The streak to show right now: it only counts if they revised today or
// yesterday; otherwise it has lapsed (even though it's not reset until
// they next revise).
export function currentStreak(profile) {
  if (!profile) return 0;
  // Shields keep a streak alive through 1 or 2 missed days
  const cover = SHIELDS.ENABLED ? Math.min(profile.shields || 0, SHIELDS.MAX) : 0;
  const stored = (profile.lastRevisionDate && calendarDaysBetween(profile.lastRevisionDate) <= 1 + cover) ? (profile.streak || 0) : 0;
  return Math.max(stored, streakFromHistory(profile));
}

/* ── Streak shields and streak repair ─────────────────────────
   Shields: earned one per 7 days in a row (hold up to 2). A missed day
   uses one automatically and the streak carries on.
   Repair: if a streak of 2+ days ends after missing 1 or 2 days (and no
   shield covers it), the student can win it back by revising for an
   hour that day: study time counts minute for minute, and each quiz or
   review scoring 60%+ counts as 10 minutes. Once a fortnight at most. */
// Defaults; an admin can change them in Admin → Settings → Streaks
// (saved at settings/streaks and loaded by loadStreakSettings()).
// Retired 30 Nov 2026: the weekly goal replaced the daily streak as the
// headline, so win-back and shields are off (forced off in loadStreakSettings).
export const REPAIR_DEFAULTS  = { ENABLED: false, MINUTES: 60, QUIZ_MINUTES: 10, QUIZ_PASS: 60, MAX_MISSED: 2, MIN_STREAK: 2, COOLDOWN_DAYS: 14, BONUS_XP: 20 };
export const SHIELD_DEFAULTS  = { ENABLED: false, EVERY: 7, MAX: 2 };
export const REPAIR  = { ...REPAIR_DEFAULTS };
export const SHIELDS = { ...SHIELD_DEFAULTS };

let streakSettingsPromise = null;
export function loadStreakSettings(force = false) {
  loadWeeklySettings(force);
  if (!streakSettingsPromise || force) {
    streakSettingsPromise = getDoc(doc(db, 'settings', 'streaks'))
      .then(s => {
        const d = s.exists() ? s.data() : {};
        Object.assign(REPAIR, REPAIR_DEFAULTS, d.repair || {});
        Object.assign(SHIELDS, SHIELD_DEFAULTS, d.shields || {});
        REPAIR.ENABLED = false; SHIELDS.ENABLED = false;   // retired (see above)
        return d;
      })
      .catch(() => ({}));
  }
  return streakSettingsPromise;
}

function isoDay(d = new Date(Date.now())) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function isoToTime(day) { const [y, m, d] = String(day).split('-').map(Number); return new Date(y, m - 1, d).getTime(); }

// Today's progress towards winning a streak back
export function repairProgress(profile, day = isoDay()) {
  const studyMins = Math.floor(Object.values(profile?.study?.[day] || {}).reduce((a, b) => a + (b || 0), 0) / 60);
  const quizzes = (profile?.sessions || []).filter(s => s.date && isoDay(new Date(s.date)) === day && (s.pct || 0) >= REPAIR.QUIZ_PASS).length;
  const total = studyMins + quizzes * REPAIR.QUIZ_MINUTES;
  return { mins: Math.min(total, REPAIR.MINUTES), studyMins, quizzes, done: total >= REPAIR.MINUTES };
}

function repairAllowed(profile, missed) {
  if (!REPAIR.ENABLED) return false;
  if (missed < 1 || missed > REPAIR.MAX_MISSED) return false;
  if ((profile.streak || 0) < REPAIR.MIN_STREAK) return false;
  if (profile.lastRepairDay && calendarDaysBetween(isoToTime(profile.lastRepairDay)) < REPAIR.COOLDOWN_DAYS) return false;
  return true;
}

// The repair on offer today, if any: { from, progress, started, done }
export function repairOffer(profile) {
  if (!profile) return null;
  const today = isoDay();
  const r = profile.streakRepair;
  if (r && r.day === today) return { from: r.from, progress: repairProgress(profile), started: true, done: !!r.done };
  if (!profile.lastRevisionDate) return null;
  const missed = calendarDaysBetween(profile.lastRevisionDate) - 1;
  if (SHIELDS.ENABLED && missed <= Math.min(profile.shields || 0, SHIELDS.MAX)) return null;   // a shield will cover it
  if (!repairAllowed(profile, missed)) return null;
  return { from: profile.streak, progress: repairProgress(profile), started: false, done: false };
}

// Count consecutive days of activity (quizzes, study time, last revision)
// ending today or yesterday. Corrects streaks recorded before the
// calendar-day fix.
export function streakFromHistory(profile, { endingYesterday = false } = {}) {
  const days = new Set();
  (profile.sessions || []).forEach(s => { if (s.date) days.add(localDayKey(s.date)); });
  studyEntries(profile).forEach(e => days.add(localDayKey(e.date)));
  if (profile.lastRevisionDate) days.add(localDayKey(profile.lastRevisionDate));
  const now = new Date(Date.now());
  let offset = (!endingYesterday && days.has(localDayKey(now))) ? 0 : 1;
  let count = 0;
  for (;; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    if (!days.has(localDayKey(d))) break;
    count++;
  }
  return count;
}

// Longest run of consecutive revision days ever (from history)
export function longestStreak(profile) {
  const days = new Set();
  (profile.sessions || []).forEach(s => { if (s.date) days.add(localDayKey(s.date)); });
  studyEntries(profile).forEach(e => days.add(localDayKey(e.date)));
  if (profile.lastRevisionDate) days.add(localDayKey(profile.lastRevisionDate));
  const sorted = [...days].map(k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m, d).getTime(); }).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  sorted.forEach(t => {
    run = (prev !== null && calendarDaysBetween(prev, t) === 1) ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  });
  return best;
}

// Best streak ever: saved value, last streak, or worked out from history
export function bestStreak(profile) {
  if (!profile) return 0;
  return Math.max(profile.bestStreak || 0, profile.streak || 0, longestStreak(profile), currentStreak(profile));
}

// What to show: { current, best, lapsed } (lapsed = had a streak, now 0)
export function streakStatus(profile) {
  const current = currentStreak(profile), best = bestStreak(profile);
  return { current, best, lapsed: current === 0 && best > 0 };
}

export function updateStreak(profile) {
  const now       = Date.now();
  const lastDate  = profile.lastRevisionDate || 0;
  const daysSince = lastDate ? calendarDaysBetween(lastDate, now) : Infinity;

  // Days in a row up to yesterday (today's quiz may already be saved, so
  // it's left out here and added once below)
  const before = streakFromHistory(profile, { endingYesterday: true });
  let streak = profile.streak || 0;
  let streakBonus = 0;
  let shields = profile.shields || 0;
  let shieldUsed = null;
  let streakRepair = profile.streakRepair || null;
  const missed = daysSince - 1;
  const today = isoDay(new Date(now));

  if (daysSince === 0) {
    // Already revised today: no change (but correct an undercount)
    streak = Math.max(streak, before + 1);
  } else if (daysSince === 1) {
    // Consecutive day: extend the streak
    streak = Math.max(streak, before) + 1;
    streakBonus = XP.STREAK_BONUS;
  } else if (SHIELDS.ENABLED && lastDate && missed >= 1 && missed <= shields) {
    // Missed a day or two, but shields cover it: the streak carries on
    shields -= missed;
    shieldUsed = { day: today, count: missed };
    streak = streak + 1;
    streakBonus = XP.STREAK_BONUS;
  } else {
    // First revision, or a day was missed: today is day 1, but they can
    // win the old streak back today
    if (lastDate && repairAllowed(profile, missed)) streakRepair = { from: profile.streak, day: today, done: false };
    streak = 1;
  }
  // A shield for every 7 days in a row
  if (SHIELDS.ENABLED && streak > (profile.streak || 0) && streak % SHIELDS.EVERY === 0) shields = Math.min(SHIELDS.MAX, shields + 1);

  return { streak, lastRevisionDate: now, streakBonus, shields, shieldUsed, streakRepair };
}

/* ── Badge definitions ───────────────────────────────────── */
// Badges are grouped into families. Each family has tiers that get
// progressively harder, so there is always a next goal to aim for.
// `metric` is computed by computeMetrics(); a badge is earned when
// metrics[metric] >= target. IDs of the original badges are kept so
// nothing already earned is lost.

export const TIERS = {
  1: { name: 'Bronze',   colour: '#cd7f32' },
  2: { name: 'Silver',   colour: '#8a9bb0' },
  3: { name: 'Gold',     colour: '#e0a800' },
  4: { name: 'Platinum', colour: '#7c6cf0' },
  5: { name: 'Coral',    colour: '#f0727f' },   // repeats past the top tier (FB-116; was Pearl until pearls became the currency)
};

export const BADGE_FAMILIES = [
  { id: 'days',     name: 'Showing up',       icon: '📅', blurb: 'Revise on lots of different days' },
  { id: 'weekly',   name: 'Weekly goals',     icon: '🗓️', blurb: 'Hit your weekly goal, week after week' },
  { id: 'streak',   name: 'Days in a row',    icon: '🔥', blurb: 'Revise on days in a row' },
  { id: 'comeback', name: 'Comebacks',        icon: '🦸', blurb: 'Win back a streak, or let a shield save it' },
  { id: 'plan',     name: 'Study plan',       icon: '🎯', blurb: 'Hit your daily study goal' },
  { id: 'time',     name: 'Time invested',    icon: '⏱️', blurb: 'Build up total revision time' },
  { id: 'week',     name: 'Big weeks',        icon: '💪', blurb: 'Put the hours in within one week' },
  { id: 'quizzes',  name: 'Quizzes',          icon: '🎯', blurb: 'Finish quizzes' },
  { id: 'improve',  name: 'Getting better',   icon: '📈', blurb: 'Retry a topic and beat your first score' },
  { id: 'leap',     name: 'Big leaps',        icon: '🚀', blurb: 'Make a big jump on a topic you found hard' },
  { id: 'mastery',  name: 'Topic mastery',    icon: '🎓', blurb: 'Score 80%+ on different topics' },
  { id: 'scores',   name: 'High scores',      icon: '🌟', blurb: 'Score 80% or more' },
  { id: 'perfect',  name: 'Perfect scores',   icon: '💯', blurb: 'Score 100%' },
  { id: 'subjects', name: 'All-round',        icon: '🌍', blurb: 'Revise across different subjects' },
  { id: 'written',  name: 'Written answers',  icon: '✏️', blurb: 'Take on written-answer questions' },
  { id: 'types',    name: 'Question types',   icon: '🧩', blurb: 'Try every kind of question' },
  { id: 'mindmaps', name: 'Mind maps',        icon: '🗺️', blurb: 'Use mind maps to review topics' },
  { id: 'learner',  name: 'Learning',         icon: '🧠', blurb: 'Mark key points as learnt' },
  { id: 'topicsDone', name: 'Topics learnt',  icon: '📗', blurb: 'Learn every point in a topic' },
  { id: 'sheets',   name: 'Cheat sheets',     icon: '📄', blurb: 'Read topic cheat sheets' },
  { id: 'review',   name: 'Review today',     icon: '🔁', blurb: 'Come back to review what\'s due' },
  { id: 'memory',   name: 'Long-term memory', icon: '🧲', blurb: 'Keep questions right for weeks at a time' },
  { id: 'study',    name: 'Study time',       icon: '📖', blurb: 'Time spent learning, not just quizzing' },
  { id: 'levels',   name: 'Levels',           icon: '🏆', blurb: 'Earn XP to level up' },
  { id: 'tide',     name: 'Tide Tasks',       icon: '🌊', blurb: 'Finish all three Tide Tasks in a day (a Full tide)' },
  { id: 'league',   name: 'Friends league',   icon: '👑', blurb: 'Win a week in your friends league' },
];

const B = (id, family, tier, metric, target, name, icon, desc) =>
  ({ id, family, tier, metric, target, name, icon, desc });

export const BADGES = [
  // Tide Tasks (tide.js): days with all three done
  B('tide_1',   'tide', 1, 'fullTides', 1,   'Full Tide',     '🌊', 'Finished all three Tide Tasks in a day'),
  B('tide_7',   'tide', 2, 'fullTides', 7,   'High Water',    '🌊', '7 Full tides'),
  B('tide_30',  'tide', 3, 'fullTides', 30,  'Tidal Force',   '🌊', '30 Full tides'),
  B('tide_100', 'tide', 4, 'fullTides', 100, 'Master of Tides','🌊', '100 Full tides'),
  // Friends league (friends.js): weeks won
  B('league_1',  'league', 1, 'leagueWins', 1,  'Week Winner',   '👑', 'Won a week in your friends league'),
  B('league_5',  'league', 2, 'leagueWins', 5,  'Pool Champion', '👑', 'Won 5 weeks in your friends league'),
  B('league_15', 'league', 3, 'leagueWins', 15, 'Reef Royalty',  '👑', 'Won 15 weeks in your friends league'),
  B('league_40', 'league', 4, 'leagueWins', 40, 'Legend of the League', '👑', 'Won 40 weeks in your friends league'),
  // Showing up: distinct days with a quiz (rewards consistency without the pressure of an unbroken streak)
  B('days_3',   'days', 1, 'studyDays', 3,   'Getting Going',   '📅', 'Revised on 3 different days'),
  B('days_10',  'days', 2, 'studyDays', 10,  'Regular',         '🗓️', 'Revised on 10 different days'),
  B('days_25',  'days', 3, 'studyDays', 25,  'Habit Formed',    '📆', 'Revised on 25 different days'),
  B('days_50',  'days', 4, 'studyDays', 50,  'Part of Life',    '🏛️', 'Revised on 50 different days'),

  // Weekly goals: weeks in a row with the weekly goal hit (best run)
  B('wgoal_1',  'weekly', 1, 'weeksMet',   1,  'Week One',        '🗓️', 'Hit your weekly goal'),
  B('wgoal_4',  'weekly', 2, 'weekStreak', 4,  'Month of Goals',  '📈', 'Hit your weekly goal 4 weeks in a row'),
  B('wgoal_8',  'weekly', 3, 'weekStreak', 8,  'Half a Term',     '🧗', 'Hit your weekly goal 8 weeks in a row'),
  B('wgoal_12', 'weekly', 4, 'weekStreak', 12, 'Term Champion',   '🏔️', 'Hit your weekly goal 12 weeks in a row'),

  // Days in a row
  B('streak_3',  'streak', 1, 'streak', 3,  'On a Roll',        '🔥', '3-day revision streak'),
  B('streak_7',  'streak', 2, 'streak', 7,  'Week Warrior',     '⚡', '7-day revision streak'),
  B('streak_14', 'streak', 3, 'streak', 14, 'Fortnight Focus',  '🌋', '14-day revision streak'),
  B('streak_30', 'streak', 4, 'streak', 30, 'Unstoppable',      '🚀', '30-day revision streak'),
  B('repair_1',  'comeback', 1, 'repairsDone', 1, 'Comeback Kid', '🦸', 'Won back a lost streak with an hour of revision'),
  B('goal_1',    'plan', 1, 'goalsHit', 1,  'On Target',   '🎯', 'Hit your daily study goal'),
  B('goal_10',   'plan', 2, 'goalsHit', 10, 'Goal Getter', '🥅', 'Hit your daily study goal 10 times'),
  B('goal_30',   'plan', 3, 'goalsHit', 30, 'Clockwork',   '⏰', 'Hit your daily study goal 30 times'),
  B('exam_week', 'plan', 4, 'examRun', 7,   'Exam Ready',  '🎓', 'Hit your goal every day for a week in an exam push'),
  B('shield_1',  'comeback', 1, 'shieldsUsed', 1, 'Safety Net',   '🛡️', 'A streak shield kept your streak going'),

  // Total time (minutes)
  B('time_60',   'time', 1, 'totalMins', 60,   'First Hour',     '⏱️', '1 hour of quiz revision in total'),
  B('time_300',  'time', 2, 'totalMins', 300,  'Five Hours',     '⏳', '5 hours of quiz revision in total'),
  B('time_600',  'time', 3, 'totalMins', 600,  'Ten Hours',      '🕰️', '10 hours of quiz revision in total'),
  B('time_1500', 'time', 4, 'totalMins', 1500, 'Marathon',       '🏃', '25 hours of quiz revision in total'),

  // Best week (Monday to Sunday, minutes)
  B('week_60',  'week', 1, 'bestWeekMins', 60,  'Solid Week',     '💪', '1 hour of revision in one week'),
  B('week_120', 'week', 2, 'bestWeekMins', 120, 'Strong Week',    '🏋️', '2 hours of revision in one week'),
  B('week_240', 'week', 3, 'bestWeekMins', 240, 'Power Week',     '⚙️', '4 hours of revision in one week'),
  B('week_420', 'week', 4, 'bestWeekMins', 420, 'Mega Week',      '🧠', '7 hours of revision in one week'),

  // Quiz count
  B('first_quiz', 'quizzes', 1, 'quizzes', 1,   'First Steps',   '🎯', 'Completed your first quiz'),
  B('quiz_10',    'quizzes', 1, 'quizzes', 10,  'Committed',     '🔟', 'Completed 10 quizzes'),
  B('quiz_25',    'quizzes', 2, 'quizzes', 25,  'Dedicated',     '💼', 'Completed 25 quizzes'),
  B('quiz_50',    'quizzes', 3, 'quizzes', 50,  'Quiz Legend',   '🏅', 'Completed 50 quizzes'),
  B('quiz_100',   'quizzes', 4, 'quizzes', 100, 'Centurion',     '💎', 'Completed 100 quizzes'),

  // Improvement: topics where a later attempt beat the first
  B('improve_1',  'improve', 1, 'improvedTopics', 1,  'Comeback',       '📈', 'Beat your first score on a topic'),
  B('improve_5',  'improve', 2, 'improvedTopics', 5,  'Improver',       '📊', 'Beat your first score on 5 topics'),
  B('improve_15', 'improve', 3, 'improvedTopics', 15, 'Always Better',  '🧗', 'Beat your first score on 15 topics'),
  B('improve_30', 'improve', 4, 'improvedTopics', 30, 'Growth Mindset', '🌱', 'Beat your first score on 30 topics'),

  // Big leaps: biggest gain over the first attempt on any topic (percentage points)
  B('leap_20', 'leap', 1, 'bestLeap', 20, 'Step Up',     '🪜', 'Improved a topic by 20 points'),
  B('leap_35', 'leap', 2, 'bestLeap', 35, 'Big Leap',    '🦘', 'Improved a topic by 35 points'),
  B('leap_50', 'leap', 3, 'bestLeap', 50, 'Turnaround',  '🔄', 'Improved a topic by 50 points'),

  // Mastery: distinct topics scored 80%+
  B('master_1',  'mastery', 1, 'masteredTopics', 1,  'Nailed It',     '✅', 'Scored 80%+ on a topic'),
  B('master_5',  'mastery', 2, 'masteredTopics', 5,  'Topic Tamer',   '🎓', 'Scored 80%+ on 5 different topics'),
  B('master_15', 'mastery', 3, 'masteredTopics', 15, 'Subject Ace',   '🥇', 'Scored 80%+ on 15 different topics'),
  B('master_30', 'mastery', 4, 'masteredTopics', 30, 'Grand Master',  '👑', 'Scored 80%+ on 30 different topics'),

  // High scores
  B('high_scorer', 'scores', 1, 'highScores', 5,  'High Achiever', '🌟', 'Scored 80%+ five times'),
  B('high_20',     'scores', 2, 'highScores', 20, 'Consistent',    '✨', 'Scored 80%+ twenty times'),
  B('high_50',     'scores', 3, 'highScores', 50, 'Top Form',      '💫', 'Scored 80%+ fifty times'),

  // Perfect scores
  B('perfect_score', 'perfect', 1, 'perfectScores', 1,  'Perfectionist', '💯', 'Scored 100% on a quiz'),
  B('perfect_5',     'perfect', 2, 'perfectScores', 5,  'Flawless',      '💠', 'Scored 100% five times'),
  B('perfect_15',    'perfect', 3, 'perfectScores', 15, 'Untouchable',   '🔱', 'Scored 100% fifteen times'),

  // Breadth: distinct subjects
  B('subjects_2', 'subjects', 1, 'subjects', 2, 'Branching Out', '🌿', 'Revised 2 different subjects'),
  B('subjects_4', 'subjects', 2, 'subjects', 4, 'All-Round',     '🌍', 'Revised 4 different subjects'),
  B('subjects_6', 'subjects', 3, 'subjects', 6, 'Polymath',      '🪐', 'Revised 6 different subjects'),

  // Written answers
  B('pen_to_paper', 'written', 1, 'writtenQuizzes', 1,  'Pen to Paper', '✏️', 'Finished a quiz with written answers'),
  B('wordsmith',    'written', 2, 'writtenQuizzes', 5,  'Wordsmith',    '🖋️', 'Finished 5 quizzes with written answers'),
  B('essayist',     'written', 3, 'writtenQuizzes', 15, 'Essayist',     '📜', 'Finished 15 quizzes with written answers'),
  B('writer_ace',   'written', 4, 'writtenHigh',    5,  'Written Ace',  '🏆', 'Scored 80%+ on 5 quizzes with written answers'),

  // Question types
  B('all_rounder', 'types', 1, 'typesTried', 5,      'All-Rounder', '🧩', 'Tried every question type'),
  B('mix_master',  'types', 2, 'fullMixQuizzes', 1,  'Mix Master',  '🎨', 'Finished a quiz with all 5 question types'),
  B('mix_10',      'types', 3, 'fullMixQuizzes', 10, 'Mix Pro',     '🎭', 'Finished 10 quizzes with all 5 question types'),

  // Mind maps
  B('first_mindmap', 'mindmaps', 1, 'mindmaps', 1,  'Map Reader',     '🗺️', 'Viewed your first mind map'),
  B('mindmap_10',    'mindmaps', 2, 'mindmaps', 10, 'Visual Learner', '🕸️', 'Viewed 10 mind maps'),
  B('mindmap_30',    'mindmaps', 3, 'mindmaps', 30, 'Cartographer',   '🧭', 'Viewed 30 mind maps'),

  // Learning: key points marked as learnt
  B('learn_10',  'learner', 1, 'pointsLearned', 10,  'Curious Mind',      '🧠', 'Marked 10 key points as learnt'),
  B('learn_50',  'learner', 2, 'pointsLearned', 50,  'Knowledge Builder', '🧱', 'Marked 50 key points as learnt'),
  B('learn_150', 'learner', 3, 'pointsLearned', 150, 'Walking Textbook',  '📘', 'Marked 150 key points as learnt'),
  B('learn_300', 'learner', 4, 'pointsLearned', 300, 'Encyclopedia',      '🏛️', 'Marked 300 key points as learnt'),

  // Learning: whole topics learnt
  B('topic_done_1',  'topicsDone', 1, 'topicsLearned', 1,  'Topic Complete',  '📗', 'Learnt every point in a topic'),
  B('topic_done_5',  'topicsDone', 2, 'topicsLearned', 5,  'Topic Collector', '📚', 'Learnt every point in 5 topics'),
  B('topic_done_15', 'topicsDone', 3, 'topicsLearned', 15, 'Master of Topics','🎓', 'Learnt every point in 15 topics'),

  // Learning: cheat sheets read
  B('sheet_1',  'sheets', 1, 'cheatSheets', 1,  'Quick Reference', '📄', 'Read your first cheat sheet'),
  B('sheet_5',  'sheets', 2, 'cheatSheets', 5,  'Note Taker',      '🗒️', 'Read 5 different cheat sheets'),
  B('sheet_15', 'sheets', 3, 'cheatSheets', 15, 'Revision Pro',    '📑', 'Read 15 different cheat sheets'),

  // Review today (spaced repetition)
  B('review_1',   'review', 1, 'reviews', 1,   'Comeback',       '🔁', 'Finish your first review'),
  B('review_10',  'review', 2, 'reviews', 10,  'Memory Builder', '🧱', 'Finish 10 reviews'),
  B('review_30',  'review', 3, 'reviews', 30,  'Steel Trap',     '🪤', 'Finish 30 reviews'),
  B('review_100', 'review', 4, 'reviews', 100, 'Elephant',       '🐘', 'Finish 100 reviews'),
  B('memory_25',  'memory', 1, 'longTerm', 25,  'Locked In',     '🔒', '25 questions remembered for 2 weeks or more'),
  B('memory_100', 'memory', 2, 'longTerm', 100, 'The Vault',     '🏦', '100 questions remembered for 2 weeks or more'),
  B('memory_250', 'memory', 3, 'longTerm', 250, 'Encyclopedia',  '📚', '250 questions remembered for 2 weeks or more'),

  // Learning: time spent studying (Learn screen: map, learn panel, cards, cheat sheets)
  B('study_30',  'study', 1, 'studyMins', 30,  'Bookworm',        '📖', '30 minutes of studying'),
  B('study_120', 'study', 2, 'studyMins', 120, 'Deep Diver',      '🤿', '2 hours of studying'),
  B('study_300', 'study', 3, 'studyMins', 300, 'Study Champion',  '🥇', '5 hours of studying'),
  B('study_600', 'study', 4, 'studyMins', 600, 'Scholar',         '🦉', '10 hours of studying'),

  // Levels
  B('level_explorer', 'levels', 1, 'level', 2, 'Explorer', '🧭', 'Reached Explorer level'),
  B('level_scholar',  'levels', 1, 'level', 3, 'Scholar',  '📚', 'Reached Scholar level'),
  B('level_expert',   'levels', 2, 'level', 4, 'Expert',   '🔬', 'Reached Expert level'),
  B('level_master',   'levels', 3, 'level', 5, 'Master',   '⭐', 'Reached Master level'),
  B('level_legend',   'levels', 4, 'level', 6, 'Legend',   '🏆', 'Reached Legend level'),
];

/* ── Badges that keep going (FB-116, Dec 2026) ───────────────
   Past a family's top tier, its top badge can be earned again and again:
   "Centurion ×2" at 200 quizzes, ×3 at 300… These are made on the fly from
   REPEATS, so there's no end. Ids are `<base>__<n>` (n = 2, 3, …) and are
   saved in users.badges like any other. They lean on goals, mastery and
   review rather than sheer volume. `quiet` repeats get a small toast, not
   the full pop. The Levels family instead gets a badge for each new rank
   (Reef Diver, Kelp Ranger…), then one every 5 levels as a Kraken. */
const tx = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const REPEATS = {
  days:     { base: 'days_50',      metric: 'studyDays',      first: 75,   step: 25,   desc: n => `Revised on ${n} different days` },
  weekly:   { base: 'wgoal_12',     metric: 'weeksMet',       first: 24,   step: 12,   desc: n => `Hit your weekly goal in ${n} weeks` },
  plan:     { base: 'goal_30',      metric: 'goalsHit',       first: 60,   step: 30,   desc: n => `Hit your daily study goal ${n} times` },
  time:     { base: 'time_1500',    metric: 'totalMins',      first: 3000, step: 1500, desc: n => `${Math.round(n / 60)} hours of revision in total` },
  week:     { base: 'week_420',     metric: 'bigWeeks',       first: 2,    step: 1,    desc: n => `7 hours of revision in a week, in ${n} different weeks` },
  quizzes:  { base: 'quiz_100',     metric: 'quizzes',        first: 200,  step: 100,  desc: n => `Completed ${n} quizzes` },
  improve:  { base: 'improve_30',   metric: 'improvedTopics', first: 45,   step: 15,   desc: n => `Beat your first score on ${n} topics` },
  leap:     { base: 'leap_50',      metric: 'bigLeaps',       first: 2,    step: 1,    desc: n => `Improved ${n} topics by 50 points or more` },
  mastery:  { base: 'master_30',    metric: 'masteredTopics', first: 45,   step: 15,   desc: n => `Scored 80%+ on ${n} different topics` },
  scores:   { base: 'high_50',      metric: 'highScores',     first: 100,  step: 50,   desc: n => `Scored 80%+ ${n} times` },
  perfect:  { base: 'perfect_15',   metric: 'perfectScores',  first: 30,   step: 15,   desc: n => `Scored 100% ${n} times` },
  subjects: { base: 'subjects_6',   metric: 'subjects',       first: 8,    step: 2,    desc: n => `Revised ${n} different subjects` },
  written:  { base: 'writer_ace',   metric: 'writtenHigh',    first: 10,   step: 5,    desc: n => `Scored 80%+ on ${n} quizzes with written answers` },
  types:    { base: 'mix_10',       metric: 'fullMixQuizzes', first: 20,   step: 10,   desc: n => `Finished ${n} quizzes with all 5 question types` },
  mindmaps: { base: 'mindmap_30',   metric: 'mindmaps',       first: 60,   step: 30,   desc: n => `Viewed ${n} mind maps` },
  learner:  { base: 'learn_300',    metric: 'pointsLearned',  first: 450,  step: 150,  desc: n => `Marked ${n} key points as learnt` },
  topicsDone: { base: 'topic_done_15', metric: 'topicsLearned', first: 25, step: 10,   desc: n => `Learnt every point in ${n} topics` },
  sheets:   { base: 'sheet_15',     metric: 'cheatSheets',    first: 30,   step: 15,   desc: n => `Read ${n} different cheat sheets` },
  review:   { base: 'review_100',   metric: 'reviews',        first: 200,  step: 100,  desc: n => `Finished ${n} reviews` },
  memory:   { base: 'memory_250',   metric: 'longTerm',       first: 500,  step: 250,  desc: n => `${n} questions remembered for 2 weeks or more` },
  league:   { base: 'league_40',    metric: 'leagueWins',     first: 60,   step: 20,   desc: n => `Won ${n} weeks in your friends league` },
  tide:     { base: 'tide_100',     metric: 'fullTides',      first: 150,  step: 50,   desc: n => `${n} Full tides` },
  study:    { base: 'study_600',    metric: 'studyMins',      first: 1200, step: 600,  desc: n => `${Math.round(n / 60)} hours of studying` },
};
Object.values(REPEATS).forEach(r => { r.quiet = true; });

const REPEAT_RE = /^(.+)__(\d+)$/;
// Repeat n (2, 3, …) of a family: the badge object
function repeatBadge(fam, n) {
  const r = REPEATS[fam]; if (!r) return null;
  const base = BADGES.find(b => b.id === r.base); if (!base) return null;
  const target = r.first + (n - 2) * r.step;
  return { id: `${r.base}__${n}`, family: fam, tier: 5, metric: r.metric, target, name: `${base.name} ×${n}`, icon: base.icon, desc: r.desc(target), repeat: n, base: r.base, quiet: true };
}
// Rank badges for the Levels family: one per new rank, then every 5 levels as a Kraken
function rankBadge(i) {
  const lvl = rankLevel(i);
  const k = Math.min(i, RANKS.length - 1), rank = RANKS[k];
  const extra = i - (RANKS.length - 1);   // Krakens after the first
  const name = extra > 0 ? `${rank.name} ×${extra + 1}` : rank.name;
  return { id: `rank__${i + 1}`, family: 'levels', tier: 5, metric: 'level', target: lvl, name, icon: rank.icon, desc: `Reached level ${lvl}${extra > 0 ? '' : ` and the ${rank.name} rank`}`, rank: true, ringColour: rank.colour };
}
// Any badge by id, including repeats and ranks
export function badgeById(id) {
  const b = BADGES.find(x => x.id === id); if (b) return b;
  const rk = /^rank__(\d+)$/.exec(id || '');
  if (rk) return rankBadge(Number(rk[1]) - 1);
  const m = REPEAT_RE.exec(id || ''); if (!m) return null;
  const fam = Object.keys(REPEATS).find(f => REPEATS[f].base === m[1]);
  return fam ? repeatBadge(fam, Number(m[2])) : null;
}
// The earned repeats and rank badges, plus the next one in each chain
function extraBadges(metrics, saved) {
  const out = [];
  // A chain only starts once its top badge is earned
  const has = id => { const b = BADGES.find(x => x.id === id); return saved.has(id) || (b && (metrics[b.metric] || 0) >= b.target); };
  Object.keys(REPEATS).forEach(fam => {
    const r = REPEATS[fam], v = metrics[r.metric] || 0;
    if (!has(r.base)) return;
    for (let n = 2; ; n++) {
      const b = repeatBadge(fam, n); if (!b) break;
      out.push(b);
      if (v < b.target && !saved.has(b.id)) break;   // the next to aim for
      if (n > 500) break;
    }
  });
  const lv = metrics.level || 0;
  if (has('level_legend')) for (let i = 0; ; i++) {
    const b = rankBadge(i); out.push(b);
    if (lv < b.target && !saved.has(b.id)) break;
    if (i > 500) break;
  }
  return out;
}
export const isQuietBadge = id => !!badgeById(id)?.quiet;

export const QUESTION_TYPES = ['mcq', 'tf', 'fill', 'match', 'short'];

/* ── Metrics: everything badges are measured against ──────── */
function sessionSecs(s) {
  if (typeof s.secondsSpent === 'number') return s.secondsSpent;
  return (s.minutesSpent || 0) * 60;
}
function localDayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function weekStartKey(ts) {
  const d = new Date(ts);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return monday.getTime();
}

/* Study time (Learn screen: map, learn panel, cards, cheat sheets) is stored per day
   and subject:  study = { 'YYYY-MM-DD': { subjectId: seconds } },
   studySubjects = { subjectId: 'Subject name' }.  This turns it into a list. */
// When a student last worked in the app (learning, cards, quizzes, reviews).
// lastActiveAt is the exact time (saved from Nov 2026 on); older records only
// have quiz times and a per-day study total, so a day with only learning has
// no clock time. Returns { t, exact } (t = 0 if never).
export function lastActive(profile) {
  const p = profile || {};
  const rev = p.lastRevisionDate ? new Date(p.lastRevisionDate).getTime() || 0 : 0;
  const exact = Math.max(0, Number(p.lastActiveAt) || 0, rev, ...(p.sessions || []).map(s => s.date || 0));
  const days = Object.keys(p.study || {}).filter(d => Object.values(p.study[d] || {}).some(v => v > 0)).sort();
  let dayT = 0;
  if (days.length) { const [y, m, d] = days[days.length - 1].split('-').map(Number); dayT = new Date(y, m - 1, d, 12).getTime(); }
  const sod = t => { const x = new Date(t); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
  if (exact && (!dayT || sod(exact) >= sod(dayT))) return { t: exact, exact: true };
  return { t: dayT, exact: false };
}
// "12 min ago", "Today 19:42", "Yesterday 19:42", "Tue 19:42", "3 Nov, 19:42"
// (no clock time when it isn't known)
export function lastActiveText(info, never = 'Never') {
  const { t, exact } = info || {};
  if (!t) return never;
  const sod = x => { const d = new Date(x); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const days = Math.round((sod(Date.now()) - sod(t)) / 86400000);
  const time = exact ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const mins = Math.round((Date.now() - t) / 60000);
  if (days <= 0) return exact ? (mins < 60 ? `${Math.max(1, mins)} min ago` : `Today ${time}`) : 'Today';
  if (days === 1) return exact ? `Yesterday ${time}` : 'Yesterday';
  if (days < 7) { const wd = new Date(t).toLocaleDateString('en-GB', { weekday: 'short' }); return exact ? `${wd} ${time}` : wd; }
  const dt = new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return exact ? `${dt}, ${time}` : dt;
}

// Last login, for parents (Dec 2026): when the student last opened the app
// (lastSeenAt, saved by auth.js) or last revised, whichever is later.
// Practice mode and View as never count. lastSeenAt is recorded from 1 Dec 2026.
const SEEN_FROM = new Date(2026, 11, 1).getTime();
export function lastLogin(profile) {
  const p = profile || {};
  const seen = Number(p.lastSeenAt) || 0;
  const la = lastActive(p);
  const t = Math.max(seen, la.t || 0);
  return { t, exact: seen >= (la.t || 0) ? !!seen : la.exact };
}
export function lastLoginText(profile) {
  const info = lastLogin(profile);
  if (!info.t) return (Number(profile?.createdAt) || 0) && Number(profile.createdAt) < SEEN_FROM ? 'Not logged in since 1 Dec' : 'Not logged in yet';
  const txt = lastActiveText(info).replace(/^(Today|Yesterday)/, w => w.toLowerCase());
  return `Last logged in ${txt}`;
}

export function studyEntries(profile) {
  const out = [], names = profile.studySubjects || {};
  Object.entries(profile.study || {}).forEach(([day, subs]) => {
    const [y, m, d] = day.split('-').map(Number);
    if (!y || !m || !d) return;
    const date = new Date(y, m - 1, d, 12).getTime();   // midday that day, local time
    Object.entries(subs || {}).forEach(([sid, secs]) => {
      if (secs > 0) out.push({ date, day, subjectId: sid, subject: names[sid] || 'Other', secs });
    });
  });
  return out;
}

export function computeMetrics(profile) {
  const sessions = (profile.sessions || []).slice().sort((a, b) => (a.date || 0) - (b.date || 0));
  const days = new Set(), weeks = {}, subjects = new Set(), mastered = new Set(), typesTried = new Set();
  const firstByTopic = {}, bestGainByTopic = {};
  let totalSecs = 0, highScores = 0, perfectScores = 0, writtenQuizzes = 0, writtenHigh = 0, fullMixQuizzes = 0;

  sessions.forEach(s => {
    const pct = s.pct || 0;
    const secs = sessionSecs(s);
    totalSecs += secs;
    if (s.date) {
      days.add(localDayKey(s.date));
      const wk = weekStartKey(s.date);
      weeks[wk] = (weeks[wk] || 0) + secs;
    }
    if (s.subject) subjects.add(s.subject);
    if (pct >= 80) highScores++;
    if (pct === 100) perfectScores++;

    // A review mixes topics, so it doesn't count towards topic mastery or improvement
    if (!s.review) {
      const topicKey = s.topicId || `${s.subject || ''}|${s.topic || ''}`;
      if (pct >= 80) mastered.add(topicKey);
      if (!(topicKey in firstByTopic)) firstByTopic[topicKey] = pct;
      else bestGainByTopic[topicKey] = Math.max(bestGainByTopic[topicKey] || 0, pct - firstByTopic[topicKey]);
    }

    const types = s.types || [];
    types.forEach(t => typesTried.add(t));
    if (types.includes('short')) { writtenQuizzes++; if (pct >= 80) writtenHigh++; }
    if (QUESTION_TYPES.every(t => types.includes(t))) fullMixQuizzes++;
  });

  // Study time counts towards time, days and weeks too
  let studySecs = 0;
  studyEntries(profile).forEach(e => {
    studySecs += e.secs; totalSecs += e.secs;
    days.add(localDayKey(e.date));
    const wk = weekStartKey(e.date);
    weeks[wk] = (weeks[wk] || 0) + e.secs;
    subjects.add(e.subject);
  });
  const pointsLearned = Object.values(profile.learned || {}).reduce((a, ids) => a + (ids || []).length, 0);

  const gains = Object.values(bestGainByTopic);
  const weekMins = Object.values(weeks).map(x => Math.floor(x / 60));
  const wk = weekInfo(profile);
  return {
    weekStreak:     wk.bestWeekStreak,  // weekly goal badges count your best run of weeks
    weeksMet:       wk.weeksMet,
    quizzes:        sessions.length,
    studyDays:      days.size,
    streak:         bestStreak(profile),   // streak badges count your best run
    totalMins:      Math.floor(totalSecs / 60),
    bestWeekMins:   Math.floor(Math.max(0, ...Object.values(weeks)) / 60),
    bigWeeks:       weekMins.filter(m => m >= 420).length,   // weeks with 7+ hours
    improvedTopics: gains.filter(g => g > 0).length,
    bestLeap:       Math.max(0, ...gains),
    bigLeaps:       gains.filter(g => g >= 50).length,      // topics improved by 50+ points
    masteredTopics: mastered.size,
    highScores, perfectScores,
    subjects:       subjects.size,
    writtenQuizzes, writtenHigh,
    typesTried:     QUESTION_TYPES.filter(t => typesTried.has(t)).length,
    fullMixQuizzes,
    mindmaps:       profile.mindmapsViewed || 0,
    studyMins:      Math.floor(studySecs / 60),
    pointsLearned,
    topicsLearned:  (profile.topicsCompleted || []).length,
    cheatSheets:    (profile.cheatSheetsViewed || []).length,
    reviews:        sessions.filter(s => s.review).length,
    repairsDone:    profile.repairsDone || 0,
    goalsHit:       Object.keys(profile.planGoals || {}).length,
    examRun:        examRun(profile.planGoals || {}),
    shieldsUsed:    profile.shieldsUsed || 0,
    longTerm:       Object.values(profile.srs || {}).filter(e => e && e.b >= 3).length,
    level:          getLevelInfo(profile.xp || 0).current.level,
    fullTides:      profile.tideFull || 0,
    leagueWins:     profile.leagueWins || 0,
  };
}

// Longest run of consecutive days with the goal hit during an exam push
function examRun(goals) {
  const days = Object.entries(goals).filter(([, l]) => l === 'push' || l === 'final').map(([d]) => d).sort();
  let best = 0, run = 0, prev = null;
  days.forEach(d => {
    const t = new Date(d + 'T12:00:00').getTime();
    run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  });
  return best;
}

/* Progress towards each badge, for display */
export function badgeProgress(profile) {
  const m = computeMetrics(profile);
  const earned = new Set(profile.badges || []);
  return [...BADGES, ...extraBadges(m, earned)].map(b => {
    const value = Math.min(m[b.metric] || 0, b.target);
    return { ...b, value, earned: earned.has(b.id) || value >= b.target, pct: Math.round(value / b.target * 100) };
  });
}

/* ── Badge checker ───────────────────────────────────────── */
// quiz.html saves the new session before calling awardXp, so it is
// already in profile.sessions. A mind map view is counted here.
export function checkBadges(profile, newSessionPct, source) {
  const earned      = new Set(profile.badges || []);
  const newlyEarned = [];
  const metrics = computeMetrics({
    ...profile,
    mindmapsViewed: (profile.mindmapsViewed || 0) + (source === 'mindmap' ? 1 : 0),
  });
  [...BADGES, ...extraBadges(metrics, earned)].forEach(b => {
    if (!earned.has(b.id) && (metrics[b.metric] || 0) >= b.target) {
      earned.add(b.id);
      newlyEarned.push(b.id);
    }
  });
  return { badges: [...earned], newlyEarned };
}


/* ── Main award function ─────────────────────────────────── */
export async function awardXp(uid, source, options = {}) {
  // source: 'quiz' | 'mindmap' | 'time' | 'learn' | 'cheatsheet'
  // options: { pct, minutes }
  const [snap] = await Promise.all([getDoc(doc(db, 'users', uid)), loadStreakSettings(), loadPlanSettings()]);
  if (!snap.exists()) return null;
  const profile = snap.data();

  let xpGained = 0;

  if (source === 'quiz') {
    xpGained = calcQuizXp(options.pct || 0);
  } else if (source === 'mindmap') {
    xpGained = XP.MINDMAP_VIEW;
  } else if (source === 'time') {
    xpGained = Math.floor((options.minutes || 0) / 5) * XP.TIME_PER_5MIN;
  } else if (source === 'learn') {
    xpGained = XP.LEARN_POINT;
  } else if (source === 'cheatsheet') {
    xpGained = XP.CHEATSHEET;
  }

  let { streak, lastRevisionDate, streakBonus, shields, shieldUsed, streakRepair } = updateStreak(profile);
  xpGained += streakBonus;

  // Winning a lost streak back: an hour of revision today
  let repaired = false, repairsDone = profile.repairsDone || 0, lastRepairDay = profile.lastRepairDay || null;
  if (streakRepair && streakRepair.day === isoDay() && !streakRepair.done && repairProgress(profile).done) {
    streak = Math.max(streak, streakRepair.from + 1);
    streakRepair = { ...streakRepair, done: true };
    repaired = true; repairsDone += 1; lastRepairDay = streakRepair.day;
    xpGained += REPAIR.BONUS_XP;
    logEvent('study.repair', { target: `${streak}-day streak`, detail: 'Won back with an hour of revision' });
  }
  const shieldsUsed = (profile.shieldsUsed || 0) + (shieldUsed ? shieldUsed.count : 0);

  // Study plan: hit today's goal for the first time → bonus XP
  const today = planDay();
  let goalHit = null;
  const planGoals = { ...(profile.planGoals || {}) };
  if (!planGoals[today]) {
    const g = goalStatus(profile, today);
    if (g.done) { goalHit = g.level; planGoals[today] = g.level; xpGained += GOAL_XP; }
  }

  const newXp   = (profile.xp || 0) + xpGained;
  const oldLevel = getLevelInfo(profile.xp || 0).current;
  const newLevel = getLevelInfo(newXp).current;
  const levelledUp = newLevel.level > oldLevel.level;

  // Check badges (pass updated xp for level checks)
  const profileForBadges = { ...profile, xp: newXp, streak, repairsDone, shieldsUsed, planGoals, sessions: profile.sessions || [] };
  const { badges, newlyEarned } = checkBadges(
    profileForBadges,
    options.pct || 0,
    source
  );

  const mindmapsViewed = source === 'mindmap'
    ? (profile.mindmapsViewed || 0) + 1
    : (profile.mindmapsViewed || 0);

  // Write to Firestore
  const updates = {
    xp: newXp,
    level: newLevel.level,
    streak,
    bestStreak: Math.max(bestStreak(profile), streak),
    lastRevisionDate,
    lastActiveAt: Date.now(),
    badges,
    mindmapsViewed,
    shields,
    shieldsUsed,
    streakRepair: streakRepair || null,
    repairsDone,
    lastRepairDay,
  };
  if (shieldUsed) updates.lastShieldUsed = shieldUsed;
  if (goalHit) updates[`planGoals.${today}`] = goalHit;

  await updateDoc(doc(db, 'users', uid), updates);
  // Keep the parent's summary copy in step (used on the child cards)
  if (profile.parentUid) {
    updateDoc(doc(db, 'users', profile.parentUid, 'children', uid),
      { streak, lastRevisionDate, lastActiveAt: Date.now(), xp: newXp, level: newLevel.level, shields, streakRepair: streakRepair || null }).catch(() => {});
  }

  return {
    xpGained,
    streakBonus,
    newXp,
    newLevel,
    oldLevel,
    levelledUp,
    streak,
    repaired,
    shieldUsed,
    goalHit,
    newlyEarned,
    badges,
  };
}
