// ============================================================
// LOBE LIMPET: Admin → Subject requests
// What students and parents asked for when setting up their subjects
// (subject-setup.js): subjects with no Lobe Limpet pack yet, and boards we
// only have another version of. Grouped by level, subject and board, most
// asked first, so the next packs to build are obvious. No names or emails:
// how many, who (names, from 8 Dec) and when.
// "Built it" marks a group done; students who asked see "X is here" on
// their hub as soon as a matching pack exists, whatever the status here.
// "Won't build" (8 Dec 2026) marks a group declined, with the choice to
// tell the students who asked: an optional message on each request (msg,
// tell), shown once on their hub (subject-setup.js declinedNotes), and
// optionally emailed to whoever asked (Worker 'subjectRequestEmail', which
// saves emailedAt on each request). "We'll build it" (status planned) and
// "Built it" (done) can tell them the same way.
// Tick some and "Copy for Claude": a ready-made brief to paste into a
// Claude chat in the project, which builds the packs the standard way
// (spec topics, notes and 30 questions a topic, answers checked, free
// samples) and marks them built.
// ============================================================

import { db } from './firebase-config.js?v=20261217y';
import { listPacks } from './packs.js?v=20261217y';
import { matchPick, normSubject } from './subject-setup.js?v=20261217y';
import { logEvent } from './log.js?v=20261217y';
import { workerAction } from './ai.js?v=20261217y';
import { setNavCount } from './shell.js?v=20261217y';
import { collection, getDocs, getDoc, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ms = x => x?.toMillis ? x.toMillis() : (Number(x) || 0);
const day = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const LEVEL_ORDER = ['Year 6', 'KS3', 'GCSE', 'A level', 'National 5', 'Higher', 'Other'];

const CSS = `
  .sr-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; font-family: var(--font-ui); }
  .sr-bar button.on { background: var(--color-primary); color: var(--color-on-primary, #fff); border-color: var(--color-primary); }
  .sr-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  .sr-table th { text-align: left; font-family: var(--font-ui); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted); padding: 6px 8px; border-bottom: 1px solid var(--color-border); }
  .sr-table td { padding: 9px 8px; border-bottom: 1px solid var(--color-border); vertical-align: top; }
  .sr-n { font-family: var(--font-ui); font-weight: 800; font-size: 1.05rem; }
  .sr-sub { color: var(--color-text-muted); font-size: 0.78rem; margin-top: 2px; }
  .sr-have { display: inline-block; margin-top: 4px; font-size: 0.75rem; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--color-primary-glow); color: var(--color-primary); }
  .sr-ok { color: var(--color-success, #2e9e6a); }
  .sr-table input[type=checkbox] { width: 16px; height: 16px; accent-color: var(--color-primary); }
  .sr-copy { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 0 0 12px; padding: 10px 12px; border: 1px dashed var(--color-border); border-radius: 10px; font-size: 0.84rem; color: var(--color-text-muted); }
  .sr-copy .btn { margin-left: auto; }
  .sr-no { color: var(--color-text-muted); }
  .sr-msg { margin-top: 4px; font-size: 0.78rem; color: var(--color-text-muted); font-style: italic; }
  .sr-act { display: inline-flex; gap: 6px; }
  .sr-del { margin-left: 4px; }
  .sr-who { font-size: 0.78rem; color: var(--color-text-muted); margin-top: 2px; line-height: 1.45; }
  .sr-people { list-style: none; margin: 0 0 12px; padding: 0; border: 1px solid var(--color-border); border-radius: 10px; max-height: 190px; overflow-y: auto; }
  .sr-people li { padding: 8px 12px; border-bottom: 1px solid var(--color-border); font-size: 0.86rem; line-height: 1.4; }
  .sr-people li:last-child { border-bottom: 0; }
  .sr-people small { display: block; color: var(--color-text-muted); font-size: 0.78rem; }
  .sr-people .sr-ch { float: right; font-size: 0.75rem; font-weight: 700; color: var(--color-primary); margin-left: 8px; }
  .sr-dlg label.sr-tick { display: flex; gap: 8px; align-items: flex-start; font-size: 0.9rem; margin: 4px 0 10px; cursor: pointer; }
  .sr-dlg textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; border: 1.5px solid var(--color-border); font: inherit; font-size: 0.92rem; min-height: 110px; }
  .sr-dlg .sr-hint { margin: 6px 0 0; font-size: 0.8rem; color: var(--color-text-muted); line-height: 1.5; }
  @media (max-width: 640px) { .sr-table .sr-hide { display: none; } }
`;

let state = { show: 'open', rows: [], official: [], sel: new Set(), people: new Map() };
const person = uid => state.people.get(uid) || { name: '', email: '' };
const nameOf = uid => person(uid).name || person(uid).email || (person(uid).gone ? 'a deleted account' : 'an account with no name');
// Who asked: "Sam Jones" or "Alex Smith (parent, for Jamie)"
// "told in the app, emailed all" for a set of requests
const sentText = list => {
  const told = list.filter(r => r.tell).length, e = list.filter(r => r.emailedAt).length;
  if (!told) return 'not told';
  return `told in the app${e ? `, emailed ${e === list.length ? (e === 1 ? 'them' : 'all') : `${e} of ${list.length}`}` : ', not emailed'}`;
};
const whoText = r => r.role === 'teacher' ? `${nameOf(r.uid)} (teacher)`
  : r.role === 'parent' || r.forUid ? `${nameOf(r.uid)} (parent${r.forUid ? `, for ${nameOf(r.forUid)}` : ', no student chosen'})` : nameOf(r.uid);

export async function loadSubjectRequests(box, { uid, showToast = () => {} } = {}) {
  if (!document.getElementById('sr-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sr-css">${CSS}</style>`);
  box.innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>`;
  try {
    const [snap, packs] = await Promise.all([getDocs(collection(db, 'subjectRequests')), listPacks(uid).catch(() => [])]);
    state.rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    state.official = packs.filter(p => p.official && !p.studentMade);
    // Names and emails of everyone who asked, and the students parents asked for
    const uids = [...new Set(state.rows.flatMap(r => [r.uid, r.forUid]).filter(Boolean))].filter(u => !state.people.has(u));
    await Promise.all(uids.map(async u => {
      try { const d = await getDoc(doc(db, 'users', u)); const x = d.exists() ? d.data() : {}; state.people.set(u, { name: x.name || '', email: x.email || '', gone: !d.exists() }); }
      catch (e) { state.people.set(u, { name: '', email: '' }); }
    }));
  } catch (e) {
    box.innerHTML = `<div class="empty-state"><p>Couldn't load requests: ${esc(e.message)}. Check the new Firestore rules (subjectRequests) are published.</p></div>`;
    return;
  }
  draw(box, { uid, showToast });
}

function groups() {
  const map = new Map();
  for (const r of state.rows) {
    const key = `${r.level}|${normSubject(r.subject)}|${r.board || ''}`;
    const g = map.get(key) || { key, level: r.level, subject: r.subject, board: r.board || '', items: [], latest: 0 };
    g.items.push(r); g.latest = Math.max(g.latest, ms(r.at));
    map.set(key, g);
  }
  return [...map.values()].map(g => {
    const open = g.items.filter(r => r.status !== 'done' && r.status !== 'declined');   // open or planned
    const declined = g.items.filter(r => r.status === 'declined');
    const planned = open.filter(r => r.status === 'planned');
    const m = matchPick({ level: g.level, subject: g.subject, board: g.board }, state.official);
    return { ...g, open, status: open.length ? 'open' : declined.length ? 'declined' : 'done',
      msg: (declined.find(r => r.tell && r.msg) || {}).msg || '', told: declined.filter(r => r.tell).length, declined, planned, unplanned: open.filter(r => r.status !== 'planned'),
      planMsg: (planned.find(r => r.tell && r.msg) || {}).msg || '', students: g.items.filter(r => r.role === 'student').length,
      parents: g.items.filter(r => r.role === 'parent').length, other: g.items.filter(r => r.kind === 'otherBoard').length,
      tiers: [...new Set(g.items.map(r => r.tier).filter(Boolean))], m };
  });
}

// The brief for Claude: what to do, then each requested pack with everything known about it
export function packBrief(list, official = []) {
  const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const name = g => g.level === 'Other' ? g.subject : `${g.level} ${g.subject}`;
  const lines = [`# Lobe Limpet pack requests for Claude (${day})`, '',
    `Please build ${list.length === 1 ? 'this Lobe Limpet pack' : `these ${list.length} Lobe Limpet packs`}, asked for in Admin → Subject requests. Go ahead without checking back unless something is unclear. For each one, the same way as the standard packs (project doc claude/standard-packs.md):`,
    '1. Find the current specification from the exam board (spec code and topic list).',
    '2. Make it in Admin → Revision packs → New Lobe Limpet pack (standard name and description), with the subject inside.',
    "3. Add the specification's topics, then fill every topic with notes and 30 questions (all five types), written for the level and board.",
    '4. Check every answer and rework calculations by hand; fix or delete any that are wrong.',
    '5. Set 2 free sample topics per subject.',
    '6. Mark the request "Built it" in Admin → Subject requests, add the pack to claude/standard-packs.md, and tell me what it cost.',
    '',
    'Roughly 9p a topic from my admin allowance. Packs go in the shared database, so they appear on dev and live straight away, and students who asked see "Your subject is here" on their Home page.', ''];
  list.forEach((g, i) => {
    lines.push(`## ${i + 1}. ${name(g)}${g.board ? ` (${g.board})` : ''}`);
    lines.push(`- Asked by: ${g.items.length} (${[g.students ? `${g.students} student${g.students === 1 ? '' : 's'}` : '', g.parents ? `${g.parents} parent${g.parents === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}), latest ${day_(g.latest)}`);
    if (!g.board && g.level !== 'Other' && !['Year 6', 'KS3'].includes(g.level)) lines.push('- Board: not given. Choose the board most UK schools use for this subject, and say which in your reply.');
    if (g.level === 'National 5' || g.level === 'Higher') lines.push('- Board: SQA');
    if (g.tiers.length) lines.push(`- Tiers mentioned: ${g.tiers.join(', ')} (cover both tiers; mark Higher-only content)`);
    if (g.m.status === 'close') lines.push(`- We already have it on another board: ${g.m.packs.map(p => p.name).join(', ')}. Reuse what fits, but follow this board's spec.`);
    if (g.m.status === 'ready') lines.push(`- Already on Lobe Limpet: ${g.m.pack.name}. Probably just needs marking built.`);
    if (g.other) lines.push(`- ${g.other} took another board's pack in the meantime`);
    lines.push(`- Ref: ${g.key}`, '');
  });
  return lines.join('\n');
}
const day_ = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'unknown';

function draw(box, ctx) {
  const all = groups();
  const list = all.filter(g => state.show === 'all' || g.status === state.show)
    .sort((a, b) => b.items.length - a.items.length || b.latest - a.latest || LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
  const nOpen = all.filter(g => g.status === 'open').length, nDone = all.filter(g => g.status === 'done').length;
  const nNo = all.filter(g => g.status === 'declined').length;
  setNavCount('nav-requests-count', nOpen);   // the orange count in the sidebar
  const haveText = g => {
    if (g.m.status === 'ready') return `<span class="sr-have sr-ok">✓ Now on Lobe Limpet: ${esc(g.m.pack.name)}</span>`;
    if (g.m.status === 'close') return `<span class="sr-have">We have: ${esc(g.m.packs.map(p => p.name).join(', '))}</span>`;
    return '';
  };
  box.innerHTML = `<div class="sr-bar">
      <button class="btn btn-sm btn-secondary${state.show === 'open' ? ' on' : ''}" data-sr-show="open">To build (${nOpen})</button>
      <button class="btn btn-sm btn-secondary${state.show === 'done' ? ' on' : ''}" data-sr-show="done">Built (${nDone})</button>
      <button class="btn btn-sm btn-secondary${state.show === 'declined' ? ' on' : ''}" data-sr-show="declined">Won't build (${nNo})</button>
      <button class="btn btn-sm btn-secondary${state.show === 'all' ? ' on' : ''}" data-sr-show="all">All</button>
      <span style="color:var(--color-text-muted);font-size:0.82rem;margin-left:auto">${state.rows.length} request${state.rows.length === 1 ? '' : 's'} from ${new Set(state.rows.map(r => r.forUid || r.uid)).size} student${new Set(state.rows.map(r => r.forUid || r.uid)).size === 1 ? '' : 's'}</span>
    </div>
    ${state.show !== 'done' && list.some(g => g.status === 'open') ? `<div class="sr-copy"><span>Tick the ones to build, then paste the brief into a Claude chat in this project. Claude builds them and marks them built.</span>
      <button class="btn btn-sm btn-primary" id="sr-copy" ${state.sel.size ? '' : 'disabled'}>Copy for Claude${state.sel.size ? ` (${state.sel.size})` : ''}</button></div>` : ''}
    ${list.length ? `<table class="sr-table"><thead><tr><th></th><th>Asked</th><th>Subject</th><th class="sr-hide">Who</th><th class="sr-hide">Latest</th><th></th></tr></thead><tbody>
      ${list.map(g => `<tr>
        <td>${g.status === 'open' ? `<input type="checkbox" data-sr-sel="${esc(g.key)}" ${state.sel.has(g.key) ? 'checked' : ''} aria-label="Choose ${esc(g.subject)}">` : ''}</td>
        <td><span class="sr-n">${g.items.length}</span></td>
        <td><b>${esc(g.level === 'Other' ? g.subject : `${g.level} ${g.subject}`)}</b>${g.board ? ` · ${esc(g.board)}` : ' · <span style="color:var(--color-text-muted)">board not given</span>'}
          ${g.other ? `<div class="sr-sub">${g.other} took another board's pack meanwhile</div>` : ''}
          ${g.tiers.length ? `<div class="sr-sub">Tier: ${esc(g.tiers.join(', '))}</div>` : ''}
          ${haveText(g)}
          ${g.status === 'open' && g.planned.length ? `<div class="sr-msg">We'll build it${g.unplanned.length ? ` (${g.planned.length} of ${g.open.length} told)` : ''} · ${sentText(g.planned)}${g.planMsg ? `: “${esc(g.planMsg)}”` : ''}</div>` : ''}
          ${g.status === 'done' ? `<div class="sr-msg">Built · ${sentText(g.items.filter(r => r.status === 'done'))}</div>` : ''}
          ${g.status === 'declined' ? `<div class="sr-msg">Won't build · ${g.told ? `told on their Home page${(() => { const e = g.declined.filter(r => r.emailedAt).length; return e ? `, emailed ${e === g.declined.length ? (e === 1 ? 'them' : 'all') : `${e} of ${g.declined.length}`}` : ', not emailed'; })()}: “${esc(g.msg)}”` : 'not told'}</div>` : ''}</td>
        <td class="sr-hide">${[g.students ? `${g.students} student${g.students === 1 ? '' : 's'}` : '', g.parents ? `${g.parents} parent${g.parents === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}
          <div class="sr-who">${g.items.map(r => esc(whoText(r))).join('<br>')}</div></td>
        <td class="sr-hide">${esc(day(g.latest))}</td>
        <td style="text-align:right;white-space:nowrap">${g.status === 'open'
          ? `<span class="sr-act">${g.unplanned.length ? `<button class="btn btn-sm btn-secondary" data-sr-plan="${esc(g.key)}" title="Tell them it's on its way">We'll build it</button>` : ''}<button class="btn btn-sm btn-ghost" data-sr-no="${esc(g.key)}">Won't build</button><button class="btn btn-sm btn-primary" data-sr-done="${esc(g.key)}">Built it</button></span>`
          : `<button class="btn btn-sm btn-ghost" data-sr-open="${esc(g.key)}">Reopen</button>`}
          <button class="btn btn-sm btn-ghost sr-del" data-sr-del="${esc(g.key)}" title="Delete these requests for good" aria-label="Delete">🗑</button></td></tr>`).join('')}
    </tbody></table>` : `<div class="empty-state"><p>${state.show === 'open' ? 'Nothing waiting. When a student or parent asks for a subject we don\'t have, it shows here.' : state.show === 'declined' ? 'Nothing marked won\'t build.' : 'Nothing here yet.'}</p></div>`}
    <p style="color:var(--color-text-muted);font-size:0.8rem;margin-top:12px;line-height:1.5">We'll build it, Built it and Won't build can each tell the people who asked, in the app (a note on the student's Home page, and "Subjects you asked for" on a parent's or teacher's home page) and by email. Students also see "Your subject is here" as soon as a matching Lobe Limpet pack exists (same level, subject and board), whether or not you mark it built. Reopen takes the app notes back (emails already sent can't be).</p>`;
  box.querySelectorAll('[data-sr-show]').forEach(b => b.onclick = () => { state.show = b.dataset.srShow; draw(box, ctx); });
  box.querySelectorAll('[data-sr-sel]').forEach(c => c.onchange = () => { c.checked ? state.sel.add(c.dataset.srSel) : state.sel.delete(c.dataset.srSel); draw(box, ctx); });
  box.querySelector('#sr-copy')?.addEventListener('click', async () => {
    const chosen = all.filter(g => state.sel.has(g.key) && g.status === 'open')
      .sort((a, b) => b.items.length - a.items.length || b.latest - a.latest);
    if (!chosen.length) return;
    const text = packBrief(chosen, state.official);
    try { await navigator.clipboard.writeText(text); ctx.showToast(`Copied ${chosen.length} for Claude. Paste it into a Claude chat in this project.`, 'success'); }
    catch (e) {
      // Browser blocked the clipboard: show it to copy by hand
      box.querySelector('#sr-brief')?.remove();
      box.insertAdjacentHTML('afterbegin', `<textarea id="sr-brief" style="width:100%;min-height:220px;margin-bottom:10px;font:0.8rem monospace">${esc(text)}</textarea>`);
      box.querySelector('#sr-brief').select();
      ctx.showToast("Couldn't copy automatically: select the text and copy it.", 'info');
    }
  });
  // status: planned (we'll build it), done (built), declined (won't build), each
  // with extra { tell, email, msg }; or open (reopen)
  const mark = async (key, status, btn, extra = {}) => {
    const g = all.find(x => x.key === key); if (!g) return false;
    btn?.classList.add('loading');
    try {
      const todo = status === 'open' ? g.items.filter(r => r.status === 'done' || r.status === 'declined')
        : status === 'planned' ? g.unplanned : g.open;
      const msg = status !== 'open' && extra.tell ? String(extra.msg || '').trim().slice(0, 500) : '';
      const ch = { status, doneAt: status === 'open' ? null : Date.now(), msg, tell: !!msg, emailedAt: null };
      await Promise.all(todo.map(r => updateDoc(doc(db, 'subjectRequests', r.id), ch)));
      todo.forEach(r => Object.assign(r, ch));
      if (status === 'done' || status === 'declined') state.sel.delete(key);
      const word = { planned: "we'll build it", done: 'built', declined: "won't build", open: 'reopened' }[status];
      logEvent('admin.subject_request', { detail: `${g.level} ${g.subject}${g.board ? ` (${g.board})` : ''}: ${word}${status === 'open' ? '' : msg ? ` (told ${todo.length})` : ' (not told)'}` });
      const Word = { planned: "Marked we'll build it", done: 'Marked built', declined: "Marked won't build", open: 'Reopened' }[status];
      let note = msg ? `${Word}. They'll see it in the app.` : Word;
      if (msg && extra.email) {
        try {
          const res = await workerAction('subjectRequestEmail', { ids: todo.map(r => r.id) });
          const now = Date.now();
          (res.sent || []).forEach(x => { const r = todo.find(y => y.id === x.id); if (r) r.emailedAt = now; });
          const why = [...new Set((res.skipped || []).map(x => x.why))];
          note = `${Word}. Emailed ${(res.sent || []).length} of ${todo.length}${why.length ? ` (not sent: ${why.join(', ')})` : ''}, and it's in the app too.`;
        } catch (e) { note = `${Word} and it's in the app, but the emails didn't send: ${e.message}`; }
      }
      ctx.showToast(note, 'success');
      draw(box, ctx);
      return true;
    } catch (e) { btn?.classList.remove('loading'); ctx.showToast('Could not update: ' + e.message, 'error'); return false; }
  };
  const open = (k, kind) => { const g = all.find(x => x.key === k); if (g) notifyDialog(g, kind, (extra, btn) => mark(g.key, kind, btn, extra)); };
  box.querySelectorAll('[data-sr-plan]').forEach(b => b.onclick = () => open(b.dataset.srPlan, 'planned'));
  box.querySelectorAll('[data-sr-done]').forEach(b => b.onclick = () => open(b.dataset.srDone, 'done'));
  box.querySelectorAll('[data-sr-no]').forEach(b => b.onclick = () => open(b.dataset.srNo, 'declined'));
  box.querySelectorAll('[data-sr-open]').forEach(b => b.onclick = () => mark(b.dataset.srOpen, 'open', b));
  // Delete: a second tap to be sure. Removes every request in the row (no one is told)
  box.querySelectorAll('[data-sr-del]').forEach(b => b.onclick = async () => {
    const g = all.find(x => x.key === b.dataset.srDel); if (!g) return;
    if (!b.dataset.sure) {
      b.dataset.sure = '1'; b.textContent = `Delete ${g.items.length === 1 ? 'it' : `all ${g.items.length}`}?`; b.classList.add('btn-danger');
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '🗑'; b.classList.remove('btn-danger'); } }, 4000);
      return;
    }
    b.classList.add('loading');
    try {
      await Promise.all(g.items.map(r => deleteDoc(doc(db, 'subjectRequests', r.id))));
      state.rows = state.rows.filter(r => !g.items.includes(r)); state.sel.delete(g.key);
      logEvent('admin.subject_request', { detail: `${g.level} ${g.subject}${g.board ? ` (${g.board})` : ''}: deleted ${g.items.length}` });
      ctx.showToast(`Deleted ${g.items.length} request${g.items.length === 1 ? '' : 's'}`, 'success');
      draw(box, ctx);
    } catch (e) { b.classList.remove('loading'); ctx.showToast('Could not delete: ' + e.message, 'error'); }
  });
}

