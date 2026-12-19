// ============================================================
// LOBE LIMPET: make a challenge (signed-in students)
// Type a topic → the Worker writes 10 questions and checks them
// (challengeMake) → remove any you don't want → publish → share the link.
// Below: your challenges, how they're doing, their scoreboards (with
// "Hide" for a name you don't want on it), and Stop sharing.
// Play page: play.js. Worker: the CHALLENGES section of ai-proxy.js.
// League challenges (Dec 2026): students can also send a challenge to their
// whole friends league (Worker leagueChallengeSend). It shows in every
// friend's league until Sunday night, with a league-only scoreboard
// (friends.js). ?league=1 (from the league's "Challenge the league" button or
// a quiz's "Challenge my league") ticks "Send to my friends league".
// ============================================================
import { auth, db } from './firebase-config.js?v=20261219b';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { workerAction } from './ai.js?v=20261219b';
import { readDocument } from './doc-text.js?v=20261219b';
import { mountCodeBox } from './code-box.js?v=20261219b';
import { picHtml, picOf } from './pics.js?v=20261219b';

const app = document.getElementById('make');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LIVE = /(^|\.)lobelimpet\.com$/.test(location.hostname);
const SITE = LIVE ? 'https://lobelimpet.com/' : location.origin + location.pathname.replace(/[^/]*$/, '');
const linkOf = code => `${SITE}play.html?c=${code}&by=m`;  // by=m: players from the maker's own link
const IDEAS = ['Capital cities', 'Premier League', '2000s pop music', 'Harry Potter', 'Formula 1', 'The human body', 'Space', 'Disney films', 'Ancient Egypt', 'Olympic Games', 'Famous inventions'];
// Topics that get pictures (pics.js): flags, maps, symbols, clocks, charts
const PIC_IDEAS = ['World flags', 'Countries on the map', 'Country shapes', 'Hazard symbols', 'The periodic table', 'Telling the time', 'Fractions', 'Reading charts'];
function toast(msg) {
  const t = document.createElement('div'); t.className = 'p-toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

const NOTES_MAX = 20000;   // the Worker takes up to this much of the notes (CH_NOTES_MAX)
// The Christmas quiz card shows from 1 December to 6 January
const xmasOn = () => { const d = new Date(), m = d.getMonth(); return m === 11 || (m === 0 && d.getDate() <= 6); };
let audience = 'friends', me = null, profile = null, level = 'mixed', mode = 'topic', draft = null, removed = new Set();
let isStudentAcc = false, toLeague = new URLSearchParams(location.search).get('league') === '1';

onAuthStateChanged(auth, async user => {
  if (!user) return signedOut();
  me = user;
  try { profile = (await getDoc(doc(db, 'users', user.uid))).data() || {}; } catch (e) { profile = {}; }
  const roles = new Set([...(profile.roles || []), profile.role].filter(Boolean));
  if (!['student', 'parent', 'teacher', 'admin'].some(r => roles.has(r))) {
    app.innerHTML = `<div class="p-hero"><h1>Challenges need a Lobe Limpet account</h1><p class="p-muted">Anyone can play a challenge from its link.</p></div>
      <a class="p-btn p-btn-alt p-btn-wide" href="christmas-quiz.html">Play the Christmas quiz</a>`;
    return;
  }
  // Got a code from someone else? Play it from here too
  const packView = roles.has('student') ? 'student' : roles.has('parent') ? 'parent' : roles.has('teacher') ? 'teacher' : 'parent';
  mountCodeBox(document.getElementById('c-code'), { look: 'play', title: 'Got a code? Play someone else\u2019s challenge', packHref: 'admin.html?mine=' + packView });
  // Who they'll send it to (wording only)
  isStudentAcc = roles.has('student');
  if (!isStudentAcc) toLeague = false;
  audience = roles.has('student') ? 'friends' : roles.has('teacher') && !roles.has('parent') ? 'class' : roles.has('teacher') ? 'class or family' : 'family';
  const made = new URLSearchParams(location.search).get('made');
  if (toLeague && !made) history.replaceState(null, '', location.pathname);
  if (made && /^[A-HJ-NP-Z2-9]{6}$/.test(made)) {
    history.replaceState(null, '', location.pathname);
    try { const d = await workerAction('challengeGet', { code: made }); if (d.ok) { shared({ ...d.challenge, of: d.challenge.questions.length }, { send: toLeague }); loadMine(); return; } } catch (e) { /* fall through to the form */ }
  }
  const pre = new URLSearchParams(location.search).get('topic');
  form('', pre ? { topic: pre.slice(0, 80) } : {});
  if (pre) history.replaceState(null, '', location.pathname);
  loadMine();
});

function signedOut() {
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">Challenges</p><h1>Quiz your friends on anything</h1>
      <p class="p-muted">Pick a topic, get 10 questions in seconds, and send the link to your group chat. Everyone lands on one scoreboard.</p></div>
    <div class="p-card p-join"><h2>Sign up free to make one</h2>
      <p class="p-muted">Your friends don't need an account to play. You get Lobe Limpet too: quick quizzes on your real subjects, from your notes or any topic.</p>
      <a class="p-btn p-btn-main p-btn-wide" href="login.html?signup=student" id="c-join">Sign up free</a>
      <p class="p-small" style="text-align:center;margin:10px 0 0">Already on Lobe Limpet? <a href="login.html" id="c-in">Sign in</a></p></div>`;
  const back = () => { try { localStorage.setItem('ll_challenge', JSON.stringify({ make: true, at: Date.now() })); } catch (e) {} };
  document.getElementById('c-join').addEventListener('click', back);
  document.getElementById('c-in').addEventListener('click', back);
}

// ── Make ────────────────────────────────────────────────────
function form(err = '', keep = {}) {
  const who = audience === 'friends' ? 'friends' : audience === 'family' ? 'family' : audience === 'class' ? 'class' : 'class or family';
  app.innerHTML = `<div class="p-hero" style="text-align:left;padding-left:0"><p class="p-kicker">${mode === 'notes' ? 'Revision challenge' : 'Fun challenge'}</p>
      <h1>${mode === 'notes' ? `Quiz your ${who} on what you're learning` : `What should we quiz your ${who} on?`}</h1></div>
    <div class="p-seg" role="tablist" style="margin:0 0 12px">
      <button type="button" data-m="topic" class="${mode === 'topic' ? 'on' : ''}">🎉 Fun challenge</button>
      <button type="button" data-m="notes" class="${mode === 'notes' ? 'on' : ''}">📚 Revision challenge</button>
    </div>
    <p class="p-small" style="margin:-4px 0 12px">${mode === 'notes' ? 'From your own notes. Or finish any quiz in your revision and tap ⚡ to send those questions.' : 'Any topic you like: sport, music, films, places, history. Just for fun.'}</p>
    <div class="p-card">
      ${mode === 'notes' ? `
      <label class="p-small" for="c-topic" style="display:block;font-weight:700;color:var(--p-text);margin-bottom:6px">What's it on?</label>
      <input class="p-input" id="c-topic" maxlength="80" placeholder="e.g. Cell biology, The Cold War, Macbeth Act 1" autocomplete="off">
      <label class="p-small" for="c-notes" style="display:block;font-weight:700;color:var(--p-text);margin:12px 0 6px">Your notes</label>
      <div class="p-row" style="align-items:center;margin:0 0 8px">
        <label class="p-btn p-btn-alt" style="flex:0 0 auto;padding:9px 14px;font-size:0.9rem;cursor:pointer">📄 Upload a PDF or Word file<input type="file" id="c-file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden></label>
        <span class="p-small" id="c-file-msg">or paste below</span>
      </div>
      <textarea class="p-input" id="c-notes" rows="7" maxlength="${NOTES_MAX}" placeholder="Paste class notes or a revision sheet. Questions will only use what's in your notes."></textarea>
      <p class="p-small" style="margin:8px 0 0">${audience === 'friends' ? "Quiz your friends on what you're revising, so you both learn it." : audience === 'family' ? 'Quiz your family, or your child on what they\'re learning.' : 'Quiz your class on what you\'ve just taught.'} Comes with Family Plus, with 2 free to try each month.</p>` : `
      <label class="p-small" for="c-topic" style="display:block;font-weight:700;color:var(--p-text);margin-bottom:6px">Topic</label>
      <input class="p-input" id="c-topic" maxlength="80" placeholder="e.g. Premier League legends, Taylor Swift albums, capital cities" autocomplete="off">
      <div class="p-ideas">${IDEAS.map(t => `<button type="button" class="p-idea">${esc(t)}</button>`).join('')}</div>
      <p class="p-small" style="margin:10px 0 4px;font-weight:700;color:var(--p-text)">🖼 With pictures</p>
      <div class="p-ideas" style="margin-top:0">${PIC_IDEAS.map(t => `<button type="button" class="p-idea">${esc(t)}</button>`).join('')}</div>`}
      <div class="p-seg" role="group" aria-label="How hard">${['easy', 'mixed', 'hard'].map(l => `<button type="button" data-l="${l}" class="${l === level ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
      ${isStudentAcc ? `<label class="p-small" style="display:flex;align-items:center;gap:8px;margin:12px 0 0;color:var(--p-text);font-weight:700;cursor:pointer"><input type="checkbox" id="c-league" ${toLeague ? 'checked' : ''} style="width:18px;height:18px"> 🏆 Send to my friends league too <span style="font-weight:500;color:var(--p-muted)">(until Sunday night)</span></label>` : ''}
      <p class="p-err" id="c-err">${esc(err)}</p>
      <button type="button" class="p-btn p-btn-main p-btn-wide" id="c-go" style="margin-top:6px">Make my challenge</button>
      <p class="p-small" style="margin:10px 0 0">Keep it to things anyone can look up: sport, music, films, games, places, history, science${audience === 'friends' ? '. Not people you know, your school or your class.' : ', or a school topic. Not about real people you know.'}</p>
    </div>
    <p class="p-small" style="text-align:center">${audience === 'friends' ? 'Revising? Finish any quiz in Lobe Limpet and tap <b>⚡ Challenge a friend on this</b> to send them the same questions.' : 'From your packs: open any quiz in your revision, finish it, and tap <b>⚡ Challenge</b> to send those questions as a challenge.'}</p>
    <a class="p-card" href="pictures.html" style="display:flex;align-items:center;gap:14px;text-decoration:none;color:var(--p-text)">
      <span style="font-size:2rem">🗺️</span><span><b>Picture rounds</b><span class="p-small" style="display:block">Flags, maps, symbols and more, ready to play. As many rounds as you like, and today's Picture Dip.</span></span></a>
    ${xmasOn() ? `<a class="p-card" href="christmas-quiz.html" style="display:flex;align-items:center;gap:14px;text-decoration:none;color:var(--p-text)">
      <span style="font-size:2rem">🎄</span><span><b>The Christmas Quiz</b><span class="p-small" style="display:block">${audience === 'class' ? 'A ready-made end-of-term quiz for your class.' : audience === 'friends' ? 'Play it, then challenge your friends.' : 'Ready-made for the family: play it, then send it round.'}</span></span></a>` : ''}
    <div id="c-mine"></div>`;
  app.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; form(); }));
  // A PDF, Word or text file: its words are read on this device and put in the box (doc-text.js)
  document.getElementById('c-file')?.addEventListener('change', async e => {
    const file = e.target.files[0], msg = document.getElementById('c-file-msg'), box = document.getElementById('c-notes');
    if (!file) return;
    msg.textContent = 'Reading…'; msg.style.color = '';
    try {
      let { text } = await readDocument(file, t => { msg.textContent = t; });
      let cut = false;
      if (text.length > NOTES_MAX) { text = text.slice(0, NOTES_MAX).replace(/\s+\S*$/, ''); cut = true; }
      box.value = text;
      const topicBox = document.getElementById('c-topic');
      if (topicBox && !topicBox.value.trim()) topicBox.value = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 80);
      msg.textContent = `Read ${file.name}${cut ? ' (the first part only: a long file, so pick a section for more)' : ''}. Check it below.`;
    } catch (x) { msg.textContent = x.message; msg.style.color = 'var(--p-no)'; }
    e.target.value = '';
  });
  document.getElementById('c-league')?.addEventListener('change', e => { toLeague = e.target.checked; });
  if (keep.topic) document.getElementById('c-topic').value = keep.topic;
  if (keep.notes && document.getElementById('c-notes')) document.getElementById('c-notes').value = keep.notes;
  const input = document.getElementById('c-topic');
  app.querySelectorAll('.p-idea').forEach(b => b.addEventListener('click', () => { input.value = b.textContent; input.focus(); }));
  app.querySelectorAll('.p-seg button').forEach(b => b.addEventListener('click', () => { level = b.dataset.l; app.querySelectorAll('.p-seg button').forEach(x => x.classList.toggle('on', x === b)); }));
  const go = () => make(input.value.trim(), document.getElementById('c-notes')?.value.trim() || '');
  document.getElementById('c-go').addEventListener('click', go);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  if (mineCache) drawMine(mineCache);
}

