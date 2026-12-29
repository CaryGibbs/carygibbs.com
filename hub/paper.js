// ============================================================
// LOBE LIMPET: print for paper revision
// A dialog to choose what to print (notes, recall sheet, cut-out
// flashcards, a practice quiz with an answer key) for some topics,
// then a clean page opens in its own window to print or save as PDF.
// The page itself is built in paper-core.js.
//
// openPaper({ profile, packs: [{ id, name }], packId, subjectId,
//             topicIds, parts: { notes, recall, cards, quiz }, forName })
// ============================================================

import { db, auth } from './firebase-config.js?v=20261229j';
import { topicLocked } from './access.js?v=20261229j';
import { inOrder } from './order.js?v=20261229j';
import { logEvent } from './log.js?v=20261229j';
import { paperPage, pickQuestions, planQuiz, questionText, PAPER_TYPES } from './paper-core.js?v=20261229j';
import { collection, getDocs, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// Where to log a printed quiz (dev or live, whichever this is)
export const logPageUrl = () => new URL('paper-results.html', location.href).href.replace(/^https?:\/\//, '').replace(/\?.*$/, '');

// Save a printed quiz under a new code (PQ- + 5 letters/numbers, no 0/O/1/I)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => 'PQ-' + Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
async function saveQuiz({ plan, packId, subjectId, subject, title, studentUid, studentName }) {
  const me = auth.currentUser?.uid;
  if (!me || !plan.length) return '';
  const data = {
    ownerUid: me, studentUid: studentUid || '', studentName: studentName || '',
    packId, subjectId, subject: subject || '', title: title || '',
    total: plan.reduce((n, e) => n + e.marks, 0),
    items: plan.map(e => ({ n: e.n, id: e.q.id || '', t: e.q._topic || '', type: e.type, marks: e.marks,
      text: questionText(e).slice(0, 600), key: String(e.key || '').slice(0, 1500), note: String(e.note || '').slice(0, 300) })),
    createdAt: serverTimestamp(),
  };
  // A clash with an existing code is refused (it would be an update), so try again
  for (let i = 0; i < 4; i++) {
    const code = newCode();
    try { await setDoc(doc(db, 'paperQuizzes', code), { code, ...data }); return code; }
    catch (e) { if (i === 3 || !/permission|exists/i.test(e.message)) { console.warn('Quiz code not saved:', e.message); return ''; } }
  }
  return '';
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const MAX_CARDS = 240;   // 30 sheets double-sided is plenty for one go

// Class names and ids start "ppr" (paper print): "pp" belongs to the Progress page
// and the pack picker, and sharing it left this dialog with no styles.
const CSS = `
  .ppr-back { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 1000; display: flex; align-items: flex-start; justify-content: center; padding: 16px; overflow-y: auto; }
  .ppr { background: var(--color-surface); color: var(--color-text); border-radius: 18px; padding: 20px; max-width: 560px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,.25); margin: auto 0; }
  .ppr h2 { font-family: var(--font-heading); font-size: 1.2rem; margin: 0 0 4px; display: flex; align-items: center; gap: 8px; }
  .ppr p.ppr-lead { color: var(--color-text-muted); font-size: .88rem; line-height: 1.5; margin: 0 0 14px; }
  .ppr h3 { font-family: var(--font-ui); font-size: .78rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--color-text-muted); margin: 14px 0 6px; }
  .ppr select { width: 100%; padding: 9px 10px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg, var(--color-surface)); color: var(--color-text); font: inherit; margin-bottom: 6px; }
  .ppr-topics { max-height: 190px; overflow-y: auto; border: 1px solid var(--color-border); border-radius: 10px; padding: 4px 10px; }
  .ppr-topics label { display: flex; gap: 8px; align-items: center; padding: 5px 0; font-size: .9rem; cursor: pointer; }
  .ppr-topics label.off { opacity: .55; cursor: default; }
  .ppr-topics .ppr-all { border-bottom: 1px solid var(--color-border); font-weight: 600; }
  .ppr-topics small { color: var(--color-text-muted); margin-left: auto; white-space: nowrap; }
  .ppr-parts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 480px) { .ppr-parts { grid-template-columns: 1fr; } }
  .ppr-part { display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; cursor: pointer; }
  .ppr-part:has(input:checked) { border-color: var(--color-primary); box-shadow: 0 0 0 1px var(--color-primary) inset; }
  .ppr-part input[type=checkbox] { margin-top: 3px; }
  .ppr-part strong { display: block; font-size: .92rem; }
  .ppr-part span { display: block; color: var(--color-text-muted); font-size: .8rem; line-height: 1.4; }
  .ppr-opts { margin-top: 8px; padding: 10px 12px; border-radius: 10px; background: var(--color-surface-2, rgba(0,0,0,.04)); font-size: .88rem; }
  .ppr-opts label { display: inline-flex; align-items: center; gap: 6px; margin: 3px 14px 3px 0; cursor: pointer; }
  .ppr-opts .ppr-row + .ppr-row { margin-top: 6px; }
  .ppr-opts .ppr-k { font-weight: 600; margin-right: 6px; }
  .ppr-est { font-size: .85rem; color: var(--color-text-muted); margin: 14px 0 0; min-height: 1.2em; }
  .ppr-est.err { color: var(--color-danger); }
  .ppr input[type=checkbox], .ppr input[type=radio] { width: auto; min-width: 0; flex: 0 0 auto; margin: 0; padding: 0; accent-color: var(--color-primary); }
  .ppr label { width: auto; }
  .ppr-log { display: flex; align-items: center; gap: 10px; padding: 10px 12px; margin: -4px 0 12px; border-radius: 12px; background: var(--color-surface-2, rgba(0,0,0,.04)); color: var(--color-text); text-decoration: none; font-size: .88rem; }
  .ppr-log:hover { color: var(--color-primary); }
  .ppr-log span { flex: 1; } .ppr-log b { color: var(--color-primary); }
  .ppr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
`;

function addCss() {
  if (document.getElementById('ppr-css')) return;
  const s = document.createElement('style'); s.id = 'ppr-css'; s.textContent = CSS; document.head.appendChild(s);
}

// Cards for a topic: a student's own set has cards; otherwise use its notes
function cardsOf(t) {
  if ((t.cards || []).length) return t.cards.filter(c => c.term || c.imageUrl)
    .map(c => ({ front: c.term || '', back: c.definition || '', image: c.imageUrl || '', topic: t.name }));
  return (t.keyPoints || []).filter(p => p.term || p.explanation)
    .map(p => ({ front: p.term || p.explanation, back: p.explanation || p.term, image: '', topic: t.name }));
}
const pointsOf = t => (t.keyPoints || []).filter(p => p.term || p.explanation)
  .map(p => ({ term: p.term || '', explanation: p.term ? p.explanation || '' : p.explanation, group: p.group || '' }));

export function openPaper(opts = {}) {
  addCss();
  const profile = opts.profile || {};
  const packs = opts.packs || [];
  let packId = opts.packId || packs[0]?.id || '';
  let subjects = [], topics = [], subjectId = opts.subjectId || '';
  let picked = new Set(opts.topicIds || []);
  const parts = { notes: false, recall: false, cards: false, quiz: false, leitner: false, ...(opts.parts || { notes: true, quiz: true }) };
  const fixed = !!(opts.subjectId && opts.topicIds?.length === 1 && opts.lockTopic);

  const back = document.createElement('div');
  back.className = 'ppr-back';
  back.innerHTML = `<div class="ppr" role="dialog" aria-modal="true" aria-labelledby="ppr-title">
    <h2 id="ppr-title"><i data-icon="file-text"></i> Print for paper revision</h2>
    <p class="ppr-lead">${opts.forName ? `Revision for ${esc(opts.forName)} to do on paper.` : 'Revise away from the screen.'} Choose what to print, then print it or save it as a PDF.</p>
    <a class="ppr-log" href="paper-results.html${opts.studentUid ? `?for=${encodeURIComponent(opts.studentUid)}` : ''}"><i data-icon="list-checks"></i><span><strong>Done a printed quiz?</strong> Log the results, or mark it from a photo</span><b aria-hidden="true">→</b></a>
    <div id="ppr-where"${fixed ? ' hidden' : ''}>
      <h3>What to revise</h3>
      <select id="ppr-pack"${packs.length > 1 ? '' : ' hidden'} aria-label="Revision pack">${packs.map(p => `<option value="${esc(p.id)}"${p.id === packId ? ' selected' : ''}>${esc(p.name || 'Pack')}</option>`).join('')}</select>
      <select id="ppr-subject" aria-label="Subject"><option>Loading…</option></select>
      <div class="ppr-topics" id="ppr-topics"></div>
    </div>
    <h3>What to print</h3>
    <div class="ppr-parts">
      ${partBox('notes', 'Revision notes', 'The key points, two columns a page.')}
      ${partBox('recall', 'Recall sheet', 'Key terms with space to write what they mean.')}
      ${partBox('cards', 'Flashcards', 'Cut-out cards, 8 to a page.')}
      ${partBox('quiz', 'Practice quiz', 'Questions with space to answer, plus an answer key.')}
      ${partBox('leitner', 'Leitner box kit', 'Box labels, the rules and a 4-week planner for reviewing cards on paper.')}
    </div>
    <div class="ppr-opts" id="ppr-card-opts" hidden><div class="ppr-row"><span class="ppr-k">Cards:</span>
      <label><input type="radio" name="ppr-layout" value="double" checked> Double-sided (answers on the back)</label>
      <label><input type="radio" name="ppr-layout" value="fold"> Single-sided (fold in half)</label></div></div>
    <div class="ppr-opts" id="ppr-quiz-opts" hidden>
      <div class="ppr-row"><span class="ppr-k">Questions:</span>${[10, 20, 30].map(n => `<label><input type="radio" name="ppr-count" value="${n}"${n === 10 ? ' checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="ppr-row"><span class="ppr-k">Types:</span>${PAPER_TYPES.map(t => `<label><input type="checkbox" name="ppr-type" value="${t.id}" checked> ${t.label}</label>`).join('')}</div>
    </div>
    <p class="ppr-est" id="ppr-est"></p>
    <div class="ppr-actions"><button class="btn btn-ghost" data-ppr-close>Cancel</button><button class="btn btn-primary" id="ppr-go" disabled><i data-icon="file-text"></i> Print</button></div>
  </div>`;
  document.body.appendChild(back);
  const $ = s => back.querySelector(s);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-ppr-close]')) close(); });

  function partBox(k, title, desc) {
    return `<label class="ppr-part"><input type="checkbox" data-part="${k}"${parts[k] ? ' checked' : ''}><div><strong>${title}</strong><span>${desc}</span></div></label>`;
  }

  async function loadSubjects() {
    $('#ppr-subject').innerHTML = '<option>Loading…</option>';
    $('#ppr-topics').innerHTML = '';
    try {
      subjects = inOrder(await getDocs(collection(db, `content/${packId}/subjects`)));
    } catch (e) { subjects = []; }
    if (!subjects.length) {
      $('#ppr-subject').innerHTML = '<option>No subjects in this pack yet</option>';
      topics = []; update(); return;
    }
    if (!subjects.some(s => s.id === subjectId)) { subjectId = subjects[0].id; picked = new Set(); }
    $('#ppr-subject').innerHTML = subjects.map(s => `<option value="${esc(s.id)}"${s.id === subjectId ? ' selected' : ''}>${esc(s.name || 'Subject')}</option>`).join('');
    await loadTopics();
  }

  async function loadTopics() {
    $('#ppr-topics').innerHTML = '<label class="off">Loading topics…</label>';
    try {
      topics = inOrder(await getDocs(collection(db, `content/${packId}/subjects/${subjectId}/topics`)))
        .map(t => ({ ...t, locked: topicLocked(t, profile) }));
    } catch (e) { topics = []; }
    const open = topics.filter(t => !t.locked);
    picked = new Set([...picked].filter(id => open.some(t => t.id === id)));
    if (!picked.size) open.forEach(t => picked.add(t.id));
    drawTopics();
  }

  function drawTopics() {
    if (!topics.length) { $('#ppr-topics').innerHTML = '<label class="off">No topics in this subject yet</label>'; update(); return; }
    const open = topics.filter(t => !t.locked);
    $('#ppr-topics').innerHTML = (open.length > 1 ? `<label class="ppr-all"><input type="checkbox" data-all${open.every(t => picked.has(t.id)) ? ' checked' : ''}> All topics</label>` : '') +
      topics.map(t => {
        const n = (t.cards || []).length || (t.keyPoints || []).length;
        return `<label${t.locked ? ' class="off"' : ''}><input type="checkbox" data-topic="${esc(t.id)}"${t.locked ? ' disabled' : picked.has(t.id) ? ' checked' : ''}> ${esc(t.name || 'Topic')}<small>${t.locked ? 'Plus' : n ? `${n} point${n === 1 ? '' : 's'}` : 'no notes yet'}</small></label>`;
      }).join('');
    update();
  }

  const chosen = () => topics.filter(t => picked.has(t.id) && !t.locked);
  const val = name => back.querySelector(`input[name=${name}]:checked`)?.value;
  const types = () => [...back.querySelectorAll('input[name=ppr-type]:checked')].map(i => i.value);

  // Rough page count, so a parent knows how much paper it'll take
  function update() {
    $('#ppr-card-opts').hidden = !parts.cards;
    $('#ppr-quiz-opts').hidden = !parts.quiz;
    const ts = chosen();
    let pages = 0;
    const nCards = Math.min(MAX_CARDS, ts.reduce((n, t) => n + cardsOf(t).length, 0));
    if (parts.notes) pages += ts.filter(t => pointsOf(t).length).reduce((n, t) => n + Math.max(1, Math.ceil(pointsOf(t).length / 30)), 0);
    if (parts.recall) pages += ts.filter(t => pointsOf(t).length).reduce((n, t) => n + Math.ceil(pointsOf(t).length / 14), 0);
    if (parts.cards) pages += val('ppr-layout') === 'fold' ? Math.ceil(nCards / 4) : Math.ceil(nCards / 8) * 2;
    if (parts.quiz) pages += Math.ceil(+val('ppr-count') / 8) + 1;
    if (parts.leitner) pages += 2;
    const anyPart = Object.values(parts).some(Boolean);
    const onlyKit = parts.leitner && !parts.notes && !parts.recall && !parts.cards && !parts.quiz;
    const est = $('#ppr-est');
    est.classList.remove('err');
    if (!ts.length && !onlyKit) est.textContent = topics.length ? 'Choose at least one topic.' : '';
    else if (!anyPart) est.textContent = 'Choose at least one thing to print.';
    else if (parts.quiz && !types().length) est.textContent = 'Choose at least one type of question.';
    else est.textContent = `About ${pages} page${pages === 1 ? '' : 's'}${parts.cards && val('ppr-layout') !== 'fold' ? ' (cards print double-sided)' : ''}.`;
    $('#ppr-go').disabled = (!ts.length && !onlyKit) || !anyPart || (parts.quiz && !types().length);
  }

  back.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'ppr-pack') { packId = t.value; subjectId = ''; picked = new Set(); loadSubjects(); return; }
    if (t.id === 'ppr-subject') { subjectId = t.value; picked = new Set(); loadTopics(); return; }
    if (t.dataset.all !== undefined) { topics.filter(x => !x.locked).forEach(x => t.checked ? picked.add(x.id) : picked.delete(x.id)); drawTopics(); return; }
    if (t.dataset.topic) { t.checked ? picked.add(t.dataset.topic) : picked.delete(t.dataset.topic); drawTopics(); return; }
    if (t.dataset.part) parts[t.dataset.part] = t.checked;
    update();
  });

  $('#ppr-go').addEventListener('click', async () => {
    // Open the window straight away (in the tap), or browsers block it
    const w = window.open('', '_blank');
    if (w) w.document.write('<!doctype html><meta charset="utf-8"><title>Lobe Limpet</title><p style="font:16px system-ui,sans-serif;text-align:center;margin-top:30vh;color:#555">Getting your pages ready…</p>');
    const go = $('#ppr-go'); go.disabled = true; go.textContent = 'Getting it ready…';
    try {
      const ts = chosen();
      const subject = subjects.find(s => s.id === subjectId)?.name || opts.subjectName || '';
      const title = !ts.length ? 'Leitner box kit' : ts.length === 1 ? ts[0].name : `${subject}${ts.length < topics.filter(t => !t.locked).length ? ` · ${ts.length} topics` : ''}`;
      let questions = [], plan = [], code = '';
      if (parts.quiz && ts.length) {
        const pool = [];
        await Promise.all(ts.map(async t => {
          const snap = await getDocs(collection(db, `content/${packId}/subjects/${subjectId}/topics/${t.id}/questions`)).catch(() => null);
          snap?.forEach(d => pool.push({ id: d.id, ...d.data(), _topic: t.id }));
        }));
        // A practice paper (e.g. the SATs arithmetic paper) prints whole and in order
        const paperTopic = ts.length === 1 && ts[0].paper;
        questions = paperTopic ? pool.sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0)) : pickQuestions(pool, +val('ppr-count'), types());
        plan = planQuiz(questions);
        if (plan.length) code = await saveQuiz({ plan, packId, subjectId, subject, title, studentUid: opts.studentUid, studentName: opts.forName });
      }
      const html = paperPage({
        title, subject, setName: ts.length === 1 ? ts[0].name : '',
        parts: { ...parts }, layout: val('ppr-layout') || 'double',
        topics: ts.map(t => ({ name: t.name, points: pointsOf(t) })),
        cards: ts.flatMap(cardsOf).slice(0, MAX_CARDS),
        plan, code, logUrl: logPageUrl(),
      });
      if (w && !w.closed) { w.document.open(); w.document.write(html); w.document.close(); }
      else printInFrame(html);
      const what = Object.keys(parts).filter(k => parts[k]).join(', ');
      logEvent('paper.print', { target: title || 'Leitner box kit', detail: `${what}${plan.length ? ` · ${plan.length} questions (${plan.reduce((n, e) => n + e.marks, 0)} marks)${code ? ` · ${code}` : ''}` : ''}` });
      close();
    } catch (e) {
      if (w && !w.closed) w.close();
      $('#ppr-est').textContent = 'Couldn\'t get that ready just now. Please try again.';
      $('#ppr-est').classList.add('err');
      go.disabled = false; go.innerHTML = 'Print';
    }
  });

  if (fixed) {
    // Straight to the one topic (e.g. a flashcard set or a topic page)
    topics = (opts.topics || []).map(t => ({ ...t, locked: topicLocked(t, profile) }));
    subjects = opts.subjectName ? [{ id: subjectId, name: opts.subjectName }] : [];
    if (topics.length) drawTopics(); else loadSubjects();
  } else if (packId) loadSubjects();
  else { $('#ppr-subject').innerHTML = '<option>No revision packs yet</option>'; update(); }
}

// Pop-ups blocked: print from a hidden frame on this page instead
function printInFrame(html) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(f);
  f.srcdoc = html.replace(/<script>window\.addEventListener\('load'[\s\S]*?<\/script>/, '');
  f.onload = () => { setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }, 400); };
}
