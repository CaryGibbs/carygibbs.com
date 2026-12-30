// ============================================================
// LOBE LIMPET: Add a marked test
// The short way in for a test that's come back from school, whether or not
// it was ever in the study plan. Which test (one waiting for its paper, or a
// new one: subject, name, day it was sat), then straight to the photos
// (paper-insights.js). A new one is an ordinary past plan.exams row, the same
// as "Log a past test" (exam-results.js), so closing the photos loses nothing:
// it's offered here again as "waiting for its paper".
// Used by parents (Home, a student's Tests tab, More menus) and students
// (Tests tab). See claude/marked-test.md.
// ============================================================

import { db } from './firebase-config.js?v=20261230e';
import { logEvent } from './log.js?v=20261230e';
import { injectStyle as injectWizardStyle } from './topic-wizard.js?v=20261230e';
import { openPaperInsights, insightsFor } from './paper-insights.js?v=20261230e';
import { pastExams } from './exam-results.js?v=20261230e';
import { loadPlanSubjects, subjectOptionsHtml } from './plan-view.js?v=20261230e';
import { doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const WAITING = 5;        // most waiting tests listed
const WAITING_DAYS = 120; // and how far back

// opts: { me (who's adding), adult (a parent), students: [{ id, name }], studentId, toast,
//         onChange(studentId, plan, insights|null, exam), onClose() (the photos window has closed), choosePacks(studentId) }
export async function openMarkedTest({ me, adult = false, students = [], studentId = '', toast = () => {}, onChange = () => {}, onClose = () => {}, choosePacks = null }) {
  injectWizardStyle(); addCss();
  document.getElementById('mt')?.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="tw-overlay" id="mt" role="dialog" aria-modal="true" aria-labelledby="mt-title">
      <div class="tw-box" style="max-width:560px">
        <div class="tw-head"><div><div class="tw-kicker">Marked test paper</div><h2 id="mt-title">Add a marked test</h2></div><button class="tw-x" aria-label="Close">✕</button></div>
        <div class="tw-body" id="mt-body"></div>
      </div>
    </div>`);
  const box = document.getElementById('mt'), body = box.querySelector('#mt-body');
  let busy = false;
  const close = () => { if (!busy) box.remove(); };
  box.querySelector('.tw-x').onclick = close;
  box.addEventListener('click', ev => { if (ev.target === box) close(); });

  let who = studentId || (students.length === 1 ? students[0].id : '');
  const name = () => firstName(students.find(s => s.id === who)?.name);
  const intro = `<p class="mt-intro">Photograph the marked paper and Lobe Limpet reads the marks, then shows what went well and what to practise next.</p>`;
  const whoHtml = () => students.length > 1 ? `<div class="mt-f"><span class="mt-l">Whose test is it?</span><div class="mt-chips">${students.map(s =>
    `<button type="button" class="tw-chip${s.id === who ? ' on' : ''}" data-who="${esc(s.id)}" aria-pressed="${s.id === who}">${esc(s.name || 'Student')}</button>`).join('')}</div></div>` : '';
  const wireWho = () => body.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { if (busy || who === b.dataset.who) return; who = b.dataset.who; load(); });

  // Straight to adding the pages for one test
  const photos = exam => {
    const sid = who, sName = students.find(s => s.id === sid)?.name || '';
    busy = false; box.remove();
    openPaperInsights({ studentUid: sid, exam, me, adult, studentName: sName, toast,
      onSaved: (plan, ins) => onChange(sid, plan, ins, exam), onClose });
  };

  async function load() {
    if (!who) { body.innerHTML = intro + whoHtml(); wireWho(); return; }
    const sid = who;
    body.innerHTML = `${intro}${whoHtml()}<p class="mt-intro">Loading…</p>`; wireWho();
    let profile, groups;
    try {
      profile = (await getDoc(doc(db, 'users', sid))).data() || {};
      groups = (await loadPlanSubjects(profile, { content: false })).groups;
    } catch (e) { if (sid === who && box.isConnected) { body.innerHTML = `${whoHtml()}<p class="mt-msg">Couldn't load this: ${esc(e.message)}</p>`; wireWho(); } return; }
    if (sid !== who || !box.isConnected) return;

    const from = londonDay(new Date(Date.now() - WAITING_DAYS * 86400000));
    const waiting = pastExams(profile).map(x => x.e).filter(e => !insightsFor(profile, e) && (e.end || e.start) >= from).slice(0, WAITING);
    const yesterday = londonDay(new Date(Date.now() - 86400000));
    const their = adult ? `${name() || 'their'}${name() ? "'s" : ''}` : 'your';
    const form = groups.length ? `<div id="mt-form">
        ${waiting.length ? '<div class="mt-h">Or a different test</div>' : ''}
        <label class="mt-f"><span class="mt-l">Subject</span><select id="mt-subj" class="tw-input"><option value="">Choose a subject…</option>${subjectOptionsHtml(groups, '')}</select></label>
        <label class="mt-f"><span class="mt-l">What was it called? <span class="mt-opt">optional</span></span><input id="mt-name" class="tw-input" maxlength="60" placeholder="e.g. End of unit test"></label>
        <label class="mt-f"><span class="mt-l">When was it?</span><input id="mt-day" class="tw-input" type="date" max="${esc(yesterday)}" value="${esc(yesterday)}"><span class="mt-opt">A rough date is fine.</span></label>
        <p class="mt-msg" id="mt-msg" role="alert"></p>
        <div class="mt-acts"><button type="button" class="btn btn-primary" id="mt-next">Next: add the photos →</button></div>
      </div>`
      : `<p class="mt-intro">The marks are matched to topics in ${esc(their)} revision packs, and there aren't any yet. Add a pack with this subject first.</p>
        ${choosePacks ? '<div class="mt-acts"><button type="button" class="btn btn-primary" id="mt-packs">Choose revision packs</button></div>' : ''}`;
    body.innerHTML = `${intro}${whoHtml()}
      ${waiting.length ? `<div class="mt-h">Is it one of these?</div><div class="mt-list">${waiting.map((e, i) =>
        `<button type="button" class="mt-row" data-w="${i}"><span><strong>${esc(e.name || 'Test')}</strong><small>${esc(fmtDay(e.end || e.start))}${e.result ? ` · ${esc(e.result)}` : ''}</small></span><span class="mt-go">Add photos ›</span></button>`).join('')}</div>` : ''}
      ${form}`;
    wireWho();
    body.querySelectorAll('[data-w]').forEach(b => b.onclick = () => photos(waiting[+b.dataset.w]));
    body.querySelector('#mt-packs')?.addEventListener('click', () => { close(); choosePacks(sid); });
    const next = body.querySelector('#mt-next'); if (!next) return;
    next.onclick = async () => {
      const say = t => { body.querySelector('#mt-msg').textContent = t; };
      const opt = body.querySelector('#mt-subj').selectedOptions[0], day = body.querySelector('#mt-day').value;
      if (!opt?.value) return say('Choose a subject.');
      if (!day) return say('Add the day of the test.');
      if (day > yesterday) return say("Pick a day before today. For a test that's still to come, use Add a test.");
      const title = body.querySelector('#mt-name').value.trim() || `${opt.textContent.trim()} test`.slice(0, 60);
      busy = true; next.disabled = true; next.textContent = 'Saving…'; say('');
      box.querySelectorAll('[data-who], [data-w]').forEach(b => { b.disabled = true; });
      try {
        const { plan, row } = await addPastTest(sid, { name: title, day, subjectId: opt.value, packId: opt.dataset.pack, subject: opt.textContent.trim(), adult });
        onChange(sid, plan, null, row);
        photos(row);
      } catch (e) {
        busy = false; next.disabled = false; next.textContent = 'Next: add the photos →'; say('Could not save: ' + e.message);
        box.querySelectorAll('[data-who], [data-w]').forEach(b => { b.disabled = false; });
      }
    };
  }
  load();
}

