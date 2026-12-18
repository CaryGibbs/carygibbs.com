// ============================================================
// LOBE LIMPET: finding a pack in a long list
// Lobe Limpet (official) packs are grouped by level (GCSE, A level), then
// subject, with the exam board as a tag. A filter bar on top: level
// buttons, a board menu and a search box (subject, board, spec code, name).
// "My packs" stay first, untouched by the level and board filters.
// Used by the parent and teacher assign dialogs and My packs → "Start from
// a Lobe Limpet pack".
//
// A pack's level, subject and board come from its own fields (level,
// subject, examBoard, specCode) or, failing that, from a name written
// like "GCSE Biology (AQA 8461)" or "A level Economics A (Edexcel 9EC0)".
// ============================================================

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const LEVELS = ['Year 6', 'KS3', 'GCSE', 'AS level', 'A level', 'National 5', 'Higher', 'University', 'Professional', 'Driving'];
const LEVEL_LABEL = { 'Year 6': 'Year 6 / P7 (SATs)', Professional: 'Professional qualifications', Driving: 'Driving test' };
const normLevel = l => {
  const s = String(l || '').trim();
  if (/^gcse/i.test(s)) return 'GCSE';
  if (/^as[ -]?level/i.test(s)) return 'AS level';
  if (/^a[ -]?level/i.test(s)) return 'A level';
  return LEVELS.find(x => x.toLowerCase() === s.toLowerCase()) || '';
};
const normBoard = b => {
  const s = String(b || '').trim();
  if (/edexcel|pearson/i.test(s)) return 'Edexcel';
  if (/eduqas/i.test(s)) return 'Eduqas';
  if (/wjec/i.test(s)) return 'WJEC';
  if (/^ocr/i.test(s)) return 'OCR';
  if (/^aqa/i.test(s)) return 'AQA';
  if (/ccea/i.test(s)) return 'CCEA';
  return s;
};

export function packMeta(p = {}) {
  const name = String(p.name || '');
  const m = name.match(/^(GCSE|AS[ -]level|A[ -]level)\s+(.+?)(?:\s*\(([^)]*)\))?\s*$/i);
  const level = normLevel(p.level) || normLevel(m?.[1]);
  const inBrackets = (m?.[3] || '').trim();                 // "AQA 8461", "Edexcel 9EC0", "demo"
  const bm = inBrackets.match(/^(AQA|OCR|WJEC Eduqas|Eduqas|WJEC|Pearson Edexcel|Edexcel|CCEA)\b\s*(.*)$/i);
  const board = normBoard(p.examBoard) || (bm ? normBoard(bm[1]) : '');
  const code = String(p.specCode || (bm ? bm[2] : '') || '').trim();
  const subject = String(p.subject || (m ? m[2] : '') || '').trim();
  return { level, subject, board, code };
}

export const PICKER_CSS = `
  .pp-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 2px 0 10px; }
  .pp-levels { display: inline-flex; max-width: 100%; border: 1px solid var(--color-border); border-radius: 999px; overflow-x: auto; scrollbar-width: none; }
  .pp-levels::-webkit-scrollbar { display: none; }
  .pp-levels button { flex: none; white-space: nowrap; border: 0; background: none; padding: 6px 12px; font-family: var(--font-ui); font-size: 0.8rem; font-weight: 700; color: var(--color-text-muted); cursor: pointer; }
  .pp-levels button.on { background: var(--color-primary); color: var(--color-on-primary, #fff); }
  .pp-bar select, .pp-bar input { font: inherit; font-size: 0.85rem; padding: 6px 10px; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); color: var(--color-text); margin: 0 !important; }
  .pp-bar select { width: auto !important; flex: 0 0 auto; }
  .pp-bar input { flex: 1 1 180px; width: auto !important; min-width: 140px; }
  .pp-level { font-family: var(--font-ui); font-size: 0.8rem; font-weight: 800; color: var(--color-text); margin: 12px 0 2px; }
  .pp-subject { font-family: var(--font-ui); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted); margin: 8px 0 4px; }
  .pp-board { display: inline-block; margin-left: 6px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--color-border); font-family: var(--font-ui); font-size: 0.68rem; font-weight: 700; color: var(--color-text-muted); vertical-align: middle; white-space: nowrap; }
  .pp-none { font-size: 0.85rem; color: var(--color-text-muted); padding: 6px 0; }
  .pp-items { display: flex; flex-direction: column; gap: 8px; }
  /* fold: true — each subject folds shut under a tappable row */
  details.pp-fold { border: 1px solid var(--color-border); border-radius: 10px; margin: 6px 0; background: var(--color-surface); }
  details.pp-fold > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 9px 12px; font-family: var(--font-ui); font-size: 0.88rem; font-weight: 700; color: var(--color-text); }
  details.pp-fold > summary::-webkit-details-marker { display: none; }
  details.pp-fold > summary::before { content: '▸'; color: var(--color-text-muted); transition: transform 0.15s; }
  details.pp-fold[open] > summary::before { transform: rotate(90deg); }
  details.pp-fold .pp-n { margin-left: auto; font-size: 0.75rem; font-weight: 600; color: var(--color-text-muted); }
  details.pp-fold .pp-picked { font-size: 0.72rem; font-weight: 700; color: var(--color-primary); }
  details.pp-fold .pp-items { padding: 0 10px 10px; }
  /* Ticked packs that the filters would hide: listed here, so headings only show the chosen level */
  .pp-chosen { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0 0 10px; padding: 8px 10px; border: 1px dashed var(--color-border); border-radius: 10px; }
  .pp-chosen[hidden] { display: none; }
  .pp-chosen-l { font-family: var(--font-ui); font-size: 0.75rem; font-weight: 700; color: var(--color-text-muted); margin-right: 2px; }
  .pp-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 4px 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--color-primary) 12%, transparent); font-family: var(--font-ui); font-size: 0.78rem; font-weight: 600; color: var(--color-text); }
  .pp-chip button { border: 0; background: none; cursor: pointer; color: var(--color-text-muted); font-size: 0.8rem; padding: 2px 6px; border-radius: 999px; }
  .pp-chip button:hover { background: var(--color-border); }
`;
export function addPickerCss() {
  if (!document.getElementById('pack-picker-css')) document.head.insertAdjacentHTML('beforeend', `<style id="pack-picker-css">${PICKER_CSS}</style>`);
}
export const boardTagHtml = p => { const b = packMeta(p).board; return b ? `<span class="pp-board">${esc(b)}</span>` : ''; };

