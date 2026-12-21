// ============================================================
// LOBE LIMPET: Account settings (parents, teachers, admins)
// Opened from your name at the bottom of the sidebar. Four tabs:
//   You (details, password, sign out) · Plan (plan, AI allowance) ·
//   Emails (and beta testing) · Privacy (terms, deleting your account)
// Sharing your friend's code is its own window (openShareWindow), from
// "Share Lobe Limpet" in the menu.
// ============================================================

import { auth, db } from './firebase-config.js?v=20261221b';
import { doc, getDoc, getDocs, collection, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { workerAction } from './ai.js?v=20261221b';
import { hasPlus, hasFamilyPlus, aiTrialLeft, trialSheetsText, viewsOf, isStudent, handleSignOut } from './auth.js?v=20261221b';
import { openDeleteAccount } from './account.js?v=20261221b';
import { formatAccountNo } from './account-no.js?v=20261221b';
import { getBilling, getPricing, paidPlus, giftOf, gbp, dateText as shortDate, openBillingPortal } from './billing.js?v=20261221b';
import { sendPasswordEmail } from './mail.js?v=20261221b';
import { openEmailChange } from './email-change.js?v=20261221b';
import { loadAllowance, allowanceHtml } from './ai-allowance.js?v=20261221b';
import { logEvent } from './log.js?v=20261221b';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ROLE = { admin: 'Admin', teacher: 'Teacher', parent: 'Parent', student: 'Student' };
// The site owner (same as the security rules and the AI Worker, which refuses to delete it)
const OWNER_UID = '0hFoAiW9YFhqk2BovndPnoT1Ul22';
const dateText = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function openAccountSettings({ user, profile = {}, view = '', tab = 'you' } = {}) {
  if (!user) return;
  document.getElementById('acct-set')?.remove();
  injectStyle();
  const isAdmin = user.uid === OWNER_UID || viewsOf(profile).includes('admin');
  // A student only (no parent, teacher or admin role): student wording
  const studentOnly = isStudent(profile) && !viewsOf(profile).length;
  // News and beta tester updates: adults, and students who signed up
  // themselves as 16 or over (the Worker checks the same)
  const newsOK = !studentOnly || profile.ageBand === '16+';
  const roles = viewsOf(profile).map(v => ROLE[v] || v).join(', ') || (studentOnly ? 'Student' : 'Account');
  const email = profile.email || user.email || '';
  const isParent = viewsOf(profile).includes('parent');
  const isTeacher = viewsOf(profile).includes('teacher');
  const weeklyOn = profile.emailPrefs?.weekly !== false;
  const classOn = profile.emailPrefs?.teacherWeekly !== false;
  // The Sunday summary emails, one per role that gets one. The view you
  // opened this from comes first; your other roles' ones are grouped
  // below and labelled, so a teacher's class email doesn't look like a
  // parent setting (beta feedback d3ec9ee69d4c4f59bc6e).
  const views = viewsOf(profile);
  const SUMMARY = {
    parent: other => `<label class="as-check" style="margin-top:10px;"><input type="checkbox" id="as-weekly" ${weeklyOn ? 'checked' : ''}>
            <span>${other ? '<em class="as-role">Parent</em> ' : ''}Weekly summary of your students' revision<small>Sundays at 6pm: time spent, quiz scores, topics to revisit.</small></span></label>
          <span class="as-msg" id="as-weekly-msg" role="status"></span>`,
    teacher: other => `<label class="as-check" style="margin-top:10px;"><input type="checkbox" id="as-class" ${classOn ? 'checked' : ''}>
            <span>${other ? '<em class="as-role">Teacher</em> ' : ''}Weekly summary of your classes<small>Sundays at 6pm: who's revising, who's gone quiet, topics the class found hardest.</small></span></label>
          <span class="as-msg" id="as-class-msg" role="status"></span>`,
  };
  const summaryRoles = ['parent', 'teacher'].filter(k => k === 'parent' ? isParent : isTeacher);
  // Opened outside an adult view (no view given): no "other roles" split
  const known = ['parent', 'teacher', 'admin'].includes(view);
  const hereSummaries = summaryRoles.filter(k => !known || k === view);
  const otherSummaries = summaryRoles.filter(k => known && k !== view);
  const plus = hasPlus(profile);
  // Show me how: a parent's setting for their student; students with no parent choose,
  // and so do students aged 16 or over who signed up themselves
  const hasParent = !!(profile.parentUid || (profile.guardianIds || []).length) && profile.ageBand !== '16+';
  const trial = aiTrialLeft(profile);
  const plan = plus
    ? `<strong>Plus</strong>${hasFamilyPlus(profile) ? ' (through your family)' : viewsOf(profile).includes('admin') && profile.tier !== 'plus' ? ' (included as an admin)' : ''}`
    : `<strong>Free</strong>${trial > 0 ? ` · ${trialSheetsText(profile)} left to try` : ''} · <a href="plus.html">See what Plus adds</a>`;
  const terms = profile.terms?.at
    ? `You agreed to the <a href="terms.html" target="_blank" rel="noopener">Terms of use</a> on ${dateText(profile.terms.at)}.`
    : `Read the <a href="terms.html" target="_blank" rel="noopener">Terms of use</a>.`;

  // Four tabs, so the window stays short (Dec 2026). Sharing your friend's
  // code moved out to its own window, from "Share Lobe Limpet" in the menu.
  const TABS = [['you', 'You'], ['plan', 'Plan'], ['emails', profile.betaTester || isAdmin ? 'Emails and beta' : 'Emails'], ['privacy', 'Privacy']];
  const startTab = TABS.some(t => t[0] === tab) ? tab : 'you';
  document.body.insertAdjacentHTML('beforeend', `
    <div class="as-overlay" id="acct-set" role="dialog" aria-modal="true" aria-labelledby="as-title">
      <div class="as-box">
        <div class="as-head">
          <h2 id="as-title">Account settings</h2>
          <button class="as-x" aria-label="Close">✕</button>
        </div>
        <div class="as-tabs" role="tablist" aria-label="Account settings">
          ${TABS.map(([id, label]) => `<button type="button" role="tab" class="as-tab" id="as-tab-${id}" data-tab="${id}" aria-controls="as-panel-${id}" aria-selected="${id === startTab}">${label}</button>`).join('')}
        </div>

        <div class="as-panel" id="as-panel-you" role="tabpanel" aria-labelledby="as-tab-you">
        <section class="as-sec">
          <h3>Your details</h3>
          <dl class="as-dl">
            <dt>Name</dt><dd>${esc(profile.name || user.displayName || '')}</dd>
            <dt>Email</dt><dd>${esc(email)} <button class="as-copy" id="as-email-change" title="Change the email you sign in with">Change</button></dd>
            <dt>Roles</dt><dd>${esc(roles)}</dd>
            ${profile.accountNo ? `<dt>Account no.</dt><dd><span class="as-no">${esc(formatAccountNo(profile.accountNo))}</span> <button class="as-copy" id="as-copy" title="Copy">Copy</button></dd>` : ''}
          </dl>
          <p class="as-hint">${profile.accountNo ? 'Quote your account number if you contact us. ' : ''}To change your name, <a href="contact.html" target="_blank" rel="noopener">contact us</a> from this email address.</p>
        </section>

        <section class="as-sec">
          <h3>Password</h3>
          <div class="as-row">
            <button class="btn btn-secondary" id="as-reset">Email me a reset link</button>
            <span class="as-hint">We'll email you a link to set a new one.</span>
          </div>
          <span class="as-msg" id="as-reset-msg" role="status"></span>
        </section>

        ${isStudent(profile) ? `<section class="as-sec">
          <h3>Show me how</h3>
          ${hasParent ? `<p class="as-hint">${profile.hintsOff === true ? 'Off: your parent has switched it off, so wrong answers show the answer straight away.' : 'On: after a wrong answer in practice, you can take a step-by-step hint and try again. Your parent can switch it off.'}</p>`
          : `<label class="as-check"><input type="checkbox" id="as-hints" ${profile.hintsOff === true ? '' : 'checked'}>
            <span>Step-by-step hints on wrong answers<small>After a wrong answer in practice, take a hint a step at a time and try again before you see the answer. Untick to see the answer straight away.</small></span></label>
          <span class="as-msg" id="as-hints-msg" role="status"></span>`}
        </section>` : ''}

        <section class="as-sec">
          <button class="btn btn-secondary" id="as-signout">Sign out</button>
        </section>
        </div>

        <div class="as-panel" id="as-panel-plan" role="tabpanel" aria-labelledby="as-tab-plan" hidden>
        <section class="as-sec">
          <h3>Your plan</h3>
          <p id="as-plan">${plan}</p>
          <span class="as-msg" id="as-plan-msg" role="status"></span>
        </section>
        <section class="as-sec" id="as-ai-sec">
          <div id="as-ai"><p class="as-hint">Loading this month's allowance…</p></div>
        </section>
        ${isParent || isAdmin ? `<section class="as-sec" id="as-share-link" hidden>
          <h3>Share Lobe Limpet</h3>
          <p class="as-hint">Know a family who might find it useful? Your friend's code gives them money off Plus. It's in the menu too: <strong>Share Lobe Limpet</strong>.</p>
          <button class="btn btn-secondary" id="as-open-share">Share your code</button>
        </section>` : ''}
        </div>

        <div class="as-panel" id="as-panel-emails" role="tabpanel" aria-labelledby="as-tab-emails" hidden>
        <section class="as-sec">
          <h3>Emails</h3>
          ${newsOK ? `<label class="as-check"><input type="checkbox" id="as-news" ${profile.emailPrefs?.news ? 'checked' : ''}>
            <span>Occasional news and ${isTeacher && !isParent ? 'tips' : 'revision tips'}<small>About once a month at most. Account emails, like password links, always come.</small></span></label>
          <span class="as-msg" id="as-news-msg" role="status"></span>` : '<p class="as-hint">We only send you account emails, like password links.</p>'}
          ${hereSummaries.map(k => SUMMARY[k](false)).join('')}
          ${otherSummaries.length ? `<div class="as-other">
            <div class="as-other-head">From your other ${otherSummaries.length > 1 ? 'roles' : 'role'}</div>
            ${otherSummaries.map(k => SUMMARY[k](true)).join('')}
          </div>` : ''}
          ${views.length > 1 ? '<p class="as-hint" style="margin-top:10px;">These are for your whole account, so they\'re the same in every view.</p>' : ''}
          ${isAdmin ? '<p class="as-hint" style="margin-top:6px;">Email previews for checking how these look are in Admin → Site settings → Email previews.</p>' : ''}
        </section>
        ${profile.betaTester || isAdmin ? `<section class="as-sec" id="as-beta">
          <h3>Beta testing</h3>
          <p class="as-hint">${isAdmin && !profile.betaTester ? 'You see the 🧪 Beta feedback tab as an admin.' : "You're a beta tester, so you see the 🧪 Beta feedback tab on the right of every page."}</p>
          ${profile.betaTester && newsOK ? `<label class="as-check" style="margin:4px 0 10px;"><input type="checkbox" id="as-beta-upd" ${profile.emailPrefs?.betaUpdates === false ? '' : 'checked'}>
            <span>Beta tester updates<small>Occasional emails just for beta testers: what's new to try, and what we've changed from your feedback.</small></span></label>
          <span class="as-msg" id="as-beta-upd-msg" role="status"></span>` : ''}
          <button class="btn btn-secondary" id="as-beta-welcome">Show the beta feedback welcome again</button>
        </section>` : ''}
        </div>

        <div class="as-panel" id="as-panel-privacy" role="tabpanel" aria-labelledby="as-tab-privacy" hidden>
        <section class="as-sec">
          <h3>Terms and privacy</h3>
          <p>${terms} How we look after your details: <a href="privacy.html" target="_blank" rel="noopener">Privacy notice</a>.</p>
        </section>

        ${isAdmin ? `<section class="as-sec">
          <h3>Delete account</h3>
          <p class="as-hint">${user.uid === OWNER_UID
            ? "This is the site owner's account, so it can't be deleted."
            : "Admin accounts can't be deleted here. Ask the site owner to remove your admin role first."}</p>
        </section>` : `<section class="as-sec as-danger">
          <h3>Delete account</h3>
          <p>${studentOnly
            ? `Closes your account straight away and deletes it for good after 14 days: your sign-in, your progress (quizzes, streaks, badges and reviews), your flashcards and any revision packs you made${profile.ageBand === '16+' ? '. Plus you pay for yourself stops at the end of the paid year' : ''}. Your parents and teachers will no longer see your progress.`
            : "Closes your account straight away and deletes it for good after 14 days: your sign-in, your progress and any revision packs you made. Plus you pay for stops at the end of the paid year. Students you look after must be removed first, unless another parent also looks after them."}</p>
          <button class="as-del" id="as-delete">Delete my account…</button>
        </section>`}
        </div>
      </div>
    </div>`);

  const box = document.getElementById('acct-set');
  // Tabs (arrow keys move between them)
  const tabBtns = [...box.querySelectorAll('.as-tab')];
  const showTab = id => tabBtns.forEach(b => {
    const on = b.dataset.tab === id;
    b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
    document.getElementById('as-panel-' + b.dataset.tab).hidden = !on;
  });
  tabBtns.forEach((b, i) => {
    b.onclick = () => showTab(b.dataset.tab);
    b.onkeydown = e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabBtns[(i + d + tabBtns.length) % tabBtns.length];
      n.focus(); showTab(n.dataset.tab);
    };
  });
  showTab(startTab);
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  box.querySelector('.as-x').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  box.querySelector('.as-x').focus();

  document.getElementById('as-copy')?.addEventListener('click', e => {
    navigator.clipboard?.writeText(formatAccountNo(profile.accountNo)).then(() => { e.target.textContent = 'Copied'; }).catch(() => {});
  });
  document.getElementById('as-signout').onclick = () => { close(); handleSignOut(); };
  document.getElementById('as-email-change').onclick = () => { close(); openEmailChange({ uid: user.uid, email, name: profile.name || '', self: true }); };
  const reset = document.getElementById('as-reset'), rmsg = document.getElementById('as-reset-msg');
  reset.onclick = async () => {
    if (!email) { rmsg.textContent = 'No email address on this account.'; return; }
    reset.disabled = true; rmsg.textContent = 'Sending…';
    try { await sendPasswordEmail(email); rmsg.textContent = `Sent to ${email}. Check your inbox (and spam).`; }
    catch (e) { rmsg.textContent = `Couldn't send it: ${e.message}`; reset.disabled = false; }
  };
  const hints = document.getElementById('as-hints'), hmsg = document.getElementById('as-hints-msg');
  if (hints) hints.onchange = async () => {
    const on = hints.checked;
    hmsg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', user.uid), { hintsOff: !on });
      profile.hintsOff = !on;
      hmsg.textContent = on ? 'On.' : 'Off.';
    } catch (e) { hints.checked = !on; hmsg.textContent = `Couldn't save: ${e.message}`; }
  };
  const news = document.getElementById('as-news'), nmsg = document.getElementById('as-news-msg');
  if (news) news.onchange = async () => {
    const on = news.checked;
    nmsg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', user.uid), on ? { 'emailPrefs.news': true, 'emailPrefs.newsAt': Date.now(), 'emailPrefs.newsHow': 'settings' } : { 'emailPrefs.news': false });
      profile.emailPrefs = { ...(profile.emailPrefs || {}), news: on };
      nmsg.textContent = on ? "On. Thanks!" : "Off.";
    } catch (e) { news.checked = !on; nmsg.textContent = `Couldn't save: ${e.message}`; }
  };
  const weekly = document.getElementById('as-weekly'), wmsg = document.getElementById('as-weekly-msg');
  if (weekly) weekly.onchange = async () => {
    const on = weekly.checked;
    wmsg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', user.uid), { 'emailPrefs.weekly': on });
      profile.emailPrefs = { ...(profile.emailPrefs || {}), weekly: on };
      wmsg.textContent = on ? "On. You'll get it on Sunday evenings." : "Off. You won't get the weekly summary.";
    } catch (e) { weekly.checked = !on; wmsg.textContent = `Couldn't save: ${e.message}`; }
  };
  const bu = document.getElementById('as-beta-upd'), bumsg = document.getElementById('as-beta-upd-msg');
  if (bu) bu.onchange = async () => {
    const on = bu.checked;
    bumsg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', user.uid), { 'emailPrefs.betaUpdates': on });
      profile.emailPrefs = { ...(profile.emailPrefs || {}), betaUpdates: on };
      bumsg.textContent = on ? 'On. Thanks!' : "Off. You won't get beta tester updates.";
    } catch (e) { bu.checked = !on; bumsg.textContent = `Couldn't save: ${e.message}`; }
  };
  const bw = document.getElementById('as-beta-welcome');
  if (bw) bw.onclick = () => { if (window.llBetaWelcome) window.llBetaWelcome(); else location.search = '?beta-welcome'; };
  const cls = document.getElementById('as-class'), cmsg = document.getElementById('as-class-msg');
  if (cls) cls.onchange = async () => {
    const on = cls.checked;
    cmsg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', user.uid), { 'emailPrefs.teacherWeekly': on });
      profile.emailPrefs = { ...(profile.emailPrefs || {}), teacherWeekly: on };
      cmsg.textContent = on ? "On. You'll get it on Sunday evenings." : "Off. You won't get the class summary.";
    } catch (e) { cls.checked = !on; cmsg.textContent = `Couldn't save: ${e.message}`; }
  };
  fillPlan(user, profile).catch(e => console.warn('Plan details not loaded', e.message));
  fillAllowance(user, profile).catch(e => console.warn('AI allowance not loaded', e.message));
  // Plan tab: a pointer to the share window, while friend's codes are switched on
  if (isParent || isAdmin) shareIsLive().then(on => {
    const sec = document.getElementById('as-share-link');
    if (!on || !sec) return;
    sec.hidden = false;
    document.getElementById('as-open-share').onclick = () => { close(); openShareWindow({ user, profile }); };
  }).catch(() => {});
  const del = document.getElementById('as-delete');
  if (del) del.onclick = () => { close(); openDeleteAccount({ uid: user.uid, name: profile.name || '', self: true, student: studentOnly }); };
}

