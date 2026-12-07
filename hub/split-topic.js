// ============================================================
// LOBE LIMPET: Split topic
// One big topic (e.g. a whole test's worth of Geography) becomes several
// properly sized topics, one per section of its notes, without losing
// students' progress.
//   - Each notes section (keyPoints group) becomes a topic. Sections given
//     the same name are joined into one topic.
//   - Questions go with the section they match best (words in the question,
//     answer and explanation against the words in each section's notes; no
//     AI). Questions that match nothing go to a topic the person picks.
//   - The first topic keeps the original topic (same id), so quiz history
//     stays with it; the others are new topics placed straight after it.
//   - Moved questions keep their ids. The subject records where they went
//     (subjects/{s}.moved = { questionId: newTopicId }), and quiz.html's
//     review follows it. Students the person can update (their own students
//     for a parent; anyone for an admin; themselves for a student's own pack)
//     have their review schedule (srs) and Learn ticks (learned) moved now.
//   - Learn notes already written for a point are copied with it. The
//     cheat sheet and saved short answers are cleared (they described the
//     whole old topic) and are made again when next opened.
// ============================================================

import { db } from './firebase-config.js?v=20261207z2';
import { logEvent } from './log.js?v=20261207z2';
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, serverTimestamp, deleteField, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const asGroups = kps => !kps?.length ? [] : ('group' in (kps[0] || {}) ? kps : [{ group: 'Notes', points: kps }]);
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
// Same as learn.js noteId (Learn notes are saved under this id)
function noteId(term) {
  const slug = String(term || 'point').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'point';
  let h = 0; for (const c of String(term)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${slug}-${h.toString(36).slice(0, 5)}`;
}

/* ── Matching questions to sections (no AI) ───────────────── */
const STOP = new Set('the a an and or of to in on for is are was were be by with as at from that this which what why how when where who it its into than then their there these those can could would should will may might not no yes true false does do did has have had more most less least each every all any some one two three which explain describe give name state'.split(' '));
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))
  .map(w => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, ''));
const qText = q => [q.question, q.answer, q.explanation, q.modelAnswer, ...(Array.isArray(q.options) ? q.options : []),
  ...(Array.isArray(q.pairs) ? q.pairs.flatMap(p => [p.left, p.right, p.term, p.definition]) : [])].filter(Boolean).join(' ');
// Best section for each question: score = sum over shared words of 1/(sections using the word)
export function matchQuestions(groups, questions) {
  const gw = groups.map(g => new Set(words(`${g.group} ${(g.points || []).map(p => `${p.term} ${p.term} ${p.explanation}`).join(' ')}`)));
  const df = {}; gw.forEach(set => set.forEach(w => { df[w] = (df[w] || 0) + 1; }));
  return questions.map(q => {
    const qw = [...new Set(words(qText(q)))];
    const scores = gw.map(set => qw.reduce((a, w) => a + (set.has(w) ? 1 / df[w] : 0), 0));
    const best = Math.max(...scores);
    const i = scores.indexOf(best);
    // A clear winner: some real overlap, and ahead of the next best
    const second = Math.max(...scores.filter((_, k) => k !== i), 0);
    return best >= 0.5 && best > second ? i : -1;
  });
}

// A topic with fewer questions than this makes a very short quiz
const SMALL = 10;

/* ── The dialog ───────────────────────────────────────────── */
// opts: { packId, subject: {id, name}, topic: {id, name}, uid, role: 'parent'|'teacher'|'student'|'admin', toast, onDone(newTopicIds) }
export async function openSplitTopic({ packId, subject, topic, uid, role = 'admin', toast = () => {}, onDone = () => {} }) {
  addCss();
  document.getElementById('split-topic')?.remove();
  const tPath = `content/${packId}/subjects/${subject.id}/topics/${topic.id}`;
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay open" id="split-topic" role="dialog" aria-modal="true" aria-labelledby="st-title"><div class="modal" style="max-width:640px">
    <div class="modal-header"><h2 id="st-title">Split “${esc(topic.name)}”</h2><button class="modal-close" data-st="close" aria-label="Close">✕</button></div>
    <div id="st-body"><div class="spinner" style="margin:16px auto"></div></div>
    <div class="error-msg" id="st-err"></div>
    <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px" id="st-foot">
      <button class="btn btn-secondary" data-st="close">Cancel</button></div>
  </div></div>`);
  const box = document.getElementById('split-topic');
  const close = () => box.remove();
  box.querySelectorAll('[data-st="close"]').forEach(b => b.onclick = close);
  const err = t => { const e = box.querySelector('#st-err'); e.textContent = t; e.classList.toggle('visible', !!t); };

  const tSnap = await getDoc(doc(db, tPath)).catch(() => null);
  const td = tSnap?.data() || {};
  const groups = asGroups(td.keyPoints || []);
  const qs = []; (await getDocs(collection(db, `${tPath}/questions`)).catch(() => null))?.forEach(d => qs.push({ id: d.id, ...d.data() }));
  const body = box.querySelector('#st-body');
  if (groups.length < 2) {
    body.innerHTML = `<p class="st-p">This topic's notes are all in one section, so there's nothing to split them by.</p>
      <p class="st-p">Open <strong>Edit notes</strong> and put the notes under headings, one per part of the course (for example <em>Rivers</em>, <em>Coasts</em>). Each heading can then become its own topic.</p>`;
    return;
  }
  const match = matchQuestions(groups, qs);
  const unmatched = match.filter(i => i < 0).length;
  const rows = groups.map((g, i) => ({ g, i, notes: (g.points || []).length, qs: match.filter(m => m === i).length }));
  body.innerHTML = `<p class="st-p">Each section of the notes becomes its own topic, with the questions that go with it. Give two sections the same name to keep them together. The first topic keeps this topic's quiz history; everyone's review and progress carry over.</p>
    <div class="st-rows">${rows.map(r => `<div class="st-row">
      <div class="st-from"><strong>${esc(r.g.group || 'Notes')}</strong><small>${r.notes} note${r.notes === 1 ? '' : 's'} · ${r.qs} question${r.qs === 1 ? '' : 's'}</small></div>
      <span class="st-arrow" aria-hidden="true">→</span>
      <input class="form-input st-name" data-i="${r.i}" value="${esc(r.i === 0 ? (r.g.group || topic.name) : (r.g.group || ''))}" aria-label="Topic for ${esc(r.g.group || 'Notes')}" maxlength="80"></div>`).join('')}</div>
    ${unmatched ? `<div class="st-un"><label>${unmatched} question${unmatched === 1 ? " doesn't" : "s don't"} clearly match a section. Put ${unmatched === 1 ? 'it' : 'them'} in:
      <select id="st-unmatched" class="form-input"></select></label></div>` : ''}
    <div id="st-summary" class="st-summary"></div>`;
  const names = () => [...box.querySelectorAll('.st-name')].map(i => i.value.trim() || (groups[+i.dataset.i].group || 'Notes'));
  const plan = () => {
    // Distinct topic names in order; each section → index into that list
    const ns = names(), distinct = [];
    const toTopic = ns.map(n => { let k = distinct.findIndex(d => norm(d) === norm(n)); if (k < 0) { distinct.push(n); k = distinct.length - 1; } return k; });
    const unSel = box.querySelector('#st-unmatched');
    const unTo = unSel ? Math.min(+unSel.value || 0, distinct.length - 1) : 0;
    const qTo = match.map(m => m < 0 ? unTo : toTopic[m]);
    return { distinct, toTopic, qTo };
  };
  const refresh = () => {
    const { distinct, toTopic, qTo } = plan();
    const unSel = box.querySelector('#st-unmatched');
    if (unSel) { const v = unSel.value; unSel.innerHTML = distinct.map((n, k) => `<option value="${k}">${esc(n)}</option>`).join(''); unSel.value = v && +v < distinct.length ? v : '0'; }
    box.querySelector('#st-summary').innerHTML = distinct.length < 2
      ? `<p class="st-warn">That keeps everything in one topic. Give the sections different names to split it.</p>`
      : `<p class="st-p"><strong>${distinct.length} topics:</strong> ${distinct.map((n, k) => { const q = qTo.filter(t => t === k).length; return `${esc(n)} <span class="st-count${qs.length && q < SMALL ? ' st-small' : ''}">(${toTopic.reduce((a, t, i) => a + (t === k ? (groups[i].points || []).length : 0), 0)} notes, ${q} questions)</span>`; }).join(', ')}</p>
         ${(() => { const small = qs.length ? distinct.filter((_, k) => qTo.filter(t => t === k).length < SMALL).length : 0;
           return small ? `<p class="st-warn">${small} of these would have fewer than ${SMALL} questions, so ${small === 1 ? 'its quiz' : 'their quizzes'} would be very short. Give small sections the same name as a neighbour to keep them together, or:</p>
             <button type="button" class="btn btn-secondary" id="st-merge-small" style="margin-top:8px">Put small sections together for me</button>` : ''; })()}`;
    box.querySelector('#st-merge-small')?.addEventListener('click', mergeSmall);
    const go = box.querySelector('#st-go'); if (go) go.disabled = distinct.length < 2;
  };
  // Join each small section onto the one before it (or the next, for the first) until each has SMALL questions
  const mergeSmall = () => {
    const per = groups.map((_, i) => match.filter(m => m === i).length);
    const runs = [];   // [[section indexes]]
    groups.forEach((_, i) => {
      const last = runs[runs.length - 1];
      if (last && last.reduce((a, j) => a + per[j], 0) < SMALL) last.push(i); else runs.push([i]);
    });
    // A small run left at the end joins the one before it
    if (runs.length > 1 && runs[runs.length - 1].reduce((a, j) => a + per[j], 0) < SMALL) runs[runs.length - 2].push(...runs.pop());
    const inputs = [...box.querySelectorAll('.st-name')];
    runs.forEach(run => {
      const name = run.length === 1 ? inputs[run[0]].value : run.map(j => inputs[j].value.trim() || groups[j].group || '').filter(Boolean).slice(0, 2).join(' and ') + (run.length > 2 ? ' etc.' : '');
      run.forEach(j => { inputs[j].value = name; });
    });
    refresh();
  };
  box.querySelector('#st-foot').innerHTML = `<button class="btn btn-secondary" data-st="close">Cancel</button><button class="btn btn-primary" id="st-go">Split topic</button>`;
  box.querySelectorAll('[data-st="close"]').forEach(b => b.onclick = close);
  box.querySelectorAll('.st-name').forEach(i => i.oninput = refresh);
  box.querySelector('#st-unmatched')?.addEventListener('change', refresh);
  refresh();

  box.querySelector('#st-go').onclick = async () => {
    const go = box.querySelector('#st-go'); go.disabled = true; go.classList.add('loading'); err('');
    try {
      const r = await doSplit({ packId, subject, topic, td, groups, qs, uid, role, ...plan() });
      close();
      toast(`Split into ${r.topics} topics${r.students ? `; progress moved for ${r.students} student${r.students === 1 ? '' : 's'}` : ''}.`, 'success');
      onDone(r.ids);
    } catch (e) { go.disabled = false; go.classList.remove('loading'); err('Could not split it: ' + e.message); }
  };
}

