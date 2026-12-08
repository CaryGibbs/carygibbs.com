// ============================================================
// LOBE LIMPET: Join topics
// The opposite of Split topic: several topics in a subject become one,
// without losing students' progress.
//   - The first ticked topic (in the subject's order) is kept, with its id,
//     so its quiz history stays with it. The others are joined into it.
//   - Notes: each topic's notes sections are added in order. A topic whose
//     notes have no sections becomes one section, named after the topic.
//   - Questions and Learn notes move into the kept topic with the same ids;
//     the subject records where questions went (subjects/{s}.moved), so
//     anyone's review follows them (quiz.html).
//   - Videos and web pages are combined (no repeats).
//   - Students this person can update (as for Split topic) have their review
//     schedule (srs), Learn ticks (learned) and tests (plan.exams topicIds)
//     pointed at the kept topic.
//   - The cheat sheet and saved short answers are cleared: they're made
//     again for the joined topic when next opened.
//   - The emptied topics are deleted.
// Topics that came out of one split (splitFrom) are offered together, so a
// split can be undone in one go.
// ============================================================

import { db } from './firebase-config.js?v=20261207z3';
import { logEvent } from './log.js?v=20261207z3';
import { inOrder } from './order.js?v=20261207z3';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, deleteField, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const asGroups = (kps, name) => !kps?.length ? [] : ('group' in (kps[0] || {}) ? kps : [{ group: name || 'Notes', points: kps }]);
const noteCount = kps => (kps || []).reduce((a, x) => a + (x && x.points ? x.points.length : 1), 0);

// Topics that belong together because they came from one split: { rootId: [ids…] }
export function splitFamilies(topics) {
  const ids = new Set(topics.map(t => t.id)), fam = {};
  topics.forEach(t => { if (t.splitFrom && ids.has(t.splitFrom)) (fam[t.splitFrom] = fam[t.splitFrom] || [t.splitFrom]).push(t.id); });
  return fam;
}

