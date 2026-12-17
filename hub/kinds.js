// ============================================================
// LOBE LIMPET: the five kinds of revision, named the same everywhere
// Today's plan, the Subjects tab, the top of a quiz or the Learn pages,
// and the What's what guide all use these, so a student always knows
// what they're doing and why.
//   learn     Learn             notes, map and flashcards          (book)
//   quiz      Quiz              test yourself on a topic           (lightning)
//   review    Review            questions that come back           (repeat)
//   followup  Test follow-up    fix what a marked test showed      (target)
//   exam      Exam practice     exam mode, timed papers            (timer)
// ============================================================

// icon: the same line icon as the matching buttons (icons.js), so a label and its button look alike
export const KINDS = {
  learn:    { icon: 'book-open', label: 'Learn',          colour: '#2f6fb5', line: 'Get to know a topic: notes, the map and flashcards.' },
  quiz:     { icon: 'zap',       label: 'Quiz',           colour: '#cf4f25', line: 'Test yourself on a topic or a whole subject.' },
  review:   { icon: 'repeat',    label: 'Review',         colour: '#6b4fc4', line: "Quick questions you've met before, back at the right time so you don't forget." },
  followup: { icon: 'target',    label: 'Test follow-up', colour: '#b8323a', line: 'Practise what a marked test showed you need to work on.' },
  exam:     { icon: 'timer',     label: 'Exam practice',  colour: '#23805a', line: 'Timed, exam-style questions marked out of a total.' },
};
export const KIND_ORDER = ['learn', 'quiz', 'review', 'followup', 'exam'];

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// A small coloured pill with the kind's icon: "[book] Learn"
export function kindBadge(kind, { small = false } = {}) {
  const k = KINDS[kind]; if (!k) return '';
  addKindCss();
  return `<span class="kind-badge k-${kind}${small ? ' sm' : ''}"><i data-icon="${k.icon}" aria-hidden="true"></i>${esc(k.label)}</span>`;
}

// What kind a quiz page is, from its address (quiz.html)
// test=…: areas to work on → follow-up; review=1 → review; exam=1 or a timed paper → exam
export function quizKindOf(params, { paper = false, exam = false } = {}) {
  const p = params instanceof URLSearchParams ? params : new URLSearchParams(params || '');
  if (p.get('review') === '1') return 'review';
  if (exam || paper || p.get('exam') === '1') return 'exam';
  if (/areas to work on|to work on$/i.test(p.get('test') || '')) return 'followup';
  return 'quiz';
}

/* The strip at the top of a quiz or Learn page: what this is, why, and the way back.
   trail: [{ label, href }] ending with the current page (no href) */
export function kindBarHtml(kind, { why = '', trail = [] } = {}) {
  const k = KINDS[kind]; if (!k) return '';
  addKindCss();
  const crumbs = trail.filter(t => t && t.label).map((t, i, a) => i < a.length - 1 && t.href
    ? `<a href="${esc(t.href)}">${esc(t.label)}</a>` : `<span aria-current="${i === a.length - 1 ? 'page' : 'false'}">${esc(t.label)}</span>`).join('<span class="kb-sep" aria-hidden="true">›</span>');
  return `<div class="kind-bar k-${kind}">
    ${crumbs ? `<nav class="kb-trail" aria-label="Where you are">${crumbs}</nav>` : ''}
    <div class="kb-main">${kindBadge(kind)}<span class="kb-why">${esc(why || k.line)}</span></div>
  </div>`;
}

// The one-line key for the Subjects tab
export function kindKeyHtml(kinds = ['learn', 'quiz', 'review']) {
  addKindCss();
  return `<div class="kind-key">${kinds.map(id => `<span>${kindBadge(id)} ${esc(KINDS[id].line.split(':')[0].replace(/\.$/, ''))}</span>`).join('')}</div>`;
}

/* What's what: a one-screen guide to Home's tabs and the kinds of revision.
   Shown once to students who have started (remembered in this browser), and from More. */
export function openWhatsWhat({ onClose = () => {} } = {}) {
  addKindCss();
  document.getElementById('ww')?.remove();
  const tabs = [
    ['calendar', 'Today', "What to do today, in order, with about how long it takes. Start here."],
    ['library', 'Subjects', 'Every subject and topic: learn it, quiz it or review it.'],
    ['file-text', 'Tests', "Tests coming up, results to add, marked papers and what they showed, and anything you're boosting."],
    ['trending-up', 'Progress', 'Your weekly goal, time spent, levels, badges and pearls.'],
    ['users', 'Friends', 'Your friends league: weekly points, ranks and inviting friends.'],
  ];
  document.body.insertAdjacentHTML('beforeend', `<div class="ww-overlay" id="ww" role="dialog" aria-modal="true" aria-labelledby="ww-title">
    <div class="ww-box">
      <button type="button" class="ww-x" aria-label="Close">✕</button>
      <h2 id="ww-title">What's what</h2>
      <p class="ww-intro">Home has five tabs.</p>
      <div class="ww-tabs">${tabs.map(([icon, name, line]) => `<div class="ww-tab"><i data-icon="${icon}"></i><div><b>${name}</b><span>${line}</span></div></div>`).join('')}</div>
      <p class="ww-intro">Everything you do is one of these. Look for the label at the top of the page.</p>
      <div class="ww-kinds">${KIND_ORDER.map(id => `<div class="ww-kind">${kindBadge(id)}<span>${esc(KINDS[id].line)}</span></div>`).join('')}</div>
      <div class="ww-acts"><button type="button" class="btn btn-primary ww-ok">Got it</button><a class="ww-help" href="help.html#whats-what">More in Help</a></div>
    </div></div>`);
  const box = document.getElementById('ww');
  const close = () => { box.remove(); document.removeEventListener('keydown', key); onClose(); };
  const key = e => { if (e.key === 'Escape') close(); };
  box.querySelector('.ww-x').onclick = close; box.querySelector('.ww-ok').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', key);
  window.claspHydrateIcons?.(box);
  box.querySelector('.ww-ok').focus();
}

