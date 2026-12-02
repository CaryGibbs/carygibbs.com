// ============================================================
// LOBE LIMPET DEMO: stand-in for Firebase Auth
// Always "signed in" as the demo parent (Alex) or student (Sam),
// whichever view the visitor picked. Nothing reaches Firebase.
// ============================================================
const D = window.__DEMO || {};
const uid = window.__DEMO_UID || 'demo-parent';
const u = D['users/' + uid] || {};
const user = {
  uid, email: u.email || 'demo@example.com', displayName: u.name || 'Demo', emailVerified: true, isAnonymous: false,
  metadata: { creationTime: new Date(u.createdAt || Date.now()).toUTCString(), lastSignInTime: new Date().toUTCString() },
  providerData: [{ providerId: 'password' }],
  getIdToken: async () => 'demo-token', getIdTokenResult: async () => ({ token: 'demo-token', claims: {} }), reload: async () => {},
};
const auth = { currentUser: user, app: { name: '[DEFAULT]' } };
const demoOnly = () => { window.LLDemo?.note('That would change the account, so it is switched off in the demo.'); return Promise.resolve(); };

export const getAuth = () => auth;
export const initializeAuth = () => auth;
export const onAuthStateChanged = (a, cb) => { setTimeout(() => (typeof cb === 'function' ? cb : cb?.next)?.(user), 5); return () => {}; };
export const onIdTokenChanged = onAuthStateChanged;
// Signing out of the demo goes back to the demo's front door
export const signOut = async () => { window.LLDemo?.restart(); };
export const signInWithEmailAndPassword = async () => ({ user });
export const createUserWithEmailAndPassword = async () => { await demoOnly(); throw Object.assign(new Error('demo'), { code: 'auth/operation-not-allowed' }); };
export const sendPasswordResetEmail = demoOnly;
export const sendEmailVerification = demoOnly;
export const updateProfile = demoOnly;
export const updatePassword = demoOnly;
export const updateEmail = demoOnly;
export const verifyBeforeUpdateEmail = demoOnly;
export const reauthenticateWithCredential = async () => ({ user });
export const deleteUser = demoOnly;
export const applyActionCode = demoOnly;
export const confirmPasswordReset = demoOnly;
export const verifyPasswordResetCode = async () => user.email;
export const EmailAuthProvider = { credential: () => ({}) };
export const browserLocalPersistence = {};
export const browserSessionPersistence = {};
export const setPersistence = async () => {};
