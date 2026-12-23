// ============================================================
// LOBE LIMPET: "Your subjects": level, subjects and exam boards first,
// then the matching Lobe Limpet packs (Medly gap 2, 7 Dec 2026)
//
//   openSubjectSetup   the student's dialog (hub: first visit with no packs,
//       the "Tell us your subjects" card, Add revision). Saves the packs it
//       adds (groupIds, selfPackIds, packIds), users.studyProfile, and a
//       subjectRequests entry for each subject we don't have yet.
//   mountSubjectChooser  the same questions inline, for the parent's Add a
//       student step 2: it ticks the matching packs in the pack list below.
//   matchPick        one subject → ready (exact pack), close (same subject on
//       another board, or board not sure) or none (not on Lobe Limpet yet)
//   newlyReady       requested subjects that now have a pack (hub card)
//   requestSubject   subjectRequests/{uid}_{key}: one per person per subject
//   declinedNotes    requests Cary marked "Won't build" or "We'll build it"
//       with a message for the student (hub card, shown once; seen saved as
//       dn / pn on the subject). Built ones show as "X is here".
//
// Whole subjects come from Lobe Limpet packs that Cary builds; a student's
// own packs are for smaller things (a topic, homework, class notes), so a
// missing subject is "Request this subject", with "make a topic from your
// class notes" as the smaller route.
//
// Levels with no set syllabus (KS3, Dec 2026): each school picks its own
// topics, so subjects without a pack aren't shown one by one as "Not here
// yet". They share one panel (ownPanelHtml), and the student goes straight on
// to making a first topic from class notes (firstTopicHtml, firstTopicUrl).
//
// users.studyProfile = { v: 1, level, by: 'student' | 'parent', at,
//   subjects: [{ s: subject, b: board, t: tier, st, p: packId }] }
//   st: added (exact pack) · close (took another board's pack) ·
//       requested (asked for it) · none (not asked) · skipped (unticked)
//   dn: 1 once they've seen a "won't build" message for that subject
//   pn: 1 once they've seen a "we'll build it" message
//   l: the subject's own level, when it differs from the profile's (asked
//      for from Make revision, e.g. an A level subject on a GCSE profile)
// No change to users rules (studyProfile is the student's own field).
// ============================================================

import { db } from './firebase-config.js?v=20261223g';
import { listPacks, flatPackIds } from './packs.js?v=20261223g';
import { packMeta } from './pack-picker.js?v=20261223g';
import { logEvent } from './log.js?v=20261223g';
import { subjectTile } from './subject-icon.js?v=20261223g';
import { academicYear } from './school-year.js?v=20261223g';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ── What we ask ─────────────────────────────────────────── */
export const SETUP_LEVELS = [
  ['Year 6', 'Year 6 / P7 (end of primary)'], ['KS3', 'KS3 (Years 7 to 9)'], ['GCSE', 'GCSE'], ['A level', 'A level or AS'],
  ['National 5', 'National 5'], ['Higher', 'Higher'], ['Other', 'Something else'],
];
const LEVEL_NAME = Object.fromEntries(SETUP_LEVELS);
export const SUBJECTS = {
  'Year 6': ['Maths', 'Reading', 'Grammar, punctuation and spelling', 'Science'],
  KS3: ['Maths', 'English', 'Science', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'French', 'Spanish', 'German', 'Computing', 'Religious Studies'],
  GCSE: ['Maths', 'English Language', 'English Literature', 'Combined Science', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography',
    'French', 'Spanish', 'German', 'Computer Science', 'Religious Studies', 'Business', 'Economics', 'Psychology', 'Sociology',
    'Media Studies', 'Physical Education', 'Design and Technology', 'Drama', 'Music', 'Art and Design', 'Statistics', 'Food Preparation and Nutrition'],
  'A level': ['Maths', 'Further Maths', 'Biology', 'Chemistry', 'Physics', 'Psychology', 'Economics', 'Business', 'History', 'Geography',
    'English Literature', 'English Language', 'Sociology', 'Media Studies', 'Politics', 'Computer Science', 'Religious Studies', 'Law',
    'French', 'Spanish', 'German', 'Physical Education', 'Film Studies', 'Art and Design'],
  'National 5': ['Maths', 'Applications of Maths', 'English', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'Modern Studies',
    'Business Management', 'Computing Science', 'French', 'Spanish'],
  Higher: ['Maths', 'Applications of Maths', 'English', 'Biology', 'Chemistry', 'Physics', 'Human Biology', 'History', 'Geography',
    'Modern Studies', 'Psychology', 'Business Management', 'Computing Science', 'French', 'Spanish'],
  Other: [],
};
export const BOARDS = ['AQA', 'Edexcel', 'OCR', 'Eduqas', 'WJEC', 'CCEA'];
export const NOT_SURE = 'Not sure';
// Levels where the exam board decides the pack; Scottish levels are always SQA
const askBoard = level => level === 'GCSE' || level === 'A level';
const fixedBoard = level => (level === 'National 5' || level === 'Higher') ? 'SQA' : '';
// GCSE subjects sat at Foundation or Higher tier (asked, not used to match: packs cover both)
const TIERED = ['maths', 'combined science', 'biology', 'chemistry', 'physics'];
export const askTier = (level, subject) => level === 'GCSE' && TIERED.includes(normSubject(subject));

// From the school year a parent chose (school-year.js) to a level here
export function levelFromYear(y = '') {
  const m = /^Year (\d+)$/.exec(y);
  if (m) { const n = +m[1]; return n <= 6 ? 'Year 6' : n <= 9 ? 'KS3' : n <= 11 ? 'GCSE' : 'A level'; }
  if (/^P\d$/.test(y)) return 'Year 6';
  if (/^S[1-3]$/.test(y)) return 'KS3';
  if (y === 'S4') return 'National 5';
  if (/^S[56]$/.test(y)) return 'Higher';
  if (y === 'College or university' || y === 'Adult learner' || y === 'Other') return 'Other';
  return '';
}

