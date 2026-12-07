// ============================================================
// LOBE LIMPET: Admin → Subject requests
// What students and parents asked for when setting up their subjects
// (subject-setup.js): subjects with no Lobe Limpet pack yet, and boards we
// only have another version of. Grouped by level, subject and board, most
// asked first, so the next packs to build are obvious. No names or emails:
// only how many, who (students or parents) and when.
// "Built it" marks a group done; students who asked see "X is here" on
// their hub as soon as a matching pack exists, whatever the status here.
// Tick some and "Copy for Claude": a ready-made brief to paste into a
// Claude chat in the project, which builds the packs the standard way
// (spec topics, notes and 30 questions a topic, answers checked, free
// samples) and marks them built.
// ============================================================

import { db } from './firebase-config.js?v=20261207z2';
import { listPacks } from './packs.js?v=20261207z2';
import { matchPick, normSubject } from './subject-setup.js?v=20261207z2';
import { logEvent } from './log.js?v=20261207z2';
import { collection, getDocs, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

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
  @media (max-width: 640px) { .sr-table .sr-hide { display: none; } }
`;

let state = { show: 'open', rows: [], official: [], sel: new Set() };

export async function loadSubjectRequests(box, { uid, showToast = () => {} } = {}) {
  if (!document.getElementById('sr-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sr-css">${CSS}</style>`);
  box.innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>`;
  try {
    const [snap, packs] = await Promise.all([getDocs(collection(db, 'subjectRequests')), listPacks(uid).catch(() => [])]);
    state.rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    state.official = packs.filter(p => p.official && !p.studentMade);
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
    const open = g.items.filter(r => r.status !== 'done');
    const m = matchPick({ level: g.level, subject: g.subject, board: g.board }, state.official);
    return { ...g, open, status: open.length ? 'open' : 'done', students: g.items.filter(r => r.role === 'student').length,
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
    'Roughly 9p a topic from my admin allowance. Packs go in the shared database, so they appear on dev and live straight away, and students who asked see "Your subject is here" on their hub.', ''];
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
  const nOpen = all.filter(g => g.status === 'open').length, nDone = all.length - nOpen;
  const haveText = g => {
    if (g.m.status === 'ready') return `<span class="sr-have sr-ok">✓ Now on Lobe Limpet: ${esc(g.m.pack.name)}</span>`;
    if (g.m.status === 'close') return `<span class="sr-have">We have: ${esc(g.m.packs.map(p => p.name).join(', '))}</span>`;
    return '';
  };
  box.innerHTML = `<div class="sr-bar">
      <button class="btn btn-sm btn-secondary${state.show === 'open' ? ' on' : ''}" data-sr-show="open">To build (${nOpen})</button>
      <button class="btn btn-sm btn-secondary${state.show === 'done' ? ' on' : ''}" data-sr-show="done">Built (${nDone})</button>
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
          ${haveText(g)}</td>
        <td class="sr-hide">${[g.students ? `${g.students} student${g.students === 1 ? '' : 's'}` : '', g.parents ? `${g.parents} parent${g.parents === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}</td>
        <td class="sr-hide">${esc(day(g.latest))}</td>
        <td style="text-align:right;white-space:nowrap">${g.status === 'open'
          ? `<button class="btn btn-sm btn-primary" data-sr-done="${esc(g.key)}">Built it</button>`
          : `<button class="btn btn-sm btn-ghost" data-sr-open="${esc(g.key)}">Reopen</button>`}</td></tr>`).join('')}
    </tbody></table>` : `<div class="empty-state"><p>${state.show === 'open' ? 'Nothing waiting. When a student or parent asks for a subject we don\'t have, it shows here.' : 'Nothing here yet.'}</p></div>`}
    <p style="color:var(--color-text-muted);font-size:0.8rem;margin-top:12px;line-height:1.5">Students who asked see "Your subject is here" on their hub as soon as a matching Lobe Limpet pack exists (same level, subject and board), whether or not you mark it built here.</p>`;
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
  const mark = async (key, status, btn) => {
    const g = all.find(x => x.key === key); if (!g) return;
    btn.classList.add('loading');
    try {
      const todo = g.items.filter(r => (status === 'done') === (r.status !== 'done'));
      await Promise.all(todo.map(r => updateDoc(doc(db, 'subjectRequests', r.id), { status, doneAt: status === 'done' ? Date.now() : null })));
      todo.forEach(r => { r.status = status; });
      if (status === 'done') state.sel.delete(key);
      logEvent('admin.subject_request', { detail: `${g.level} ${g.subject}${g.board ? ` (${g.board})` : ''}: ${status === 'done' ? 'built' : 'reopened'}` });
      ctx.showToast(status === 'done' ? 'Marked built' : 'Reopened', 'success');
      draw(box, ctx);
    } catch (e) { btn.classList.remove('loading'); ctx.showToast('Could not update: ' + e.message, 'error'); }
  };
  box.querySelectorAll('[data-sr-done]').forEach(b => b.onclick = () => mark(b.dataset.srDone, 'done', b));
  box.querySelectorAll('[data-sr-open]').forEach(b => b.onclick = () => mark(b.dataset.srOpen, 'open', b));
}
