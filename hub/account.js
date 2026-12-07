// ============================================================
// LOBE LIMPET: deleting an account
// Used by: Account settings (account-settings.js, from your name in the adult
// sidebar), the student Profile (Account settings section),
// a parent removing a student who has no other parent, and Admin → Users.
//
// "Delete" puts the account in Recently deleted for 14 days (AI Worker,
// binAccount): the sign-in is switched off, it disappears from parents'
// and classes' lists, and paid Plus is set to stop at the end of the paid
// year. Whoever deleted it gets an Undo bar; admins can restore it from
// Admin → Users → Recently deleted, or delete it for good there. After 14
// days the Worker deletes it for good every morning: the sign-in, record,
// packs, links to parents, teachers and classes, email look-up, library
// reports and activity log entries.
// The Worker checks who is asking: yourself, a parent who is a student's
// only parent, or an admin (only the owner can delete an admin).
// ============================================================

import { auth } from './firebase-config.js?v=20261207z2';
import { PROXY_URL } from './ai.js?v=20261207z2';
import { showUndo } from './pack-bin.js?v=20261207z2';
import { signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

export const ACCOUNT_BIN_DAYS = 14;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

async function worker(action, uid, extra = {}) {
  const me = auth.currentUser;
  if (!me) throw new Error('Please sign in again.');
  const r = await fetch(PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await me.getIdToken()}` },
    body: JSON.stringify({ action, uid, ...extra }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.error?.message || `That didn't work (${r.status}). Please try again.`);
  return data;
}

// Delete an account (into Recently deleted). Returns { ok, binned, after } or throws.
export async function deleteAccount(uid) {
  await worker('binAccount', uid, { check: true });   // allowed? (nothing changes yet)
  const data = await worker('binAccount', uid);
  if (!data.binned) throw new Error('The account service needs updating before accounts can be deleted. Please try again later.');
  return data;
}
export const restoreAccount = uid => worker('restoreAccount', uid);
export const purgeAccount = uid => worker('purgeAccount', uid);
export const backupSignIns = () => worker('authBackup', '');

// "LL-7KQ4M", "ll7kq4m", "7KQ4M" and the email all match
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, '');
const normNo = s => norm(s).replace(/^ll-?/, '');
function typedMatches(typed, { email = '', accountNo = '' }) {
  const t = norm(typed);
  if (!t) return false;
  return (email && t === norm(email)) || (accountNo && normNo(typed) === normNo(accountNo));
}

/* ── Confirm dialog ──────────────────────────────────────────
   self: deleting your own account (type DELETE to confirm, then sign out).
   Otherwise: deleting someone else's (a student, or a user in Admin): type
   their email or account number (or DELETE if they have neither).
   notes: extra warnings (plain text), e.g. who gets Plus through this account.
   onDone(): after deleting. onRestored(): after Undo. */
