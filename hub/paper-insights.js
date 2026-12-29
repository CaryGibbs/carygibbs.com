// ============================================================
// LOBE LIMPET: test paper insights
// A parent or student adds a marked school test paper to a past exam in the
// study plan: photos (any number of pages), a PDF (teacher's marking on the
// page included) or a Word file, or a mix. AI reads the marks a few pages at
// a time (task 'papers': Plus, counted in pages a month per family, or one
// paper on the free try), or they fill it in themselves. They check it, then
// it's saved:
//   plan.exams[i].result         "34/50 (68%)", as "How did it go?" (as before)
//   users.examInsights[examKey]  { got, of, grade, strengths, getting, focus,
//                                  comments, by, at, focusUntil, ... }
// Practise these: a quiz on just the areas to work on (quiz.html ?topics=).
// Photos, files and question text are never stored.
// See claude/test-paper-insights.md.
// ============================================================

import { db } from './firebase-config.js?v=20261229h';
import { askClaude, jsonOf, workerAction, loadAiSettings, TASK_DEFAULTS } from './ai.js?v=20261229h';
import { logEvent } from './log.js?v=20261229h';
import { showPlusUpsell } from './plus.js?v=20261229h';
import { injectStyle as injectWizardStyle } from './topic-wizard.js?v=20261229h';
import { pdfPaperPictures, docxParts } from './doc-text.js?v=20261229h';
import { readingPrompt, mergeBatches, missingQuestions, sumQuestions, topicStats, skillStats, lostStats, resultText, examKeyOf, textPages, batchesOf, FOCUS_DAYS }
  from './paper-insights-core.js?v=20261229h';
import { doc, getDoc, getDocs, collection, updateDoc, FieldPath }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const first = n => String(n || '').trim().split(/\s+/)[0] || '';
const MAX_PAGES = 30;      // the Worker's limit for one paper
const BATCH = 16;          // pages per AI request (the Worker's most for papers): most papers, working pages included, are read in one go
const LONG_SIDE = 1568;    // pixels: the most the AI uses from a picture
const ROLES = [['answers', 'Marked answers'], ['working', 'Working / extra pages'], ['typed', 'Typed answers (no marks)'], ['questions', 'Question paper'], ['scheme', 'Mark scheme'], ['overview', 'Whole page (overview, free)']];
// Pages that count towards the month's pages (whole-page overviews of photo pages are free, FB-121)
const billable = pages => pages.filter(p => p.role !== 'overview').length;
const MAX_TOKENS = 16000;  // per request: a long paper's list of questions needs room (the Worker's most for papers)
const SECOND_LOOKS = 2;    // per batch: when a reply was cut off, or questions on the paper weren't read
const GROUPS = [['strength', 'Strength'], ['getting', 'Getting there'], ['focus', 'Work on'], ['out', 'Leave out']];

// The exam row a key refers to (rows have ids; older ones are matched on name and date)
const sameExam = (a, b) => !!a && !!b && (a.id && b.id ? a.id === b.id : (a.name || '') === (b.name || '') && a.start === b.start);

/* ── For other pages: the saved insights for an exam, a one-line summary and the quiz link ── */
export function insightsFor(profile, exam) { return profile?.examInsights?.[examKeyOf(exam)] || null; }

export function practiseHref(ins) {
  if (!ins?.packId || !ins?.subjectId) return '';
  const ids = (ins.focus || []).filter(t => t.id).map(t => t.id);
  const use = ids.length ? ids : (ins.getting || []).filter(t => t.id).map(t => t.id);
  if (!use.length) return '';
  return `quiz.html?${new URLSearchParams({ groupId: ins.packId, subjectId: ins.subjectId, subjectName: ins.subject || 'Quiz', topics: use.join(','), test: `${ins.exam || 'Test'}: areas to work on` })}`;
}

export function insightsLineHtml(ins) {
  if (!ins) return '';
  const names = l => (l || []).map(t => esc(t.name)).join(', ');
  const s = (ins.strengths || []).length ? `<span class="pi-l-s">💪 ${names(ins.strengths)}</span>` : '';
  const f = (ins.focus || []).length ? `<span class="pi-l-f">🎯 ${names(ins.focus)}</span>` : '';
  return s || f ? `<div class="pi-line">${s}${f}</div>` : '';
}

/* ── The window ──
   opts: { studentUid, exam, me (who's adding), adult (a parent or teacher), studentName,
           preview (View as: nothing saved), toast, onSaved(plan, insights), onClose() } */