/* ── Doing it ─────────────────────────────────────────────── */
async function doSplit({ packId, subject, topic, td, groups, qs, uid, role, distinct, toTopic, qTo }) {
  const sPath = `content/${packId}/subjects/${subject.id}`;
  const tPath = `${sPath}/topics/${topic.id}`;
  // The subject's topics, to place the new ones straight after this one
  const all = []; (await getDocs(collection(db, `${sPath}/topics`)).catch(() => null))?.forEach(d => all.push({ id: d.id, ...d.data() }));
  all.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const at = Math.max(0, all.findIndex(t => t.id === topic.id));
  const extra = distinct.length - 1;
  // Push later topics down to make room
  const b0 = writeBatch(db);
  all.forEach((t, i) => { if (i > at) b0.update(doc(db, `${sPath}/topics`, t.id), { order: i + extra }); else if ((t.order ?? null) !== i) b0.update(doc(db, `${sPath}/topics`, t.id), { order: i }); });
  await b0.commit();

  const kpFor = k => groups.filter((_, i) => toTopic[i] === k);
  // The first topic is the original one (renamed, its own sections only)
  const ids = [topic.id];
  await updateDoc(doc(db, tPath), { name: distinct[0], keyPoints: kpFor(0), cheatSheet: deleteField(), shortAnswers: deleteField(), splitAt: Date.now(), splitName: td.splitName || topic.name });
  for (let k = 1; k < distinct.length; k++) {
    const ref = await addDoc(collection(db, `${sPath}/topics`), {
      name: distinct[k], keyPoints: kpFor(k), videos: [], order: at + k, createdAt: serverTimestamp(),
      ...(td.notesSource ? { notesSource: td.notesSource } : {}), ...(td.plusOnly ? { plusOnly: true } : {}), splitFrom: topic.id,
    });
    ids.push(ref.id);
  }
  // Questions: same id in the new topic, then removed from the old one
  const moved = {};
  for (let i = 0; i < qs.length; i += 200) {
    const b = writeBatch(db);
    qs.slice(i, i + 200).forEach((q, j) => {
      const k = qTo[i + j]; if (!k) return;
      const { id, ...data } = q;
      b.set(doc(db, `${sPath}/topics/${ids[k]}/questions`, id), data);
      b.delete(doc(db, `${tPath}/questions`, id));
      moved[id] = ids[k];
    });
    await b.commit();
  }
  // Learn notes already written for the moved points
  const notes = {}; (await getDocs(collection(db, `${tPath}/notes`)).catch(() => null))?.forEach(d => { notes[d.id] = d.data(); });
  const noteMoves = {};   // noteId → new topic id
  groups.forEach((g, i) => {
    const k = toTopic[i]; if (!k) return;
    (g.points || []).forEach(p => [noteId(p.term), noteId(`${g.group || ''}::${p.term}`)].forEach(nid => { if (notes[nid]) noteMoves[nid] = ids[k]; }));
  });
  await Promise.all(Object.entries(noteMoves).map(([nid, t]) => setDoc(doc(db, `${sPath}/topics/${t}/notes`, nid), notes[nid]).catch(() => {})));
  // Where moved questions went, for anyone's review we can't update now
  if (Object.keys(moved).length) {
    const upd = {}; Object.entries(moved).forEach(([q, t]) => { upd[`moved.${q}`] = t; });
    await updateDoc(doc(db, sPath), upd).catch(e => console.warn('Could not record moved questions', e.message));
  }
  const students = await moveProgress({ packId, oldT: topic.id, moved, noteMoves, uid, role }).catch(e => { console.warn('Progress not moved', e.message); return 0; });
  logEvent('content.topic', { target: `${subject.name} › ${topic.name}`, targetId: topic.id,
    detail: `Split into ${distinct.length} topics (${distinct.join(', ')}); ${Object.keys(moved).length} questions moved${students ? `, progress moved for ${students} students` : ''}` });
  return { topics: distinct.length, ids, students };
}

