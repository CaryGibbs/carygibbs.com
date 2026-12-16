// ============================================================
// LOBE LIMPET practice mode: the database, read for real, written to a copy
// Pages import Firestore as usual; in a practice window the import map
// (practice-mode.js) sends them here instead. Reads go to the real
// database, as the signed-in adult, so the security rules still decide
// what they can see. Every write (set, update, add, delete, batches,
// transactions) goes into a throwaway copy that lives in this window's
// sessionStorage, and reads of anything written come from that copy.
// So a quiz, XP, reviews, a weekly goal or a changed theme all look real
// while practising, but nothing reaches the student's account.
// Anything the adult isn't allowed to read just comes back empty.
//
// The exception (Dec 2026): when the adult is the student's parent or
// guardian (not for a 16+ student who signed up themselves) or an admin,
// revision they make or snap as the student is real: anything in content/
// (packs, subjects, topics, questions, notes, flashcard sets) and the
// student's pack and test fields (REAL_FIELDS). auth.js switches this on
// (LL_PRACTICE.realCreate) once it knows who the adult is.
// ============================================================
import * as R from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

window.__llPracticeFs = true;   // auth.js checks this before treating anyone as the student
const STUDENT = window.LL_PRACTICE?.studentUid || '';
const KEY = 'llpr:' + STUDENT + ':fs';
const ss = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();

export const Timestamp = R.Timestamp;

// ── What's real in practice mode (see above) ──
const REAL_FIELDS = ['groupIds', 'groupId', 'packIds', 'selfPackIds', 'ownPackIds', 'myPackId', 'plan', 'examInsights'];
const realOn = () => window.LL_PRACTICE?.realCreate === true;
const realContent = path => realOn() && /^content\//.test(path);
const studentPath = path => path === 'users/' + STUDENT;
let toldReal = false;
function tellReal() {
  if (toldReal) return; toldReal = true;
  window.LL_PRACTICE?.note?.('Saved to their account: revision you make or snap in practice mode is kept. Quizzes, scores and settings still aren\u2019t.');
}
let DB = null;   // the real Firestore instance
export function initializeFirestore(app, opts) { DB = R.initializeFirestore(app, opts); return DB; }
export function getFirestore(app) { DB = R.getFirestore(app); return DB; }

// ── The copy: path -> data (or null for deleted) ──
const toJson = v => JSON.stringify(v, function (k, x) { const o = this[k]; return o instanceof R.Timestamp ? { __ts: o.toMillis() } : x; });
const fromJson = s => JSON.parse(s, (k, x) => (x && typeof x === 'object' && '__ts' in x && Object.keys(x).length === 1) ? R.Timestamp.fromMillis(x.__ts) : x);
const copy = new Map();
try { const j = fromJson(ss?.getItem(KEY) || '{}'); for (const [k, v] of Object.entries(j)) copy.set(k, v); } catch (e) { /* start afresh */ }
let saving = false;
function persist() {
  if (saving) return; saving = true;
  queueMicrotask(() => {
    saving = false;
    try { ss?.setItem(KEY, toJson(Object.fromEntries(copy))); } catch (e) { /* storage full: this page still works */ }
  });
}
const clone = v => v === undefined ? undefined : fromJson(toJson(v));
export const __practiceCopy = copy;   // for tests
// The real database, for the one thing that is real in practice mode:
// a Help or feedback message, sent as the adult (support.js)
window.__llRealFs = { db: () => DB, doc: R.doc, collection: R.collection, getDoc: R.getDoc, writeBatch: d => R.writeBatch(d), serverTimestamp: R.serverTimestamp };

// ── Remember what refs and queries point at, so the copy can be matched in ──
const META = new WeakMap();   // constraint or query -> description
export function collection(...a) { return R.collection(...a); }
export function doc(...a) { return R.doc(...a); }
export const where = (field, op, value) => { const c = R.where(field, op, value); META.set(c, { kind: 'where', field: String(field), op, value }); return c; };
export const orderBy = (field, dir = 'asc') => { const c = R.orderBy(field, dir); META.set(c, { kind: 'orderBy', field: String(field), dir }); return c; };
export const limit = n => { const c = R.limit(n); META.set(c, { kind: 'limit', n }); return c; };
export const limitToLast = n => { const c = R.limitToLast(n); META.set(c, { kind: 'limitLast', n }); return c; };
export function query(base, ...cs) {
  const q = R.query(base, ...cs);
  const b = META.get(base) || { path: base.path, cons: [] };
  META.set(q, { path: b.path, cons: [...b.cons, ...cs.map(c => META.get(c) || { kind: 'other' })] });
  return q;
}
const describe = q => META.get(q) || { path: q.path, cons: [] };

