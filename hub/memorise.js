/* ============================================================
   LOBE LIMPET: Memorise it (fading words, FB-35)
   Read a quote, definition or phrase, then watch its words fade a
   few at a time until you can type it or say it with nothing there.
   Free for everyone, no AI, and nothing they type is saved or sent.
     openMemorise({ title, text, lang, listen, quote, onKnown, next })
       lang     'fr' or 'es' in those subjects, else null
       listen   false where Listen can't read the language
       quote    the exact words matter, so another word with the same meaning doesn't count
       onKnown  called once when they've got the whole thing
       next     () => options for the next one, or null
   ============================================================ */
import { tokens, parts, canFade, fadeOrder, steps, firstLetter, compare, wordCount, ORDERS } from './fade-core.js?v=20261230f';
import './keyboard-room.js?v=20261230f';
import { listenBtn, wireListen, stopListening, canListen, addListenStyles, readyLang } from './listen.js?v=20261230f';
export { canFade };

// Does it look like a quote, where only the exact words will do? Said in the name, or in quote marks
export const isQuote = (text, ...names) => names.some(n => /\b(quot|poem|poetry|verse|lyric|speech|soliloqu|scripture|prayer|stanza)/i.test(n || '')) || /[“"][^”"]*\s[^”"]*\s[^”"]*[”"]|(^|\s)[‘'][^’']+\s[^’']+\s.*[’'](?=\W|$)/.test(text || '');

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ORDER_KEY = 'll_fadeOrder';
const getOrder = () => { try { const v = localStorage.getItem(ORDER_KEY); return ORDERS.some(o => o[0] === v) ? v : 'small'; } catch (e) { return 'small'; } };
const setOrder = v => { try { localStorage.setItem(ORDER_KEY, v); } catch (e) { /* private window */ } };

let m = null;   // what's open: { opts, all, chunks, part, list, order, plan, step, peeked, helped, view, back }

export const memoriseBtn = (id = '', cls = 'btn btn-secondary') => `<button type="button" class="${cls}"${id ? ` id="${id}"` : ''}><i data-icon="brain-circuit"></i> Memorise it</button>`;

export function openMemorise(opts) {
  if (!canFade(opts?.text)) return false;
  closeMemorise(); addStyles(); addListenStyles(); readyLang(opts.lang);
  const chunks = parts(opts.text);
  m = { opts, all: tokens(opts.text), chunks, part: 0, back: document.activeElement, scroll: document.body.style.overflow };
  begin(0);
  document.body.insertAdjacentHTML('beforeend', `<div class="mm" id="mm" role="dialog" aria-modal="true" aria-labelledby="mm-title">
    <div class="mm-top"><div class="mm-title" id="mm-title">${esc(opts.title || 'Memorise it')}</div>
      <button type="button" class="btn btn-ghost" data-mm="close"><i data-icon="x"></i> Close</button></div>
    <div class="mm-body" id="mm-body"></div><div class="mm-acts" id="mm-acts"></div></div>`);
  document.body.style.overflow = 'hidden';
  document.getElementById('mm').addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, true);
  draw();
  return true;
}
export function closeMemorise() {
  if (!m) return;
  stopListening();
  window.removeEventListener('keydown', onKey, true);
  document.getElementById('mm')?.remove();
  document.body.style.overflow = m.scroll || '';
  const back = m.back; m = null;
  if (back?.isConnected) back.focus?.();
}

// part: a part's number, or 'all' to put the parts together
function begin(part) {
  const whole = part === 'all';
  Object.assign(m, { part, list: whole ? m.all : m.chunks[part], step: 0, view: 'fade', peeked: new Set(), helped: false, typed: '', result: null });
  shuffleWords();
  m.plan = steps(m.order.length);
  // The parts are known by now, so go straight to first letters
  if (whole && m.chunks.length > 1) m.plan = [{ hide: 0 }, { hide: m.order.length, letters: true }, { hide: m.order.length }];
}
function shuffleWords() { m.order = fadeOrder(m.list, getOrder(), m.opts.lang); }
// Another word that means the same counts in English notes and flashcards, never in a quote
const meaningCounts = () => !m.opts.quote && !m.opts.lang && m.opts.listen !== false;
const isWhole = () => m.chunks.length === 1 || m.part === 'all';
const last = () => m.step === m.plan.length - 1;

