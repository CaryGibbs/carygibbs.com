// LOBE LIMPET: database rules tests (Dec 2026)
// Runs hub/firestore.rules in Google's Firestore emulator with a made-up
// cast of accounts and packs, and checks who can read and change what.
// Run:  cd tools/rules-tests && npm ci && npm test
// (needs Java; GitHub runs it automatically when the rules change)
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, Timestamp } from 'firebase/firestore';
import { PRICES, CATALOGUE, pearlsEarned } from '../../hub/shop.js';

const OWNER = '0hFoAiW9YFhqk2BovndPnoT1Ul22';   // fixed in the rules
const DAY = 86400000;
let env;

// ── The cast ──────────────────────────────────────────────
// Family P: parent P, student S (given P's pack, in teacher T's class)
// Family Q: parent Q, student S2
// X: a stranger who signed themselves up as a student
// A: an admin;  PLUS: a parent with Plus
const users = {
  [OWNER]: { role: 'admin', roles: ['admin'], name: 'Owner' },
  A:  { role: 'admin', roles: ['admin'], name: 'Admin' },
  P:  { role: 'parent', roles: ['parent'], name: 'Parent P', email: 'p@example.com' },
  Q:  { role: 'parent', roles: ['parent'], name: 'Parent Q', email: 'q@example.com' },
  T:  { role: 'teacher', roles: ['teacher'], name: 'Teacher T' },
  S:  { role: 'student', roles: ['student'], name: 'Student S', parentUid: 'P', teacherIds: ['T'], packIds: ['packP'] },
  S2: { role: 'student', roles: ['student'], name: 'Student S2', parentUid: 'Q' },
  X:  { role: 'student', roles: ['student'], name: 'Stranger X', ageBand: '16+' },
  PLUS: { role: 'parent', roles: ['parent'], name: 'Plus parent', tier: 'plus' },
};
const packs = {
  official: { name: 'AQA Biology', visibility: 'official' },
  packP:    { name: 'P family pack', visibility: 'private', ownerUid: 'P' },
  packQ:    { name: 'Q family pack', visibility: 'private', ownerUid: 'Q' },
  lib:      { name: 'Library pack', visibility: 'library', ownerUid: 'Q' },
};

const as = uid => env.authenticatedContext(uid, { email: (users[uid]?.email) || `${uid.toLowerCase()}@example.com` }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'lobe-limpet-rules-test',
    firestore: { rules: readFileSync(new URL('../../hub/firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for (const [id, d] of Object.entries(users)) await setDoc(doc(db, 'users', id), d);
    for (const [id, d] of Object.entries(packs)) {
      await setDoc(doc(db, 'content', id), d);
      await setDoc(doc(db, 'content', id, 'subjects', 'bio'), { name: 'Biology' });
      await setDoc(doc(db, 'content', id, 'subjects', 'bio', 'topics', 'cells'), { name: 'Cells' });
      await setDoc(doc(db, 'content', id, 'subjects', 'bio', 'topics', 'cells', 'questions', 'q1'), { question: 'What is a cell?' });
    }
    // A Plus-only topic in the official pack
    await setDoc(doc(db, 'content', 'official', 'subjects', 'bio', 'topics', 'genes'), { name: 'Genes', plusOnly: true });
    await setDoc(doc(db, 'content', 'official', 'subjects', 'bio', 'topics', 'genes', 'questions', 'q1'), { question: 'What is DNA?' });
    // Teacher T's class with S in it
    await setDoc(doc(db, 'users', 'T', 'classes', 'c1'), { name: '10B' });
    await setDoc(doc(db, 'users', 'T', 'classes', 'c1', 'students', 'S'), { name: 'Student S' });
    // Worker-made records
    await setDoc(doc(db, 'billing', 'P'), { status: 'active' });
    await setDoc(doc(db, 'aiUsage', 'P_2026-12'), { uid: 'P', calls: 3 });
    await setDoc(doc(db, 'emailIndex', 'p@example.com'), { uid: 'P' });
    await setDoc(doc(db, 'supportRequests', 'r1'), { uid: 'P', message: 'Help' });
    await setDoc(doc(db, 'supportRequests', 'plan1'), { uid: 'A', kind: 'beta', category: 'beta-planned', message: 'Old name', status: 'note' });
    await setDoc(doc(db, 'supportRequests', 'fb1'), { uid: 'S', kind: 'beta', category: 'beta-idea', message: 'My words', status: 'new' });
    await setDoc(doc(db, 'logs', 'l1'), { uid: 'P', event: 'x' });
  });
});

// ── Student records: who can see a student ───────────────
test('a student reads their own record', () => assertSucceeds(getDoc(doc(as('S'), 'users/S'))));
test("the student's parent reads them", () => assertSucceeds(getDoc(doc(as('P'), 'users/S'))));
test("the student's teacher reads them", () => assertSucceeds(getDoc(doc(as('T'), 'users/S'))));
test('another family\'s parent cannot read them', () => assertFails(getDoc(doc(as('Q'), 'users/S'))));
test('another student cannot read them', () => assertFails(getDoc(doc(as('S2'), 'users/S'))));
test('a stranger cannot read them', () => assertFails(getDoc(doc(as('X'), 'users/S'))));
test('signed out cannot read them', () => assertFails(getDoc(doc(anon(), 'users/S'))));
test('a student cannot read an adult\'s record they are not linked to', () => assertFails(getDoc(doc(as('S2'), 'users/P'))));
test('only admins list all users', async () => {
  await assertFails(getDocs(collection(as('P'), 'users')));
  await assertSucceeds(getDocs(collection(as('A'), 'users')));
});

// ── Changing records: no free Plus, no new parents, no self-made admins ──
test('a student cannot give themselves Plus', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { tier: 'plus' })));
test('a student cannot change who their parent is', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { parentUid: 'X' })));
test('a student cannot add a guardian', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { guardianIds: ['X'] })));
test('a student cannot make themselves admin', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { roles: ['student', 'admin'] })));
test('a student cannot add a teacher they have not joined', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { teacherIds: ['T', 'Q'] })));
test('a student can change their own name', () => assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { name: 'Sam' })));
test('a parent cannot give their student Plus', () => assertFails(updateDoc(doc(as('P'), 'users/S'), { tier: 'plus' })));
test('a parent cannot change their student\'s role', () => assertFails(updateDoc(doc(as('P'), 'users/S'), { roles: ['admin'] })));
test('a parent can rename their student', () => assertSucceeds(updateDoc(doc(as('P'), 'users/S'), { name: 'Sammy' })));
test('another parent cannot change the student', () => assertFails(updateDoc(doc(as('Q'), 'users/S'), { name: 'x' })));
test('a parent cannot give themselves Plus', () => assertFails(updateDoc(doc(as('P'), 'users/P'), { tier: 'plus' })));
test('an admin cannot make someone admin (only the owner can)', () => assertFails(updateDoc(doc(as('A'), 'users/P'), { roles: ['parent', 'admin'] })));
test('the owner can make someone admin', () => assertSucceeds(updateDoc(doc(as(OWNER), 'users/P'), { roles: ['parent', 'admin'] })));
test('an admin cannot change the owner', () => assertFails(updateDoc(doc(as('A'), `users/${OWNER}`), { name: 'x' })));
test('nobody but the Worker marks an account deleted', async () => {
  await assertFails(updateDoc(doc(as('P'), 'users/P'), { deleted: true }));
  await assertFails(updateDoc(doc(as('A'), 'users/P'), { deleted: true }));
});
test('a parent can delete their own student', () => assertSucceeds(deleteDoc(doc(as('P'), 'users/S'))));
test('another parent cannot delete the student', () => assertFails(deleteDoc(doc(as('Q'), 'users/S'))));