// ── Snapshots of copied documents, shaped like the real ones ──
const getField = (o, f) => String(f).split('.').reduce((a, k) => a?.[k], o);
class CopySnap {
  constructor(path) { this._p = path; this._d = copy.get(path); this.id = path.split('/').pop(); this.metadata = { hasPendingWrites: false, fromCache: false }; }
  get ref() { return R.doc(DB, this._p); }
  exists() { return this._d !== undefined && this._d !== null; }
  data() { return this.exists() ? clone(this._d) : undefined; }
  get(f) { return this.exists() ? clone(getField(this._d, f instanceof FieldPath ? f.segs.join('.') : f)) : undefined; }
}
class MergedQuerySnap {
  constructor(docs) { this.docs = docs; this.size = docs.length; this.empty = !docs.length; this.metadata = { hasPendingWrites: false, fromCache: false }; }
  forEach(fn) { this.docs.forEach(fn); }
  docChanges() { return this.docs.map((d, i) => ({ type: 'added', doc: d, oldIndex: -1, newIndex: i })); }
}
const emptyQuery = () => new MergedQuerySnap([]);
const denied = e => /permission|insufficient|PERMISSION_DENIED/i.test(String(e?.code || '') + ' ' + String(e?.message || ''));

// Does a copied doc belong in this query's results?
const val = v => v instanceof R.Timestamp ? v.toMillis() : v?.toMillis ? v.toMillis() : v;
const cmp = (a, b) => { a = val(a); b = val(b); return a === b ? 0 : a === undefined || a === null ? -1 : b === undefined || b === null ? 1 : a < b ? -1 : 1; };
function test(o, w) {
  const v = getField(o, w.field), x = w.value;
  switch (w.op) {
    case '==': return val(v) === val(x);
    case '!=': return v !== undefined && val(v) !== val(x);
    case '<': return v !== undefined && cmp(v, x) < 0;
    case '<=': return v !== undefined && cmp(v, x) <= 0;
    case '>': return v !== undefined && cmp(v, x) > 0;
    case '>=': return v !== undefined && cmp(v, x) >= 0;
    case 'in': return (x || []).map(val).includes(val(v));
    case 'not-in': return v !== undefined && !(x || []).map(val).includes(val(v));
    case 'array-contains': return Array.isArray(v) && v.map(val).includes(val(x));
    case 'array-contains-any': return Array.isArray(v) && v.some(y => (x || []).map(val).includes(val(y)));
    default: return true;
  }
}
const inCollection = (path, col) => path.startsWith(col + '/') && path.split('/').length === col.split('/').length + 1;
const touches = col => [...copy.keys()].some(p => inCollection(p, col));

// Real results with the copy laid over them
function merge(q, realDocs) {
  const d = describe(q);
  if (!d.path || !touches(d.path)) return null;            // nothing written here: the real results as they are
  let rows = realDocs.filter(s => !copy.has(s.ref.path)).map(s => ({ s, o: s.data() }));
  for (const [p, v] of copy) {
    if (!inCollection(p, d.path) || v === null) continue;
    rows.push({ s: new CopySnap(p), o: v });
  }
  if ((d.cons || []).some(c => c.kind === 'other')) { /* (cursor) the copy just joins in */ }
  for (const c of d.cons || []) if (c.kind === 'where') rows = rows.filter(r => r.s instanceof CopySnap ? test(r.o, c) : true);
  const sorts = (d.cons || []).filter(c => c.kind === 'orderBy');
  if (sorts.length) rows.sort((a, b) => { for (const c of sorts) { const r = cmp(getField(a.o, c.field), getField(b.o, c.field)) * (c.dir === 'desc' ? -1 : 1); if (r) return r; } return 0; });
  for (const c of d.cons || []) {
    if (c.kind === 'limit') rows = rows.slice(0, c.n);
    if (c.kind === 'limitLast') rows = rows.slice(-c.n);
  }
  return new MergedQuerySnap(rows.map(r => r.s));
}

// ── Reads ──
export async function getDoc(ref) {
  if (copy.has(ref.path)) return new CopySnap(ref.path);
  try { return await R.getDoc(ref); }
  catch (e) { if (denied(e)) return new CopySnap(ref.path); throw e; }
}
export const getDocFromServer = getDoc;
export const getDocFromCache = getDoc;
export async function getDocs(q) {
  let real;
  try { real = await R.getDocs(q); }
  catch (e) { if (!denied(e)) throw e; real = emptyQuery(); }
  return merge(q, real.docs) || real;
}
export const getDocsFromServer = getDocs;
export const getDocsFromCache = getDocs;
export async function getCountFromServer(q) {
  const d = describe(q);
  if (d.path && touches(d.path)) { const s = await getDocs(q); return { data: () => ({ count: s.size }) }; }
  try { return await R.getCountFromServer(q); }
  catch (e) { if (denied(e)) return { data: () => ({ count: 0 }) }; throw e; }
}

