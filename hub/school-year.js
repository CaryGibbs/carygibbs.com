// ============================================================
// LOBE LIMPET: a student's school year, and their year pack
// users.schoolYear ('Year 9', 'S3', 'College or university', 'Other')
// and users.schoolYearAcad (the academic year it was set for: 2026 means
// Sept 2026 to Aug 2027). Asked when a parent adds a student, in Manage
// student, and in Add a test when it's missing.
//   ensureYearPack  the student's pack for this school year, owned by
//       whoever is adding revision (a parent, or the student for their own),
//       made and given to the student if there isn't one. An existing pack
//       the person owns whose name includes the year is adopted.
//   yearCheck  each new school year (September to November), "Is Sam in
//       Year 10 now?" on the parent Home and the student hub.
// ============================================================

import { db } from './firebase-config.js?v=20261207z3';
import { ownPackFields, addOwnPackToStudent } from './packs.js?v=20261207z3';
import { givePackToChild } from './first-steps.js?v=20261207z3';
import { logEvent } from './log.js?v=20261207z3';
import { doc, getDoc, getDocs, addDoc, updateDoc, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const SCHOOL_YEARS = [
  { group: 'England and Wales', years: ['Year 5', 'Year 6', 'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'] },
  { group: 'Northern Ireland', years: ['Year 14'] },
  { group: 'Scotland', years: ['P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'] },
  { group: 'Beyond school', years: ['College or university', 'Adult learner', 'Other'] },
];
export function schoolYearOptions(sel = '') {
  return `<option value="">Choose…</option>` + SCHOOL_YEARS.map(g => `<optgroup label="${esc(g.group)}">${g.years.map(y => `<option${y === sel ? ' selected' : ''}>${esc(y)}</option>`).join('')}</optgroup>`).join('');
}
// Sept to Aug: 2026 for any date from 1 Sept 2026 to 31 Aug 2027
export function academicYear(d = new Date()) { return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; }
// The year after: 'Year 9' → 'Year 10', 'S3' → 'S4'; null when there isn't an obvious next one
export function nextSchoolYear(y = '') {
  let m = /^Year (\d+)$/.exec(y); if (m && +m[1] < 14) return `Year ${+m[1] + 1}`;
  m = /^S(\d)$/.exec(y); if (m && +m[1] < 6) return `S${+m[1] + 1}`;
  m = /^P(\d)$/.exec(y); if (m) return +m[1] < 7 ? `P${+m[1] + 1}` : 'S1';
  return null;
}
export const isSchoolYear = y => /^(Year \d+|S\d|P\d)$/.test(y || '');
export const yearPackName = (studentName, year) => `${String(studentName || 'Student').trim().split(/\s+/)[0]} · ${year}`;

// Save a student's school year (this academic year)
export async function setSchoolYear(studentUid, year) {
  await updateDoc(doc(db, 'users', studentUid), { schoolYear: year, schoolYearAcad: academicYear() });
}

// The pack for this student's school year: { id, name, made }.
// role: 'parent' (ownerUid is a parent of the student) or 'student' (their own)
// The pack (if any) without making one: set up for this year, or one of the
// person's packs the student has that's named for the year
export async function findYearPack({ ownerUid, student }) {
  const year = student.schoolYear;
  if (!year) return null;
  const mine = [];
  (await getDocs(query(collection(db, 'content'), where('ownerUid', '==', ownerUid))).catch(() => null))
    ?.forEach(d => { const p = d.data(); if (p.visibility !== 'library' && !p.binned && !p.binFor && d.id !== student.myPackId) mine.push({ id: d.id, ...p }); });
  const has = id => (student.groupIds || []).includes(id) || (student.packIds || []).includes(id);
  const named = new RegExp(`(^|[^a-z0-9])${year.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')}($|[^a-z0-9])`, 'i');
  return mine.find(p => p.yearFor === student.id && p.schoolYear === year)
    || mine.find(p => has(p.id) && named.test(p.name || '')) || null;
}
export async function ensureYearPack({ ownerUid, role, student }) {
  const year = student.schoolYear;
  if (!year) throw new Error('Choose their school year first');
  const has = id => (student.groupIds || []).includes(id) || (student.packIds || []).includes(id);
  let pack = await findYearPack({ ownerUid, student });
  let made = false;
  if (pack && !(pack.yearFor === student.id && pack.schoolYear === year)) {
    await updateDoc(doc(db, 'content', pack.id), { yearFor: student.id, schoolYear: year }).catch(() => {});
  }
  if (!pack) {
    const name = role === 'student' ? year : yearPackName(student.name, year);
    const data = { name, description: '', ...ownPackFields(ownerUid, role), yearFor: student.id, schoolYear: year, createdAt: serverTimestamp() };
    const ref = await addDoc(collection(db, 'content'), data);
    pack = { id: ref.id, ...data };
    made = true;
    logEvent('content.pack', { target: name, targetId: ref.id, detail: 'Created (year pack)' });
  }
  if (!has(pack.id)) {
    if (role === 'student') await addOwnPackToStudent(ownerUid, pack.id);
    else await givePackToChild(ownerUid, { id: student.id, full: student.name || 'Student', groupIds: student.groupIds || (student.groupId ? [student.groupId] : []) }, { id: pack.id, name: pack.name });
    student.groupIds = [...new Set([...(student.groupIds || []), pack.id])];
  }
  return { id: pack.id, name: pack.name, made };
}

// New school year? (September to November, once per academic year)
export function yearCheckDue(student = {}, now = new Date()) {
  if (!isSchoolYear(student.schoolYear) || !nextSchoolYear(student.schoolYear)) return false;
  const acad = academicYear(now);
  return (Number(student.schoolYearAcad) || acad) < acad && now.getMonth() >= 8 && now.getMonth() <= 10;
}
// Answer it: yes → the next year; no → keep it (and don't ask again this year)
export async function answerYearCheck(studentUid, student, yes) {
  const upd = { schoolYearAcad: academicYear() };
  if (yes) upd.schoolYear = nextSchoolYear(student.schoolYear);
  await updateDoc(doc(db, 'users', studentUid), upd);
  Object.assign(student, upd);
  logEvent('student.school_year', { targetId: studentUid, detail: yes ? `Moved up to ${upd.schoolYear}` : `Still ${student.schoolYear}` });
  return upd;
}