function addKindCss() {
  if (typeof document === 'undefined' || document.getElementById('kind-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="kind-css">
.k-learn { --kc: #2f6fb5; } .k-quiz { --kc: #cf4f25; } .k-review { --kc: #6b4fc4; } .k-followup { --kc: #b8323a; } .k-exam { --kc: #23805a; }
/* One look for a kind's label and its buttons: a soft tint, a clear edge, the colour mixed with the page's text
   colour so it stays readable on light and dark looks, and the same line icon */
.kind-badge, .k-btn { color: color-mix(in srgb, var(--kc) 85%, var(--color-text, #222)) !important;
  background: color-mix(in srgb, var(--kc) 12%, var(--color-surface, #fff)) !important;
  border: 1.5px solid color-mix(in srgb, var(--kc) 50%, var(--color-surface, #fff)) !important; box-shadow: none !important; }
.kind-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 11px 3px 9px; border-radius: 999px; font-family: var(--font-ui); font-weight: 800; font-size: 0.8rem; line-height: 1.35; white-space: nowrap; vertical-align: middle; }
.kind-badge .icon, .kind-badge svg { width: 14px; height: 14px; stroke-width: 2.4; flex-shrink: 0; }
.kind-badge.sm { padding: 2px 9px 2px 7px; font-size: 0.74rem; gap: 4px; }
.kind-badge.sm .icon, .kind-badge.sm svg { width: 12px; height: 12px; }
.k-btn:hover, .k-btn:focus-visible { background: var(--kc) !important; color: #fff !important; border-color: var(--kc) !important; }
.kind-bar { max-width: 760px; margin: 10px auto 0; padding: 8px 14px; border-radius: 14px; background: color-mix(in srgb, var(--kc) 5%, var(--color-surface, #fff)); border: 1px solid color-mix(in srgb, var(--kc) 22%, var(--color-border, #e5e5e5)); border-left: 4px solid var(--kc); }
.kb-trail { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; font-family: var(--font-ui); font-size: 0.78rem; color: var(--color-text-muted); margin-bottom: 4px; }
.kb-trail a { color: var(--color-text-muted); text-decoration: underline; text-underline-offset: 2px; }
.kb-trail a:hover { color: var(--color-text); }
.kb-trail span[aria-current="page"] { color: var(--color-text); font-weight: 700; }
.kb-sep { opacity: 0.6; }
.kb-main { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
.kb-why { font-size: 0.85rem; color: var(--color-text); }
.kind-key { display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 0.82rem; color: var(--color-text-muted); margin: 0 2px 16px; }
.kind-key > span { display: inline-flex; align-items: center; gap: 6px; }
.ww-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(15, 23, 32, 0.5); display: flex; align-items: center; justify-content: center; padding: 16px; }
.ww-box { position: relative; background: var(--color-surface, #fff); color: var(--color-text); border-radius: 20px; max-width: 520px; width: 100%; max-height: 90vh; overflow: auto; padding: 22px 22px 18px; box-shadow: 0 20px 60px rgba(0,0,0,0.25); }
.ww-box h2 { margin: 0 0 4px; font-family: var(--font-display, var(--font-ui)); }
.ww-x { position: absolute; top: 12px; right: 12px; background: none; border: 0; font-size: 1.1rem; cursor: pointer; color: var(--color-text-muted); }
.ww-intro { margin: 10px 0 8px; font-size: 0.9rem; color: var(--color-text-muted); }
.ww-tabs, .ww-kinds { display: flex; flex-direction: column; gap: 8px; }
.ww-tab { display: flex; gap: 10px; align-items: flex-start; }
.ww-tab .icon, .ww-tab i, .ww-tab svg { width: 18px; height: 18px; flex-shrink: 0; margin-top: 2px; color: var(--color-primary); }
.ww-tab div { display: flex; flex-direction: column; } .ww-tab b { font-family: var(--font-ui); } .ww-tab span { font-size: 0.85rem; color: var(--color-text-muted); }
.ww-kind { display: grid; grid-template-columns: 140px 1fr; gap: 10px; align-items: center; font-size: 0.85rem; }
.ww-acts { display: flex; align-items: center; gap: 14px; margin-top: 16px; }
.ww-help { font-size: 0.85rem; color: var(--color-text-muted); }
@media (max-width: 480px) { .ww-kind { grid-template-columns: 1fr; gap: 2px; } }
</style>`);
}

// Styles go in as soon as this file loads, so buttons marked .k-btn match even before any label is drawn
addKindCss();
