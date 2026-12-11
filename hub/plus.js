// ============================================================
// LOBE LIMPET: "This comes with Plus" message
// Plus features are shown to everyone. Choosing one without Plus opens
// this dialog, with a link to the Plus page to upgrade.
// ============================================================

import { isPlusTier } from './auth.js?v=20261211d';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const PLUS_FEATURES = [
  'Every topic in the ready-made Lobe Limpet packs (each subject has free sample topics)',
  'Notes and questions made for you, from your own notes, a document or just a topic name',
  'Unlimited marking of written answers, with examiner-style feedback and spelling, punctuation and grammar (SPaG) feedback on longer answers',
  'Exam mode: timed exams mixed from a subject\'s topics, marked out of a total, with marks for each topic',
  'Show me how: step-by-step hints on a wrong answer, from the topic\'s notes, with another go after each step',
  'Exam-style questions: an example top-band answer beside yours, and what would get full marks',
  'Maths: a photo of your handwritten working, marked step by step (method, accuracy and independent marks)',
  'Flashcards made for you, with meanings filled in for the terms you type',
  'Upload PDFs and Word documents to build revision from',
  'Read scanned pages, photos and diagrams',
  'Suggested links to official exam board resources',
];

// feature: what they tried to use, e.g. "Make notes and questions"
export function showPlusUpsell(feature = '') {
  document.getElementById('plus-upsell')?.remove();
  if (!document.getElementById('plus-upsell-style')) document.head.insertAdjacentHTML('beforeend', `<style id="plus-upsell-style">
    .pu-overlay { position: fixed; inset: 0; z-index: 3500; background: rgba(10,12,20,0.5); display: flex; align-items: flex-start; justify-content: center; padding: 10vh 16px; overflow-y: auto; }
    .pu-box { background: var(--color-surface, #fff); color: var(--color-text, #111); border-radius: 18px; padding: 24px; max-width: 440px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.25); font-family: var(--font-body, system-ui); }
    .pu-badge { display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-ui, system-ui); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); padding: 4px 10px; border-radius: 999px; }
    .pu-box h2 { font-family: var(--font-heading, system-ui); font-size: 1.25rem; margin: 12px 0 6px; }
    .pu-box p { font-size: 0.92rem; line-height: 1.5; color: var(--color-text-muted, #555); margin: 0 0 12px; }
    .pu-box ul { margin: 0 0 16px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
    .pu-box li { display: flex; gap: 8px; font-size: 0.9rem; line-height: 1.4; }
    .pu-box li::before { content: '✓'; color: #0d8a7c; font-weight: 800; flex-shrink: 0; }
    .pu-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
  </style>`);
  document.body.insertAdjacentHTML('beforeend', `
    <div class="pu-overlay" id="plus-upsell" role="dialog" aria-modal="true" aria-labelledby="pu-title">
      <div class="pu-box">
        <span class="pu-badge">✨ Plus</span>
        <h2 id="pu-title">${feature ? `${esc(feature)} comes with Plus` : 'This comes with Plus'}</h2>
        <p>Plus does the setting up for you, so revision's ready when they are. Everything you use now stays free, including writing your own notes and questions.</p>
        <ul>${PLUS_FEATURES.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
        <p style="font-size:0.82rem;margin:-4px 0 14px;"><a href="help.html#plus" target="_blank" rel="noopener" style="color:inherit;">Questions about Plus? See Help</a></p>
        <div class="pu-actions">
          <button class="btn btn-secondary" id="pu-close">Maybe later</button>
          <a class="btn btn-primary" href="plus.html" id="pu-go">See what Plus adds</a>
        </div>
      </div>
    </div>`);
  const box = document.getElementById('plus-upsell');
  const close = () => box.remove();
  document.getElementById('pu-close').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
  document.getElementById('pu-go').focus();
}

// A small "Upgrade to Plus" link for page headers, always visible to people
// without Plus (and a quiet "Plus" badge for those who have it). Admins see
// nothing: they have everything.
export function plusPillHtml(profile, { short = false } = {}) {
  if (!document.getElementById('plus-pill-style')) document.head.insertAdjacentHTML('beforeend', `<style id="plus-pill-style">
    .plus-pill { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; text-decoration: none; font-family: var(--font-ui, system-ui); font-size: 0.8rem; font-weight: 800;
      color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); padding: 6px 12px; border-radius: 999px; box-shadow: 0 2px 8px rgba(224,100,63,0.25); }
    .plus-pill:hover { filter: brightness(1.05); }
    .plus-pill.have { background: none; color: #e0643f; box-shadow: none; border: 1px solid rgba(224,100,63,0.4); padding: 5px 10px; }
    @media (max-width: 600px) { .plus-pill .long { display: none; } }
  </style>`);
  const roles = new Set([...(profile?.roles || []), profile?.role].filter(Boolean));
  if (roles.has('admin')) return '';
  if (isPlusTier(profile)) {
    // Free Plus from an admin that ends soon: say how long is left (from 7 days before)
    const until = profile?.tierSource !== 'stripe' ? Number(profile?.plusUntil) || 0 : 0;
    const days = until ? Math.ceil((until - Date.now()) / 86400000) : 99;
    if (days <= 7) return `<a class="plus-pill" href="plus.html" title="Your free Plus ends on ${new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}">✨ Plus<span class="long">: ${days <= 1 ? 'last day' : `${days} days left`}</span></a>`;
    return `<a class="plus-pill have" href="plus.html" title="You have Lobe Limpet Plus">✨ Plus</a>`;
  }
  if (profile?._familyPlus === true) return `<a class="plus-pill have" href="plus.html" title="You have Lobe Limpet Plus through your parent">✨ Plus</a>`;
  return `<a class="plus-pill" href="plus.html" title="See what's in Plus">✨ <span class="long">Upgrade to </span>Plus</a>`;
}
