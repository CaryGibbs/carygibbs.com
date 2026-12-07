// ============================================================
// LOBE LIMPET: revision pack ownership
// A pack is content/{packId}. Who can see it depends on two fields:
//   ownerUid    who made it (missing on packs made by an admin)
//   visibility  'official' (admin packs, everyone can use them)
//               'private'  (only the owner and the students it's assigned to)
//               'library'  (a frozen copy approved for the shared library; anyone
//                           signed in can read it and make their own copy)
// Students carry a flat list of every pack they've been given,
// users/{uid}.packIds, so the security rules can check access
// (groupIds from a parent + every list in classPacks from teachers + the
// student's own flashcard pack, myPackId).
// ============================================================

import { db } from './firebase-config.js?v=20261207z2';
import {
  collection, getDocs, getDoc, doc, query, where, updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// (a published library copy of my pack isn't one of "my packs": it's in the library)
export const isOwnPack = (p, uid) => !!p && !!p.ownerUid && p.ownerUid === uid && p.visibility !== 'library';
// Admin packs made before ownership existed have neither field
export const isOfficialPack = p => !!p && (p.visibility === 'official' || !p.ownerUid);

// Every pack a student has been given, from all sources
export function flatPackIds(profile = {}) {
  const ids = [...(profile.groupIds || (profile.groupId ? [profile.groupId] : []))];
  Object.values(profile.classPacks || {}).forEach(list => (list || []).forEach(id => ids.push(id)));
  if (profile.myPackId) ids.push(profile.myPackId);   // the student's own flashcard sets
  return [...new Set(ids.filter(Boolean))];
}
export function samePackIds(a = [], b = []) {
  return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
}

// Packs this person can choose from: the official ones and their own.
// Returns [{ id, name, description, mine, official, ...data }], own packs first.
// Under the older rules one read returns every pack; under the newer ones
// that is refused, so official and own packs are asked for separately.
export async function listPacks(uid) {
  const found = new Map();
  const add = d => found.set(d.id, { id: d.id, ...d.data() });
  try {
    const all = await getDocs(collection(db, 'content'));
    all.forEach(add);
  } catch (e) {
    const [official, mine] = await Promise.all([
      getDocs(query(collection(db, 'content'), where('visibility', '==', 'official'))).catch(() => null),
      uid ? getDocs(query(collection(db, 'content'), where('ownerUid', '==', uid))).catch(() => null) : null,
    ]);
    official?.forEach(add); mine?.forEach(add);
  }
  const list = [...found.values()]
    .map(p => ({ ...p, name: p.name || 'Untitled pack', mine: isOwnPack(p, uid), official: isOfficialPack(p) }))
    .filter(p => (p.mine || p.official) && !p.binned);   // (not packs in Recently deleted)
  return list.sort((a, b) => (b.mine - a.mine) || (a.name || '').localeCompare(b.name || ''));
}

// Names for packs that may not be in the list above (e.g. another parent's
// private pack given to a shared student). Unreadable ones are skipped.
export async function packNames(ids = []) {
  const out = {};
  await Promise.all(ids.map(id => getDoc(doc(db, 'content', id))
    .then(s => { if (s.exists() && !s.data().binned) out[id] = s.data().name || 'Untitled pack'; })
    .catch(() => {})));
  return out;
}

// Name of each pack and whether it's a Lobe Limpet (official or library)
// pack rather than one a parent, teacher or student made. Missing or binned
// packs are left out.
export async function packInfo(ids = []) {
  const out = {};
  await Promise.all(ids.map(id => getDoc(doc(db, 'content', id))
    .then(s => { if (!s.exists() || s.data().binned) return; const d = s.data();
      out[id] = { name: d.name || 'Untitled pack', official: isOfficialPack(d) || d.visibility === 'library' }; })
    .catch(() => {})));
  return out;
}

// Keep users/{uid}.packIds in step after groupIds or classPacks change.
// `changes` are the fields about to be written (dotted classPacks.x keys
// allowed). Returns the changes with packIds added.
export function withPackIds(student = {}, changes = {}) {
  const next = { ...student, classPacks: { ...(student.classPacks || {}) } };
  Object.entries(changes).forEach(([k, v]) => {
    if (k.startsWith('classPacks.')) {
      const cid = k.slice('classPacks.'.length);
      if (Array.isArray(v)) next.classPacks[cid] = v; else delete next.classPacks[cid]; // deleteField()
    } else next[k] = v;
  });
  return { ...changes, packIds: flatPackIds(next) };
}

// Read a student, apply the changes plus a fresh packIds, in one write
export async function updateStudentPacks(uid, changes) {
  const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
  return updateDoc(doc(db, 'users', uid), withPackIds(snap?.data() || {}, changes));
}

/* ── Students' own packs (made in My packs, admin.html?mine=student) ──
   A pack a student makes is private and marked studentMade, so their
   parents and teachers can view it (not edit it). It goes straight into
   their hub: groupIds like a pack they chose, selfPackIds so they can
   remove it, and ownPackIds (made by them). Their flashcard pack
   (myPackId) is separate and stays in cards.html. */
export const OWN_PACK_LIMIT = 10;
export function ownPackFields(uid, role) {
  return { ownerUid: uid, visibility: 'private', ...(role === 'student' ? { studentMade: true } : {}) };
}
// A student's own packs that count towards the limit (not flashcards, deleted ones or holding packs)
export const countsAsOwnPack = (p, profile = {}) => !!p && p.id !== profile.myPackId && !p.binned && !p.binFor && p.visibility !== 'library';
export async function addOwnPackToStudent(uid, packId) {
  const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
  const me = snap?.data() || {};
  const add = list => [...new Set([...(list || []), packId])];
  const groupIds = add(me.groupIds || (me.groupId ? [me.groupId] : []));
  const changes = { groupIds, groupId: groupIds[0], selfPackIds: add(me.selfPackIds), ownPackIds: add(me.ownPackIds) };
  changes.packIds = flatPackIds({ ...me, ...changes });
  await updateDoc(doc(db, 'users', uid), changes);
  return changes;
}

// One <optgroup>-style list for assign dialogs: own packs, then official
export function packSections(list) {
  return [
    { title: 'My packs', packs: list.filter(p => p.mine) },
    { title: 'Lobe Limpet packs', packs: list.filter(p => !p.mine) },
  ].filter(s => s.packs.length);
}