/* ── The dialog ───────────────────────────────────────────── */
// opts: { packId, subject: {id, name}, uid, role: 'parent'|'teacher'|'student'|'admin', preselect: [topicIds], toast, onDone(keptId) }
export async function openJoinTopics({ packId, subject, uid, role = 'admin', preselect = null, toast = () => {}, onDone = () => {} }) {
  addCss();
  document.getElementById('join-topics')?.remove();
  const sPath = `content/${packId}/subjects/${subject.id}`;
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay open" id="join-topics" role="dialog" aria-modal="true" aria-labelledby="jt-title"><div class="modal" style="max-width:640px">
    <div class="modal-header"><h2 id="jt-title">Join topics in ${esc(subject.name)}</h2><button class="modal-close" data-jt="close" aria-label="Close">✕</button></div>
    <div id="jt-body"><div class="spinner" style="margin:16px auto"></div></div>
    <div class="error-msg" id="jt-err"></div>
    <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px" id="jt-foot">
      <button class="btn btn-secondary" data-jt="close">Cancel</button></div>
  </div></div>`);
  const box = document.getElementById('join-topics');
  const close = () => box.remove();
  box.querySelectorAll('[data-jt="close"]').forEach(b => b.onclick = close);
  const err = t => { const e = box.querySelector('#jt-err'); e.textContent = t; e.classList.toggle('visible', !!t); };

  const topics = inOrder(await getDocs(collection(db, `${sPath}/topics`)).catch(() => null));
  const counts = {};
  await Promise.all(topics.map(t => getDocs(collection(db, `${sPath}/topics/${t.id}/questions`)).then(s => { counts[t.id] = s.size; }).catch(() => { counts[t.id] = 0; })));
  const body = box.querySelector('#jt-body');
  if (topics.length < 2) { body.innerHTML = `<p class="jt-p">There's only one topic in this subject, so there's nothing to join.</p>`; return; }

  const fams = Object.values(splitFamilies(topics));
  let chosen = new Set(preselect?.length ? preselect : fams.length === 1 ? fams[0] : []);
  const nameOf = id => topics.find(t => t.id === id)?.name || '';
  // The kept topic's name, until the person types their own
  let typedName = null;
  const ordered = () => topics.filter(t => chosen.has(t.id));

  body.innerHTML = `<p class="jt-p">Tick the topics to join. They become one topic with all their notes and questions; everyone's review and progress carry over. The first one ticked keeps its quiz history.</p>
    ${fams.length ? `<div class="jt-fams">${fams.length > 1 ? `<button type="button" class="btn btn-primary jt-fam" id="jt-undo-all">↩︎ Undo every split in ${esc(subject.name)} (${fams.length} splits → ${fams.length} topics)</button>` : ''}
      ${fams.map((f, k) => `<button type="button" class="btn btn-secondary jt-fam" data-fam="${k}">↩︎ Undo the split of “${esc(nameOf(f[0]))}” (${f.length} topics)</button>`).join('')}</div>` : ''}
    <div class="jt-rows">${topics.map(t => `<label class="jt-row"><input type="checkbox" value="${esc(t.id)}">
      <span><strong>${esc(t.name || 'Topic')}</strong><small>${noteCount(t.keyPoints)} notes · ${counts[t.id]} question${counts[t.id] === 1 ? '' : 's'}</small></span></label>`).join('')}</div>
    <label class="jt-name">Name of the joined topic<input class="form-input" id="jt-name" maxlength="80"></label>
    <div id="jt-summary" class="jt-summary"></div>`;
  box.querySelector('#jt-foot').innerHTML = `<button class="btn btn-secondary" data-jt="close">Cancel</button><button class="btn btn-primary" id="jt-go">Join topics</button>`;
  box.querySelectorAll('[data-jt="close"]').forEach(b => b.onclick = close);
  const nameIn = box.querySelector('#jt-name');
  nameIn.oninput = () => { typedName = nameIn.value; };

  const refresh = () => {
    box.querySelectorAll('.jt-row input').forEach(c => { c.checked = chosen.has(c.value); c.closest('.jt-row').classList.toggle('on', c.checked); });
    const list = ordered();
    if (typedName === null) {
      // A split being undone gets its original name back (saved by Split topic since Nov 2026)
      nameIn.value = list[0]?.splitName || list[0]?.name || '';
    }
    const notes = list.reduce((a, t) => a + noteCount(t.keyPoints), 0), qs = list.reduce((a, t) => a + counts[t.id], 0);
    box.querySelector('#jt-summary').innerHTML = list.length < 2
      ? `<p class="jt-warn">Tick at least two topics.</p>`
      : `<p class="jt-p"><strong>${list.length} topics → 1:</strong> ${notes} notes and ${qs} questions in “${esc(nameIn.value.trim() || list[0].name)}”.</p>
         ${qs > 150 ? `<p class="jt-hint">That's a big topic. It's fine for revising a whole theme, but students see weak spots more clearly in smaller ones (about 20 to 60 questions each).</p>` : ''}`;
    box.querySelector('#jt-go').disabled = list.length < 2;
  };
  box.querySelectorAll('.jt-row input').forEach(c => c.onchange = () => { c.checked ? chosen.add(c.value) : chosen.delete(c.value); refresh(); });
  box.querySelectorAll('[data-fam]').forEach(b => b.onclick = () => { chosen = new Set(fams[+b.dataset.fam]); typedName = null; refresh(); });
  refresh();

  // Every split at once: each family joins back into its first topic, keeping that topic's name
  box.querySelector('#jt-undo-all')?.addEventListener('click', async e => {
    const btn = e.currentTarget; btn.disabled = true; btn.classList.add('loading'); err('');
    let done = 0, qs = 0, students = 0;
    try {
      for (const f of fams) {
        const list = f.map(id => topics.find(t => t.id === id)).filter(Boolean).sort((a, b) => topics.indexOf(a) - topics.indexOf(b));
        const r = await doJoin({ packId, subject, list, name: list[0].splitName || list[0].name, uid, role });
        done++; qs += r.questions; students = Math.max(students, r.students);
      }
      close();
      toast(`Undid ${done} split${done === 1 ? '' : 's'}: ${done} topics, ${qs} questions${students ? `; progress moved for ${students} student${students === 1 ? '' : 's'}` : ''}. Rename them with the pencil if you like.`, 'success');
      onDone(null);
    } catch (ex) { btn.disabled = false; btn.classList.remove('loading'); err(`Undid ${done} of ${fams.length}, then: ${ex.message}. Open Join topics again to finish.`); }
  });

  box.querySelector('#jt-go').onclick = async () => {
    const list = ordered();
    if (list.length < 2) return;
    const go = box.querySelector('#jt-go'); go.disabled = true; go.classList.add('loading'); err('');
    try {
      const r = await doJoin({ packId, subject, list, name: nameIn.value.trim() || list[0].name, uid, role });
      close();
      toast(`Joined ${list.length} topics into “${r.name}” (${r.questions} questions)${r.students ? `; progress moved for ${r.students} student${r.students === 1 ? '' : 's'}` : ''}.`, 'success');
      onDone(r.id);
    } catch (e) { go.disabled = false; go.classList.remove('loading'); err('Could not join them: ' + e.message); }
  };
}

/* ── Doing it (exported for an admin fix-up from the console) ── */
export async function doJoin({ packId, subject, list, name, uid, role }) {
  const sPath = `content/${packId}/subjects/${subject.id}`;
  const keep = list[0], others = list.slice(1);
  const tPath = id => `${sPath}/topics/${id}`;

  // Notes sections, in order; videos and pages without repeats
  const keyPoints = list.flatMap(t => asGroups(t.keyPoints, t.name));
  const uniq = arr => { const seen = new Set(); return arr.filter(x => x && x.url && !seen.has(x.url) && seen.add(x.url)); };
  const videos = uniq(list.flatMap(t => Array.isArray(t.videos) ? t.videos : []));
  const reads = uniq(list.flatMap(t => Array.isArray(t.reads) ? t.reads : []));

  // Questions and Learn notes from the others, into the kept topic (same ids)
  const moved = {}, noteIds = [];
  let total = 0;
  for (const t of list) {
    const qs = (await getDocs(collection(db, `${tPath(t.id)}/questions`)).catch(() => null))?.docs || [];
    total += qs.length;
    if (t.id === keep.id) continue;
    const notes = (await getDocs(collection(db, `${tPath(t.id)}/notes`)).catch(() => null))?.docs || [];
    const items = [...qs.map(d => ['questions', d]), ...notes.map(d => ['notes', d])];
    for (let i = 0; i < items.length; i += 200) {
      const b = writeBatch(db);
      items.slice(i, i + 200).forEach(([sub, d]) => {
        b.set(doc(db, `${tPath(keep.id)}/${sub}`, d.id), d.data());
        b.delete(doc(db, `${tPath(t.id)}/${sub}`, d.id));
        if (sub === 'questions') moved[d.id] = keep.id; else noteIds.push(d.id);
      });
      await b.commit();
    }
  }
  await updateDoc(doc(db, tPath(keep.id)), {
    name, keyPoints, videos, reads, cheatSheet: deleteField(), shortAnswers: deleteField(), splitFrom: deleteField(), splitName: deleteField(), joinedAt: Date.now(),
  });
  // Where moved questions went, for anyone's review we can't update now
  if (Object.keys(moved).length) {
    const upd = {}; Object.entries(moved).forEach(([q, t]) => { upd[`moved.${q}`] = t; });
    await updateDoc(doc(db, sPath), upd).catch(e => console.warn('Could not record moved questions', e.message));
  }
  const gone = others.map(t => t.id);
  const students = await moveProgress({ packId, subjectId: subject.id, gone, keepId: keep.id, moved, uid, role })
    .catch(e => { console.warn('Progress not moved', e.message); return 0; });
  // The emptied topics go, then the rest close up
  for (const id of gone) await deleteDoc(doc(db, tPath(id)));
  const rest = inOrder(await getDocs(collection(db, `${sPath}/topics`)).catch(() => null));
  const b = writeBatch(db); let n = 0;
  rest.forEach((t, i) => { if ((t.order ?? null) !== i) { b.update(doc(db, `${sPath}/topics`, t.id), { order: i }); n++; } });
  if (n) await b.commit();
  logEvent('content.topic', { target: `${subject.name} › ${name}`, targetId: keep.id,
    detail: `Joined ${list.length} topics (${list.map(t => t.name).join(', ')}); ${Object.keys(moved).length} questions moved${students ? `, progress moved for ${students} students` : ''}` });
  return { id: keep.id, name, questions: total, students };
}

// Review schedule, Learn ticks and tests for the students this person can update
async function moveProgress({ packId, subjectId, gone, keepId, moved, uid, role }) {
  let ids = [];
  if (role === 'student') ids = [uid];
  else if (role === 'parent' || role === 'teacher') { (await getDocs(collection(db, 'users', uid, 'children')).catch(() => null))?.forEach(d => ids.push(d.id)); }
  else if (role === 'admin') { (await getDocs(query(collection(db, 'users'), where('packIds', 'array-contains', packId))).catch(() => null))?.forEach(d => ids.push(d.id)); }
  const goneSet = new Set(gone);
  let n = 0;
  for (const sid of ids) {
    const snap = await getDoc(doc(db, 'users', sid)).catch(() => null);
    if (!snap?.exists()) continue;
    const u = snap.data(), upd = {};
    Object.entries(moved).forEach(([q, t]) => { const e = u.srs?.[q]; if (e && e.p === packId && goneSet.has(e.t)) upd[`srs.${q}.t`] = t; });
    const learnedHere = gone.flatMap(t => u.learned?.[t] || []);
    if (learnedHere.length) {
      upd[`learned.${keepId}`] = [...new Set([...(u.learned?.[keepId] || []), ...learnedHere])];
      gone.forEach(t => { if (u.learned?.[t]) upd[`learned.${t}`] = deleteField(); });
    }
    const exams = u.plan?.exams;
    if (Array.isArray(exams) && exams.some(e => e?.subjectId === subjectId && (e.topicIds || []).some(t => goneSet.has(t)))) {
      upd['plan.exams'] = exams.map(e => e?.subjectId === subjectId && Array.isArray(e.topicIds)
        ? { ...e, topicIds: [...new Set(e.topicIds.map(t => goneSet.has(t) ? keepId : t))] } : e);
    }
    if (!Object.keys(upd).length) continue;
    await updateDoc(doc(db, 'users', sid), upd).then(() => { n++; }).catch(e => console.warn('Progress not moved for', sid, e.message));
  }
  return n;
}

function addCss() {
  if (document.getElementById('join-topics-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="join-topics-css">
  #join-topics .jt-p { font-size: 0.9rem; line-height: 1.5; margin: 0 0 12px; color: var(--color-text); }
  #join-topics .jt-fams { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
  #join-topics .jt-fam { justify-content: flex-start; text-align: left; }
  #join-topics .jt-rows { display: flex; flex-direction: column; gap: 6px; max-height: 42vh; overflow-y: auto; padding-right: 4px; }
  #join-topics .jt-row { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: 10px; cursor: pointer; }
  #join-topics .jt-row.on { border-color: var(--color-primary); background: var(--color-surface-2, var(--color-surface)); }
  #join-topics .jt-row small { display: block; color: var(--color-text-muted); font-size: 0.78rem; }
  #join-topics .jt-name { display: block; margin-top: 12px; font-size: 0.88rem; font-weight: 600; }
  #join-topics .jt-name input { margin-top: 6px; width: 100%; }
  #join-topics .jt-summary { margin-top: 12px; }
  #join-topics .jt-hint { color: var(--color-text-muted); font-size: 0.85rem; margin: 0; }
  #join-topics .jt-warn { color: var(--color-danger); font-size: 0.88rem; margin: 0; }
  </style>`);
}