// Are friend's codes switched on (Admin → Friend's codes)? The menu's
// "Share Lobe Limpet" and the Plan tab's pointer only show while they are.
export async function shareIsLive() {
  const { getReferralSettings, referralsLive } = await import('./referral.js?v=20261221b');
  return referralsLive(await getReferralSettings());
}

// "Share Lobe Limpet": its own window, opened from the menu (parent view)
// or the Plan tab of Account settings. Moved out of Account settings, where
// it was long and hard to find (Dec 2026).
export function openShareWindow({ user } = {}) {
  if (!user) return;
  document.getElementById('share-win')?.remove();
  injectStyle();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="as-overlay" id="share-win" role="dialog" aria-modal="true" aria-labelledby="sw-title">
      <div class="as-box">
        <div class="as-head">
          <h2 id="sw-title">Share Lobe Limpet</h2>
          <button class="as-x" aria-label="Close">✕</button>
        </div>
        <section class="as-sec as-share" id="as-share"><p class="as-hint">Getting your code…</p></section>
      </div>
    </div>`);
  const box = document.getElementById('share-win');
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  box.querySelector('.as-x').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  box.querySelector('.as-x').focus();
  const el = document.getElementById('as-share');
  fillShare(user, el).then(ok => {
    if (!ok && el.isConnected) el.innerHTML = '<p class="as-hint">Friend\'s codes aren\'t available just now. Please try again later.</p>';
  }).catch(e => {
    console.warn('Friend\'s code not loaded', e.message);
    if (el.isConnected) el.innerHTML = `<p class="as-hint">Couldn't get your code: ${esc(e.message)}</p>`;
  });
}