// ── Signing up ────────────────────────────────────────────
test('signing up as a parent works', () => assertSucceeds(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], name: 'New' })));
test('signing up with Plus is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], tier: 'plus' })));
test('signing up as admin without an invite is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'admin', roles: ['admin'] })));
test('signing up already linked to someone\'s student is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], guardianIds: ['S'] })));
test('a student signing up needs an age band', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'student', roles: ['student'] })));
// Exactly what login.html saves when a student signs up (keep in step with it)
const studentSignUp = (extra = {}) => ({ name: 'New Student', email: 'new+student@example.com', role: 'student', theme: 'edge',
  createdAt: Date.now(), xp: 0, level: 1, streak: 0, sessions: [], classes: {}, classPacks: {}, packIds: [],
  ageConfirmed: { over13: true, at: Date.now() }, ageBand: '16+', terms: { version: '1', at: Date.now() }, teacherIds: [], ...extra });
test('a 16+ student can sign themselves up', () => assertSucceeds(setDoc(doc(as('NEW'), 'users/NEW'), studentSignUp())));
test('a 13 to 15 student can sign themselves up with 7 days', () => assertSucceeds(setDoc(doc(as('NEW'), 'users/NEW'),
  studentSignUp({ ageBand: '13-15', trialEnds: Date.now() + 7 * DAY }))));
test('a student can sign up from a friend\'s code link', () => assertSucceeds(setDoc(doc(as('NEW'), 'users/NEW'),
  studentSignUp({ refFrom: { code: 'CAT', at: Date.now(), site: 'dev' } }))));
test('a new student can read their own record, before and after it is made', async () => {
  await assertSucceeds(getDoc(doc(as('NEW'), 'users/NEW')));
  await assertSucceeds(setDoc(doc(as('NEW'), 'users/NEW'), studentSignUp()));
  await assertSucceeds(getDoc(doc(as('NEW'), 'users/NEW')));
});
test('a 13 to 15 student cannot give themselves a long trial', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'),
  { role: 'student', roles: ['student'], ageBand: '13-15', trialEnds: Date.now() + 30 * DAY })));
test('a parent can create a student linked to themselves', () => assertSucceeds(setDoc(doc(as('P'), 'users/KID'),
  { role: 'student', roles: ['student'], parentUid: 'P' })));
test('a parent cannot create a student for another parent', () => assertFails(setDoc(doc(as('P'), 'users/KID'),
  { role: 'student', roles: ['student'], parentUid: 'Q' })));
test('a student cannot create a "student" record as a parent would', () => assertFails(setDoc(doc(as('S'), 'users/KID'),
  { role: 'student', roles: ['student'], parentUid: 'S' })));

// ── Packs: who reads them ─────────────────────────────────
test('anyone signed in reads an official pack', () => assertSucceeds(getDoc(doc(as('X'), 'content/official'))));
test('signed out cannot read an official pack', () => assertFails(getDoc(doc(anon(), 'content/official'))));
test('a stranger cannot read a family\'s pack', () => assertFails(getDoc(doc(as('X'), 'content/packP'))));
test('a stranger cannot read a family pack\'s questions', () => assertFails(getDoc(doc(as('X'), 'content/packP/subjects/bio/topics/cells/questions/q1'))));
test('the owner reads their pack', () => assertSucceeds(getDoc(doc(as('P'), 'content/packP'))));
test('a student given the pack by their parent reads it', () => assertSucceeds(getDoc(doc(as('S'), 'content/packP/subjects/bio/topics/cells/questions/q1'))));
test('another family\'s parent cannot read it', () => assertFails(getDoc(doc(as('Q'), 'content/packP'))));
test('another family\'s student cannot read it', () => assertFails(getDoc(doc(as('S2'), 'content/packP'))));
test('a student listing another family\'s pack id on their record still cannot read it', async () => {
  await assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { packIds: ['packP', 'packQ'] }));
  await assertFails(getDoc(doc(as('S'), 'content/packQ')));
});
test('anyone signed in reads a library pack', () => assertSucceeds(getDoc(doc(as('X'), 'content/lib'))));
test('listing packs only returns what you may see', async () => {
  await assertFails(getDocs(collection(as('X'), 'content')));
  await assertSucceeds(getDocs(query(collection(as('X'), 'content'), where('visibility', '==', 'official'))));
  await assertSucceeds(getDocs(query(collection(as('P'), 'content'), where('ownerUid', '==', 'P'))));
});

// ── Plus-only topics in official packs ────────────────────
test('without Plus, a Plus-only topic\'s questions are closed', () => assertFails(getDoc(doc(as('X'), 'content/official/subjects/bio/topics/genes/questions/q1'))));
test('without Plus, the free topic\'s questions are open', () => assertSucceeds(getDoc(doc(as('X'), 'content/official/subjects/bio/topics/cells/questions/q1'))));
test('with Plus, the Plus-only topic opens', () => assertSucceeds(getDoc(doc(as('PLUS'), 'content/official/subjects/bio/topics/genes/questions/q1'))));
test('admins open Plus-only topics', () => assertSucceeds(getDoc(doc(as('A'), 'content/official/subjects/bio/topics/genes/questions/q1'))));
test('a student whose parent has Plus opens it', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'users', 'KID'), { role: 'student', roles: ['student'], parentUid: 'PLUS', plusFrom: 'PLUS' }));
  await assertSucceeds(getDoc(doc(as('KID'), 'content/official/subjects/bio/topics/genes/questions/q1')));
});
test('claiming Plus from someone who isn\'t your parent does not open it', async () => {
  await assertSucceeds(updateDoc(doc(as('X'), 'users/X'), { plusFrom: 'PLUS' }));
  await assertFails(getDoc(doc(as('X'), 'content/official/subjects/bio/topics/genes/questions/q1')));
});

