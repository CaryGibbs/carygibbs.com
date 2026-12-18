// ═══════════════════════════════════════════════════════════
// FRIENDS AND FRIEND LEAGUES (FB-16 step 3, Milly's request, Dec 2026)
// Students add each other with friend codes (FR-XXXXX) and race in a
// weekly league of their friends, on Home → Progress.
//   - Any student can add friends; their parents get an email when a
//     friendship starts (Worker action friendNotify) and can see and remove
//     friends in My students → Progress.
//   - Friends see first name and initial, limpet picture and title, level and
//     rank, and this week's league points (tide.js weekPoints). Nothing else.
//   - Week runs Monday to Sunday. In leagues of 3 or more, the top 3 get 30,
//     20 and 10 pearls (and 1st a Week winner badge), claimed on Monday.
// Records (firestore.rules has the who-can-do-what):
//   friendCodes/{code}  { uid, first, at }        users.friendCode
//   friends/{a_b}       { members, by, to, names, status, at, code, notifiedAt }
//   leagueCards/{uid}   { name, pic, ini, limpet, title, level, levelName,
//                         icon, colour, week, pts, prev, friends, at,
//                         subj, mins }
// Boards (Dec 2026, Milly's request): besides All subjects, a board for each
// subject you and a friend both study, and a Time board (active minutes this
// week, tide.js weekMinutes). Subjects are saved as scrambled keys (subjKey),
// so the app only ever shows a friend the subjects you share. Prizes stay on
// the All subjects board.
//   users: leaguePearls, leagueSettled (week), leagueWins
// League challenges (Dec 2026, Cary): a student sends a challenge to the
// whole league ("⚡ Challenge the league", or from the challenge share screen
// or a quiz's results). It shows here for everyone until Sunday night, with a
// scoreboard of just the league (Worker leagueChallenges / leagueChallengeSend;
// the Worker keeps these, so no rules change). Bragging rights only: no league
// points, pearls or study time. Unplayed ones put a dot on Home.
// ═══════════════════════════════════════════════════════════
import { db } from './firebase-config.js?v=20261218v';
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { workerAction } from './ai.js?v=20261218v';
import { getLevelInfo, checkBadges } from './gamification.js?v=20261218v';
import { avatarHtml, wornLimpet, titleText, limpetIsPicture, perksOf, pearlIcon, DEFAULT_LIMPET } from './shop.js?v=20261218v';
import { mondayOf, isoDay, weekSubjectPoints, weekMinutes, MINUTES_DAY_CAP } from './tide.js?v=20261218v';
import { lookFor } from './looks.js?v=20261218v';
/* Weekly cap on the league card: 7 days at the daily cap (rules allow up to 4200). */
const MINUTES_WEEK_CAP = 7 * MINUTES_DAY_CAP;

export const PRIZES = [30, 20, 10];
export const MIN_LEAGUE = 3;
const CODE_RE = /^FR-[A-HJ-NP-Z2-9]{5}$/;
const STASH = 'll_friend';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pairOf = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
export const shortName = name => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); return (w[0] || 'Student').slice(0, 20) + (w.length > 1 ? ` ${w[w.length - 1][0].toUpperCase()}` : ''); };
const initials = name => String(name || '?').split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2);
// A subject's key on a league card: its name, tidied (no exam board, level or
// tier, so 'GCSE Biology (AQA)' and 'Biology' match), then scrambled
const SUBJ_NOISE = /\b(gcse|igcse|a ?levels?|as ?levels?|ks[1-5]|year ?\d+|y\d+|aqa|edexcel|pearson|ocr|wjec|eduqas|ccea|sqa|cie|cambridge|national ?5|n5|highers?|advanced|foundation|tier|paper ?\d|separate|triple)\b/g;
export const subjName = n => String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(SUBJ_NOISE, ' ').replace(/\s+/g, ' ').trim();
const keyCache = {};
export async function subjKey(name) {
  const n = subjName(name);
  if (!n) return '';
  if (keyCache[n]) return keyCache[n];
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ll-subj|' + n));
  return (keyCache[n] = Array.from(new Uint8Array(buf).slice(0, 6), b => b.toString(16).padStart(2, '0')).join(''));
}
// The subjects a student studies: their subject set-up, quizzes and Learn time
export function mySubjects(profile) {
  const names = [
    ...(profile.studyProfile?.subjects || []).filter(x => x && x.st !== 'requested').map(x => x.s),
    ...Object.values(profile.studySubjects || {}),
    ...(profile.sessions || []).filter(s => s && !s.diag && (!s.review || s.reviewScope)).map(s => s.subject),
  ];
  const seen = new Map();
  names.forEach(n => { const k = subjName(n); if (k && !seen.has(k)) seen.set(k, String(n).trim()); });
  return [...seen.values()];
}
const minsText = m => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
const lastWeekOf = (now = new Date()) => mondayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^FR/, 'FR-').slice(0, 8);

