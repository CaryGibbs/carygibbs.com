// ============================================================
// LOBE LIMPET: friend's codes (referrals), Phase 1
// A parent shares their own code or link (…/?ref=DOUG27). The link's code is
// kept in this browser for 30 days (site.js and login.html store it), so it's
// still there when the family gets to the Plus page. The AI Worker checks
// every code and applies the discount at checkout; nothing here is trusted.
// Settings: Admin → Settings → Friend's codes (settings/referrals, or
// referralsDev on the dev site). With "on" false, none of this shows.
// ============================================================

import { db } from './firebase-config.js?v=20261210i';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { workerAction } from './ai.js?v=20261210i';
import { IS_DEV } from './billing.js?v=20261210i';

export const REFERRALS_DOC = IS_DEV ? 'referralsDev' : 'referrals';
export const REF_DEFAULTS = {
  on: false, phase: 1, percentOff: 20, foundingEnds: '2027-01-31', offerEnds: '', reviewOn: '2027-02-01',
  foundingCode: 'FOUNDING', foundingLimit: 100, rewardMonths: 2, rewardCap: 12, shareText: '',
};
// Used when Admin hasn't saved its own wording. {pct} {code} {link} are filled in.
export const DEFAULT_SHARE_TEXT = "We've been using Lobe Limpet for revision at home. It turns the sheets that come home from school into short quizzes and flashcards, and I can see what's been done. You can have a look around first, no sign-up needed: {demo}\n\nIt's free to start, and if you go for Plus, my code {code} gives you {pct}% off your first year.";

const KEY = 'll_ref';
const DAYS30 = 30 * 86400000;
export const normCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

export async function getReferralSettings() {
  const d = await getDoc(doc(db, 'settings', REFERRALS_DOC)).catch(() => null);
  const s = { ...REF_DEFAULTS, ...(d?.exists() ? d.data() : {}) };
  s.percentOff = Math.min(90, Math.max(1, Math.round(Number(s.percentOff) || REF_DEFAULTS.percentOff)));
  return s;
}
// Is the offer running? (switched on, and not past its end date)
export function referralsLive(s) {
  if (!s?.on) return false;
  return !(s.offerEnds && Date.now() > new Date(`${s.offerEnds}T23:59:59Z`).getTime());
}

// A code from a share link, kept for 30 days
export function storedRef() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (r?.code && Date.now() - (r.at || 0) < DAYS30) return normCode(r.code);
  } catch (e) { /* storage blocked */ }
  return '';
}
export function storeRef(code) {
  const c = normCode(code);
  if (!c) return;
  try { localStorage.setItem(KEY, JSON.stringify({ code: c, at: Date.now() })); } catch (e) { /* storage blocked */ }
}
export function clearRef() { try { localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ } }

// The Worker's answer for a code: { ok, kind, code, pct } or { ok: false, reason, message }
export const checkCode = code => workerAction('referralCheck', { code: normCode(code) });
// Your own code: { on, code, pct, joined, ambassador, shareText }
export const myCode = () => workerAction('referralCode');

// The link to share: the home page, which keeps the code for the Plus page
export function shareLink(code) {
  const home = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${home}?ref=${encodeURIComponent(code)}`;
}
// The read-only demo (demo/), with the code, so it's kept for sign-up and counted
export function demoLink(code) {
  const home = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${home}demo/?ref=${encodeURIComponent(code)}`;
}
// Ready-made messages for different groups (Dec 2026, from Cat's wording).
// Admin → Friend's codes can change each one (settings shareTexts.{id}).
// Fill-ins: {code} {pct} {link} (home page with the code) {demo} (demo with the
// code) {site} (plain home page, no code) {kids} (the sharer's children's first names).
export const SHARE_KINDS = [
  { id: 'friends', label: 'A friend', hint: 'Offers your code rather than leading with it. When they say yes, send them your link.' },
  { id: 'sats', label: 'Year 6 (SATs) group', hint: 'The SATs revision is free. Your link lets us see which families came via you.' },
  { id: 'secondary', label: 'Secondary school group', hint: 'For Year 7 to 11 parents. Your link gives them the discount.' },
];
export const DEFAULT_SHARE_TEXTS = {
  friends: "Do you use any revision websites at home? There's one that's really helped {kids}, called Lobe Limpet. It's new, made by a dad for his own kids. You upload their revision notes and it makes quizzes and flashcards for them, so you know they're revising the right stuff, and you can see their progress and what they need to work on. There are loads of free resources on there, and Plus (for making revision from your own notes) isn't expensive. Have a look: {site}\n\nLet me know if you'd like my code for {pct}% off the first year. Anything for revision without the row, right?!",
  sats: "Hi everyone. If you're looking for something more fun and interactive than past papers to help the kids prep for SATs, have a look at Lobe Limpet, made by a dad for his own kids: {link}\n\nIt has loads of quick-fire quizzes and flashcards, all the SATs revision is free, and you can see their progress and where they might need extra support. Worth a look. Anything for revision without the row, right?!",
  secondary: "Hi everyone. If you're looking for something to help the kids prepare for their next assessments, we've been using Lobe Limpet. You upload the exact pages they need to learn (a screenshot, photo or PDF) and it turns them into quick quizzes and flashcards, so you know they're learning the right stuff and you can watch their progress. It's been helping {kids} loads.\n\nHave a look: {link} (that link gets you {pct}% off the first year of Plus). You can also try it with an example student first, no sign-up needed: {demo}",
};
// "Jacob", "Jacob and Georgie", "Jacob, Georgie and Sam"; "us" if none
export const kidsText = names => { const n = (names || []).filter(Boolean); return !n.length ? 'us' : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`; };
export function shareMessage(text, { code, pct }, { kids = [] } = {}) {
  const home = location.origin + location.pathname.replace(/[^/]*$/, '');
  return String(text || DEFAULT_SHARE_TEXT).replace(/\{code\}/g, code).replace(/\{pct\}/g, String(pct)).replace(/\{link\}/g, shareLink(code))
    .replace(/\{demo\}/g, demoLink(code)).replace(/\{site\}/g, home).replace(/\{kids\}/g, kidsText(kids));
}