function wordsHtml() {
  const plan = m.plan[m.step], gone = new Set(m.order.slice(0, plan.hide));
  return m.list.map((t, i) => {
    let w = esc(t.word);
    if (t.word && gone.has(i)) {
      // The word stays in its place, unseen, so a gap is exactly its size and no line ever moves
      if (m.peeked.has(i)) w = `<button type="button" class="mm-gap seen" data-gap="${i}" aria-label="${esc(t.word)}, showing. Tap to hide">${w}</button>`;
      else w = `<button type="button" class="mm-gap" data-gap="${i}" aria-label="${plan.letters ? `Word starting with ${esc(firstLetter(t.word))}` : 'Hidden word'}. Tap to peek"><span class="mm-hid" aria-hidden="true">${w}</span>${plan.letters ? `<span class="mm-first" aria-hidden="true">${esc(firstLetter(t.word))}</span>` : ''}</button>`;
    }
    return `<span class="mm-w">${esc(t.pre)}${w}${esc(t.post)}</span>${t.br ? '<br>' : ' '}`;
  }).join('');
}

function draw(focus = true) {
  const body = document.getElementById('mm-body'); if (!body || !m) return;
  stopListening();
  const plan = m.plan[m.step];
  const partLine = m.chunks.length > 1 ? `<div class="mm-part">${m.part === 'all' ? 'Now all together' : `Part ${m.part + 1} of ${m.chunks.length}`}</div>` : '';
  if (m.view === 'result') return drawResult(body, partLine);
  const dots = `<div class="mm-dots" role="img" aria-label="Step ${m.step + 1} of ${m.plan.length}">${m.plan.map((_, i) => `<i class="${i < m.step ? 'done' : i === m.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const say = m.step === 0 ? 'Read it through a couple of times, out loud if you can.'
    : last() ? 'All gone. Type it from memory, or say it out loud.'
    : plan.letters ? 'Just the first letters now. Say the whole thing.'
    : 'Say it with the missing words. Stuck? Tap a gap to peek.';
  body.innerHTML = `<div class="mm-headarea">${partLine}${dots}
    <p class="mm-say" id="mm-say" tabindex="-1">${say}</p></div>
    <div class="mm-text" id="mm-text">${wordsHtml()}</div>
    ${m.step === 0 ? `<div class="mm-order"><div class="mm-order-t" id="mm-order-t">Which words go first?</div>
        <div class="mm-seg" role="group" aria-labelledby="mm-order-t">${ORDERS.map(([k, l]) => `<button type="button" data-order="${k}" aria-pressed="${k === getOrder()}" class="${k === getOrder() ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="mm-note">${esc(ORDERS.find(o => o[0] === getOrder())[2])}</p></div>` : ''}
    ${last() ? `<label class="mm-label" for="mm-in">Type it here</label>
      <textarea class="mm-in" id="mm-in" rows="3" autocomplete="off" autocapitalize="sentences" autocorrect="off" spellcheck="false" placeholder="Capitals and punctuation don't matter">${esc(m.typed)}</textarea>` : ''}`;
  // Always the same two places: back on the left, on to the next on the right
  document.getElementById('mm-acts').innerHTML = `
      ${m.step ? '<button type="button" class="btn btn-ghost" data-mm="back"><i data-icon="arrow-left"></i> Bring some back</button>' : (m.opts.listen !== false && canListen() ? listenBtn('mm-listen', 'Listen to it') : '')}
      ${last() ? `<button type="button" class="btn btn-secondary" data-mm="said"><i data-icon="message-square"></i> I said it: show me</button>
        <button type="button" class="btn btn-primary" data-mm="check" id="mm-check"${m.typed.trim() ? '' : ' disabled'}><i data-icon="check"></i> Check it</button>`
      : `<button type="button" class="btn btn-primary" data-mm="next">${m.step === 0 ? "I've read it: start fading" : plan.letters ? 'Hide the letters' : 'Fade some more'} <i data-icon="arrow-right"></i></button>`}`;
  wireListen(document.getElementById('mm-listen'), () => [{ text: m.list.map(t => t.pre + t.word + t.post + (t.br ? '.' : '')).join(' '), el: document.getElementById('mm-text') }],
    { lang: m.opts.lang, onProblem: x => window.showToast?.(x, 'info') });
  const box = document.getElementById('mm-in');
  if (box) box.oninput = () => { m.typed = box.value; document.getElementById('mm-check').disabled = !box.value.trim(); };
  if (focus) document.getElementById('mm-say').focus({ preventScroll: true });
  body.scrollTop = 0;
}

function drawResult(body, partLine) {
  const r = m.result, spoken = r.spoken;
  const pct = spoken ? null : r.right / r.total, all = !spoken && r.right === r.total;
  const good = spoken ? r.said === true : pct >= 0.9;
  const close = !spoken && r.marks.includes('close'), same = spoken ? [] : Object.entries(r.used || {});
  const head = spoken ? (r.said === undefined ? 'How did you do?' : good ? "You've got it!" : 'Nearly there')
    : all ? (m.helped ? (same.length ? 'You know it, with a peek' : 'Every word, with a peek') : same.length ? 'You know it!' : 'Every word!') : good ? 'So close to perfect' : pct >= 0.6 ? 'Nearly there' : 'Good start';
  const line = spoken ? (r.said === undefined ? 'Check what you said against the words below.' : good ? '' : 'Bring some words back and build up again. That\'s what makes it stick.')
    : `You got ${r.right} of ${r.total} words.${all ? '' : ' The ones to work on are underlined.'}${close ? ' Dotted words are right, but check the spelling.' : ''}`;
  const marked = m.list.map((t, i) => { const k = spoken ? null : r.marks[i];
    const w = k === 'missed' ? `<b class="mm-missed">${esc(t.word)}<span class="mm-sr"> (missed)</span></b>` : k === 'same' ? `<span class="mm-same">${esc(t.word)}<span class="mm-sr"> (you put ${esc(r.used[i])}, which means the same)</span></span>` : k === 'close' ? `<span class="mm-close">${esc(t.word)}<span class="mm-sr"> (check the spelling)</span></span>` : esc(t.word);
    return `<span class="mm-w">${esc(t.pre)}${w}${esc(t.post)}</span>${t.br ? '<br>' : ' '}`; }).join('');
  const decided = !spoken || r.said !== undefined;
  const morePart = !isWhole();
  const nx = isWhole() && good && m.opts.next ? m.opts.next() : null;
  m.nextOpts = nx;
  body.innerHTML = `<div class="mm-headarea">${partLine}
    <h2 class="mm-head${good ? ' good' : ''}" id="mm-say" tabindex="-1">${head}</h2>
    ${line ? `<p class="mm-line">${line}</p>` : ''}</div>
    <div class="mm-text">${marked}</div>
    ${same.length ? `<p class="mm-note mm-samelist" id="mm-samelist"><strong>Same meaning, so it counts:</strong> ${same.map(([i, w]) => `you put “${esc(w)}” for “${esc(m.list[i].word)}”`).join('; ')}.</p>` : ''}
    ${decided && !spoken && !all && !m.opts.quote ? '<p class="mm-note">Quotes need the exact words. For a definition, what matters most is the meaning and the key words.</p>' : ''}`;
  document.getElementById('mm-acts').innerHTML = `
      ${!decided ? `<button type="button" class="btn btn-secondary" data-mm="said-no"><i data-icon="x"></i> Not quite</button><button type="button" class="btn btn-primary" data-mm="said-yes"><i data-icon="check"></i> Got it</button>`
      : good ? `<button type="button" class="btn btn-ghost" data-mm="again"><i data-icon="rotate-ccw"></i> Go again</button>
          ${morePart ? `<button type="button" class="btn btn-primary" data-mm="part">${m.part + 1 < m.chunks.length ? `On to part ${m.part + 2}` : 'Put it all together'} <i data-icon="arrow-right"></i></button>`
          : `${nx ? '<button type="button" class="btn btn-secondary" data-mm="nextone">Next one <i data-icon="arrow-right"></i></button>' : ''}<button type="button" class="btn btn-primary" data-mm="close"><i data-icon="check"></i> Done</button>`}`
      : `${morePart ? '<button type="button" class="btn btn-ghost" data-mm="part">Skip ahead</button>' : ''}
          <button type="button" class="btn btn-secondary" data-mm="retry"><i data-icon="refresh-cw"></i> Try from memory again</button>
          <button type="button" class="btn btn-primary" data-mm="build"><i data-icon="layers"></i> Build it back up</button>`}`;
  document.getElementById('mm-say').focus({ preventScroll: true });
  body.scrollTop = 0;
  // Peeking on the last step means it isn't known yet: a good try, but it doesn't count as learnt
  if (good && decided && isWhole() && !m.helped && !m.told) { m.told = true; m.opts.onKnown?.(); }
}

const goTo = n => { m.step = Math.max(0, Math.min(m.plan.length - 1, n)); m.peeked = new Set(); m.view = 'fade'; draw(); };
function onClick(e) {
  const gap = e.target.closest('[data-gap]');
  if (gap) {
    const i = +gap.dataset.gap; m.peeked.has(i) ? m.peeked.delete(i) : m.peeked.add(i);
    if (last()) m.helped = true;
    document.getElementById('mm-text').innerHTML = wordsHtml();
    document.querySelector(`#mm [data-gap="${i}"]`)?.focus({ preventScroll: true });
    return;
  }
  const o = e.target.closest('[data-order]');
  if (o) { setOrder(o.dataset.order); shuffleWords(); draw(false); document.querySelector(`#mm [data-order="${o.dataset.order}"]`)?.focus(); return; }
  const a = e.target.closest('[data-mm]')?.dataset.mm;
  if (!a) return;
  if (a === 'close') closeMemorise();
  else if (a === 'next') goTo(m.step + 1);
  else if (a === 'back') goTo(m.step - 1);
  else if (a === 'check') { if (!m.typed.trim()) return; m.result = compare(m.list, m.typed, { meaning: meaningCounts() }); m.view = 'result'; draw(); }
  else if (a === 'said') { m.result = { spoken: true }; m.view = 'result'; draw(); }
  else if (a === 'said-yes' || a === 'said-no') { m.result.said = a === 'said-yes'; draw(); }
  else if (a === 'retry') { m.typed = ''; m.helped = false; goTo(m.plan.length - 1); }
  else if (a === 'build') { m.typed = ''; m.helped = false; shuffleWords(); goTo(Math.min(m.plan.length - 1, 1)); }
  else if (a === 'again') { begin(m.part); draw(); }
  else if (a === 'part') { begin(m.part + 1 < m.chunks.length ? m.part + 1 : 'all'); draw(); }
  else if (a === 'nextone') { const n = m.nextOpts; if (n) openMemorise(n); }
}
// While it's open, keys belong to it, not to the page behind (which flips cards with Space)
function onKey(e) {
  if (!m) return;
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); closeMemorise(); return; }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'mm-in') { e.preventDefault(); document.getElementById('mm-check')?.click(); return; }
  if (e.key !== 'Tab') return;
  const all = [...document.querySelectorAll('#mm button:not([disabled]), #mm textarea')].filter(x => x.offsetParent !== null);
  if (!all.length) return;
  const i = all.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); all[all.length - 1].focus(); }
  else if (!e.shiftKey && i === all.length - 1) { e.preventDefault(); all[0].focus(); }
}

