// ============================================================
// LOBE LIMPET: Admin → Reports → Content created
// How much each person has made in their own packs over a period:
// packs, subjects, topics, notes, questions and flashcard sets, with
// what they made and then deleted shown separately.
//
// Counted from the content itself (not the activity log), using each
// item's createdAt:
//   - packs, subjects and topics by their createdAt
//   - notes = the notes in topics made in the period
//   - questions by their own createdAt, in any topic (so questions added
//     to an older topic count too); flashcard questions are left out,
//     because they're rebuilt from the cards on every save
//   - flashcard sets (cardSet topics) and their cards
//   - deleted: subjects/topics in Recently deleted holding packs, and
//     whole packs in Recently deleted, that were made in the period
// Not counted as made: official packs, community library copies, and
// copies of other packs (copiedFrom / sharedFrom), whose contents keep
// their original dates. Copies made in the period are shown as "copied".
// ============================================================

import { db } from './firebase-config.js?v=20261221b';
import { primaryRole } from './auth.js?v=20261221b';
import {
  collection, getDocs, getCountFromServer, query, where, Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const DAY = 86400000;
const ms = v => v?.toMillis?.() ?? (typeof v === 'number' ? v : (v?.seconds ? v.seconds * 1000 : 0));
const notesOf = d => (d?.keyPoints || []).reduce((a, g) => a + (g && g.points ? g.points.length : 1), 0);
// "2 Dec", with the year if it isn't this year
const dateText = t => { const d = new Date(t); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
// Admin's content editor at a pack, subject or topic (opens in a new tab, so this report stays)
const openHref = (packId, subjectId, topicId) => `admin.html?${new URLSearchParams({ open: packId, ...(subjectId ? { subject: subjectId } : {}), ...(topicId ? { topic: topicId } : {}) })}`;
const fmt = n => Number(n || 0).toLocaleString('en-GB');

export const PERIODS = [
  ['today', 'Today'], ['yesterday', 'Yesterday'],
  ['week', 'This week'], ['lastweek', 'Last week'],
  ['month', 'This month'], ['lastmonth', 'Last month'],
  ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'],
  ['quarter', 'This quarter'], ['lastquarter', 'Last quarter'],
  ['year', 'This year'], ['lastyear', 'Last year'],
  ['all', 'All time'], ['custom', 'Choose dates'],
];
// Weeks start on Monday (UK)
export function rangeOf(p, fromVal, toVal) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const today = new Date(y, m, now.getDate()).getTime(), end = today + DAY;
  const monday = today - ((now.getDay() + 6) % 7) * DAY;
  const q = Math.floor(m / 3) * 3;
  switch (p) {
    case 'today': return { from: today, to: end };
    case 'yesterday': return { from: today - DAY, to: today };
    case 'week': return { from: monday, to: end };
    case 'lastweek': return { from: monday - 7 * DAY, to: monday };
    case 'month': return { from: new Date(y, m, 1).getTime(), to: end };
    case 'lastmonth': return { from: new Date(y, m - 1, 1).getTime(), to: new Date(y, m, 1).getTime() };
    case '7': case '30': case '90': return { from: today - (Number(p) - 1) * DAY, to: end };
    case 'quarter': return { from: new Date(y, q, 1).getTime(), to: end };
    case 'lastquarter': return { from: new Date(y, q - 3, 1).getTime(), to: new Date(y, q, 1).getTime() };
    case 'year': return { from: new Date(y, 0, 1).getTime(), to: end };
    case 'lastyear': return { from: new Date(y - 1, 0, 1).getTime(), to: new Date(y, 0, 1).getTime() };
    case 'all': return { from: 0, to: end, all: true };
  }
  const from = fromVal ? new Date(fromVal + 'T00:00:00').getTime() : today - 29 * DAY;
  const to = toVal ? new Date(toVal + 'T00:00:00').getTime() + DAY : end;
  return { from, to };
}
const blank = () => ({ packs: 0, copied: 0, subjects: 0, topics: 0, notes: 0, questions: 0, sets: 0, cards: 0, delTopics: 0, delQuestions: 0, last: 0, where: {} });
const anyMade = r => r.packs || r.subjects || r.topics || r.questions || r.sets || r.copied || r.delTopics || r.delQuestions;

// Run async jobs a few at a time
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

const state = { users: null, packs: null, rows: [], period: 'month', from: '', to: '', search: '', admins: false, open: new Set(), openSub: new Set(), busy: false, range: null };

export async function loadContentMade(el) {
  if (!el.dataset.on) { el.dataset.on = '1'; el.innerHTML = shellHtml(); wire(el); addCss(); }
  await run(el);
}

function shellHtml() {
  return `
    <div class="cm-filters">
      <label class="cm-f"><span>Period</span><select id="cm-period">${PERIODS.map(([k, l]) => `<option value="${k}"${k === state.period ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="cm-f cm-dates cm-off"><span>From</span><input type="date" id="cm-from"></label>
      <label class="cm-f cm-dates cm-off"><span>To</span><input type="date" id="cm-to"></label>
      <label class="cm-f cm-search"><span>Search</span><input type="search" id="cm-search" placeholder="Name or email"></label>
      <label class="cm-check"><input type="checkbox" id="cm-admins"> Include admins</label>
      <span class="cm-btns"><button class="btn btn-ghost btn-sm" id="cm-refresh"><i data-icon="refresh-cw"></i> Refresh</button><button class="btn btn-secondary btn-sm" id="cm-export"><i data-icon="file-text"></i> Export</button></span>
    </div>
    <div id="cm-status" class="cm-status"></div>
    <div id="cm-tiles" class="cm-tiles"></div>
    <div id="cm-list"></div>`;
}

function wire(el) {
  const $ = id => el.querySelector('#' + id);
  $('cm-period').onchange = () => {
    state.period = $('cm-period').value;
    const custom = state.period === 'custom';
    el.querySelectorAll('.cm-dates').forEach(d => d.classList.toggle('cm-off', !custom));
    if (custom) {
      const r0 = state.range && !state.range.all ? state.range : rangeOf('30');
      const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      if (!$('cm-from').value) $('cm-from').value = state.from = iso(r0.from);
      if (!$('cm-to').value) $('cm-to').value = state.to = iso(r0.to - DAY);
    }
    run(el);
  };
  $('cm-from').onchange = () => { state.from = $('cm-from').value; run(el); };
  $('cm-to').onchange = () => { state.to = $('cm-to').value; run(el); };
  let t; $('cm-search').oninput = () => { clearTimeout(t); t = setTimeout(() => { state.search = $('cm-search').value.trim().toLowerCase(); render(el); }, 150); };
  $('cm-admins').onchange = () => { state.admins = $('cm-admins').checked; render(el); };
  $('cm-refresh').onclick = () => { state.users = null; state.packs = null; run(el); };
  $('cm-export').onclick = () => exportCsv();
  el.querySelector('#cm-list').addEventListener('click', e => {
    if (e.target.closest('a')) return;   // Open links go to the content
    const sub = e.target.closest('[data-sub]');
    if (sub) { const k = sub.dataset.sub; state.openSub.has(k) ? state.openSub.delete(k) : state.openSub.add(k); render(el); return; }
    const r = e.target.closest('[data-uid]'); if (!r) return;
    const uid = r.dataset.uid; state.open.has(uid) ? state.open.delete(uid) : state.open.add(uid); render(el);
  });
}

async function run(el) {
  if (state.busy) return;
  state.busy = true;
  const status = el.querySelector('#cm-status');
  const say = t => { status.textContent = t; };
  el.querySelector('#cm-list').innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>`;
  el.querySelector('#cm-tiles').innerHTML = '';
  try {
    const range = rangeOf(state.period, state.from, state.to);
    state.range = range;
    const tsFrom = Timestamp.fromMillis(range.from), tsTo = Timestamp.fromMillis(range.to);
    const inRange = v => { const m = ms(v); return m >= range.from && m < range.to; };
    say('Loading people and packs…');
    if (!state.users) {
      const us = await getDocs(collection(db, 'users'));
      state.users = {}; us.forEach(d => { state.users[d.id] = d.data(); });
    }
    if (!state.packs) {
      const ps = await getDocs(collection(db, 'content'));
      state.packs = []; ps.forEach(d => state.packs.push({ id: d.id, ...d.data() }));
    }
    // Own packs only: not official, not published library copies
    const packs = state.packs.filter(p => p.ownerUid && p.visibility !== 'library' && p.visibility !== 'official');
    const by = {};
    const rowOf = uid => (by[uid] ||= blank());
    const seen = (r, v) => { const m = ms(v); if (m > r.last) r.last = m; };
    const whereOf = (r, label) => (r.where[label] ||= { topics: 0, notes: 0, questions: 0, sets: 0, cards: 0, del: 0, made: 0, items: [] });
    // When a breakdown row's subject was made (else its earliest topic)
    const madeAt = (w, v) => { const m = ms(v); if (m && (!w.made || m < w.made)) w.made = m; return w; };
    let done = 0;
    await pool(packs, 6, async p => {
      const r = rowOf(p.ownerUid);
      const deleted = !!(p.binned && p.binned.at);
      const copy = !!(p.copiedFrom || p.sharedFrom);
      const packName = deleted && p.binFor ? (p.binFor.packName || 'a pack') : (p.name || 'Untitled pack');
      if (!deleted && inRange(p.createdAt)) { copy ? r.copied++ : r.packs++; seen(r, p.createdAt); }
      const subs = await getDocs(collection(db, `content/${p.id}/subjects`)).catch(() => null);
      const subDocs = subs ? subs.docs : [];
      await pool(subDocs, 4, async s => {
        const sd = s.data();
        if (!deleted && !copy && !sd.copiedFrom && inRange(sd.createdAt) && !p.binFor) { r.subjects++; seen(r, sd.createdAt); }
        const tops = await getDocs(collection(db, `content/${p.id}/subjects/${s.id}/topics`)).catch(() => null);
        const label = `${packName} › ${sd.name || 'Subject'}`;
        const subjMade = ms(sd.createdAt) || ms(p.binFor?.subjectData?.createdAt);
        const W = () => { const w = whereOf(r, label); if (subjMade) w.made = subjMade; w.packId = p.id; w.subjectId = s.id; w.binned = deleted; return w; };
        await pool(tops ? tops.docs : [], 6, async t => {
          const td = t.data();
          const madeNow = inRange(td.createdAt);
          // One line per topic, for the subject's own breakdown
          const item = x => W().items.push({ name: td.name || 'Topic', topicId: t.id, made: ms(td.createdAt), notes: 0, questions: 0, sets: 0, cards: 0, del: 0, older: !madeNow, ...x });
          if (td.cardSet) {
            if (madeNow && !copy) {
              if (deleted) { r.delTopics++; madeAt(W(), td.createdAt).del++; item({ del: 1 }); }
              else { r.sets++; r.cards += (td.cards || []).length; const w = madeAt(W(), td.createdAt); w.sets++; w.cards += (td.cards || []).length; item({ sets: 1, cards: (td.cards || []).length }); }
              seen(r, td.createdAt);
            }
            return;
          }
          // Questions made in the period, in this topic (any topic age)
          const qn = copy ? 0 : await getCountFromServer(query(collection(db, `content/${p.id}/subjects/${s.id}/topics/${t.id}/questions`),
            where('createdAt', '>=', tsFrom), where('createdAt', '<', tsTo))).then(c => c.data().count).catch(() => 0);
          if (deleted) {
            if (madeNow) { r.delTopics++; madeAt(W(), td.createdAt).del++; seen(r, td.createdAt); }
            r.delQuestions += qn;
            if (madeNow || qn) item({ del: madeNow ? 1 : 0, delQuestions: qn });
            return;
          }
          const n = madeNow && !copy ? notesOf(td) : 0;
          if (madeNow && !copy) {
            r.topics++; r.notes += n; seen(r, td.createdAt);
            const w = madeAt(W(), td.createdAt); w.topics++; w.notes += n;
          }
          if (qn) { r.questions += qn; madeAt(W(), td.createdAt).questions += qn; }
          if ((madeNow && !copy) || qn) item({ notes: n, questions: qn });
        });
      });
      done++; if (done % 5 === 0 || done === packs.length) say(`Checking packs… ${done} of ${packs.length}`);
    });
    state.rows = Object.entries(by).filter(([, r]) => anyMade(r)).map(([uid, r]) => ({ uid, ...r }));
    const when = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    say(`${range.all ? 'All time, up to ' + when(range.to - DAY) : range.to - range.from === DAY ? when(range.from) : `${when(range.from)} to ${when(range.to - DAY)}`} · checked ${fmt(packs.length)} own packs`);
    render(el);
  } catch (e) {
    say('');
    el.querySelector('#cm-list').innerHTML = `<div class="empty-state"><h3>Couldn't count content</h3><p>${esc(e.message)}</p></div>`;
  } finally { state.busy = false; }
}

function personOf(uid) {
  const u = state.users?.[uid] || {};
  const roles = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role || 'student'];
  return { name: u.name || u.email || 'Unknown', email: u.email || '', role: primaryRole(roles), admin: roles.includes('admin') };
}

function visibleRows() {
  return state.rows
    .map(r => ({ ...r, p: personOf(r.uid) }))
    .filter(r => (state.admins || !r.p.admin) && (!state.search || `${r.p.name} ${r.p.email}`.toLowerCase().includes(state.search)))
    .sort((a, b) => (b.questions + b.notes + b.cards) - (a.questions + a.notes + a.cards) || b.last - a.last);
}

function render(el) {
  const bar = document.querySelector('.topbar');
  el.style.setProperty('--cm-top', `${bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0}px`);
  const rows = visibleRows();
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  el.querySelector('#cm-tiles').innerHTML = [
    [rows.length, rows.length === 1 ? 'person made content' : 'people made content'],
    [sum('topics'), 'topics'], [sum('notes'), 'notes'], [sum('questions'), 'questions'], [sum('sets'), 'flashcard sets'],
  ].map(([v, l]) => `<div class="cm-tile"><b>${fmt(v)}</b><span>${l}</span></div>`).join('');
  const box = el.querySelector('#cm-list');
  if (!rows.length) {
    box.innerHTML = `<div class="empty-state"><h3>Nothing made in this period</h3><p>${state.rows.length && !state.admins ? 'Only admins made content. Tick "Include admins" to see it.' : 'Try a longer period.'}</p></div>`;
    return;
  }
  const num = (v, cls = '') => `<td class="cm-n${cls}">${v ? fmt(v) : '<span class="cm-zero">0</span>'}</td>`;
  box.innerHTML = `<div class="cm-wrap"><table class="log-table cm-table"><thead><tr>
      <th>Who</th><th class="cm-n">Packs</th><th class="cm-n">Subjects</th><th class="cm-n">Topics</th><th class="cm-n">Notes</th><th class="cm-n">Questions</th><th class="cm-n">Flashcards</th><th class="cm-n">Deleted</th><th class="hide-sm" title="For a person: when they last made something. For a pack › subject row: when that subject was made.">Made</th>
    </tr></thead><tbody>${rows.map(r => {
      const open = state.open.has(r.uid);
      const packs = r.packs + (r.copied ? `<small class="cm-sub" title="Copies of other packs">+${r.copied} copied</small>` : '');
      const cards = r.sets ? `${fmt(r.sets)}<small class="cm-sub">${fmt(r.cards)} cards</small>` : '<span class="cm-zero">0</span>';
      const del = r.delTopics || r.delQuestions ? `${fmt(r.delTopics)} topic${r.delTopics === 1 ? '' : 's'}${r.delQuestions ? `<small class="cm-sub">${fmt(r.delQuestions)} questions</small>` : ''}` : '<span class="cm-zero">0</span>';
      const cardsCell = (sets, cards) => `<td class="cm-n">${sets ? `${fmt(sets)}<small class="cm-sub">${fmt(cards)} cards</small>` : '<span class="cm-zero">0</span>'}</td>`;
      const topicRows = (w, key) => !state.openSub.has(key) ? '' : w.items.slice().sort((a, b) => (b.made || 0) - (a.made || 0)).map(t =>
        `<tr class="cm-topic"><td class="cm-tname"><a class="cm-link" href="${openHref(w.packId, w.subjectId, t.topicId)}" target="_blank" rel="noopener" title="Open this topic${w.binned ? ' (in Recently deleted)' : ''}">${esc(t.name)}</a>${t.older ? '<small class="cm-sub">Older topic: only questions added in this period</small>' : ''}${t.delQuestions ? `<small class="cm-sub">${fmt(t.delQuestions)} questions, deleted</small>` : ''}</td><td></td><td></td>${num(t.older || t.del || t.sets ? 0 : 1)}${num(t.notes)}${num(t.questions)}${cardsCell(t.sets, t.cards)}${num(t.del)}<td class="hide-sm cm-when" title="When this topic was made">${t.made ? dateText(t.made) : ''}</td></tr>`).join('');
      const detail = !open ? '' : (Object.entries(r.where).sort((a, b) => (b[1].made || 0) - (a[1].made || 0)).map(([k, w]) => {
        const key = `${r.uid}|${k}`, subOpen = state.openSub.has(key), latest = Math.max(0, ...w.items.map(t => t.made || 0));
        return `<tr class="cm-detail${subOpen ? ' open' : ''}" data-sub="${esc(key)}" title="${subOpen ? 'Hide' : 'Show'} topics"><td class="cm-where"><span class="cm-caret">${subOpen ? '▾' : '▸'}</span>${esc(k)}<a class="cm-open" href="${openHref(w.packId, w.subjectId)}" target="_blank" rel="noopener" title="Open this subject${w.binned ? ' (in Recently deleted)' : ''}">Open ↗</a></td><td></td><td></td>${num(w.topics)}${num(w.notes)}${num(w.questions)}${cardsCell(w.sets, w.cards)}${num(w.del)}<td class="hide-sm cm-when" title="When this subject was made${latest > w.made ? ', and when a topic was last added' : ''}">${w.made ? dateText(w.made) : ''}${latest && w.made && dateText(latest) !== dateText(w.made) ? `<small class="cm-sub">last added ${dateText(latest)}</small>` : ''}</td></tr>${topicRows(w, key)}`;
      }).join('')
        || `<tr class="cm-detail"><td class="cm-where" colspan="9">Only packs or subjects, no topics yet.</td></tr>`);
      return `<tr class="cm-row${open ? ' open' : ''}" data-uid="${esc(r.uid)}" title="Show where">
        <td><span class="cm-caret">${open ? '▾' : '▸'}</span><b>${esc(r.p.name)}</b><span class="log-role ${esc(r.p.role)}">${esc(r.p.role[0].toUpperCase() + r.p.role.slice(1))}</span></td>
        <td class="cm-n">${packs}</td>${num(r.subjects)}${num(r.topics)}${num(r.notes)}${num(r.questions)}<td class="cm-n">${cards}</td><td class="cm-n">${del}</td>
        <td class="hide-sm cm-when">${r.last ? dateText(r.last) : ''}</td>
      </tr>${detail}`;
    }).join('')}
    <tr class="cm-total"><td>Total</td>${num(sum('packs'))}${num(sum('subjects'))}${num(sum('topics'))}${num(sum('notes'))}${num(sum('questions'))}${num(sum('sets'))}${num(sum('delTopics'))}<td class="hide-sm"></td></tr>
    </tbody></table></div>
    <p class="cm-note">Tap a person to see their packs and subjects, then tap a subject to see its topics, each with the date it was made (newest first). Open ↗ and topic names open that content in a new tab. Notes are those in topics made in the period; questions count wherever they were added. Ready-made packs, library copies and copies of other packs aren't counted as made. Deleted = made in the period, then moved to Recently deleted.</p>`;
}

function exportCsv() {
  const rows = visibleRows();
  if (!rows.length) return;
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const r0 = state.range || {};
  const lines = [['Name', 'Email', 'Role', 'Packs', 'Copied packs', 'Subjects', 'Topics', 'Notes', 'Questions', 'Flashcard sets', 'Cards', 'Deleted topics', 'Deleted questions', 'Last made'].map(cell).join(',')];
  rows.forEach(r => lines.push([r.p.name, r.p.email, r.p.role, r.packs, r.copied, r.subjects, r.topics, r.notes, r.questions, r.sets, r.cards, r.delTopics, r.delQuestions,
    r.last ? new Date(r.last).toLocaleDateString('en-GB') : ''].map(cell).join(',')));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `lobe-limpet-content-created-${new Date(r0.from || Date.now()).toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function addCss() {
  if (document.getElementById('cm-css')) return;
  const s = document.createElement('style'); s.id = 'cm-css';
  s.textContent = `
  .cm-filters { display: flex; flex-wrap: wrap; gap: 12px 14px; align-items: flex-end; margin-bottom: 10px; }
  .cm-f { display: flex; flex-direction: column; gap: 6px; margin: 0; }
  .cm-f > span { font-family: var(--font-ui); font-size: 0.78rem; font-weight: 600; color: var(--color-text-muted); line-height: 1; }
  .cm-f select, .cm-f input { box-sizing: border-box; height: 40px; margin: 0; padding: 0 10px; font: inherit; font-size: 0.92rem;
    border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); color: var(--color-text); }
  .cm-f select { min-width: 170px; }
  .cm-search input { width: 220px; }
  .cm-off { display: none !important; }
  .cm-check { display: flex; gap: 8px; align-items: center; height: 40px; margin: 0; font-size: 0.92rem; white-space: nowrap; }
  .cm-btns { margin-left: auto; display: flex; gap: 8px; align-items: center; height: 40px; }
  .cm-btns .btn { margin: 0; }
  .cm-status { font-size: 0.85rem; color: var(--color-text-muted); margin-bottom: 12px; min-height: 1.2em; }
  .cm-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .cm-tile { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 12px 14px; }
  .cm-tile b { display: block; font-size: 1.4rem; font-family: var(--font-ui); }
  .cm-tile span { font-size: 0.8rem; color: var(--color-text-muted); }
  /* Heading row stays in view under the top bar as the page scrolls.
     (Sticky needs no scroll box around the table, so the table only
     scrolls sideways on narrow screens, where it couldn't fit anyway.) */
  .cm-wrap { overflow: visible; }
  .log-table.cm-table { overflow: visible; border-collapse: separate; border-spacing: 0; }
  .cm-table thead th { position: sticky; top: var(--cm-top, 60px); z-index: 5; background: var(--color-surface-2);
    box-shadow: 0 1px 0 var(--color-border); }
  @media (max-width: 900px) { .cm-wrap { overflow-x: auto; } .cm-table thead th { position: static; } }
  /* Stay a real table on phones (the activity log's phone layout would hide the headings) */
  @media (max-width: 760px) {
    .log-table.cm-table { display: table; min-width: 680px; }
    .log-table.cm-table thead { display: table-header-group; }
    .log-table.cm-table tbody { display: table-row-group; }
    .log-table.cm-table tr, .log-table.cm-table tr:not(.log-day) { display: table-row; padding: 0; border: 0; }
    .log-table.cm-table td, .log-table.cm-table th { display: table-cell; width: auto; padding: 7px 8px; }
    .log-table.cm-table td { border-top: 1px solid var(--color-border); }
  }
  .cm-table .cm-n { text-align: right; white-space: nowrap; }
  .cm-row { cursor: pointer; }
  .cm-row:hover td { background: var(--color-surface-2); }
  .cm-row .log-role { margin-left: 8px; }
  .cm-caret { display: inline-block; width: 1.1em; color: var(--color-text-muted); }
  .cm-sub { display: block; font-size: 0.74rem; color: var(--color-text-muted); }
  .cm-zero { color: var(--color-text-muted); opacity: 0.6; }
  .cm-when { color: var(--color-text-muted); white-space: nowrap; }
  .cm-total td { font-weight: 700; background: var(--color-surface-2); }
  .cm-detail td { background: var(--color-surface-2); font-size: 0.84rem; padding-top: 7px; padding-bottom: 7px; }
  .cm-detail { cursor: pointer; }
  .cm-detail:hover td { background: var(--color-border); }
  .cm-detail .cm-where { padding-left: 34px; color: var(--color-text-muted); }
  .cm-topic td { background: var(--color-surface); font-size: 0.82rem; padding-top: 6px; padding-bottom: 6px; color: var(--color-text-muted); }
  .cm-topic .cm-tname { padding-left: 62px; }
  .cm-link { color: var(--color-text); text-decoration: underline; text-decoration-color: var(--color-border); text-underline-offset: 3px; }
  .cm-link:hover { color: var(--color-primary); text-decoration-color: currentColor; }
  .cm-open { margin-left: 10px; font-size: 0.78rem; font-weight: 600; color: var(--color-primary); text-decoration: none; white-space: nowrap; }
  .cm-open:hover { text-decoration: underline; }
  .cm-table td { vertical-align: top; }
  .cm-table th { vertical-align: bottom; }
  .cm-table th.cm-n, .cm-table td.cm-n { text-align: right; padding-right: 16px; }
  .cm-note { font-size: 0.8rem; color: var(--color-text-muted); margin-top: 10px; }
  @media (max-width: 640px) { .cm-btns { margin-left: 0; } .cm-search input { width: 100%; } }`;
  document.head.appendChild(s);
}
