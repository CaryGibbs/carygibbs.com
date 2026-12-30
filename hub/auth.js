// ============================================================
// CLASP — Shared Auth Utilities (Firestore version)
// ============================================================

import { auth, db } from './firebase-config.js?v=20261230c';
import { ensureAccountNo } from './account-no.js?v=20261230c';
import { defaultTheme } from './look-of.js?v=20261230c';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, getDocs, collection, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { logEvent, setLogActor, pageRole } from './log.js?v=20261230c';

// Never wait forever on the network: give up after `ms` so the UI can recover
function withTimeout(promise, ms, label = 'Request') {
  let t;
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, reject) => { t = setTimeout(() => {
      const e = new Error(`${label} timed out`); e.code = 'clasp/timeout'; reject(e);
    }, ms); }),
  ]);
}

// Read the profile with a timeout and one retry (first connection on a phone can be slow)
export async function getUserProfile(uid) {
  let lastErr;
  for (const ms of [8000, 12000]) {
    try {
      const snap = await withTimeout(getDoc(doc(db, 'users', uid)), ms, 'Loading your profile');
      return snap.exists() ? snap.data() : null;
    } catch (e) { lastErr = e; console.warn('getUserProfile attempt failed:', e.message); }
  }
  throw lastErr;
}

// A sign-in made in the last couple of minutes may not have its record yet:
// another tab can be in the middle of signing up. Sign-in is shared between
// tabs, so signing out here would sign that tab out half way through.
function justMade() {
  const at = Date.parse(auth.currentUser?.metadata?.creationTime || '') || 0;
  return !!at && Date.now() - at < 120000;
}
// The record, waiting up to 15 seconds for one that's still being made
async function profileWhenReady(uid) {
  let profile = await getUserProfile(uid);
  for (let i = 0; !profile && i < 15 && auth.currentUser?.uid === uid && justMade(); i++) {
    await new Promise(r => setTimeout(r, 1000));
    profile = await getUserProfile(uid);
  }
  return profile;
}

/* ── "View as" preview ────────────────────────────────────
   An admin or parent opens hub.html?viewAs=<studentUid> in a new window.
   The student id is kept in sessionStorage, which belongs to that one
   window, so every page in it shows the student's view while other
   windows stay normal. The viewer stays signed in as themselves.
   Pages receive a stand-in user whose uid is not a real account, and
   check isPreview() to skip saving anything. */
const VIEW_AS_KEY = 'clasp_viewAs';
(function captureViewAs() {
  try {
    const id = new URLSearchParams(location.search).get('viewAs');
    if (id) sessionStorage.setItem(VIEW_AS_KEY, id);
  } catch (e) {}
})();

let _preview = null; // { viewer, viewerProfile, student }
export function isPreview() { return !!_preview; }
export function previewInfo() { return _preview; }

// Only the student-facing pages can be previewed. Opening any other page
// (admin, parent, teacher) in the window ends the preview.
const PREVIEW_PAGES = ['hub.html', 'profile.html', 'quiz.html', 'mindmap.html', 'cards.html'];
function viewAsId() {
  const page = location.pathname.split('/').pop() || 'login.html';
  try {
    if (!PREVIEW_PAGES.includes(page)) { sessionStorage.removeItem(VIEW_AS_KEY); return null; }
    return sessionStorage.getItem(VIEW_AS_KEY);
  } catch (e) { return null; }
}

export function exitPreview() {
  try { sessionStorage.removeItem(VIEW_AS_KEY); } catch (e) {}
  // back to the view the viewer was last using (admin, teacher or parent)
  let last = null;
  try { last = localStorage.getItem('clasp_view_' + _preview?.viewer?.uid); } catch (e) {}
  const views = viewsOf(_preview?.viewerProfile);
  const back = VIEW_HOME[views.includes(last) ? last : views[views.length - 1]] || 'parent.html';
  window.close();                                   // works when we opened the window
  setTimeout(() => { window.location.href = back; }, 150); // otherwise go back to the dashboard
}