// Friend's code (referral.js): only while Admin has codes switched on.
// Made the first time it's shown. Phase 1: no reward, just a discount for them.
async function fillShare(user, el) {
  if (!el || user.isPreview) return false;
  const { getReferralSettings, referralsLive, myCode, shareLink, demoLink, shareMessage, SHARE_KINDS, DEFAULT_SHARE_TEXTS } = await import('./referral.js?v=20261221b');
  const settings = await getReferralSettings();
  if (!referralsLive(settings)) return false;
  const r = await myCode();
  if (!r?.on || !r.code || !el.isConnected) return false;
  const link = shareLink(r.code);
  // My children's first names, for {kids}
  const kids = [];
  (await getDocs(collection(db, 'users', user.uid, 'children')).catch(() => null))?.forEach(d => { const n = String(d.data().name || '').trim().split(/\s+/)[0]; if (n) kids.push(n); });
  const texts = { ...DEFAULT_SHARE_TEXTS, ...(settings.shareTexts || {}) };
  let kind = 'friends';
  try { kind = localStorage.getItem('ll_share_kind') || 'friends'; } catch (e) {}
  if (!SHARE_KINDS.some(k => k.id === kind)) kind = 'friends';
  const msgFor = k => shareMessage(texts[k] || DEFAULT_SHARE_TEXTS[k], r, { kids });
  let msg = msgFor(kind);
  const fams = r.joined === 1 ? '1 family has' : `${r.joined} families have`;
  el.innerHTML = `
    ${r.ambassador ? '<p class="as-amb">🌟 Founding ambassador. Thank you for helping other families find us!</p>' : ''}
    <p>Know a family who might find it useful? Share your code and they'll get <strong>${r.pct}% off their first year</strong> of Plus.</p>
    <div class="as-code"><span class="as-code-val">${esc(r.code)}</span>
      <button class="as-copy" data-copy="${esc(r.code)}">Copy code</button>
      <button class="as-copy" data-copy="${esc(link)}">Copy link</button>
      <button class="as-copy" data-copy="${esc(demoLink(r.code))}">Copy demo link</button></div>
    <p class="as-hint">The demo link lets them look around with an example student first, no sign-up needed, and keeps your code for them.</p>
    <p class="as-msg-q"><strong>Ready-made message for:</strong></p>
    <div class="as-kinds" role="group" aria-label="Message for">${SHARE_KINDS.map(k => `<button type="button" class="as-kind" data-kind="${k.id}" aria-pressed="false">${esc(k.label)}</button>`).join('')}</div>
    <p class="as-hint" id="as-kind-hint"></p>
    <textarea id="as-msg" class="as-msg" rows="7" aria-label="Your message (you can change it)"></textarea>
    <div class="as-share-btns">
      <a class="btn btn-secondary" id="as-wa" target="_blank" rel="noopener">Share on WhatsApp</a>
      ${navigator.share ? '<button class="btn btn-secondary" id="as-share-more">More ways to share</button>' : ''}
      <button class="as-copy" id="as-copy-msg">Copy message</button>
    </div>
    <p class="as-hint">${r.joined ? `${fams} got Plus with your code so far. ` : ''}Please share it with people you know, in your own words. It's for other families, not your own.</p>`;
  // Each share tap goes in the Activity log (ref.share): what was used, and which message.
  // Admin → Friend's codes counts them per parent. (What happens in WhatsApp can't be seen.)
  const kindLabel = () => SHARE_KINDS.find(x => x.id === kind)?.label || kind;
  let lastLog = '';
  const logShare = (how, withKind = true) => {
    const key = how + (withKind ? kind : '');
    if (key === lastLog) return;   // the same tap twice in a row counts once
    lastLog = key;
    logEvent('ref.share', { target: r.code, targetId: withKind ? kind : '', detail: withKind ? `${how} · ${kindLabel()} message` : how });
  };
  el.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => {
    logShare(b.textContent.trim().replace(/^Copy /, 'Copied ').replace(/^Copied code$/, 'Copied their code').replace(/^Copied link$/, 'Copied their link').replace(/^Copied demo link$/, 'Copied their demo link'), false);
    const was = b.textContent;
    navigator.clipboard?.writeText(b.dataset.copy).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; }, 1500); }).catch(() => {});
  });
  const box = el.querySelector('#as-msg'), wa = el.querySelector('#as-wa');
  const sync = () => { msg = box.value; wa.href = `https://wa.me/?text=${encodeURIComponent(msg)}`; };
  const pick = k => {
    kind = k;
    try { localStorage.setItem('ll_share_kind', k); } catch (e) {}
    el.querySelectorAll('.as-kind').forEach(b => { const on = b.dataset.kind === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    el.querySelector('#as-kind-hint').textContent = SHARE_KINDS.find(x => x.id === k)?.hint || '';
    box.value = msgFor(k); sync();
  };
  el.querySelectorAll('.as-kind').forEach(b => b.onclick = () => pick(b.dataset.kind));
  box.addEventListener('input', sync);
  pick(kind);
  wa.addEventListener('click', () => logShare('Shared on WhatsApp'));
  el.querySelector('#as-copy-msg').onclick = e => {
    logShare('Copied the message');
    navigator.clipboard?.writeText(msg).then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy message'; }, 1500); }).catch(() => {});
  };
  const more = document.getElementById('as-share-more');
  if (more) more.onclick = () => { logShare('Shared another way'); navigator.share({ title: 'Lobe Limpet', text: msg }).catch(() => {}); };
  return true;
}

// This month's AI use as a bar (ai-allowance.js); the person who pays sees who used it
async function fillAllowance(user, profile) {
  const el = document.getElementById('as-ai');
  if (!el) return;
  if (user.isPreview) { document.getElementById('as-ai-sec')?.setAttribute('hidden', ''); return; }
  const a = await loadAllowance(user.uid, profile).catch(() => null);
  if (!a) { document.getElementById('as-ai-sec')?.setAttribute('hidden', ''); return; }
  const names = {};
  if (a.payer && a.family) await Promise.all(Object.keys(a.family.members).filter(id => id !== user.uid).map(id =>
    getDoc(doc(db, 'users', id)).then(s => { if (s.exists()) names[id] = String(s.data().name || '').split(' ')[0]; }).catch(() => {})));
  if (el.isConnected) el.innerHTML = allowanceHtml(a, { uid: user.uid, names });
}

// Paid Plus (renewal date, Manage billing) or free Plus from an admin (end date)
async function fillPlan(user, profile) {
  const el = document.getElementById('as-plan');
  if (!el) return;
  const [billing, pricing] = await Promise.all([getBilling(user.uid), getPricing()]);
  const name = esc(pricing.planName || 'Plus');
  if (paidPlus(billing)) {
    const amt = billing.amountPence ? `, ${gbp(billing.amountPence)} a year` : '';
    const end = billing.cancelAt || billing.currentPeriodEnd;
    const when = billing.state === 'cancelling' ? `Cancelled: ends on ${shortDate(end)}`
      : billing.state === 'past_due' ? `<strong style="color:var(--color-danger,#c0392b)">Your last payment didn't go through.</strong> Update your card to keep Plus`
      : billing.trialEnd > Date.now() ? `Free until ${shortDate(billing.trialEnd)}, then renews each year`
      : `Renews on ${shortDate(billing.currentPeriodEnd)}`;
    el.innerHTML = `<strong>${name}</strong> (paid${amt}) · ${when} · <button class="as-copy" id="as-billing">Manage billing</button>`;
    document.getElementById('as-billing').onclick = async e => {
      e.target.disabled = true; document.getElementById('as-plan-msg').textContent = 'Opening…';
      try { await openBillingPortal(); } catch (err) { document.getElementById('as-plan-msg').textContent = err.message; e.target.disabled = false; }
    };
    return;
  }
  const gift = giftOf(profile);
  if (gift) el.innerHTML = `<strong>Plus</strong> (free${gift.until ? ` until ${shortDate(gift.until)}` : ''})${gift.until ? ' · <a href="plus.html">Keep Plus</a>' : ''}`;
}

function injectStyle() {
  if (document.getElementById('as-style')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="as-style">
  .as-overlay { position: fixed; inset: 0; z-index: 2900; background: rgba(10,12,20,0.5); display: flex; align-items: flex-start; justify-content: center; padding: 6vh 14px; overflow-y: auto; }
  .as-box { background: var(--color-surface, #fff); color: var(--color-text, #111); border-radius: 18px; width: 100%; max-width: 520px; box-shadow: 0 20px 60px rgba(0,0,0,0.25); padding: 8px 22px 20px; font-family: var(--font-body, system-ui); }
  .as-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 0 4px; }
  .as-head h2 { font-family: var(--font-heading, system-ui); font-size: 1.25rem; margin: 0; }
  .as-x { background: none; border: 0; font-size: 1.1rem; cursor: pointer; color: var(--color-text-muted); padding: 4px 8px; }
  .as-sec { border-top: 1px solid var(--color-border); padding: 14px 0; }
  .as-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--color-border); margin: 8px 0 0; overflow-x: auto; }
  .as-tab { font: inherit; font-family: var(--font-ui, system-ui); font-size: 0.9rem; font-weight: 600; background: none; border: 0; border-bottom: 2.5px solid transparent; margin-bottom: -1px; padding: 8px 12px; cursor: pointer; color: var(--color-text-muted); white-space: nowrap; }
  .as-tab:hover { color: var(--color-text, #111); }
  .as-tab[aria-selected="true"] { color: var(--color-primary); border-bottom-color: var(--color-primary); }
  .as-panel { min-height: 240px; }
  .as-panel > .as-sec:first-child { border-top: 0; }
  .as-panel[hidden], .as-sec[hidden] { display: none; }
  .as-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
  .as-row .as-hint { font-size: 0.82rem; }
  .as-share { border-top: 0; padding-top: 4px; }
  .as-fold > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 10px; }
  .as-fold > summary::-webkit-details-marker { display: none; }
  .as-fold > summary > span { flex: 1; }
  .as-fold > summary strong { display: block; font-size: 0.95rem; }
  .as-fold > summary small { display: block; font-size: 0.8rem; color: var(--color-text-muted); margin-top: 2px; }
  .as-fold > summary::after { content: '▾'; color: var(--color-text-muted); transition: transform .15s; }
  .as-fold[open] > summary::after { transform: rotate(180deg); }
  .as-fold[open] > summary { margin-bottom: 10px; }
  .as-sec h3 { font-family: var(--font-ui, system-ui); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-text-muted); margin: 0 0 8px; }
  .as-sec p { font-size: 0.9rem; line-height: 1.5; margin: 0 0 8px; }
  .as-sec a { color: var(--color-primary); }
  .as-no { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.04em; }
  .as-copy { background: none; border: 1px solid var(--color-border); border-radius: 999px; padding: 1px 8px; font: inherit; font-size: 0.75rem; cursor: pointer; color: var(--color-text-muted); margin-left: 4px; }
  .as-dl { display: grid; grid-template-columns: 90px 1fr; gap: 4px 12px; margin: 0 0 6px; font-size: 0.92rem; }
  .as-dl dt { color: var(--color-text-muted); } .as-dl dd { margin: 0; word-break: break-word; }
  .as-hint { color: var(--color-text-muted); font-size: 0.82rem !important; }
  span.as-msg:empty { display: none; }
  .as-msg { display: inline-block; margin-left: 10px; font-size: 0.85rem; color: var(--color-text-muted); }
  .as-check { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; font-size: 0.92rem; }
  .as-check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--color-primary); flex-shrink: 0; }
  .as-check small { display: block; color: var(--color-text-muted); font-size: 0.8rem; margin-top: 2px; }
  .as-other { margin-top: 14px; padding-top: 10px; border-top: 1px dashed var(--color-border, #d9e2e5); }
  .as-other-head { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--color-text-muted); }
  .as-role { font-style: normal; font-size: 0.72rem; font-weight: 700; padding: 1px 7px; border-radius: 99px; margin-right: 4px; background: color-mix(in srgb, var(--color-text-muted) 14%, transparent); }
  .as-danger { border: 1px solid color-mix(in srgb, var(--color-danger, #c0392b) 45%, transparent); border-radius: 12px; padding: 14px; margin-top: 10px; }
  .as-danger h3 { color: var(--color-danger, #c0392b); }
  .as-del { background: none; border: 1px solid var(--color-danger, #c0392b); color: var(--color-danger, #c0392b); border-radius: 999px; padding: 8px 16px; font: inherit; font-weight: 600; font-size: 0.88rem; cursor: pointer; }
  .as-amb { font-weight: 600; color: #8a5a00; background: #fff6df; border-radius: 10px; padding: 8px 12px; }
  .as-code { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 6px 0 10px; }
  .as-code-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.15rem; font-weight: 700; letter-spacing: 0.08em; padding: 4px 12px; border: 1.5px dashed var(--color-primary); border-radius: 10px; }
  .as-msg-q { margin: 12px 0 6px !important; }
  .as-kinds { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
  .as-kind { font: inherit; font-size: 0.85rem; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; cursor: pointer; }
  .as-kind.on { border-color: var(--color-primary); background: var(--color-primary); color: #fff; }
  textarea.as-msg { display: block; margin: 0 0 10px; width: 100%; box-sizing: border-box; font: inherit; font-size: 0.9rem; line-height: 1.45; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg, #fff); color: inherit; resize: vertical; }
  .as-share-btns { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .as-del:hover { background: color-mix(in srgb, var(--color-danger, #c0392b) 10%, transparent); }
  </style>`);
}
