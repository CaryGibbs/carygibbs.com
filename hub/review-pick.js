// ============================================================
// LOBE LIMPET: review by subject or topic (FB-113, Jacob)
//   reviewUrl     quiz.html link for Review today: everything due, or
//                 just one subject (rp + rs) or one topic (+ rt); rn is its
//                 name, for the quiz page's title
//   dueTree       what's due, by subject then topic, biggest first
//   openReviewPicker  "Review by topic" dialog from the hub: Review all,
//                 or one subject or topic at a time
// The mixed daily review stays the main route. A subject or topic review
// only counts towards "reviews done" for the day once nothing is left due
// (plan.js counts what's still due), so it can't be used to skip the rest.
// No rules or Worker changes: it only reads the student's own srs entries.
// ============================================================

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function reviewUrl({ p = '', s = '', t = '', name = '' } = {}) {
  const q = new URLSearchParams({ review: '1', groupId: 'all' });
  if (p && s) { q.set('rp', p); q.set('rs', s); if (t) q.set('rt', t); if (name) q.set('rn', name); }
  return 'quiz.html?' + q.toString();
}

// entries: due srs entries [{ id, p, s, t }]. Returns
// [{ p, s, n, topics: [{ t, n }] }], most due first.
export function dueTree(entries) {
  const subj = {};
  (entries || []).forEach(e => {
    if (!e?.p || !e?.s) return;
    const k = e.p + '/' + e.s;
    const row = subj[k] = subj[k] || { p: e.p, s: e.s, n: 0, topics: {} };
    row.n++;
    if (e.t) row.topics[e.t] = (row.topics[e.t] || 0) + 1;
  });
  return Object.values(subj)
    .map(r => ({ ...r, topics: Object.entries(r.topics).map(([t, n]) => ({ t, n })).sort((a, b) => b.n - a.n) }))
    .sort((a, b) => b.n - a.n);
}

// Due count for one subject (and topic), for buttons on the hub
export function dueCount(entries, p, s, t = '') {
  return (entries || []).filter(e => e.p === p && e.s === s && (!t || e.t === t)).length;
}

const CSS = `
.rp-dialog { position: fixed; inset: 0; z-index: 200; background: rgba(10,12,20,0.45); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
.rp-dialog .rp-box { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 16px); padding: 20px; width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0,0,0,0.2); }
.rp-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
.rp-head h2 { font-size: 1.15rem; font-weight: 800; margin: 0; }
.rp-close { background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: 8px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--color-text-muted); font-size: 1.1rem; flex-shrink: 0; }
.rp-intro { font-size: 0.86rem; color: var(--color-text-muted); margin: 0 0 12px; }
.rp-all { width: 100%; margin-bottom: 14px; }
.rp-subj { border: 1px solid var(--color-border); border-radius: 12px; margin-bottom: 10px; overflow: hidden; }
.rp-srow, .rp-trow { display: flex; align-items: center; gap: 10px; padding: 9px 12px; }
.rp-srow { background: var(--color-surface-2); }
.rp-trow + .rp-trow { border-top: 1px solid var(--color-border); }
.rp-name { flex: 1; min-width: 0; font-family: var(--font-ui); font-size: 0.9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-srow .rp-name { font-weight: 800; }
.rp-name small { display: block; font-weight: 600; font-size: 0.72rem; color: var(--color-text-muted); }
.rp-n { flex-shrink: 0; font-family: var(--font-ui); font-size: 0.78rem; font-weight: 700; color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.rp-go { flex-shrink: 0; font-family: var(--font-ui); font-size: 0.8rem; font-weight: 700; padding: 6px 12px; border-radius: 999px; text-decoration: none; background: var(--color-primary-glow); color: var(--color-primary); white-space: nowrap; }
.rp-go:hover { background: var(--color-primary); color: var(--color-on-primary); }
.rp-note { font-size: 0.8rem; color: var(--color-text-muted); margin: 6px 2px 0; }
`;

/* opts: { entries: due srs entries, subjects: [{ packId, id, name, emoji, packName? }],
           topics: { 'pack/subject': [{ id, name, locked? }] }, showPack, reviewSize } */
export function openReviewPicker({ entries = [], subjects = [], topics = {}, showPack = false, reviewSize = 15 } = {}) {
  if (!document.getElementById('rp-css')) document.head.insertAdjacentHTML('beforeend', `<style id="rp-css">${CSS}</style>`);
  document.getElementById('rp-dialog')?.remove();
  const subjOf = (p, s) => subjects.find(x => x.packId === p && x.id === s);
  // Only subjects the hub knows (packs the student still has) and topics they can open
  const tree = dueTree(entries).map(r => {
    const sub = subjOf(r.p, r.s);
    if (!sub) return null;
    const list = topics[r.p + '/' + r.s] || [];
    const named = r.topics.map(x => ({ ...x, topic: list.find(t => t.id === x.t) })).filter(x => x.topic && !x.topic.locked);
    const n = named.reduce((a, x) => a + x.n, 0) + r.topics.filter(x => !list.find(t => t.id === x.t)).reduce((a, x) => a + x.n, 0);
    return n ? { ...r, n, sub, named } : null;
  }).filter(Boolean);
  const total = tree.reduce((a, r) => a + r.n, 0);
  const many = n => `${n} due`;
  const topicRows = r => r.named.length > 1 ? r.named.map(x => `<div class="rp-trow">
      <span class="rp-name">${esc(x.topic.name)}</span><span class="rp-n">${many(x.n)}</span>
      <a class="rp-go" href="${esc(reviewUrl({ p: r.p, s: r.s, t: x.t, name: x.topic.name }))}" data-rp="topic">Review</a></div>`).join('') : '';
  const body = tree.length ? tree.map(r => `<div class="rp-subj">
      <div class="rp-srow"><span class="rp-name">${esc(r.sub.emoji || '📚')} ${esc(r.sub.name)}${showPack && r.sub.packName ? `<small>${esc(r.sub.packName)}</small>` : ''}${r.named.length === 1 ? `<small>${esc(r.named[0].topic.name)}</small>` : ''}</span>
        <span class="rp-n">${many(r.n)}</span>
        <a class="rp-go" href="${esc(reviewUrl({ p: r.p, s: r.s, name: r.sub.name }))}" data-rp="subject">Review</a></div>
      ${topicRows(r)}</div>`).join('')
    : `<p class="rp-intro">Nothing to review right now.</p>`;
  document.body.insertAdjacentHTML('beforeend', `<div class="rp-dialog" id="rp-dialog" role="dialog" aria-modal="true" aria-labelledby="rp-title"><div class="rp-box">
    <div class="rp-head"><h2 id="rp-title">Review by topic</h2><button type="button" class="rp-close" aria-label="Close">✕</button></div>
    <p class="rp-intro">Review today mixes everything that's due, which is the best way to make it stick. Want to focus? Pick a subject or topic.</p>
    ${total ? `<a class="btn btn-primary rp-all" href="${esc(reviewUrl())}" data-rp="all"><i data-icon="repeat"></i> Review everything (${total} due${total > reviewSize ? `, ${reviewSize} at a time` : ''})</a>` : ''}
    ${body}
    ${tree.length > 1 || tree.some(r => r.named.length > 1) ? `<p class="rp-note">Today's reviews are ticked off once nothing is left due.</p>` : ''}
  </div></div>`);
  const dlg = document.getElementById('rp-dialog');
  const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.rp-close')) close(); });
  dlg.querySelector('.rp-close').focus();
  return dlg;
}
