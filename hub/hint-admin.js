// ============================================================
// LOBE LIMPET: Admin → Show me how (FB-75)
// Hints are written and checked the first time a student asks (on demand,
// from 11 Dec 2026, to keep AI costs down), then kept for everyone. Here
// an admin can also write a subject's hints ahead, to read them first. For each subject: how many questions can have
// hints (multiple choice, fill the blank, maths answers), how many have
// checked hints, how many were flagged by the check, and how many are
// still to write (new, or the question changed since).
// "Write and check" goes through the missing ones, a few at a time, through
// the AI Worker (action 'hintAdmin': written and checked with Haiku). Anything the check flags is listed below to read, edit and
// approve, or write again. "Read through" shows a subject's checked hints.
// Hints are kept in hints/{p~s~t~q} (see the Worker's notes).
// ============================================================

import { db } from './firebase-config.js?v=20261230b';
import { listPacks } from './packs.js?v=20261230b';
import { workerAction } from './ai.js?v=20261230b';
import { inOrder } from './order.js?v=20261230b';
import { logEvent } from './log.js?v=20261230b';
import { redWordsHtml } from './hints.js?v=20261230b';
import { isSchemed } from './methodmark.js?v=20261230b';
import { collection, getDocs, doc, updateDoc, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const TYPES = ['mcq', 'fill', 'method'];
const AT_ONCE = 3;   // questions written at the same time
const keyOf = (p, s, t, q) => [p, s, t, q].join('~');
const HINT_VERSION = 'v4';   // the same as the Worker's: hints written with an older version show as not written yet
// Questions that can have hints (the same as the quiz: hints.js hintable)
const wanted = q => TYPES.includes(q.type) && !(q.type === 'method' && isSchemed(q)) && !(q.type === 'mcq' && (q.options || []).length < 3);

// The question's fingerprint, worked out the same way as the Worker (hintSig),
// so a question edited since its hints were written shows as "to write"
async function sigOf(q) {
  const qText = String(q.question || q.sentence || q.instruction || '');
  const parts = JSON.stringify([HINT_VERSION, q.type, qText, (q.options || []).map(o => [o?.text || '', !!o?.correct]), q.answer ?? '', q.alternatives || [], q.explanation || '', q.method || '', (q.scheme || []).map(x => [x?.code, x?.desc])]);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts)));
  return [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const CSS = `
  .ha-intro { font-size: 0.9rem; color: var(--color-text-muted); margin: 0 0 12px; max-width: 760px; line-height: 1.5; }
  .ha-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  .ha-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  .ha-table th { text-align: left; font-family: var(--font-ui); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted); padding: 6px 8px; border-bottom: 1px solid var(--color-border); }
  .ha-table td { padding: 9px 8px; border-bottom: 1px solid var(--color-border); vertical-align: middle; }
  .ha-table td.n { text-align: right; font-variant-numeric: tabular-nums; }
  .ha-table .ha-pack { font-size: 0.75rem; color: var(--color-text-muted); }
  .ha-table button { padding: 5px 10px; font-size: 0.8rem; }
  .ha-ok { color: #1d7a4f; font-weight: 700; } .ha-flag { color: #b4502f; font-weight: 700; } .ha-todo { color: #8a6d1f; font-weight: 700; }
  .ha-prog { margin: 10px 0; font-size: 0.88rem; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .ha-prog progress { width: 260px; }
  .ha-list { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; }
  .ha-item { border: 1px solid var(--color-border); border-radius: 12px; padding: 12px 14px; background: var(--color-surface); }
  .ha-item h4 { margin: 0 0 4px; font-size: 0.95rem; }
  .ha-meta { font-size: 0.75rem; color: var(--color-text-muted); margin-bottom: 6px; }
  .ha-probs { font-size: 0.83rem; color: #b4502f; margin: 4px 0 8px; }
  .ha-item textarea { width: 100%; min-height: 54px; font: inherit; font-size: 0.86rem; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--color-border); margin-top: 4px; }
  .ha-item label { font-size: 0.75rem; font-weight: 700; color: var(--color-text-muted); display: block; margin-top: 6px; }
  .ha-acts { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .ha-steps { margin: 4px 0 0; padding-left: 20px; font-size: 0.86rem; line-height: 1.5; }
  .ha-wrong { margin: 8px 0 0; padding: 0; list-style: none; font-size: 0.86rem; line-height: 1.5; }
  .ha-wrong li { margin-top: 4px; }
  .ha-wrong button { padding: 2px 8px; font-size: 0.75rem; margin-left: 6px; }
  .ha-item .ww { font-style: normal; font-weight: 800; color: #b3261e; text-decoration: underline wavy; text-underline-offset: 4px; }
  .ha-h { font-family: var(--font-heading); font-size: 1.05rem; margin: 22px 0 6px; }
`;

let root = null, ctx = {}, subjects = [], hintsBy = new Map(), running = null;

export async function loadHintAdmin(el, options = {}) {
  root = el; ctx = options;
  if (!document.getElementById('ha-css')) document.head.insertAdjacentHTML('beforeend', `<style id="ha-css">${CSS}</style>`);
  root.innerHTML = '<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>';
  try {
    const packs = (await listPacks(ctx.uid)).filter(p => p.official);
    subjects = [];
    await Promise.all(packs.map(async p => {
      const snap = await getDocs(collection(db, `content/${p.id}/subjects`)).catch(() => null);
      inOrder(snap).forEach(s => subjects.push({ p: p.id, packName: p.name, s: s.id, name: s.name || 'Subject', level: s.level || '', board: s.examBoard || '', counted: false }));
    }));
    subjects.sort((a, b) => a.packName.localeCompare(b.packName) || a.name.localeCompare(b.name));
    draw();
  } catch (e) { root.innerHTML = `<p class="ha-intro">Couldn't load the packs: ${esc(e.message)}</p>`; }
}

// Count a subject: its questions, and the hints it has
async function countSubject(sub) {
  const topics = inOrder(await getDocs(collection(db, `content/${sub.p}/subjects/${sub.s}/topics`)));
  const qs = [];
  await Promise.all(topics.map(async t => {
    const snap = await getDocs(collection(db, `content/${sub.p}/subjects/${sub.s}/topics/${t.id}/questions`)).catch(() => null);
    snap?.forEach(d => { const q = d.data(); if (wanted(q)) qs.push({ p: sub.p, s: sub.s, t: t.id, q: d.id, topicName: t.name || 'Topic', data: q }); });
  }));
  const hs = await getDocs(query(collection(db, 'hints'), where('ps', '==', `${sub.p}~${sub.s}`))).catch(() => null);
  hs?.forEach(d => hintsBy.set(d.id, { id: d.id, ...d.data() }));
  await Promise.all(qs.map(async x => { x.sig = await sigOf(x.data); x.key = keyOf(x.p, x.s, x.t, x.q); }));
  sub.qs = qs;
  sub.ok = qs.filter(x => hintsBy.get(x.key)?.sig === x.sig && hintsBy.get(x.key)?.status === 'ok').length;
  sub.flagged = qs.filter(x => hintsBy.get(x.key)?.sig === x.sig && hintsBy.get(x.key)?.status === 'flagged').length;
  sub.todo = qs.length - sub.ok - sub.flagged;
  sub.counted = true;
}

function draw() {
  const counted = subjects.filter(s => s.counted);
  const tot = k => counted.reduce((a, s) => a + (s[k] || 0), 0);
  root.innerHTML = `
    <p class="ha-intro">Show me how gives students up to three steps on a wrong answer, written from the topic's own notes. Hints are written and checked automatically the first time a student asks for one (a few seconds' wait), then kept for everyone, so you only pay for questions students actually get stuck on. Students never see hints the check isn't happy with: they're listed at the bottom to read and approve, edit, or write again. To read a subject's hints before students see them, write it ahead here (about 1p a question in AI credit).</p>
    <div class="ha-bar">
      <button class="btn btn-secondary" id="ha-count">Count every subject</button>
      <button class="btn btn-ghost" id="ha-all" ${running ? 'disabled' : ''}>Write every subject ahead</button>
      ${running ? '<button class="btn btn-ghost" id="ha-stop">Stop</button>' : ''}
      ${counted.length ? `<span style="font-size:0.85rem;color:var(--color-text-muted)">Counted ${counted.length} of ${subjects.length} subjects: <span class="ha-ok">${tot('ok')} checked</span> · <span class="ha-flag">${tot('flagged')} to look at</span> · <span class="ha-todo">${tot('todo')} not written yet</span></span>` : ''}
    </div>
    <div class="ha-prog" id="ha-prog" ${running ? '' : 'hidden'}></div>
    <table class="ha-table"><thead><tr><th>Subject</th><th class="n">Questions</th><th class="n">Checked</th><th class="n">To look at</th><th class="n">Not written yet</th><th></th></tr></thead><tbody>
      ${subjects.map((s, i) => `<tr>
        <td><strong>${esc(s.name)}</strong> <span class="ha-pack">${esc([s.level, s.board].filter(Boolean).join(' '))} · ${esc(s.packName)}</span></td>
        <td class="n">${s.counted ? s.qs.length : '–'}</td>
        <td class="n ha-ok">${s.counted ? s.ok : ''}</td>
        <td class="n ha-flag">${s.counted && s.flagged ? s.flagged : ''}</td>
        <td class="n ha-todo">${s.counted && s.todo ? s.todo : ''}</td>
        <td style="white-space:nowrap;text-align:right">
          ${s.counted ? '' : `<button class="btn btn-ghost" data-count="${i}">Count</button>`}
          ${s.counted && s.todo ? `<button class="btn btn-secondary" data-run="${i}" ${running ? 'disabled' : ''} title="Roughly £${Math.max(1, Math.round(s.todo * 0.01))} of AI credit">Write ahead (${s.todo})</button>` : ''}
          ${s.counted && s.ok ? `<button class="btn btn-ghost" data-read="${i}">Read through</button>` : ''}
        </td></tr>`).join('')}
    </tbody></table>
    <div id="ha-flagged"></div>
    <div id="ha-read"></div>`;
  root.querySelectorAll('[data-count]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Counting…'; await countSubject(subjects[+b.dataset.count]).catch(e => ctx.showToast?.(e.message, 'error')); draw(); });
  root.querySelectorAll('[data-run]').forEach(b => b.onclick = () => run([subjects[+b.dataset.run]]));
  root.querySelectorAll('[data-read]').forEach(b => b.onclick = () => readThrough(subjects[+b.dataset.read]));
  document.getElementById('ha-count').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Counting…';
    for (const s of subjects) if (!s.counted) await countSubject(s).catch(() => {});
    draw();
  };
  document.getElementById('ha-all').onclick = async () => {
    for (const s of subjects) if (!s.counted) await countSubject(s).catch(() => {});
    const n = subjects.reduce((a, s) => a + (s.todo || 0), 0);   // (warns with a rough cost first)
    if (!n) { ctx.showToast?.('Every question has hints already', 'success'); draw(); return; }
    if (!confirm(`Write and check hints for ${n} question${n === 1 ? '' : 's'} now? That's roughly £${Math.max(1, Math.round(n * 0.01))} of AI credit, and it takes a while: keep this page open. You don't need to: hints are written anyway when a student first asks. You can stop at any time and carry on later.`)) { draw(); return; }
    run(subjects.filter(s => s.todo));
  };
  document.getElementById('ha-stop')?.addEventListener('click', () => { if (running) running.stop = true; });
  drawFlagged();
}