async function make(topic, notes = '') {
  if (topic.length < 3) { document.getElementById('c-err').textContent = mode === 'notes' ? 'Say what your notes are on' : 'Type a topic first'; return; }
  if (mode === 'notes' && notes.length < 80) { document.getElementById('c-err').textContent = 'Paste a bit more of your notes (a paragraph or two at least)'; return; }
  const btn = document.getElementById('c-go');
  btn.disabled = true; btn.innerHTML = 'Writing your questions…';
  const slow = setTimeout(() => { if (btn.isConnected) btn.innerHTML = 'Checking the answers…'; }, 9000);
  try {
    const d = await workerAction('challengeMake', { topic, level, ...(mode === 'notes' ? { notes } : {}) });
    clearTimeout(slow);
    if (!d.ok) { form(d.reason, { topic, notes }); if (d.plus) plusNote(); return; }
    draft = d.challenge; removed = new Set();
    review();
  } catch (e) { clearTimeout(slow); form(e.message, { topic, notes }); }
}
// Out of free note challenges: what Plus is, and a way to ask a parent
function plusNote() {
  const err = document.getElementById('c-err'); if (!err) return;
  err.insertAdjacentHTML('afterend', `<div class="p-card" style="background:rgba(255,122,89,0.12);border-color:var(--p-coral);margin-top:8px">
    <b>Family Plus</b><p class="p-small" style="margin:4px 0 8px">Challenges from your notes, plus turning class notes into revision, unlimited marking and more. Parents can see what's included.</p>
    <a class="p-btn p-btn-alt" href="plus.html">See what Plus adds</a></div>`);
}

