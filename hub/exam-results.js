// ============================================================
// LOBE LIMPET: students see their past exams and add how they went
// Past exams are plan.exams rows whose last day has gone. A result is up to
// 30 characters ("68%", "Grade 6"), saved with resultBy (who added it) and
// resultAt. A student can add a result where there isn't one, and change
// their own; one a parent added shows as theirs. Parents see "added by …"
// in Manage student → Study plan. Hub: a "How did it go?" card for an exam
// that finished in the last 3 weeks with no result yet (Not now hides it on
// this device), and a "Past exams" link on the plan card.
// Each past exam can also have its marked paper added (paper-insights.js):
// strengths, areas to work on and a "Practise these" quiz.
// "Log a past test" adds a test that was never in the plan (a subject from the
// student's packs, a name and the day it was sat, before today), then its
// result or marked paper as above. It's an ordinary plan.exams row.
// ============================================================

import { db } from './firebase-config.js?v=20261218c';
import { logEvent } from './log.js?v=20261218c';
import { injectStyle as injectWizardStyle } from './topic-wizard.js?v=20261218c';
import { openPaperInsights, insightsFor, insightsLineHtml, practiseHref, addCss as addPaperCss } from './paper-insights.js?v=20261218c';
import { examKeyOf } from './paper-insights-core.js?v=20261218c';
import { activeFocus, practisedSince, focusTopics, focusIsGetting } from './focus.js?v=20261218c';
import { doc, getDoc, getDocs, updateDoc, collection } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const lastDay = e => e.end || e.start;
const NUDGE_DAYS = 21;
const SKIP_KEY = 'll_result_skip';

export const examIsPast = (e, today = londonDay()) => !!(e && e.start && lastDay(e) < today);

// Past exams, latest first, with their index in plan.exams
export function pastExams(profile) {
  return (profile?.plan?.exams || []).map((e, i) => ({ e, i })).filter(x => examIsPast(x.e))
    .sort((a, b) => (lastDay(b.e) > lastDay(a.e) ? 1 : -1));
}

// Who a result is from, as the student sees it
function resultFrom(e, uid) {
  if (!e.result) return '';
  if (e.resultBy === uid) return 'you';
  return 'your parent';   // parents' results (older ones have no resultBy)
}
const canEdit = (e, uid) => !e.result || e.resultBy === uid;

function dateText(e) {
  const f = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return e.end && e.end !== e.start ? `${f(e.start)} to ${f(e.end)}` : f(e.start);
}