/* ── Codes ─────────────────────────────────────────────────── */
export async function myFriendCode(uid, profile) {
  if (profile.friendCode) return profile.friendCode;
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 6; i++) {
    const code = 'FR-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
    try {
      await setDoc(doc(db, 'friendCodes', code), { uid, first: shortName(profile.name), at: Date.now() });
      await updateDoc(doc(db, 'users', uid), { friendCode: code });
      profile.friendCode = code;
      return code;
    } catch (e) {
      // Rules not published (or not a student): say so rather than retrying
      if (e?.code === 'permission-denied' && i > 0) { console.warn('Friend code', e.message); throw new Error("Friends aren't switched on for your account yet. Try again later."); }
      /* else taken: try another */
    }
  }
  throw new Error("Couldn't make a code just now. Try again.");
}
// The invite link: the code, plus the inviter's first name for the welcome
// banner on the website (site.js), so it shows before anyone signs in
export function friendLink(code, name = '') {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const first = String(name || '').trim().split(/\s+/)[0].replace(/[^A-Za-zÀ-ÿ'-]/g, '').slice(0, 20);
  return `${base}index.html?friend=${encodeURIComponent(code)}${first ? `&from=${encodeURIComponent(first)}` : ''}`;
}
export async function lookUpCode(code) {
  code = normCode(code);
  if (!CODE_RE.test(code)) throw new Error('Friend codes look like FR-AB3CD.');
  const s = await getDoc(doc(db, 'friendCodes', code)).catch(() => null);
  if (!s?.exists()) throw new Error("We couldn't find that code. Check it with your friend.");
  return { code, ...s.data() };
}

/* ── Friendships ───────────────────────────────────────────── */
export async function myPairs(uid) {
  const snap = await getDocs(query(collection(db, 'friends'), where('members', 'array-contains', uid)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function sendRequest(uid, profile, code) {
  const c = await lookUpCode(code);
  if (c.uid === uid) throw new Error("That's your own code! Share it with a friend instead.");
  const id = pairOf(uid, c.uid);
  const existing = await getDoc(doc(db, 'friends', id)).catch(() => null);
  const ex = existing?.exists() ? existing.data() : null;
  if (ex?.status === 'accepted') throw new Error(`You and ${c.first} are already friends.`);
  if (ex?.status === 'pending') {
    if (ex.to === uid) { await answer(uid, id, true); return { accepted: true, first: c.first }; }
    throw new Error(`Already asked. Waiting for ${c.first} to say yes.`);
  }
  const data = { members: [uid, c.uid].sort(), by: uid, to: c.uid, names: { [uid]: shortName(profile.name), [c.uid]: c.first }, status: 'pending', at: Date.now(), code: c.code };
  await setDoc(doc(db, 'friends', id), data);
  return { sent: true, first: c.first };
}
export async function answer(uid, id, yes) {
  await updateDoc(doc(db, 'friends', id), { status: yes ? 'accepted' : 'declined', at: Date.now() });
  if (yes) workerAction('friendNotify', { pair: id }).catch(e => console.warn('Friend email', e.message));
}
export const removeFriend = id => updateDoc(doc(db, 'friends', id), { status: 'removed', at: Date.now() });

/* ── League cards ──────────────────────────────────────────── */
export async function familyPerks(profile) {
  const ids = [...new Set([profile.parentUid, ...(profile.guardianIds || [])].filter(Boolean))];
  const recs = await Promise.all(ids.map(id => getDoc(doc(db, 'users', id)).then(d => d.data()).catch(() => null)));
  return perksOf(profile, ...recs);
}
// Save my card (what friends see) when anything on it has changed
export async function saveCard(uid, profile, { pairs = [], now = new Date() } = {}) {
  const { current } = getLevelInfo(profile.xp || 0);
  const perks = await familyPerks(profile);
  const week = mondayOf(now);
  const pts = profile.league?.week === week ? (profile.league.pts || 0) : 0;
  const mine = await getDoc(doc(db, 'leagueCards', uid)).then(d => d.exists() ? d.data() : null).catch(() => null);
  // Subject points by scrambled key (every subject I study, 0 if none yet this week)
  const byName = weekSubjectPoints(profile, now);
  const subj = {};
  for (const n of mySubjects(profile).slice(0, 30)) {
    const k = await subjKey(n);
    if (!k || Object.keys(subj).length >= 20 && !(k in subj)) continue;
    const p = Object.entries(byName).filter(([x]) => subjName(x) === subjName(n)).reduce((a, [, v]) => a + v, 0);
    subj[k] = Math.max(subj[k] || 0, Math.min(1050, p));
  }
  const card = {
    name: shortName(profile.name), ini: initials(profile.name),
    pic: limpetIsPicture(profile, lookFor(profile)),
    limpet: wornLimpet(profile, current.level, perks),
    title: titleText(profile, current.level, perks) || '',
    level: current.level, levelName: current.name, icon: current.icon, colour: current.rank ? current.colour : '',
    week, pts: Math.min(1050, pts),
    prev: mine && mine.week && mine.week !== week ? { week: mine.week, pts: mine.pts || 0 } : (mine?.prev || null),
    friends: pairs.filter(p => p.status === 'accepted' || p.status === 'pending').map(p => p.members.find(m => m !== uid)).slice(0, 60),
    subj, mins: Math.min(MINUTES_WEEK_CAP, weekMinutes(profile, now)),
  };
  delete card.limpet.on;
  const same = mine && JSON.stringify({ ...mine, at: 0 }) === JSON.stringify({ ...card, at: 0 });
  if (!same) await setDoc(doc(db, 'leagueCards', uid), { ...card, at: Date.now() });
  return card;
}
async function friendCards(ids) {
  const out = {};
  await Promise.all(ids.map(id => getDoc(doc(db, 'leagueCards', id)).then(d => { if (d.exists()) out[id] = d.data(); }).catch(() => {})));
  return out;
}
const ptsFor = (card, week) => !card ? 0 : card.week === week ? (card.pts || 0) : card.prev?.week === week ? (card.prev.pts || 0) : 0;

// Rank rows by points; ties share a place
function ranked(rows) {
  rows.sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
  let place = 0, last = null;
  rows.forEach((r, i) => { if (r.pts !== last) { place = i + 1; last = r.pts; } r.place = place; });
  return rows;
}

/* Monday: last week's prize, once. Returns { place, prize, of } or null. */
async function settle(uid, profile, cards, friendIds, now = new Date()) {
  const lw = lastWeekOf(now);
  if ((profile.leagueSettled || '') >= lw) return null;
  const myPts = profile.league?.week === lw ? (profile.league.pts || 0) : profile.leaguePrev?.week === lw ? (profile.leaguePrev.pts || 0) : 0;
  const rows = ranked([{ uid, name: 'me', pts: myPts }, ...friendIds.map(id => ({ uid: id, name: cards[id]?.name || '', pts: ptsFor(cards[id], lw) }))]);
  const me = rows.find(r => r.uid === uid);
  const played = rows.length >= MIN_LEAGUE && myPts > 0;
  const prize = played ? (PRIZES[me.place - 1] || 0) : 0;
  const upd = { leagueSettled: lw };          // once a week, prize or not
  if (prize) upd.leaguePearls = (profile.leaguePearls || 0) + prize;
  if (prize && me.place === 1) upd.leagueWins = (profile.leagueWins || 0) + 1;
  Object.assign(profile, upd);
  let newBadges = [];
  if (prize && me.place === 1) { const r = checkBadges(profile, null, 'league'); if (r.newlyEarned.length) { upd.badges = r.badges; profile.badges = r.badges; newBadges = r.newlyEarned; } }
  await updateDoc(doc(db, 'users', uid), upd);
  return played ? { place: me.place, prize, of: rows.length, week: lw, newBadges } : null;
}

/* ── Student: Home → Progress ──────────────────────────────── */
const CSS = `
.fl { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 16px); padding: 14px 16px; margin-bottom: var(--space-lg, 24px); }
.fl-head { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; margin-bottom: 8px; }
.fl-title { font-family: var(--font-heading); font-weight: 800; font-size: 1.05rem; }
.fl-acts { display: flex; gap: 6px; flex-wrap: wrap; }
.fl-acts .btn { padding: 6px 12px; font-size: 0.82rem; }
.fl-sub { font-size: 0.82rem; color: var(--color-text-muted); margin: 0 0 10px; }
.fl-table { display: grid; gap: 6px; }
.fl-row { display: grid; grid-template-columns: 28px 40px 1fr auto auto auto; align-items: center; gap: 10px; padding: 6px 10px; border-radius: 12px; background: var(--color-surface-2); }
.fl-row.me { outline: 2px solid var(--color-primary); }
.fl-place { font-family: var(--font-ui); font-weight: 800; text-align: center; color: var(--color-text-muted); }
.fl-row.p1 .fl-place { color: #c99200; } .fl-row.p2 .fl-place { color: #7d8b99; } .fl-row.p3 .fl-place { color: #b0703c; }
.fl-name { min-width: 0; display: flex; flex-direction: column; }
.fl-name b { font-family: var(--font-ui); font-size: 0.92rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fl-name small { font-size: 0.74rem; color: var(--color-primary); font-weight: 700; }
.fl-lvl { font-size: 0.78rem; color: var(--color-text-muted); white-space: nowrap; }
.fl-pts { font-family: var(--font-heading); font-weight: 800; font-size: 1rem; text-align: right; min-width: 52px; }
.fl-pts small { display: block; font-size: 0.68rem; font-weight: 600; color: var(--color-text-muted); }
.fl-pts.dim { font-size: 0.86rem; color: var(--color-text-muted); font-weight: 700; min-width: 48px; }
.fl-req { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; border: 1px dashed var(--color-border); margin-bottom: 6px; font-size: 0.88rem; }
.fl-req span { flex: 1; }
.fl-req .btn { padding: 5px 12px; font-size: 0.8rem; }
.fl-foot { font-size: 0.76rem; color: var(--color-text-muted); margin-top: 10px; }
.fl-x { background: none; border: 1px solid var(--color-border); border-radius: 999px; padding: 2px 9px; font: inherit; font-size: 0.74rem; cursor: pointer; color: var(--color-text-muted); }
.fl-code { font-family: ui-monospace, Menlo, monospace; font-size: 1.6rem; font-weight: 800; letter-spacing: .08em; text-align: center; padding: 10px; border-radius: 12px; background: var(--color-surface-2); margin: 8px 0; }
.fl-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(10,12,20,0.5); display: flex; align-items: center; justify-content: center; padding: 16px; }
.fl-modal { background: var(--color-surface); color: var(--color-text); border-radius: 18px; padding: 18px 20px 20px; width: 100%; max-width: 420px; box-shadow: 0 20px 60px rgba(0,0,0,.3); }
.fl-mhead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.fl-mhead h2 { font-family: var(--font-heading); font-size: 1.15rem; margin: 0; }
.fl-mclose { background: none; border: none; font-size: 1.2rem; cursor: pointer; color: var(--color-text-muted); padding: 4px 8px; }
.fl-label { display: block; font-family: var(--font-ui); font-weight: 700; font-size: 0.85rem; margin: 4px 0 6px; }
.fl-inrow { display: flex; align-items: stretch; border: 2px solid var(--color-border); border-radius: 12px; overflow: hidden; background: var(--color-surface); }
.fl-inrow:focus-within { border-color: var(--color-primary); }
.fl-pre { display: grid; place-items: center; padding: 0 12px; background: var(--color-surface-2); font-family: ui-monospace, Menlo, monospace; font-weight: 800; font-size: 1.3rem; color: var(--color-text-muted); }
.fl-in { flex: 1; min-width: 0; border: none; outline: none; padding: 10px 12px; font-family: ui-monospace, Menlo, monospace; font-size: 1.4rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; background: transparent; color: var(--color-text); }
.fl-found { min-height: 1.4em; margin-top: 8px; font-size: 0.88rem; color: var(--color-text-muted); }
.fl-found.ok { color: var(--color-success, #2e9e6a); }
.fl-found.bad { color: var(--color-danger, #c0392b); }
.fl-boards { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 8px; margin-bottom: 4px; scrollbar-width: none; }
.fl-boards::-webkit-scrollbar { display: none; }
.fl-chip { flex: 0 0 auto; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); border-radius: 999px; padding: 5px 12px; font-family: var(--font-ui); font-weight: 700; font-size: 0.8rem; cursor: pointer; white-space: nowrap; }
.fl-chip[aria-pressed="true"] { background: var(--color-primary); border-color: var(--color-primary); color: #fff; }
.fl-lc { border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; background: color-mix(in srgb, var(--color-primary) 7%, var(--color-surface)); }
.fl-lc-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-family: var(--font-ui); font-weight: 800; font-size: 0.9rem; margin-bottom: 6px; }
.fl-lc-row { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid var(--color-border); font-size: 0.86rem; }
.fl-lc-row:first-of-type { border-top: none; }
.fl-lc-row > span { flex: 1; min-width: 0; }
.fl-lc-row small { display: block; color: var(--color-text-muted); font-size: 0.76rem; margin-top: 1px; }
.fl-lc-row .btn { padding: 5px 12px; font-size: 0.8rem; white-space: nowrap; }
.fl-lc-new { display: inline-block; background: var(--color-primary); color: #fff; border-radius: 999px; font-size: 0.66rem; font-weight: 800; padding: 1px 7px; margin-left: 4px; vertical-align: 1px; }
.fl-lc-board { margin: 0 0 6px; padding: 6px 10px; border-radius: 10px; background: var(--color-surface-2); font-size: 0.84rem; }
.fl-lc-board ol { margin: 0; padding: 0; list-style: none; }
.fl-lc-board li { display: flex; gap: 8px; padding: 3px 0; }
.fl-lc-board li b { flex: 1; font-weight: 600; }
.fl-lc-board li.me b { font-weight: 800; color: var(--color-primary); }
.fl-won { padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, #ffcf3f 22%, var(--color-surface)); margin-bottom: 10px; font-family: var(--font-ui); font-weight: 700; font-size: 0.9rem; }
@media (max-width: 560px) { .fl-row { grid-template-columns: 24px 36px 1fr auto auto; gap: 8px; } .fl-lvl { display: none; } }
`;
function cardAvatar(card, size = 36) {
  return avatarHtml({ size, initials: esc(card.ini || '?'), colour: '#4aa3df', rankColour: card.colour || null, picture: card.pic !== false, limpet: { ...DEFAULT_LIMPET, ...(card.limpet || {}) } });
}
// Every row shows points and active study time; the one being ranked is bold
function rowHtml(r, me, byTime = false) {
  const ptsCell = `${r.pts}<small>pts</small>`, timeCell = `${minsText(r.mins || 0)}<small>studied</small>`;
  const c = r.card || {};
  return `<div class="fl-row${r.uid === me ? ' me' : ''} p${r.place}">
    <span class="fl-place">${r.place === 1 && r.pts ? '👑' : r.place}</span>
    ${cardAvatar(c)}
    <span class="fl-name"><b>${esc(r.uid === me ? `${c.name || 'You'} (you)` : c.name || r.fallback || 'A friend')}</b>${c.title ? `<small>${esc(c.title)}</small>` : ''}</span>
    <span class="fl-lvl">${esc(c.icon || '')} ${c.levelName ? esc(c.levelName) : ''}${c.level ? ` · L${c.level}` : ''}</span>
    <span class="fl-pts${byTime ? ' dim' : ''}">${ptsCell}</span>
    <span class="fl-pts${byTime ? '' : ' dim'}">${timeCell}</span>
  </div>`;
}

export async function mountFriendsLeague(box, { uid, profile, preview = false, toast = () => {}, onPearls = () => {}, onSummary = () => {} }) {
  if (!document.getElementById('fl-css')) document.head.insertAdjacentHTML('beforeend', `<style id="fl-css">${CSS}</style>`);
  let manage = false, won = null, board = 'all';
  let lc = null, lcOpen = new Set(), lcAt = 0;          // league challenges (fetched once per visit; Refresh fetches again)
  const week = mondayOf();

  // A friend link waiting from before sign-in
  async function stashed(pairs) {
    if (preview) return;
    let s = null; try { s = JSON.parse(localStorage.getItem(STASH) || 'null'); } catch (e) {}
    if (!s?.code) return;
    try { localStorage.removeItem(STASH); } catch (e) {}
    if (Date.now() - (s.at || 0) > 14 * 86400000) return;
    try {
      const c = await lookUpCode(s.code);
      // A new account that came from a friend's invite (Admin → Promotions counts these)
      if (c.uid !== uid && !profile.joinedVia && Date.now() - (profile.createdAt || 0) < 3 * 86400000) {
        const jv = { kind: 'friend', code: c.code, by: c.uid, at: Date.now() };
        profile.joinedVia = jv;
        updateDoc(doc(db, 'users', uid), { joinedVia: jv }).catch(e => console.warn('Joined via', e.message));
      }
      if (c.uid === uid || pairs.some(p => p.members.includes(c.uid) && ['accepted', 'pending'].includes(p.status))) return;
      openAdd(c.code);
    } catch (e) { toast(e.message, 'error'); }
  }

  // This week's league challenges: who sent it, your score and the leader, Play, and the league's scoreboard
  function lcHtml() {
    if (!lc?.length) return '';
    const secs = s => s == null ? '' : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
    return `<div class="fl-lc"><div class="fl-lc-h"><span>⚡ League challenges this week</span><span style="display:flex;align-items:center;gap:8px"><small style="font-weight:600;color:var(--color-text-muted);font-size:0.72rem">${lcAt ? `Updated ${new Date(lcAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}</small><button class="fl-x" data-lc="refresh">Refresh</button></span></div>
      ${lc.map(c => {
        const mine = c.board.find(r => r.me), top = c.board[0];
        const status = mine ? `You: ${mine.score}/${c.of} · ${mine.place === 1 ? (c.board.length > 1 ? '👑 top of the league' : 'first to play') : `${mine.place} of ${c.board.length}`}`
          : c.board.length ? `${top.name} leads with ${top.score}/${c.of} · ${c.board.length} played` : 'Nobody has played yet';
        const play = `play.html?c=${encodeURIComponent(c.code)}&lg=1`;
        return `<div class="fl-lc-row"><span><b>${esc(c.mine ? 'You' : c.by)}</b> ${c.mine ? 'challenged' : 'challenged the league'}: <b>${esc(c.title)}</b>${!c.mine && !c.played ? '<span class="fl-lc-new">New</span>' : ''}
            <small>${c.kind === 'revision' || c.kind === 'notes' ? `📚 Revision${c.subject ? ` · ${esc(c.subject)}` : ''} · ` : ''}${status}</small></span>
          ${c.board.length ? `<button class="fl-x" data-lcb="${esc(c.code)}" aria-expanded="${lcOpen.has(c.code)}">Scores</button>` : ''}
          <a class="btn ${mine ? 'btn-ghost' : 'btn-primary'}" href="${play}">${mine ? 'Play again' : 'Play'}</a></div>
          ${lcOpen.has(c.code) ? `<div class="fl-lc-board"><ol>${c.board.map(r => `<li class="${r.me ? 'me' : ''}"><span>${r.place === 1 ? '👑' : r.place}</span><b>${esc(r.me ? `${r.name} (you)` : r.name)}</b><span>${r.score}/${c.of}</span><span style="color:var(--color-text-muted)">${secs(r.secs)}</span></li>`).join('')}</ol></div>` : ''}`;
      }).join('')}
      <div class="fl-foot" style="margin-top:4px">Open until Sunday night. Just for bragging rights: no league points. Only your league sees these scores.</div></div>`;
  }

  async function draw() {
    let pairs = [];
    try { pairs = await myPairs(uid); } catch (e) { box.innerHTML = ''; console.warn('Friends', e.message); return; }
    const friendIds = pairs.filter(p => p.status === 'accepted').map(p => p.members.find(m => m !== uid));
    const incoming = pairs.filter(p => p.status === 'pending' && p.to === uid);
    const outgoing = pairs.filter(p => p.status === 'pending' && p.by === uid);
    const using = friendIds.length || incoming.length || outgoing.length || profile.friendCode;
    let myCard = null;
    if (using && !preview) myCard = await saveCard(uid, profile, { pairs }).catch(e => { console.warn('League card', e.message); return null; });
    const lcP = friendIds.length && !preview && lc === null
      ? workerAction('leagueChallenges').then(d => { lcAt = Date.now(); return d.list || []; }).catch(e => { console.warn('League challenges', e.message); return lc || []; })
      : Promise.resolve(lc || []);
    const [cards, lcList] = await Promise.all([friendCards(friendIds), lcP]);
    lc = friendIds.length && !preview ? lcList : [];
    const lcNew = lc.filter(c => !c.mine && !c.played).length;
    if (!preview && friendIds.length) won = won || await settle(uid, profile, cards, friendIds).catch(e => { console.warn('League prize', e.message); return null; });
    if (won?.prize) { onPearls(); won.newBadges?.length && import('./badge-pop.js?v=20261218v').then(m => m.showBadgePops(won.newBadges)); won.newBadges = []; }
    const me = myCard || { name: shortName(profile.name), pts: profile.league?.week === week ? profile.league.pts : 0 };
    const rows = ranked([{ uid, name: me.name, pts: me.pts || 0, card: myCard || me },
      ...friendIds.map(id => ({ uid: id, name: cards[id]?.name || '', fallback: pairs.find(p => p.members.includes(id))?.names?.[id], pts: ptsFor(cards[id], week), card: cards[id] }))]);
    const pairOfId = id => pairs.find(p => p.members.includes(id) && p.status === 'accepted');
    // Boards: All subjects, each subject I share with at least one friend, Time
    const thisWeek = c => c && c.week === week;
    const shared = [];
    for (const n of mySubjects(profile)) {
      const k = await subjKey(n);
      if (k && !shared.some(x => x.k === k) && friendIds.some(id => cards[id]?.subj && k in cards[id].subj)) shared.push({ k, name: n });
    }
    shared.sort((a, b) => a.name.localeCompare(b.name));
    if (board !== 'all' && board !== 'time' && !shared.some(x => x.k === board)) board = 'all';
    const subjNow = shared.find(x => x.k === board);
    const myMins = myCard?.mins ?? Math.min(MINUTES_WEEK_CAP, weekMinutes(profile));
    const minsOf = r => r.uid === uid ? myMins : thisWeek(r.card) ? (r.card.mins || 0) : 0;
    let boardRows = rows.map(r => ({ ...r, mins: minsOf(r) }));
    if (board === 'time') {
      // rank by minutes, then put the points back for display
      boardRows = ranked(boardRows.map(r => ({ ...r, pts: r.mins, ptsReal: r.pts })));
      boardRows.forEach(r => { r.pts = r.ptsReal; });
    } else if (subjNow) {
      const mine = myCard?.subj?.[subjNow.k] || 0;
      boardRows = ranked(boardRows.filter(r => r.uid === uid || (r.card?.subj && subjNow.k in r.card.subj))
        .map(r => ({ ...r, pts: r.uid === uid ? mine : thisWeek(r.card) ? (r.card.subj[subjNow.k] || 0) : 0 })));
    }
    const chips = friendIds.length ? `<div class="fl-boards" role="group" aria-label="Which league">
      ${[{ k: 'all', name: '🏆 All subjects' }, ...shared.map(x => ({ k: x.k, name: x.name })), { k: 'time', name: '⏱️ Most time' }]
        .map(b => `<button class="fl-chip" data-board="${esc(b.k)}" aria-pressed="${board === b.k}">${esc(b.name)}</button>`).join('')}</div>` : '';
    const timeNote = 'Time studied is active revision this week (quizzes, reviews and Learn); idle time doesn\'t count.';
    const subLine = board === 'time'
      ? `Ranked by time studied this week, Monday to Sunday. ${timeNote}`
      : subjNow ? `${esc(subjNow.name)} points this week, for friends who study it too. Same points as the main league, without Tide Tasks (150 a day at most).`
      : `This week, Monday to Sunday. Points come from correct answers, written answers, high scores, beating your best and Tide Tasks (150 a day at most). ${timeNote}`;
    const prizeLine = board === 'all'
      ? (rows.length >= MIN_LEAGUE ? `On Monday the top 3 win ${PRIZES.join(', ')} pearls.` : `Add ${MIN_LEAGUE - rows.length} more friend${MIN_LEAGUE - rows.length === 1 ? '' : 's'} to play for pearls (top 3 win ${PRIZES.join(', ')}).`)
      : 'Just for bragging rights: pearls go to the All subjects league.';
    try { onSummary({ challenges: lcNew, friends: friendIds.length, incoming: incoming.length, place: rows.find(r => r.uid === uid)?.place || 1, of: rows.length, pts: me.pts || 0 }); } catch (e) {}

    box.innerHTML = `<div class="fl">
      <div class="fl-head"><span class="fl-title">🏆 Friends league</span>
        <span class="fl-acts">${preview ? '' : `${friendIds.length ? '<a class="btn btn-secondary" href="challenge.html?league=1">⚡ Challenge the league</a>' : ''}<button class="btn btn-secondary" data-fl="add">Add a friend</button><button class="btn btn-primary" data-fl="share">Invite friends</button>`}${friendIds.length && !preview ? `<button class="btn btn-ghost" data-fl="manage">${manage ? 'Done' : 'Manage'}</button>` : ''}</span></div>
      ${won?.prize ? `<div class="fl-won">${won.place === 1 ? '👑 You won last week\'s league!' : `Last week you came ${won.place === 2 ? '2nd' : '3rd'}!`} +${won.prize} ${pearlIcon(14)} pearls</div>` : won ? `<div class="fl-won" style="background:var(--color-surface-2)">Last week you came ${won.place} of ${won.of}. New week, new chance!</div>` : ''}
      ${incoming.map(p => `<div class="fl-req"><span>👋 <b>${esc(p.names?.[p.by] || 'Someone')}</b> wants to be friends</span>${preview ? '' : `<button class="btn btn-primary" data-yes="${esc(p.id)}">Accept</button><button class="btn btn-ghost" data-no="${esc(p.id)}">No thanks</button>`}</div>`).join('')}
      ${outgoing.map(p => `<div class="fl-req"><span>⏳ Waiting for <b>${esc(p.names?.[p.to] || 'your friend')}</b> to say yes</span>${preview ? '' : `<button class="fl-x" data-cancel="${esc(p.id)}">Cancel</button>`}</div>`).join('')}
      ${lcHtml()}
      ${friendIds.length ? `${chips}<p class="fl-sub">${subLine}</p>
        <div class="fl-table">${boardRows.map(r => rowHtml(r, uid, board === 'time') + (manage && r.uid !== uid ? `<div style="text-align:right;margin:-2px 4px 4px"><button class="fl-x" data-rm="${esc(pairOfId(r.uid)?.id || '')}">Remove ${esc(r.card?.name || r.fallback || 'friend')}</button></div>` : '')).join('')}</div>
        <div class="fl-foot">${prizeLine} Friends see your first name, limpet, level, league points, revision time, and points in subjects you both study. Nothing else.</div>`
      : `<p class="fl-sub">Race your friends each week. Invite friends (even if they're not on Lobe Limpet yet), or add a friend's code. Friends see your first name, limpet, level, weekly points and revision time (and points in subjects you both study), and your parents are told when you add someone.</p>`}
    </div>`;
    box.querySelectorAll('[data-lcb]').forEach(b => b.onclick = () => { const k = b.dataset.lcb; lcOpen.has(k) ? lcOpen.delete(k) : lcOpen.add(k); draw(); });
    box.querySelector('[data-lc="refresh"]')?.addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Refreshing…';
      const before = JSON.stringify(lc || []);
      lc = null;
      try { await draw(); toast(JSON.stringify(lc || []) === before ? 'Scores are up to date' : 'Scores updated', 'success'); }
      catch (x) { b.disabled = false; b.textContent = 'Refresh'; toast("Couldn't refresh. Try again.", 'error'); }
    });
    box.querySelector('[data-fl="add"]')?.addEventListener('click', () => openAdd());
    box.querySelector('[data-fl="share"]')?.addEventListener('click', () => openShare());
    box.querySelectorAll('[data-board]').forEach(b => b.onclick = () => { board = b.dataset.board; draw(); });
    box.querySelector('[data-fl="manage"]')?.addEventListener('click', () => { manage = !manage; draw(); });
    box.querySelectorAll('[data-yes],[data-no]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await answer(uid, b.dataset.yes || b.dataset.no, !!b.dataset.yes); toast(b.dataset.yes ? 'Friend added!' : 'OK, no thanks', 'success'); draw(); }
      catch (e) { b.disabled = false; toast('Could not save. Try again.', 'error'); }
    });
    box.querySelectorAll('[data-cancel],[data-rm]').forEach(b => b.onclick = async () => {
      const id = b.dataset.cancel || b.dataset.rm; if (!id) return;
      if (b.dataset.rm && !confirm('Remove this friend? You can add each other again later.')) return;
      try { await removeFriend(id); draw(); } catch (e) { toast('Could not save. Try again.', 'error'); }
    });
    return pairs;
  }

  // A Lobe Limpet pop-up (Home has no modal styles of its own)
  function overlay(title, inner) {
    const wrap = document.createElement('div');
    wrap.className = 'fl-overlay';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', title);
    wrap.innerHTML = `<div class="fl-modal"><div class="fl-mhead"><h2>${esc(title)}</h2><button class="fl-mclose" aria-label="Close">✕</button></div>${inner}</div>`;
    document.body.appendChild(wrap);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.querySelector('.fl-mclose').onclick = close;
    wrap.onclick = e => { if (e.target === wrap) close(); };
    return { wrap, close };
  }

  // Add a friend: type their code, see whose it is, then send
  function openAdd(prefill = '') {
    const { wrap, close } = overlay('Add a friend', `
      <p class="fl-sub">Ask your friend for their friend code. They'll find it in their Friends league under <b>Invite friends</b>.</p>
      <label class="fl-label" for="fl-code-in">Their friend code</label>
      <div class="fl-inrow"><span class="fl-pre">FR-</span><input id="fl-code-in" class="fl-in" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AB3CD" inputmode="text"></div>
      <div class="fl-found" id="fl-found" aria-live="polite"></div>
      <p class="fl-sub" style="margin-top:10px">Once they say yes, you'll be in each other's league. Friends see your first name, limpet, level, weekly points and revision time, plus points in subjects you both study. Nothing else, and your parents are told.</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn btn-ghost" data-a="cancel">Cancel</button><button class="btn btn-primary" data-a="send" disabled>Send friend request</button></div>`);
    const input = wrap.querySelector('#fl-code-in'), found = wrap.querySelector('#fl-found'), send = wrap.querySelector('[data-a="send"]');
    let match = null, seq = 0;
    // Pasting a whole message or link works too: find the FR- code inside it
    const pick = v => { const m = /FR-?([A-HJ-NP-Z2-9]{5})(?![A-Z0-9])/i.exec(String(v)); return m ? m[1].toUpperCase() : String(v).toUpperCase().replace(/^FR-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 5); };
    const check = async () => {
      const raw = pick(input.value);
      if (input.value !== raw) input.value = raw;
      match = null; send.disabled = true; found.className = 'fl-found';
      if (raw.length < 5) { found.textContent = ''; return; }
      const mine = ++seq;
      found.textContent = 'Looking…';
      try {
        const c = await lookUpCode('FR-' + raw);
        if (mine !== seq) return;
        if (c.uid === uid) { found.textContent = "That's your own code. Share it with a friend instead."; found.className = 'fl-found bad'; return; }
        match = c; send.disabled = false;
        found.innerHTML = `✓ This is <b>${esc(c.first)}</b>'s code`; found.className = 'fl-found ok';
      } catch (e) { if (mine === seq) { found.textContent = e.message; found.className = 'fl-found bad'; } }
    };
    input.addEventListener('input', check);
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && match) send.click(); });
    wrap.querySelector('[data-a="cancel"]').onclick = close;
    send.onclick = async () => {
      if (!match) return;
      send.disabled = true; send.textContent = 'Sending…';
      try {
        const r = await sendRequest(uid, profile, match.code);
        close();
        toast(r.accepted ? `You and ${r.first} are now friends!` : `Friend request sent to ${r.first}. They'll see it in their Friends league.`, 'success');
        draw();
      } catch (e) { found.textContent = e.message; found.className = 'fl-found bad'; send.textContent = 'Send friend request'; send.disabled = false; }
    };
    if (prefill) { input.value = String(prefill).replace(/^FR-/i, ''); check(); }
    setTimeout(() => input.focus(), 50);
  }

  async function openShare() {
    let code;
    try { code = await myFriendCode(uid, profile); } catch (e) { toast(e.message, 'error'); return; }
    const link = friendLink(code, profile.name);
    const text = `I'm revising with Lobe Limpet. Join me and race me in my friends league! My friend code is ${code}: ${link}`;
    const { wrap } = overlay('Invite friends', `
      <p class="fl-sub">Send your link to friends you know. If they're not on Lobe Limpet yet, it takes them to sign up free and then you'll be in each other's league. Friends already on it can tap <b>Add a friend</b> and type your code.</p>
      <div class="fl-code">${esc(code)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
        <button class="btn btn-primary" data-s="share">Share link</button><button class="btn btn-secondary" data-s="copy">Copy link</button><button class="btn btn-secondary" data-s="code">Copy code</button>
      </div>`);
    wrap.querySelector('[data-s="code"]').onclick = async () => { try { await navigator.clipboard.writeText(code); toast(`Copied ${code}`, 'success'); } catch (e) { prompt('Copy this:', code); } };
    wrap.querySelector('[data-s="copy"]').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied', 'success'); } catch (e) { prompt('Copy this:', text); } };
    wrap.querySelector('[data-s="share"]').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Lobe Limpet', text }); } catch (e) {} }
      else { try { await navigator.clipboard.writeText(text); toast('Copied: paste it in a message', 'success'); } catch (e) { prompt('Copy this:', text); } }
    };
    draw();
  }

  const pairs = await draw();
  if (pairs) stashed(pairs).then(() => draw());
}

/* ── Parent: My students → Progress ────────────────────────── */
export async function mountParentFriends(box, { studentId, first = 'They', toast = () => {} }) {
  if (!box) return { pairs: [], card: null };
  if (!document.getElementById('fl-css')) document.head.insertAdjacentHTML('beforeend', `<style id="fl-css">${CSS}</style>`);
  box.innerHTML = '';
  const card = await getDoc(doc(db, 'leagueCards', studentId)).then(d => d.exists() ? d.data() : null).catch(() => null);
  const ids = card?.friends || [];
  const pairs = !ids.length ? [] : (await Promise.all(ids.map(id => getDoc(doc(db, 'friends', pairOf(studentId, id))).then(d => d.exists() ? { id: d.id, ...d.data() } : null).catch(() => null))))
    .filter(p => p && ['accepted', 'pending'].includes(p.status));
  if (!pairs.length) return { pairs, card };
  const when = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '';
  const nameOf = p => p.names?.[p.members.find(m => m !== studentId)] || 'A friend';
  const friends = pairs.filter(p => p.status === 'accepted').sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const asks = pairs.filter(p => p.status === 'pending');
  box.innerHTML = `<div class="fl" style="margin-top:4px">
    <div class="fl-head"><span class="fl-title">${esc(first)}'s friends <small style="font-weight:600;color:var(--color-text-muted)">${friends.length}</small></span></div>
    ${friends.length ? friends.map(p => `<div class="fl-req"><span><b>${esc(nameOf(p))}</b> <small style="color:var(--color-text-muted)">${p.at ? `friends since ${esc(when(p.at))}` : ''}</small></span><button class="fl-x" data-prm="${esc(p.id)}" data-nm="${esc(nameOf(p))}">Remove</button></div>`).join('') : `<p class="fl-sub">No friends yet.</p>`}
    ${asks.length ? `<div class="fl-title" style="margin:12px 0 6px;font-size:0.9rem">Waiting for an answer</div>${asks.map(p => `<div class="fl-req"><span>${p.by === studentId ? `${esc(first)} asked <b>${esc(nameOf(p))}</b>` : `<b>${esc(nameOf(p))}</b> asked ${esc(first)}`} <small style="color:var(--color-text-muted)">${esc(when(p.at))}</small></span></div>`).join('')}` : ''}
  </div>`;
  box.querySelectorAll('[data-prm]').forEach(b => b.onclick = async () => {
    if (!confirm(`Remove ${b.dataset.nm} from ${first}'s friends? They'll leave each other's friends league.`)) return;
    try { await removeFriend(b.dataset.prm); toast('Friend removed', 'success'); mountParentFriends(box, { studentId, first, toast }); }
    catch (e) { toast('Could not remove. Try again.', 'error'); }
  });
  return { pairs, card };
}