/* ── Practice mode: the new "View as" (Dec 2026) ─────────────
   hub.html?practice=<studentUid> in a new window. dev-flag.js loads
   practice/practice-mode.js, which makes the pages believe the student
   is signed in, reads the database for real (as the adult) and keeps
   every write in a throwaway copy for that window. So the adult gets the
   student's exact experience, can try anything, and nothing changes
   for real. isPreview() stays false (pages behave as for the student);
   isPractice() says it's practice. */
let _practice = null; // { viewer, viewerProfile, student, canSet, readOnly }
export function isPractice() { return !!_practice; }
export function practiceInfo() { return _practice; }
const VIEW_HOME_OF = p => { const v = viewsOf(p); return { parent: 'parent.html', teacher: 'teacher-dashboard.html', admin: 'admin.html' }[v[v.length - 1]] || 'parent.html'; };
function clearPractice() {
  try {
    const ss = sessionStorage;
    ss.removeItem('ll_practice');
    for (let i = ss.length - 1; i >= 0; i--) { const k = ss.key(i); if (k && k.startsWith('llpr:')) ss.removeItem(k); }
  } catch (e) {}
}
export function exitPractice() {
  const viewer = _practice?.viewer || window.LL_PRACTICE?.realUserNow?.();
  const vp = _practice?.viewerProfile;
  clearPractice();
  let back = vp ? VIEW_HOME_OF(vp) : 'parent.html';
  try {
    const last = window.__llRealLocal?.getItem('clasp_view_' + viewer?.uid);
    const map = { parent: 'parent.html', teacher: 'teacher-dashboard.html', admin: 'admin.html' };
    if (vp && viewsOf(vp).includes(last)) back = map[last];
  } catch (e) {}
  window.close();                                    // works when we opened the window
  setTimeout(() => { window.location.href = back; }, 150);
}
// Start again: back to the student's real account, forgetting what was tried
export function restartPractice() {
  const id = _practice?.student?.id || window.LL_PRACTICE?.studentUid;
  if (!id) return;
  window.location.href = 'hub.html?practice=' + encodeURIComponent(id);
}
if (window.LL_PRACTICE) window.LL_PRACTICE.exit = exitPractice;

// Who can change this student's settings for real (in their own page, not here):
// their parents and guardians, and admins. A student aged 16 or over who
// signed up themselves chooses their own: their parents can see them only.
export function settingsAccess(viewerUid, viewerProfile, student) {
  const guardian = student.parentUid === viewerUid || (student.guardianIds || []).includes(viewerUid);
  const admin = hasRole(viewerProfile, 'admin');
  if (!guardian && !admin) return { show: false };
  const own = student.ageBand === '16+';
  return { show: true, canSet: admin || !own, guardian, admin, own };
}

