// ============================================================
// LOBE LIMPET practice mode: sign-in
// The adult stays signed in as themselves (their sign-in is what the
// database and the AI Worker see), but the pages are told the signed-in
// person is the student, so every page behaves exactly as it does for
// the student. Anything that would change a sign-in (signing out,
// passwords, emails) is switched off: "Sign out" just leaves practice.
// auth.js checks that the adult may see this student before anything
// is shown, and that the database copy (practice/firestore.js) is in
// place; if not, the window goes back to normal.
// ============================================================
import * as R from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import './firestore.js?v=20261217x';   // (the copy must be in place before anyone is treated as the student)

const P = window.LL_PRACTICE || {};
const STUDENT = P.studentUid || '';
let REAL = null;      // the real Auth
let realUser = null;  // the adult

const wrapped = new WeakMap();
function asStudent(u) {
  if (!u || !STUDENT || !window.__llPracticeFs) return u;
  if (wrapped.has(u)) return wrapped.get(u);
  const p = new Proxy(u, {
    get(t, k) {
      if (k === 'uid') return STUDENT;
      if (k === 'isPractice') return true;
      if (k === 'realUid') return t.uid;
      if (k === 'emailVerified') return true;   // (the adult's own email isn't the student's: no "confirm your email" notes)
      const v = Reflect.get(t, k, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  wrapped.set(u, p);
  return p;
}
const authProxy = a => new Proxy(a, {
  get(t, k) {
    if (k === 'currentUser') return asStudent(t.currentUser);
    const v = Reflect.get(t, k, t);
    return typeof v === 'function' ? v.bind(t) : v;
  },
});
let PROXY = null;
const real = a => REAL || a;

export function getAuth(app) {
  REAL = R.getAuth(app);
  if (!PROXY) PROXY = authProxy(REAL);
  return PROXY;
}
export function initializeAuth(app, deps) { REAL = R.initializeAuth(app, deps); PROXY = authProxy(REAL); return PROXY; }

export function onAuthStateChanged(a, next, error, done) {
  const fn = typeof next === 'function' ? next : next?.next?.bind(next);
  return R.onAuthStateChanged(real(a), u => { realUser = u; P.realUser = u; fn?.(asStudent(u)); }, error, done);
}
export function onIdTokenChanged(a, next, error, done) {
  const fn = typeof next === 'function' ? next : next?.next?.bind(next);
  return R.onIdTokenChanged(real(a), u => fn?.(asStudent(u)), error, done);
}
P.realUserNow = () => realUser || REAL?.currentUser || null;

// Leaving practice instead of signing the adult out
export async function signOut() { (P.exit || (() => window.close()))(); }

const off = () => { P.note?.('Practice mode: account changes are switched off here.'); return Promise.reject(Object.assign(new Error('Not in practice mode'), { code: 'auth/operation-not-allowed' })); };
export const updatePassword = off;
export const updateProfile = off;
export const updateEmail = off;
export const verifyBeforeUpdateEmail = off;
export const sendEmailVerification = off;
export const sendPasswordResetEmail = off;
export const deleteUser = off;
export const createUserWithEmailAndPassword = off;
export const signInWithEmailAndPassword = off;
export const applyActionCode = off;
export const confirmPasswordReset = off;
export const reauthenticateWithCredential = off;
export const linkWithCredential = off;