// Review schedule and Learn ticks for the students this person can update
async function moveProgress({ packId, oldT, moved, noteMoves, uid, role }) {
  let ids = [];
  if (role === 'student') ids = [uid];
  else if (role === 'parent') { (await getDocs(collection(db, 'users', uid, 'children')).catch(() => null))?.forEach(d => ids.push(d.id)); }
  else if (role === 'admin') { (await getDocs(query(collection(db, 'users'), where('packIds', 'array-contains', packId))).catch(() => null))?.forEach(d => ids.push(d.id)); }
  let n = 0;
  for (const sid of ids) {
    const snap = await getDoc(doc(db, 'users', sid)).catch(() => null);
    if (!snap?.exists()) continue;
    const u = snap.data(), upd = {};
    Object.entries(moved).forEach(([q, t]) => { const e = u.srs?.[q]; if (e && e.p === packId && e.t === oldT) upd[`srs.${q}.t`] = t; });
    const had = u.learned?.[oldT] || [];
    const goes = had.filter(nid => noteMoves[nid]);
    if (goes.length) {
      upd[`learned.${oldT}`] = had.filter(nid => !noteMoves[nid]);
      const byT = {}; goes.forEach(nid => { (byT[noteMoves[nid]] = byT[noteMoves[nid]] || []).push(nid); });
      Object.entries(byT).forEach(([t, list]) => { upd[`learned.${t}`] = [...new Set([...(u.learned?.[t] || []), ...list])]; });
    }
    if (!Object.keys(upd).length) continue;
    await updateDoc(doc(db, 'users', sid), upd).then(() => { n++; }).catch(e => console.warn('Progress not moved for', sid, e.message));
  }
  return n;
}

function addCss() {
  if (document.getElementById('split-topic-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="split-topic-css">
  #split-topic .st-p { font-size: 0.9rem; line-height: 1.5; margin: 0 0 12px; color: var(--color-text); }
  #split-topic .st-rows { display: flex; flex-direction: column; gap: 8px; max-height: 46vh; overflow-y: auto; padding-right: 4px; }
  #split-topic .st-row { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: 10px; }
  #split-topic .st-from small { display: block; color: var(--color-text-muted); font-size: 0.78rem; }
  #split-topic .st-arrow { color: var(--color-text-muted); }
  #split-topic .st-name { width: 100%; }
  #split-topic .st-un { margin-top: 12px; font-size: 0.88rem; }
  #split-topic .st-un select { margin-top: 6px; width: 100%; }
  #split-topic .st-summary { margin-top: 12px; }
  #split-topic .st-count { color: var(--color-text-muted); font-size: 0.85em; }
  #split-topic .st-small { color: var(--color-danger); font-weight: 600; }
  #split-topic .st-warn { color: var(--color-danger); font-size: 0.88rem; margin: 0; }
  @media (max-width: 560px) { #split-topic .st-row { grid-template-columns: 1fr; } #split-topic .st-arrow { display: none; } }
  </style>`);
}