// Levels where the school, not an exam board, decides the topics
export const ownTopics = level => level === 'KS3';
const OWN_YEARS = ['Year 7', 'Year 8', 'Year 9', 'S1', 'S2', 'S3'];
// Subjects a KS3 student chose that have no ready-made pack: they make their own topics for these
export function ownSubjects(profile = {}) {
  const sp = profile.studyProfile;
  return (sp?.subjects || []).filter(x => ownTopics(x.l || sp.level) && x.st !== 'added').map(x => x.s);
}
// Class notes for one subject, with the pack and subject filled in (admin.html openClassNotesStart)
export const firstTopicUrl = subject => `admin.html?mine=student&start=classnotes&newsubject=${encodeURIComponent(subject)}`;
const isScience = s => ['science', 'biology', 'chemistry', 'physics', 'combined science'].includes(normSubject(s));
// One button per subject, then the smaller ways in
export function firstTopicHtml(subjects) {
  return `<div class="sx-first">${subjects.map(s => `<a class="sx-first-b" href="${esc(firstTopicUrl(s))}">${subjectTile(s)}<b>${esc(s)}</b><span class="sx-first-a"><i data-icon="plus"></i> Add a topic</span></a>`).join('')}</div>
    <div class="sx-hint" style="margin-top:10px">Snap your class notes, a worksheet or a revision list, and it becomes notes to learn and a quiz. No notes to hand? The topic's name is enough.</div>
    <div class="sx-also"><span>Or start with</span>
      ${subjects.some(isScience) ? '<a href="ks3-science-quiz.html">A quick Science quiz</a>' : ''}
      <a href="cards.html?new=1">Your own flashcards</a></div>`;
}

/* ── Matching ────────────────────────────────────────────── */
const SYN = {
  mathematics: 'maths', math: 'maths', 'further mathematics': 'further maths', media: 'media studies',
  re: 'religious studies', 'religious education': 'religious studies', rs: 'religious studies',
  pe: 'physical education', 'business studies': 'business', 'computing science': 'computer science',
  'english reading': 'reading', 'spag': 'grammar punctuation and spelling', gps: 'grammar punctuation and spelling',
  'grammar punctuation spelling': 'grammar punctuation and spelling', 'combined science trilogy': 'combined science',
  'combined science synergy': 'combined science', 'science trilogy': 'combined science',
};
// "A level Economics A" → "economics", "Combined Science: Trilogy" → "combined science"
export function normSubject(s) {
  let x = String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(gcse|igcse|a level|as level|ks2|ks3|sats?)\b/g, ' ').replace(/\s+/g, ' ').trim();
  x = x.replace(/ [ab]$/, '');                       // Economics A, Biology B
  return SYN[x] || x;
}
const SCHOOL = ['Year 6', 'KS3', 'GCSE', 'AS level', 'A level', 'National 5', 'Higher'];
function levelFits(packLevel, level) {
  if (level === 'A level') return packLevel === 'A level' || packLevel === 'AS level';
  if (level === 'Other') return !SCHOOL.includes(packLevel);
  return packLevel === level;
}
function subjectFits(packSubject, subject, level) {
  const a = normSubject(packSubject), b = normSubject(subject);
  if (!a || !b) return false;
  if (a === b) return true;
  // "Something else": "driving theory" finds "Driving Theory Test"
  return level === 'Other' && b.length >= 4 && (a.includes(b) || b.includes(a));
}
// Year 6 SATs packs: Grammar, punctuation and spelling and Reading both have the subject
// "English", so the subject comes from the pack name ("Year 6 SATs Reading (KS2)" → reading).
// "English" finds both; "spelling", "grammar" or "punctuation" find the GPS pack.
export function y6Fits(p, subject) {
  const m = packMeta(p);
  if (m.level !== 'Year 6') return false;
  const a = normSubject(String(p.name || '').replace(/^Year 6\s*(SATs)?\s*/i, '')) || normSubject(m.subject);
  const b = normSubject(subject);
  if (!a || !b) return false;
  if (a === b) return true;
  if (b === 'english') return a === 'reading' || a === 'grammar punctuation and spelling' || a === 'english';
  if (/^(spelling|grammar|punctuation|grammar and punctuation)$/.test(b)) return a === 'grammar punctuation and spelling';
  return false;
}
// pick: { level, subject, board, tier }; official: Lobe Limpet packs
// → { status: 'ready', pack } | { status: 'close', reason: 'otherBoard' | 'unsure', packs } | { status: 'none' }
export function matchPick(pick, official = []) {
  const same = official.filter(p => { const m = packMeta(p); return levelFits(m.level, pick.level) && (m.level === 'Year 6' ? y6Fits(p, pick.subject) : subjectFits(m.subject, pick.subject, pick.level)); });
  if (!same.length) return { status: 'none' };
  // Full A level before AS; then by name
  same.sort((a, b) => (packMeta(a).level === 'AS level') - (packMeta(b).level === 'AS level') || String(a.name).localeCompare(String(b.name)));
  if (!askBoard(pick.level)) {
    const fb = fixedBoard(pick.level);
    return { status: 'ready', pack: same.find(p => !fb || !packMeta(p).board || packMeta(p).board === fb) || same[0] };
  }
  const board = pick.board && pick.board !== NOT_SURE ? pick.board : '';
  if (board) {
    const exact = same.find(p => packMeta(p).board === board);
    return exact ? { status: 'ready', pack: exact } : { status: 'close', reason: 'otherBoard', packs: same };
  }
  if (same.length === 1 && !packMeta(same[0]).board) return { status: 'ready', pack: same[0] };
  return { status: 'close', reason: 'unsure', packs: same };
}
const boardsText = packs => {
  const b = [...new Set(packs.map(p => packMeta(p).board).filter(Boolean))];
  return b.length <= 1 ? (b[0] || 'another board') : b.slice(0, -1).join(', ') + ' and ' + b[b.length - 1];
};