// Live listeners: the real one, with the copy laid over it, and again
// whenever something is written in practice
const watchers = new Set();
export function onSnapshot(ref, ...args) {
  if (args[0] && typeof args[0] === 'object' && typeof args[0].next !== 'function' && typeof args[0] !== 'function') args.shift();   // options
  const obs = typeof args[0] === 'function' ? { next: args[0], error: args[1] } : (args[0] || {});
  const isDoc = ref.type === 'document';
  let last = null, off = false;
  const emit = () => {
    if (off) return;
    if (isDoc) { obs.next?.(copy.has(ref.path) ? new CopySnap(ref.path) : (last || new CopySnap(ref.path))); return; }
    const docs = last ? last.docs : [];
    obs.next?.(merge(ref, docs) || last || emptyQuery());
  };
  const unsubReal = R.onSnapshot(ref, s => { last = s; emit(); }, e => {
    if (denied(e)) { last = null; emit(); } else obs.error?.(e);
  });
  const w = { path: isDoc ? ref.path : describe(ref).path, isDoc, emit };
  watchers.add(w);
  if (isDoc && copy.has(ref.path)) setTimeout(emit, 0);
  return () => { off = true; watchers.delete(w); try { unsubReal(); } catch (e) { /* fine */ } };
}
function changed(path) {
  persist();
  setTimeout(() => watchers.forEach(w => {
    if (w.isDoc ? w.path === path : inCollection(path, w.path)) w.emit();
  }), 0);
}

// ── Writes: into the copy only ──
const DEL = { __llpr: 'delete' }, TS = { __llpr: 'ts' };
export const deleteField = () => DEL;
export const serverTimestamp = () => TS;
export const arrayUnion = (...v) => ({ __llpr: 'union', v });
export const arrayRemove = (...v) => ({ __llpr: 'remove', v });
export const increment = n => ({ __llpr: 'inc', n });
export class FieldPath { constructor(...segs) { this.segs = segs; } }
export const documentId = () => '__name__';

const same = (a, b) => toJson(a) === toJson(b);
function setPath(out, keys, v) {
  let o = out;
  keys.slice(0, -1).forEach(x => { o[x] = o[x] && typeof o[x] === 'object' && !(o[x] instanceof R.Timestamp) ? o[x] : {}; o = o[x]; });
  const last = keys[keys.length - 1];
  if (v === DEL) delete o[last];
  else if (v === TS) o[last] = R.Timestamp.now();
  else if (v?.__llpr === 'union') { const a = Array.isArray(o[last]) ? o[last] : []; o[last] = [...a, ...v.v.filter(x => !a.some(y => same(x, y)))]; }
  else if (v?.__llpr === 'remove') o[last] = (Array.isArray(o[last]) ? o[last] : []).filter(x => !v.v.some(y => same(x, y)));
  else if (v?.__llpr === 'inc') o[last] = (Number(o[last]) || 0) + v.n;
  else o[last] = resolve(v);
}
// Sentinels inside plain objects (setDoc with nested data)
function resolve(v) {
  if (v === TS) return R.Timestamp.now();
  if (v instanceof R.Timestamp || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(resolve);
  const o = {};
  for (const [k, x] of Object.entries(v)) { if (x === DEL) continue; o[k] = x?.__llpr === 'inc' ? x.n : x?.__llpr === 'union' ? [...x.v] : x?.__llpr === 'remove' ? [] : resolve(x); }
  return o;
}
async function base(ref) {
  if (copy.has(ref.path)) return copy.get(ref.path);
  try { const s = await R.getDoc(ref); return s.exists() ? s.data() : null; }
  catch (e) { return null; }
}
function deepMerge(a, b) {
  const out = clone(a || {});
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof R.Timestamp) && !v.__llpr && v !== DEL && v !== TS) {
      out[k] = deepMerge(out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? out[k] : {}, v);
    } else setPath(out, [k], v);
  }
  return out;
}
// Practice sentinels → the real SDK's, for a real write
function toReal(v) {
  if (v === DEL) return R.deleteField();
  if (v === TS) return R.serverTimestamp();
  if (v?.__llpr === 'union') return R.arrayUnion(...v.v);
  if (v?.__llpr === 'remove') return R.arrayRemove(...v.v);
  if (v?.__llpr === 'inc') return R.increment(v.n);
  if (v instanceof R.Timestamp || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(toReal);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toReal(x)]));
}
// A real update from { key or 'a.b' or FieldPath-joined: value }
function realUpdateArgs(data) {
  const a = [];
  for (const [k, v] of Object.entries(data)) { a.push(k.includes('\u0000') ? new R.FieldPath(...k.split('\u0000')) : k, toReal(v)); }
  return a;
}

