// ============================================================
// LOBE LIMPET: study plan in your own calendar
// A private calendar link (.ics feed) for one student: their exams and
// tests, plus (optionally) a revision slot each day for the next three
// weeks at a chosen time, with a reminder. Made, changed and reset by
// the AI Worker (action 'calFeed'); the student, their parent or carer
// can use it. The student's record keeps a copy (users.calFeed).
// Shown in Profile (students) and Manage student → Exams (parents).
// Calendar apps check the link every few hours (Google can take up to a
// day), and Google Calendar doesn't show reminders from subscribed
// calendars, so phone reminders are still the reliable nudge.
// ============================================================

import { workerAction } from './ai.js?v=20261207z3';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const TIMES = ['07:00', '07:30', '08:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00'];
const timeLabel = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`; };
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function addLinks(url) {
  const webcal = url.replace(/^https:/, 'webcal:');
  return {
    apple: webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent('Lobe Limpet')}`,
  };
}

function css() {
  if (document.getElementById('cal-style')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="cal-style">
    .cal-box p { margin: 0 0 8px; }
    .cal-help { font-size: 0.85rem; color: var(--color-text-muted); line-height: 1.5; }
    .cal-row { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; font-weight: 600; font-size: 0.9rem; margin: 8px 0; }
    .cal-row input[type=checkbox] { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--color-primary); flex-shrink: 0; }
    .cal-row select { margin-left: 6px; padding: 3px 6px; font: inherit; font-weight: 400; border-radius: 6px; border: 1px solid var(--color-border, #ccd); background: var(--color-surface, #fff); color: inherit; }
    .cal-btns { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
    .cal-btns .btn { padding: 7px 12px; font-size: 0.84rem; text-decoration: none; }
    .cal-link { display: flex; gap: 6px; margin: 6px 0 10px; }
    .cal-link input { flex: 1; min-width: 0; font-size: 0.78rem; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--color-border, #ccd); background: var(--color-surface, #fff); color: var(--color-text-muted); }
    .cal-small { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 6px; }
    .cal-small button { background: none; border: none; padding: 0; color: var(--color-text-muted); text-decoration: underline; cursor: pointer; font-size: 0.82rem; }
    .cal-msg { font-size: 0.85rem; color: var(--color-text-muted); margin: 8px 0 0; min-height: 1em; }
  </style>`);
}

// Fill a box. opts: { studentId, first, self (the student themselves), feed (users.calFeed), onChange(feed), toast }
export function mountCalendar(box, opts = {}) {
  if (!box) return;
  css();
  const self = !!opts.self;
  const who = self ? 'your' : `${esc(opts.first || 'their')}'s`;
  const toast = opts.toast || (() => {});
  let state = opts.feed && opts.feed.token
    ? { on: true, url: `https://curly-recipe-8b84.clasp-hub-app.workers.dev/cal/${opts.feed.token}.ics`, sessions: opts.feed.sessions !== false, time: opts.feed.time || '17:00' }
    : { on: false, sessions: true, time: '17:00' };
  let busy = false;

  const call = async (mode, extra = {}) => {
    if (busy) return null;
    busy = true; box.querySelectorAll('button, input, select').forEach(b => { b.disabled = true; });
    try {
      const r = await workerAction('calFeed', { studentId: opts.studentId, mode, ...extra });
      return r;
    } catch (e) { msg(e.message); return null; }
    finally { busy = false; box.querySelectorAll('button, input, select').forEach(b => { b.disabled = false; }); }
  };
  const msg = t => { const m = box.querySelector('.cal-msg'); if (m) m.textContent = t || ''; };
  const changed = r => {
    state = r.on ? { on: true, url: r.url, sessions: r.sessions, time: r.time } : { on: false, sessions: state.sessions, time: state.time };
    if (opts.onChange) opts.onChange(r.on ? { token: r.token, sessions: r.sessions, time: r.time } : null);
  };
  const timeSelect = id => `<select id="${id}">${TIMES.map(t => `<option value="${t}" ${t === state.time ? 'selected' : ''}>${timeLabel(t)}</option>`).join('')}</select>`;
  const sessionsRow = `<label class="cal-row"><input type="checkbox" id="cal-sessions" ${state.sessions ? 'checked' : ''}>
    <span>Include a daily revision slot at ${timeSelect('cal-time')}<br><span class="cal-help" style="font-weight:400">How long follows the study plan (15 to 75 minutes), with a reminder 5 minutes before. Rest days are left out.</span></span></label>`;

  const render = (note = '') => {
    if (!state.on) {
      box.innerHTML = `<div class="cal-box">
        <p class="cal-help">${self
          ? 'Put your exams and tests, and your revision time, in the calendar on your phone, so they sit alongside everything else.'
          : `Put ${who} exams and tests, and their revision time, in a calendar: theirs, yours or the family one.`}</p>
        ${sessionsRow}
        <div class="cal-btns">
          <button type="button" class="btn btn-primary" id="cal-make"><i data-icon="calendar"></i> Get a calendar link</button>
          <button type="button" class="btn btn-ghost" id="cal-file">Just the exam dates (a one-off file)</button>
        </div>
        <p class="cal-msg" role="status">${esc(note)}</p></div>`;
    } else {
      const L = addLinks(state.url);
      box.innerHTML = `<div class="cal-box">
        <p class="cal-help">${self ? 'Your' : `${who[0].toUpperCase()}${who.slice(1)}`} calendar link is on. Add it to a calendar app:</p>
        <div class="cal-btns">
          <a class="btn btn-primary" href="${esc(L.apple)}">${isIOS() ? 'iPhone / iPad' : 'Apple Calendar'}</a>
          <a class="btn btn-secondary" href="${esc(L.google)}" target="_blank" rel="noopener">Google Calendar</a>
          <a class="btn btn-secondary" href="${esc(L.outlook)}" target="_blank" rel="noopener">Outlook</a>
        </div>
        <div class="cal-link"><input type="text" readonly value="${esc(state.url)}" aria-label="Calendar link">
          <button type="button" class="btn btn-ghost" id="cal-copy"><i data-icon="copy"></i> Copy</button></div>
        ${sessionsRow}
        <p class="cal-help">Calendars check for changes every few hours (Google can take up to a day), so new exam dates won't show straight away. Google Calendar doesn't show reminders from added calendars, so phone reminders in Lobe Limpet are the surer nudge.</p>
        <p class="cal-help">Anyone with this link can see the exam dates and revision times (no names beyond ${self ? 'your' : 'a'} first name, no scores). If it's been shared by mistake, reset it.</p>
        <div class="cal-small"><button type="button" id="cal-reset">Reset the link</button><button type="button" id="cal-off">Turn the calendar link off</button><button type="button" id="cal-file">Download just the exam dates</button></div>
        <p class="cal-msg" role="status">${esc(note)}</p></div>`;
    }
    wire();
  };

  const wire = () => {
    const $ = id => box.querySelector('#' + id);
    const sess = $('cal-sessions'), time = $('cal-time');
    const saveSettings = async () => {
      if (!state.on) { state.sessions = sess.checked; state.time = time.value; return; }
      const r = await call('settings', { sessions: sess.checked, time: time.value });
      if (r) { changed(r); msg('Saved. Calendars pick up the change next time they check.'); }
      else { sess.checked = state.sessions; time.value = state.time; }
    };
    if (sess) sess.onchange = saveSettings;
    if (time) time.onchange = saveSettings;
    if ($('cal-make')) $('cal-make').onclick = async () => {
      const r = await call('make', { sessions: sess.checked, time: time.value });
      if (r) { changed(r); render('Done. Tap your calendar app above to add it.'); }
    };
    if ($('cal-copy')) $('cal-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(state.url); msg('Link copied.'); }
      catch (e) { const i = box.querySelector('.cal-link input'); i.select(); msg('Select the link and copy it.'); }
    };
    if ($('cal-reset')) $('cal-reset').onclick = async () => {
      if (!confirm('Make a new calendar link? The old one stops working, so any calendar using it will need the new one.')) return;
      const r = await call('reset');
      if (r) { changed(r); render('New link made. Add it to your calendar again, and remove the old Lobe Limpet calendar.'); }
    };
    if ($('cal-off')) $('cal-off').onclick = async () => {
      if (!confirm('Turn the calendar link off? Calendars using it will stop updating. You can remove the Lobe Limpet calendar from them.')) return;
      const r = await call('off');
      if (r) { changed(r); render('Calendar link turned off.'); }
    };
    if ($('cal-file')) $('cal-file').onclick = async () => {
      const r = await call('file');
      if (!r) return;
      if (!/VEVENT/.test(r.ics || '')) { msg('There are no exam or test dates in the plan yet.'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.ics], { type: 'text/calendar' }));
      a.download = 'lobe-limpet-exams.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      msg('Downloaded. Open the file to add the dates to your calendar. It won\'t update, so download again if dates change.');
      toast('Exam dates downloaded', 'success');
    };
  };
  render();
}