/* ── Requests ────────────────────────────────────────────── */
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const requestKey = ({ level, subject, board }) => slug(`${level}-${normSubject(subject)}-${board && board !== NOT_SURE ? board : 'any'}`).slice(0, 100);
// The request's id: one per person per subject, and per student when a
// parent asks for one of theirs (so two brothers asking for French are two
// requests). Requests saved before 8 Dec have no "-for-" part.
const forTag = u => String(u || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
export const requestId = (uid, key, forUid = '') => forUid ? `${uid}_${key.slice(0, 78)}-for-${forTag(forUid)}` : `${uid}_${key}`;
// kind: none (we don't have it) or otherBoard (we have it for another board)
export async function requestSubject(uid, { level, subject, board = '', tier = '' }, { role = 'student', kind = 'none', forUid = '' } = {}) {
  const b = board === NOT_SURE ? '' : board || fixedBoard(level);
  await setDoc(doc(db, 'subjectRequests', requestId(uid, requestKey({ level, subject, board: b }), forUid)), {
    uid, role, level, subject: String(subject).slice(0, 80), board: b, tier: tier === NOT_SURE ? '' : tier || '', kind, status: 'open',
    ...(forUid ? { forUid } : {}), at: serverTimestamp(),
  });
}

// A subject asked for outside "Your subjects" (Make revision): added to the
// student's study profile as requested, so their hub says when it's here (or
// shows a "won't build" note). Returns the new studyProfile, or null if it's
// already there.
export function withRequestedSubject(sp, { level, subject, board = '' }, by = 'parent') {
  const base = sp?.subjects ? sp : { v: 1, level, by, at: Date.now(), subjects: [] };
  const same = x => normSubject(x.s) === normSubject(subject) && (x.l || base.level) === level && (x.b || '') === (board || '');
  if (base.subjects.some(same)) return null;
  return { ...base, subjects: [...base.subjects, { s: String(subject).slice(0, 80), b: board || '', st: 'requested', ...(level !== base.level ? { l: level } : {}) }] };
}

/* ── Look ────────────────────────────────────────────────── */
export const SETUP_CSS = `
  .sx { font-family: var(--font-ui); }
  .sx-q { font-weight: 800; font-size: 0.95rem; margin: 16px 0 8px; color: var(--color-text); }
  .sx-q:first-child { margin-top: 0; }
  .sx-q small { display: block; font-weight: 400; font-size: 0.8rem; color: var(--color-text-muted); margin-top: 2px; }
  .sx-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .sx-chip { border: 1.5px solid var(--color-border); background: var(--color-surface); color: var(--color-text); border-radius: 999px; padding: 7px 13px; font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer; line-height: 1.2; }
  .sx-chip:hover { border-color: var(--color-primary); }
  .sx-chip.on { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary, #fff); }
  .sx-chip.on::before { content: '✓ '; }
  .sx-chip.lvl.on::before { content: ''; }
  .sx-add { display: flex; gap: 6px; margin-top: 8px; max-width: 420px; }
  .sx-add input { flex: 1; min-width: 0; font: inherit; font-size: 0.88rem; padding: 8px 12px; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); color: var(--color-text); margin: 0 !important; }
  .sx-add button { white-space: nowrap; }
  .sx-boards { display: grid; gap: 6px; }
  /* Board and tier in columns, so they line up from row to row */
  .sx-brow { display: grid; grid-template-columns: minmax(0, 1fr) 138px; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface); }
  .sx-boards.tiers .sx-brow { grid-template-columns: minmax(0, 1fr) 138px 122px; }
  .sx-brow b { font-size: 0.9rem; overflow-wrap: anywhere; }
  .sx-brow select { font: inherit; font-size: 0.85rem; padding: 6px 8px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); color: var(--color-text); width: 100% !important; min-width: 0; margin: 0 !important; appearance: auto; -webkit-appearance: auto; }
  .sx-hint { font-size: 0.8rem; color: var(--color-text-muted); margin: 6px 0 0; line-height: 1.45; }
  .sx-res { display: grid; gap: 8px; }
  .sx-r { border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; background: var(--color-surface); }
  .sx-r.ready { border-color: var(--color-success, #2e9e6a); }
  .sx-r.close { border-color: var(--color-warning, #d9a400); }
  .sx-r-h { display: flex; align-items: baseline; gap: 8px; font-weight: 700; font-size: 0.92rem; }
  .sx-r-h .sx-tag { margin-left: auto; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; white-space: nowrap; }
  .sx-r.ready .sx-tag { color: var(--color-success, #2e9e6a); }
  .sx-r.close .sx-tag { color: var(--color-warning, #b98a00); }
  .sx-r.none .sx-tag { color: var(--color-text-muted); }
  .sx-r p { margin: 4px 0 6px; font-size: 0.82rem; color: var(--color-text-muted); line-height: 1.45; }
  .sx-opt { display: flex; align-items: flex-start; gap: 8px; font-size: 0.86rem; cursor: pointer; margin-top: 4px; font-weight: 600; }
  .sx-opt input { margin-top: 2px; width: 16px; height: 16px; accent-color: var(--color-primary); flex-shrink: 0; }
  .sx-opt small { display: block; font-weight: 400; color: var(--color-text-muted); font-size: 0.78rem; }
  .sx-own { border: 1.5px solid var(--color-primary); border-radius: 12px; padding: 14px 16px; background: var(--color-primary-glow); }
  .sx-own b.sx-own-h { display: block; font-size: 1rem; margin-bottom: 4px; }
  .sx-own p { margin: 0; font-size: 0.88rem; line-height: 1.5; color: var(--color-text); }
  .sx-tell { margin: 10px 2px 0; }
  .sx-first { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; font-family: var(--font-ui); }
  .sx-first-b { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1.5px solid var(--color-border); border-radius: 12px; background: var(--color-surface-2); color: var(--color-text); text-decoration: none; }
  .sx-first-b:hover, .sx-first-b:focus-visible { border-color: var(--color-primary); }
  .sx-first-b b { flex: 1; font-size: 0.98rem; min-width: 0; overflow-wrap: anywhere; }
  .sx-first-b .sx-first-a { display: inline-flex; align-items: center; gap: 5px; font-size: 0.82rem; font-weight: 700; color: var(--color-primary); white-space: nowrap; }
  .sx-also { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 14px; font-size: 0.88rem; font-family: var(--font-ui); }
  .sx-also span { color: var(--color-text-muted); }
  .sx-also a { font-weight: 600; color: var(--color-primary); }
  .sx-sum { font-size: 0.85rem; color: var(--color-text-muted); margin: 10px 0 0; }
  .sx-dialog.modal-overlay { position: fixed; inset: 0; z-index: 210; background: rgba(10,12,20,0.45); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .sx-dialog .modal { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 22px; width: 100%; max-width: 600px; max-height: 92vh; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,0.2); }
  .sx-dialog .modal-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
  .sx-dialog .modal-header h2 { font-size: 1.25rem; font-weight: 700; margin: 0; }
  .sx-dialog .modal-close { background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: 8px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--color-text-muted); flex-shrink: 0; }
  .sx-dialog .sx-lead { margin: 0 0 12px; color: var(--color-text-muted); font-size: 0.9rem; line-height: 1.5; }
  .sx-dialog .sx-body { overflow-y: auto; flex: 1; padding-right: 4px; }
  .sx-dialog .sx-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--color-border); flex-wrap: wrap; }
  .sx-done-list { margin: 8px 0 12px; padding-left: 20px; font-size: 0.9rem; line-height: 1.6; }
  .sx-routes { display: grid; gap: 10px; margin-top: 10px; }
  .sx-route { border: 1px solid var(--color-border); border-radius: 12px; padding: 12px 14px; }
  .sx-route strong { display: block; font-size: 0.95rem; margin-bottom: 2px; }
  .sx-route p { margin: 0 0 8px; font-size: 0.84rem; color: var(--color-text-muted); line-height: 1.45; }
  .sx-card { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: var(--color-surface); border: 2px solid var(--color-primary); border-radius: var(--radius-card, 16px); padding: 14px 16px; margin-bottom: var(--space-lg, 24px); font-family: var(--font-ui); }
  .sx-card .sx-ce { font-size: 1.7rem; line-height: 1; }
  .sx-card .sx-ct { flex: 1; min-width: 190px; }
  .sx-card .sx-ct b { display: block; font-size: 1.02rem; }
  .sx-card .sx-ct small { color: var(--color-text-muted); font-size: 0.85rem; line-height: 1.4; }
  .sx-card .sx-x { background: none; border: 0; color: var(--color-text-muted); cursor: pointer; font-size: 1rem; padding: 4px; }
  @media (max-width: 560px) { .sx-dialog .modal { padding: 16px; max-height: 96vh; } .sx-brow { grid-template-columns: 1fr 1fr !important; } .sx-brow b { grid-column: 1 / -1; } }
`;
export function addSetupCss() {
  if (!document.getElementById('subject-setup-css')) document.head.insertAdjacentHTML('beforeend', `<style id="subject-setup-css">${SETUP_CSS}</style>`);
}

/* ── The questions and results (one component, two homes) ── */
// opts:
//   official        Lobe Limpet packs
//   who             'you' (student) or the student's first name (parent)
//   level, picks    a start (from studyProfile, school year or packs they have)
//   included(id)    is this pack ticked?   setIncluded(id, on)
//   have            Set of pack ids they already have (shown as "You have this")
//   onChange()      after any change
//   askYear, year   KS3 students: ask their school year (state.year)
// Returns { state, results(), picks(), requests(), studyProfile(by), render() }
export function mountSubjectChooser(el, opts) {
  addSetupCss();
  const you = opts.who === 'you';
  const st = {
    level: opts.level || '',
    picks: (opts.picks || []).map(p => ({ subject: p.subject, board: p.board || '', tier: p.tier || '' })),
    year: opts.year || '',
    askOwn: true,     // KS3: "tell me if packs arrive", one tick for all of them
    ask: {},          // requestKey → false when unticked (asked by default)
    auto: new Set(),  // packs we ticked automatically once (so an untick sticks)
  };
  const have = opts.have || new Set();
  const results = () => st.picks.map(p => {
    const pick = { level: st.level, ...p, board: askBoard(st.level) ? p.board : fixedBoard(st.level) };
    return { pick, key: requestKey(pick), m: matchPick(pick, opts.official || []) };
  });
  const isOn = id => have.has(id) || opts.included(id);
  const asks = key => ownTopics(st.level) ? st.askOwn : st.ask[key] !== false;
  const ownPanelHtml = () => {
    const n = esc(opts.who);
    return `<div class="sx-own"><b class="sx-own-h">${you ? 'Made from what you do in class' : `Made from what ${n} does in class`}</b>
      <p>${you ? 'In Years 7 to 9 your school picks the topics. So snap your class notes or a revision list, and it becomes notes to learn and quizzes on exactly that.'
        : `In Years 7 to 9 each school picks its own topics. So once the account is made, add a photo of ${n}'s class notes or revision list, and it becomes notes to learn and quizzes on exactly that.`}</p></div>
      <label class="sx-opt sx-tell"><input type="checkbox" data-sx-askown ${st.askOwn ? 'checked' : ''}>
        <span>${you ? 'Tell me' : 'Tell us'} if ready-made packs arrive for these subjects</span></label>`;
  };
  // Exact matches are ticked once, when they first appear
  const autoTick = () => results().forEach(({ m }) => {
    if (m.status === 'ready' && !have.has(m.pack.id) && !st.auto.has(m.pack.id)) { st.auto.add(m.pack.id); opts.setIncluded(m.pack.id, true); }
  });

  const subjectsFor = () => {
    const list = [...(SUBJECTS[st.level] || [])];
    st.picks.forEach(p => { if (!list.some(s => normSubject(s) === normSubject(p.subject))) list.push(p.subject); });
    return list;
  };
  const resultHtml = ({ pick, key, m }) => {
    const label = `${pick.subject}${pick.board && askBoard(st.level) && pick.board !== NOT_SURE ? ` (${pick.board})` : ''}`;
    if (m.status === 'ready') {
      const p = m.pack, owned = have.has(p.id);
      return `<div class="sx-r ready"><div class="sx-r-h">${esc(label)}<span class="sx-tag">✓ Ready</span></div>
        <label class="sx-opt"><input type="checkbox" data-sx-pack="${esc(p.id)}" ${isOn(p.id) ? 'checked' : ''} ${owned ? 'disabled' : ''}>
          <span>${esc(p.name)}<small>${owned ? (you ? 'You have this already.' : 'Already theirs.') : 'Notes to learn and quizzes. Each subject has free topics to try.'}</small></span></label></div>`;
    }
    if (m.status === 'close') {
      const other = m.reason === 'otherBoard';
      const text = other
        ? `We have ${esc(pick.subject)} for ${esc(boardsText(m.packs))}, not ${esc(pick.board)} yet. Most of it will overlap, but a few topics may not be on ${you ? 'your' : 'their'} spec, and some may be missing. We'll ask for ${esc(pick.board)} too.`
        : `We have ${esc(pick.subject)} for ${esc(boardsText(m.packs))}. ${you ? 'Not sure of your board? It\'s on your exam timetable, or ask your teacher.' : 'Not sure of their board? It\'s on their exam timetable, or their teacher will know.'} You can add one now and change it later.`;
      return `<div class="sx-r close"><div class="sx-r-h">${esc(label)}<span class="sx-tag">${other ? 'Close match' : 'Check your board'}</span></div>
        <p>${text}</p>
        ${m.packs.map(p => `<label class="sx-opt"><input type="checkbox" data-sx-pack="${esc(p.id)}" ${isOn(p.id) ? 'checked' : ''} ${have.has(p.id) ? 'disabled' : ''}>
          <span>Add ${esc(p.name)}${have.has(p.id) ? `<small>${you ? 'You have this already.' : 'Already theirs.'}</small>` : ''}</span></label>`).join('')}</div>`;
    }
    return `<div class="sx-r none"><div class="sx-r-h">${esc(label)}<span class="sx-tag">Not here yet</span></div>
      <p>${st.level === 'Other' ? "We don't have a ready-made pack for this yet." : `There's no Lobe Limpet pack for ${esc(pick.subject)}${askBoard(st.level) && pick.board && pick.board !== NOT_SURE ? ` on ${esc(pick.board)}` : ''} yet.`}</p>
      <label class="sx-opt"><input type="checkbox" data-sx-ask="${esc(key)}" ${st.ask[key] === false ? '' : 'checked'}>
        <span>Request this subject<small>${you ? "We'll tell you on your Home page when it's ready." : "We'll show it on their Home page when it's ready."} Requests help us choose what to build next.</small></span></label></div>`;
  };

  const render = () => {
    autoTick();
    const subs = subjectsFor();
    const chosen = s => st.picks.some(p => normSubject(p.subject) === normSubject(s));
    const res = results();
    const own = ownTopics(st.level) ? res.filter(r => r.m.status === 'none') : [];
    const shown = res.filter(r => !own.includes(r));
    el.innerHTML = `<div class="sx">
      <div class="sx-q">${you ? 'What are you studying for?' : `What is ${esc(opts.who)} studying for?`}</div>
      <div class="sx-chips" role="group" aria-label="Level">${SETUP_LEVELS.map(([v, l]) => `<button type="button" class="sx-chip lvl${st.level === v ? ' on' : ''}" data-sx-level="${esc(v)}" aria-pressed="${st.level === v}">${esc(l)}</button>`).join('')}</div>
      ${opts.askYear && ownTopics(st.level) ? `<div class="sx-q">Your year</div>
      <div class="sx-chips" role="group" aria-label="School year">${OWN_YEARS.map(y => `<button type="button" class="sx-chip lvl${st.year === y ? ' on' : ''}" data-sx-year="${y}" aria-pressed="${st.year === y}">${y}</button>`).join('')}</div>` : ''}
      ${st.level ? `
      <div class="sx-q">${st.level === 'Other' ? `What ${you ? 'are you' : 'are they'} revising for?<small>A course, qualification or test, for example a driving theory test or a professional exam.</small>` : `${you ? 'Your' : 'Their'} subjects<small>Tap each one${you ? " you're taking" : ''}.</small>`}</div>
      ${subs.length ? `<div class="sx-chips" role="group" aria-label="Subjects">${subs.map(s => `<button type="button" class="sx-chip${chosen(s) ? ' on' : ''}" data-sx-subject="${esc(s)}" aria-pressed="${chosen(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <div class="sx-add"><input type="text" maxlength="60" data-sx-new placeholder="${st.level === 'Other' ? 'e.g. Driving theory test' : 'Another subject'}" aria-label="Add a subject"><button type="button" class="btn btn-secondary btn-sm" data-sx-addbtn>Add</button></div>` : ''}
      ${st.picks.length && askBoard(st.level) ? `
      <div class="sx-q">Exam boards<small>${you ? "It's on your exam timetable, or ask your teacher." : 'On their exam timetable, or ask their teacher.'} "Not sure" is fine.</small></div>
      <div class="sx-boards${st.picks.some(p => askTier(st.level, p.subject)) ? ' tiers' : ''}">${st.picks.map((p, i) => `<div class="sx-brow"><b>${esc(p.subject)}</b>
        <select data-sx-board="${i}" aria-label="Exam board for ${esc(p.subject)}"><option value="">Exam board…</option>${[...BOARDS, NOT_SURE].map(b => `<option${p.board === b ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>
        ${askTier(st.level, p.subject) ? `<select data-sx-tier="${i}" aria-label="Tier for ${esc(p.subject)}"><option value="">Tier…</option>${['Foundation', 'Higher', NOT_SURE].map(t => `<option${p.tier === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
      </div>`).join('')}</div>` : ''}
      ${res.length ? `<div class="sx-q">${you ? 'Your revision' : 'Their revision'}</div>${shown.length ? `<div class="sx-res"${own.length ? ' style="margin-bottom:8px"' : ''}>${shown.map(resultHtml).join('')}</div>` : ''}${own.length ? ownPanelHtml() : ''}` : ''}
    </div>`;
    opts.onChange && opts.onChange();
  };

  const addSubject = name => {
    const s = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!s || st.picks.some(p => normSubject(p.subject) === normSubject(s))) return;
    st.picks.push({ subject: s, board: '', tier: '' });
  };
  el.addEventListener('click', e => {
    const lv = e.target.closest('[data-sx-level]');
    if (lv) {
      const v = lv.dataset.sxLevel;
      if (v !== st.level) {
        // Keep subjects that exist at the new level too; untick packs we ticked for the old one
        results().forEach(({ m }) => { if (m.status === 'ready' && st.auto.has(m.pack.id)) opts.setIncluded(m.pack.id, false); });
        st.auto.clear();
        const next = SUBJECTS[v] || [];
        st.picks = v === 'Other' ? [] : st.picks.filter(p => next.some(s => normSubject(s) === normSubject(p.subject)));
        st.level = v;
      }
      return render();
    }
    const yr = e.target.closest('[data-sx-year]');
    if (yr) { st.year = st.year === yr.dataset.sxYear ? '' : yr.dataset.sxYear; return render(); }
    const sb = e.target.closest('[data-sx-subject]');
    if (sb) {
      const s = sb.dataset.sxSubject, i = st.picks.findIndex(p => normSubject(p.subject) === normSubject(s));
      if (i >= 0) {
        const r = results()[i];
        if (r?.m.status === 'ready' && st.auto.has(r.m.pack.id)) { opts.setIncluded(r.m.pack.id, false); st.auto.delete(r.m.pack.id); }
        st.picks.splice(i, 1);
      } else addSubject(s);
      return render();
    }
    if (e.target.closest('[data-sx-addbtn]')) {
      const inp = el.querySelector('[data-sx-new]'); addSubject(inp?.value); render();
      el.querySelector('[data-sx-new]')?.focus();
    }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-sx-new]')) { e.preventDefault(); e.stopPropagation(); addSubject(e.target.value); render(); el.querySelector('[data-sx-new]')?.focus(); }
  });
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-sx-board]')) {
      const p = st.picks[+t.dataset.sxBoard]; if (!p) return;
      // Board changed: untick the pack we ticked for the old board
      const before = results()[+t.dataset.sxBoard];
      if (before?.m.status === 'ready' && st.auto.has(before.m.pack.id)) { opts.setIncluded(before.m.pack.id, false); st.auto.delete(before.m.pack.id); }
      p.board = t.value; return render();
    }
    if (t.matches('[data-sx-tier]')) { const p = st.picks[+t.dataset.sxTier]; if (p) p.tier = t.value; return; }
    if (t.matches('[data-sx-pack]')) { opts.setIncluded(t.dataset.sxPack, t.checked); opts.onChange && opts.onChange(); return; }
    if (t.matches('[data-sx-askown]')) { st.askOwn = t.checked; opts.onChange && opts.onChange(); return; }
    if (t.matches('[data-sx-ask]')) { st.ask[t.dataset.sxAsk] = t.checked; opts.onChange && opts.onChange(); }
  });

  // Requests to save: subjects we don't have (if left ticked), and their own
  // board where we only have another one
  const requests = () => results().flatMap(({ pick, key, m }) => {
    if (m.status === 'none' && asks(key)) return [{ pick, kind: 'none' }];
    if (m.status === 'close' && m.reason === 'otherBoard') return [{ pick, kind: 'otherBoard' }];
    return [];
  });
  const studyProfile = by => ({
    v: 1, level: st.level, by, at: Date.now(),
    subjects: results().map(({ pick, key, m }) => {
      const s = { s: pick.subject, b: pick.board || '', t: pick.tier || '' };
      if (m.status === 'ready') return { ...s, st: isOn(m.pack.id) ? 'added' : 'skipped', p: m.pack.id };
      if (m.status === 'close') {
        const took = m.packs.find(p => isOn(p.id));
        return { ...s, st: took ? 'close' : (m.reason === 'otherBoard' ? 'requested' : 'none'), ...(took ? { p: took.id } : {}) };
      }
      return { ...s, st: asks(key) ? 'requested' : 'none' };
    }),
  });
  render();
  return { state: st, results, picks: () => st.picks, requests, studyProfile, render };
}