// ── Packs: who changes them ───────────────────────────────
test('the owner edits their pack\'s questions', () => assertSucceeds(updateDoc(doc(as('P'), 'content/packP/subjects/bio/topics/cells/questions/q1'), { question: 'Edited' })));
test('a student given the pack cannot edit its questions', () => assertFails(updateDoc(doc(as('S'), 'content/packP/subjects/bio/topics/cells/questions/q1'), { question: 'x' })));
test('a parent cannot edit an official pack', () => assertFails(updateDoc(doc(as('P'), 'content/official/subjects/bio/topics/cells/questions/q1'), { question: 'x' })));
test('an admin edits an official pack', () => assertSucceeds(updateDoc(doc(as('A'), 'content/official/subjects/bio/topics/cells/questions/q1'), { question: 'Edited' })));
test('a parent cannot create an official pack', () => assertFails(setDoc(doc(as('P'), 'content/newpack'), { name: 'x', visibility: 'official', ownerUid: 'P' })));
test('a parent cannot create a pack owned by someone else', () => assertFails(setDoc(doc(as('P'), 'content/newpack'), { name: 'x', visibility: 'private', ownerUid: 'Q' })));
test('a parent creates a private pack of their own', () => assertSucceeds(setDoc(doc(as('P'), 'content/newpack'), { name: 'x', visibility: 'private', ownerUid: 'P' })));
test('an owner cannot put their pack in the library themselves', () => assertFails(updateDoc(doc(as('P'), 'content/packP'), { visibility: 'library' })));
test('an owner cannot approve their own library request', () => assertFails(updateDoc(doc(as('P'), 'content/packP'), { libraryStatus: 'approved' })));
test('an owner can ask for library review', () => assertSucceeds(updateDoc(doc(as('P'), 'content/packP'), { libraryStatus: 'pending' })));
test('a student cannot offer a pack for the library', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'content', 'packS'), { name: 'Mine', visibility: 'private', ownerUid: 'S', studentMade: true }));
  await assertFails(updateDoc(doc(as('S'), 'content/packS'), { libraryStatus: 'pending' }));
});
test('the library author cannot change the library copy', () => assertFails(updateDoc(doc(as('Q'), 'content/lib/subjects/bio/topics/cells/questions/q1'), { question: 'x' })));
test('the library author can delete the library copy', () => assertSucceeds(deleteDoc(doc(as('Q'), 'content/lib'))));
// (Dec 2026: their parent can now change it too, as the student in practice
// mode; their teacher still only reads it)
test('a student\'s parent and teacher read the student\'s own pack; only the parent can change it', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'content', 'packS'), { name: 'Mine', visibility: 'private', ownerUid: 'S', studentMade: true }));
  await assertSucceeds(getDoc(doc(as('P'), 'content/packS')));
  await assertSucceeds(getDoc(doc(as('T'), 'content/packS')));
  await assertSucceeds(updateDoc(doc(as('P'), 'content/packS'), { name: 'x' }));
  await assertFails(updateDoc(doc(as('T'), 'content/packS'), { name: 'y' }));
});

// ── Record ids (added Dec 2026): plain ids only on new records ──
test('a new pack with a quote in its id is refused', () => assertFails(setDoc(doc(as('P'), 'content', "x');alert(1);x('"), { name: 'x', visibility: 'private', ownerUid: 'P' })));
test('a deeper record inside a question can still be written by the owner', () => assertSucceeds(setDoc(doc(as('P'), 'content/packP/subjects/bio/topics/cells/questions/q1/parts/p1'), { text: 'x' })));
test('a stranger cannot read a family pack\'s deeper records', () => assertFails(getDoc(doc(as('X'), 'content/packP/subjects/bio/topics/cells/questions/q1/parts/p1'))));
test('a new subject with odd characters in its id is refused', () => assertFails(setDoc(doc(as('P'), 'content/packP/subjects/a"b'), { name: 'x' })));
test('a new subject with a plain id works', () => assertSucceeds(setDoc(doc(as('P'), 'content/packP/subjects/chem-1'), { name: 'Chemistry' })));
test('a new topic with odd characters in its id is refused', () => assertFails(setDoc(doc(as('P'), 'content/packP/subjects/bio/topics/<t>'), { name: 'x' })));
test('a new question with odd characters in its id is refused', () => assertFails(setDoc(doc(as('P'), "content/packP/subjects/bio/topics/cells/questions/q'1"), { question: 'x' })));
test('a new question with an auto id works', () => assertSucceeds(setDoc(doc(as('P'), 'content/packP/subjects/bio/topics/cells/questions/Ab3dEf9GhIjK'), { question: 'x' })));
test('a new class with odd characters in its id is refused', () => assertFails(setDoc(doc(as('T'), "users/T/classes/c'2"), { name: 'x' })));
test('a new class with a plain id works', () => assertSucceeds(setDoc(doc(as('T'), 'users/T/classes/c2'), { name: '10C' })));
test('existing records with any id can still be edited', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'content', 'packP', 'subjects', 'old id'), { name: 'Old' }));
  await assertSucceeds(updateDoc(doc(as('P'), 'content/packP/subjects/old id'), { name: 'Renamed' }));
});

// ── Classes ───────────────────────────────────────────────
test('a class member reads shared sets; outsiders cannot', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'users/T/classes/c1/sharedSets/S_set1'), { ownerUid: 'S', name: 'Set', cards: [] }));
  await assertSucceeds(getDoc(doc(as('S'), 'users/T/classes/c1/sharedSets/S_set1')));
  await assertFails(getDoc(doc(as('S2'), 'users/T/classes/c1/sharedSets/S_set1')));
});
test('a member cannot share a set as someone else', () => assertFails(setDoc(doc(as('S'), 'users/T/classes/c1/sharedSets/S2_set1'), { ownerUid: 'S2', name: 'x', cards: [] })));
test('only the teacher reads the class list', async () => {
  await assertSucceeds(getDocs(collection(as('T'), 'users/T/classes/c1/students')));
  await assertFails(getDocs(collection(as('S2'), 'users/T/classes/c1/students')));
});

// ── Worker-only and admin-only records ────────────────────
test('nobody writes billing from the app', async () => {
  await assertFails(setDoc(doc(as('P'), 'billing/P'), { status: 'active' }));
  await assertFails(setDoc(doc(as('A'), 'billing/P'), { status: 'active' }));
});
test('a person reads their own billing, not someone else\'s', async () => {
  await assertSucceeds(getDoc(doc(as('P'), 'billing/P')));
  await assertFails(getDoc(doc(as('Q'), 'billing/P')));
});
test('nobody writes AI usage from the app', () => assertFails(setDoc(doc(as('P'), 'aiUsage/P_2026-12'), { uid: 'P', calls: 0 })));
test('only admins look up who uses an email', async () => {
  await assertFails(getDoc(doc(as('Q'), 'emailIndex/p@example.com')));
  await assertSucceeds(getDoc(doc(as('A'), 'emailIndex/p@example.com')));
});
test('only admins read support messages', async () => {
  await assertFails(getDoc(doc(as('P'), 'supportRequests/r1')));
  await assertSucceeds(getDoc(doc(as('A'), 'supportRequests/r1')));
});
test('only admins read the activity log', async () => {
  await assertFails(getDoc(doc(as('P'), 'logs/l1')));
  await assertSucceeds(getDoc(doc(as('A'), 'logs/l1')));
});
test('you cannot log activity as someone else', () => assertFails(setDoc(doc(as('X'), 'logs/l2'), { uid: 'P', event: 'x' })));
test('only admins change settings', async () => {
  await assertFails(setDoc(doc(as('P'), 'settings/signup'), { studentSelf: false }));
  await assertSucceeds(setDoc(doc(as('A'), 'settings/signup'), { studentSelf: false }));
});
test('parent link requests only come from the Worker', () => assertFails(setDoc(doc(as('Q'), 'parentLinks/Q_S'), { by: 'Q', studentUid: 'S', status: 'pending' })));
test('you cannot ask for Plus on someone else\'s behalf', () => assertFails(setDoc(doc(as('X'), 'plusRequests/P'), { uid: 'P', status: 'pending' })));
test('nobody reads the rate limits', () => assertFails(getDoc(doc(as('A'), 'rateLimits/x'))));

