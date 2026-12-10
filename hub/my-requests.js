// ============================================================
// LOBE LIMPET: "Subjects you asked for" (parent and teacher home)
// The subject requests this person made (Make revision's "Ask us to make
// it", or Add a student step 2) and where each one is:
//   Asked        waiting (Admin → Subject requests, To build)
//   Ready        a matching Lobe Limpet pack exists → "Give it to Jamie"
//   On its way   "We'll build it", when he chose to tell them: his message
//   Won't build  Cary marked it and chose to tell them: his message
// Rows can be hidden with ✕ (users.srHidden, own field); requests still
// waiting (asked, on its way) can be withdrawn, which deletes them and takes
// the subject off the student's study profile (8 Dec).
// Students see this card too (hub, Revise tab), with their own requests. A request marked
// won't build without telling them isn't shown. Students see theirs on the
// hub instead (subject-setup.js). Needs the rules' own-requests list (8 Dec).
// ============================================================

import { db } from './firebase-config.js?v=20261210s';
import { listPacks, flatPackIds } from './packs.js?v=20261210s';
import { matchPick, normSubject } from './subject-setup.js?v=20261210s';
import { givePackToChild } from './first-steps.js?v=20261210s';
import { collection, query, where, getDocs, getDoc, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ms = x => x?.toMillis ? x.toMillis() : (Number(x) || 0);
const day = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const ORDER = ['ready', 'planned', 'no', 'built', 'asked'];
const first = n => String(n || '').trim().split(/\s+/)[0] || 'your student';

const CSS = `
  .mq-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 16px); padding: 14px 16px; margin: 0 0 var(--space-lg, 20px); font-family: var(--font-ui); }
  .mq-card h3 { margin: 0 0 8px; font-size: 1rem; display: flex; align-items: center; gap: 8px; }
  .mq-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 0; border-top: 1px solid var(--color-border); }
  .mq-row:first-of-type { border-top: 0; }
  .mq-what { flex: 1 1 220px; min-width: 0; font-size: 0.9rem; }
  .mq-what small { display: block; color: var(--color-text-muted); font-size: 0.8rem; margin-top: 2px; line-height: 1.45; }
  .mq-pill { font-size: 0.74rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; white-space: nowrap; background: var(--color-surface-2, #eef2f3); color: var(--color-text-muted); }
  .mq-pill.ready { background: #e3f5ea; color: #1f7a4a; }
  .mq-pill.no { background: #fdecd2; color: #9a4b05; }
  .mq-x { background: none; border: 0; color: var(--color-text-muted); cursor: pointer; font-size: 0.95rem; padding: 4px 6px; }
`;
function addCss() { if (!document.getElementById('mq-css')) document.head.insertAdjacentHTML('beforeend', `<style id="mq-css">${CSS}</style>`); }

// students: [{ uid, name, groupIds, classPacks }] (a parent's); role 'parent' | 'teacher'
export async function mountMyRequests(box, { uid, role = 'parent', students = [], toast = () => {}, onChanged = () => {} } = {}) {
  if (!box || !uid) return;
  let rows, hidden, official;
  try {
    const [snap, me, packs] = await Promise.all([
      getDocs(query(collection(db, 'subjectRequests'), where('uid', '==', uid))),
      getDoc(doc(db, 'users', uid)).then(d => d.data() || {}),
      listPacks(uid).catch(() => []),
    ]);
    rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    hidden = new Set(me.srHidden || []);
    official = packs.filter(p => p.official && !p.studentMade);
  } catch (e) { box.innerHTML = ''; return; }   // rules not published yet, or offline

  const kid = id => students.find(s => (s.uid || s.id) === id) || null;
  const items = rows.filter(r => !hidden.has(r.id)).map(r => {
    const name = `${r.level && r.level !== 'Other' ? `${r.level} ` : ''}${r.subject}${r.board ? ` (${r.board})` : ''}`;
    const s = r.forUid ? kid(r.forUid) : null;
    if (r.status === 'declined') return r.tell && r.msg ? { r, name, s, state: 'no' } : null;
    const m = matchPick({ level: r.level, subject: r.subject, board: r.board }, official);
    if (m.status === 'ready') {
      if (s && flatPackIds(s).includes(m.pack.id)) return null;      // they have it already: nothing to do
      return { r, name, s, state: 'ready', pack: m.pack };
    }
    if (r.status === 'planned' && r.tell && r.msg) return { r, name, s, state: 'planned' };
    return r.status === 'done' ? { r, name, s, state: 'built' } : { r, name, s, state: 'asked' };
  }).filter(Boolean).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || ms(b.r.at) - ms(a.r.at));

  if (!items.length) { box.innerHTML = ''; return; }
  addCss();
  const rowHtml = it => {
    const who = it.s ? ` · for ${esc(first(it.s.name))}` : '';
    const pill = { asked: `<span class="mq-pill">Asked ${esc(day(ms(it.r.at)))}</span>`, ready: `<span class="mq-pill ready">Ready</span>`,
      no: `<span class="mq-pill no">Not for now</span>`, planned: `<span class="mq-pill ready">On its way</span>`, built: `<span class="mq-pill ready">Made</span>` }[it.state];
    const sub = {
      asked: "It'll show as ready here when we've made it.",
      ready: it.pack ? `${esc(it.pack.name)} is on Lobe Limpet now.${role === 'teacher' ? ' Add it to a class from My classes.' : role === 'student' ? ' Add it from Add revision.' : ''}` : '',
      no: `“${esc(it.r.msg)}” From Lobe Limpet`,
      planned: `“${esc(it.r.msg)}” From Lobe Limpet`,
      built: 'Look for it in Choose a pack.',
    }[it.state];
    const btn = it.state === 'ready' && role === 'parent' && it.s ? `<button class="btn btn-primary btn-sm" data-mq-give="${esc(it.r.id)}">Give it to ${esc(first(it.s.name))}</button>` : '';
    return `<div class="mq-row"><div class="mq-what"><b>${esc(it.name)}</b>${who}<small>${sub}</small></div>${pill}${btn}
      ${it.state === 'asked' || it.state === 'planned'
        ? `<button class="btn btn-ghost btn-sm" data-mq-del="${esc(it.r.id)}" title="Withdraw this request">Withdraw</button>`
        : `<button class="mq-x" data-mq-hide="${esc(it.r.id)}" aria-label="Hide ${esc(it.name)}" title="Hide">✕</button>`}</div>`;
  };
  box.innerHTML = `<div class="mq-card"><h3>📮 Subjects you asked for</h3>${items.map(rowHtml).join('')}</div>`;

  const hide = async id => {
    hidden.add(id);
    try { await updateDoc(doc(db, 'users', uid), { srHidden: [...hidden].slice(-200) }); } catch (e) { /* stays hidden on this page */ }
    mountMyRequests(box, { uid, role, students, toast, onChanged });
  };
  box.querySelectorAll('[data-mq-hide]').forEach(b => b.onclick = () => hide(b.dataset.mqHide));
  // Withdraw: a second tap to be sure, then delete it (and take it off the student's subjects)
  box.querySelectorAll('[data-mq-del]').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Sure? Withdraw'; b.classList.add('btn-danger'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Withdraw'; b.classList.remove('btn-danger'); } }, 4000); return; }
    const it = items.find(x => x.r.id === b.dataset.mqDel); if (!it) return;
    b.classList.add('loading');
    try {
      await deleteDoc(doc(db, 'subjectRequests', it.r.id));
      await dropFromProfile(it.r.forUid || (role === 'student' ? uid : ''), it.r).catch(() => {});
      toast(`Withdrawn: ${it.name}`, 'success');
      mountMyRequests(box, { uid, role, students, toast, onChanged });
    } catch (e) { b.classList.remove('loading'); toast('Could not withdraw it: ' + e.message, 'error'); }
  });
  box.querySelectorAll('[data-mq-give]').forEach(b => b.onclick = async () => {
    const it = items.find(x => x.r.id === b.dataset.mqGive); if (!it?.s) return;
    b.classList.add('loading');
    try {
      const k = { id: it.s.uid || it.s.id, full: it.s.name || 'Student', groupIds: it.s.groupIds || (it.s.groupId ? [it.s.groupId] : []) };
      await givePackToChild(uid, k, it.pack);
      it.s.groupIds = [...new Set([...(k.groupIds || []), it.pack.id])];
      toast(`${first(it.s.name)} now has ${it.pack.name}.`, 'success');
      onChanged();
      mountMyRequests(box, { uid, role, students, toast, onChanged });
    } catch (e) { b.classList.remove('loading'); toast('Could not give it: ' + e.message, 'error'); }
  });
}

// A withdrawn request: the subject goes back to "not asked" on the student's
// study profile, so their hub stops following it up
export async function dropFromProfile(studentUid, r) {
  if (!studentUid) return;
  const ref = doc(db, 'users', studentUid);
  const sp = (await getDoc(ref)).data()?.studyProfile;
  if (!sp?.subjects?.length) return;
  let hit = false;
  const subjects = sp.subjects.map(x => {
    const lv = x.l || sp.level;
    const same = normSubject(x.s) === normSubject(r.subject) && (lv === r.level || (lv === 'AS level' && r.level === 'A level'))
      && (!r.board || !x.b || x.b === r.board || x.b === 'Not sure') && x.st === 'requested';
    if (same) hit = true;
    return same ? { ...x, st: 'none' } : x;
  });
  if (hit) await updateDoc(ref, { studyProfile: { ...sp, subjects } });
}