// student: a student deleting their own account (no "students you look after")
export function openDeleteAccount({ uid, name = '', self = false, student = false, email = '', accountNo = '', notes = [], blocked = '', admin = false, onDone = null, onRestored = null } = {}) {
  document.getElementById('del-acct')?.remove();
  const who = self ? 'your account' : `${esc(name || 'this account')}'s account`;
  const byTyping = !self && (email || accountNo);
  const askFor = byTyping
    ? `Type ${email ? `their email <b>${esc(email)}</b>` : ''}${email && accountNo ? ' or ' : ''}${accountNo ? `account number <b>${esc(accountNo)}</b>` : ''} to confirm`
    : 'Type <b>DELETE</b> to confirm';
  const ok = v => byTyping ? typedMatches(v, { email, accountNo }) : v.trim().toUpperCase() === 'DELETE';
  const intro = self
    ? `<p>Your sign-in is switched off straight away and you'll be signed out. After ${ACCOUNT_BIN_DAYS} days your account is deleted for good: your progress (quizzes, streaks, badges, reviews and study plan)${student ? ', your flashcards' : ''} and any revision packs you made.</p>
       <p>Changed your mind? Email <a href="mailto:support@lobelimpet.com">support@lobelimpet.com</a> within ${ACCOUNT_BIN_DAYS} days and we can bring it back.</p>`
    : `<p>Their sign-in is switched off straight away and the account goes to <b>Recently deleted</b> for ${ACCOUNT_BIN_DAYS} days${admin ? ', where you can restore it' : ''}. After that it's deleted for good, with their progress and any revision packs they made.</p>
       ${admin ? '' : `<p>You can undo this straight after. Later, email <a href="mailto:support@lobelimpet.com">support@lobelimpet.com</a> within ${ACCOUNT_BIN_DAYS} days to bring it back.</p>`}`;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="da-overlay" id="del-acct" role="dialog" aria-modal="true" aria-labelledby="da-title">
      <div class="da-box">
        <h2 id="da-title">Delete ${who}?</h2>
        ${intro}
        ${self && !student ? '<p>Students you look after must be removed or deleted first, unless another parent also looks after them.</p>' : ''}
        ${notes.length || blocked ? `<div class="da-warn">${(blocked ? [blocked] : notes).map(n => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
        <label class="da-label"${blocked ? ' hidden' : ''}><span>${askFor}</span><input id="da-input" autocomplete="off" ${byTyping ? 'autocapitalize="none" spellcheck="false"' : 'autocapitalize="characters"'}></label>
        <div class="da-msg" id="da-msg" role="status"></div>
        <div class="da-actions">
          <button class="btn btn-secondary" id="da-cancel">Keep it</button>
          <button class="btn btn-danger" id="da-ok" disabled>Delete ${self ? 'my account' : 'account'}</button>
        </div>
      </div>
    </div>`);
  if (!document.getElementById('da-style')) document.head.insertAdjacentHTML('beforeend', `<style id="da-style">
    .da-overlay { position: fixed; inset: 0; z-index: 3000; background: rgba(10,12,20,0.5); display: flex; align-items: flex-start; justify-content: center; padding: 10vh 16px; overflow-y: auto; }
    .da-box { background: var(--color-surface, #fff); color: var(--color-text, #111); border-radius: 16px; padding: 22px; max-width: 460px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.25); font-family: var(--font-body, system-ui); }
    .da-box h2 { font-family: var(--font-heading, system-ui); font-size: 1.2rem; margin: 0 0 10px; }
    .da-box p { font-size: 0.9rem; line-height: 1.5; color: var(--color-text-muted, #555); margin: 0 0 10px; }
    .da-box b { color: var(--color-text, #111); overflow-wrap: anywhere; white-space: nowrap; }
    .da-warn { background: var(--color-warning-bg, #fff6e5); border: 1px solid var(--color-warning, #e6a23c); border-radius: 10px; padding: 10px 12px 2px; margin: 0 0 10px; }
    .da-warn p { color: var(--color-text, #111); }
    .da-label { display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; margin-top: 6px; }
    .da-label input { padding: 10px 12px; border-radius: 10px; font-size: 1rem; }
    .da-label[hidden] { display: none; }
    .da-msg { min-height: 1.2em; font-size: 0.85rem; margin-top: 8px; color: var(--color-danger, #c0392b); }
    .da-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
  </style>`);
  const box = document.getElementById('del-acct');
  const input = document.getElementById('da-input'), go = document.getElementById('da-ok'), msg = document.getElementById('da-msg');
  const close = () => box.remove();
  document.getElementById('da-cancel').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  input.oninput = () => { go.disabled = !!blocked || !ok(input.value); };
  input.focus();
  go.onclick = async () => {
    go.disabled = true; go.textContent = 'Deleting…'; msg.textContent = '';
    try {
      await deleteAccount(uid);
      if (self) {
        msg.style.color = 'inherit'; msg.textContent = 'Your account has been deleted. Signing you out…';
        await signOut(auth).catch(() => {});
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return;
      }
      close();
      onDone && onDone();
      showUndo(`${name || 'The account'} deleted`, async () => {
        await restoreAccount(uid);
        onRestored && onRestored();
      });
    } catch (e) {
      msg.textContent = e.message;
      go.textContent = `Delete ${self ? 'my account' : 'account'}`;
      go.disabled = !ok(input.value);
    }
  };
}
