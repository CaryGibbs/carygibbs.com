// ============================================================
// LOBE LIMPET: "Make revision" (My packs, parents and teachers)
// Replaces the bare "New pack" box. One guided dialog:
//   1. Who's it for, and which subject (level and board optional).
//      The pack is chosen for them: the student's own pack if there is
//      one, otherwise a new "Jacob's revision". They can change it.
//   2. How to fill the subject:
//      - a ready-made Lobe Limpet pack, when one matches (given as is)
//      - none matches: "Ask us to make it" (a subject request, as in Your
//        subjects; Admin → Subject requests), as well as making their own
//      - from a sheet (photo, file or paste)           → subject-builder 'sheet'
//      - Build it for me: no sheet, just the subject   → subject-builder 'ai'
//        (or the topics they type)
//      - type the topic names myself (free, no AI)
// The pack and subject are only made once they pick 2, and the pack is
// given to the student straight away, so nothing is left unassigned.
// Students (role 'student') make packs for themselves: no "Who's it for?",
// a new pack goes straight into their own hub (addOwnPackToStudent), a
// ready-made pack is added to their packs, and they can have up to
// OWN_PACK_LIMIT packs of their own. skipPackIds: packs not to offer
// (a student's flashcard pack).
// ============================================================

import { db } from './firebase-config.js?v=20261210j';
import { listPacks, ownPackFields, addOwnPackToStudent, flatPackIds, OWN_PACK_LIMIT } from './packs.js?v=20261210j';
import { packMeta } from './pack-picker.js?v=20261210j';
import { givePackToChild, givePackToClass } from './first-steps.js?v=20261210j';
import { isLanguageSubject } from './spelling.js?v=20261210j';
import { yearPackName } from './school-year.js?v=20261210j';
import { packNameHint, topicNameHint } from './names.js?v=20261210j';
import { logEvent } from './log.js?v=20261210j';
import { requestSubject, withRequestedSubject, normSubject } from './subject-setup.js?v=20261210j';
import { injectStyle as injectWizardStyle } from './topic-wizard.js?v=20261210j';
import {
  doc, getDoc, getDocs, addDoc, updateDoc, collection, query, where, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const NEW = '__new';
export const LEVELS = ['Year 6', 'KS3', 'GCSE', 'AS level', 'A level', 'National 5', 'Higher', 'University', 'Professional', 'Driving', 'Other'];
const LEVEL_LABEL = { 'Year 6': 'Year 6 (SATs)', KS3: 'KS3 (Years 7 to 9)', Professional: 'Professional qualification', Driving: 'Driving test' };
export const BOARDS = ['AQA', 'Pearson Edexcel', 'OCR', 'WJEC Eduqas', 'WJEC', 'CCEA', 'SQA', 'DVSA', 'Other'];
export const SUBJECTS = ['Biology', 'Chemistry', 'Physics', 'Combined Science', 'Science', 'Maths', 'English Language', 'English Literature', 'History', 'Geography',
  'Religious Studies', 'French', 'Spanish', 'German', 'Computer Science', 'Economics', 'Business', 'Psychology', 'Sociology', 'Media Studies',
  'Design and Technology', 'Food Preparation and Nutrition', 'Physical Education', 'Music', 'Drama', 'Art and Design', 'Citizenship', 'Latin', 'Classical Civilisation'];
// Year 6: the SATs subjects first (England's KS2 tests), then the rest of the curriculum
export const Y6_SUBJECTS = ['Maths', 'Reading', 'Grammar, punctuation and spelling', 'English', 'Science', 'History', 'Geography', 'French', 'Spanish', 'Computing', 'Religious Education'];
const subjectsFor = level => level === 'Year 6' ? Y6_SUBJECTS : SUBJECTS;
// Levels with no exam board to choose: Year 6 SATs are the same national tests (STA) for every school in England
const noBoard = level => level === 'Year 6';
const EMOJI = [[/bio/, '🧬'], [/chem/, '⚗️'], [/phys(?!ical ed)/, '🧲'], [/science/, '🔬'], [/math|stat/, '📐'], [/english|literature|language$/, '📖'],
  [/hist/, '🏛️'], [/geog/, '🌍'], [/relig|rs\b|re\b|philos|ethic/, '🕊️'], [/french|spanish|german|italian|latin|mandarin|welsh/, '🗣️'],
  [/computer|computing|ict/, '💻'], [/econ|business|account/, '📈'], [/psych|socio/, '🧠'], [/media|film/, '🎬'], [/music/, '🎵'], [/drama/, '🎭'],
  [/art|design/, '🎨'], [/food|nutrition/, '🍎'], [/pe\b|physical ed|sport/, '⚽']];
// Make revision's levels and boards in the shape subject requests use
const REQ_LEVEL = { 'Year 6': 'Year 6', KS3: 'KS3', GCSE: 'GCSE', 'AS level': 'A level', 'A level': 'A level', 'National 5': 'National 5', Higher: 'Higher' };
const REQ_BOARD = { 'Pearson Edexcel': 'Edexcel', 'WJEC Eduqas': 'Eduqas', Other: '' };
export const requestPick = ({ subject, level, board }) => ({
  level: REQ_LEVEL[level] || 'Other',
  subject: REQ_LEVEL[level] || !level || level === 'Other' ? subject : `${subject} (${LEVEL_LABEL[level] || level})`,
  board: (['Year 6', 'KS3'].includes(REQ_LEVEL[level]) ? '' : REQ_BOARD[board] ?? board) || '',
});
export const emojiFor = name => (EMOJI.find(([re]) => re.test(norm(name))) || [0, '📚'])[1];

// Ready-made Lobe Limpet packs for this subject (and level and board, when given)
export function matchingPacks(packs, { name, level, board }) {
  const n = norm(name);
  if (!n) return [];
  const sameBoard = (a, b) => { const x = norm(a).replace(/^pearson /, '').replace(/^wjec eduqas$/, 'eduqas'), y = norm(b).replace(/^pearson /, '').replace(/^wjec eduqas$/, 'eduqas'); return x === y; };
  return packs.filter(p => p.official && !/demo/i.test(p.name || '')).map(p => ({ p, m: packMeta(p) }))
    .filter(({ m }) => m.subject && (norm(m.subject) === n || (n.length > 3 && norm(m.subject).startsWith(n)) || y6Fits(m, name, level)))
    .filter(({ m }) => !level || level === 'Other' || !m.level || norm(m.level) === norm(level))
    .filter(({ m }) => !board || board === 'Other' || !m.board || sameBoard(m.board, board))
    .slice(0, level === 'Year 6' ? 3 : 2).map(({ p }) => p);
}

// Year 6: "English" finds both the Reading and the Grammar, punctuation and spelling packs;
// "SPaG", "GPS", "spelling" or "grammar" find the GPS pack (names as subject-setup.js reads them)
function y6Fits(m, name, level) {
  if (level !== 'Year 6' || m.level !== 'Year 6') return false;
  const a = normSubject(m.subject), b = normSubject(name);
  if (!a || !b) return false;
  if (a === b) return true;
  if (b === 'english') return a === 'reading' || a === 'grammar punctuation and spelling';
  if (/^(spelling|grammar|punctuation|grammar and punctuation|spag|gps)$/.test(b)) return a === 'grammar punctuation and spelling';
  return false;
}

// presetWho: a student (parent) or class (teacher) id to choose for them, e.g. from
// "Make your own pack" in Manage student; ignored if it isn't one of theirs.
// opts: { role: 'parent'|'teacher', uid, presetWho, canAI, onLocked(feature), presetPack: {id, name} | null,
//         toast(msg, kind), openBuilder({ pack, subject, mode, prepare, onBack, onClose }), openSubject(pack, subject), onChanged() }
// From a sheet / Build it for me: this dialog is hidden while the builder is open, its Back comes
// back here, and the pack and subject are only made (prepare) when topics start being made.
export async function openMakeRevision({ role, uid, presetWho = '', skipPackIds = [], canAI = false, onLocked = () => {}, presetPack = null, toast = () => {}, openBuilder, openSubject, onChanged = () => {} }) {
  injectWizardStyle(); injectStyle();
  document.getElementById('mr')?.remove();
  const isParent = role === 'parent';
  const isStudent = role === 'student';
  const st = { step: 1, who: '', subject: '', level: '', board: '', pack: presetPack ? presetPack.id : '', packName: '', packTouched: false, typed: '', busy: false };

  // Who it could be for, and my own packs
  const [people, mine, all] = await Promise.all([
    (async () => {
      if (isStudent) {
        // Just me: my own record, for the packs I have already
        const s = await getDoc(doc(db, 'users', uid)).catch(() => null);
        const me = s?.data() || {};
        return [{ id: uid, label: 'you', full: 'You', self: true, rec: me, groupIds: me.groupIds || (me.groupId ? [me.groupId] : []) }];
      }
      if (isParent) {
        const snap = await getDocs(collection(db, 'users', uid, 'children')).catch(() => null);
        const kids = []; snap?.forEach(d => kids.push({ id: d.id, ...d.data() }));
        return Promise.all(kids.map(k => getDoc(doc(db, 'users', k.id)).then(s => ({ ...k, ...(s.data() || {}) })).catch(() => k)))
          .then(list => list.map(k => ({ id: k.id, label: (k.name || 'Student').split(' ')[0], full: k.name || 'Student', schoolYear: k.schoolYear || '', groupIds: k.groupIds || (k.groupId ? [k.groupId] : []) })));
      }
      const snap = await getDocs(collection(db, 'users', uid, 'classes')).catch(() => null);
      const list = []; snap?.forEach(d => list.push({ id: d.id, ...d.data() }));
      return list.map(c => ({ id: c.id, label: c.name || 'Class', full: c.name || 'Class', groupIds: c.packIds || [], cls: c }));
    })(),
    (async () => {
      const list = [];
      (await getDocs(query(collection(db, 'content'), where('ownerUid', '==', uid))).catch(() => null))
        ?.forEach(d => { if (d.data().visibility !== 'library' && !d.data().binned && !d.data().binFor && !skipPackIds.includes(d.id)) list.push({ id: d.id, ...d.data() }); });
      const t = x => x?.toMillis?.() || 0;
      return list.sort((a, b) => t(a.createdAt) - t(b.createdAt));
    })(),
    listPacks(uid).catch(() => []),
  ]);
  if ((!presetPack || isStudent) && people.length === 1) st.who = people[0].id;
  if (!presetPack && !isStudent && presetWho && people.some(p => p.id === presetWho)) st.who = presetWho;
  const person = () => people.find(p => p.id === st.who) || null;
  // The pack it goes in: the student's own pack from me, else a new one named for them
  const defaultPack = () => {
    const p = person();
    // Their pack for this school year first, then any pack of mine they have
    const theirs = p && (mine.find(x => x.yearFor === p.id && (!p.schoolYear || x.schoolYear === p.schoolYear)) || mine.find(x => (p.groupIds || []).includes(x.id)));
    if (theirs) return { id: theirs.id, name: '' };
    if (p && p.schoolYear && isParent) return { id: NEW, name: yearPackName(p.full, p.schoolYear) };
    if (isStudent) return mine.length ? { id: mine[0].id, name: '' } : { id: NEW, name: 'My revision' };
    if (!p && mine.length === 1) return { id: mine[0].id, name: '' };
    return { id: NEW, name: p ? (isParent ? `${p.label}'s revision` : `${p.label} revision`) : (isParent ? 'Our revision' : 'Class revision') };
  };
  const pickDefault = () => { if (st.packTouched || presetPack) return; const d = defaultPack(); st.pack = d.id; st.packName = d.name; };
  pickDefault();

  document.body.insertAdjacentHTML('beforeend', `
    <div class="tw-overlay" id="mr" role="dialog" aria-modal="true" aria-labelledby="mr-title">
      <div class="tw-box" style="max-width:640px">
        <div class="tw-head">
          <div><div class="tw-kicker">${presetPack ? esc(presetPack.name) : 'Make revision'}</div><h2 id="mr-title">${presetPack ? 'Add a subject' : 'What would you like to revise?'}</h2></div>
          <button class="tw-x" aria-label="Close">✕</button>
        </div>
        <div class="tw-body" id="mr-body"></div>
        <div class="tw-foot" id="mr-foot"></div>
      </div>
    </div>`);
  const box = document.getElementById('mr');
  const $ = sel => box.querySelector(sel);
  const close = () => box.remove();
  $('.tw-x').onclick = () => { if (!st.busy) close(); };
  const msg = (t, err = false) => { const m = $('#mr-msg'); if (m) { m.textContent = t; m.className = 'tw-msg' + (err ? ' err' : ''); } };
  const busy = (on, label = '') => {
    st.busy = on;
    box.querySelectorAll('#mr-foot button, #mr-body button').forEach(b => { b.disabled = on; });
    if (on) $('#mr-body').insertAdjacentHTML('beforeend', `<div class="tw-busy" id="mr-busy"><div class="spinner" style="width:22px;height:22px;border-width:2px"></div><span>${esc(label)}</span></div>`);
    else $('#mr-busy')?.remove();
  };
  const render = () => (st.step === 1 ? step1 : step2)();

  /* 1: who, what subject, which pack */
  function step1() {
    const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(label)}</option>`;
    const whoWord = isParent ? 'student' : 'class';
    $('#mr-body').innerHTML = `
      ${presetPack || isStudent ? '' : `<div class="mr-field"><span class="mr-label">Who's it for?</span>
        <div class="mr-chips">${people.map(p => `<button class="tw-chip${st.who === p.id ? ' on' : ''}" data-who="${esc(p.id)}">${esc(isParent ? p.label : p.full)}</button>`).join('')}
          <button class="tw-chip${!st.who ? ' on' : ''}" data-who="">${people.length ? 'Decide later' : `No ${whoWord} yet`}</button></div>
        ${!people.length ? `<p class="tw-hint" style="margin:6px 0 0">You can give it to a ${whoWord} once you've added one in ${isParent ? 'My students' : 'My classes'}.</p>` : ''}</div>`}
      <div class="mr-field"><label class="mr-label" for="mr-subj">Subject</label>
        <input id="mr-subj" class="tw-input" list="mr-subjects" value="${esc(st.subject)}" placeholder="e.g. Biology, History, French" autocomplete="off" maxlength="60">
        <datalist id="mr-subjects">${subjectsFor(st.level).map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
      <div class="mr-two">
        <div class="mr-field"><label class="mr-label" for="mr-level">Level <span class="mr-opt">optional</span></label>
          <select id="mr-level" class="tw-input">${opt('', 'Not sure')}${LEVELS.map(l => opt(l, LEVEL_LABEL[l] || l, st.level === l)).join('')}</select></div>
        <div class="mr-field" id="mr-boardf" ${noBoard(st.level) ? 'hidden' : ''}><label class="mr-label" for="mr-board">Exam board <span class="mr-opt">optional</span></label>
          <select id="mr-board" class="tw-input">${opt('', 'Not sure')}${BOARDS.map(b => opt(b, b, st.board === b)).join('')}</select></div>
        <p class="tw-hint" id="mr-y6" style="align-self:end;margin:0 0 14px" ${noBoard(st.level) ? '' : 'hidden'}>No exam board needed: SATs are the same tests for every school in England.</p>
      </div>
      <p class="tw-hint" style="margin:-4px 0 12px">Level and board help us match ${isStudent ? 'your' : 'their'} course, and find a ready-made pack if we have one.</p>
      ${presetPack ? '' : `<div class="mr-field mr-pack"><label class="mr-label" for="mr-pack">Goes in</label>
        <select id="mr-pack" class="tw-input">${mine.map(p => opt(p.id, p.name || 'Untitled pack', st.pack === p.id)).join('')}${opt(NEW, '＋ A new pack', st.pack === NEW)}</select>
        <input id="mr-pack-new" class="tw-input" value="${esc(st.packName)}" placeholder="Name for the pack, e.g. ${isStudent ? 'Year 9' : 'Sam · Year 9'}" maxlength="60" ${st.pack === NEW ? '' : 'hidden'}>
        <p class="tw-hint mr-packhint" id="mr-packhint" style="margin:4px 0 0;color:#b26a00">${esc(packNameHint(st.pack === NEW ? st.packName : ''))}</p>
        <p class="tw-hint" style="margin:4px 0 0">${isStudent ? 'A pack holds your subjects for one set of exams. It goes straight into your hub.' : `A pack holds all the subjects for one ${isParent ? 'student' : 'class'} or set of exams.`}</p></div>`}
      <div class="tw-msg" id="mr-msg"></div>`;
    box.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { readStep1(); st.who = b.dataset.who; pickDefault(); step1(); });
    $('#mr-pack')?.addEventListener('change', e => { st.packTouched = true; st.pack = e.target.value; $('#mr-pack-new').hidden = st.pack !== NEW; if (st.pack === NEW) $('#mr-pack-new').focus(); $('#mr-packhint').textContent = packNameHint(st.pack === NEW ? $('#mr-pack-new').value : ''); });
    $('#mr-pack-new')?.addEventListener('input', e => { $('#mr-packhint').textContent = packNameHint(e.target.value); });
    $('#mr-subj').onkeydown = e => { if (e.key === 'Enter') next(); };
    // Year 6: no board to pick, and the SATs subjects suggested first
    $('#mr-level').addEventListener('change', e => {
      const lv = e.target.value, nb = noBoard(lv);
      $('#mr-boardf').hidden = nb; $('#mr-y6').hidden = !nb;
      if (nb) $('#mr-board').value = '';
      $('#mr-subjects').innerHTML = subjectsFor(lv).map(s => `<option value="${esc(s)}">`).join('');
    });
    $('#mr-foot').innerHTML = `<button class="btn btn-secondary" data-go="close">Cancel</button><button class="btn btn-primary" data-go="next">Next →</button>`;
    $('[data-go="close"]').onclick = close;
    $('[data-go="next"]').onclick = next;
    if (!st.subject) setTimeout(() => $('#mr-subj')?.focus(), 30);
  }
  function readStep1() {
    st.subject = ($('#mr-subj')?.value || '').trim();
    st.level = $('#mr-level')?.value || '';
    st.board = noBoard(st.level) ? '' : $('#mr-board')?.value || '';
    if ($('#mr-pack')) { st.pack = $('#mr-pack').value; st.packName = ($('#mr-pack-new').value || '').trim(); }
  }
  function next() {
    readStep1();
    // "biology" → "Biology" (the usual name, or capitals if typed all in lower case)
    const known = [...subjectsFor(st.level), ...SUBJECTS].find(x => norm(x) === norm(st.subject));
    if (known) st.subject = known;
    else if (st.subject === st.subject.toLowerCase()) st.subject = st.subject.replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(And|Of|The)\b/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());
    if (!st.subject) { msg('Add the subject.', true); $('#mr-subj').focus(); return; }
    if (st.pack === NEW && !st.packName) { msg('Give the new pack a name.', true); return; }
    st.step = 2; render();
  }

  /* 2: how to fill it */
  function step2() {
    const p = person();
    const ready = p ? matchingPacks(all, { name: st.subject, level: st.level, board: st.board }) : [];
    const plusTag = canAI ? '' : ' <span class="mr-plus">✨ Plus</span>';
    const course = [st.level, st.board].filter(Boolean).join(' ');
    $('#mr-title').textContent = `How do you want to make ${st.subject}?`;
    $('#mr-body').innerHTML = `
      ${ready.map(r => {
        const has = (p.groupIds || []).includes(r.id);
        return `<div class="mr-ready">
          <div><strong>⭐ We have a ready-made pack: ${esc(r.name)}</strong>
          <small>${esc(r.description || 'Notes and quiz questions for every topic.')}</small></div>
          ${has ? `<span class="mr-has">${p.self ? 'You have it' : `${esc(p.label)} has it`}</span>` : `<button class="btn btn-primary" data-ready="${esc(r.id)}">${p.self ? 'Add it to my packs' : `Give it to ${esc(p.label)}`}</button>`}
        </div>`; }).join('')}
      ${!ready.length && !st.asked ? `<div class="mr-ready mr-ask">
          <div><strong>📮 Ask us to make a Lobe Limpet pack for ${esc(course ? `${course} ${st.subject}` : st.subject)}</strong>
          <small>${st.level ? `We make ready-made packs for whole courses, with notes and questions for every topic. Requests help us decide what to make next${p && !p.self && isParent ? `, and ${esc(p.label)}'s hub will say when it's ready` : p?.self ? `, and your hub will say when it's ready` : ''}.` : 'Choose the level (← Back) so we know which course to make.'}</small></div>
          ${st.level ? `<button class="btn btn-primary" data-ask>Request it</button>` : ''}
        </div>` : ''}
      ${st.asked ? `<div class="mr-ready mr-ask"><div><strong>✓ Requested: ${esc(course ? `${course} ${st.subject}` : st.subject)}</strong>
          <small>Thanks. You can also make your own topics now, for homework or a test coming up.</small></div></div>` : ''}
      ${ready.length ? `<p class="tw-or">Or make your own</p>` : `<p class="tw-or">${st.asked ? 'Make your own in the meantime' : 'Or make your own now'}</p>`}
      <div class="mr-ways">
        <button class="tw-choice mr-way" data-way="sheet"><span class="tw-ic">📷</span><strong>From a sheet${plusTag}</strong>
          <small>A revision list, worksheet, test topics or class notes. Take a photo or upload it, and we split it into topics with notes and questions from exactly that.</small></button>
        <button class="tw-choice mr-way" data-way="ai"><span class="tw-ic">✨</span><strong>Build it for me${plusTag}</strong>
          <small>No sheet needed. From ${esc(course ? `${course} ${st.subject}` : st.subject)}, or the topics you type in. Topics, notes and questions made for you.</small></button>
        <button class="tw-choice mr-way" data-way="type"><span class="tw-ic">✏️</span><strong>Type the topics myself</strong>
          <small>Just the topic names for now. Add notes and questions to each one later, made for you or by hand.</small></button>
      </div>
      <div id="mr-type" ${st.way === 'type' ? '' : 'hidden'}>
        <label class="tw-label">Topics, one per line
          <textarea id="mr-typed" class="tw-text" style="min-height:120px" placeholder="e.g.\nCells\nOrganisation\nInfection and response">${esc(st.typed)}</textarea></label>
        <p class="tw-hint" id="mr-typedhint" style="margin:4px 0 0;color:#b26a00"></p>
      </div>
      <div class="tw-msg" id="mr-msg"></div>`;
    box.querySelectorAll('[data-ready]').forEach(b => b.onclick = () => giveReady(all.find(x => x.id === b.dataset.ready)));
    $('[data-ask]')?.addEventListener('click', askForIt);
    box.querySelectorAll('[data-way]').forEach(b => b.onclick = () => choose(b.dataset.way));
    $('#mr-foot').innerHTML = `<button class="btn btn-secondary" data-go="back">← Back</button>
      ${st.way === 'type' ? `<button class="btn btn-primary" data-go="make">Make these topics</button>` : ''}`;
    // Back: close the typed-topics box first, then to the first screen
    $('[data-go="back"]').onclick = () => {
      if (st.way === 'type') { st.typed = $('#mr-typed').value; st.way = ''; step2(); return; }
      st.step = 1; st.way = ''; st.asked = false; $('#mr-title').textContent = presetPack ? 'Add a subject' : 'What would you like to revise?'; render();
    };
    $('[data-go="make"]')?.addEventListener('click', makeTyped);
    $('#mr-typed')?.addEventListener('input', e => { const bad = e.target.value.split('\n').map(x => x.trim()).find(x => x && topicNameHint(x)); $('#mr-typedhint').textContent = bad ? topicNameHint(bad) : ''; });
    if (st.way === 'type') box.querySelector('[data-way="type"]').classList.add('on');
  }

  async function giveReady(pack) {
    const p = person(); if (!p || !pack) return;
    busy(true, p.self ? `Adding ${pack.name}…` : `Giving ${pack.name} to ${p.label}…`);
    try {
      if (p.self) await addChosenPack(p, pack);
      else if (isParent) await givePackToChild(uid, p, pack); else await givePackToClass(uid, p.cls, pack);
      p.groupIds = [...(p.groupIds || []), pack.id];
      logEvent('content.make_revision', { target: pack.name, targetId: pack.id, detail: `Ready-made pack given to ${p.full}` });
    } catch (e) { busy(false); msg('Could not give it: ' + e.message, true); return; }
    busy(false); close();
    toast(p.self ? `${pack.name} is in your packs.` : `${p.full} now has ${pack.name}.`, 'success');
    onChanged();
  }

  // "Ask us to make it": a subject request (Admin → Subject requests), and the
  // subject added to the student's study profile so their hub follows it up
  async function askForIt() {
    const p = person();
    const pick = requestPick(st);
    const btn = $('[data-ask]'); btn?.classList.add('loading');
    try {
      const forStudent = p && !p.cls ? p : null;          // a class (teacher) has no study profile
      await requestSubject(uid, pick, { role: isStudent ? 'student' : isParent ? 'parent' : 'teacher', kind: 'none', forUid: forStudent && !forStudent.self ? forStudent.id : '' });
      if (forStudent) {
        try {
          const ref = doc(db, 'users', forStudent.id);
          const cur = (await getDoc(ref)).data() || {};
          const sp = withRequestedSubject(cur.studyProfile, pick, isStudent ? 'student' : 'parent');
          if (sp) await updateDoc(ref, { studyProfile: sp });
        } catch (e) { console.warn('Study profile not updated', e.message); }
      }
      logEvent('student.subject_request', { ...(forStudent && !forStudent.self ? { target: forStudent.full, targetId: forStudent.id } : {}),
        detail: [pick.level, pick.subject, pick.board].filter(Boolean).join(' · ') + ' (from Make revision)' });
      st.asked = true; step2();
      toast(`Requested ${pick.subject}. Thanks!`, 'success');
    } catch (e) { btn?.classList.remove('loading'); msg('Could not send the request: ' + e.message, true); }
  }

  function choose(way) {
    if ((way === 'sheet' || way === 'ai') && !canAI) { onLocked(way === 'sheet' ? 'Making topics from a sheet' : 'Building a subject for you'); return; }
    if (way === 'type') { st.way = 'type'; step2(); setTimeout(() => $('#mr-typed')?.focus(), 30); return; }
    openBuilderLater(way);
  }

  // The pack and subject as they will be (ids only where they exist already)
  async function draftTarget() {
    const pack = presetPack ? { id: presetPack.id, name: presetPack.name }
      : st.pack !== NEW ? { id: st.pack, name: (mine.find(x => x.id === st.pack) || {}).name || '' }
      : { id: null, name: st.packName };
    let subject = { id: null, name: st.subject, level: st.level === 'Other' ? '' : st.level, examBoard: st.board === 'Other' ? '' : st.board, emoji: emojiFor(st.subject) };
    if (pack.id) {
      const subs = [];
      (await getDocs(collection(db, `content/${pack.id}/subjects`)).catch(() => null))?.forEach(d => subs.push({ id: d.id, ...d.data() }));
      const have = subs.find(x => norm(x.name) === norm(st.subject));
      if (have) subject = { ...have, id: have.id };
    }
    return { pack, subject };
  }
  async function openBuilderLater(mode) {
    const draft = await draftTarget();
    box.style.display = 'none';
    openBuilder({ ...draft, mode,
      prepare: async () => {
        const t = await makeTarget(true);
        onChanged();
        return { pack: { id: t.pack.id, name: t.pack.name }, subject: { ...(t.subject.data || {}), id: t.subject.id } };
      },
      onBack: () => { box.style.display = ''; },
      onClose: () => close(),
    });
  }

  // Make (or find) the pack and subject, and give the pack to the student
  // (rethrow: for the builder, which shows the error itself)
  async function makeTarget(rethrow = false) {
    busy(true, 'Setting it up…');
    try {
      let pack;
      if (presetPack) pack = { ...presetPack, data: mine.find(x => x.id === presetPack.id) || { name: presetPack.name } };
      else if (st.pack !== NEW) { const m = mine.find(x => x.id === st.pack); pack = { id: m.id, name: m.name, data: m }; }
      else {
        if (isStudent && mine.length >= OWN_PACK_LIMIT) throw new Error(`you can have up to ${OWN_PACK_LIMIT} packs of your own. Add this subject to one you have, or delete one you don't use.`);
        const p0 = person();
        const data = { name: st.packName, description: '', ...ownPackFields(uid, role), ...(p0?.schoolYear && isParent ? { yearFor: p0.id, schoolYear: p0.schoolYear } : {}), createdAt: serverTimestamp() };
        const ref = await addDoc(collection(db, 'content'), data);
        if (isStudent) { const ch = await addOwnPackToStudent(uid, ref.id); const me = person(); if (me) me.groupIds = ch.groupIds; }
        logEvent('content.pack', { target: data.name, targetId: ref.id, detail: 'Created (make revision)' });
        pack = { id: ref.id, name: data.name, data };
        mine.push({ id: ref.id, ...data });
      }
      // The same subject already in the pack: use it
      const subs = [];
      (await getDocs(collection(db, `content/${pack.id}/subjects`)).catch(() => null))?.forEach(d => subs.push({ id: d.id, ...d.data() }));
      let subject = subs.find(x => norm(x.name) === norm(st.subject));
      if (subject) subject = { id: subject.id, data: subject };
      else {
        const data = { name: st.subject, emoji: emojiFor(st.subject), resources: [], examBoard: st.board === 'Other' ? '' : st.board, level: st.level === 'Other' ? '' : st.level,
          spelling: isLanguageSubject(st.subject) ? 'strict' : 'relaxed', order: subs.length, createdAt: serverTimestamp() };
        const ref = await addDoc(collection(db, `content/${pack.id}/subjects`), data);
        logEvent('content.subject', { target: `${pack.name} › ${data.name}`, detail: 'Created (make revision)' });
        subject = { id: ref.id, data };
      }
      const p = person();
      if (p && !p.self && !(p.groupIds || []).includes(pack.id)) {
        if (isParent) await givePackToChild(uid, p, pack); else await givePackToClass(uid, p.cls, pack);
        p.groupIds = [...(p.groupIds || []), pack.id];
      }
      busy(false);
      return { pack, subject };
    } catch (e) {
      busy(false);
      if (rethrow) throw new Error('Could not set that up: ' + e.message);
      msg('Could not set that up: ' + e.message, true); return null;
    }
  }

  // A student adding a ready-made pack for themselves (like Choose a pack in the hub)
  async function addChosenPack(p, pack) {
    const me = p.rec || {};
    const groupIds = [...new Set([...(p.groupIds || []), pack.id])];
    const changes = { groupIds, groupId: groupIds[0], selfPackIds: [...new Set([...(me.selfPackIds || []), pack.id])] };
    changes.packIds = flatPackIds({ ...me, ...changes });
    await updateDoc(doc(db, 'users', uid), changes);
    Object.assign(me, changes);
    logEvent('student.choose_pack', { detail: pack.name });
  }

  async function makeTyped() {
    st.typed = $('#mr-typed').value;
    const names = st.typed.split('\n').map(s => s.replace(/^[\s•\-*\d.)]+/, '').trim()).filter(Boolean)
      .filter((x, i, all) => all.findIndex(y => norm(y) === norm(x)) === i).slice(0, 40);   // repeats dropped, whatever the capitals
    if (!names.length) { msg('Type at least one topic.', true); return; }
    const t = await makeTarget(); if (!t) return;
    busy(true, 'Making the topics…');
    try {
      const have = [];
      (await getDocs(collection(db, `content/${t.pack.id}/subjects/${t.subject.id}/topics`)).catch(() => null))?.forEach(d => have.push(d.data()));
      const fresh = names.filter(n => !have.some(h => norm(h.name) === norm(n)));
      await Promise.all(fresh.map((name, i) => addDoc(collection(db, `content/${t.pack.id}/subjects/${t.subject.id}/topics`),
        { name, keyPoints: [], videos: [], order: have.length + i, createdAt: serverTimestamp() })));
      logEvent('content.make_revision', { target: `${t.pack.name} › ${st.subject}`, detail: `${fresh.length} topics typed` });
      busy(false); close();
      toast(`${fresh.length} topic${fresh.length === 1 ? '' : 's'} made. Open one to add notes and questions.`, 'success');
      onChanged();
      openSubject(t.pack, t.subject);
    } catch (e) { busy(false); msg('Could not make the topics: ' + e.message, true); }
  }

  render();
}