function showPracticeBar(student, viewer, viewerProfile) {
  if (document.getElementById('llpr-bar')) return;
  const first = String((student.name || 'student').split(' ')[0]);
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const acc = settingsAccess(viewer.uid, viewerProfile, student);
  const teacherOnly = hasRole(viewerProfile, 'teacher') && !acc.show;
  const real = window.LL_PRACTICE?.realCreate === true;
  const ai = teacherOnly ? 'AI marking and hints use your AI allowance.' : hasRole(viewerProfile, 'admin') && !acc.guardian ? 'AI marking and hints use your AI allowance.' : 'AI marking and hints use your family’s AI allowance.';
  const bar = document.createElement('div');
  bar.id = 'llpr-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Practice mode');
  bar.innerHTML = `<span class="llpr-who"><span class="llpr-tag">Practice mode</span><span><i data-icon="eye"></i> Viewing as ${esc(first)}</span></span>
    <span class="llpr-sub" title="${esc(ai)}">${real ? `Quizzes, scores and settings aren’t saved. Revision you make or snap is.` : `Try anything: nothing here is saved to ${esc(first)}’s account.`}</span>
    <span class="llpr-btns">
      ${acc.show ? `<button type="button" class="llpr-settings">${acc.canSet ? `Change ${esc(first)}’s settings` : `See ${esc(first)}’s settings`}</button>` : ''}
      <button type="button" class="llpr-restart" title="Back to ${esc(first)}’s real account, forgetting what you tried here">Start again</button>
      <button type="button" class="llpr-exit">Exit</button>
    </span>`;
  document.body.prepend(bar);
  bar.querySelector('.llpr-exit').onclick = exitPractice;
  bar.querySelector('.llpr-restart').onclick = restartPractice;
  const sb = bar.querySelector('.llpr-settings');
  if (sb) sb.onclick = () => openRealSettings(student, acc);
  // "Sign out" only leaves practice here, so say so
  document.querySelectorAll('[onclick*="doSignOut"]').forEach(b => { b.textContent = 'Exit practice'; });
  // Pages laid out as a row (sidebar beside the page, like Revision packs):
  // the bar gets its own full-width row on top instead of becoming a column
  const bs = getComputedStyle(document.body);
  const row = bs.display.includes('flex') && !bs.flexDirection.startsWith('column');
  if (row) {
    document.body.style.flexWrap = 'wrap';
    document.body.style.alignContent = 'flex-start';
    bar.style.flex = '0 0 100%';
  }
  const style = document.createElement('style');
  const place = () => {
    const h = bar.offsetHeight;
    // Full-screen panels start below the bar, so it never covers their Close button
    document.documentElement.style.setProperty('--llpr-h', h + 'px');
    style.textContent = `.topnav{top:${h}px !important;} .jumpbar{top:${h + 64}px !important;}` +
      (row ? ` body > .sidebar{top:${h}px !important;height:calc(100vh - ${h}px) !important;} .main > .topbar{top:${h}px !important;}` : '');
  };
  place();
  document.head.appendChild(style);
  window.addEventListener('resize', place);
  // The tab title says it too
  const mark = () => { if (!document.title.includes('👁')) document.title = document.title.replace(/^(DEV · )?/, `$1👁 ${first} · `); };
  mark(); setTimeout(mark, 1500);
  // Once per window: what practice mode is
  try {
    if (!sessionStorage.getItem('llpr:told')) {
      sessionStorage.setItem('llpr:told', '1');
      setTimeout(() => window.LL_PRACTICE?.note?.(real
        ? `You’re seeing exactly what ${first} sees. Quizzes, scores, rewards and settings here are practice only. Revision you make or snap (packs, flashcards, tests and marked papers) is saved to ${first}’s account. ${ai}`
        : `You’re seeing exactly what ${first} sees. Try anything: quizzes, settings, rewards. Nothing is saved, and nothing is sent. ${ai}`), 700);
    }
  } catch (e) {}
}