// ── Shared cheat sheets and short answers (tightened Dec 2026) ──
const csPath = 'content/official/subjects/bio/topics/cells';
test('a student saves a cheat sheet when there is none', () => assertSucceeds(updateDoc(doc(as('X'), csPath), { cheatSheet: { sections: ['a'] } })));
test('a student cannot replace an existing cheat sheet', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { cheatSheet: { sections: ['good'] } }));
  await assertFails(updateDoc(doc(as('X'), csPath), { cheatSheet: { sections: ['rude'] } }));
});
test('a student cannot clear an existing cheat sheet', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { cheatSheet: { sections: ['good'] } }));
  const { deleteField } = await import('firebase/firestore');
  await assertFails(updateDoc(doc(as('X'), csPath), { cheatSheet: deleteField() }));
});
test('an admin can rewrite a cheat sheet', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { cheatSheet: { sections: ['old'] } }));
  await assertSucceeds(updateDoc(doc(as('A'), csPath), { cheatSheet: { sections: ['new'] } }));
});
test('the pack owner can rewrite their own pack\'s cheat sheet', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'content/packP/subjects/bio/topics/cells'), { cheatSheet: { sections: ['old'] } }));
  await assertSucceeds(updateDoc(doc(as('P'), 'content/packP/subjects/bio/topics/cells'), { cheatSheet: { sections: ['new'] } }));
});
test('a student adds new short answers', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { shortAnswers: { a1: { s: 'one' } } }));
  await assertSucceeds(updateDoc(doc(as('X'), csPath), { 'shortAnswers.q2': { q: 'Two?' }, 'shortAnswers.b3': { s: 'three', k: 'x' } }));
});
test('a student adds short answers to a topic with none yet', () => assertSucceeds(updateDoc(doc(as('X'), csPath), { 'shortAnswers.a1': { s: 'one' } })));
test('a student cannot change an existing short answer', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { shortAnswers: { a1: { s: 'one' } } }));
  await assertFails(updateDoc(doc(as('X'), csPath), { 'shortAnswers.a1': { s: 'rude' } }));
});
test('a student cannot remove short answers', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), csPath), { shortAnswers: { a1: { s: 'one' } } }));
  await assertFails(updateDoc(doc(as('X'), csPath), { shortAnswers: {} }));
});
test('a student cannot change a topic\'s name or notes', () => assertFails(updateDoc(doc(as('X'), csPath), { name: 'x' })));
test('a stranger cannot save a cheat sheet on a family\'s pack', () => assertFails(updateDoc(doc(as('X'), 'content/packP/subjects/bio/topics/cells'), { cheatSheet: { sections: ['a'] } })));
test('a student given the pack saves a cheat sheet on it', () => assertSucceeds(updateDoc(doc(as('S'), 'content/packP/subjects/bio/topics/cells'), { cheatSheet: { sections: ['a'] } })));

// ── Adults reading other adults (linkedAdults, Dec 2026) ──
// Family P and family Q share student SH (P made the account, Q is a carer).
async function shareFamily({ lists = true } = {}) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'SH'), { role: 'student', roles: ['student'], parentUid: 'P', guardianIds: ['Q'] });
    if (lists) {
      await updateDoc(doc(db, 'users', 'P'), { linkedAdults: ['Q'] });
      await updateDoc(doc(db, 'users', 'Q'), { linkedAdults: ['P'] });
      await updateDoc(doc(db, 'users', 'T'), { linkedAdults: [] });
      await updateDoc(doc(db, 'users', 'PLUS'), { linkedAdults: [] });
    }
  });
}
test('a co-parent reads the other parent\'s record', async () => { await shareFamily(); await assertSucceeds(getDoc(doc(as('Q'), 'users/P'))); });
test('an unlinked parent cannot read another parent\'s record', async () => { await shareFamily(); await assertFails(getDoc(doc(as('PLUS'), 'users/P'))); });
test('an unlinked parent cannot read a teacher\'s record', async () => { await shareFamily(); await assertFails(getDoc(doc(as('Q'), 'users/T'))); });
test('a teacher cannot read an unlinked parent\'s record', async () => { await shareFamily(); await assertFails(getDoc(doc(as('T'), 'users/P'))); });
test('a student still reads their parents and teachers', async () => {
  await shareFamily();
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'users/T'), { linkedAdults: ['P'] }));
  await assertSucceeds(getDoc(doc(as('S'), 'users/P')));
  await assertSucceeds(getDoc(doc(as('S'), 'users/T')));
  await assertSucceeds(getDoc(doc(as('SH'), 'users/Q')));
});
test('before the Worker has made a list, adults read each other as before', async () => { await shareFamily({ lists: false }); await assertSucceeds(getDoc(doc(as('PLUS'), 'users/P'))); });
test('an admin reads any record', async () => { await shareFamily(); await assertSucceeds(getDoc(doc(as('A'), 'users/P'))); });
test('a parent cannot add themselves to someone\'s list', async () => { await shareFamily(); await assertFails(updateDoc(doc(as('PLUS'), 'users/P'), { linkedAdults: ['Q', 'PLUS'] })); });
test('a parent cannot change their own list', async () => { await shareFamily(); await assertFails(updateDoc(doc(as('P'), 'users/P'), { linkedAdults: ['Q', 'PLUS'] })); });
test('a parent cannot set a list on their student', async () => { await shareFamily(); await assertFails(updateDoc(doc(as('P'), 'users/SH'), { linkedAdults: ['PLUS'] })); });
test('signing up with a list is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], linkedAdults: ['P'] })));
test('a parent can still edit their own name with a list in place', async () => { await shareFamily(); await assertSucceeds(updateDoc(doc(as('P'), 'users/P'), { name: 'Pat' })); });
test('family Plus still opens Plus topics for a co-parent', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'SH2'), { role: 'student', roles: ['student'], parentUid: 'PLUS', guardianIds: ['Q'] });
    await updateDoc(doc(db, 'users', 'PLUS'), { linkedAdults: ['Q'] });
    await updateDoc(doc(db, 'users', 'Q'), { linkedAdults: ['PLUS'], plusFrom: 'PLUS', plusVia: 'SH2' });
  });
  await assertSucceeds(getDoc(doc(as('Q'), 'users/PLUS')));
  await assertSucceeds(getDoc(doc(as('Q'), 'content/official/subjects/bio/topics/genes/questions/q1')));
});