function review() {
  const qs = draft.questions;
  app.innerHTML = `<div class="p-hero" style="text-align:left;padding-left:0"><p class="p-kicker">Check your questions</p><h1>Happy with these?</h1>
      <p class="p-muted">Take out any you don't like, then publish. The right answers are in green${qs.some(q => picOf(q)) ? ', and check each picture matches its question' : ''}.</p></div>
    <div class="p-card">
      <label class="p-small" for="c-title" style="display:block;font-weight:700;color:var(--p-text);margin-bottom:6px">Title</label>
      <input class="p-input" id="c-title" maxlength="50" value="${esc(draft.title)}">
      <ol class="p-qlist">${qs.map((q, k) => `<li data-k="${k}" class="${removed.has(k) ? 'off' : ''}"><span class="p-qtext">${k + 1}. ${esc(q.q)}${picHtml(picOf(q)) ? `<span class="p-qflag">${picHtml(picOf(q), { small: true })}<span>Picture: ${esc(q.picText || 'see the play page')}</span></span>` : ''}<small>✓ ${esc(q.opts[q.a])}</small></span>
        <button type="button" class="p-x" data-k="${k}">${removed.has(k) ? 'Put back' : 'Remove'}</button></li>`).join('')}</ol>
      <p class="p-err" id="c-err"></p>
      <div class="p-row" style="margin-top:8px"><button type="button" class="p-btn p-btn-main" id="c-pub">Publish and share</button><button type="button" class="p-btn p-btn-alt" id="c-redo">Start again</button></div>
    </div>`;
  app.querySelectorAll('.p-x').forEach(b => b.addEventListener('click', () => {
    const k = +b.dataset.k; removed.has(k) ? removed.delete(k) : removed.add(k);
    draft.title = document.getElementById('c-title').value; review();
  }));
  document.getElementById('c-redo').addEventListener('click', () => form());
  document.getElementById('c-pub').addEventListener('click', async () => {
    if (qs.length - removed.size < 5) { document.getElementById('c-err').textContent = 'Keep at least 5 questions'; return; }
    const b = document.getElementById('c-pub'); b.disabled = true; b.textContent = 'Publishing…';
    try {
      const d = await workerAction('challengePublish', { code: draft.code, remove: [...removed], title: document.getElementById('c-title').value });
      shared(d.challenge, { send: toLeague });
      loadMine();
    } catch (e) { b.disabled = false; b.textContent = 'Publish and share'; document.getElementById('c-err').textContent = e.message; }
  });
}