// The real settings live on the adult's own page: the student's Settings
// in Progress for parents, the student's progress window for admins
function openRealSettings(student, acc) {
  const url = acc.guardian ? `parent.html#progress/${encodeURIComponent(student.id)}/settings/account` : `admin.html?settings=${encodeURIComponent(student.id)}`;
  try {
    const o = window.opener;
    if (o && !o.closed && o.location.origin === location.origin) {
      const page = url.split(/[?#]/)[0];
      if (o.location.pathname.endsWith('/' + page) && url.includes('#')) o.location.hash = url.split('#')[1];
      else o.location.href = url;
      o.focus();
      window.LL_PRACTICE?.note?.('Opened in your other window. Changes made there are real. Tap Start again here to see them.');
      return;
    }
  } catch (e) { /* a different window: open a new one */ }
  window.open(url, '_blank');
}

async function canView(user, viewerProfile, studentUid, student) {
  if (hasRole(viewerProfile, 'admin')) return true;
  if (student.parentUid === user.uid || (student.guardianIds || []).includes(user.uid)) return true;
  if (hasRole(viewerProfile, 'teacher') && Object.keys(student.classes || {}).length) {
    // a teacher can preview students in their own classes
    const mine = await getDocs(collection(db, 'users', user.uid, 'classes')).catch(() => null);
    const ids = new Set(); mine?.forEach(d => ids.add(d.id));
    if (Object.keys(student.classes).some(c => ids.has(c))) return true;
  }
  if (!hasRole(viewerProfile, 'parent')) return false;
  const link = await getDoc(doc(db, 'users', user.uid, 'children', studentUid)).catch(() => null);
  return !!link?.exists();
}

function showPreviewBanner(student) {
  if (document.getElementById('clasp-preview-bar')) return;
  const first = (student.name || 'student').split(' ')[0];
  const bar = document.createElement('div');
  bar.id = 'clasp-preview-bar';
  bar.style.cssText = 'position:sticky;top:0;z-index:1000;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:8px 16px;background:#f59f00;color:#1a1a1a;font-family:var(--font-ui,system-ui);font-size:0.85rem;font-weight:700;text-align:center;';
  bar.innerHTML = `<span><i data-icon="eye"></i> Viewing as ${first.replace(/</g,'&lt;')} · preview only, nothing is saved</span>
    <button id="clasp-preview-exit" style="background:#1a1a1a;color:#fff;border:none;border-radius:999px;padding:5px 12px;font:inherit;font-size:0.8rem;cursor:pointer;">Exit preview</button>`;
  document.body.prepend(bar);
  document.getElementById('clasp-preview-exit').onclick = exitPreview;
  // "Sign out" buttons only leave the preview here, so say so
  document.querySelectorAll('[onclick*="doSignOut"]').forEach(b => { b.textContent = 'Exit preview'; });
  // Sticky page headers sit just under the bar
  const h = bar.offsetHeight;
  const style = document.createElement('style');
  style.textContent = `.topnav{top:${h}px !important;} .jumpbar{top:${h + 64}px !important;}`;
  document.head.appendChild(style);
}

// Family Plus. A student: plusFrom must be one of their own parents, and that
// parent must have Plus. A co-parent: plusFrom is another parent with Plus and
// plusVia a student they both look after (checked the same way by the
// security rules and the AI Worker, so a made-up value gives nothing).
export function familyPlusFrom(profile) {
  const from = profile?.plusFrom;
  return typeof from === 'string' && from && (profile.parentUid === from || (profile.guardianIds || []).includes(from)) ? from : null;
}
const parentsOfRec = s => [s?.parentUid, ...(s?.guardianIds || [])].filter(Boolean);
export async function withFamilyPlus(profile, uid = '') {
  if (!profile || isPlusTier(profile)) return profile;
  const from = familyPlusFrom(profile);
  if (from) {
    const p = await getDoc(doc(db, 'users', from)).catch(() => null);
    profile._familyPlus = !!p?.exists?.() && coversFamily(p.data());
  } else if (uid && typeof profile.plusFrom === 'string' && profile.plusFrom && typeof profile.plusVia === 'string' && profile.plusVia) {
    const [s, p] = await Promise.all([
      getDoc(doc(db, 'users', profile.plusVia)).catch(() => null),
      getDoc(doc(db, 'users', profile.plusFrom)).catch(() => null),
    ]);
    const ps = parentsOfRec(s?.data?.());
    profile._familyPlus = ps.includes(uid) && ps.includes(profile.plusFrom) && profile.plusFrom !== uid
      && !!p?.exists?.() && coversFamily(p.data());
  }
  return profile;
}

// One free try per family: a student (not also a parent or teacher) with a
// parent shares that parent's try, so show the family's total used. The
// Worker does the real counting; this only keeps "what's left" honest.
export async function withFamilyTrial(profile) {
  if (!profile || hasPlus(profile)) return profile;
  const r = rolesOf(profile);
  const parent = parentsOfRec(profile)[0];
  if (!r.has('student') || r.has('parent') || r.has('teacher') || !parent) return profile;
  const p = await getDoc(doc(db, 'users', parent)).catch(() => null);
  const used = Number(p?.data?.()?.aiTrialUsed) || 0;
  if (used > (Number(profile.aiTrialUsed) || 0)) profile.aiTrialUsed = used;
  return profile;
}

const SEEN_EVERY = 15 * 60000;   // every 15 min at most, so parents' "Last logged in" is close to right
function markSeen(uid, profile) {
  const now = Date.now();
  if (now - (Number(profile.lastSeenAt) || 0) < SEEN_EVERY) return;
  profile.lastSeenAt = now;
  updateDoc(doc(db, 'users', uid), { lastSeenAt: now }).catch(() => {});
}

// Checks before anything of the student's is shown: the database copy
// is in place (so nothing can be saved for real), and this adult may see
// this student (the same check as the old View as). Otherwise the window
// goes back to normal.
async function startPractice(user) {
  const P = window.LL_PRACTICE;
  // (the sign-in page sends a signed-in adult on to their own home)
  const bail = () => { clearPractice(); window.location.replace('login.html'); return null; };
  if (!user?.isPractice || !window.__llPracticeFs || user.uid !== P.studentUid) { console.warn('Practice mode could not start safely'); return bail(); }
  const viewer = P.realUserNow?.();
  if (!viewer) return bail();
  const [viewerProfile, student] = await Promise.all([getUserProfile(viewer.uid), getUserProfile(P.studentUid)]);
  if (!viewerProfile || viewerProfile.deleted || !student || !isStudent(student) || !(await canView(viewer, viewerProfile, P.studentUid, student))) {
    clearPractice(); window.location.replace(viewerProfile && viewsOf(viewerProfile).length ? VIEW_HOME_OF(viewerProfile) : 'login.html'); return null;
  }
  _practice = { viewer, viewerProfile, student: { id: P.studentUid, ...student } };
  // Revision made or snapped here is real for their parents and guardians (not a
  // 16+ student who signed up themselves) and admins; for teachers it's practice too
  P.realCreate = settingsAccess(viewer.uid, viewerProfile, student).canSet === true;
  _practice.realCreate = P.realCreate;
  setLogActor(viewer.uid, viewerProfile, hasRole(viewerProfile, 'admin') ? 'admin' : hasRole(viewerProfile, 'teacher') && !hasRole(viewerProfile, 'parent') ? 'teacher' : 'parent');
  const go = () => showPracticeBar(_practice.student, viewer, viewerProfile);
  document.body ? go() : document.addEventListener('DOMContentLoaded', go);
  const profile = student;
  await withFamilyPlus(profile, P.studentUid);
  await withFamilyTrial(profile);
  showTheme(profile);
  return { user, profile };
}

export function requireAuth(callback) {
  // If the account hasn't loaded after 15 seconds (a stalled connection, e.g.
  // after the computer slept), offer Try again instead of "Loading…" forever
  let loaded = false;
  const stall = setTimeout(() => { if (!loaded) showConnectionProblem(); }, 15000);
  onAuthStateChanged(auth, async (user) => {
    if (!user) { clearTimeout(stall); window.location.href = 'login.html'; return; }
    try {
      // Practice mode: the student's pages, with nothing saved (see above)
      if (window.LL_PRACTICE) {
        const r = await startPractice(user);
        loaded = true; clearTimeout(stall);
        if (!r) return;
        callback(r.user, r.profile);
        return;
      }
      let profile = await profileWhenReady(user.uid);
      loaded = true; clearTimeout(stall);
      document.getElementById('clasp-conn-problem')?.remove();
      // (an account in Recently deleted is signed out too: its sign-in is off)
      if (!profile || profile.deleted) { if (profile || !justMade()) await signOut(auth); window.location.href = 'login.html'; return; }
      // Weak password caught at sign-in: hold them on the "choose a new password"
      // screen until it's changed, so it can't be skipped by opening a page directly.
      if (profile.mustChangePassword && (location.pathname.split('/').pop() || '') !== 'set-password.html') {
        window.location.href = 'set-password.html?force=1'; return;
      }
      setLogActor(user.uid, profile, pageRole());
      rememberHome(profile);

      const targetId = viewAsId();
      if (targetId && targetId !== user.uid) {
        const student = await getUserProfile(targetId);
        if (student && await canView(user, profile, targetId, student)) {
          _preview = { viewer: user, viewerProfile: profile, student: { id: targetId, ...student } };
          setLogActor(user.uid, profile, hasRole(profile, 'admin') ? 'admin' : hasRole(profile, 'teacher') && !hasRole(profile, 'parent') ? 'teacher' : 'parent');
          showPreviewBanner(student);
          profile = student;
          user = { uid: 'preview-readonly', previewOf: targetId, isPreview: true };
        } else {
          try { sessionStorage.removeItem(VIEW_AS_KEY); } catch (e) {}
        }
      }

      await withFamilyPlus(profile, user.previewOf || user.uid);
      await withFamilyTrial(profile);
      // Your own account number, if you haven't one yet (not while viewing as someone)
      if (!user.isPreview && !profile.accountNo) ensureAccountNo(user.uid, profile).catch(() => {});
      // Last seen (Admin → Users): when they last opened the app, whatever they
      // did. Firebase's own "last sign-in" only changes when a password is typed,
      // and people stay signed in for weeks, so we note it ourselves (at most
      // every 6 hours, so it costs next to nothing). Not while viewing as someone.
      if (!user.isPreview) markSeen(user.uid, profile);
      showTheme(profile);
      callback(user, profile);
    } catch(e) {
      // Network trouble: keep them signed in and offer a retry, rather than bouncing to login
      console.error('requireAuth failed:', e);
      clearTimeout(stall);
      showConnectionProblem();
    }
  });
}

/* ── Roles ────────────────────────────────────────────────
   A person can hold several roles: profile.roles = ['parent','admin'].
   Older accounts only have profile.role (one string); both are read.
   Admins can always use the parent view (as before). */
export function rolesOf(profile) {
  const set = new Set(Array.isArray(profile?.roles) && profile.roles.length ? profile.roles : [profile?.role].filter(Boolean));
  if (set.has('admin')) set.add('parent');
  return set;
}
export function hasRole(profile, role) { return rolesOf(profile).has(role); }

// Plans: 'free' (default) or 'plus'. Nothing is locked yet; this lets any
// feature be switched to Plus later with one check: hasPlus(profile).
// Plus is stored in profile.tier. (It used to be profile.plan, which is also
// where the study plan lives, so a few accounts may still have plan 'plus'.)
// Plus an admin gave for a set time has users.plusUntil (ms): it stops
// counting at that moment, here, in the security rules and in the Worker.
export function plusExpired(profile) { const t = Number(profile?.plusUntil) || 0; return t > 0 && t <= Date.now(); }
export function isPlusTier(profile) { return (profile?.tier === 'plus' && !plusExpired(profile)) || profile?.plan === 'plus'; }
// A student covered by a parent's Plus: plusFrom names the parent, checked
// when the page loads (withFamilyPlus) and by the security rules
// Whose Plus covers their children: Plus, or an admin
export function coversFamily(profile) { return isPlusTier(profile) || rolesOf(profile).has('admin'); }
export function hasFamilyPlus(profile) { return profile?._familyPlus === true; }
export function planOf(profile) { return isPlusTier(profile) || hasFamilyPlus(profile) ? 'plus' : 'free'; }
export function hasPlus(profile) { return planOf(profile) === 'plus' || hasRole(profile, 'admin'); }
export function isStudent(profile) { return hasRole(profile, 'student'); }
// Free try of creating with AI for parents, teachers and students without Plus. The AI
// Worker counts and enforces it (aiTrial/{uid}); users.aiTrialUsed is its copy,
// for showing what's left. About 30k tokens turns one worksheet into notes and questions.
export const AI_TRIAL_TOKENS = 60000;
const TOKENS_PER_SHEET = 30000;
export function aiTrialLeft(profile) {
  if (!profile || hasPlus(profile)) return 0;
  const r = rolesOf(profile);
  if (!(r.has('parent') || r.has('teacher') || r.has('student'))) return 0;
  return Math.max(0, AI_TRIAL_TOKENS - (Number(profile.aiTrialUsed) || 0));
}
export function onAiTrial(profile) { return aiTrialLeft(profile) > 0; }
export function canUseAI(profile) { return hasPlus(profile) || onAiTrial(profile); }
// "2 revision lists" / "1 revision list" left on the free try
// (teachers pass 'upload': "2 uploads")
export function trialSheetsText(profile, unit = 'revision list') {
  const n = Math.max(1, Math.ceil(aiTrialLeft(profile) / TOKENS_PER_SHEET));
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
// The adult views a person can switch between, in a fixed order
// The last theme shown on this device, so pages can start in it rather than
// flashing a different one while sign-in loads (Dec 2026)
// Their own theme; a student who hasn't picked one gets the default for their age (look-of.js)
function showTheme(profile) {
  const t = profile.theme || (hasRole(profile, 'student') ? defaultTheme(profile) : '');
  if (t) { document.body.setAttribute('data-theme', t); document.documentElement.setAttribute('data-theme', t); rememberTheme(t); }
}
function rememberTheme(t) { try { localStorage.setItem('ll-theme', t); } catch (e) {} }

export function viewsOf(profile) {
  const r = rolesOf(profile);
  return ['parent', 'teacher', 'admin'].filter(v => r.has(v));
}
// Highest role, stored in profile.role for older code
export function primaryRole(roles) {
  return ['admin', 'teacher', 'parent', 'student'].find(r => roles.includes(r)) || 'student';
}
const VIEW_HOME = { parent: 'parent.html', teacher: 'teacher-dashboard.html', admin: 'admin.html' };
export function rememberView(uid, view) { try { localStorage.setItem('clasp_view_' + uid, view); localStorage.setItem('ll_home', VIEW_HOME[view] || 'hub.html'); } catch (e) {} }
// Where "Home" (in the footer of every app page) goes: the student hub, or
// the adult view in use (parent, teacher or admin page)
function rememberHome(profile) {
  try {
    const views = viewsOf(profile);
    const role = pageRole();
    let home = 'hub.html';
    if (views.length) home = views.includes(role) ? VIEW_HOME[role] : (localStorage.getItem('ll_home') || VIEW_HOME[views[views.length - 1]]);
    if (home === 'hub.html' && views.length && !isStudent(profile)) home = VIEW_HOME[views[views.length - 1]];
    localStorage.setItem('ll_home', home);
  } catch (e) {}
}
function lastView(uid) { try { return localStorage.getItem('clasp_view_' + uid); } catch (e) { return null; } }

export function requireRole(role, callback) {
  requireAuth((user, profile) => {
    if (!hasRole(profile, role)) { window.location.href = 'login.html'; return; }
    callback(user, profile);
  });
}

export async function handleSignOut() {
  if (_practice || window.LL_PRACTICE) { exitPractice(); return; } // in practice mode, "Sign out" just leaves it
  if (_preview) { exitPreview(); return; } // in a preview window, "Sign out" just leaves the preview
  await Promise.race([logEvent('account.signout'), new Promise(r => setTimeout(r, 1500))]);
  await signOut(auth);
  try { localStorage.removeItem('ll_home'); localStorage.removeItem('ll_look'); } catch (e) {} // the next person to sign in gets their own home
  try { Object.keys(localStorage).filter(k => k.startsWith('ll-shell')).forEach(k => localStorage.removeItem(k)); } catch (e) {} // and their own menu
  window.location.href = 'login.html';
}

// A pack code from a share link, kept for 30 days by site.js (pack-share.js reads it too)
function pendingPackFromLink() {
  try {
    const r = JSON.parse(localStorage.getItem('ll_pack') || 'null');
    if (r?.code && /^PK-[A-Z0-9]{5}$/.test(r.code) && Date.now() - (r.at || 0) < 30 * 86400000) return r.code;
  } catch (e) { /* storage blocked */ }
  return '';
}

// Throws on failure so the login page can reset its button and show a message.
// Concurrent calls (login handler + auth listener) share one lookup.
let _redirecting = null;
export function redirectByRole(uid) {
  if (_redirecting) return _redirecting;
  _redirecting = (async () => {
    const profile = await profileWhenReady(uid);
    if (!profile) {
      if (!justMade()) await signOut(auth);   // (never while another tab may still be signing up)
      const e = new Error('No profile'); e.code = 'clasp/no-profile'; throw e;
    }
    // Students go to their hub. Adults go to the view they used last,
    // or their highest role.
    const views = viewsOf(profile);
    const last = lastView(uid);
    const view = views.includes(last) ? last : (views.includes('admin') ? 'admin' : views.includes('teacher') ? 'teacher' : 'parent');
    // A pack code from a share link (site.js kept it): open My packs to see it
    const pack = pendingPackFromLink();
    if (pack) {
      const mine = !views.length ? 'student' : view !== 'admin' ? view : views.includes('parent') ? 'parent' : views.includes('teacher') ? 'teacher' : '';
      if (mine) { try { localStorage.removeItem('ll_pack'); } catch (e) {} window.location.href = `admin.html?mine=${mine}&code=${encodeURIComponent(pack)}`; return; }
    }
    if (!views.length) { window.location.href = 'hub.html'; return; }
    window.location.href = VIEW_HOME[view];
  })().finally(() => { _redirecting = null; });
  return _redirecting;
}

function showConnectionProblem() {
  if (document.getElementById('clasp-conn-problem')) return;
  const el = document.createElement('div');
  el.id = 'clasp-conn-problem';
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--color-bg,#111);';
  el.innerHTML = `<div style="max-width:360px;text-align:center;font-family:var(--font-ui,system-ui);color:var(--color-text,#eee);">
    <div style="font-size:2.5rem;margin-bottom:12px;color:var(--color-text-muted,#999);"><i data-icon="wifi-off"></i></div>
    <h2 style="font-family:var(--font-heading,system-ui);margin-bottom:8px;">Connection problem</h2>
    <p style="color:var(--color-text-muted,#aaa);margin-bottom:20px;line-height:1.5;">We couldn't load your account. Check your internet connection and try again.</p>
    <button class="btn btn-primary" style="width:100%;padding:12px;" onclick="location.reload()">Try again</button>
    <button class="btn btn-ghost" style="width:100%;padding:10px;margin-top:8px;" id="clasp-conn-signout">Sign out</button>
  </div>`;
  document.body.appendChild(el);
  document.getElementById('clasp-conn-signout').onclick = () => handleSignOut();
}

// Open a student's view in a new window (used by admin and parent dashboards)
// (practice mode: the student's exact pages, nothing saved; the demo,
// with its made-up family, keeps the older read-only preview)
export function openViewAs(studentUid, studentName = '') {
  logEvent('admin.view_as', { target: studentName, targetId: studentUid, detail: 'Practice mode' });
  const url = window.LL_DEMO ? `hub.html?viewAs=${encodeURIComponent(studentUid)}` : `hub.html?practice=${encodeURIComponent(studentUid)}`;
  // A fresh tab each time, brought to the front. (A named, reused tab
  // reloaded quietly in the background in Safari, so View as seemed to do nothing.)
  const w = window.open(url, '_blank');
  if (!w) { window.location.href = url; return; } // pop-up blocked
  try { w.focus(); } catch (e) {}
}

export function generatePassword() {
  const adj  = ['Swift','Bright','Calm','Bold','Kind','Quick','Smart','Cool','Brave','Sharp'];
  const noun = ['Tiger','River','Cloud','Stone','Eagle','Storm','Flame','Wave','Cedar','Frost'];
  return `${adj[Math.floor(Math.random()*adj.length)]}${noun[Math.floor(Math.random()*noun.length)]}${Math.floor(Math.random()*900)+100}`;
}

export function showToast(msg, type = 'info') {
  // Some pages have no toast area of their own; make one so messages
  // (especially errors) are never silently lost
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}