// ── Pack share codes (packShares, pack-share.js) ──────────
const share = (over = {}) => ({ code: 'PK-AAAAA', ownerUid: 'P', packId: 'packP', name: 'P family pack', ownerName: 'Parent P.',
  outline: [{ s: 'Biology', t: ['Cells'] }], info: { topics: 1, questions: 1 }, ver: 1, chunks: 1, active: true, ...over });
async function seedShare(over = {}) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'packShares/PK-AAAAA'), share(over));
    await setDoc(doc(db, 'packShares/PK-AAAAA/chunks/v1_0'), { json: '{"pack":{},"items":[]}' });
  });
}
test('a parent can share their own pack with a code', () => assertSucceeds(setDoc(doc(as('P'), 'packShares/PK-BBBBB'), share({ code: 'PK-BBBBB', active: false, ver: 0, chunks: 0 }))));
test('a student cannot share a pack with a code', () => assertFails(setDoc(doc(as('S'), 'packShares/PK-BBBBB'), share({ code: 'PK-BBBBB', ownerUid: 'S' }))));
test('nobody can make a code in someone else\'s name', () => assertFails(setDoc(doc(as('Q'), 'packShares/PK-BBBBB'), share({ code: 'PK-BBBBB' }))));
test('a pack code must look like PK-XXXXX', () => assertFails(setDoc(doc(as('P'), 'packShares/HELLO'), share({ code: 'HELLO' }))));
test('a taken pack code cannot be overwritten by someone else', async () => {
  await seedShare();
  await assertFails(setDoc(doc(as('Q'), 'packShares/PK-AAAAA'), share({ ownerUid: 'Q' })));
});
test('anyone signed in can see a shared pack\'s preview', async () => {
  await seedShare();
  await assertSucceeds(getDoc(doc(as('S2'), 'packShares/PK-AAAAA')));
  await assertFails(getDoc(doc(anon(), 'packShares/PK-AAAAA')));
});
test('a stopped pack code shows nothing to others', async () => {
  await seedShare({ active: false });
  await assertFails(getDoc(doc(as('Q'), 'packShares/PK-AAAAA')));
  await assertSucceeds(getDoc(doc(as('P'), 'packShares/PK-AAAAA')));
});
const freePack = (by, code = 'PK-AAAAA') => ({ code, name: 'P family pack', by, byName: 'Someone', at: 1 });
test('adding a shared pack needs Plus, or it being the family\'s one free shared pack', async () => {
  await seedShare();
  await assertFails(getDoc(doc(as('Q'), 'packShares/PK-AAAAA/chunks/v1_0')));
  await assertSucceeds(setDoc(doc(as('Q'), 'familyFreePacks/Q'), freePack('Q')));
  await assertSucceeds(getDoc(doc(as('Q'), 'packShares/PK-AAAAA/chunks/v1_0')));
  await assertSucceeds(getDoc(doc(as('PLUS'), 'packShares/PK-AAAAA/chunks/v1_0')));
  await assertSucceeds(getDoc(doc(as('P'), 'packShares/PK-AAAAA/chunks/v1_0')));
});
test('a child shares their parent\'s free shared pack', async () => {
  await seedShare();
  await assertSucceeds(setDoc(doc(as('Q'), 'familyFreePacks/Q'), freePack('Q')));
  await assertSucceeds(getDoc(doc(as('S2'), 'packShares/PK-AAAAA/chunks/v1_0')));
  await assertSucceeds(getDoc(doc(as('S2'), 'familyFreePacks/Q')));
});
test('a child cannot start a second free pack of their own', async () => {
  await assertFails(setDoc(doc(as('S2'), 'familyFreePacks/S2'), freePack('S2')));
  await assertSucceeds(setDoc(doc(as('S2'), 'familyFreePacks/Q'), freePack('S2')));
});
test('a family\'s free shared pack is made once and never changed', async () => {
  await assertSucceeds(setDoc(doc(as('Q'), 'familyFreePacks/Q'), freePack('Q')));
  await assertFails(setDoc(doc(as('S2'), 'familyFreePacks/Q'), freePack('S2', 'PK-CCCCC')));
  await assertFails(updateDoc(doc(as('Q'), 'familyFreePacks/Q'), { code: 'PK-CCCCC' }));
  await assertFails(deleteDoc(doc(as('Q'), 'familyFreePacks/Q')));
  await assertSucceeds(deleteDoc(doc(as('A'), 'familyFreePacks/Q')));
});
test('nobody uses another family\'s free shared pack', async () => {
  await assertFails(setDoc(doc(as('Q'), 'familyFreePacks/P'), freePack('Q')));
  await assertFails(setDoc(doc(as('Q'), 'familyFreePacks/Q'), freePack('P')));
  await assertFails(getDoc(doc(as('Q'), 'familyFreePacks/P')));
  await assertSucceeds(setDoc(doc(as('X'), 'familyFreePacks/X'), freePack('X')));
});
test('a family\'s free shared pack only opens that one code', async () => {
  await seedShare();
  await assertSucceeds(setDoc(doc(as('Q'), 'familyFreePacks/Q'), freePack('Q', 'PK-ZZZZZ')));
  await assertFails(getDoc(doc(as('Q'), 'packShares/PK-AAAAA/chunks/v1_0')));
});
test('a pack code turned off by an admin stops copies', async () => {
  await seedShare({ adminOff: true });
  await assertFails(getDoc(doc(as('PLUS'), 'packShares/PK-AAAAA')));
  await assertFails(getDoc(doc(as('PLUS'), 'packShares/PK-AAAAA/chunks/v1_0')));
});
test('the owner cannot undo an admin turning a pack code off', async () => {
  await seedShare({ adminOff: true });
  await assertFails(updateDoc(doc(as('P'), 'packShares/PK-AAAAA'), { adminOff: false }));
  await assertSucceeds(updateDoc(doc(as('A'), 'packShares/PK-AAAAA'), { adminOff: false }));
});
test('only the owner writes a shared pack\'s contents', async () => {
  await seedShare();
  await assertFails(setDoc(doc(as('Q'), 'packShares/PK-AAAAA/chunks/v2_0'), { json: 'x' }));
  await assertSucceeds(setDoc(doc(as('P'), 'packShares/PK-AAAAA/chunks/v2_0'), { json: 'x' }));
});
test('families record their own copy; only the owner and admins see who', async () => {
  await seedShare();
  await assertSucceeds(setDoc(doc(as('PLUS'), 'packShares/PK-AAAAA/copies/PLUS'), { name: 'Plus p.' }));
  await assertFails(setDoc(doc(as('PLUS'), 'packShares/PK-AAAAA/copies/Q'), { name: 'x' }));
  await assertFails(getDocs(collection(as('Q'), 'packShares/PK-AAAAA/copies')));
  await assertSucceeds(getDocs(collection(as('P'), 'packShares/PK-AAAAA/copies')));
});
test('only admins list every pack code', async () => {
  await seedShare();
  await assertFails(getDocs(collection(as('Q'), 'packShares')));
  await assertSucceeds(getDocs(collection(as('A'), 'packShares')));
  await assertSucceeds(getDocs(query(collection(as('P'), 'packShares'), where('ownerUid', '==', 'P'))));
});
test('a parent can mark their own pack as shared', () => assertSucceeds(updateDoc(doc(as('P'), 'content/packP'), { shareCode: 'PK-AAAAA', shareOn: true })));
test('a Plus parent can make a private pack from a code', () => assertSucceeds(setDoc(doc(as('PLUS'), 'content/newpack'),
  { name: 'P family pack', ownerUid: 'PLUS', visibility: 'private', sharedFrom: 'PK-AAAAA' })));
