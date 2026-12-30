// ============================================================
// LOBE LIMPET: Add a test
// The easy way to set revision up well. People say what's coming up and
// share the revision list; the app files it in the right place:
//   1. The test: who (parents with several students), their school year
//      if we don't know it, the test's name and dates, and its subjects.
//   2. Topics, per subject: tick topics already there, add them from the
//      revision list (Topics from a sheet, which makes properly sized
//      topics with notes and questions; Plus or the free try), or type
//      their names. Topics with the same name are reused, never doubled.
//   3. Check: a preview of where everything goes, then save.
// Everything goes in the student's year pack (school-year.js: "Sam · Year 9",
// made and given to them if needed). Saving adds one exam row per subject
// to their study plan, with the test's topics (topicIds), so their hub
// shows "Coming up" with "Revise for this test" (tests.js).
// role: 'parent' (adding for their students) or 'student' (for themselves).
// ============================================================

import { db } from './firebase-config.js?v=20261230a';
import { injectStyle as injectWizardStyle } from './topic-wizard.js?v=20261230a';
import { openSubjectBuilder } from './subject-builder.js?v=20261230a';
import { emojiFor, SUBJECTS } from './make-revision.js?v=20261230a';
import { isLanguageSubject } from './spelling.js?v=20261230a';
import { schoolYearOptions, findYearPack, ensureYearPack, setSchoolYear } from './school-year.js?v=20261230a';
import { genericTopicName } from './names.js?v=20261230a';
import { logEvent } from './log.js?v=20261230a';
import { doc, getDoc, getDocs, addDoc, updateDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const inOrder = list => list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
const fmtDay = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
// Over already (its last day is before today)
const isPast = (start, end) => { const d = end && end > start ? end : start;
  return !!d && d < new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); };
// A sensible level for new subjects from the school year
const levelFor = y => { const m = /^Year (\d+)$/.exec(y || ''); if (m) return +m[1] <= 6 ? 'Year 6' : +m[1] <= 9 ? 'KS3' : +m[1] <= 11 ? 'GCSE' : 'A level';
  if (/^P\d$/.test(y || '')) return 'Year 6'; const s = /^S(\d)$/.exec(y || ''); if (s) return +s[1] <= 3 ? 'KS3' : +s[1] === 4 ? 'National 5' : 'Higher'; return ''; };