export async function openPaperInsights(opts) {
  const { studentUid, me, adult = false, preview = false, toast = () => {}, onSaved = () => {}, onClose = () => {} } = opts;
  injectWizardStyle(); addCss();
  document.getElementById('pi')?.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="tw-overlay" id="pi" role="dialog" aria-modal="true" aria-labelledby="pi-title">
      <div class="tw-box" style="max-width:640px">
        <div class="tw-head"><div><div class="tw-kicker">📄 Marked test paper</div><h2 id="pi-title">${esc(opts.exam?.name || 'Test')}</h2></div><button class="tw-x" aria-label="Close">✕</button></div>
        <div class="tw-body" id="pi-body"><p class="pi-muted">Loading…</p></div>
      </div>
    </div>`);
  const box = document.getElementById('pi'), body = box.querySelector('#pi-body');
  let busy = false;
  const close = () => { if (busy && !confirm('Stop reading the paper? Pages already read are lost.')) return; box.remove(); onClose(); };
  box.querySelector('.tw-x').onclick = close;
  box.addEventListener('click', ev => { if (ev.target === box) close(); });
  const show = html => { body.innerHTML = html; body.scrollTop = 0; };

  // ── Load the student's record (fresh), the exam row and its subject ──
  const st = { pages: [], paperId: '', replies: [], merged: null, rows: [], extra: [], comments: [], fixes: [], tip: '', skills: [], lost: [], got: null, of: null, grade: '', result: '',
    subject: null, topics: [], allowance: null, source: 'ai' };
  let stu, exam, key, saved;
  try {
    const snap = await getDoc(doc(db, 'users', studentUid));
    stu = snap.data() || {};
    exam = (stu.plan?.exams || []).find(e => sameExam(e, opts.exam)) || opts.exam;
    key = examKeyOf(exam);
    saved = stu.examInsights?.[key] || null;
  } catch (e) { show(`<p class="pi-err">Couldn't load this: ${esc(e.message)}</p>`); return; }
  const studentFirst = first(opts.studentName || stu.name) || 'they';
  const mineToEdit = ins => adult || !ins || ins.by === me;        // a student can't change what a parent added
  const resultLocked = () => !adult && exam.result && exam.resultBy !== me;

  // Subject and topics: the exam's own, or chosen here (a test row for all subjects)
  async function loadSubject(packId, subjectId) {
    const [sSnap, tSnap] = await Promise.all([
      getDoc(doc(db, `content/${packId}/subjects/${subjectId}`)),
      getDocs(collection(db, `content/${packId}/subjects/${subjectId}/topics`)),
    ]);
    const sd = sSnap.data() || {};
    st.subject = { packId, id: subjectId, name: sd.name || 'Subject', level: [sd.level, sd.examBoard].filter(Boolean).join(', ') };
    st.topics = tSnap.docs.map(d => ({ id: d.id, name: d.data().name || 'Topic', order: d.data().order ?? 999 })).sort((a, b) => a.order - b.order);
  }
  async function studentSubjects() {
    const packs = [...new Set([...(stu.groupIds || []), stu.groupId, ...(stu.packIds || []), stu.myPackId].filter(Boolean))];
    const out = [];
    await Promise.all(packs.map(async p => {
      const ss = await getDocs(collection(db, `content/${p}/subjects`)).catch(() => null);
      ss?.docs.forEach(d => out.push({ packId: p, id: d.id, name: d.data().name || 'Subject' }));
    }));
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /* ── Screens ── */
  async function start() {
    if (saved) return viewSaved();
    if (preview) return show(`<p class="pi-muted">Nothing has been added for this test yet.</p>`);
    if (!mineToEdit(saved)) return viewSaved();
    const p = exam.subjectPackId || (exam.subjectId ? exam.packId : null);
    if (exam.subjectId && p) {
      try { await loadSubject(p, exam.subjectId); } catch (e) { st.subject = null; }
    }
    if (!st.subject) return chooseSubject();
    addPages();
  }

  async function chooseSubject() {
    show(`<p class="pi-muted">Loading subjects…</p>`);
    const list = await studentSubjects().catch(() => []);
    show(`<p class="pi-intro">Which subject was this paper? Strengths and areas to work on are matched to ${adult ? `${esc(studentFirst)}'s` : 'your'} topics in it.</p>
      ${list.length ? `<select class="pi-sel" id="pi-subj"><option value="">Choose a subject…</option>${list.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('')}</select>`
        : `<p class="pi-muted">No subjects found in ${adult ? 'their' : 'your'} revision packs.</p>`}
      <div class="pi-acts"><button class="btn btn-primary" id="pi-next" disabled>Next</button></div>`);
    const sel = body.querySelector('#pi-subj'), next = body.querySelector('#pi-next');
    if (sel) sel.onchange = () => { next.disabled = !sel.value; };
    next.onclick = async () => {
      const s = list[+sel.value]; if (!s) return;
      next.disabled = true;
      try { await loadSubject(s.packId, s.id); addPages(); } catch (e) { toast("Couldn't load that subject: " + e.message, 'error'); next.disabled = false; }
    };
  }

  // ── Adding the pages ──
  async function addPages() {
    if (!st.allowance) st.allowance = await workerAction('paperPages').catch(() => ({ kind: 'unknown' }));
    renderPages();
  }
  function allowanceHtml() {
    const a = st.allowance || {}, n = billable(st.pages);
    if (a.kind === 'plus' && a.cap) {
      const over = n > a.left;
      return `<p class="pi-allow${over ? ' warn' : ''}">${n ? `Reading this paper uses ${n} page${n === 1 ? '' : 's'}. ` : ''}${a.left} of ${a.cap} pages left this month${a.shared ? ', shared by your family' : ''}${over ? '. Take out some pages, such as the cover or blank pages.' : '.'}</p>`;
    }
    if (a.kind === 'trial' && !a.trialUsed) return `<p class="pi-allow">Your first marked paper (up to ${a.maxPerPaper || MAX_PAGES} pages) is free to try. After that, Plus reads them for you, or you can fill in the results yourself for free.</p>`;
    if (a.kind === 'trial' || a.kind === 'none') return `<p class="pi-allow">Plus reads the paper for you. You can also fill in the results yourself, for free.</p>`;
    return '';
  }
  const aiLocked = () => { const a = st.allowance || {}; return (a.kind === 'trial' && a.trialUsed) || a.kind === 'none'; };
  function renderPages() {
    const n = st.pages.length;
    show(`<p class="pi-intro">Add every page of the marked paper: photos, a PDF or a Word file, in any mix. We read the marks and the teacher's comments, then you check them. Photos and files aren't kept.</p>
      <div class="pi-add">
        <label class="btn btn-secondary"><i data-icon="camera"></i> Take a photo<input type="file" accept="image/*" capture="environment" data-add="cam" hidden></label>
        <label class="btn btn-secondary"><i data-icon="file-text"></i> Add photos or files<input type="file" accept="image/*,.pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple data-add="files" hidden></label>
      </div>
      <p class="pi-status" id="pi-add-status"></p>
      ${n ? `<div class="pi-pages">${st.pages.map((p, i) => `<div class="pi-page" data-i="${i}">
          ${p.kind === 'img' ? `<img src="data:image/jpeg;base64,${p.data}" alt="Page ${i + 1}">` : `<div class="pi-textpage">📄<small>${esc(p.data.slice(0, 60))}…</small></div>`}
          <div class="pi-pmeta"><b>Page ${i + 1}</b><small>${esc(p.from)}</small>
            <select data-role aria-label="What page ${i + 1} is">${ROLES.map(([v, l]) => `<option value="${v}"${p.role === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="pi-pbtns"><button data-up aria-label="Move page ${i + 1} up"${i ? '' : ' disabled'}>↑</button><button data-down aria-label="Move page ${i + 1} down"${i < n - 1 ? '' : ' disabled'}>↓</button><button data-del aria-label="Remove page ${i + 1}">✕</button></div>
        </div>`).join('')}</div>
        <p class="pi-muted pi-small">${st.pages.length} page${st.pages.length === 1 ? '' : 's'}${st.pages.length >= MAX_PAGES ? ` (the most for one paper)` : ''}. If you add the question paper, mark scheme or typed answers separately, say which pages they are: the marks are read from the marked answers.</p>` : ''}
      ${allowanceHtml()}
      <div class="pi-acts">
        <button class="btn btn-primary" id="pi-read"${n ? '' : ' disabled'}><i data-icon="sparkles"></i> Read the paper${aiLocked() ? '<span class="pi-plus">Plus</span>' : ''}</button>
        <button class="btn btn-ghost" id="pi-manual">Fill it in myself</button>
      </div>`);
    body.querySelectorAll('input[data-add]').forEach(inp => inp.onchange = () => { const f = [...inp.files]; inp.value = ''; addFiles(f); });
    body.querySelectorAll('.pi-page').forEach(row => {
      const i = +row.dataset.i;
      row.querySelector('[data-role]').onchange = ev => { st.pages[i].role = ev.target.value; };
      row.querySelector('[data-up]').onclick = () => { [st.pages[i - 1], st.pages[i]] = [st.pages[i], st.pages[i - 1]]; renderPages(); };
      row.querySelector('[data-down]').onclick = () => { [st.pages[i + 1], st.pages[i]] = [st.pages[i], st.pages[i + 1]]; renderPages(); };
      row.querySelector('[data-del]').onclick = () => { st.pages.splice(i, 1); renderPages(); };
    });
    body.querySelector('#pi-read').onclick = () => {
      if (aiLocked()) { showPlusUpsell('Reading marked test papers'); return; }
      const a = st.allowance || {};
      if (a.kind === 'plus' && a.cap && billable(st.pages) > a.left) { toast(a.left ? `You have ${a.left} pages left this month. Take out some pages first.` : `You've used this month's pages. They start again on ${a.resets || 'the 1st'}.`, 'error'); return; }
      readPaper();
    };
    body.querySelector('#pi-manual').onclick = () => { st.keptPages = 0; st.source = 'manual'; st.merged = { questions: [], total: null, grade: '', comments: [] }; st.rows = []; st.comments = []; st.fixes = []; st.tip = ''; st.skills = []; st.lost = []; checkScreen(); };
  }

  async function addFiles(files) {
    const msg = body.querySelector('#pi-add-status');
    const say = t => { if (msg) { msg.className = 'pi-status'; msg.textContent = t; } };
    try {
      for (const f of files) {
        if (st.pages.length >= MAX_PAGES) { toast(`One paper can have up to ${MAX_PAGES} pages.`, 'info'); break; }
        const name = f.name || 'Photo', lower = name.toLowerCase(), room = MAX_PAGES - st.pages.length;
        if (lower.endsWith('.pdf') || f.type === 'application/pdf') {
          // A page of several photos (a OneNote or Teams export) comes in as a close-up of each photo, plus the whole page if it has handwriting on it
          const { pics, total } = await pdfPaperPictures(f, { max: room, long: LONG_SIDE, onProgress: say });
          const per = {};
          pics.forEach(p => {
            const k = per[p.page] = (per[p.page] || 0) + (p.kind === 'photo' ? 1 : 0);
            st.pages.push({ kind: 'img', data: p.data, role: p.kind === 'overview' ? 'overview' : 'answers',
              from: p.kind === 'photo' ? `${name}, page ${p.page}, photo ${k}` : p.kind === 'overview' ? `${name}, page ${p.page}, whole page` : `${name}, page ${p.page}` });
          });
          const lastPage = pics.length ? pics[pics.length - 1].page : 0;
          if (total > lastPage) toast(`Only the first ${lastPage} of ${total} pages of ${name} were added (${MAX_PAGES} pictures at most).`, 'info');
          if (pics.some(p => p.kind === 'photo')) toast(`${name} has photos side by side, so each photo is read close up. Check the labels, such as Mark scheme.`, 'info');
        } else if (lower.endsWith('.docx')) {
          say(`Reading ${name}…`);
          const { text, images } = await docxParts(f);
          const parts = textPages(text).map((t, i) => ({ kind: 'text', data: t, role: 'typed', from: `${name}, text ${i + 1}` }));
          const pics = [];
          for (const im of images) { const d = await shrinkData(`data:${im.type};base64,${im.data}`).catch(() => null); if (d) pics.push(d); }
          [...parts, ...pics.map((d, i) => ({ kind: 'img', data: d, role: 'answers', from: `${name}, picture ${i + 1}` }))].slice(0, room).forEach(p => st.pages.push(p));
          if (!parts.length && !pics.length) toast(`There's nothing to read in ${name}.`, 'info');
        } else if (lower.endsWith('.doc')) {
          toast("Older Word files (.doc) can't be read. Save it as .docx in Word, then add it.", 'error');
        } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/.test(lower)) {
          say(`Adding ${name}…`);
          st.pages.push({ kind: 'img', data: await shrinkFile(f), role: 'answers', from: /^image\.|^photo/i.test(name) || !f.name ? 'Photo' : name });
        } else toast(`${name}: please add photos, a PDF or a Word (.docx) file.`, 'error');
      }
      renderPages();
    } catch (e) { renderPages(); const m = body.querySelector('#pi-add-status'); if (m) { m.className = 'pi-status err'; m.textContent = e.message || "That couldn't be added."; } }
  }

  // ── Reading with AI, a few pages at a time (a failed batch can be tried again) ──
  async function readPaper() {
    st.source = 'ai';
    if (!st.paperId) st.paperId = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const numbered = st.pages.map((p, i) => ({ ...p, n: i + 1 }));
    // Typed answers from a Word file go with every batch, so they're always read next to their marks
    // (text doesn't count as pages when pictures are sent with it)
    const typedText = numbered.filter(p => p.kind === 'text' && p.role === 'typed');
    const rest = numbered.filter(p => !typedText.includes(p));
    const batches = (rest.length ? batchesOf(rest, BATCH) : [[]]).map(b => [...b, ...typedText].sort((x, y) => x.n - y.n)).filter(b => b.length);
    const ai = await loadAiSettings().catch(() => ({}));
    const model = ai.papers || TASK_DEFAULTS.papers;
    const topicIds = st.topics.map(t => t.id);
    busy = true;
    try {
      for (let b = st.replies.length; b < batches.length; b++) {
        const pages = batches[b];
        const range = `page${pages.length > 1 ? `s ${pages[0].n} to ${pages[pages.length - 1].n}` : ` ${pages[0].n}`} of ${numbered.length}`;
        const content = again => {
          const out = [];
          pages.forEach(p => {
            const role = ROLES.find(r => r[0] === p.role)?.[1].toLowerCase() || 'marked answers';
            if (p.kind === 'img') {
              out.push({ type: 'text', text: `Page ${p.n} (${role}):` });
              out.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.data } });
            } else out.push({ type: 'text', text: `Page ${p.n} (${role}), typed text from a Word file:\n"""\n${p.data}\n"""` });
          });
          out.push({ type: 'text', text: readingPrompt({ subject: st.subject.name, level: st.subject.level, test: exam.name, topics: st.topics, testTopicIds: exam.topicIds || [], pages, total: numbered.length, again }) });
          return out;
        };
        const textOnly = pages.filter(p => p.kind === 'text').length;
        const ask = async again => {
          const reply = await askClaude('papers', content(again), MAX_TOKENS, { model, noFallback: true, extra: { paper: { id: st.paperId, pages: textOnly || pages.length, overviews: pages.filter(p => p.kind === 'img' && p.role === 'overview').length, ...(again ? { again: true } : {}) } } });
          let parsed; try { parsed = jsonOf(reply); } catch { parsed = { questions: [] }; }
          return { parsed, cutOff: reply.stop_reason === 'max_tokens' };
        };
        show(`<div class="pi-reading"><span class="spinner"></span><p>Reading ${range}…</p><p class="pi-muted pi-small">About 20 seconds for every ${BATCH} pages.</p></div>`);
        const got = [];
        let r = await ask(null);
        got.push(r.parsed);
        // A second look (at no extra pages) if the reply was cut off, or questions on the paper weren't read.
        // If a second look fails, what was read already is kept: anything still missing is shown on the check screen.
        try {
          for (let look = 0; look < SECOND_LOOKS; look++) {
            const m = mergeBatches(got, topicIds);
            if (!r.cutOff && !m.missing.length) break;
            show(`<div class="pi-reading"><span class="spinner"></span><p>Checking ${range} for questions we missed…</p><p class="pi-muted pi-small">${m.questions.length} read so far.</p></div>`);
            const before = m.questions.length;
            r = await ask({ read: m.questions.map(x => x.q), missing: m.missing.map(x => x.q), cutOff: r.cutOff });
            got.push(r.parsed);
            if (!r.cutOff && mergeBatches(got, topicIds).questions.length === before) break;   // nothing more to find
          }
        } catch (e) { if (e.code === 'pages_used_up' || e.status === 403) throw e; console.warn('Second look failed:', e.message); }
        st.replies.push(got);
      }
    } catch (e) {
      busy = false;
      const locked = e.status === 403 && !/confirm/i.test(e.message || '');
      if (e.code === 'pages_used_up') st.allowance = null;
      show(`<p class="pi-err">${esc(e.code === 'pages_used_up' || /confirm/i.test(e.message || '') ? e.message
          : locked ? 'Reading marked test papers comes with Plus.'
          : /Unknown task/.test(e.message || '') ? "Reading test papers isn't switched on yet. Please try again later."
          : (e.message || 'Something went wrong.'))}</p>
        ${st.replies.length ? `<p class="pi-muted">${st.replies.length * BATCH} pages were read before this. Trying again carries on from there.</p>` : ''}
        <div class="pi-acts">${locked || e.code === 'pages_used_up' ? '' : '<button class="btn btn-primary" id="pi-again">Try again</button>'}
          ${locked ? '<button class="btn btn-primary" id="pi-plus">See Plus</button>' : ''}
          <button class="btn btn-secondary" id="pi-back">Back to the pages</button><button class="btn btn-ghost" id="pi-man">Fill it in myself</button></div>`);
      body.querySelector('#pi-again')?.addEventListener('click', readPaper);
      body.querySelector('#pi-plus')?.addEventListener('click', () => showPlusUpsell('Reading marked test papers'));
      body.querySelector('#pi-back').onclick = () => { st.replies = []; addPages(); };
      body.querySelector('#pi-man').onclick = () => { st.source = 'manual'; st.merged = mergeBatches(st.replies.flat(), st.topics.map(t => t.id)); fromMerged(); checkScreen(); };
      return;
    }
    busy = false;
    st.merged = mergeBatches(st.replies.flat(), topicIds);
    logEvent('paper.insights_read', { target: exam.name || 'Test', targetId: studentUid, detail: `${st.pages.length} pages · ${st.merged.questions.length} questions read${st.merged.missing.length ? `, ${st.merged.missing.length} not found (${st.merged.missing.map(x => x.q).join(', ').slice(0, 80)})` : ''} · ${model}` });
    fromMerged();
    checkScreen();
  }
  function fromMerged() {
    const m = st.merged, sum = sumQuestions(m.questions);
    const total = m.total || (sum.of ? sum : null);
    st.got = total ? total.got : null; st.of = total ? total.of : null; st.grade = m.grade || '';
    st.comments = [...m.comments];
    st.fixes = [...(m.fixes || [])]; st.tip = m.tip || '';
    st.skills = skillStats(m.questions); st.lost = lostStats(m.questions);
    st.rows = topicStats(m.questions, st.topics).map(r => ({ ...r, choice: r.group === 'few' ? 'out' : r.group }));
  }

  // ── Questions on the paper whose marks weren't read: shown so they can be added by hand ──
  function missingHtml() {
    const miss = st.merged?.missing || [];
    if (!miss.length || st.source === 'manual') return '';
    const opts = `<option value="">Topic…</option>${st.topics.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}`;
    return `<div class="pi-miss">
      <div class="pi-h">⚠️ ${miss.length === 1 ? '1 question' : `${miss.length} questions`} we couldn't read</div>
      <p class="pi-muted pi-small">These look like they're on the paper, but we couldn't find their marks. Check the paper and add them, or leave them out.</p>
      ${miss.map((x, i) => `<div class="pi-mrow" data-mi="${i}"><b>Q${esc(String(x.q).replace(/^q/i, ''))}</b>
        <input type="number" step="0.5" min="0" data-mgot aria-label="Marks for Q${esc(x.q)}" placeholder="marks"> <span>out of</span>
        <input type="number" step="0.5" min="0" data-mof aria-label="Out of, for Q${esc(x.q)}" value="${x.of || ''}">
        <select class="pi-sel" data-mtopic aria-label="Topic for Q${esc(x.q)}">${opts}</select>
        <button type="button" class="btn btn-secondary btn-sm" data-madd>Add</button></div>`).join('')}
    </div>`;
  }
  function addMissing(i, got, of, topic) {
    const m = st.merged, x = m.missing[i]; if (!x) return;
    m.questions.push({ q: x.q, got, of, topic, newTopic: '', note: 'Added by hand', skill: 'other', lost: of && got < of ? 'knowledge' : '' });
    m.missing.splice(i, 1);
    // Recount, keeping the choices already made on the topic rows
    const sum = sumQuestions(m.questions);
    if (!m.total && sum.of) { st.got = sum.got; st.of = sum.of; }
    st.skills = skillStats(m.questions); st.lost = lostStats(m.questions);
    const was = Object.fromEntries(st.rows.map(r => [r.key, r]));
    const fresh = topicStats(m.questions, st.topics).map(r => ({ ...r, choice: was[r.key] && was[r.key].group === r.group ? was[r.key].choice : (r.group === 'few' ? 'out' : r.group) }));
    st.rows = [...fresh, ...st.rows.filter(r => !fresh.some(f => f.key === r.key))];
    checkScreen();
  }

  // ── Checking (and filling in by hand) ──
  function checkScreen() {
    const m = st.merged || { questions: [] }, sum = sumQuestions(m.questions);
    const used = new Set(st.rows.filter(r => r.id).map(r => r.id));
    const spare = st.topics.filter(t => !used.has(t.id));
    const manual = st.source === 'manual';
    const rowHtml = (r, i) => `<div class="pi-row" data-i="${i}">
        <div class="pi-rname"><b>${esc(r.name)}</b>${r.id ? '' : ' <span class="pi-new" title="Not one of the topics in this subject yet">not in your topics</span>'}
          <small>${r.of ? `${r.got}/${r.of} marks (${Math.round(r.got / r.of * 100)}%)${r.group === 'few' ? ' · only a few marks, so hard to say' : ''}` : manual ? '' : 'added by hand'}</small>
          ${(r.notes || []).length ? `<small class="pi-note">${esc(r.notes[0])}</small>` : ''}</div>
        <div class="pi-seg" role="group" aria-label="${esc(r.name)}">${GROUPS.map(([v, l]) => `<button type="button" data-g="${v}" class="${r.choice === v ? 'on ' + v : ''}">${l}</button>`).join('')}</div>
      </div>`;
    show(`${resultLocked() ? `<p class="pi-note-box">${adult ? '' : 'Your parent has already added a mark for this test, so it stays as theirs. '}Strengths and areas to work on are still saved.</p>` : ''}
      <div class="pi-score">
        <div class="pi-h">Score</div>
        ${m.total ? `<p class="pi-muted pi-small">The front of the paper says ${m.total.got}/${m.total.of}.${sum.of && (sum.got !== m.total.got || sum.of !== m.total.of) ? ` The questions we read add up to ${sum.got}/${sum.of}.` : ''}</p>`
          : sum.of ? `<p class="pi-muted pi-small">From the ${m.questions.length} questions we read. Check it against the paper.</p>` : ''}
        <div class="pi-scorebox"><label>Marks <span><input type="number" step="0.5" min="0" id="pi-got" value="${st.got ?? ''}"> out of <input type="number" step="0.5" min="1" id="pi-of" value="${st.of ?? ''}"></span></label>
          <label>Grade or level <input id="pi-grade" maxlength="20" value="${esc(st.grade)}" placeholder="optional"></label></div>
        <p class="pi-muted pi-small" id="pi-result-line"></p>
      </div>
      ${missingHtml()}
      <div class="pi-h">How each topic went</div>
      <p class="pi-muted pi-small">${manual ? 'Add the topics that went well or need some work.' : `We've sorted the topics by their marks. Change any you disagree with.`} Areas to work on get a "Practise these" quiz.</p>
      <div class="pi-rows">${st.rows.map(rowHtml).join('') || `<p class="pi-muted pi-small">${manual ? 'No topics added yet.' : "We couldn't match any questions to topics."}</p>`}</div>
      ${spare.length ? `<div class="pi-addtopic"><select class="pi-sel" id="pi-addt"><option value="">＋ Add a topic…</option>${spare.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></div>` : ''}
      ${howLostHtml(st.skills, st.lost)}
      ${st.fixes.length ? `<div class="pi-h">🔧 Fix these</div><p class="pi-muted pi-small">The most useful things to put right. Remove any that aren't fair.</p><ul class="pi-fixes">${st.fixes.map((f, i) => fixHtml(f, `<button type="button" data-rmf="${i}" aria-label="Remove this one">✕</button>`)).join('')}</ul>` : ''}
      ${st.tip ? `<div class="pi-tip"><b>💡 Exam tip</b> ${esc(st.tip)} <button type="button" data-rmtip aria-label="Remove the tip">✕</button></div>` : ''}
      ${st.comments.length ? `<div class="pi-h">Teacher's comments</div><ul class="pi-comments">${st.comments.map((c, i) => `<li>${esc(c)} <button type="button" data-rmc="${i}" aria-label="Remove this comment">✕</button></li>`).join('')}</ul>` : ''}
      ${m.questions.length ? `<details class="pi-qs"><summary>What we read (${m.questions.length} question${m.questions.length === 1 ? '' : 's'})</summary>
        <table><tbody>${m.questions.map(q => `<tr><td>${esc(q.q)}</td><td>${q.got}${q.of ? `/${q.of}` : ''}</td><td>${esc(q.topic ? (st.topics.find(t => t.id === q.topic)?.name || '') : q.newTopic)}${q.note ? `<small>${esc(q.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table></details>` : ''}
      <div class="pi-acts"><button class="btn btn-primary" id="pi-save"><i data-icon="save"></i> Save</button>${st.pages.length ? '<button class="btn btn-ghost" id="pi-back">Back to the pages</button>' : ''}</div>`);
    const line = () => {
      st.got = body.querySelector('#pi-got').value === '' ? null : Number(body.querySelector('#pi-got').value);
      st.of = body.querySelector('#pi-of').value === '' ? null : Number(body.querySelector('#pi-of').value);
      st.grade = body.querySelector('#pi-grade').value.trim();
      st.result = resultText({ got: st.got, of: st.of, grade: st.grade });
      body.querySelector('#pi-result-line').textContent = resultLocked() ? '' : st.result ? `Saved as how it went: ${st.result}` : 'Add the marks or a grade to save how it went.';
    };
    ['pi-got', 'pi-of', 'pi-grade'].forEach(id => body.querySelector('#' + id).oninput = line);
    line();
    body.querySelectorAll('.pi-row').forEach(row => row.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      st.rows[+row.dataset.i].choice = b.dataset.g;
      row.querySelectorAll('[data-g]').forEach(x => { x.className = x === b ? 'on ' + x.dataset.g : ''; });
    }));
    body.querySelector('#pi-addt')?.addEventListener('change', ev => {
      const t = st.topics.find(x => x.id === ev.target.value); if (!t) return;
      st.rows.push({ key: 't:' + t.id, id: t.id, name: t.name, got: 0, of: 0, notes: [], group: 'focus', choice: 'focus' });
      checkScreen();
    });
    body.querySelectorAll('[data-rmc]').forEach(b => b.onclick = () => { st.comments.splice(+b.dataset.rmc, 1); checkScreen(); });
    body.querySelectorAll('[data-rmf]').forEach(b => b.onclick = () => { st.fixes.splice(+b.dataset.rmf, 1); checkScreen(); });
    body.querySelector('[data-rmtip]')?.addEventListener('click', () => { st.tip = ''; checkScreen(); });
    body.querySelectorAll('.pi-mrow').forEach(row => row.querySelector('[data-madd]').onclick = () => {
      const g = row.querySelector('[data-mgot]').value, o = row.querySelector('[data-mof]').value;
      const got = Number(g), of = Number(o);
      if (g === '' || o === '' || !(of > 0) || got < 0 || got > of) { toast('Add the marks and what it was out of.', 'error'); return; }
      addMissing(+row.dataset.mi, got, of, row.querySelector('[data-mtopic]').value);
    });
    body.querySelector('#pi-back')?.addEventListener('click', () => { st.replies = []; addPages(); });
    body.querySelector('#pi-save').onclick = save;
  }

  // ── Saving: the result on the exam row, and the insights on the student's record ──
  async function save() {
    const btn = body.querySelector('#pi-save');
    if (st.got !== null && (!(st.of > 0) || st.got > st.of || st.got < 0)) { toast('Check the marks: they need to be between 0 and the total.', 'error'); return; }
    if (preview) { toast('Not available while previewing.', 'info'); return; }
    btn.disabled = true;
    const pick = g => st.rows.filter(r => r.choice === g).map(r => ({ id: r.id || '', name: String(r.name).slice(0, 80), got: r.got || 0, of: r.of || 0 }));
    const now = Date.now();
    const ins = { v: 1, exam: String(exam.name || 'Test').slice(0, 80), examId: exam.id || null, subjectId: st.subject.id, packId: st.subject.packId, subject: st.subject.name,
      got: st.got, of: st.of, grade: st.grade || '', strengths: pick('strength'), getting: pick('getting'), focus: pick('focus'),
      comments: st.comments.slice(0, 3), fixes: st.fixes.slice(0, 5), tip: st.tip || '', edited: !!st.keptPages,
      skills: st.skills.map(x => ({ skill: x.skill, name: x.name, got: x.got, of: x.of })), lost: st.lost.map(x => ({ reason: x.reason, name: x.name, marks: x.marks })),
      source: st.source, pages: st.source === 'ai' ? (billable(st.pages) || st.keptPages || 0) : 0,
      by: me, byRole: adult ? 'adult' : 'student', at: now, focusUntil: now + FOCUS_DAYS * 86400000 };
    try {
      const ref = doc(db, 'users', studentUid);
      const fresh = (await getDoc(ref)).data() || {};
      const other = fresh.examInsights?.[key];
      if (other && !mineToEdit(other)) throw new Error('Your parent has already added this paper.');
      const plan = { ...(fresh.plan || {}) };
      const exams = [...(plan.exams || [])];
      const i = exams.findIndex(e => sameExam(e, exam));
      const cur = i >= 0 ? exams[i] : null;
      const canResult = cur && st.result && (adult || !cur.result || cur.resultBy === me);
      if (canResult && cur.result !== st.result) exams[i] = { ...cur, result: st.result, resultBy: me, resultAt: now };
      plan.exams = exams;
      await updateDoc(ref, new FieldPath('examInsights', key), ins, 'plan', plan);
      logEvent('plan.insights', { target: ins.exam, targetId: studentUid, detail: `${ins.subject}: ${st.result || 'no mark'} · ${ins.strengths.length} strengths, ${ins.focus.length} to work on (${st.source === 'ai' ? `read from ${ins.pages} pages` : 'filled in'}, ${adult ? 'parent' : 'student'})` });
      saved = ins; exam = i >= 0 ? exams[i] : exam;
      onSaved(plan, ins);
      toast('Saved.', 'success');
      viewSaved(true);
    } catch (e) { btn.disabled = false; toast('Could not save: ' + e.message, 'error'); }
  }

  // ── What's saved ──
  function viewSaved(justSaved = false) {
    const ins = saved, href = practiseHref(ins);
    const chips = (l, cls) => (l || []).map(t => `<span class="pi-chip ${cls}">${esc(t.name)}${t.of ? ` <small>${t.got}/${t.of}</small>` : ''}</span>`).join('');
    const when = new Date(ins.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const by = ins.by === me ? 'you' : ins.byRole === 'student' ? studentFirst : (adult ? 'another parent' : 'your parent');
    show(`${justSaved ? `<p class="pi-done">✅ Saved. ${adult ? `${esc(studentFirst)} sees this on their Past exams${(ins.focus || []).length ? ', with a quiz on the areas to work on' : ''}.` : ''}</p>` : ''}
      <div class="pi-sum">
        <div class="pi-big">${esc(exam.result || resultText(ins) || 'No mark added')}</div>
        <div class="pi-muted pi-small">${esc(ins.subject)} · added by ${esc(by)}, ${esc(when)}${ins.source === 'ai' ? ` · read from ${ins.pages} page${ins.pages === 1 ? '' : 's'}` : ''}</div>
      </div>
      ${(ins.strengths || []).length ? `<div class="pi-h">💪 Strengths</div><div class="pi-chips">${chips(ins.strengths, 's')}</div>` : ''}
      ${(ins.getting || []).length ? `<div class="pi-h">📈 Getting there</div><div class="pi-chips">${chips(ins.getting, 'g')}</div>` : ''}
      ${(ins.focus || []).length ? `<div class="pi-h">🎯 Areas to work on</div><div class="pi-chips">${chips(ins.focus, 'f')}</div>` : ''}
      ${[...(ins.focus || []), ...(ins.getting || [])].some(t => !t.id) ? `<p class="pi-muted pi-small">Some areas aren't topics in ${esc(ins.subject)} yet, so they can't be practised or boosted. Match them to a topic, or add them as topics, from Boost weaker areas.</p>` : ''}
      ${howLostHtml(ins.skills, ins.lost)}
      ${(ins.fixes || []).length ? `<div class="pi-h">🔧 Fix these</div><ul class="pi-fixes">${ins.fixes.map(f => fixHtml(f)).join('')}</ul>` : ''}
      ${ins.tip ? `<div class="pi-tip"><b>💡 Exam tip</b> ${esc(ins.tip)}</div>` : ''}
      ${(ins.comments || []).length ? `<div class="pi-h">Teacher's comments</div><ul class="pi-comments">${ins.comments.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      <div class="pi-acts">
        ${href && !adult ? `<a class="btn btn-primary" href="${esc(href)}"><i data-icon="zap"></i> Practise these</a>` : ''}
        ${!preview && mineToEdit(ins) ? '<button class="btn btn-secondary" id="pi-edit">Change it</button><button class="btn btn-ghost" id="pi-redo">Add the paper again</button>' : ''}
        <button class="btn btn-ghost" id="pi-close">Close</button>
      </div>`);
    body.querySelector('#pi-close').onclick = () => box.remove();
    body.querySelector('#pi-edit')?.addEventListener('click', async () => {
      if (!st.subject) { try { await loadSubject(ins.packId, ins.subjectId); } catch { return toast("Couldn't load that subject.", 'error'); } }
      // Changing a saved paper keeps where it came from (read with AI, and how many pages)
      st.source = ins.source || 'manual'; st.keptPages = ins.pages || 0; st.merged = { questions: [], total: null, grade: ins.grade || '', comments: [] };
      st.got = ins.got ?? null; st.of = ins.of ?? null; st.grade = ins.grade || ''; st.comments = [...(ins.comments || [])];
      st.fixes = [...(ins.fixes || [])]; st.tip = ins.tip || ''; st.skills = [...(ins.skills || [])]; st.lost = [...(ins.lost || [])];
      const row = (t, g) => ({ key: t.id ? 't:' + t.id : 'n:' + t.name, id: t.id, name: t.name, got: t.got, of: t.of, notes: [], group: g, choice: g });
      st.rows = [...(ins.strengths || []).map(t => row(t, 'strength')), ...(ins.getting || []).map(t => row(t, 'getting')), ...(ins.focus || []).map(t => row(t, 'focus'))];
      st.pages = []; checkScreen();
    });
    body.querySelector('#pi-redo')?.addEventListener('click', async () => {
      st.pages = []; st.replies = []; st.paperId = ''; st.keptPages = 0;
      if (!st.subject) { try { await loadSubject(ins.packId, ins.subjectId); } catch { return chooseSubject(); } }
      addPages();
    });
  }

  start();
}

/* ── How marks were lost: by kind of question, and why; and one thing to fix ── */
function howLostHtml(skills = [], lost = []) {
  if (!skills.length && !lost.length) return '';
  const lostTotal = lost.reduce((a, x) => a + x.marks, 0);
  return `<div class="pi-h">How marks were lost</div>
    ${skills.length ? `<div class="pi-skills">${skills.map(x => { const pct = x.of ? Math.round(x.got / x.of * 100) : 0;
      return `<div class="pi-skill"><span>${esc(x.name)}</span><span class="pi-bar"><i style="width:${pct}%" class="${pct >= 70 ? 's' : pct < 50 ? 'f' : 'g'}"></i></span><b>${x.got}/${x.of}</b></div>`; }).join('')}</div>` : ''}
    ${lost.length ? `<p class="pi-muted pi-small" style="margin-top:8px">${lostTotal} mark${lostTotal === 1 ? '' : 's'} lost: ${lost.map(x => `${x.marks} ${esc(x.name.toLowerCase())}`).join(' · ')}</p>` : ''}`;
}
function fixHtml(f, after = '') {
  return `<li><span>${f.q ? `<b>Q${esc(String(f.q).replace(/^q/i, ''))}</b> ` : ''}${esc(f.point)}${f.model ? `<small>Full marks: ${esc(f.model)}</small>` : ''}</span>${after}</li>`;
}

/* ── Pictures: a photo or a Word file's picture as a JPEG (base64), at most LONG_SIDE pixels ── */
function shrinkFile(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(toJpeg(img)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(`${file.name || 'That photo'} couldn't be opened. Try taking it again.`)); };
    img.src = url;
  });
}
function shrinkData(dataUrl) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(toJpeg(img)); img.onerror = rej; img.src = dataUrl; });
}
function toJpeg(img) {
  const k = Math.min(1, LONG_SIDE / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}

export function addCss() {
  if (document.getElementById('pi-css')) return;
  const s = document.createElement('style');
  s.id = 'pi-css';
  s.textContent = `
  #pi .pi-intro { font-size: 0.92rem; line-height: 1.5; margin: 0 0 12px; }
  #pi .pi-muted { color: var(--color-text-muted); } #pi .pi-small { font-size: 0.82rem; margin: 6px 0; }
  #pi .pi-err { color: var(--color-danger); font-weight: 600; }
  #pi .pi-sel { width: 100%; padding: 9px 10px; margin: 4px 0 8px; }
  #pi .pi-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; align-items: center; }
  #pi .pi-add { display: flex; flex-wrap: wrap; gap: 8px; }
  #pi .pi-add label { cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
  #pi .pi-status { font-size: 0.85rem; color: var(--color-text-muted); min-height: 1.1em; margin: 6px 0; } #pi .pi-status.err { color: var(--color-danger); }
  #pi .pi-pages { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
  #pi .pi-page { display: grid; grid-template-columns: 64px 1fr auto; gap: 10px; align-items: center; border: 1px solid var(--color-border); border-radius: 12px; padding: 8px; background: var(--color-surface); }
  #pi .pi-page img, #pi .pi-textpage { width: 64px; height: 84px; object-fit: cover; border-radius: 6px; background: var(--color-surface-2); }
  #pi .pi-textpage { display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 1.4rem; overflow: hidden; }
  #pi .pi-textpage small { font-size: 0.5rem; line-height: 1.1; padding: 2px; color: var(--color-text-muted); }
  #pi .pi-pmeta { min-width: 0; display: flex; flex-direction: column; gap: 3px; } #pi .pi-pmeta small { color: var(--color-text-muted); font-size: 0.75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #pi .pi-pmeta select { padding: 5px 8px; font-size: 0.82rem; max-width: 180px; }
  #pi .pi-pbtns { display: flex; gap: 4px; } #pi .pi-pbtns button { border: 1px solid var(--color-border); background: var(--color-surface); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; color: var(--color-text); }
  #pi .pi-pbtns button:disabled { opacity: 0.35; cursor: default; }
  #pi .pi-allow { font-size: 0.85rem; background: var(--color-surface-2); border-radius: 10px; padding: 8px 10px; margin: 12px 0 0; } #pi .pi-allow.warn { color: var(--color-danger); font-weight: 600; }
  #pi .pi-plus { font-family: var(--font-ui); font-size: 0.66rem; font-weight: 800; color: #fff; background: linear-gradient(135deg, #ff7a59, #e0643f); padding: 2px 7px; border-radius: 999px; margin-left: 6px; }
  #pi .pi-reading { text-align: center; padding: 30px 10px; } #pi .pi-reading .spinner { display: inline-block; width: 28px; height: 28px; }
  #pi .pi-h { font-family: var(--font-ui); font-weight: 800; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-primary); margin: 16px 0 6px; }
  #pi .pi-score .pi-h { margin-top: 0; }
  #pi .pi-miss { border: 1px solid var(--warn, #e0a100); background: color-mix(in srgb, var(--warn, #e0a100) 8%, transparent); border-radius: 12px; padding: 10px 12px; margin: 12px 0; }
  #pi .pi-miss .pi-h { margin-top: 0; }
  #pi .pi-mrow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 0; border-top: 1px solid var(--border, #e5e5e5); }
  #pi .pi-mrow b { min-width: 3.2em; } #pi .pi-mrow input { width: 4.6em; } #pi .pi-mrow .pi-sel { flex: 1 1 140px; min-width: 0; margin: 0; }
  #pi .pi-scorebox { display: flex; flex-wrap: wrap; gap: 10px 18px; } #pi .pi-scorebox label { display: flex; flex-direction: column; gap: 4px; font-size: 0.82rem; font-weight: 600; }
  #pi .pi-scorebox span { display: flex; align-items: center; gap: 6px; font-weight: 400; } #pi .pi-scorebox input[type=number] { width: 80px; padding: 7px 8px; } #pi #pi-grade { width: 150px; padding: 7px 8px; }
  #pi .pi-rows { display: flex; flex-direction: column; gap: 8px; }
  #pi .pi-row { border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; justify-content: space-between; }
  #pi .pi-rname { flex: 1 1 200px; min-width: 0; } #pi .pi-rname small { display: block; color: var(--color-text-muted); font-size: 0.78rem; margin-top: 2px; } #pi .pi-rname .pi-note { font-style: italic; }
  #pi .pi-new { font-size: 0.68rem; font-weight: 700; background: rgba(233,162,59,.18); color: #a26200; border-radius: 6px; padding: 1px 6px; }
  #pi .pi-seg { display: inline-flex; border: 1px solid var(--color-border); border-radius: 10px; overflow: hidden; flex-wrap: wrap; }
  #pi .pi-seg button { font: inherit; font-family: var(--font-ui); font-size: 0.76rem; font-weight: 700; padding: 7px 9px; border: none; background: transparent; color: var(--color-text-muted); cursor: pointer; }
  #pi .pi-seg button + button { border-left: 1px solid var(--color-border); }
  #pi .pi-seg button.on.strength { background: #0d8a7c; color: #fff; } #pi .pi-seg button.on.getting { background: #e9a23b; color: #fff; }
  #pi .pi-seg button.on.focus { background: #d9573f; color: #fff; } #pi .pi-seg button.on.out { background: var(--color-surface-2); color: var(--color-text); }
  #pi .pi-comments { margin: 0; padding-left: 18px; font-size: 0.88rem; line-height: 1.45; } #pi .pi-comments button { border: none; background: none; color: var(--color-text-muted); cursor: pointer; }
  #pi .pi-qs { margin-top: 14px; font-size: 0.85rem; } #pi .pi-qs summary { cursor: pointer; font-weight: 600; color: var(--color-primary); }
  #pi .pi-qs table { width: 100%; border-collapse: collapse; margin-top: 6px; } #pi .pi-qs td { border-top: 1px solid var(--color-border); padding: 5px 6px; vertical-align: top; }
  #pi .pi-qs td small { display: block; color: var(--color-text-muted); }
  #pi .pi-note-box { background: rgba(233,162,59,.14); border-radius: 10px; padding: 9px 11px; font-size: 0.86rem; }
  #pi .pi-done { background: rgba(13,138,124,.12); border-radius: 10px; padding: 9px 11px; font-size: 0.9rem; margin-top: 0; }
  #pi .pi-sum .pi-big { font-family: var(--font-heading); font-size: 1.7rem; color: var(--color-primary); }
  #pi .pi-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  #pi .pi-chip { font-size: 0.84rem; padding: 5px 11px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-surface-2); }
  #pi .pi-chip small { color: var(--color-text-muted); margin-left: 2px; }
  #pi .pi-chip.s { border-color: rgba(13,138,124,.5); } #pi .pi-chip.g { border-color: rgba(233,162,59,.6); } #pi .pi-chip.f { border-color: rgba(217,87,63,.55); }
  #pi .pi-skills { display: flex; flex-direction: column; gap: 6px; }
  #pi .pi-skill { display: grid; grid-template-columns: minmax(120px, 1.2fr) 2fr auto; gap: 10px; align-items: center; font-size: 0.86rem; }
  #pi .pi-bar { height: 8px; border-radius: 99px; background: var(--color-surface-2); overflow: hidden; }
  #pi .pi-bar i { display: block; height: 100%; border-radius: 99px; } #pi .pi-bar i.s { background: #0d8a7c; } #pi .pi-bar i.g { background: #e9a23b; } #pi .pi-bar i.f { background: #d9573f; }
  #pi .pi-fixes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  #pi .pi-fixes li { display: flex; gap: 8px; justify-content: space-between; align-items: flex-start; border: 1px solid var(--color-border); border-radius: 12px; padding: 9px 11px; font-size: 0.88rem; line-height: 1.45; }
  #pi .pi-fixes small { display: block; margin-top: 4px; color: var(--color-text-muted); }
  #pi .pi-fixes button, #pi .pi-tip button { border: none; background: none; color: var(--color-text-muted); cursor: pointer; flex: none; }
  #pi .pi-tip { margin-top: 12px; background: rgba(13,138,124,.1); border-radius: 12px; padding: 10px 12px; font-size: 0.88rem; line-height: 1.45; }
  .pi-line { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 0.8rem; margin-top: 4px; color: var(--color-text-muted); }
  `;
  document.head.appendChild(s);
}