test('nobody shares someone else\'s pack with a code', () => assertFails(setDoc(doc(as('Q'), 'packShares/PK-BBBBB'),
  share({ code: 'PK-BBBBB', ownerUid: 'Q', packId: 'packP', active: false, ver: 0, chunks: 0 }))));
test('a pack added from a code cannot be shared on', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'content/fromCode'), { name: 'Got it', ownerUid: 'Q', visibility: 'private', sharedFrom: 'PK-AAAAA', sharedBy: 'Parent P.' }); });
  await assertFails(setDoc(doc(as('Q'), 'packShares/PK-BBBBB'), share({ code: 'PK-BBBBB', ownerUid: 'Q', packId: 'fromCode', active: false, ver: 0, chunks: 0 })));
  await assertFails(updateDoc(doc(as('Q'), 'content/fromCode'), { libraryStatus: 'pending' }));
  await assertFails(updateDoc(doc(as('Q'), 'content/fromCode'), { sharedFrom: null }));
  await assertSucceeds(updateDoc(doc(as('Q'), 'content/fromCode'), { name: 'Renamed' }));
});

// ── Show me how (FB-75) ───────────────────────────────────
test('students can\'t read Show me how hints directly (only through the AI Worker)', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'hints/packP~s~t~q'), { status: 'ok', steps: ['a', 'b', 'c'], ps: 'packP~s' }); });
  await assertFails(getDoc(doc(as('S'), 'hints/packP~s~t~q')));
  await assertFails(setDoc(doc(as('P'), 'hints/packP~s~t~q'), { status: 'ok' }));
  await assertSucceeds(getDoc(doc(as('A'), 'hints/packP~s~t~q')));
  await assertSucceeds(updateDoc(doc(as('A'), 'hints/packP~s~t~q'), { status: 'ok', steps: ['x', 'y', 'z'] }));
});
test('a student reads only their own Show me how tries, and nobody writes them', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'aiHints/S_2026-12-07'), { count: 1 }); });
  await assertSucceeds(getDoc(doc(as('S'), 'aiHints/S_2026-12-07')));
  await assertFails(getDoc(doc(as('S2'), 'aiHints/S_2026-12-07')));
  await assertFails(setDoc(doc(as('S'), 'aiHints/S_2026-12-07'), { count: 0 }));
});
test('a student with a parent can\'t switch Show me how back on; the parent can; a student with no parent can', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/S'), { hintsOff: true }); });
  await assertFails(updateDoc(doc(as('S'), 'users/S'), { hintsOff: false }));
  await assertSucceeds(updateDoc(doc(as('P'), 'users/S'), { hintsOff: false }));
  await assertSucceeds(updateDoc(doc(as('X'), 'users/X'), { hintsOff: true }));
});

// ── Invites share only your own students (safeguarding, 11 Dec 2026) ──
const inviteFrom = by => ({ email: 'newp@example.com', name: 'New parent', role: 'parent', studentIds: ['S'], studentNames: ['Student S'], by, byName: by, createdAt: Date.now(), expiresAt: Date.now() + 14 * DAY, usedBy: null });
async function seedInvite(code, by) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/NEWP'), { role: 'parent', roles: ['parent'], name: 'New parent' });
    await setDoc(doc(db, 'invites', code), inviteFrom(by));
  });
}
test('an invite from the student\'s own parent links the invited parent', async () => {
  await seedInvite('INVP', 'P');
  await assertSucceeds(updateDoc(doc(as('NEWP'), 'users/S'), { guardianIds: ['NEWP'], lastInvite: 'INVP' }));
});
test('an admin\'s invite can\'t link another family\'s student', async () => {
  await seedInvite('INVA', 'A');
  await assertFails(updateDoc(doc(as('NEWP'), 'users/S'), { guardianIds: ['NEWP'], lastInvite: 'INVA' }));
  await seedInvite('INVO', OWNER);
  await assertFails(updateDoc(doc(as('NEWP'), 'users/S'), { guardianIds: ['NEWP'], lastInvite: 'INVO' }));
});
test('an invite from another family\'s parent can\'t link the student', async () => {
  await seedInvite('INVQ', 'Q');
  await assertFails(updateDoc(doc(as('NEWP'), 'users/S'), { guardianIds: ['NEWP'], lastInvite: 'INVQ' }));
});
test('an admin who is also the student\'s guardian can share them', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/S'), { guardianIds: ['A'] }); });
  await seedInvite('INVG', 'A');
  await assertSucceeds(updateDoc(doc(as('NEWP'), 'users/S'), { guardianIds: ['A', 'NEWP'], lastInvite: 'INVG' }));
});

