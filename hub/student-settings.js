// ============================================================
// LOBE LIMPET: a student's settings, changed by a parent or an admin
// (Dec 2026, with practice mode). Their parents change them in the
// student's Settings (parent.html → Account); admins in the student's
// progress window (admin.html). Whoever changes them, the student is
// told on their Home page ("Mum changed your look to Lively") and the
// change is logged.
// A student aged 16 or over who signed up themselves (ageBand '16+')
// chooses their own: their parents see the settings but can't change
// them (the security rules say the same).
// ============================================================
import { db } from './firebase-config.js?v=20261229k';
import { doc, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { THEMES, themeSwatchHtml, THEME_SWATCH_CSS } from './themes.js?v=20261229k';
import { LOOKS, autoLook } from './looks.js?v=20261229k';
import { defaultTheme } from './look-of.js?v=20261229k';
import { LOBEY_LEVELS } from './lobey.js?v=20261229k';
import { LENGTHS } from './card-length.js?v=20261229k';
import { logEvent } from './log.js?v=20261229k';

// The settings a student has for themselves (users fields)
export const SETTING_FIELDS = ['theme', 'look', 'lobey', 'cardLength', 'hintsOff', 'readAloud'];
// A student who chooses their own settings (16+ and signed up themselves)
export const ownSettings = s => s?.ageBand === '16+';

const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const themeName = id => THEMES.find(t => t.id === id)?.name || 'a new theme';
const lookName = (id, s) => id ? (LOOKS.find(l => l.id === id)?.name || id) : `Automatic (${LOOKS.find(l => l.id === autoLook(s || {}))?.name || 'by level'})`;
const lobeyName = id => LOBEY_LEVELS.find(l => l.id === id)?.name || 'Automatic';
const lengthName = id => LENGTHS.find(l => l.id === (id || 'full'))?.label || 'Full';

// What changed, in the student's words: ['Look: Lively', 'Show me how: off', …]
export function settingChanges(before = {}, after = {}) {
  const out = [];
  const ch = k => k in after && (after[k] ?? null) !== (before[k] ?? null);
  if (ch('theme')) out.push(`Theme: ${themeName(after.theme)}`);
  if (ch('look')) out.push(`Look: ${lookName(after.look, { ...before, ...after })}`);
  if (ch('lobey')) out.push(`Lobey: ${lobeyName(after.lobey)}`);
  if ('cardLength' in after && (after.cardLength || 'full') !== (before.cardLength || 'full')) out.push(`Flashcard answers: ${lengthName(after.cardLength)}`);
  if ('hintsOff' in after && (after.hintsOff === true) !== (before.hintsOff === true)) out.push(`Show me how: ${after.hintsOff === true ? 'off' : 'on'}`);
  if ('readAloud' in after && (after.readAloud === true) !== (before.readAloud === true)) out.push(`Read questions aloud: ${after.readAloud === true ? 'on' : 'off'}`);
  if ('remindersAllowed' in after && (after.remindersAllowed === true) !== (before.remindersAllowed === true)) out.push(`Phone reminders: ${after.remindersAllowed === true ? 'allowed (turn them on in your Profile)' : 'off'}`);
  return out;
}

// The note for the student's Home page (added to the same update as the change)
export function noteFields(items, { byUid, byName = '', role = 'parent' } = {}) {
  if (!items.length) return {};
  return { settingsNote: { by: byUid || '', byName: String(byName || '').split(' ')[0].slice(0, 40), role, at: Date.now(), items: items.slice(0, 8) } };
}

/* ── The student's Home page: "Your parent changed your settings" ── */
export function settingsNoteHtml(profile) {
  const n = profile?.settingsNote;
  if (!n || !Array.isArray(n.items) || !n.items.length || (Number(n.seenAt) || 0) >= (Number(n.at) || 0)) return '';
  const who = n.role === 'admin' ? 'Lobe Limpet support' : (n.byName || 'Your parent or carer');
  return `<div class="stn-card" role="status">
    <div class="stn-head"><i data-icon="sliders-horizontal"></i> ${esc(who)} changed your settings</div>
    <ul>${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    <div class="stn-btns"><a class="btn btn-ghost btn-sm" href="profile.html">See your settings</a><button type="button" class="btn btn-primary btn-sm" data-stn-ok>OK</button></div>
  </div>`;
}
export function wireSettingsNote(el, { uid, profile, preview = false }) {
  const b = el?.querySelector('[data-stn-ok]');
  if (!b) return;
  addNoteCss();
  b.onclick = async () => {
    el.innerHTML = '';
    if (preview || !profile?.settingsNote) return;
    profile.settingsNote.seenAt = Date.now();
    await updateDoc(doc(db, 'users', uid), { 'settingsNote.seenAt': profile.settingsNote.seenAt }).catch(() => {});
  };
}
function addNoteCss() {
  if (document.getElementById('stn-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="stn-css">
  .stn-card { background: var(--color-primary-glow, #e6f6f3); border: 1px solid var(--color-primary, #0d8a7c); border-radius: var(--radius-card, 14px); padding: 14px 18px; margin-bottom: 16px; }
  .stn-head { font: 700 0.92rem var(--font-ui, system-ui); color: var(--color-text); margin-bottom: 6px; }
  .stn-card ul { margin: 0 0 10px 18px; padding: 0; font-size: 0.9rem; color: var(--color-text); }
  .stn-card li { margin: 2px 0; }
  .stn-btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
  </style>`);
}

/* ── For an admin: the settings, saved straight away ── */
// el: where it goes. student: their users record (with id). viewer: { uid, name }.
export function mountStudentSettings(el, { student, viewer, toast = () => {} }) {
  if (!el || !student?.id) return;
  if (!document.getElementById('sts-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sts-css">${THEME_SWATCH_CSS}
    .sts label.sts-l { display:block; font-weight:600; font-size:0.86rem; margin:12px 0 4px; }
    .sts select { padding:7px 10px; border:1px solid var(--color-border,#ccc); border-radius:8px; font:inherit; max-width:320px; width:100%; }
    .sts .theme-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(92px,1fr)); gap:8px; }
    .sts .sts-hint { font-size:0.8rem; color:var(--color-text-muted); margin-top:4px; }
  </style>`);
  const s = { ...student };
  const first = String(s.name || 'They').split(' ')[0];
  el.innerHTML = `<div class="sts">
    <p class="sts-hint" style="margin-top:0">Changes save straight away. ${esc(first)} sees a note on their Home page saying what changed.</p>
    <label class="sts-l">Theme</label><div class="theme-grid" data-sts-theme></div>
    <label class="sts-l" for="sts-look">Look</label>
    <select id="sts-look"><option value="">${esc(lookName('', s))}</option>${LOOKS.map(l => `<option value="${l.id}"${s.look === l.id ? ' selected' : ''}>${esc(l.name)}: ${esc(l.desc)}</option>`).join('')}</select>
    <label class="sts-l" for="sts-lobey">Lobey</label>
    <select id="sts-lobey"><option value="">Automatic (by their look)</option>${LOBEY_LEVELS.map(l => `<option value="${l.id}"${s.lobey === l.id ? ' selected' : ''}>${esc(l.name)}: ${esc(l.desc)}</option>`).join('')}</select>
    <label class="sts-l" for="sts-len">Flashcard answers</label>
    <select id="sts-len">${LENGTHS.map(l => `<option value="${l.id}"${(s.cardLength || 'full') === l.id ? ' selected' : ''}>${esc(l.label)}: ${esc(l.desc)}</option>`).join('')}</select>
    <label class="sts-l"><input type="checkbox" id="sts-hints"${s.hintsOff === true ? '' : ' checked'}> Show me how on wrong answers</label>
    <label class="sts-l"><input type="checkbox" id="sts-read"${s.readAloud === true ? ' checked' : ''}> Read quiz questions aloud automatically</label>
  </div>`;
  const save = async (upd, after) => {
    const items = settingChanges(s, after);
    if (!items.length) return;
    try {
      await updateDoc(doc(db, 'users', s.id), { ...upd, ...noteFields(items, { byUid: viewer.uid, byName: viewer.name, role: 'admin' }) });
      Object.assign(s, after); Object.assign(student, after);
      logEvent('student.settings', { target: s.name || '', targetId: s.id, detail: items.join('; ') });
      toast('Saved. ' + items.join('; '), 'success');
    } catch (e) { toast('Could not save: ' + e.message, 'error'); }
  };
  const grid = el.querySelector('[data-sts-theme]');
  const drawThemes = () => {
    grid.innerHTML = THEMES.map(t => themeSwatchHtml(t, t.id === (s.theme || defaultTheme(s)))).join('');
    grid.querySelectorAll('[data-theme-id]').forEach(b => b.onclick = async () => {
      const id = b.dataset.themeId; if (id === s.theme) return;
      await save({ theme: id }, { theme: id }); drawThemes();
    });
  };
  drawThemes();
  el.querySelector('#sts-look').onchange = e => { const v = e.target.value; save({ look: v || deleteField() }, { look: v || null }); };
  el.querySelector('#sts-lobey').onchange = e => { const v = e.target.value; save({ lobey: v || deleteField() }, { lobey: v || null }); };
  el.querySelector('#sts-len').onchange = e => save({ cardLength: e.target.value }, { cardLength: e.target.value });
  el.querySelector('#sts-read').onchange = e => save({ readAloud: e.target.checked }, { readAloud: e.target.checked });
  el.querySelector('#sts-hints').onchange = e => save({ hintsOff: !e.target.checked }, { hintsOff: !e.target.checked });
}
