// ============================================================
// LOBE LIMPET: how much of this month's AI allowance is left
// Read-only: the AI Worker counts and enforces the allowances
// (aiUsageMonth/{uid}_{YYYY-MM}, aiUsageFamily/{payerUid}_{YYYY-MM},
// settings/aiLimits). Shown as a percentage, never as tokens:
//   allowanceHtml  Account settings → Your plan: a bar for this month
//       (shared by the family on Family Plus; the person who pays also
//       sees who used it), plus free AI marks left this week without Plus
//   mountAllowanceNote  a small heads-up at the top of the AI tools
//       (Make notes and questions, Topics from a sheet, Make cards for me), only
//       once 80% or more of the month is used
// Admins have no limit, so nothing is shown for them.
// ============================================================

import { auth, db } from './firebase-config.js?v=20261207z3';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { marksLeft } from './marks.js?v=20261207z3';

// Same defaults as the Worker (LIMIT_DEFAULTS)
const DEFAULTS = { free: 50000, plus: 200000, freeMonth: 150000, plusMonth: 400000, familyMonth: 600000 };
const TOKENS_PER_TOPIC = 20000;   // notes and 30 questions for one topic
const NOTE_FROM = 80;              // heads-up in the AI tools from this % used

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const londonMonth = () => londonDay().slice(0, 7);
export function resetText() {
  const [y, m] = londonMonth().split('-').map(Number);
  return new Date(Date.UTC(m === 12 ? y + 1 : y, m % 12, 1)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}
const rolesOf = p => new Set([...(Array.isArray(p?.roles) ? p.roles : []), p?.role].filter(Boolean));
const ownPlus = p => !!p && ((p.tier === 'plus' && !(Number(p.plusUntil) > 0 && Number(p.plusUntil) <= Date.now())) || p.plan === 'plus');
const pct = (used, cap) => cap > 0 ? Math.min(100, Math.round(used / cap * 100)) : 0;

// What's been used this month. profile: the person's record (with
// _familyPlus from withFamilyPlus, if the page has it). Returns null for admins.
export async function loadAllowance(uid, profile = null) {
  if (!uid) return null;
  if (!profile) profile = (await getDoc(doc(db, 'users', uid)).catch(() => null))?.data?.() || {};
  if (rolesOf(profile).has('admin')) return null;
  const familyPlus = profile._familyPlus === true || (!ownPlus(profile) && typeof profile.plusFrom === 'string' && !!profile.plusFrom && profile._familyPlus !== false);
  const plus = ownPlus(profile) || familyPlus;
  const month = londonMonth();
  const [limSnap, mine] = await Promise.all([
    getDoc(doc(db, 'settings', 'aiLimits')).catch(() => null),
    getDoc(doc(db, 'aiUsageMonth', `${uid}_${month}`)).catch(() => null),
  ]);
  const lim = { ...DEFAULTS, ...(limSnap?.exists?.() ? limSnap.data() : {}) };
  const personalCap = Number(profile.aiLimitMonth) > 0 ? Number(profile.aiLimitMonth) : Number(plus ? lim.plusMonth : lim.freeMonth);
  const used = Number(mine?.exists?.() ? mine.data().tokens : 0) || 0;
  const out = { plus, familyPlus, payer: plus && !familyPlus, reset: resetText(),
    me: { used, cap: personalCap, pct: pct(used, personalCap) }, family: null, marks: null };
  // The family's shared pot (Plus, unless the person has their own monthly limit)
  const famCap = Number(lim.familyMonth) || 0;
  if (plus && famCap > 0 && !(Number(profile.aiLimitMonth) > 0)) {
    const key = familyPlus ? profile.plusFrom : uid;
    const fam = await getDoc(doc(db, 'aiUsageFamily', `${key}_${month}`)).catch(() => null);
    const d = fam?.exists?.() ? fam.data() : {};
    out.family = { used: Number(d.tokens) || 0, cap: famCap, pct: pct(Number(d.tokens) || 0, famCap), members: d.members || {} };
  }
  if (!plus) {
    const m = await marksLeft(uid).catch(() => null);
    if (m && m.cap) out.marks = m;
  }
  // The tighter of the two decides what's really left
  const left = Math.min(personalCap - used, out.family ? out.family.cap - out.family.used : Infinity);
  out.pctUsed = Math.max(out.me.pct, out.family ? out.family.pct : 0);
  out.topicsLeft = Math.max(0, Math.floor(left / TOKENS_PER_TOPIC));
  return out;
}

const bar = (p, label, sub = '') => `<div class="aia-row">
    <div class="aia-top"><span>${label}</span><strong>${p}% used</strong></div>
    <div class="aia-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="${esc(label.replace(/<[^>]+>/g, ''))}"><div class="aia-fill${p >= 100 ? ' full' : p >= NOTE_FROM ? ' high' : ''}" style="width:${Math.max(p, 2)}%"></div></div>
    ${sub ? `<div class="aia-sub">${sub}</div>` : ''}</div>`;

// For Account settings. names: { uid: 'First name' } for the family list (payer only)
export function allowanceHtml(a, { uid = '', names = {} } = {}) {
  if (!a) return '';
  addCss();
  const rows = [];
  if (a.family) {
    const shared = a.payer ? 'shared by everyone on your plan' : 'shared with your family';
    let who = '';
    if (a.payer) {
      const list = Object.entries(a.family.members).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
      if (list.length) who = 'Used by ' + list.map(([id, n]) => `${esc(id === uid ? 'you' : (names[id] || 'someone'))} ${Math.round(n / (a.family.used || 1) * 100)}%`).join(', ');
    }
    rows.push(bar(a.family.pct, `Used this month <small>(${shared})</small>`, who));
    if (a.me.pct >= 50) rows.push(bar(a.me.pct, 'Your own share this month'));
  } else {
    rows.push(bar(a.me.pct, 'Used this month'));
  }
  if (a.marks) rows.push(`<div class="aia-sub" style="margin-top:6px">Free marks this week: <strong>${a.marks.left} of ${a.marks.cap} left</strong> (starts again on Monday)${a.plus ? '' : '. <a href="plus.html">Plus</a> makes marking unlimited.'}</div>`);
  const tail = a.pctUsed >= 100 ? `It's all used. It starts again on ${esc(a.reset)}.`
    : a.pctUsed >= NOTE_FROM ? `Starts again on ${esc(a.reset)}. Enough left for about ${a.topicsLeft} more topic${a.topicsLeft === 1 ? '' : 's'} made for you.`
    : `Starts again on ${esc(a.reset)}. Normal revision rarely gets near it.`;
  return `<div class="aia">${rows.join('')}<p class="aia-sub">${tail}</p></div>`;
}

// The heads-up at the top of an AI tool: el is where it goes (filled or left empty)
export async function mountAllowanceNote(el) {
  if (!el) return;
  try {
    const uid = auth.currentUser?.uid;
    if (!uid || sessionStorage.getItem('clasp_viewAs')) return;
    const a = await loadAllowance(uid);
    if (!a || a.pctUsed < NOTE_FROM || !el.isConnected) return;
    addCss();
    el.innerHTML = `<div class="aia-note${a.pctUsed >= 100 ? ' full' : ''}">⚡ ${a.pctUsed >= 100
      ? `This month's allowance${a.family ? ' (shared by your family)' : ''} is used up. It starts again on ${esc(a.reset)}.`
      : `You've used ${a.pctUsed}% of this month's allowance${a.family ? ' (shared by your family)' : ''}: enough for about ${a.topicsLeft} more topic${a.topicsLeft === 1 ? '' : 's'}. It starts again on ${esc(a.reset)}.`}</div>`;
  } catch (e) { /* the note is optional */ }
}

function addCss() {
  if (document.getElementById('aia-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="aia-css">
  .aia { margin-top: 10px; }
  .aia-row { margin-bottom: 8px; }
  .aia-top { display: flex; justify-content: space-between; gap: 10px; font-size: 0.86rem; }
  .aia-top small { color: var(--color-text-muted); font-weight: 400; }
  .aia-track { height: 8px; border-radius: 999px; background: var(--color-surface-2, #eee); overflow: hidden; margin-top: 4px; }
  .aia-fill { height: 100%; border-radius: 999px; background: var(--color-primary, #0d8a7c); }
  .aia-fill.high { background: #e0a43f; }
  .aia-fill.full { background: var(--color-danger, #c0392b); }
  .aia-sub { font-size: 0.8rem; color: var(--color-text-muted); margin: 4px 0 0; line-height: 1.45; }
  .aia-note { font-size: 0.85rem; line-height: 1.45; padding: 9px 12px; border-radius: 10px; margin: 0 0 12px;
    background: color-mix(in srgb, #e0a43f 16%, var(--color-surface, #fff)); border: 1px solid color-mix(in srgb, #e0a43f 45%, transparent); }
  .aia-note.full { background: color-mix(in srgb, var(--color-danger, #c0392b) 12%, var(--color-surface, #fff)); border-color: color-mix(in srgb, var(--color-danger, #c0392b) 40%, transparent); }
  </style>`);
}