// Starting messages, in Lobe Limpet's voice
const nameText = g => `${g.board ? `${g.board} ` : ''}${g.level === 'Other' ? g.subject : `${g.level} ${g.subject}`}`;
export function planText(g) {
  return `Good news: we're making a ${nameText(g)} pack, with notes and questions for every topic. We'll let you know as soon as it's ready.`;
}
export function builtText(g) {
  const pack = g.m?.status === 'ready' ? g.m.pack.name : nameText(g);
  return `Good news: ${pack} is now on Lobe Limpet, with notes and questions for every topic. Thank you for asking for it.`;
}
export function declineText(g) {
  const name = `${g.board ? `${g.board} ` : ''}${g.level === 'Other' ? g.subject : `${g.level} ${g.subject}`}`;
  const close = g.m?.status === 'close' ? g.m.packs.map(p => p.name) : [];
  return `Thanks for asking for ${name}. We're not able to make a pack for it just yet.`
    + (close.length ? ` Our ${close.join(' and ')} pack${close.length === 1 ? '' : 's'} cover${close.length === 1 ? 's' : ''} a lot of the same ground, so ${close.length === 1 ? 'it' : 'one'} may help in the meantime, and you can make your own topics from your class notes.`
      : ' In the meantime, you can make your own topics from your class notes.');
}