function injectStyle() {
  if (document.getElementById('mr-style')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="mr-style">
  .mr-field { margin-bottom: 14px; display: flex; flex-direction: column; gap: 6px; }
  .mr-label { font-family: var(--font-ui); font-size: 0.85rem; font-weight: 700; }
  .mr-opt { font-weight: 500; color: var(--color-text-muted); font-size: 0.78rem; }
  .mr-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .mr-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .mr-field[hidden], .mr-two .tw-hint[hidden] { display: none; }
  .mr-pack select, .mr-field select { padding: 10px 12px; }
  .mr-ways { display: flex; flex-direction: column; gap: 10px; }
  .mr-way { flex-direction: row !important; align-items: flex-start; gap: 12px !important; display: grid !important; grid-template-columns: auto 1fr; }
  .mr-way .tw-ic { grid-row: span 2; font-size: 1.6rem; line-height: 1.1; }
  .mr-plus { font-size: 0.68rem; font-weight: 800; color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); border-radius: 99px; padding: 2px 7px; margin-left: 4px; vertical-align: 2px; }
  .mr-ready { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; border: 2px solid var(--color-primary); background: var(--color-primary-glow); border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; }
  .mr-ready > div { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 4px; }
  .mr-ready strong { font-family: var(--font-ui); }
  .mr-ask { border-style: dashed; background: var(--color-surface); }
  .mr-ready small { color: var(--color-text-muted); font-size: 0.84rem; line-height: 1.4; }
  .mr-has { font-family: var(--font-ui); font-size: 0.82rem; font-weight: 700; color: var(--color-success); }
  #mr-type { margin-top: 12px; }
  @media (max-width: 560px) { .mr-two { grid-template-columns: 1fr; } }
  </style>`);
}