/* ── The student's own quote ──────────────────────────────
   Typed or pasted, kept on this device only (the last few). */
const mineKey = uid => `ll_fadeMine_${uid || 'x'}`;
const mine = uid => { try { const l = JSON.parse(localStorage.getItem(mineKey(uid)) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch (e) { return []; } };
const keepMine = (uid, l) => { try { localStorage.setItem(mineKey(uid), JSON.stringify(l.slice(0, 8))); } catch (e) { /* private window */ } };
export function openOwnQuote({ uid = '', dialog, closeDialog }) {
  const box = dialog(`<h2><i data-icon="brain-circuit"></i> Memorise a quote</h2>
    <p>Type or paste a quote, definition or phrase. The words fade a few at a time until you know it by heart.</p>
    <textarea class="field" id="own-text" maxlength="1500" aria-label="The words to memorise" placeholder="e.g. Fair is foul, and foul is fair" style="min-height:110px"></textarea>
    <div id="own-list"></div>
    <div class="dialog-actions"><span class="grow status" id="own-status">Kept on this device only.</span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="own-go" disabled>Start</button></div>`);
  const t = box.querySelector('#own-text'), go = box.querySelector('#own-go'), st = box.querySelector('#own-status');
  t.oninput = () => { const n = wordCount(t.value); go.disabled = !canFade(t.value); st.textContent = n && n < 3 ? 'Add a few more words.' : 'Kept on this device only.'; };
  const start = text => { keepMine(uid, [text, ...mine(uid).filter(x => x !== text)]); closeDialog(); openMemorise({ title: 'Memorise it', text, quote: true, listen: true }); };
  go.onclick = () => { const v = t.value.trim(); if (canFade(v)) start(v); };
  const drawList = () => {
    const l = mine(uid);
    box.querySelector('#own-list').innerHTML = l.length ? `<div class="mm-mine-t">Your last few</div>${l.map((x, i) => `<div class="mm-mine"><button type="button" data-own="${i}">${esc(x.length > 90 ? x.slice(0, 88) + '…' : x)}</button><button type="button" class="icon-only" data-own-del="${i}" aria-label="Remove this one" title="Remove"><i data-icon="x"></i></button></div>`).join('')}` : '';
    box.querySelectorAll('[data-own]').forEach(b => b.onclick = () => start(l[+b.dataset.own]));
    box.querySelectorAll('[data-own-del]').forEach(b => b.onclick = e => { e.stopPropagation(); keepMine(uid, l.filter((_, i) => i !== +b.dataset.ownDel)); drawList(); });
  };
  addStyles(); drawList(); t.focus();
}

function addStyles() {
  if (document.getElementById('mm-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="mm-css">
  .mm { position: fixed; inset: var(--llpr-h, 0px) 0 var(--kb, 0px); z-index: 2600; background: var(--color-bg); color: var(--color-text); display: flex; flex-direction: column; }
  .mm-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--color-border); background: var(--color-surface); }
  .mm-title { font-family: var(--font-heading); font-weight: 700; font-size: 1rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mm-top .btn { flex-shrink: 0; }
  /* On a tall screen the buttons sit near the words, not away at the bottom */
  .mm-body { flex: 0 1 600px; min-height: 0; overflow-y: auto; scrollbar-gutter: stable both-edges; padding: 20px 16px; display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }
  .mm-body > * { flex-shrink: 0; width: 100%; max-width: 680px; margin-left: auto; margin-right: auto; }
  /* The same height at every step, so the words below never move */
  .mm-headarea { min-height: 92px; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .mm-headarea > * { margin: 0; }
  @media (max-width: 520px) { .mm-headarea { min-height: 104px; } }
  .mm-part, .mm-order-t, .mm-label, .mm-mine-t { font-family: var(--font-ui); font-size: 0.82rem; font-weight: 700; color: var(--color-text-muted); }
  .mm-dots { display: flex; justify-content: center; gap: 6px; }
  .mm-dots i { width: 26px; height: 6px; border-radius: 9px; background: var(--color-border); }
  .mm-dots i.done { background: var(--color-primary); opacity: .45; } .mm-dots i.on { background: var(--color-primary); }
  .mm-say, .mm-line { font-size: 1rem; line-height: 1.5; color: var(--color-text-muted); margin-top: 0; margin-bottom: 0; }
  .mm-say:focus, .mm-head:focus { outline: none; }
  .mm-text { font-size: clamp(1.15rem, 4.4vw, 1.5rem); line-height: 1.95; font-weight: 500; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 18px; padding: 20px 18px; overflow-wrap: anywhere; }
  .mm-w { display: inline-block; max-width: 100%; }
  .mm-gap { position: relative; font: inherit; letter-spacing: inherit; line-height: 1.3; color: inherit; cursor: pointer; padding: 0; margin: 0; border: 0; vertical-align: baseline; background: var(--color-surface-2); box-shadow: 0 2px 0 var(--color-primary); border-radius: 4px 4px 0 0; text-align: left; animation: mm-in .35s ease; }
  .mm-gap::after { content: ''; position: absolute; inset: -7px -2px; }   /* easier to tap */
  .mm-hid { visibility: hidden; }
  .mm-first { position: absolute; left: 0; top: 0; }
  .mm-gap.seen { background: var(--color-primary-glow); }
  .mm-gap:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @keyframes mm-in { from { opacity: .2; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .mm-gap { animation: none; } }
  .mm-seg { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 8px 0; }
  .mm-seg button { font-family: var(--font-ui); font-size: 0.86rem; font-weight: 700; padding: 8px 14px; min-height: 40px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text-muted); cursor: pointer; }
  .mm-seg button.on { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary); }
  .mm-note { font-size: 0.86rem; color: var(--color-text-muted); margin-top: 0; margin-bottom: 0; line-height: 1.5; }
  .mm-label { text-align: left; margin-bottom: -10px; }
  .mm-in { font: inherit; font-size: 1.05rem; line-height: 1.5; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); resize: vertical; box-sizing: border-box; }
  .mm-in:focus { outline: 2px solid var(--color-primary); border-color: var(--color-primary); }
  .mm-acts { flex-shrink: 0; box-sizing: border-box; width: 100%; max-width: 712px; margin: 0 auto; padding: 12px 16px max(14px, env(safe-area-inset-bottom, 0px)); display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 10px; }
  .mm-acts > :first-child:not(:only-child) { margin-right: auto; }
  .mm-head { font-family: var(--font-heading); font-size: 1.5rem; margin-top: 0; margin-bottom: 0; } .mm-head.good { color: var(--color-success); }
  .mm-missed { font-weight: inherit; color: var(--color-danger); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .mm-close { text-decoration: underline dotted; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .mm-same { text-decoration: underline; text-decoration-color: var(--color-success); text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .mm-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .mm-mine-t { margin: 14px 0 6px; }
  .mm-mine { display: flex; gap: 6px; align-items: center; margin-bottom: 6px; }
  .mm-mine button:first-child { flex: 1; min-width: 0; text-align: left; font: inherit; font-size: 0.9rem; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); cursor: pointer; }
  @media (max-width: 520px) { .mm { justify-content: flex-start; } .mm-body { flex: 1 1 auto; } .mm-acts { gap: 8px; border-top: 1px solid var(--color-border); } .mm-acts .btn { justify-content: center; padding-left: 14px; padding-right: 14px; } .mm-acts .btn-primary { flex: 1 1 auto; } .mm-acts > :first-child:not(:only-child) { margin-right: 0; } }
  </style>`);
}