// The start for someone with nothing saved yet: their level (school year,
// or the packs they have) and the subjects of Lobe Limpet packs they have
export function startFrom(profile = {}, official = []) {
  const sp = profile.studyProfile;
  if (sp?.level) return { level: sp.level, picks: (sp.subjects || []).map(x => ({ subject: x.s, board: x.b || '', tier: x.t || '' })) };
  const mine = official.filter(p => flatPackIds(profile).includes(p.id)).map(p => packMeta(p)).filter(m => m.subject && m.level);
  const level = levelFromYear(profile.schoolYear) || (mine[0] ? (mine[0].level === 'AS level' ? 'A level' : SCHOOL.includes(mine[0].level) ? mine[0].level : 'Other') : '');
  const picks = mine.filter(m => levelFits(m.level, level)).map(m => ({ subject: SUBJECTS[level]?.find(s => normSubject(s) === normSubject(m.subject)) || m.subject, board: BOARDS.includes(m.board) ? m.board : '', tier: '' }));
  return { level, picks: picks.filter((p, i) => picks.findIndex(q => normSubject(q.subject) === normSubject(p.subject)) === i) };
}

/* ── The student's dialog ────────────────────────────────── */
// onDone(changes) after saving; onClose() when closed without saving
export async function openSubjectSetup({ uid, profile, toast = () => {}, preview = false, onDone = null, onClose = null, official = null }) {
  addSetupCss();
  document.getElementById('sx-setup')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay open sx-dialog" id="sx-setup" role="dialog" aria-modal="true" aria-labelledby="sx-title"><div class="modal">
    <div class="modal-header"><h2 id="sx-title">Your subjects</h2><button class="modal-close" data-sx-close aria-label="Close">✕</button></div>
    <p class="sx-lead">Tell us what you're studying and we'll set up your revision: notes to learn and quizzes.</p>
    <div class="sx-body" id="sx-body"><div class="spinner" style="margin:20px auto"></div></div>
    <div class="error-msg" id="sx-err"></div>
    <div class="sx-foot"><button class="btn btn-ghost" data-sx-close>Not now</button><button class="btn btn-primary" id="sx-save" disabled>Save</button></div>
  </div></div>`);
  const box = document.getElementById('sx-setup');
  const close = () => { box.remove(); onClose && onClose(); };
  box.querySelectorAll('[data-sx-close]').forEach(b => b.onclick = close);
  box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  const list = official || (await listPacks(uid).catch(() => [])).filter(p => p.official && !p.studentMade);
  const have = new Set(flatPackIds(profile));
  const on = new Set();
  const save = document.getElementById('sx-save');
  const start = startFrom(profile, list);
  let ch = null;
  ch = mountSubjectChooser(document.getElementById('sx-body'), {
    official: list, who: 'you', level: start.level, picks: start.picks, have,
    askYear: true, year: OWN_YEARS.includes(profile.schoolYear) ? profile.schoolYear : '',
    included: id => on.has(id), setIncluded: (id, v) => { v ? on.add(id) : on.delete(id); },
    onChange: () => {
      const n = [...on].filter(id => !have.has(id)).length, r = ch ? ch.requests().filter(x => x.kind === 'none').length : 0;
      const any = ch ? ch.picks().length > 0 : false;
      save.disabled = !any;
      const own = ch && ownTopics(ch.state.level) && ch.results().some(x => x.m.status === 'none');
      if (own) { save.textContent = n ? `Add ${n} pack${n === 1 ? '' : 's'} and carry on` : 'Next: add a topic'; return; }
      save.textContent = n ? `Add ${n} pack${n === 1 ? '' : 's'}${r ? ` and ask for ${r}` : ''}` : r ? `Ask for ${r} subject${r === 1 ? '' : 's'}` : 'Save';
    },
  });
  ch.render();
  save.onclick = async () => {
    if (preview) { box.remove(); toast('Not available while previewing.', 'info'); return; }
    save.disabled = true; save.classList.add('loading');
    const err = document.getElementById('sx-err'); err.classList.remove('visible');
    try {
      const ids = [...on].filter(id => !have.has(id));
      const changes = { studyProfile: ch.studyProfile('student') };
      if (ownTopics(ch.state.level) && ch.state.year && ch.state.year !== profile.schoolYear) Object.assign(changes, { schoolYear: ch.state.year, schoolYearAcad: academicYear() });
      if (ids.length) {
        const groupIds = [...new Set([...(profile.groupIds || (profile.groupId ? [profile.groupId] : [])), ...ids])];
        Object.assign(changes, { groupIds, groupId: groupIds[0], selfPackIds: [...new Set([...(profile.selfPackIds || []), ...ids])] });
        changes.packIds = flatPackIds({ ...profile, ...changes });
      }
      await updateDoc(doc(db, 'users', uid), changes);
      Object.assign(profile, changes);
      const reqs = ch.requests();
      await Promise.all(reqs.map(r => requestSubject(uid, r.pick, { role: 'student', kind: r.kind }).catch(e => console.warn('Request not saved', e.message))));
      const sp = changes.studyProfile;
      const count = k => sp.subjects.filter(x => x.st === k).length;
      logEvent('student.subject_setup', { detail: `${LEVEL_NAME[sp.level] || sp.level}: ${sp.subjects.length} subject${sp.subjects.length === 1 ? '' : 's'}, ${count('added')} ready, ${count('close')} close match, ${count('requested')} requested` });
      if (ids.length) logEvent('student.choose_pack', { detail: ids.map(id => list.find(p => p.id === id)?.name || id).join(', ') });
      reqs.forEach(r => logEvent('student.subject_request', { detail: [LEVEL_NAME[r.pick.level] || r.pick.level, r.pick.subject, r.pick.board].filter(Boolean).join(' · ') + (r.kind === 'otherBoard' ? ' (has another board)' : '') }));
      // KS3: straight on to a first topic, one button per subject
      const mine = ownSubjects(profile);
      if (mine.length) {
        box.querySelector('.sx-lead').textContent = 'Pick a subject and add something you\'ve been doing in class.';
        document.getElementById('sx-title').textContent = have.size ? 'Add a topic' : 'Make your first topic';
        document.getElementById('sx-body').innerHTML = firstTopicHtml(mine);
        document.getElementById('sx-body').scrollTop = 0;
        box.querySelector('.sx-foot').innerHTML = '<button class="btn btn-ghost" id="sx-done">Do this later</button>';
        const later = () => { box.remove(); onDone && onDone(changes); };
        document.getElementById('sx-done').onclick = later;
        box.querySelectorAll('[data-sx-close]').forEach(b => b.onclick = later);
        return;
      }
      const asked = reqs.filter(r => r.kind === 'none');
      if (!asked.length) {
        box.remove();
        toast(ids.length ? `Added ${ids.length} pack${ids.length === 1 ? '' : 's'}` : 'Saved your subjects', 'success');
        onDone && onDone(changes);
        return;
      }
      // Some subjects aren't here yet: say so, and offer the smaller routes
      box.querySelector('.sx-lead').remove();
      document.getElementById('sx-title').textContent = ids.length ? `Added ${ids.length} pack${ids.length === 1 ? '' : 's'}` : 'Thanks, noted';
      document.getElementById('sx-body').innerHTML = `<div class="sx">
        <p style="margin:0 0 4px">We've noted ${asked.length === 1 ? 'this subject' : 'these subjects'}, and we'll tell you on your Home page when ${asked.length === 1 ? "it's" : "they're"} ready:</p>
        <ul class="sx-done-list">${asked.map(r => `<li>${esc(r.pick.subject)}${r.pick.board && r.pick.board !== NOT_SURE ? ` (${esc(r.pick.board)})` : ''}</li>`).join('')}</ul>
        <p style="margin:0;color:var(--color-text-muted);font-size:0.88rem">Until then, you can still revise ${asked.length === 1 ? 'it' : 'them'} here:</p>
        <div class="sx-routes">
          <div class="sx-route"><strong>📷 Make a topic from your class notes</strong><p>A photo or file of your notes, a worksheet or a revision list becomes notes to learn and quiz questions. Good for a test, homework or one area to go over.</p>
            <a class="btn btn-secondary btn-sm" href="admin.html?mine=student&start=classnotes">Make a topic</a></div>
          <div class="sx-route"><strong>🃏 Flashcards</strong><p>Type your own or import them (Quizlet exports work). Each card becomes quiz questions.</p>
            <a class="btn btn-secondary btn-sm" href="cards.html?new=1">Make flashcards</a></div>
        </div></div>`;
      const foot = box.querySelector('.sx-foot');
      foot.innerHTML = `<button class="btn btn-primary" id="sx-done">Done</button>`;
      const done = () => { box.remove(); onDone && onDone(changes); };
      document.getElementById('sx-done').onclick = done;
      box.querySelectorAll('[data-sx-close]').forEach(b => b.onclick = done);
    } catch (e) {
      save.disabled = false; save.classList.remove('loading');
      err.textContent = 'Could not save: ' + e.message; err.classList.add('visible');
    }
  };
}

/* ── Hub cards ───────────────────────────────────────────── */
// Requested subjects (or close matches) that now have an exact pack they don't have
export function newlyReady(profile = {}, official = []) {
  const sp = profile.studyProfile;
  if (!sp?.subjects?.length) return [];
  const have = new Set(flatPackIds(profile));
  return sp.subjects.map((x, i) => ({ x, i })).filter(({ x }) => x.st === 'requested' || x.st === 'close')
    .map(({ x, i }) => { const lv = x.l || sp.level; return { i, subject: x.s, m: matchPick({ level: lv, subject: x.s, board: askBoard(lv) ? x.b : fixedBoard(lv) }, official) }; })
    .filter(r => r.m.status === 'ready' && !have.has(r.m.pack.id) && (r.m.pack.id !== sp.subjects[r.i].p))
    .map(r => ({ i: r.i, subject: r.subject, pack: r.m.pack }));
}
// Who sees the "Tell us your subjects" card: students who signed up
// themselves, with nothing saved, few ready-made packs and not hidden
export function wantsSetupCard(profile = {}, official = []) {
  if (profile.studyProfile?.level || profile.subjectSetupHidden) return false;
  if (!profile.ageBand) return false;                         // a parent set them up
  const ids = new Set(flatPackIds(profile));
  return official.filter(p => ids.has(p.id)).length <= 2;
}
export function setupCardHtml() {
  addSetupCss();
  return `<div class="sx-card" id="sx-card"><div class="sx-ce">🎯</div>
    <div class="sx-ct"><b>Tell us your subjects and exam boards</b><small>We'll add the matching packs, and let you know when others arrive.</small></div>
    <button class="btn btn-primary" data-sx-open>Set up my subjects</button>
    <button class="sx-x" data-sx-hide aria-label="Hide this">✕</button></div>`;
}
export function readyCardHtml(items) {
  addSetupCss();
  const one = items.length === 1;
  return `<div class="sx-card" id="sx-ready"><div class="sx-ce">🎉</div>
    <div class="sx-ct"><b>${one ? `${esc(items[0].subject)} is here` : `${items.length} of your subjects are here`}</b><small>${one ? esc(items[0].pack.name) : esc(items.map(r => r.pack.name).join(', '))}. You asked for ${one ? 'it' : 'these'}.</small></div>
    <button class="btn btn-primary" data-sx-addready>Add ${one ? 'it' : 'them'}</button>
    <button class="sx-x" data-sx-noready aria-label="Not now">✕</button></div>`;
}
// "Won't build" messages for subjects this student asked for (or a parent
// asked for on their behalf), not seen yet. Request ids are known from the
// study profile, so these are single gets (rules: the requester or forUid).
export async function declinedNotes(uid, profile = {}) {
  const sp = profile.studyProfile;
  if (!sp?.subjects?.length) return [];
  const askers = [...new Set([uid, profile.parentUid, ...(profile.guardianIds || [])].filter(Boolean))];
  const want = sp.subjects.map((x, i) => ({ x, i })).filter(({ x }) => (x.st === 'requested' || x.st === 'close') && !(x.dn && x.pn));
  const out = [];
  await Promise.all(want.map(async ({ x, i }) => {
    const lv = x.l || sp.level;
    const b = (x.b === NOT_SURE ? '' : x.b) || fixedBoard(lv);
    const key = requestKey({ level: lv, subject: x.s, board: b });
    const ids = askers.flatMap(a => a === uid ? [requestId(a, key)] : [requestId(a, key, uid), requestId(a, key)]);
    for (const id of ids) {
      const a = id.split('_')[0];
      try {
        const d = await getDoc(doc(db, 'subjectRequests', id));
        const r = d.exists() ? d.data() : null;
        if (!r || !r.tell || !r.msg || !(a === uid || r.forUid === uid)) continue;
        if (r.status === 'declined' && !x.dn) { out.push({ i, kind: 'declined', subject: x.s, board: b, msg: r.msg }); return; }
        if (r.status === 'planned' && !x.pn) { out.push({ i, kind: 'planned', subject: x.s, board: b, msg: r.msg }); return; }
      } catch (e) { /* not theirs to read: skip */ }
    }
  }));
  return out.sort((p, q) => p.i - q.i);
}
export function declinedCardHtml(items) {
  addSetupCss();
  const name = r => `${r.subject}${r.board ? ` (${r.board})` : ''}`;
  const no = items.some(r => r.kind === 'declined'), allPlanned = items.every(r => r.kind === 'planned');
  const title = items.length > 1 ? 'News about the subjects you asked for'
    : allPlanned ? `${name(items[0])} is on its way` : `About ${name(items[0])}`;
  return `<div class="sx-card" id="sx-declined" style="border-color:${allPlanned ? 'var(--color-primary)' : 'var(--color-border)'}"><div class="sx-ce">${allPlanned ? '🛠️' : '📮'}</div>
    <div class="sx-ct"><b>${esc(title)}</b>
      ${items.map(r => `<small style="display:block;margin-top:4px">${items.length > 1 ? `<b style="display:inline;font-size:inherit">${esc(name(r))}:</b> ` : ''}${esc(r.msg)}</small>`).join('')}
      <small style="display:block;margin-top:4px">From Lobe Limpet</small></div>
    ${no ? `<a class="btn btn-secondary" href="admin.html?mine=student&start=classnotes" data-sx-declnotes>Make a topic from class notes</a>` : ''}
    <button class="sx-x" data-sx-declx aria-label="Got it">✕</button></div>`;
}
// Seen: don't show those messages again (the subject stays requested, so
// "X is here" still appears if the pack is made later)
export async function dismissDeclined(uid, profile, items) {
  const sp = { ...profile.studyProfile, subjects: profile.studyProfile.subjects.map((x, i) => {
    const y = items.find(z => z.i === i); return y ? { ...x, [y.kind === 'planned' ? 'pn' : 'dn']: 1 } : x; }) };
  await updateDoc(doc(db, 'users', uid), { studyProfile: sp });
  profile.studyProfile = sp;
}

// Add the newly ready packs and mark those subjects added
export async function addReady(uid, profile, items) {
  const ids = items.map(r => r.pack.id);
  const groupIds = [...new Set([...(profile.groupIds || (profile.groupId ? [profile.groupId] : [])), ...ids])];
  const sp = { ...profile.studyProfile, subjects: profile.studyProfile.subjects.map((x, i) => {
    const r = items.find(y => y.i === i); return r ? { ...x, st: 'added', p: r.pack.id } : x; }) };
  const changes = { groupIds, groupId: groupIds[0], selfPackIds: [...new Set([...(profile.selfPackIds || []), ...ids])], studyProfile: sp };
  changes.packIds = flatPackIds({ ...profile, ...changes });
  await updateDoc(doc(db, 'users', uid), changes);
  Object.assign(profile, changes);
  logEvent('student.choose_pack', { detail: items.map(r => r.pack.name).join(', ') + ' (asked for)' });
  return changes;
}
// "Not now" on the ready card: stop offering those (they can still add them from Your subjects)
export async function dismissReady(uid, profile, items) {
  const sp = { ...profile.studyProfile, subjects: profile.studyProfile.subjects.map((x, i) => items.some(y => y.i === i) ? { ...x, st: 'none' } : x) };
  await updateDoc(doc(db, 'users', uid), { studyProfile: sp });
  profile.studyProfile = sp;
}