// ── The shell shop: pearls can't be made up (FB-16, 14 Dec 2026) ──
// S at level 5 with 4 badges has earned 4×10 + 4×5 = 60 pearls
async function seedShopper(extra = {}) {
  await env.withSecurityRulesDisabled(async ctx => {
    await updateDoc(doc(ctx.firestore(), 'users/S'), { level: 5, badges: ['a', 'b', 'c', 'd'], ...extra });
  });
}
const buy = (who, owned, spent, item, more = {}) => updateDoc(doc(as(who), 'users/S'), { shopOwned: owned, pearlsSpent: spent, lastBuy: item, ...more });
test('the shop formula matches the rules (60 pearls at level 5 with 4 badges)', () => { if (pearlsEarned(5, ['a', 'b', 'c', 'd']) !== 60) throw new Error('shop.js formula changed'); });
test('a student buys an item they can afford', async () => { await seedShopper(); await assertSucceeds(buy('S', ['t_regular'], 40, 't_regular')); });
test('a student cannot spend more pearls than they have earned', async () => { await seedShopper({ shopOwned: ['t_regular'], pearlsSpent: 40 }); await assertFails(buy('S', ['t_regular', 's_sunset'], 90, 's_sunset')); });
test('a student cannot pay less than the price', async () => { await seedShopper(); await assertFails(buy('S', ['t_regular'], 10, 't_regular')); });
test('a student cannot add two items at once', async () => { await seedShopper(); await assertFails(buy('S', ['t_regular', 'p_spots'], 40, 't_regular')); });
test('a student cannot buy the same item twice', async () => { await seedShopper({ shopOwned: ['t_regular'], pearlsSpent: 40 }); await assertFails(buy('S', ['t_regular', 't_regular'], 80, 't_regular')); });
test('a student cannot give back pearls they have spent', async () => { await seedShopper({ shopOwned: ['t_regular'], pearlsSpent: 40 }); await assertFails(updateDoc(doc(as('S'), 'users/S'), { pearlsSpent: 0 })); });
test('a student cannot add an item without paying', async () => { await seedShopper(); await assertFails(updateDoc(doc(as('S'), 'users/S'), { shopOwned: ['f_gold'] })); });
test('level unlocks are not for sale', async () => { await seedShopper(); await assertFails(buy('S', ['s_reef'], 0, 's_reef')); });
test('a parent cannot buy for their student', async () => { await seedShopper(); await assertFails(buy('P', ['t_regular'], 40, 't_regular')); });
test('a student can wear what they like (shown only if owned)', async () => { await seedShopper(); await assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { limpet: { shell: 's_sand', pattern: 'p_plain', on: true } })); });
test('signing up with shop items is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], shopOwned: ['f_gold'], pearlsSpent: 0 })));
test('every shop price in shop.js is the price in the rules', async () => {
  const priced = CATALOGUE.filter(c => c.price);
  if (Object.keys(PRICES).length !== priced.length) throw new Error('PRICES out of step');
  for (const it of priced) {
    await seedShopper({ level: 100, shopOwned: [], pearlsSpent: 0 });
    await assertSucceeds(buy('S', [it.id], it.price, it.id));
  }
});

// ── Beta Crew and Founding Family unlocks come from flags only admins set ──
test('a student cannot make themselves a beta tester', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { betaTester: true })));
test('a parent cannot make themselves a beta tester', () => assertFails(updateDoc(doc(as('P'), 'users/P'), { betaTester: true })));
test('a parent cannot make their student a beta tester', () => assertFails(updateDoc(doc(as('P'), 'users/S'), { betaTester: true })));
test('a parent cannot make themselves a founding ambassador', () => assertFails(updateDoc(doc(as('P'), 'users/P'), { ambassador: true })));
test('signing up as a beta tester is refused', () => assertFails(setDoc(doc(as('NEW'), 'users/NEW'), { role: 'parent', roles: ['parent'], betaTester: true })));
test('an admin can make someone a beta tester', () => assertSucceeds(updateDoc(doc(as('A'), 'users/P'), { betaTester: true })));
test('a student reads their parent\'s record (for family perks)', () => assertSucceeds(getDoc(doc(as('S'), 'users/P'))));

// ── Tide Tasks pearls (FB-16 step 2): only grow, 45 at most in one save ──
test('a student saves Tide Task pearls', () => assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { tidePearls: 45, tideFull: 1 })));
test('a student cannot add more than 45 Tide pearls at once', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { tidePearls: 500 })));
test('Tide pearls never go down', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/S'), { tidePearls: 30 }); });
  await assertFails(updateDoc(doc(as('S'), 'users/S'), { tidePearls: 0 }));
});
test('a parent cannot give their student Tide pearls', () => assertFails(updateDoc(doc(as('P'), 'users/S'), { tidePearls: 10 })));
test('Tide pearls count towards what a student can spend', async () => {
  await seedShopper({ tidePearls: 40, shopOwned: ['t_regular'], pearlsSpent: 40 });   // 60 + 40 earned, 40 spent
  await assertSucceeds(buy('S', ['t_regular', 'b_sunset'], 90, 'b_sunset'));
});

// ── Friends and friend leagues (FB-16 step 3) ──
// S2 has code FR-AAAAA; S asks S2; pair id S_S2
async function seedFriends(status = null) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'friendCodes/FR-AAAAA'), { uid: 'S2', first: 'Student S', at: 1 });
    await setDoc(doc(db, 'friendCodes/FR-BBBBB'), { uid: 'X', first: 'Stranger X', at: 1 });
    await setDoc(doc(db, 'leagueCards/S2'), { name: 'Student S', pts: 40, week: '2026-12-14', friends: ['S'] });
    if (status) await setDoc(doc(db, 'friends/S_S2'), { members: ['S', 'S2'], by: 'S', to: 'S2', names: { S: 'Student S', S2: 'Student S' }, status, at: 1, code: 'FR-AAAAA' });
  });
}
const ask = (who = 'S', code = 'FR-AAAAA', to = 'S2') => setDoc(doc(as(who), 'friends/S_S2'), { members: ['S', 'S2'], by: who, to, names: { S: 'Student S', S2: 'Student S' }, status: 'pending', at: 1, code });
test('a student makes their own friend code', () => assertSucceeds(setDoc(doc(as('S'), 'friendCodes/FR-CCCCC'), { uid: 'S', first: 'Student S', at: 1 })));
test('a parent cannot make a friend code', () => assertFails(setDoc(doc(as('P'), 'friendCodes/FR-DDDDD'), { uid: 'P', first: 'Parent', at: 1 })));
test('nobody makes a friend code for someone else', () => assertFails(setDoc(doc(as('S'), 'friendCodes/FR-EEEEE'), { uid: 'S2', first: 'x', at: 1 })));
test('a student asks a friend using their code', async () => { await seedFriends(); await assertSucceeds(ask()); });
test('a friend request needs the other student\'s own code', async () => { await seedFriends(); await assertFails(ask('S', 'FR-BBBBB')); });
test('the one asked accepts', async () => { await seedFriends('pending'); await assertSucceeds(updateDoc(doc(as('S2'), 'friends/S_S2'), { status: 'accepted', at: 2 })); });
test('the one who asked cannot accept for them', async () => { await seedFriends('pending'); await assertFails(updateDoc(doc(as('S'), 'friends/S_S2'), { status: 'accepted', at: 2 })); });
test('a stranger cannot see a friendship', async () => { await seedFriends('accepted'); await assertFails(getDoc(doc(as('X'), 'friends/S_S2'))); });
test('friends read each other\'s league card', async () => { await seedFriends('accepted'); await assertSucceeds(getDoc(doc(as('S'), 'leagueCards/S2'))); });
test('league cards are closed before a request is accepted', async () => { await seedFriends('pending'); await assertFails(getDoc(doc(as('S'), 'leagueCards/S2'))); });
test('a stranger cannot read a league card', async () => { await seedFriends('accepted'); await assertFails(getDoc(doc(as('X'), 'leagueCards/S2'))); });
test('a student\'s parent reads their league card', async () => { await seedFriends('accepted'); await assertSucceeds(getDoc(doc(as('Q'), 'leagueCards/S2'))); });
test('a parent of either student can see and end a friendship', async () => {
  await seedFriends('accepted');
  await assertSucceeds(getDoc(doc(as('P'), 'friends/S_S2')));
  await assertSucceeds(updateDoc(doc(as('P'), 'friends/S_S2'), { status: 'removed', at: 3 }));
});
test('another family\'s parent cannot end a friendship', async () => { await seedFriends('accepted'); await assertFails(updateDoc(doc(as('PLUS'), 'friends/S_S2'), { status: 'removed', at: 3 })); });
test('students cannot mark parents as told', async () => { await seedFriends('accepted'); await assertFails(updateDoc(doc(as('S'), 'friends/S_S2'), { notifiedAt: 5 })); });
test('a student writes only their own league card', () => assertFails(setDoc(doc(as('S'), 'leagueCards/S2'), { name: 'x', pts: 0, week: 'w' })));
test('a league card can hold subject points and minutes', () => assertSucceeds(setDoc(doc(as('S'), 'leagueCards/S'), { name: 'S', pts: 40, week: 'w', subj: { a1b2c3d4e5f6: 20 }, mins: 95 })));
test('a league card cannot claim silly minutes', () => assertFails(setDoc(doc(as('S'), 'leagueCards/S'), { name: 'S', pts: 40, week: 'w', mins: 5000 })));
test('a league card can hold a long study week (8 hours a day)', () => assertSucceeds(setDoc(doc(as('S'), 'leagueCards/S'), { name: 'S', pts: 40, week: 'w', mins: 3360 })));
test('a league card cannot hold a long subject list', () => assertFails(setDoc(doc(as('S'), 'leagueCards/S'), { name: 'S', pts: 40, week: 'w', subj: Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['k' + i, 1])) })));
test('a league card cannot claim silly points', () => assertFails(setDoc(doc(as('S'), 'leagueCards/S'), { name: 'S', pts: 99999, week: 'w' })));
test('a league prize needs a new week settled', async () => {
  await assertFails(updateDoc(doc(as('S'), 'users/S'), { leaguePearls: 30 }));
  await assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { leaguePearls: 30, leagueSettled: '2026-12-07' }));
});
test('a league prize is 30 pearls at most', () => assertFails(updateDoc(doc(as('S'), 'users/S'), { leaguePearls: 100, leagueSettled: '2026-12-07' })));