// ── Share ───────────────────────────────────────────────────
function shareBits(c) {
  const url = linkOf(c.code), pics = (c.questions || []).some(q => q.pic || q.flag);
  const text = `I made a ${pics ? 'picture quiz' : 'quiz'}: ${c.title}. ${c.of || c.questions?.length || 10} questions. Can you beat me?`;
  return { url, text };
}
function shared(c, { send = false } = {}) {
  const { url, text } = shareBits(c);
  const inLeague = c.league || leagueSent.has(c.code);
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">It's live</p><h1>${esc(c.title)}</h1><p class="p-muted">Play it yourself to set the score to beat, then send it to your group chat.</p></div>
    <a class="p-btn p-btn-main p-btn-wide" href="play.html?c=${esc(c.code)}">Play it first</a>
    <div class="p-card" style="margin-top:14px"><h2>Send it</h2><p class="p-small" style="word-break:break-all">${esc(url)}</p>
      <p class="p-small">Or friends go to <b>lobelimpet.com/play</b> and type the code <b style="letter-spacing:2px;color:var(--p-text)">${esc(c.code)}</b></p>
      <div class="p-row" style="margin-top:10px">
        ${navigator.share ? '<button type="button" class="p-btn p-btn-alt" id="s-share">Share</button>' : ''}
        <a class="p-btn p-btn-alt" id="s-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}">WhatsApp</a>
        <button type="button" class="p-btn p-btn-alt" id="s-copy">Copy link</button></div></div>
    ${isStudentAcc ? `<div class="p-card" id="s-league"><h2>🏆 Your friends league</h2>${leagueHtml(inLeague)}</div>` : ''}
    <button type="button" class="p-btn p-btn-alt p-btn-wide" id="s-new">Make another</button>
    <div id="c-mine"></div>`;
  // The maker's shares count too (Admin → Challenges → Who shared)
  const counted = () => workerAction('challengeShare', { code: c.code, by: 'm' }).catch(() => {});
  document.getElementById('s-wa').addEventListener('click', counted);
  document.getElementById('s-share')?.addEventListener('click', () => { counted(); navigator.share({ title: c.title, text, url }).catch(() => {}); });
  document.getElementById('s-copy').addEventListener('click', () => { counted(); (navigator.clipboard ? navigator.clipboard.writeText(text + '\n' + url) : Promise.reject()).then(() => toast('Link copied')).catch(() => window.prompt('Copy this:', url)); });
  document.getElementById('s-new').addEventListener('click', () => form());
  wireLeague(c);
  if (send && !inLeague) sendToLeague(c);
  if (mineCache) drawMine(mineCache);
}
// Send to the friends league: it shows in every friend's league until Sunday night
const leagueSent = new Set();
function leagueHtml(on, err = '') {
  return on
    ? `<p class="p-small" style="margin:0">✓ In your friends league until Sunday night. Friends see it in their league with a Play button, and you'll see each other's scores there. Just for bragging rights: no league points.</p>
       <a class="p-btn p-btn-alt" href="hub.html#friends" style="margin-top:10px">See my league</a>`
    : `<p class="p-small" style="margin:0 0 10px">Put it in every friend's league until Sunday night, with a scoreboard of just your league. No codes needed.</p>
       ${err ? `<p class="p-err" style="margin:0 0 8px">${err}</p>` : ''}
       <button type="button" class="p-btn p-btn-main" id="s-lsend">Send to my friends league</button>`;
}
function wireLeague(c) {
  document.getElementById('s-lsend')?.addEventListener('click', () => sendToLeague(c));
}
async function sendToLeague(c) {
  const box = document.getElementById('s-league'); if (!box) return;
  const b = document.getElementById('s-lsend'); if (b) { b.disabled = true; b.textContent = 'Sending…'; }
  try {
    const d = await workerAction('leagueChallengeSend', { code: c.code });
    leagueSent.add(c.code);
    box.innerHTML = `<h2>🏆 Your friends league</h2>${leagueHtml(true)}`;
    if (!d.already) toast(`Sent to ${d.friends} friend${d.friends === 1 ? '' : 's'} in your league`);
    loadMine();
  } catch (e) {
    const noFriends = /add a friend/i.test(e.message);
    box.innerHTML = `<h2>🏆 Your friends league</h2>${leagueHtml(false, esc(e.message) + (noFriends ? ' <a href="hub.html#friends">Go to my league</a>' : ''))}`;
    wireLeague(c);
  }
}

// ── Mine ────────────────────────────────────────────────────
let mineCache = null;
async function loadMine() {
  try { const d = await workerAction('myChallenges'); mineCache = d.list || []; drawMine(mineCache); } catch (e) { console.warn('My challenges', e.message); }
}
function drawMine(list) {
  const box = document.getElementById('c-mine'); if (!box) return;
  const live = list.filter(c => c.status === 'live');
  if (!live.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="p-card" style="margin-top:16px"><h2>Your challenges</h2>${live.map(c => `<div class="p-mine" data-code="${esc(c.code)}">
      <span><b>${esc(c.title)}</b> <span class="p-chip" style="font-size:0.7rem;padding:2px 8px">${c.kind === 'revision' || c.kind === 'notes' ? '📚 Revision' : '🎉 Fun'}</span>${c.league ? ' <span class="p-chip" style="font-size:0.7rem;padding:2px 8px">🏆 League</span>' : ''}<span class="p-small" style="display:block">${c.adminOff ? 'Turned off by Lobe Limpet' : !c.active ? 'Not sharing' : `${c.players} played · ${c.plays} plays${c.signups ? ` · ${c.signups} joined Lobe Limpet` : ''}`}</span></span>
      <span class="p-row" style="flex-wrap:nowrap">${c.active && !c.adminOff ? `<button type="button" class="p-x" data-a="share">Share</button><button type="button" class="p-x" data-a="board">Scores</button>` : ''}
        ${c.adminOff ? '' : `<button type="button" class="p-x" data-a="${c.active ? 'stop' : 'start'}">${c.active ? 'Stop' : 'Share again'}</button>`}</span></div>
      <div class="c-board" data-for="${esc(c.code)}"></div>`).join('')}</div>`;
  box.querySelectorAll('.p-mine .p-x').forEach(b => b.addEventListener('click', async () => {
    const code = b.closest('.p-mine').dataset.code, c = list.find(x => x.code === code);
    if (b.dataset.a === 'share') return shared({ ...c });
    if (b.dataset.a === 'stop' || b.dataset.a === 'start') {
      try { await workerAction('challengeOff', { code, off: b.dataset.a === 'stop' }); toast(b.dataset.a === 'stop' ? 'Stopped. The link no longer works.' : 'Sharing again'); loadMine(); }
      catch (e) { toast(e.message); }
      return;
    }
    if (b.dataset.a === 'board') board(code);
  }));
}
async function board(code) {
  const el = document.querySelector(`.c-board[data-for="${code}"]`); if (!el) return;
  if (el.innerHTML) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="p-spin"></div>';
  try {
    const d = await workerAction('challengeBoardFull', { code });
    el.innerHTML = !d.rows.length ? '<p class="p-small">Nobody has played yet. Send the link!</p>'
      : `<ol class="p-board">${d.rows.map((r, k) => `<li style="${r.hidden ? 'opacity:.45' : ''}"><span class="pl">${k + 1}</span><span class="nm">${esc(r.name || 'Player')}${r.member ? '<span class="tick">✓</span>' : ''}</span><span class="sc">${r.score}/${r.of}</span>
          <button type="button" class="p-x" data-d="${esc(r.device)}" data-h="${r.hidden ? '0' : '1'}">${r.hidden ? 'Show' : 'Hide'}</button></li>`).join('')}</ol>
        <p class="p-small">Hide a name you don't want on your scoreboard.</p>`;
    el.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', async () => {
      try { await workerAction('challengeKick', { code, device: b.dataset.d, hidden: b.dataset.h === '1' }); el.innerHTML = ''; board(code); } catch (e) { toast(e.message); }
    }));
  } catch (e) { el.innerHTML = `<p class="p-err">${esc(e.message)}</p>`; }
}
