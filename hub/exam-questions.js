// ============================================================
// LOBE LIMPET: Admin tools for exam-style (extended) questions
//  • Settings → Content tools → "Exam-style questions": pick a pack and a
//    subject, see each topic's exam-style questions and drafts, write drafts
//    for one topic or every topic that has none, and check them.
//  • Topic page (admin only): "Exam-style questions" opens that topic's drafts.
//  • Settings → "Marking check": answers we wrote at known marks, run through
//    the real marking prompt (run it whenever the prompt or model changes).
// Risk controls:
//  • AI-written questions are saved as DRAFTS on the topic (topic.extDrafts),
//    which students never see, on any version of the app.
//  • Each draft gets a second, strict AI check (spec, board style, levels,
//    accuracy, top-band answer, originality); problems are shown on the card.
//  • A draft only reaches students when an admin approves it, and approval
//    refuses levels that don't cover 1 to the mark value.
// See extended.js for the data model and prompts.
// ============================================================

import { db, auth } from './firebase-config.js?v=20261211a';
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { askClaude, jsonOf } from './ai.js?v=20261211a';
import { isOfficialPack } from './packs.js?v=20261211a';
import { logEvent } from './log.js?v=20261211a';
import { inOrder } from './order.js?v=20261211a';
import { extWritePrompt, extCheckPrompt, tidyDraft, levelsToText, levelsFromText, levelProblems, levelsOf, plainScheme,
  isExtended, MARKING_CHECKS, extMarkingPrompt, clampToLevel, checkPassed, EXT_MODEL } from './extended.js?v=20261211a';
import { isSchemed, methodWritePrompt, methodCheckPrompt, tidyMethodDraft, schemeToText, schemeFromText, schemeProblems,
  METHOD_CHECKS, schemedPrompt, scoreSchemed, methodCheckPassed } from './methodmark.js?v=20261211a';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const rid = () => Math.random().toString(36).slice(2, 10);
// Subjects where exam-style questions don't fit. Maths gets method-marked questions
// instead of levels (M, A and B marks: methodmark.js, Medly gap 5)
export const NO_EXTENDED = /\b(arithmetic|spelling|grammar|punctuation)\b/i;
export const isMathsSubject = name => /\b(maths|mathematics|further maths|statistics)\b/i.test(name || '');
const isExamStyle = q => isExtended(q) || isSchemed(q);
const problemsOf = q => q.type === 'method' ? schemeProblems(q.scheme, q.marks) : levelProblems(q.levels, q.marks);