function skipped() { try { return JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'); } catch { return []; } }
function skip(key) { try { localStorage.setItem(SKIP_KEY, JSON.stringify([...skipped(), key].slice(-50))); } catch {} }
const examKey = e => e.id || `${e.name || ''}|${e.start}`;

// The exam a nudge is for: finished in the last NUDGE_DAYS days, no result, not skipped here
export function resultToAsk(profile) { return resultsToAsk(profile)[0] || null; }
// Every exam waiting for a result: finished in the last NUDGE_DAYS days, no result
// or marked paper yet, not skipped on this device (latest first)
export function resultsToAsk(profile) {
  const today = londonDay(), from = londonDay(new Date(Date.now() - NUDGE_DAYS * 86400000));
  const sk = skipped();
  const all = pastExams(profile).map(x => x.e);
  // A whole-week entry ("Y9 Nov Assessments") isn't asked about when that week's subject papers are in the plan too
  const covered = e => !e.subjectId && all.some(x => x !== e && x.subjectId && x.start >= e.start && x.start <= lastDay(e));
  return all.filter(e => !e.result && !insightsFor(profile, e) && !covered(e) && lastDay(e) >= from && lastDay(e) < today && !sk.includes(examKey(e)));
}

// Save one result: re-read the plan first, so a parent's recent changes aren't lost
async function saveResult(uid, target, value) {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  const plan = { ...(snap.data()?.plan || {}) };
  const exams = [...(plan.exams || [])];
  const i = exams.findIndex(e => e && examKey(e) === examKey(target));
  if (i < 0) throw new Error('That exam is no longer in your plan.');
  const cur = exams[i];
  if (!canEdit(cur, uid)) throw new Error('Your parent has already added a result for this one.');
  const v = String(value || '').trim().slice(0, 30);
  exams[i] = { ...cur, result: v || null, resultBy: v ? uid : null, resultAt: v ? Date.now() : null };
  plan.exams = exams;
  await updateDoc(ref, { plan });
  logEvent('plan.result', { target: cur.name || 'Exams', targetId: uid, detail: v ? `Result: ${v} (student)` : 'Result removed (student)' });
  return plan;
}

// The student's subjects, from every pack they have (for "Log a past test")
async function studentSubjects(profile) {
  const packs = [...new Set([...(profile.groupIds || []), profile.groupId, ...(profile.packIds || []), ...(profile.selfPackIds || []), profile.myPackId].filter(Boolean))];
  const out = [];
  await Promise.all(packs.map(async p => {
    const ss = await getDocs(collection(db, `content/${p}/subjects`)).catch(() => null);
    ss?.docs.forEach(d => out.push({ packId: p, id: d.id, name: d.data().name || 'Subject' }));
  }));
  // One entry per subject name (the same subject can sit in two packs)
  const seen = new Set();
  return out.sort((a, b) => a.name.localeCompare(b.name)).filter(s => { const k = s.name.toLowerCase().trim(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Add a test that was never in the plan, with its result if there is one
async function logPastTest(uid, { subject, name, day, result }) {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  const p0 = snap.data()?.plan;
  const plan = p0 && typeof p0 === 'object' ? { ...p0 } : { mode: 'auto', exams: [] };
  const exams = Array.isArray(plan.exams) ? plan.exams.slice() : [];
  const stamp = Date.now().toString(36);
  const v = String(result || '').trim().slice(0, 30);
  const row = { id: `e${stamp}0`, name: String(name).trim().slice(0, 60), start: day, end: null, packId: null,
    subjectId: subject?.id || null, subjectPackId: subject?.id ? subject.packId : null, topicIds: null, test: stamp,
    result: v || null, resultBy: v ? uid : null, resultAt: v ? Date.now() : null };
  exams.push(row);
  plan.exams = exams;
  await updateDoc(ref, { plan });
  logEvent('plan.change', { target: row.name, targetId: uid, detail: `Logged a past test (student)${subject ? `: ${subject.name}` : ''}${v ? `, result ${v}` : ''}` });
  return { plan, row };
}

// "Not now" on the areas-to-work-on card hides it on this device for 3 days
const FOCUS_SKIP = 'll_focus_skip';
function focusSkipped(key) { try { return Date.now() - (JSON.parse(localStorage.getItem(FOCUS_SKIP) || '{}')[key] || 0) < 3 * 86400000; } catch { return false; } }
function skipFocus(key) { try { const o = JSON.parse(localStorage.getItem(FOCUS_SKIP) || '{}'); o[key] = Date.now(); localStorage.setItem(FOCUS_SKIP, JSON.stringify(o)); } catch {} }

// Hub card for a marked test paper: "New result" for its first 3 days, then its
// areas to work on (until two weeks after it was added)
function mountFocusCard(el, profile, { preview, uid, toast, noFocus = false }) {
  const fresh = Object.entries(profile.examInsights || {}).map(([key, i]) => ({ key, ...i }))
    .filter(i => Date.now() - (Number(i.at) || 0) < 3 * 86400000 && !focusSkipped('new:' + i.key)).sort((a, b) => b.at - a.at)[0];
  if (fresh) {
    const ex = (profile.plan?.exams || []).find(e => examKeyOf(e) === fresh.key);
    const res = ex?.result || (fresh.of ? `${fresh.got}/${fresh.of}` : '');
    const list = l => (l || []).map(t => t.name).slice(0, 3).join(', ');
    const href = practiseHref(fresh);
    el.innerHTML = `<div class="next-card" id="new-result">
      <div class="nc-e">📄</div>
      <div class="nc-t"><div class="nc-k">New test result${fresh.subject ? ` · ${esc(fresh.subject)}` : ''}</div><div class="nc-h">${esc(fresh.exam || 'Your test')}${res ? `: ${esc(res)}` : ''}</div>
        <div class="nc-s">${[(fresh.strengths || []).length ? `Going well: ${esc(list(fresh.strengths))}.` : '', (fresh.focus || []).length ? `To work on: ${esc(list(fresh.focus))}.` : ''].filter(Boolean).join(' ') || 'See how it went and what to do next.'}</div></div>
      ${ex ? `<button class="btn ${noFocus ? 'btn-primary' : 'btn-secondary'}" data-fc="see">See it</button>` : ''}${href && !noFocus ? `<a class="btn btn-primary" href="${esc(href)}">Practise these</a>` : ''}<button class="btn btn-ghost" data-fc="skip">Not now</button>
    </div>`;
    el.querySelector('[data-fc="skip"]').onclick = () => { skipFocus('new:' + fresh.key); skipFocus(fresh.key); mountFocusCard(el, profile, { preview, uid, toast, noFocus }); };
    el.querySelector('[data-fc="see"]')?.addEventListener('click', () => openPaperInsights({ studentUid: uid, exam: ex, me: uid, adult: false, studentName: profile.name, preview, toast,
      onSaved: (plan, ins) => { profile.plan = plan; profile.examInsights = { ...(profile.examInsights || {}), [fresh.key]: ins }; mountFocusCard(el, profile, { preview, uid, toast, noFocus }); } }));
    return;
  }
  // (Today's plan on the hub has its own step for these: noFocus)
  const ins = noFocus ? null : activeFocus(profile).find(x => !focusSkipped(x.key) && practiseHref(x));
  if (!ins) { el.innerHTML = ''; return; }
  const names = focusTopics(ins).map(t => t.name);
  const done = practisedSince(profile, ins);
  const until = new Date(ins.focusUntil).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  el.innerHTML = `<div class="next-card" id="focus-nudge">
    <div class="nc-e">🎯</div>
    <div class="nc-t"><div class="nc-k">${focusIsGetting(ins) ? 'Nearly there' : 'Areas to work on'} · ${esc(ins.subject || '')}</div><div class="nc-h">From ${esc(ins.exam || 'your test')}: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` and ${names.length - 3} more` : ''}</div>
      <div class="nc-s">${done ? `You've practised these ${done === 1 ? 'once' : `${done} times`}. Keep going: they come first in your reviews until ${esc(until)}.` : `A short quiz on just these. They come first in your reviews until ${esc(until)}.`}</div></div>
    <a class="btn btn-primary" href="${esc(practiseHref(ins))}">Practise these</a><button class="btn btn-secondary" data-fc="skip">Not now</button>
  </div>`;
  el.querySelector('[data-fc="skip"]').onclick = () => { skipFocus(ins.key); el.innerHTML = ''; };
}

// Hub card (or nothing): "How did it go?" for a recent exam, otherwise areas to work on
export function mountResultNudge(el, profile, { uid, preview = false, toast = () => {}, onSaved = () => {}, noFocus = false } = {}) {
  if (!el) return;
  // Two slots: a recent test's results (or its areas to work on) first, then "How did it go?"
  // for another exam, so one doesn't hide the other
  el.innerHTML = '<div data-slot="paper"></div><div data-slot="ask"></div>';
  mountFocusCard(el.querySelector('[data-slot="paper"]'), profile, { preview, uid, toast, noFocus });
  const slot = el.querySelector('[data-slot="ask"]');
  const list = resultsToAsk(profile);
  if (!list.length) return;
  const reopen = () => mountResultNudge(el, profile, { uid, preview, toast, onSaved, noFocus });
  const add = e => openPastExams({ uid, profile, preview, toast, focus: examKey(e),
    onSaved: p => { profile.plan = p; reopen(); onSaved(p); } });
  if (list.length === 1) {
    const e = list[0];
    slot.innerHTML = `<div class="next-card" id="result-nudge">
      <div class="nc-e">📝</div>
      <div class="nc-t"><div class="nc-k">Exam done</div><div class="nc-h">How did ${esc(e.name || 'your exams')} go?</div>
        <div class="nc-s">Add your mark or grade if you have it, or add the marked paper to see your strengths and what to work on next. You can add it later too.</div></div>
      <button class="btn btn-primary" data-rn="add">Add result</button><button class="btn btn-secondary" data-rn="skip">Not now</button>
    </div>`;
    slot.querySelector('[data-rn="skip"]').onclick = () => { skip(examKey(e)); reopen(); };
    slot.querySelector('[data-rn="add"]').onclick = () => add(e);
    return;
  }
  // Several waiting: one card listing them all
  slot.innerHTML = `<div class="rn-card" id="result-nudge">
    <div class="rn-head"><span class="rn-e">📝</span><div><div class="nc-k">Exams done</div><div class="nc-h">${list.length} tests waiting for results</div>
      <div class="nc-s">Add each mark or grade, or the marked paper to see strengths and what to work on next.</div></div></div>
    <div class="rn-list">${list.map(e => `<div class="rn-row" data-k="${esc(examKey(e))}"><div><strong>${esc(e.name || 'Exams')}</strong><small>${esc(dateText(e))}</small></div>
      <span><button class="btn btn-primary btn-sm" data-rn="add">Add result</button><button class="btn btn-ghost btn-sm" data-rn="skip" aria-label="Not now for ${esc(e.name || 'this one')}">Not now</button></span></div>`).join('')}</div>
  </div>`;
  addCss();
  slot.querySelectorAll('.rn-row').forEach(row => {
    const e = list.find(x => examKey(x) === row.dataset.k); if (!e) return;
    row.querySelector('[data-rn="add"]').onclick = () => add(e);
    row.querySelector('[data-rn="skip"]').onclick = () => { skip(examKey(e)); reopen(); };
  });
}

// The Past exams window
export function openPastExams({ uid, profile, preview = false, toast = () => {}, focus = '', onSaved = () => {} }) {
  injectWizardStyle(); addCss(); addPaperCss();
  document.getElementById('px')?.remove();
  let showAll = false, logging = false, subjects = null;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="tw-overlay" id="px" role="dialog" aria-modal="true" aria-labelledby="px-title">
      <div class="tw-box" style="max-width:560px">
        <div class="tw-head"><div><div class="tw-kicker">📝 Your exams</div><h2 id="px-title">Past exams</h2></div><button class="tw-x" aria-label="Close">✕</button></div>
        <div class="tw-body" id="px-body"></div>
      </div>
    </div>`);
  const box = document.getElementById('px');
  const close = () => box.remove();
  box.querySelector('.tw-x').onclick = close;
  box.addEventListener('click', ev => { if (ev.target === box) close(); });
  // The marked paper: what it showed, or a button to add it
  const paperHtml = e => {
    const ins = insightsFor(profile, e), href = practiseHref(ins);
    if (!ins) return preview ? '' : `<div class="px-paper"><button class="px-link" data-paper>📄 Add the marked paper</button><small>See strengths and areas to work on</small></div>`;
    return `<div class="px-paper">${insightsLineHtml(ins)}<span class="px-pbtns">${href ? `<a class="btn btn-primary btn-sm" href="${esc(href)}">Practise these</a>` : ''}<button class="px-link" data-paper>See the paper's results</button></span></div>`;
  };
  // "Log a past test": a test that was never in the plan
  const yesterday = londonDay(new Date(Date.now() - 86400000));
  const logHtml = () => {
    if (preview) return '';
    if (!logging) return `<button class="btn btn-secondary btn-sm px-log-btn" data-log>＋ Log a past test</button>`;
    if (!subjects) return `<div class="px-log"><p class="px-intro" style="margin:0">Loading your subjects…</p></div>`;
    return `<div class="px-log" id="px-log">
      <div class="px-log-h">Log a past test <small>for a test that wasn't in your plan</small></div>
      <label>Subject<select id="pxl-subj"><option value="">Choose a subject…</option>${subjects.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('')}<option value="none">Not listed, or several subjects</option></select></label>
      <label>What was it called?<input id="pxl-name" maxlength="60" placeholder="e.g. End of unit test"></label>
      <label>When did you sit it?<input id="pxl-day" type="date" max="${esc(yesterday)}" value="${esc(yesterday)}"></label>
      <label>How did it go? <span class="px-opt">optional, you can add it later</span><input id="pxl-res" maxlength="30" placeholder="e.g. 68% or Grade 6"></label>
      <p class="px-log-msg" id="pxl-msg"></p>
      <div class="px-log-foot"><button class="btn btn-ghost btn-sm" data-log-cancel>Cancel</button><button class="btn btn-primary btn-sm" data-log-save>Save</button></div>
    </div>`;
  };
  const wireLog = () => {
    box.querySelector('[data-log]')?.addEventListener('click', async () => {
      logging = true; render();
      if (!subjects) { subjects = await studentSubjects(profile).catch(() => []); if (logging) render(); }
    });
    const f = box.querySelector('#px-log'); if (!f) return;
    const subj = f.querySelector('#pxl-subj'), name = f.querySelector('#pxl-name');
    subj.onchange = () => { const s = subjects[+subj.value]; if (s && !name.value.trim()) name.placeholder = `e.g. ${s.name} end of unit test`; };
    f.querySelector('[data-log-cancel]').onclick = () => { logging = false; render(); };
    f.querySelector('[data-log-save]').onclick = async ev => {
      const m = f.querySelector('#pxl-msg'), say = t => { m.textContent = t; };
      const s = subj.value === 'none' ? null : subjects[+subj.value];
      if (!subj.value) return say('Choose a subject.');
      const day = f.querySelector('#pxl-day').value;
      if (!day) return say('Add the day you sat it.');
      if (day > yesterday) return say("Pick a day before today. For a test that's still to come, use Add a test.");
      const nm = name.value.trim() || (s ? `${s.name} test` : 'Test');
      ev.target.disabled = true;
      try {
        const { plan, row } = await logPastTest(uid, { subject: s, name: nm, day, result: f.querySelector('#pxl-res').value });
        profile.plan = plan;
        logging = false; focus = examKey(row);
        toast(`${nm} added to your past exams.`, 'success');
        render(); onSaved(plan);
      } catch (err) { say('Could not save: ' + err.message); ev.target.disabled = false; }
    };
    if (!logging) return;
    subj.focus();
  };
  const render = () => {
    const past = pastExams(profile);
    const shown = showAll || focus ? past : past.slice(0, 5);
    box.querySelector('#px-body').innerHTML = logHtml() + (!past.length
      ? (logging ? '' : `<p class="px-empty">No past exams yet. Once an exam in your plan has been, it shows here so you can add how it went. Had a test that wasn't in your plan? Log it above.</p>`)
      : `<p class="px-intro">Add how each one went, as a mark or a grade. It helps you see how you're getting on${profile.parentUid || (profile.guardianIds || []).length ? ', and your parent sees it too' : ''}.</p>
        ${shown.map(({ e }) => {
          const k = examKey(e), from = resultFrom(e, uid);
          return `<div class="px-row${k === focus ? ' px-focus' : ''}" data-k="${esc(k)}">
            <div class="px-main"><span class="px-done">Done</span> <strong>${esc(e.name || 'Exams')}</strong><small>${esc(dateText(e))}</small></div>
            ${canEdit(e, uid)
              ? `<div class="px-edit"><input maxlength="30" value="${esc(e.result || '')}" placeholder="e.g. 68% or Grade 6" aria-label="How did ${esc(e.name || 'it')} go?"><button class="btn btn-primary btn-sm" data-save>${e.result ? 'Update' : 'Save'}</button></div>`
              : `<div class="px-res"><b>${esc(e.result)}</b> <span>added by ${esc(from)}</span></div>`}
            ${paperHtml(e)}
          </div>`;
        }).join('')}
        ${past.length > shown.length ? `<button class="px-more" data-all>Show all ${past.length}</button>` : ''}`);
    wireLog();
    box.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
      const row = b.closest('.px-row'), k = row.dataset.k;
      const e = past.find(x => examKey(x.e) === k)?.e;
      if (!e) return;
      if (preview) { toast('Not available while previewing.', 'info'); return; }
      const v = row.querySelector('input').value.trim();
      if (!v && !e.result) { row.querySelector('input').focus(); return; }
      b.disabled = true;
      try {
        profile.plan = await saveResult(uid, e, v);
        toast(v ? 'Result saved.' : 'Result removed.', 'success');
        focus = ''; render(); onSaved(profile.plan);
      } catch (err) { toast('Could not save: ' + err.message, 'error'); b.disabled = false; }
    });
    box.querySelectorAll('.px-edit input').forEach(inp => inp.onkeydown = ev => { if (ev.key === 'Enter') inp.nextElementSibling.click(); });
    box.querySelector('[data-all]')?.addEventListener('click', () => { showAll = true; render(); });
    box.querySelectorAll('[data-paper]').forEach(b => b.onclick = () => {
      const k = b.closest('.px-row').dataset.k, e = past.find(x => examKey(x.e) === k)?.e;
      if (!e) return;
      openPaperInsights({ studentUid: uid, exam: e, me: uid, adult: false, studentName: profile.name, preview, toast,
        onSaved: (plan, ins) => { profile.plan = plan; profile.examInsights = { ...(profile.examInsights || {}), [examKeyOf(e)]: ins }; render(); onSaved(plan); } });
    });
    const f = logging ? null : box.querySelector('.px-focus');
    if (f) { const inp = f.querySelector('input'); if (inp && !inp.value) inp.focus(); f.scrollIntoView({ block: 'center' }); }
  };
  render();
}

function addCss() {
  if (document.getElementById('px-css')) return;
  const s = document.createElement('style');
  s.id = 'px-css';
  s.textContent = `
  .px-intro, .px-empty { font-size: 0.9rem; color: var(--color-text-muted); margin: 0 0 12px; }
  .px-row { border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; margin-bottom: 8px; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
  .px-row.px-focus { border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 20%, transparent); }
  .px-main { flex: 1 1 220px; min-width: 0; }
  .px-main small { display: block; color: var(--color-text-muted); font-size: 0.8rem; margin-top: 2px; }
  .px-done { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; background: var(--color-surface-2, rgba(0,0,0,0.06)); color: var(--color-text-muted); border-radius: 6px; padding: 2px 6px; }
  .px-edit { display: flex; gap: 6px; flex: 1 1 220px; }
  .px-edit input { flex: 1; min-width: 0; padding: 7px 10px; font-size: 0.9rem; }
  .px-res { font-size: 0.9rem; }
  .px-res span { color: var(--color-text-muted); font-size: 0.8rem; margin-left: 4px; }
  .px-paper { flex: 1 1 100%; display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; border-top: 1px dashed var(--color-border); padding-top: 8px; }
  .px-paper small { color: var(--color-text-muted); font-size: 0.78rem; }
  .px-paper .pi-line { flex: 1 1 100%; margin: 0; }
  .px-pbtns { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .px-link { background: none; border: none; color: var(--color-primary); font-weight: 600; cursor: pointer; padding: 2px 0; font-size: 0.86rem; }
  .rn-card { background: var(--color-surface); border: 2px solid var(--color-primary); border-radius: var(--radius-card, 16px); padding: 16px 18px; margin-bottom: var(--space-lg, 24px); }
  .rn-card .nc-k { font-family: var(--font-ui); font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-primary); }
  .rn-card .nc-h { font-family: var(--font-ui); font-weight: 700; font-size: 1.1rem; }
  .rn-card .nc-s { color: var(--color-text-muted); font-size: 0.85rem; }
  .rn-head { display: flex; gap: 12px; align-items: flex-start; } .rn-e { font-size: 1.5rem; }
  .rn-list { margin-top: 10px; display: flex; flex-direction: column; }
  .rn-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--color-border); flex-wrap: wrap; }
  .rn-row small { display: block; color: var(--color-text-muted); font-size: 0.78rem; } .rn-row > span { display: flex; gap: 6px; }
  .px-log-btn { margin: 0 0 12px; }
  .px-log { border: 1px solid var(--color-primary); border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px; }
  .px-log-h { font-family: var(--font-ui); font-weight: 700; }
  .px-log-h small { font-weight: 400; color: var(--color-text-muted); font-size: 0.8rem; margin-left: 4px; }
  .px-log label { display: flex; flex-direction: column; gap: 4px; font-size: 0.86rem; font-weight: 600; }
  .px-log select, .px-log input { padding: 7px 10px; font-size: 0.9rem; font-weight: 400; }
  .px-opt { font-weight: 400; color: var(--color-text-muted); font-size: 0.78rem; }
  .px-log-msg { margin: 0; font-size: 0.84rem; color: var(--color-danger, #c0392b); min-height: 0; }
  .px-log-msg:empty { display: none; }
  .px-log-foot { display: flex; justify-content: flex-end; gap: 8px; }
  .px-more { background: none; border: none; color: var(--color-primary); font-weight: 600; cursor: pointer; padding: 4px 0; font-size: 0.88rem; }
  `;
  document.head.appendChild(s);
}