const KIND = {
  planned: { title: "We'll build it", intro: "It stays in To build (and in Copy for Claude), marked as planned.", text: planText, verb: "We'll build it" },
  done: { title: 'Built', intro: 'It moves to Built.', text: builtText, verb: 'Built it' },
  declined: { title: "Won't build", intro: "It moves to Won't build and leaves the Copy for Claude list. Reopen any time.", text: declineText, verb: "Won't build" },
};
function notifyDialog(g, kind, onSave) {
  document.getElementById('sr-dlg')?.remove();
  const K = KIND[kind];
  const reqs = kind === 'planned' ? g.unplanned : g.open;
  const n = reqs.length;
  const who = n === 1 ? 'the 1 person who asked' : `the ${n} people who asked`;
  const title = `${g.level === 'Other' ? g.subject : `${g.level} ${g.subject}`}${g.board ? ` · ${g.board}` : ''}`;
  const noPack = kind === 'done' && g.m?.status !== 'ready'
    ? `<p class="sr-hint" style="margin:0 0 12px;color:#9a4b05">No matching Lobe Limpet pack found yet (same level, subject and board), so the app won't show it as ready. Check the pack's name, level and board, or mark it built once it's there.</p>` : '';
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay open sr-dlg" id="sr-dlg" role="dialog" aria-modal="true" aria-labelledby="sr-dlg-t">
    <div class="modal" style="max-width:540px">
      <div class="modal-header"><div class="modal-title" id="sr-dlg-t">${esc(K.title)}: ${esc(title)}</div>
        <button class="modal-close" data-sr-x aria-label="Close">✕</button></div>
      <p class="sr-hint" style="margin:0 0 12px">${esc(K.intro)}</p>${noPack}
      <label class="sr-tick"><input type="checkbox" id="sr-tell" checked> <span><b>Tell ${esc(who)}</b><br><span class="sr-hint" style="margin:0">In the app: a note on the student's Home page (shown once), and under "Subjects you asked for" on a parent's or teacher's home page.</span></span></label>
      <div id="sr-msgbox">
        <label class="sr-tick" style="margin-left:24px"><input type="checkbox" id="sr-email" checked> <span><b>Email them too</b><br><span class="sr-hint" style="margin:0">To whoever asked: the student, or the parent who asked for them. From Lobe Limpet, replies to support@.</span></span></label>
        <ul class="sr-people" id="sr-people"></ul>
        <textarea id="sr-text" maxlength="500" aria-label="Message">${esc(K.text(g))}</textarea>
        <p class="sr-hint">Up to 500 characters. Signed "Lobe Limpet".</p></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px;">
        <button class="btn btn-ghost" data-sr-x>Cancel</button>
        <button class="btn btn-primary" id="sr-save">${esc(K.verb)}</button></div>
    </div></div>`);
  const dlg = document.getElementById('sr-dlg');
  const close = () => dlg.remove();
  dlg.querySelectorAll('[data-sr-x]').forEach(b => b.onclick = close);
  dlg.onclick = e => { if (e.target === dlg) close(); };
  dlg.onkeydown = e => { if (e.key === 'Escape') close(); };
  const tell = dlg.querySelector('#sr-tell'), mail = dlg.querySelector('#sr-email'), save = dlg.querySelector('#sr-save');
  // Each person and how they'll hear: email (whoever asked), the student's hub,
  // and "Subjects you asked for" on a parent's or teacher's home
  const people = () => reqs.map(r => {
    const em = person(r.uid).email;
    const email = mail.checked ? (em ? `email to ${esc(em)}` : 'no email address') : '';
    let who, how;
    if (r.role === 'teacher') { who = 'teacher'; how = [email, 'their home page']; }
    else if (r.role === 'parent' || r.forUid) {
      who = r.forUid ? `parent, for ${esc(nameOf(r.forUid))}` : 'parent, no student chosen';
      how = [email, 'their home page', r.forUid && !person(r.forUid).gone ? `Home page note for ${esc(nameOf(r.forUid))}` : ''];
    } else { who = 'student'; how = [email, 'hub note']; }
    return `<li><span class="sr-ch">${email && em ? '✉️ + app' : 'app'}</span><b>${esc(nameOf(r.uid))}</b> · ${who}<small>${how.filter(Boolean).join(' · ')}</small></li>`;
  }).join('');
  const sync = () => {
    dlg.querySelector('#sr-msgbox').style.display = tell.checked ? '' : 'none';
    dlg.querySelector('#sr-people').innerHTML = people();
    save.textContent = !tell.checked ? K.verb : mail.checked ? `${K.verb}, tell and email` : `${K.verb} and tell them`;
  };
  tell.onchange = sync; mail.onchange = sync; sync();
  save.onclick = async () => {
    const msg = dlg.querySelector('#sr-text').value.trim();
    if (tell.checked && !msg) { dlg.querySelector('#sr-text').focus(); return; }
    if (await onSave({ tell: tell.checked, email: tell.checked && mail.checked, msg }, save)) close();
  };
  dlg.querySelector(tell.checked ? '#sr-text' : '#sr-save').focus();
}
