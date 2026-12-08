// ============================================================
// LOBE LIMPET: Copy or move a subject to another pack
// A subject (topics, notes, questions, Learn notes) is copied into another
// pack the person can edit: as a new subject, or added to a subject of the
// same name already there. "Move" then offers the usual delete, so the
// original goes to Recently deleted (30 days to undo) rather than vanishing.
// Topic and question ids are kept, so nothing clashes in the new pack.
// Students' quiz history stays with the old pack; the copy starts fresh.
// ============================================================

import { db } from './firebase-config.js?v=20261207z3';
import { logEvent } from './log.js?v=20261207z3';
import { inOrder } from './order.js?v=20261207z3';
import { doc, getDoc, getDocs, addDoc, collection, query, where, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const usable = p => p.visibility !== 'library' && !p.binned && !p.binFor;

// Packs this person can put a subject in: their own; for an admin (not in My packs) also the official ones
async function targetPacks({ uid, adminView, flashId }) {
  const out = [];
  (await getDocs(query(collection(db, 'content'), where('ownerUid', '==', uid))).catch(() => null))?.forEach(d => out.push({ id: d.id, ...d.data(), mine: true }));
  if (adminView) (await getDocs(collection(db, 'content')).catch(() => null))?.forEach(d => { if (!d.data().ownerUid) out.push({ id: d.id, ...d.data(), mine: false }); });
  return out.filter(p => usable(p) && p.id !== flashId);
}

// opts: { pack: {id, name}, subject: {id, name}, uid, adminView, flashId, toast, onMoved({pack, subject}) }
export async function openSubjectMove({ pack, subject, uid, adminView = false, flashId = null, toast = () => {}, onMoved = () => {} }) {
  addCss();
  document.getElementById('subject-move')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay open" id="subject-move" role="dialog" aria-modal="true" aria-labelledby="sm-title"><div class="modal" style="max-width:560px">
    <div class="modal-header"><h2 id="sm-title">Copy or move “${esc(subject.name)}”</h2><button class="modal-close" data-sm="close" aria-label="Close">✕</button></div>
    <div id="sm-body"><div class="spinner" style="margin:16px auto"></div></div>
    <div class="error-msg" id="sm-err"></div>
    <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px" id="sm-foot"><button class="btn btn-secondary" data-sm="close">Cancel</button></div>
  </div></div>`);
  const box = document.getElementById('subject-move');
  const close = () => box.remove();
  box.querySelectorAll('[data-sm="close"]').forEach(b => b.onclick = close);
  const err = t => { const e = box.querySelector('#sm-err'); e.textContent = t; e.classList.toggle('visible', !!t); };

  const packs = (await targetPacks({ uid, adminView, flashId })).filter(p => p.id !== pack.id);
  const body = box.querySelector('#sm-body');
  if (!packs.length) { body.innerHTML = `<p class="sm-p">You don't have another pack to put it in yet. Make one with <strong>＋ Make revision</strong> first.</p>`; return; }
  const t = x => x?.toMillis?.() || 0;
  packs.sort((a, b) => (b.mine - a.mine) || (t(b.createdAt) - t(a.createdAt)));
  body.innerHTML = `<p class="sm-p">Choose the pack to put it in. All its topics, notes and questions are copied; the original stays where it is unless you choose Move.</p>
    <label class="sm-l">Pack<select class="form-input" id="sm-pack">${packs.map(p => `<option value="${esc(p.id)}">${esc(p.name || 'Untitled pack')}${!p.mine ? ' (Lobe Limpet pack)' : ''}</option>`).join('')}</select></label>
    <div id="sm-same"></div>`;
  box.querySelector('#sm-foot').innerHTML = `<button class="btn btn-secondary" data-sm="close">Cancel</button>
    <button class="btn btn-secondary" id="sm-copy">Copy</button><button class="btn btn-primary" id="sm-move">Move</button>`;
  box.querySelectorAll('[data-sm="close"]').forEach(b => b.onclick = close);

  // A subject with the same name already there: add to it, or make a separate one
  let same = null;
  const check = async () => {
    const pid = box.querySelector('#sm-pack').value;
    const subs = inOrder(await getDocs(collection(db, `content/${pid}/subjects`)).catch(() => null));
    same = subs.find(s => norm(s.name) === norm(subject.name)) || null;
    box.querySelector('#sm-same').innerHTML = same ? `<div class="sm-same"><p class="sm-p">That pack already has a subject called “${esc(same.name)}”.</p>
      <label><input type="radio" name="sm-into" value="add" checked> Add these topics to it</label>
      <label><input type="radio" name="sm-into" value="new"> Keep it as a separate subject</label></div>` : '';
    box.dataset.subjects = subs.length;
  };
  box.querySelector('#sm-pack').onchange = check;
  await check();

  const run = async move => {
    const btns = box.querySelectorAll('#sm-copy, #sm-move'); btns.forEach(b => b.disabled = true);
    const btn = box.querySelector(move ? '#sm-move' : '#sm-copy'); btn.classList.add('loading'); err('');
    try {
      const to = packs.find(p => p.id === box.querySelector('#sm-pack').value);
      const into = same && box.querySelector('input[name="sm-into"]:checked')?.value === 'add' ? same : null;
      const r = await copySubjectTo({ pack, subject, to, into, order: +box.dataset.subjects || 0 });
      logEvent('content.subject', { target: `${to.name} › ${subject.name}`, targetId: r.subjectId,
        detail: `${move ? 'Moved' : 'Copied'} from ${pack.name}: ${r.topics} topics, ${r.questions} questions${into ? ' (added to the existing subject)' : ''}` });
      close();
      toast(`${r.topics} topics and ${r.questions} questions ${into ? 'added to' : 'copied to'} “${to.name}”.`, 'success');
      onMoved({ pack: to, subjectId: r.subjectId, move });
    } catch (e) { btns.forEach(b => b.disabled = false); btn.classList.remove('loading'); err('Could not copy it: ' + e.message); }
  };
  box.querySelector('#sm-copy').onclick = () => run(false);
  box.querySelector('#sm-move').onclick = () => run(true);
}

export async function copySubjectTo({ pack, subject, to, into = null, order = 0 }) {
  const from = `content/${pack.id}/subjects/${subject.id}`;
  const sData = (await getDoc(doc(db, from))).data() || {};
  const { moved, ...keep } = sData;   // (where split questions went: only meaningful in the old pack)
  let sid = into?.id, startAt = 0;
  if (!sid) sid = (await addDoc(collection(db, `content/${to.id}/subjects`), { ...keep, order, copiedFrom: `${pack.id}/${subject.id}`, createdAt: serverTimestamp() })).id;
  else startAt = (await getDocs(collection(db, `content/${to.id}/subjects/${sid}/topics`)).catch(() => null))?.size || 0;
  const dest = `content/${to.id}/subjects/${sid}`;
  const topics = inOrder(await getDocs(collection(db, `${from}/topics`)));
  const writes = [];
  let questions = 0;
  for (const [i, tp] of topics.entries()) {
    const { id, ...td } = tp;
    if (to.ownerUid) delete td.plusOnly;   // own packs have no Plus only topics
    writes.push([`${dest}/topics/${id}`, { ...td, order: startAt + i }]);
    for (const sub of ['questions', 'notes']) {
      const items = await getDocs(collection(db, `${from}/topics/${id}/${sub}`)).catch(() => null);
      items?.forEach(q => { writes.push([`${dest}/topics/${id}/${sub}/${q.id}`, q.data()]); if (sub === 'questions') questions++; });
    }
  }
  for (let i = 0; i < writes.length; i += 400) {
    const b = writeBatch(db);
    writes.slice(i, i + 400).forEach(([p, d]) => b.set(doc(db, p), d));
    await b.commit();
  }
  return { subjectId: sid, topics: topics.length, questions };
}

function addCss() {
  if (document.getElementById('subject-move-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="subject-move-css">
  #subject-move .sm-p { font-size: 0.9rem; line-height: 1.5; margin: 0 0 12px; color: var(--color-text); }
  #subject-move .sm-l { display: block; font-size: 0.88rem; font-weight: 600; }
  #subject-move .sm-l select { display: block; width: 100%; margin-top: 6px; }
  #subject-move .sm-same { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: 10px; }
  #subject-move .sm-same label { display: block; font-size: 0.9rem; margin-top: 6px; }
  </style>`);
}