// mine: own packs; official: Lobe Limpet packs. item(p) returns one row's
// HTML (anything with a checkbox or button). Returns the picker's HTML;
// call wirePicker(container) once it's in the page.
// fold: subjects fold shut (opened when one is ticked, or by a search), for long lists in a small space
export function pickerHtml({ mine = [], official = [], item, mineTitle = 'My packs', officialTitle = 'Lobe Limpet packs', filterFrom = 6, fold = false, mineFirst = false }) {
  addPickerCss();
  const row = p => {
    const meta = packMeta(p);
    const hay = [p.name, p.description, meta.subject, meta.board, meta.code, meta.level].join(' ').toLowerCase();
    return `<div class="pp-item" data-name="${esc(p.name || '')}" data-level="${esc(meta.level)}" data-board="${esc(meta.board)}" data-hay="${esc(hay)}">${item(p)}</div>`;
  };
  const showBar = official.length >= filterFrom;
  const boards = [...new Set(official.map(p => packMeta(p).board).filter(Boolean))].sort();
  const levelsPresent = LEVELS.filter(l => official.some(p => packMeta(p).level === l));
  const bar = showBar ? `<div class="pp-bar">
      ${levelsPresent.length > 1 ? `<span class="pp-levels" role="group" aria-label="Level">
        <button type="button" class="on" data-pp-level="">All</button>${levelsPresent.map(l => `<button type="button" data-pp-level="${esc(l)}">${esc(LEVEL_LABEL[l] || l)}</button>`).join('')}</span>` : ''}
      ${boards.length > 1 ? `<select data-pp-board aria-label="Exam board"><option value="">All boards</option>${boards.map(b => `<option>${esc(b)}</option>`).join('')}</select>` : ''}
      <input type="search" data-pp-search placeholder="Search subject, board or spec code" aria-label="Search packs">
    </div>` : '';
  // Lobe Limpet packs: level → subject, A–Z
  const byLevel = {};
  official.forEach(p => { const m = packMeta(p); ((byLevel[m.level || 'Other'] ||= {})[m.subject || 'Other'] ||= []).push(p); });
  const levelOrder = [...LEVELS, 'Other'].filter(l => byLevel[l]);
  const officialHtml = levelOrder.map(l => {
    const subs = Object.keys(byLevel[l]).sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b, 'en-GB'));
    const items = s => byLevel[l][s].sort((a, b) => (packMeta(a).board || '').localeCompare(packMeta(b).board || '') || a.name.localeCompare(b.name));
    return `<div class="pp-group" data-pp-group><div class="pp-level">${esc(l === 'Other' ? 'Other packs' : LEVEL_LABEL[l] || l)}</div>${subs.map(s => fold
      ? `<details class="pp-group pp-fold" data-pp-group data-pp-fold><summary>${esc(s)} <span class="pp-picked" data-pp-picked></span><span class="pp-n">${items(s).length} pack${items(s).length === 1 ? '' : 's'}</span></summary>
        <div class="pp-items">${items(s).map(row).join('')}</div></details>`
      : `<div class="pp-group" data-pp-group>
        <div class="pp-subject">${esc(s === 'Other' ? (l === 'Other' ? '' : 'Other') : s)}</div>
        <div class="pp-items">${items(s).map(row).join('')}</div></div>`).join('')}</div>`;
  }).join('');
  const mineHtml = mine.length ? `<div class="pp-group" data-pp-group data-pp-mine><div class="pp-level">${esc(mineTitle)}</div><div class="pp-items">${mine.map(row).join('')}</div></div>` : '';
  const offTitle = officialTitle ? `<div class="pp-level" style="margin-top:14px;">${esc(officialTitle)}</div>` : '';
  // mineFirst: own packs on top, then the ready-made heading with the filters under it
  // (the filters only apply to ready-made packs, so own packs aren't searched either)
  if (mineFirst) return `<div class="pack-picker" data-pp-mine-first${fold ? ' data-pp-folded' : ''}>${mineHtml}
    ${official.length ? `${offTitle}${bar}<div class="pp-group" data-pp-group>${officialHtml}</div>` : ''}
    <div class="pp-none" hidden>No ready-made packs match. Try another level, board or word.</div></div>`;
  return `<div class="pack-picker"${fold ? ' data-pp-folded' : ''}>${bar}
    ${showBar && !fold ? '<div class="pp-chosen" data-pp-chosen hidden></div>' : ''}
    ${mineHtml}
    ${official.length ? `<div class="pp-group" data-pp-group>${offTitle}${officialHtml}</div>` : ''}
    <div class="pp-none" hidden>No packs match. Try another level, board or word.</div></div>`;
}

