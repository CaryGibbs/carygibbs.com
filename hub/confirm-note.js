// ============================================================
// LOBE LIMPET: "Confirm your email" note
// The free try of creating with AI needs a confirmed email address (the
// Worker checks it). This note shows on the home pages of anyone who still
// has their free try and hasn't confirmed yet, with a "Send me a link"
// button. Students added by a parent share the family's try, which the
// parent confirms, so they don't see it. Hidden for the rest of the visit
// if closed.
//   showConfirmNote(beforeEl, profile)
// ============================================================

import { auth } from './firebase-config.js?v=20261129d';
import { hasPlus, aiTrialLeft, isPreview, rolesOf } from './auth.js?v=20261129d';
import { workerAction } from './ai.js?v=20261129d';
import { sendEmailVerification } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const KEY = 'll_confirm_note_closed';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sharesFamilyTry(profile) {
  const r = rolesOf(profile);
  return r.has('student') && !r.has('parent') && !r.has('teacher') && !!(profile.parentUid || (profile.guardianIds || []).length);
}

export async function showConfirmNote(beforeEl, profile) {
  try {
    if (!beforeEl || isPreview() || !profile || hasPlus(profile) || aiTrialLeft(profile) <= 0 || sharesFamilyTry(profile)) return;
    try { if (sessionStorage.getItem(KEY)) return; } catch (e) {}
    const u = auth.currentUser;
    if (!u?.email || u.emailVerified) return;
    try { await u.reload(); } catch (e) {}
    if (auth.currentUser?.emailVerified) return;

    const box = document.createElement('div');
    box.className = 'confirm-note';
    box.setAttribute('role', 'status');
    box.style.cssText = 'display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;background:var(--color-surface,#fff);border:1.5px solid var(--color-primary,#e8603e);border-radius:14px;padding:14px 16px;margin:0 0 16px;';
    box.innerHTML = `
      <div style="font-size:1.4rem;line-height:1;" aria-hidden="true">✉️</div>
      <div style="flex:1;min-width:200px;">
        <strong>Confirm your email to unlock your free try of creating with AI</strong>
        <p class="cn-msg" style="margin:4px 0 10px;font-size:0.92rem;color:var(--color-text-muted,#5d7c89);line-height:1.45;">We'll send a link to <strong>${esc(u.email)}</strong>. Tap it, and you're done.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary cn-send" style="padding:8px 14px;font-size:0.88rem;">Send me a link</button>
          <button type="button" class="btn btn-secondary cn-done" style="padding:8px 14px;font-size:0.88rem;">I've confirmed it</button>
        </div>
      </div>
      <button type="button" class="cn-close" aria-label="Close" style="background:none;border:0;font-size:1.3rem;line-height:1;cursor:pointer;color:var(--color-text-muted,#5d7c89);">×</button>`;
    beforeEl.parentNode.insertBefore(box, beforeEl);

    const msg = box.querySelector('.cn-msg');
    const say = (html, err = false) => { msg.innerHTML = html; msg.style.color = err ? 'var(--color-danger,#b4502f)' : ''; };
    box.querySelector('.cn-close').onclick = () => { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} box.remove(); };
    box.querySelector('.cn-send').onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Sending…';
      try {
        const r = await workerAction('sendEmail', { kind: 'confirm' });
        if (r.already) { say("Your email is already confirmed. You're all set."); setTimeout(() => box.remove(), 2500); return; }
        say(`Sent to <strong>${esc(r.sentTo || u.email)}</strong>. Tap the link in the email (check spam too), then come back here.`);
        b.textContent = 'Send again';
      } catch (e) {
        // Our email couldn't go: fall back to Firebase's own confirm email
        try {
          await sendEmailVerification(auth.currentUser, { url: new URL('login.html', location.href).href });
          say(`Sent to <strong>${esc(u.email)}</strong>. Tap the link in the email (check spam too), then come back here.`);
          b.textContent = 'Send again';
        } catch (e2) {
          console.warn('Confirm email failed:', e.message, e2.message);
          say(/too-many/i.test(e2.code || '') ? "We've sent a few links already. Please check your inbox (and spam), or try again later." : "The link couldn't be sent just now. Please try again in a minute.", true);
          b.textContent = 'Send me a link';
        }
      }
      b.disabled = false;
    };
    box.querySelector('.cn-done').onclick = async () => {
      try { await auth.currentUser?.reload(); await auth.currentUser?.getIdToken(true); } catch (e) {}
      if (auth.currentUser?.emailVerified) { say("Confirmed. Your free try is ready to use. 🎉"); setTimeout(() => box.remove(), 2500); }
      else say("It isn't confirmed yet. Tap the link in the email we sent, then try again.", true);
    };
  } catch (e) { console.warn('Confirm note not shown:', e.message); }
}