function addCss() {
  if (document.getElementById('xq-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="xq-css">
  .xq-ov { position: fixed; inset: 0; z-index: 3000; background: rgba(10,12,20,0.5); display: flex; justify-content: center; align-items: flex-start; padding: 5vh 12px; overflow-y: auto; }
  .xq-box { background: var(--color-surface); color: var(--color-text); border-radius: 16px; width: 100%; max-width: 860px; padding: 20px 22px; box-shadow: 0 20px 60px rgba(0,0,0,0.25); }
  .xq-box h2 { font-family: var(--font-heading); font-size: 1.25rem; margin: 0 0 4px; }
  .xq-sub { font-size: 0.86rem; color: var(--color-text-muted); margin: 0 0 14px; line-height: 1.45; }
  .xq-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
  .xq-x { background: none; border: 0; font-size: 1.4rem; cursor: pointer; color: var(--color-text-muted); }
  .xq-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 10px 0 14px; }
  .xq-card { border: 1px solid var(--color-border); border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; }
  .xq-card.ok { border-left: 4px solid var(--color-success); }
  .xq-card.warn { border-left: 4px solid var(--color-warning, #f59f00); }
  .xq-meta { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; font-family: var(--font-ui); font-size: 0.78rem; font-weight: 700; margin-bottom: 8px; }
  .xq-pill { border: 1px solid var(--color-border); border-radius: 999px; padding: 2px 8px; }
  .xq-pill.good { color: var(--color-success); border-color: var(--color-success); }
  .xq-pill.bad { color: var(--color-warning, #b86e00); border-color: var(--color-warning, #f59f00); }
  .xq-card label { display: block; font-family: var(--font-ui); font-size: 0.75rem; font-weight: 700; color: var(--color-text-muted); margin: 8px 0 3px; }
  .xq-card textarea, .xq-card input[type=number] { width: 100%; box-sizing: border-box; font: inherit; font-size: 0.88rem; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-bg, #fff); color: var(--color-text); }
  .xq-card input[type=number] { width: 90px; }
  .xq-issues { background: color-mix(in srgb, var(--color-warning, #f59f00) 10%, transparent); border-radius: 8px; padding: 8px 10px; font-size: 0.84rem; margin: 6px 0; }
  .xq-issues ul { margin: 4px 0 0 1.1em; padding: 0; }
  .xq-acts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  .xq-empty { color: var(--color-text-muted); font-size: 0.9rem; padding: 12px 0; }
  .xq-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
  .xq-table th, .xq-table td { text-align: left; padding: 6px 6px; border-bottom: 1px solid var(--color-border); vertical-align: top; }
  .xq-table th { font-family: var(--font-ui); font-size: 0.74rem; color: var(--color-text-muted); }
  .xq-table .n { text-align: center; white-space: nowrap; }
  .xq-table button { font-size: 0.78rem; padding: 4px 10px; }
  .xq-pass { color: var(--color-success); font-weight: 800; } .xq-fail { color: var(--color-danger); font-weight: 800; }
  .xq-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .xq-row select { font: inherit; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--color-border); max-width: 100%; }
  </style>`);
}

function overlay(html) {
  addCss();
  document.getElementById('xq-ov')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="xq-ov" id="xq-ov" role="dialog" aria-modal="true"><div class="xq-box">${html}</div></div>`);
  const ov = document.getElementById('xq-ov');
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-xq-close]')) ov.remove(); });
  window.claspHydrateIcons?.(ov);
  return ov;
}

/* ── Reading a topic ────────────────────────────────────────── */
const subjCache = {}, packCache = {};
async function contextOf(p, s, t) {
  subjCache[p + '/' + s] = subjCache[p + '/' + s] || getDoc(doc(db, `content/${p}/subjects/${s}`)).then(x => x.data() || {});
  packCache[p] = packCache[p] || getDoc(doc(db, `content/${p}`)).then(x => x.data() || {});
  const [subj, pack, topicSnap, qSnap] = await Promise.all([subjCache[p + '/' + s], packCache[p],
    getDoc(doc(db, `content/${p}/subjects/${s}/topics/${t}`)), getDocs(collection(db, `content/${p}/subjects/${s}/topics/${t}/questions`))]);
  const topic = topicSnap.data() || {};
  const ext = []; qSnap.forEach(d => { const q = d.data(); if (isExamStyle(q)) ext.push({ id: d.id, ...q }); });
  return { p, s, t, subj, pack, topic, ext, ref: doc(db, `content/${p}/subjects/${s}/topics/${t}`), qPath: `content/${p}/subjects/${s}/topics/${t}/questions` };
}
const notesText = topic => (topic.keyPoints || []).map(g => `${g.group || 'Notes'}:\n` + (g.points || []).map(pt => `- ${pt.term}: ${pt.explanation}`).join('\n')).join('\n\n');

/* ── Writing drafts ─────────────────────────────────────────── */
// Writes `count` drafts for a topic, checks them, and saves them on the topic.
// Returns the drafts saved.
export async function writeDrafts(p, s, t, count = 2) {
  const c = await contextOf(p, s, t);
  const notes = notesText(c.topic);
  if (!notes.trim()) throw new Error('This topic has no notes yet. Make notes first, so the questions stay on the topic.');
  if (NO_EXTENDED.test(c.subj.name || '')) throw new Error(`Exam-style questions aren't used for ${c.subj.name}.`);
  const avoid = [...c.ext.map(q => q.question), ...(c.topic.extDrafts || []).map(d => d.question)];
  // Maths: method-marked questions (M, A, B marks); everything else: levels
  const maths = isMathsSubject(c.subj.name);
  const args = { topic: c.topic.name, notes, subj: c.subj, pack: c.pack, count, avoid };
  const raw = jsonOf(await askClaude('generation', maths ? methodWritePrompt(args) : extWritePrompt(args), 12000));
  let drafts = (raw.questions || []).map(maths ? tidyMethodDraft : tidyDraft)
    .filter(q => q.question && (maths ? q.scheme.length && q.method : q.levels.length && q.topBand)).slice(0, count);
  if (!drafts.length) throw new Error('The writer sent nothing usable. Try again.');
  // Second pass: a strict check of each draft (for maths, the checker solves each question itself)
  let checks = [];
  const ckArgs = { topic: c.topic.name, subj: c.subj, pack: c.pack, questions: drafts };
  try { checks = jsonOf(await askClaude('generation', maths ? methodCheckPrompt(ckArgs) : extCheckPrompt(ckArgs), 6000)).checks || []; }
  catch (e) { console.warn('Draft check failed', e.message); }
  drafts = drafts.map((q, i) => {
    const ck = checks.find(x => Number(x.n) === i + 1);
    const issues = [...problemsOf(q), ...((ck?.issues || []).filter(Boolean))];
    return { id: rid(), at: Date.now(), ...q, check: ck ? { ok: !!ck.ok && !issues.length, issues, fix: ck.fix || '' } : { ok: false, issues: [...issues, 'Not checked (the check didn\'t reply). Read it carefully.'], fix: '' } };
  });
  await updateDoc(c.ref, { extDrafts: [...(c.topic.extDrafts || []), ...drafts] });
  logEvent('content.questions', { target: `${c.subj.name || ''} › ${c.topic.name || ''}`, detail: `Wrote ${plural(drafts.length, 'exam-style draft')}` });
  return drafts;
}

/* ── A topic's drafts: check, edit, approve ─────────────────── */
export async function openTopicDrafts(p, s, t, { onChange = () => {} } = {}) {
  const ov = overlay(`<div class="xq-head"><div><h2>Exam-style questions</h2><p class="xq-sub" id="xq-sub">Loading…</p></div><button class="xq-x" data-xq-close aria-label="Close">×</button></div><div id="xq-body"></div>`);
  const body = ov.querySelector('#xq-body');
  let c;
  async function draw(note = '') {
    c = await contextOf(p, s, t);
    const drafts = c.topic.extDrafts || [];
    ov.querySelector('#xq-sub').innerHTML = `${esc(c.subj.name || '')} › ${esc(c.topic.name || '')}: ${plural(c.ext.length, 'exam-style question')} live, ${plural(drafts.length, 'draft')} to check. Students never see drafts. Read each one: the AI check helps, but you approve.`;
    body.innerHTML = `${note ? `<p class="xq-sub"><b>${esc(note)}</b></p>` : ''}
      <div class="xq-bar"><button class="btn btn-primary btn-sm" data-xq="write"><i data-icon="sparkles"></i> Write 2 drafts</button>
        ${drafts.some(d => d.check?.ok) ? `<button class="btn btn-secondary btn-sm" data-xq="approve-ok"><i data-icon="check"></i> Approve the ${plural(drafts.filter(d => d.check?.ok).length, 'draft')} with no issues</button>` : ''}
        <span class="ai-status" id="xq-status"></span></div>
      ${drafts.length ? drafts.map(card).join('') : '<p class="xq-empty">No drafts. Write some, or add one yourself with "Add a question myself" (Written answer, 6 marks or more, with levels).</p>'}
      ${c.ext.length ? `<h3 style="font-size:1rem;margin:16px 0 6px;">Live on this topic</h3>${c.ext.map(q => `<div class="xq-card ok"><div class="xq-meta"><span class="xq-pill">${q.marks} marks</span>${q.cmd ? `<span class="xq-pill">${esc(q.cmd)}</span>` : ''}</div>${esc(q.question)}</div>`).join('')}` : ''}`;
    window.claspHydrateIcons?.(body);
  }
  const card = d => {
    const bad = !d.check?.ok;
    return `<div class="xq-card ${bad ? 'warn' : 'ok'}" data-id="${esc(d.id)}">
      <div class="xq-meta"><span class="xq-pill">Draft</span>${d.cmd ? `<span class="xq-pill">${esc(d.cmd)}</span>` : ''}<span class="xq-pill ${bad ? 'bad' : 'good'}">${bad ? `⚠ ${plural((d.check?.issues || []).length, 'issue')}` : '✓ Check passed'}</span></div>
      ${bad && d.check?.issues?.length ? `<div class="xq-issues"><b>The check found:</b><ul>${d.check.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>${d.check.fix ? `<div style="margin-top:4px;"><b>Suggested fix:</b> ${esc(d.check.fix)}</div>` : ''}</div>` : ''}
      <label>Question</label><textarea rows="3" data-f="question">${esc(d.question)}</textarea>
      <label>Marks</label><input type="number" min="2" max="40" data-f="marks" value="${d.marks}">
      ${d.type === 'method' ? `<label>Final answer (blank for a "show that" or "prove" question)</label><textarea rows="1" data-f="answer">${esc(d.answer)}</textarea>
      <label>Also accept (one a line)</label><textarea rows="2" data-f="alternatives">${esc((d.alternatives || []).join('\n'))}</textarea>
      <label>Mark scheme (one mark a line: M1: what earns it, A1: …, B1: …; must add up to the marks)</label><textarea rows="5" data-f="scheme">${esc(schemeToText(d.scheme))}</textarea>
      <label>Worked solution (students see it after marking)</label><textarea rows="7" data-f="method">${esc(d.method)}</textarea>`
      : `<label>Levels (one a line: Level 3 (5–6 marks): what an answer at this level does)</label><textarea rows="5" data-f="levels">${esc(levelsToText(levelsOf(d)))}</textarea>
      <label>Indicative content (one point a line; a guide, not a checklist)</label><textarea rows="5" data-f="indicative">${esc((d.indicative || []).join('\n'))}</textarea>
      <label>Example top-band answer (Plus students see it beside theirs)</label><textarea rows="7" data-f="topBand">${esc(d.topBand)}</textarea>`}
      <div class="xq-acts"><button class="btn btn-primary btn-sm" data-xq="approve"><i data-icon="check"></i> Approve: students can use it</button>
        <button class="btn btn-secondary btn-sm" data-xq="save">Save changes</button>
        <button class="btn btn-ghost btn-sm" data-xq="discard">Discard</button></div></div>`;
  };
  // Read a card's fields back into a draft
  const read = (el, d) => {
    const v = f => el.querySelector(`[data-f="${f}"]`).value.trim();
    const marks = Math.max(2, Math.min(40, Math.round(Number(v('marks'))) || d.marks));
    if (d.type === 'method') {
      const q = { ...d, question: v('question'), marks, answer: v('answer'), alternatives: v('alternatives').split('\n').map(x => x.trim()).filter(Boolean), scheme: schemeFromText(v('scheme')), method: v('method') };
      q.markScheme = schemeToText(q.scheme);
      return q;
    }
    const q = { ...d, question: v('question'), marks,
      levels: levelsFromText(v('levels')), indicative: v('indicative').split('\n').map(x => x.trim()).filter(Boolean), topBand: v('topBand') };
    q.markScheme = plainScheme(q);
    return q;
  };
  const saveDrafts = list => updateDoc(c.ref, { extDrafts: list });
  async function approve(list) {
    const drafts = c.topic.extDrafts || [];
    for (const q of list) {
      const prob = problemsOf(q);
      if (!q.question || !(q.type === 'method' ? q.method : q.topBand)) throw new Error(q.type === 'method' ? 'A draft needs a question and a worked solution.' : 'A draft needs a question and a top-band answer.');
      if (prob.length) throw new Error(`Fix the ${q.type === 'method' ? 'mark scheme' : 'levels'} first: ${prob.join('; ')}.`);
    }
    for (const q of list) {
      const { id, at, check, revised, ...data } = q;
      await addDoc(collection(db, c.qPath), { ...data, ...(data.type === 'method' ? { type: 'method' } : { type: 'short', ext: true }), marksBy: 'ai', source: 'ai', createdAt: serverTimestamp(), approvedBy: auth.currentUser?.uid || '', approvedAt: Date.now() });
    }
    const gone = new Set(list.map(q => q.id));
    await saveDrafts(drafts.filter(d => !gone.has(d.id)));
    logEvent('content.questions', { target: `${c.subj.name || ''} › ${c.topic.name || ''}`, detail: `Approved ${plural(list.length, 'exam-style question')}` });
    onChange();
  }
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-xq]'); if (!b) return;
    const status = t => { const el = body.querySelector('#xq-status'); if (el) el.textContent = t; };
    const drafts = c.topic.extDrafts || [];
    const el = b.closest('.xq-card'), d = el && drafts.find(x => x.id === el.dataset.id);
    b.disabled = true;
    try {
      if (b.dataset.xq === 'write') { status('Writing and checking (about a minute)…'); const n = await writeDrafts(p, s, t, 2); await draw(`${plural(n.length, 'draft')} written. Read them below.`); onChange(); return; }
      if (b.dataset.xq === 'approve-ok') { const ok = drafts.filter(x => x.check?.ok); await approve(ok); await draw(`${plural(ok.length, 'question')} approved.`); return; }
      if (!d) return;
      if (b.dataset.xq === 'save') { const q = read(el, d); q.check = { ...(q.check || {}), ok: false, issues: [...problemsOf(q), 'Edited since the check: read it through before approving.'] }; await saveDrafts(drafts.map(x => x.id === d.id ? q : x)); await draw('Saved.'); return; }
      if (b.dataset.xq === 'discard') { if (!confirm('Discard this draft?')) return; await saveDrafts(drafts.filter(x => x.id !== d.id)); await draw('Discarded.'); onChange(); return; }
      if (b.dataset.xq === 'approve') { await approve([read(el, d)]); await draw('Approved: students can now get it in quizzes and Exam mode.'); }
    } catch (err) { status(''); alert(err.message); }
    finally { if (b.isConnected) b.disabled = false; }
  });
  await draw();
}

/* ── Settings card: by pack and subject, plus the marking check ── */
export function mountExamTool(root, { showToast = () => {} } = {}) {
  addCss();
  root.innerHTML = `
    <div class="ai-settings-head"><div>
      <h3>Exam-style questions</h3>
      <p>Longer questions marked in levels, with an example top-band answer. AI writes drafts from each topic's notes and checks them; students only see a question once you approve it. For maths subjects they're method-marked questions instead: a mark scheme of M, A and B marks, the working typed or (Plus) photographed.</p>
    </div></div>
    <div class="xq-row"><select id="xq-pack"><option value="">Choose a Lobe Limpet pack…</option></select><select id="xq-subj" hidden></select></div>
    <div id="xq-topics" style="margin-top:12px;"></div>
    <div class="ai-settings-actions" style="margin-top:12px;">
      <button class="btn btn-secondary" id="xq-check"><i data-icon="gauge"></i> Marking check</button>
      <span class="ai-status">Runs answers we wrote at known marks through the marking. Do it whenever the marking prompt or the model changes.</span>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  let packs = [], subjects = [], rows = [], stop = false;
  getDocs(collection(db, 'content')).then(snap => {
    snap.forEach(d => { const p = { id: d.id, ...d.data() }; if (isOfficialPack(p) && p.visibility !== 'library') packs.push(p); });
    packs.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    $('xq-pack').insertAdjacentHTML('beforeend', packs.map(p => `<option value="${esc(p.id)}">${esc(p.name || 'Untitled')}</option>`).join(''));
  });
  $('xq-pack').onchange = async () => {
    const p = $('xq-pack').value; $('xq-topics').innerHTML = ''; $('xq-subj').hidden = true; if (!p) return;
    const ss = await getDocs(collection(db, `content/${p}/subjects`));
    subjects = []; ss.forEach(d => subjects.push({ id: d.id, ...d.data() }));
    $('xq-subj').innerHTML = subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name || 'Subject')}</option>`).join('');
    $('xq-subj').hidden = subjects.length < 2;
    loadTopics();
  };
  $('xq-subj').onchange = () => loadTopics();
  async function loadTopics() {
    const p = $('xq-pack').value, s = $('xq-subj').value || subjects[0]?.id; if (!p || !s) return;
    const subj = subjects.find(x => x.id === s) || {};
    const box = $('xq-topics');
    if (NO_EXTENDED.test(subj.name || '')) { box.innerHTML = `<p class="xq-empty">${esc(subj.name)}: exam-style questions aren't used here.</p>`; return; }
    box.innerHTML = '<span class="ai-status">Loading topics…</span>';
    const ts = await getDocs(collection(db, `content/${p}/subjects/${s}/topics`));
    rows = await Promise.all(inOrder(ts).map(async t => {
      const q = await getDocs(collection(db, `content/${p}/subjects/${s}/topics/${t.id}/questions`)).catch(() => null);
      let ext = 0; q?.forEach(d => { if (isExamStyle(d.data())) ext++; });
      const ds = t.extDrafts || [];
      return { id: t.id, name: t.name || 'Topic', notes: (t.keyPoints || []).reduce((n, g) => n + (g.points || []).length, 0), ext, drafts: ds.length, passed: ds.filter(d => d.check?.ok).length };
    }));
    const none = rows.filter(r => r.notes && !r.ext && !r.drafts).length;
    const passed = rows.reduce((n, r) => n + r.passed, 0);
    box.innerHTML = `<div class="xq-bar"><button class="btn btn-primary btn-sm" id="xq-all"${none ? '' : ' disabled'}><i data-icon="sparkles"></i> Write 2 drafts for each topic with none (${none})</button>
      <button class="btn btn-secondary btn-sm" id="xq-okall"${passed ? '' : ' disabled'}><i data-icon="check"></i> Approve the ${plural(passed, 'draft')} that passed the check</button><button class="btn btn-secondary btn-sm" id="xq-stop" hidden>Stop</button><span class="ai-status" id="xq-st"></span></div>
      <table class="xq-table"><thead><tr><th>Topic</th><th class="n">Live</th><th class="n">Drafts (passed)</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr data-t="${esc(r.id)}"><td>${esc(r.name)}${r.notes ? '' : ' <small style="color:var(--color-text-muted)">(no notes yet)</small>'}</td><td class="n">${r.ext}</td><td class="n">${r.drafts}${r.drafts ? ` (${r.passed})` : ''}</td>
        <td class="n"><button class="btn btn-secondary" data-open="${esc(r.id)}"${r.notes ? '' : ' disabled'}>${r.drafts ? 'Check drafts' : 'Open'}</button></td></tr>`).join('')}</tbody></table>`;
    window.claspHydrateIcons?.(box);
    box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openTopicDrafts(p, s, b.dataset.open, { onChange: loadTopics }));
    $('xq-stop').onclick = () => { stop = true; };
    // Approve every draft in this subject that passed the AI check (an admin's choice, after reading them)
    $('xq-okall').onclick = async () => {
      if (!confirm(`Approve ${plural(passed, 'draft')} in ${subj.name || 'this subject'} that passed the check? Students can then get them in quizzes and Exam mode. Drafts with issues stay as drafts.`)) return;
      $('xq-okall').disabled = true;
      let n = 0;
      for (const r of rows.filter(r => r.passed)) {
        $('xq-st').textContent = `Approving: ${r.name}…`;
        try { n += await approvePassed(p, s, r.id); } catch (e) { console.warn(r.name, e.message); }
      }
      $('xq-st').textContent = `${plural(n, 'question')} approved.`;
      showToast(`${plural(n, 'exam-style question')} approved`, 'success');
      setTimeout(loadTopics, 300);
    };
    $('xq-all').onclick = async () => {
      const todo = rows.filter(r => r.notes && !r.ext && !r.drafts);
      stop = false; $('xq-all').disabled = true; $('xq-stop').hidden = false;
      let done = 0, failed = 0;
      for (const r of todo) {
        if (stop) break;
        $('xq-st').textContent = `Writing ${done + failed + 1} of ${todo.length}: ${r.name}…`;
        try { await writeDrafts(p, s, r.id, 2); done++; } catch (e) { failed++; console.warn(r.name, e.message); }
      }
      $('xq-st').textContent = `${plural(done, 'topic')} done${failed ? `, ${failed} failed (try those again)` : ''}${stop ? ' (stopped)' : ''}. Now check the drafts.`;
      $('xq-stop').hidden = true;
      showToast('Drafts written: check them before students see them', 'success');
      setTimeout(loadTopics, 300);
    };
  }
  $('xq-check').onclick = () => openMarkingCheck();
}

// Approve a topic's drafts that passed the check (and whose levels are sound): returns how many
export async function approvePassed(p, s, t) {
  const c = await contextOf(p, s, t);
  const drafts = c.topic.extDrafts || [];
  const ok = drafts.filter(d => d.check?.ok && !problemsOf(d).length && d.question && (d.type === 'method' ? d.method : d.topBand));
  for (const d of ok) {
    const { id, at, check, revised, ...data } = d;
    data.markScheme = data.type === 'method' ? schemeToText(data.scheme) : plainScheme(data);
    await addDoc(collection(db, c.qPath), { ...data, ...(data.type === 'method' ? { type: 'method' } : { type: 'short', ext: true }), marksBy: 'ai', source: 'ai', createdAt: serverTimestamp(), approvedBy: auth.currentUser?.uid || '', approvedAt: Date.now() });
  }
  if (ok.length) {
    const gone = new Set(ok.map(d => d.id));
    await updateDoc(c.ref, { extDrafts: drafts.filter(d => !gone.has(d.id)) });
    logEvent('content.questions', { target: `${c.subj.name || ''} › ${c.topic.name || ''}`, detail: `Approved ${plural(ok.length, 'exam-style question')}` });
  }
  return ok.length;
}

/* ── Marking check ──────────────────────────────────────────── */
export function openMarkingCheck() {
  const ov = overlay(`<div class="xq-head"><div><h2>Marking check</h2><p class="xq-sub">Answers we wrote at known marks (top, middle and low) for each sample question, marked by the real exam-style marking. A pass means the same level and a mark within 1 of ours (maths: the same mark, or within 1 on 6-mark questions). Each check costs about the same as marking one answer.</p></div><button class="xq-x" data-xq-close aria-label="Close">×</button></div>
    <div class="xq-row"><label for="xq-model" style="font-weight:700;font-size:0.85rem;">Model</label><select id="xq-model">
      <option value="">The model set for marking (6 to 8 marks); Sonnet 5.5 for 9 marks and up, as in quizzes</option>
      <option value="claude-haiku-5-5">Claude Haiku 5.5 for all</option><option value="claude-sonnet-5-5">Claude Sonnet 5.5 for all</option><option value="claude-opus-5-5">Claude Opus 5.5 for all</option></select>
      <button class="btn btn-primary btn-sm" id="xq-run">Run the check</button><span class="ai-status" id="xq-run-st"></span></div>
    <div id="xq-res" style="margin-top:12px;"></div>`);
  ov.querySelector('#xq-run').onclick = async () => {
    const forced = ov.querySelector('#xq-model').value;
    const res = ov.querySelector('#xq-res'), st = ov.querySelector('#xq-run-st');
    const rowsOut = []; let pass = 0, n = 0;
    ov.querySelector('#xq-run').disabled = true;
    for (const set of MARKING_CHECKS) {
      for (const c of set.cases) {
        n++; st.textContent = `Marking ${n}…`;
        let r = null, err = '';
        try {
          const model = forced || (Number(set.q.marks) >= 9 ? EXT_MODEL : undefined);
          r = clampToLevel(set.q, jsonOf(await askClaude('marking', extMarkingPrompt(set.q, c.answer, set.subj, { plus: true }), 2000, { model, noFallback: !!forced })));
        } catch (e) { err = e.message; }
        const ok = r && checkPassed(c, r); if (ok) pass++;
        rowsOut.push(`<tr><td>${esc(set.name)}</td><td class="n">L${c.level} · ${c.expect}</td><td class="n">${r ? `L${r.level} · ${r.score}` : '–'}</td><td class="n ${ok ? 'xq-pass' : 'xq-fail'}">${ok ? 'Pass' : 'Fail'}</td><td>${esc(err || r?.feedback || '')}</td></tr>`);
        res.innerHTML = `<table class="xq-table"><thead><tr><th>Question</th><th class="n">Ours</th><th class="n">Marker</th><th class="n"></th><th>Marker's feedback</th></tr></thead><tbody>${rowsOut.join('')}</tbody></table>`;
      }
    }
    // Maths: working marked against an M, A, B mark scheme (no levels)
    for (const set of METHOD_CHECKS) {
      for (const c of set.cases) {
        n++; st.textContent = `Marking ${n}…`;
        let r = null, err = '';
        try {
          const model = forced || (Number(set.q.marks) >= 6 ? EXT_MODEL : undefined);
          r = scoreSchemed(set.q, jsonOf(await askClaude('marking', schemedPrompt(set.q, c.answer, c.working, set.subj), 2000, { model, noFallback: !!forced })));
        } catch (e) { err = e.message; }
        const ok = r && methodCheckPassed(c, r); if (ok) pass++;
        rowsOut.push(`<tr><td>${esc(set.name)}</td><td class="n">${c.expect}</td><td class="n">${r ? r.score : '–'}</td><td class="n ${ok ? 'xq-pass' : 'xq-fail'}">${ok ? 'Pass' : 'Fail'}</td><td>${esc(err || (r ? r.lines.map(l => `${l.code} ${l.got ? '✓' : '✗'}`).join(' ') + ' · ' + r.feedback : ''))}</td></tr>`);
        res.innerHTML = `<table class="xq-table"><thead><tr><th>Question</th><th class="n">Ours</th><th class="n">Marker</th><th class="n"></th><th>Marker's feedback</th></tr></thead><tbody>${rowsOut.join('')}</tbody></table>`;
      }
    }
    st.textContent = `${pass} of ${n} passed.${pass < n ? ' Look at the fails: if the marker is consistently harsh or generous, the prompt or model needs a change before more questions go live.' : ' The marking matches ours.'}`;
    ov.querySelector('#xq-run').disabled = false;
  };
}