// ── Settings changed for a student (practice mode, Dec 2026) ──
// Parents change a student's theme, look, Lobey, flashcard answers and Show me
// how, and leave a note on their Home page. A student aged 16 or over who
// signed up themselves chooses their own: a linked parent can't change them.
test('a parent changes their student\'s look and leaves a note', () => assertSucceeds(updateDoc(doc(as('P'), 'users/S'),
  { look: 'play', lobey: 'big', settingsNote: { by: 'P', byName: 'Parent', role: 'parent', at: 1, items: ['Look: Playful'] } })));
test('the student marks the note seen', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/S'), { settingsNote: { by: 'P', at: 1, items: ['x'] } }); });
  await assertSucceeds(updateDoc(doc(as('S'), 'users/S'), { 'settingsNote.seenAt': 2 }));
});
test('another family\'s parent cannot change a student\'s settings', () => assertFails(updateDoc(doc(as('Q'), 'users/S'), { look: 'play' })));
test('a linked parent cannot change a 16+ student\'s own settings', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/X'), { guardianIds: ['P'] }); });
  for (const f of [{ theme: 'ocean' }, { look: 'play' }, { lobey: 'off' }, { cardLength: 'short' }, { hintsOff: true }]) await assertFails(updateDoc(doc(as('P'), 'users/X'), f));
  await assertSucceeds(updateDoc(doc(as('P'), 'users/X'), { plan: { mode: 'auto', exams: [] } }));   // other things still work
});
test('a 16+ student with a linked parent chooses Show me how themselves', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/X'), { guardianIds: ['P'] }); });
  await assertSucceeds(updateDoc(doc(as('X'), 'users/X'), { hintsOff: true }));
});
test('an admin can change a 16+ student\'s settings (support)', () => assertSucceeds(updateDoc(doc(as('A'), 'users/X'), { look: 'core' })));

// ── Revision made as the student in practice mode (Dec 2026) ──
// A student's own packs (studentMade, owned by the student): their parent or
// guardian can make and change them, not for a 16+ student who signed up
// themselves, and never to change who owns them or offer them for the library.
const sPack = (owner = 'S', extra = {}) => ({ name: 'My pack', ownerUid: owner, visibility: 'private', studentMade: true, ...extra });
test('a parent makes a pack as their student', () => assertSucceeds(setDoc(doc(as('P'), 'content/sp1'), sPack())));
test('another family\'s parent cannot make a pack as someone else\'s student', () => assertFails(setDoc(doc(as('Q'), 'content/sp2'), sPack())));
test('a teacher cannot make a pack as their student', () => assertFails(setDoc(doc(as('T'), 'content/sp3'), sPack())));
test('a parent cannot make one already offered to the library', () => assertFails(setDoc(doc(as('P'), 'content/sp4'), sPack('S', { libraryStatus: 'pending' }))));
test('a parent cannot make a pack as a 16+ student who signed up themselves', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'users/X'), { guardianIds: ['P'] }); });
  await assertFails(setDoc(doc(as('P'), 'content/sp5'), sPack('X')));
});
test('a parent edits their student\'s pack and adds topics', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'content/sp6'), sPack()); });
  await assertSucceeds(updateDoc(doc(as('P'), 'content/sp6'), { name: 'Renamed' }));
  await assertSucceeds(setDoc(doc(as('P'), 'content/sp6/subjects/chem'), { name: 'Chemistry' }));
  await assertSucceeds(setDoc(doc(as('P'), 'content/sp6/subjects/chem/topics/t1'), { name: 'Atoms' }));
  await assertSucceeds(setDoc(doc(as('P'), 'content/sp6/subjects/chem/topics/t1/questions/q1'), { question: 'What is an atom?' }));
  await assertFails(updateDoc(doc(as('P'), 'content/sp6'), { ownerUid: 'P' }));
  await assertFails(updateDoc(doc(as('P'), 'content/sp6'), { libraryStatus: 'pending' }));
  await assertFails(updateDoc(doc(as('Q'), 'content/sp6'), { name: 'Not mine' }));
  await assertSucceeds(deleteDoc(doc(as('P'), 'content/sp6')));
});
test('a parent still cannot change another adult\'s own pack', () => assertFails(updateDoc(doc(as('P'), 'content/packQ'), { name: 'x' })));

test('Feedback board: admins can rename planned cards, never a tester\'s words', async () => {
  await assertSucceeds(updateDoc(doc(as('A'), 'supportRequests/plan1'), { message: 'New name' }));
  await assertFails(updateDoc(doc(as('A'), 'supportRequests/plan1'), { message: '' }));
  await assertFails(updateDoc(doc(as('A'), 'supportRequests/plan1'), { message: 'x'.repeat(301) }));
  await assertFails(updateDoc(doc(as('A'), 'supportRequests/fb1'), { message: 'Changed' }));
  await assertFails(updateDoc(doc(as('A'), 'supportRequests/fb1'), { message: 'Changed', category: 'beta-planned' }));
  await assertFails(updateDoc(doc(as('P'), 'supportRequests/plan1'), { message: 'Changed' }));
});