// opts: { role, uid (who's adding), students: [{ id, name, schoolYear, groupIds, packIds, myPackId, plan }],
//         studentId, canAI, aiTrialTopics, onLocked(feature), toast, onDone(student),
//         onMarked(studentId): the test has already been, so add its marked paper instead (marked-test.js) }
export async function openAddTest({ role = 'parent', uid, students = [], studentId = '', canAI = false, aiTrialTopics = null, onLocked = () => {}, toast = () => {}, onDone = () => {}, onMarked = null }) {
  injectWizardStyle(); addCss();
  document.getElementById('at')?.remove();
  const st = { step: 1, who: studentId || (students.length === 1 ? students[0].id : ''), name: '', start: '', end: '', subjects: [], typedSubject: '',
    pack: null, subj: {}, busy: false };
  const stu = () => students.find(s => s.id === st.who) || null;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="tw-overlay" id="at" role="dialog" aria-modal="true" aria-labelledby="at-title">
      <div class="tw-box" style="max-width:640px">
        <div class="tw-head"><div><div class="tw-kicker">📝 Add a test</div><h2 id="at-title">What's coming up?</h2></div><button class="tw-x" aria-label="Close">✕</button></div>
        <ol class="tw-steps"><li data-s="1">The test</li><li data-s="2">Topics</li><li data-s="3">Check</li></ol>
        <div class="tw-body" id="at-body"></div>
        <div class="tw-foot" id="at-foot"></div>
      </div>
    </div>`);
  const box = document.getElementById('at');
  const $ = s => box.querySelector(s);
  const close = () => box.remove();
  $('.tw-x').onclick = () => { if (!st.busy) close(); };
  const msg = (t, err = false) => { const m = $('#at-msg'); if (m) { m.textContent = t; m.className = 'tw-msg' + (err ? ' err' : ''); } };
  const busy = (on, label = '') => {
    st.busy = on;
    box.querySelectorAll('#at-foot button, #at-body button').forEach(b => { b.disabled = on; });
    if (on) $('#at-body').insertAdjacentHTML('beforeend', `<div class="tw-busy" id="at-busy"><div class="spinner" style="width:22px;height:22px;border-width:2px"></div><span>${esc(label)}</span></div>`);
    else $('#at-busy')?.remove();
  };
  const render = () => {
    box.querySelectorAll('.tw-steps li').forEach(li => { const s = +li.dataset.s; li.className = s === st.step ? 'on' : s < st.step ? 'done' : ''; });
    ({ 1: step1, 2: step2, 3: step3 })[st.step]();
  };
  // Subjects already in the student's year pack (if there is one yet)
  const haveCache = {};
  async function packSubjects() {
    const s = stu(); if (!s?.schoolYear) return [];
    if (haveCache[s.id]) return haveCache[s.id];
    const p = await findYearPack({ ownerUid: uid, student: s }).catch(() => null);
    if (!p) return [];
    const list = []; (await getDocs(collection(db, `content/${p.id}/subjects`)).catch(() => null))?.forEach(d => list.push(d.data().name));
    return (haveCache[s.id] = list.filter(Boolean));
  }

  /* 1. The test */
  async function step1() {
    const s = stu();
    const first = s ? (s.name || 'them').split(' ')[0] : '';
    const have = await packSubjects();
    const subjectChips = [...new Set([...have, ...st.subjects])];
    $('#at-body').innerHTML = `
      ${role === 'parent' && students.length > 1 ? `<div class="at-field"><span class="at-label">Who's it for?</span>
        <div class="at-chips">${students.map(x => `<button class="tw-chip${st.who === x.id ? ' on' : ''}" data-who="${esc(x.id)}">${esc((x.name || 'Student').split(' ')[0])}</button>`).join('')}</div></div>` : ''}
      ${s && !s.schoolYear ? `<div class="at-field"><label class="at-label" for="at-year">${role === 'student' ? 'Which school year are you in?' : `Which school year is ${esc(first)} in?`}</label>
        <select id="at-year" class="tw-input">${schoolYearOptions()}</select>
        <p class="tw-hint" style="margin:4px 0 0">So everything for this year goes in one place, ready for the next test too.</p></div>` : ''}
      <div class="at-field"><label class="at-label" for="at-name">What's the test called?</label>
        <input id="at-name" class="tw-input" value="${esc(st.name)}" maxlength="60" placeholder="e.g. November assessments, Mock exams, Geography end of unit test"></div>
      <div class="at-two">
        <div class="at-field"><label class="at-label" for="at-start">When is it?</label><input id="at-start" type="date" class="tw-input" value="${esc(st.start)}"></div>
        <div class="at-field"><label class="at-label" for="at-end">Last day <span class="at-opt">if it runs over several days</span></label><input id="at-end" type="date" class="tw-input" value="${esc(st.end)}"></div>
      </div>
      <div class="at-past" id="at-past" hidden>That date has been. Got the marked paper back? <button type="button" class="at-link" data-marked>Add a marked test</button></div>
      <div class="at-field"><span class="at-label">Which subjects?</span>
        ${subjectChips.length ? `<div class="at-chips">${subjectChips.map(n => `<button class="tw-chip${st.subjects.some(x => norm(x) === norm(n)) ? ' on' : ''}" data-subj="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
        <div class="at-add"><input id="at-subj" class="tw-input" list="at-subjects" placeholder="${subjectChips.length ? 'Another subject' : 'e.g. Geography'}" maxlength="60" autocomplete="off">
          <datalist id="at-subjects">${SUBJECTS.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
          <button class="btn btn-secondary" data-add-subj>Add</button></div></div>
      <div class="tw-msg" id="at-msg"></div>`;
    box.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { read1(); st.who = b.dataset.who; st.subjects = []; step1(); });
    box.querySelectorAll('[data-subj]').forEach(b => b.onclick = () => {
      read1(); const n = b.dataset.subj;
      st.subjects = st.subjects.some(x => norm(x) === norm(n)) ? st.subjects.filter(x => norm(x) !== norm(n)) : [...st.subjects, n];
      step1();
    });
    // A date that's been: the marked paper has a shorter way in
    const pastHint = () => { $('#at-past').hidden = !onMarked || !isPast($('#at-start').value, $('#at-end').value); };
    $('#at-start').addEventListener('input', pastHint); $('#at-end').addEventListener('input', pastHint); pastHint();
    $('[data-marked]').onclick = () => { read1(); close(); onMarked(st.who); };
    const addSubj = () => {
      read1(); const v = ($('#at-subj').value || '').trim(); if (!v) return;
      const known = SUBJECTS.find(x => norm(x) === norm(v)) || subjectChips.find(x => norm(x) === norm(v));
      const n = known || v.replace(/^./, c => c.toUpperCase());
      if (!st.subjects.some(x => norm(x) === norm(n))) st.subjects.push(n);
      step1(); setTimeout(() => $('#at-subj')?.focus(), 30);
    };
    $('[data-add-subj]').onclick = addSubj;
    $('#at-subj').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addSubj(); } };
    $('#at-foot').innerHTML = `<button class="btn btn-secondary" data-go="close">Cancel</button><button class="btn btn-primary" data-go="next">Next: topics →</button>`;
    $('[data-go="close"]').onclick = close;
    $('[data-go="next"]').onclick = next1;
  }
  function read1() {
    st.name = ($('#at-name')?.value || '').trim();
    st.start = $('#at-start')?.value || ''; st.end = $('#at-end')?.value || '';
    const y = $('#at-year')?.value; if (y && stu()) st.year = y;
  }
  async function next1() {
    read1();
    const typed = ($('#at-subj')?.value || '').trim();
    if (typed && !st.subjects.some(x => norm(x) === norm(typed))) st.subjects.push(SUBJECTS.find(x => norm(x) === norm(typed)) || typed);
    const s = stu();
    if (!s) return msg('Choose who the test is for.', true);
    if (!s.schoolYear && !st.year) return msg(role === 'student' ? 'Choose your school year.' : 'Choose their school year.', true);
    if (!st.name) return msg('Give the test a name.', true);
    if (!st.start) return msg('Add the date of the test (or its first day).', true);
    if (st.end && st.end < st.start) return msg('The last day is before the first.', true);
    if (!st.subjects.length) return msg('Add at least one subject.', true);
    busy(true, 'Getting things ready…');
    try {
      if (!s.schoolYear) { await setSchoolYear(s.id, st.year); s.schoolYear = st.year; }
      st.pack = await ensureYearPack({ ownerUid: uid, role, student: s });
      // Each subject: find it in the year pack (or make it), and its topics
      const subs = []; (await getDocs(collection(db, `content/${st.pack.id}/subjects`)).catch(() => null))?.forEach(d => subs.push({ id: d.id, ...d.data() }));
      for (const n of st.subjects) {
        if (st.subj[n]?.id) continue;
        let sub = subs.find(x => norm(x.name) === norm(n));
        if (!sub) {
          const data = { name: n, emoji: emojiFor(n), resources: [], examBoard: '', level: levelFor(s.schoolYear), spelling: isLanguageSubject(n) ? 'strict' : 'relaxed', order: subs.length, createdAt: serverTimestamp() };
          const ref = await addDoc(collection(db, `content/${st.pack.id}/subjects`), data);
          sub = { id: ref.id, ...data }; subs.push(sub);
          logEvent('content.subject', { target: `${st.pack.name} › ${n}`, detail: 'Created (add a test)' });
        }
        st.subj[n] = { id: sub.id, data: sub, topics: [], ticked: new Set(), date: '' };
        await loadTopics(n);
      }
    } catch (e) { busy(false); return msg('Could not set that up: ' + e.message, true); }
    busy(false);
    st.step = 2; render();
  }
  async function loadTopics(n) {
    const x = st.subj[n];
    const list = []; (await getDocs(collection(db, `content/${st.pack.id}/subjects/${x.id}/topics`)).catch(() => null))?.forEach(d => { if (!d.data().cardSet) list.push({ id: d.id, ...d.data() }); });
    const before = new Set(x.topics.map(t => t.id));
    x.topics = inOrder(list);
    return x.topics.filter(t => !before.has(t.id));
  }

  /* 2. Topics, per subject */
  function step2() {
    const s = stu(), first = (s.name || '').split(' ')[0];
    $('#at-title').textContent = `Topics in ${st.name}`;
    $('#at-body').innerHTML = `<p class="tw-hint">${role === 'student' ? 'Tick' : `Tick what ${esc(first)} needs to revise`} for each subject. Got the revision list? Add the topics from it: they're made with notes and quiz questions, ready to revise.</p>
      ${st.subjects.map((n, i) => { const x = st.subj[n]; return `<div class="at-subj" data-i="${i}">
        <div class="at-subj-head"><strong>${esc(x.data.emoji || '📚')} ${esc(n)}</strong>
          ${st.end && st.end !== st.start ? `<label class="at-date">Paper on <input type="date" data-date="${i}" value="${esc(x.date || '')}" min="${esc(st.start)}" max="${esc(st.end)}"></label>` : ''}</div>
        ${x.topics.length ? `<div class="at-chips">${x.topics.map(t => `<label class="tw-chip${x.ticked.has(t.id) ? ' on' : ''}"><input type="checkbox" data-t="${i}" value="${esc(t.id)}"${x.ticked.has(t.id) ? ' checked' : ''}> ${esc(t.name)}</label>`).join('')}</div>`
          : `<p class="at-none">No topics yet. Add them from the revision list, or type them.</p>`}
        <div class="at-actions">
          <button class="btn btn-primary" data-sheet="${i}">📷 Add from the revision list${canAI ? '' : ' <span class="at-plus">✨ Plus</span>'}</button>
          <button class="btn btn-secondary" data-type="${i}">✏️ Type topic names</button></div>
        <div class="at-type" data-typebox="${i}" hidden>
          <textarea class="tw-text" style="min-height:90px" placeholder="One per line, e.g.\nRivers\nCoasts" data-typed="${i}"></textarea>
          <div class="at-type-foot"><span class="at-warn" data-warn="${i}"></span><button class="btn btn-primary" data-maketyped="${i}">Add these topics</button></div></div>
      </div>`; }).join('')}
      <div class="tw-msg" id="at-msg"></div>`;
    box.querySelectorAll('input[data-t]').forEach(c => c.onchange = () => {
      const x = st.subj[st.subjects[+c.dataset.t]];
      if (c.checked) x.ticked.add(c.value); else x.ticked.delete(c.value);
      c.closest('.tw-chip').classList.toggle('on', c.checked);
    });
    box.querySelectorAll('input[data-date]').forEach(d => d.onchange = () => { st.subj[st.subjects[+d.dataset.date]].date = d.value; });
    box.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { const t = box.querySelector(`[data-typebox="${b.dataset.type}"]`); t.hidden = !t.hidden; if (!t.hidden) t.querySelector('textarea').focus(); });
    box.querySelectorAll('textarea[data-typed]').forEach(t => t.oninput = () => {
      const bad = t.value.split('\n').map(x => x.trim()).filter(x => x && genericTopicName(x));
      box.querySelector(`[data-warn="${t.dataset.typed}"]`).textContent = bad.length ? `“${bad[0]}” doesn't say what it covers. A name like “Rivers” works better.` : '';
    });
    box.querySelectorAll('[data-maketyped]').forEach(b => b.onclick = () => makeTyped(+b.dataset.maketyped));
    box.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => fromSheet(+b.dataset.sheet));
    $('#at-foot').innerHTML = `<button class="btn btn-secondary" data-go="back">← Back</button><button class="btn btn-primary" data-go="next">Next: check →</button>`;
    $('[data-go="back"]').onclick = () => { st.step = 1; $('#at-title').textContent = "What's coming up?"; render(); };
    $('[data-go="next"]').onclick = () => { st.step = 3; render(); };
  }
  async function makeTyped(i) {
    const n = st.subjects[i], x = st.subj[n];
    const names = (box.querySelector(`[data-typed="${i}"]`).value || '').split('\n').map(v => v.replace(/^[\s•\-*\d.)]+/, '').trim()).filter(Boolean)
      .filter((v, k, all) => all.findIndex(w => norm(w) === norm(v)) === k).slice(0, 40);
    if (!names.length) return msg('Type at least one topic.', true);
    busy(true, 'Adding the topics…');
    try {
      let order = x.topics.length;
      for (const name of names) {
        const same = x.topics.find(t => norm(t.name) === norm(name));
        if (same) { x.ticked.add(same.id); continue; }   // reuse, never double up
        const ref = await addDoc(collection(db, `content/${st.pack.id}/subjects/${x.id}/topics`), { name, keyPoints: [], videos: [], order: order++, createdAt: serverTimestamp() });
        x.topics.push({ id: ref.id, name }); x.ticked.add(ref.id);
      }
      logEvent('content.topic', { target: `${st.pack.name} › ${n}`, detail: `${names.length} topics typed (add a test)` });
    } catch (e) { busy(false); return msg('Could not add them: ' + e.message, true); }
    busy(false); step2();
  }
  function fromSheet(i) {
    if (!canAI) { onLocked('Making topics from a revision list'); return; }
    const n = st.subjects[i], x = st.subj[n];
    box.style.display = 'none';
    let came = false;
    const back = async () => {
      if (came) return; came = true;
      const fresh = await loadTopics(n).catch(() => []);
      fresh.forEach(t => x.ticked.add(t.id));   // what the sheet made is what the test covers
      box.style.display = ''; step2();
      if (fresh.length) toast(`${fresh.length} topic${fresh.length === 1 ? '' : 's'} added to ${n}`, 'success');
    };
    openSubjectBuilder({
      pack: { id: st.pack.id, name: st.pack.name }, subject: { ...x.data, id: x.id, name: n }, mode: 'sheet',
      trialTopics: aiTrialTopics, onBack: back, onClose: back, onOpenTopic: () => back(),
    });
  }

  /* 3. Check and save */
  function step3() {
    const s = stu(), first = (s.name || '').split(' ')[0];
    $('#at-title').textContent = 'Check and save';
    const when = st.end && st.end !== st.start ? `${fmtDay(st.start)} to ${fmtDay(st.end)}` : fmtDay(st.start);
    $('#at-body').innerHTML = `<div class="at-check">
      <p><strong>${esc(st.name)}</strong> · ${esc(when)}</p>
      <ul>${st.subjects.map(n => { const x = st.subj[n]; const t = x.topics.filter(t => x.ticked.has(t.id));
        return `<li><strong>${esc(n)}</strong>${x.date ? ` (${esc(fmtDay(x.date))})` : ''}: ${t.length ? t.map(t => esc(t.name)).join(', ') : '<em>the whole subject</em>'}</li>`; }).join('')}</ul>
      <p class="tw-hint">Everything is in <strong>${esc(st.pack.name)}</strong>${role === 'student' ? ', on your Home page' : `, on ${esc(first)}'s Home page`}. The test goes in ${role === 'student' ? 'your' : 'their'} study plan, and ${role === 'student' ? 'your' : 'their'} ${isPast(st.start, st.end) ? `Tests tab keeps it under <strong>Past exams</strong>, where you can add the marked paper.` : `Home page shows it under <strong>Coming up</strong> with <strong>Revise for this test</strong>.`}</p>
      ${st.subjects.some(n => !st.subj[n].topics.length) ? `<p class="at-warn">${st.subjects.filter(n => !st.subj[n].topics.length).map(esc).join(', ')} ${st.subjects.filter(n => !st.subj[n].topics.length).length === 1 ? 'has' : 'have'} no topics yet, so there's nothing to revise there until you add some.</p>` : ''}
    </div><div class="tw-msg" id="at-msg"></div>`;
    $('#at-foot').innerHTML = `<button class="btn btn-secondary" data-go="back">← Back</button><button class="btn btn-primary" data-go="save">Save the test</button>`;
    $('[data-go="back"]').onclick = () => { st.step = 2; render(); };
    $('[data-go="save"]').onclick = save;
  }
  async function save() {
    const s = stu();
    busy(true, 'Saving…');
    try {
      const snap = await getDoc(doc(db, 'users', s.id));
      const plan0 = snap.data()?.plan;
      const plan = plan0 && typeof plan0 === 'object' ? { ...plan0 } : { mode: 'auto', exams: [] };
      plan.exams = Array.isArray(plan.exams) ? plan.exams.slice() : [];
      const stamp = Date.now().toString(36);
      st.subjects.forEach((n, i) => {
        const x = st.subj[n];
        const ticked = x.topics.filter(t => x.ticked.has(t.id)).map(t => t.id);
        const day = x.date || st.start;
        plan.exams.push({ id: `e${stamp}${i}`, name: st.name, start: day, end: x.date ? null : (st.end && st.end > st.start ? st.end : null),
          packId: null, subjectId: x.id, subjectPackId: st.pack.id, topicIds: ticked.length ? ticked : null, test: stamp });
      });
      await updateDoc(doc(db, 'users', s.id), { plan });
      s.plan = plan;
      logEvent('plan.change', { target: s.name || '', targetId: s.id, detail: `Added a test: ${st.name} (${st.subjects.join(', ')})` });
    } catch (e) { busy(false); return msg('Could not save: ' + e.message, true); }
    busy(false); close();
    toast(`${st.name} added. ${role === 'student' ? 'Your' : `${(s.name || '').split(' ')[0]}'s`} ${isPast(st.start, st.end) ? 'Tests tab keeps it under Past exams.' : 'Home page shows it under Coming up.'}`, 'success');
    onDone(s);
  }

  render();
}

function addCss() {
  if (document.getElementById('at-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="at-css">
  #at .at-field { margin-bottom: 14px; display: flex; flex-direction: column; gap: 6px; }
  #at .at-label { font-family: var(--font-ui); font-weight: 700; font-size: 0.9rem; }
  #at .at-opt { font-weight: 400; color: var(--color-text-muted); font-size: 0.8rem; }
  #at .at-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  #at .at-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  #at .at-chips .tw-chip input { position: absolute; opacity: 0; pointer-events: none; }
  #at .at-add { display: flex; gap: 8px; margin-top: 6px; }
  #at .at-add input { flex: 1; }
  #at .at-subj { border: 1px solid var(--color-border); border-radius: 14px; padding: 12px 14px; margin-bottom: 10px; }
  #at .at-subj-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
  #at .at-date { font-size: 0.8rem; color: var(--color-text-muted); display: flex; align-items: center; gap: 6px; }
  #at .at-date input { padding: 4px 6px; font-size: 0.85rem; }
  #at .at-none { font-size: 0.85rem; color: var(--color-text-muted); margin: 0 0 8px; }
  #at .at-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  #at .at-actions .btn { font-size: 0.85rem; padding: 8px 12px; }
  #at .at-plus { font-size: 0.72rem; background: rgba(255,255,255,.25); border-radius: 999px; padding: 1px 7px; margin-left: 4px; }
  #at .at-type { margin-top: 10px; }
  #at .at-type-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 6px; }
  #at .at-past { font-size: 0.86rem; margin: -4px 0 14px; padding: 9px 12px; border-radius: 10px; background: var(--color-surface-2); }
  #at .at-past[hidden] { display: none; }
  #at .at-link { background: none; border: none; padding: 0; font: inherit; font-weight: 700; color: var(--color-primary); text-decoration: underline; cursor: pointer; }
  #at .at-warn { font-size: 0.8rem; color: #b26a00; }
  #at .at-check ul { margin: 6px 0 12px; padding-left: 18px; line-height: 1.6; font-size: 0.92rem; }
  @media (max-width: 560px) { #at .at-two { grid-template-columns: 1fr; } }
  </style>`);
}