// opts.level: a level (or list of levels, first one present wins) to start filtered to
export function wirePicker(container, opts = {}) {
  const root = container?.querySelector?.('.pack-picker') || container;
  if (!root) return;
  const st = { level: '', board: '', q: '' };
  const mineFirst = root.hasAttribute('data-pp-mine-first');
  const apply = () => {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    const strip = root.querySelector('[data-pp-chosen]');
    const away = [];
    root.querySelectorAll('.pp-item').forEach(el => {
      const mine = !!el.closest('[data-pp-mine]');
      const chosen = !!el.querySelector('input:checked');
      const match = (mine || !st.level || el.dataset.level === st.level)
        && (mine || !st.board || el.dataset.board === st.board)
        && ((mine && mineFirst) || words.every(w => el.dataset.hay.includes(w)));
      // A ticked pack never disappears: it stays in place, or (with the
      // "Already chosen" row) moves up there so the headings only show the chosen level
      el.hidden = !match && !(chosen && !strip);
      if (strip && chosen && !match) away.push(el);
    });
    if (strip) {
      strip.hidden = !away.length;
      strip.innerHTML = away.length ? `<span class="pp-chosen-l">Already chosen:</span>` + away.map((el, i) =>
        `<span class="pp-chip">${esc(el.dataset.name || 'Pack')}<button type="button" data-pp-unpick="${i}" aria-label="Untick ${esc(el.dataset.name || 'pack')}">✕</button></span>`).join('') : '';
      strip.querySelectorAll('[data-pp-unpick]').forEach(b => b.onclick = () => {
        const inp = away[+b.dataset.ppUnpick]?.querySelector('input:checked');
        if (inp) { inp.checked = false; inp.dispatchEvent(new Event('change', { bubbles: true })); }
        apply();
      });
    }
    // Hide headings with nothing left under them (innermost first)
    [...root.querySelectorAll('[data-pp-group]')].reverse().forEach(g => {
      g.hidden = !g.querySelector('.pp-item:not([hidden])');
    });
    const none = root.querySelector('.pp-none');
    if (none) none.hidden = [...root.querySelectorAll('.pp-item:not([hidden])')].some(el => !mineFirst || !el.closest('[data-pp-mine]'));
    // Folded subjects: a search opens the ones that match; "2 chosen" on the folded row
    root.querySelectorAll('[data-pp-fold]').forEach(d => {
      const n = d.querySelectorAll('input:checked').length;
      const pk = d.querySelector('[data-pp-picked]'); if (pk) pk.textContent = n ? `${n} chosen` : '';
      if (words.length) d.open = !d.hidden;
      else if (st.searched) d.open = n > 0;
    });
    st.searched = words.length > 0;
  };
  root.querySelectorAll('[data-pp-level]').forEach(b => b.addEventListener('click', () => {
    st.level = b.dataset.ppLevel;
    root.querySelectorAll('[data-pp-level]').forEach(x => x.classList.toggle('on', x === b));
    apply();
  }));
  root.querySelector('[data-pp-board]')?.addEventListener('change', e => { st.board = e.target.value; apply(); });
  root.querySelector('[data-pp-search]')?.addEventListener('input', e => { st.q = e.target.value; apply(); });
  root.addEventListener('change', e => { if (e.target.matches?.('input[type="checkbox"]')) apply(); });
  // Start with ticked subjects open, the rest folded
  root.querySelectorAll('[data-pp-fold]').forEach(d => { if (d.querySelector('input:checked')) d.open = true; });
  const want = [].concat(opts.level || []).find(l => root.querySelector(`[data-pp-level="${CSS.escape(l)}"]`));
  if (want) { st.level = want; root.querySelectorAll('[data-pp-level]').forEach(x => x.classList.toggle('on', x.dataset.ppLevel === want)); }
  apply();
}