export async function setDoc(ref, data, opts) {
  if (realContent(ref.path)) { copy.delete(ref.path); tellReal(); return R.setDoc(ref, toReal(data), opts || {}); }
  let next;
  if (opts?.merge || opts?.mergeFields) next = deepMerge(await base(ref), data);
  else next = resolve(data);
  copy.set(ref.path, clone(next)); changed(ref.path);
}
export async function updateDoc(ref, data, ...more) {
  if (typeof data === 'string' || data instanceof FieldPath) {
    const o = {}; const a = [data, ...more];
    for (let i = 0; i < a.length; i += 2) o[a[i] instanceof FieldPath ? a[i].segs.join('\u0000') : a[i]] = a[i + 1];
    data = o;
  }
  if (realContent(ref.path)) {
    copy.delete(ref.path); tellReal();
    const [k0, v0, ...rest] = realUpdateArgs(data);
    return R.updateDoc(ref, k0, v0, ...rest);
  }
  // The student's own record: pack and test fields are real, the rest practice
  if (realOn() && studentPath(ref.path)) {
    const real = {}, prac = {};
    for (const [k, v] of Object.entries(data)) (REAL_FIELDS.includes(k.split(/\u0000|\./)[0]) ? real : prac)[k] = v;
    // (a page tidying a field to the value it already has isn't a change: no real write)
    if (Object.keys(real).length) {
      const now = await R.getDoc(ref).then(x => x.data() || {}).catch(() => ({}));
      for (const [k, v] of Object.entries(real)) {
        if (v && typeof v === 'object' && (v.__llpr || v === DEL || v === TS)) continue;
        const cur = (k.includes('\u0000') ? k.split('\u0000') : k.split('.')).reduce((a, x) => a?.[x], now);
        if (same(cur, v)) delete real[k];
      }
    }
    // packIds on its own is the page tidying a derived list (Home does it on
    // opening): practice only. With a pack change it goes along for real.
    if (Object.keys(real).length && Object.keys(real).every(k => k.split(/\u0000|\./)[0] === 'packIds')) { Object.assign(prac, real); for (const k in real) delete real[k]; }
    if (Object.keys(real).length) {
      const [k0, v0, ...rest] = realUpdateArgs(real);
      await R.updateDoc(ref, k0, v0, ...rest);
      tellReal();
      if (copy.has(ref.path) && copy.get(ref.path)) {          // keep this window's copy in step
        const out = clone(copy.get(ref.path));
        for (const [k, v] of Object.entries(real)) setPath(out, k.includes('\u0000') ? k.split('\u0000') : k.split('.'), v);
        copy.set(ref.path, out); changed(ref.path);
      }
    }
    if (!Object.keys(prac).length) return;
    data = prac;
  }
  const cur = await base(ref);
  if (cur === null) { const e = new Error('No document to update (practice mode)'); e.code = 'not-found'; throw e; }
  const out = clone(cur);
  for (const [k, v] of Object.entries(data)) setPath(out, k.includes('\u0000') ? k.split('\u0000') : k.split('.'), v);
  copy.set(ref.path, out); changed(ref.path);
}
export async function addDoc(col, data) { const r = R.doc(col); await setDoc(r, data); return r; }
export async function deleteDoc(ref) {
  if (realContent(ref.path)) { copy.delete(ref.path); tellReal(); return R.deleteDoc(ref); }
  copy.set(ref.path, null); changed(ref.path);
}
export function writeBatch() {
  const ops = [];
  const b = {
    set: (r, d, o) => { ops.push(() => setDoc(r, d, o)); return b; },
    update: (r, ...d) => { ops.push(() => updateDoc(r, ...d)); return b; },
    delete: r => { ops.push(() => deleteDoc(r)); return b; },
    commit: async () => { for (const op of ops) await op(); },
  };
  return b;
}
export async function runTransaction(db, fn) {
  const tx = {
    get: getDoc,
    set: (r, d, o) => { pending.push(() => setDoc(r, d, o)); return tx; },
    update: (r, ...d) => { pending.push(() => updateDoc(r, ...d)); return tx; },
    delete: r => { pending.push(() => deleteDoc(r)); return tx; },
  };
  const pending = [];
  const out = await fn(tx);
  for (const op of pending) await op();
  return out;
}