// Write and check the missing hints for these subjects, a few at a time
async function run(subs) {
  const jobs = subs.flatMap(s => s.qs.filter(x => { const h = hintsBy.get(x.key); return !(h && h.sig === x.sig && (h.status === 'ok' || h.status === 'flagged')); }).map(x => ({ ...x, sub: s })));
  if (!jobs.length) return;
  running = { stop: false, done: 0, ok: 0, flagged: 0, failed: 0, total: jobs.length };
  draw();
  const prog = () => {
    const el = document.getElementById('ha-prog');
    if (!el) return;
    el.hidden = false;
    el.innerHTML = `<progress max="${running.total}" value="${running.done}"></progress> ${running.done} of ${running.total} · <span class="ha-ok">${running.ok} checked</span> · <span class="ha-flag">${running.flagged} to look at</span>${running.failed ? ` · ${running.failed} couldn't be written (try again later)` : ''}${running.stop ? ' · stopping…' : ''}`;
  };
  prog();
  let next = 0;
  const worker = async () => {
    while (next < jobs.length && !running.stop) {
      const j = jobs[next++];
      try {
        const r = await workerAction('hintAdmin', { p: j.p, s: j.s, t: j.t, q: j.q });
        if (r.status) hintsBy.set(j.key, { id: j.key, p: j.p, s: j.s, t: j.t, q: j.q, sig: r.sig || j.sig, status: r.status, steps: r.steps || [], problems: r.problems || [], qtext: String(j.data.question || j.data.sentence || ''), topicName: j.topicName, subjectName: j.sub.name });
        if (r.status === 'ok') running.ok++; else if (r.status === 'flagged') running.flagged++;
      } catch (e) { running.failed++; console.warn('Hint not written:', j.key, e.message); if (/paused|busy/i.test(e.message)) await new Promise(r => setTimeout(r, 8000)); }
      running.done++; prog();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const r = running; running = null;
  logEvent('content.hints', { target: 'Show me how hints', detail: `Wrote and checked ${r.done} of ${r.total}: ${r.ok} checked, ${r.flagged} to look at${r.failed ? `, ${r.failed} failed` : ''}` });
  for (const s of subs) await countSubject(s).catch(() => {});
  draw();
  ctx.showToast?.(`Hints done: ${r.ok} checked, ${r.flagged} to look at`, 'success');
}

// Flagged hints (the check wasn't happy): read, edit and approve, or write again
async function drawFlagged() {
  const box = document.getElementById('ha-flagged');
  if (!box) return;
  const snap = await getDocs(query(collection(db, 'hints'), where('status', '==', 'flagged'))).catch(() => null);
  const list = [];
  snap?.forEach(d => list.push({ id: d.id, ...d.data() }));
  if (!list.length) { box.innerHTML = ''; return; }
  list.sort((a, b) => (b.at || 0) - (a.at || 0));
  box.innerHTML = `<div class="ha-h">To look at (${list.length})</div>
    <p class="ha-intro">The check wasn't happy with these, so students don't see them yet (they get the answer instead). Edit the steps if they need it and approve, or write them again.</p>
    <div class="ha-list">${list.slice(0, 60).map(h => `<div class="ha-item" data-id="${esc(h.id)}">
      <h4>${esc(h.qtext || 'Question')}</h4>
      <div class="ha-meta">${esc([h.subjectName, h.topicName].filter(Boolean).join(' › '))} · ${h.by === 'live' ? 'written when a student asked' : 'written in Admin'}</div>
      ${(h.problems || []).length ? `<div class="ha-probs">${h.problems.map(esc).join('<br>')}</div>` : ''}
      ${[0, 1, 2].map(i => `<label>Step ${i + 1}</label><textarea data-step="${i}">${esc(h.steps?.[i] || '')}</textarea>`).join('')}
      <div class="ha-acts"><button class="btn btn-primary" data-approve>Approve</button><button class="btn btn-secondary" data-again>Write again</button></div>
    </div>`).join('')}</div>`;
  box.querySelectorAll('.ha-item').forEach(it => {
    const id = it.dataset.id, h = list.find(x => x.id === id);
    it.querySelector('[data-approve]').onclick = async () => {
      const steps = [...it.querySelectorAll('textarea')].map(t => t.value.trim());
      if (steps.some(s => !s)) { ctx.showToast?.('Fill in all three steps first', 'error'); return; }
      try {
        await updateDoc(doc(db, 'hints', id), { steps, status: 'ok', problems: [], approvedBy: ctx.uid || '', approvedAt: Date.now() });
        logEvent('content.hints', { target: 'Show me how hints', detail: `Approved hints for "${String(h.qtext || '').slice(0, 60)}"` });
        hintsBy.set(id, { ...h, steps, status: 'ok' });
        it.remove(); ctx.showToast?.('Approved', 'success');
      } catch (e) { ctx.showToast?.('Could not save: ' + e.message, 'error'); }
    };
    it.querySelector('[data-again]').onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Writing…';
      try {
        const r = await workerAction('hintAdmin', { p: h.p, s: h.s, t: h.t, q: h.q, force: true });
        ctx.showToast?.(r.status === 'ok' ? 'Written and checked' : 'Written, but the check still has a concern', r.status === 'ok' ? 'success' : 'info');
        drawFlagged();
      } catch (err) { ctx.showToast?.(err.message, 'error'); e.target.disabled = false; e.target.textContent = 'Write again'; }
    };
  });
}

// A subject's checked hints, to read through
function readThrough(sub) {
  const box = document.getElementById('ha-read');
  const rows = sub.qs.map(x => ({ x, h: hintsBy.get(x.key) })).filter(r => r.h?.status === 'ok' && r.h.sig === r.x.sig);
  box.innerHTML = `<div class="ha-h">${esc(sub.name)}: checked hints (${rows.length})</div>
    <div class="ha-list">${rows.slice(0, 200).map(({ x, h }) => `<div class="ha-item">
      <h4>${esc(x.data.question || x.data.sentence || '')}</h4>
      <div class="ha-meta">${esc(x.topicName)} · answer: ${esc(x.data.type === 'mcq' ? (x.data.options || []).find(o => o.correct)?.text || '' : x.data.answer ?? '')}</div>
      <ol class="ha-steps">${(h.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      ${(h.wrong || []).length ? `<ul class="ha-wrong">${h.wrong.map((w, i) => `<li>✗ ${redWordsHtml(w.opt, w.words)}<br><span style="color:var(--color-text-muted)">${esc(w.why)}</span>${w.words ? `<button class="btn btn-ghost" data-nored="${esc(x.key)}|${i}" title="If the red words aren't what makes it wrong">Take the red off</button>` : ''}</li>`).join('')}</ul>` : ''}
    </div>`).join('')}</div>`;
  // Red words that aren't the mistake: show the option plain from now on
  box.querySelectorAll('[data-nored]').forEach(b => b.onclick = async () => {
    const [key, i] = b.dataset.nored.split('|'), h = hintsBy.get(key);
    const wrong = h.wrong.map((w, n) => n === +i ? { ...w, words: '' } : w);
    b.disabled = true;
    try {
      await updateDoc(doc(db, 'hints', key), { wrong });
      hintsBy.set(key, { ...h, wrong });
      const em = b.closest('li').querySelector('.ww'); em.replaceWith(em.textContent); b.remove();
      logEvent('content.hints', { target: 'Show me how hints', detail: `Took the red words off an option in "${String(h.qtext || '').slice(0, 60)}"` });
    } catch (e) { b.disabled = false; ctx.showToast?.('Could not save: ' + e.message, 'error'); }
  });
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