// A past test as a study plan row (the plan is re-read first, so recent changes aren't lost)
async function addPastTest(uid, { name, day, subjectId, packId, subject, adult }) {
  const ref = doc(db, 'users', uid);
  const p0 = (await getDoc(ref)).data()?.plan;
  const plan = p0 && typeof p0 === 'object' ? { ...p0 } : { mode: 'auto', exams: [] };
  const stamp = Date.now().toString(36);
  const row = { id: `e${stamp}0`, name, start: day, end: null, packId: null, subjectId, subjectPackId: packId, topicIds: null, test: stamp,
    result: null, resultBy: null, resultAt: null };
  plan.exams = [...(Array.isArray(plan.exams) ? plan.exams : []), row];
  await updateDoc(ref, { plan });
  logEvent('plan.change', { target: name, targetId: uid, detail: `Added a marked test (${adult ? 'parent' : 'student'}): ${subject}` });
  return { plan, row };
}

function addCss() {
  if (document.getElementById('mt-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="mt-css">
  #mt .mt-intro { font-size: 0.92rem; color: var(--color-text-muted); margin: 0 0 14px; }
  #mt .mt-f { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; }
  #mt .mt-l, #mt .mt-h { font-family: var(--font-ui); font-weight: 700; font-size: 0.92rem; }
  #mt .mt-h { margin: 4px 0 8px; }
  #mt .mt-opt { font-weight: 400; font-size: 0.8rem; color: var(--color-text-muted); }
  #mt .mt-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  #mt .mt-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 18px; }
  #mt .mt-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 10px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); color: var(--color-text); font: inherit; cursor: pointer; }
  #mt .mt-row:hover { border-color: var(--color-primary); }
  #mt .mt-row small { display: block; font-size: 0.8rem; color: var(--color-text-muted); }
  #mt .mt-go { flex: none; font-weight: 700; font-size: 0.86rem; color: var(--color-primary); }
  #mt .mt-msg { margin: 0 0 10px; font-size: 0.86rem; color: var(--color-danger, #c0392b); }
  #mt .mt-msg:empty { display: none; }
  #mt .mt-acts { display: flex; justify-content: flex-end; }
  </style>`);
}
