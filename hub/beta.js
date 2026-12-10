// ============================================================
// LOBE LIMPET: Beta feedback tab
// Only for accounts marked as beta testers (users.betaTester, switched on in
// Admin → Users). Shows a "Beta feedback" tab on the right edge of every page,
// app and website, and a one-off welcome card explaining it. The form sends
// to the Worker (betaFeedback): a Support message plus an email to admin@.
// Highlighting words before tapping the tab fills in "About this wording".
// site.js loads this file on every page; it does nothing for other accounts.
// ============================================================

import { auth, db } from './firebase-config.js?v=20261211a';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const VERSION = '20261211a';
const SEEN_KEY = 'll_beta_intro_seen';
const REPLY_KEY = 'll_fb_replies_seen';   // when they last opened "Your feedback"
const STAGE_WORDS = { new: 'Received', shortlist: 'On our list', later: 'On our list', sent: 'Being looked at', devdone: 'Coming soon', done: 'Done', wont: 'Not for now' };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Testers get plain-English choices; admins also get the board's own types (Feedback board maps them all)
const TYPES = [
  ['enhancement', '✨', 'Enhancement', 'admin'],
  ['feature', '🚀', 'New feature', 'admin'],
  ['security', '🔒', 'Security and privacy', 'admin'],
  ['speed', '⚡', 'Speed', 'admin'],
  ['bug', '🐞', 'Something broke'],
  ['look', '🎨', 'Something looks wrong'],
  ['content', '📚', 'A question or answer is wrong'],
  ['wording', '✏️', 'Wording'],
  ['idea', '💡', 'Idea'],
  ['question', '❓', 'Question'],
  ['like', '💚', 'I liked this'],
];
const WEBSITE_PAGES = /^(index|parents|students|teachers|features|plus|resources|about|help|contact|privacy|terms|press|revise-on-paper|free-revision-quizzes|revision-planner|school-jargon-explained|year-9-options-guide|help-your-child-revise|ks3-revision-tips|mock-exams-guide|gcse-.*|ks3-.*)\.html$/;

// Remember the last words highlighted (tapping the tab can clear the highlight)
let lastSel = { text: '', at: 0 };
document.addEventListener('selectionchange', () => {
  const t = String(window.getSelection?.() || '').replace(/\s+/g, ' ').trim();
  if (t && t.length <= 500 && !document.querySelector('.bf-panel')?.contains(window.getSelection().anchorNode)) lastSel = { text: t, at: Date.now() };
});

onAuthStateChanged(auth, async user => {
  document.getElementById('bf-tab')?.remove();
  if (!user) return;
  let me = {};
  try { me = (await getDoc(doc(db, 'users', user.uid))).data() || {}; } catch (e) { return; }
  const isAdmin = (Array.isArray(me.roles) ? me.roles : []).includes('admin') || me.role === 'admin';
  if (!me.betaTester && !isAdmin) return;
  amAdmin = isAdmin;
  addStyles();
  const tab = document.createElement('button');
  tab.id = 'bf-tab'; tab.type = 'button';
  tab.innerHTML = '<span>🧪 Beta feedback</span><i class="bf-dot" hidden></i>';
  tab.setAttribute('aria-label', 'Send beta feedback');
  tab.onclick = () => openFeedback();
  document.body.appendChild(tab);
  meCache = me;
  // A new reply from us? A dot on the tab until they open "Your feedback"
  let lastSeen = 0; try { lastSeen = Number(localStorage.getItem(REPLY_KEY)) || 0; } catch (e) {}
  newReply = Number(me.feedbackReplyAt) > lastSeen;
  tab.querySelector('.bf-dot').hidden = !newReply;
  if (newReply) tab.setAttribute('aria-label', 'Send beta feedback (new reply from us)');
  window.llBetaWelcome = () => showIntro(me, true);   // Account settings: "Show the welcome again"
  let seen = false; try { seen = !!localStorage.getItem(SEEN_KEY); } catch (e) {}
  const ask = /[?&]beta-welcome\b/.test(location.search);
  if (ask || (!seen && !isAdmin)) setTimeout(() => showIntro(me), 1200);
});
let amAdmin = false, meCache = {}, newReply = false;

function addStyles() {
  if (document.getElementById('bf-style')) return;
  const s = document.createElement('style'); s.id = 'bf-style';
  s.textContent = `
  #bf-tab{position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:9000;border:0;cursor:pointer;background:#123a4a;color:#fff;
    font:600 .85rem Inter,system-ui,sans-serif;padding:14px 8px;border-radius:12px 0 0 12px;box-shadow:0 6px 18px rgba(18,58,74,.25);writing-mode:vertical-rl;}
  #bf-tab span{display:inline-block;transform:rotate(180deg);}
  #bf-tab:hover,#bf-tab:focus-visible{background:#ff7a59;}
  #bf-tab .bf-dot{position:absolute;top:-5px;left:-5px;width:14px;height:14px;border-radius:50%;background:#ff7a59;border:2px solid #fff;}
  .bf-mine{border:0;background:#eef6f3;color:#1f6f6a;border-radius:999px;padding:6px 12px;font:600 .82rem Inter,sans-serif;cursor:pointer;margin-left:auto;margin-right:8px;white-space:nowrap;}
  .bf-mine b{display:inline-block;background:#ff7a59;color:#fff;border-radius:999px;padding:0 6px;margin-left:4px;font-size:.72rem;}
  .bf-item{border:1px solid #e3ecee;border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:.9rem;}
  .bf-item-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.8rem;color:#5d7c89;margin-bottom:4px;}
  .bf-stage{background:#f1f4f5;border-radius:999px;padding:1px 8px;font-weight:600;color:#123a4a;}
  .bf-stage.done{background:#e8f4f1;color:#1f6f6a;}
  .bf-item p{margin:0;white-space:pre-wrap;}
  .bf-ans{margin-top:8px;background:#fff6f2;border-radius:10px;padding:8px 10px;}
  .bf-ans b{color:#b8431f;font-size:.8rem;display:block;margin-bottom:2px;}
  .bf-scrim{position:fixed;inset:0;background:rgba(18,58,74,.45);z-index:10000;opacity:0;transition:opacity .2s;}
  .bf-scrim.on{opacity:1;}
  .bf-panel{position:fixed;z-index:10001;left:50%;top:50%;transform:translate(-50%,-46%);opacity:0;transition:opacity .2s,transform .2s;
    width:min(520px,calc(100vw - 32px));max-height:min(90vh,760px);display:flex;flex-direction:column;background:#fff;color:#1d2b33;
    border-radius:18px;box-shadow:0 24px 60px rgba(18,58,74,.28);font-family:Inter,system-ui,sans-serif;text-align:left;}
  .bf-panel.on{opacity:1;transform:translate(-50%,-50%);}
  .bf-head{display:flex;align-items:flex-start;gap:12px;padding:20px 20px 4px 22px;}
  .bf-head h2{flex:1;margin:0;font:700 1.15rem/1.35 "Plus Jakarta Sans",Inter,sans-serif;color:#123a4a;}
  .bf-badge{display:inline-block;background:#e8f4f1;color:#1f6f6a;font:700 .72rem Inter,sans-serif;letter-spacing:.04em;text-transform:uppercase;border-radius:999px;padding:3px 9px;margin-bottom:6px;}
  .bf-close{flex-shrink:0;border:0;background:#f1f4f5;border-radius:50%;width:34px;height:34px;font-size:1.2rem;line-height:1;cursor:pointer;color:#123a4a;}
  .bf-body{overflow:auto;padding:4px 22px 6px;font-size:.95rem;line-height:1.55;}
  .bf-body p{margin:0 0 12px;}
  .bf-body a{color:#e85f3d;}
  .bf-label{display:block;font-weight:600;color:#123a4a;margin:12px 0 6px;font-size:.9rem;}
  .bf-types{display:flex;flex-wrap:wrap;gap:8px;}
  .bf-types button{border:1.5px solid #cfdadd;background:#fff;border-radius:999px;padding:7px 12px;font:500 .88rem Inter,sans-serif;cursor:pointer;color:#1d2b33;}
  .bf-types button[aria-pressed="true"]{border-color:#ff7a59;background:#fff1ec;color:#b8431f;font-weight:600;}
  .bf-body textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:#1d2b33;border:1.5px solid #cfdadd;border-radius:10px;padding:10px 12px;min-height:110px;resize:vertical;}
  .bf-body textarea:focus{outline:none;border-color:#1f8a8a;box-shadow:0 0 0 3px rgba(31,138,138,.15);}
  .bf-quote{background:#f4f8f9;border-left:3px solid #1f8a8a;border-radius:8px;padding:8px 10px;font-size:.88rem;display:flex;gap:8px;align-items:flex-start;}
  .bf-quote q{flex:1;} .bf-quote button{border:0;background:none;color:#5d7c89;cursor:pointer;font-size:1rem;line-height:1;}
  .bf-shot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:.88rem;}
  .bf-shot img{max-height:70px;border-radius:6px;border:1px solid #dfe7e9;}
  .bf-file{border:1.5px dashed #cfdadd;background:#fafcfc;border-radius:10px;padding:8px 12px;cursor:pointer;font:500 .88rem Inter,sans-serif;color:#123a4a;}
  .bf-tip{font-size:.82rem;color:#5d7c89;background:#eef6f3;border-radius:10px;padding:10px 12px;margin-top:12px;}
  .bf-err{color:#c0392b;font-size:.88rem;margin-top:10px;}
  .bf-foot{display:flex;gap:10px;justify-content:flex-end;align-items:center;padding:12px 22px 18px;border-top:1px solid #eef2f3;}
  .bf-btn{border:0;border-radius:999px;padding:10px 18px;font:600 .95rem Inter,system-ui,sans-serif;cursor:pointer;}
  .bf-btn.go{background:#ff7a59;color:#fff;} .bf-btn.go:disabled{opacity:.6;cursor:default;}
  .bf-btn.no{background:#f1f4f5;color:#123a4a;}
  .bf-done{text-align:center;padding:10px 0 6px;} .bf-done img{width:96px;height:auto;}
  .bf-done h3{margin:6px 0;color:#123a4a;font:700 1.1rem "Plus Jakarta Sans",Inter,sans-serif;}
  .bf-steps{margin:0 0 12px;padding-left:1.2em;} .bf-steps li{margin-bottom:6px;}
  .bf-where{display:block;width:100%;max-width:434px;height:auto;margin:2px auto 14px;border-radius:12px;}
  #bf-tab.bf-show{z-index:10002;animation:bf-pulse 1.4s ease-in-out infinite;}
  @keyframes bf-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,122,89,.75),0 6px 18px rgba(18,58,74,.25);}50%{box-shadow:0 0 0 12px rgba(255,122,89,0),0 6px 18px rgba(18,58,74,.25);}}
  @media (prefers-reduced-motion:reduce){#bf-tab.bf-show{animation:none;outline:3px solid #ff7a59;outline-offset:3px;}}
  @media (max-width:560px){
    .bf-panel{left:0;right:0;bottom:0;top:auto;width:100%;max-height:92vh;border-radius:18px 18px 0 0;transform:translateY(30px);}
    .bf-panel.on{transform:translateY(0);} .bf-foot{padding-bottom:calc(18px + env(safe-area-inset-bottom));}
    #bf-tab{font-size:.78rem;padding:12px 6px;}
  }`;
  document.head.appendChild(s);
}

let current = null;
function close() {
  if (!current) return;
  const { scrim, panel, onKey } = current; current = null;
  document.getElementById('bf-tab')?.classList.remove('bf-show');
  document.removeEventListener('keydown', onKey);
  scrim.classList.remove('on'); panel.classList.remove('on');
  setTimeout(() => { scrim.remove(); panel.remove(); }, 220);
}
function openPanel(html) {
  close();
  const scrim = document.createElement('div'); scrim.className = 'bf-scrim';
  const panel = document.createElement('div'); panel.className = 'bf-panel';
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'bf-title');
  panel.innerHTML = html;
  const onKey = e => { if (e.key === 'Escape') close(); };
  current = { scrim, panel, onKey };
  scrim.onclick = close;
  document.addEventListener('keydown', onKey);
  document.body.append(scrim, panel);
  wireClose(panel);
  requestAnimationFrame(() => { scrim.classList.add('on'); panel.classList.add('on'); });
  return panel;
}
const wireClose = panel => panel.querySelectorAll('.bf-close,[data-bf-close]').forEach(b => b.onclick = close);
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {} };

// First time: what this is and how to use it
function showIntro(me, force = false) {
  if (current && !force) return;
  const first = String(me.name || '').trim().split(/\s+/)[0];
  const panel = openPanel(`<div class="bf-head"><div style="flex:1"><span class="bf-badge">For beta testers</span><h2 id="bf-title">Thanks for testing Lobe Limpet${first ? `, ${esc(first)}` : ''}!</h2></div><button class="bf-close" aria-label="Close">×</button></div>
    <div class="bf-body">
      <p>Because you're one of our beta testers, you'll see a <strong>🧪 Beta feedback</strong> tab on the right edge of every page, in the app and on the website. Only beta testers see it.</p>
      <img class="bf-where" src="assets/images/beta-feedback-tab.png?v=${VERSION}" alt="The Beta feedback tab, on the right edge of the page" width="434" height="274">
      <p>Use it for anything, big or small:</p>
      <ul class="bf-steps">
        <li><strong>Something broke</strong> or didn't do what you expected</li>
        <li><strong>Wording</strong> that's unclear, clunky or wrong. Tip: highlight the words first, then tap the tab, and we'll know exactly which bit you mean</li>
        <li><strong>Look and feel</strong>: anything that looks odd, cramped or out of line</li>
        <li><strong>Ideas</strong>, <strong>questions</strong>, or things you <strong>liked</strong></li>
      </ul>
      <p>You can add a screenshot too. We see which page you were on, so you don't need to explain where you were. When we reply, you'll get an email and a dot on the tab, and you can see everything you've sent under <strong>Your feedback</strong>.</p>
    </div>
    <div class="bf-foot"><button class="bf-btn no" data-bf-close>Got it</button><button class="bf-btn go" id="bf-now">Send feedback now</button></div>`);
  markSeen();
  document.getElementById('bf-tab')?.classList.add('bf-show');   // the real tab, above the dimmed page
  panel.querySelector('#bf-now').onclick = () => openFeedback();
}

function openFeedback() {
  markSeen();
  const quoted = lastSel.text && Date.now() - lastSel.at < 3 * 60000 ? lastSel.text : '';
  let type = quoted ? 'wording' : amAdmin ? 'enhancement' : '';
  let shot = '';
  const panel = openPanel(`<div class="bf-head"><div style="flex:1"><span class="bf-badge">${amAdmin ? 'Your notes and feedback' : 'Beta tester feedback'}</span><h2 id="bf-title">${amAdmin ? 'What needs doing?' : 'What have you spotted?'}</h2></div>${amAdmin ? '' : `<button type="button" class="bf-mine" id="bf-mine">Your feedback${newReply ? '<b>New reply</b>' : ''}</button>`}<button class="bf-close" aria-label="Close">×</button></div>
    <div class="bf-body">
      <div class="bf-types" role="group" aria-label="Type of feedback">${TYPES.filter(([, , , who]) => !who || amAdmin).map(([k, i, t]) => `<button type="button" data-type="${k}" aria-pressed="${k === type}">${i} ${t}</button>`).join('')}</div>
      <div id="bf-q-wrap"${quoted ? '' : ' hidden'}><label class="bf-label">About this wording</label><div class="bf-quote"><q id="bf-q">${esc(quoted)}</q><button type="button" id="bf-q-x" aria-label="Remove">×</button></div></div>
      <label class="bf-label" for="bf-msg">Tell us more</label>
      <textarea id="bf-msg" maxlength="2000" placeholder="${quoted ? 'What would read better?' : 'What happened, or what would make it better?'}"></textarea>
      <label class="bf-label">Screenshot (optional)</label>
      <div class="bf-shot"><label class="bf-file">📎 Add a screenshot<input type="file" id="bf-file" accept="image/*" hidden></label><span id="bf-shot-prev"></span></div>
      <div class="bf-tip">${quoted ? "We've added the words you highlighted." : 'Tip: to comment on some wording, close this, highlight the words, then tap Beta feedback again.'} We'll see which page you're on (${esc(pageName())}) and your device.</div>
      <div class="bf-err" id="bf-err" hidden></div>
    </div>
    <div class="bf-foot"><a href="#" id="bf-how" style="margin-right:auto;font-size:.85rem;color:#5d7c89;">How does this work?</a><button class="bf-btn no" data-bf-close>Cancel</button><button class="bf-btn go" id="bf-send">Send</button></div>`);

  panel.querySelector('#bf-how').onclick = e => { e.preventDefault(); showIntro(meCache, true); };
  panel.querySelector('#bf-mine')?.addEventListener('click', openMine);
  panel.querySelectorAll('[data-type]').forEach(b => b.onclick = () => {
    type = b.dataset.type;
    panel.querySelectorAll('[data-type]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });
  panel.querySelector('#bf-q-x').onclick = () => { panel.querySelector('#bf-q-wrap').hidden = true; panel.querySelector('#bf-q').textContent = ''; };
  panel.querySelector('#bf-file').onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    const prev = panel.querySelector('#bf-shot-prev');
    prev.textContent = 'Getting it ready…';
    try { shot = await shrink(f); prev.innerHTML = `<img src="${shot}" alt="Your screenshot"> <button type="button" class="bf-btn no" id="bf-shot-x" style="padding:6px 12px">Remove</button>`;
      prev.querySelector('#bf-shot-x').onclick = () => { shot = ''; prev.textContent = ''; panel.querySelector('#bf-file').value = ''; }; }
    catch (err) { shot = ''; prev.textContent = "That picture couldn't be added. Try another."; }
  };
  setTimeout(() => panel.querySelector('#bf-msg').focus(), 250);

  panel.querySelector('#bf-send').onclick = async () => {
    const btn = panel.querySelector('#bf-send'), err = panel.querySelector('#bf-err');
    const message = panel.querySelector('#bf-msg').value.trim();
    const wording = panel.querySelector('#bf-q').textContent.trim();
    err.hidden = true;
    if (!type) { err.textContent = 'Please pick what kind of feedback it is.'; err.hidden = false; return; }
    if (message.length < 3 && !wording && !shot) { err.textContent = 'Please tell us a little first.'; err.hidden = false; panel.querySelector('#bf-msg').focus(); return; }
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const { workerAction } = await import(`./ai.js?v=${VERSION}`);
      await workerAction('betaFeedback', { type, message, wording, shot, ctx: context() });
      lastSel = { text: '', at: 0 };
      panel.querySelector('.bf-body').innerHTML = `<div class="bf-done"><img src="assets/images/brand/mascot/limpet-mail.svg?v=${VERSION}" alt="">
        <h3>${amAdmin ? 'Noted' : 'Thank you!'}</h3><p>${amAdmin ? "It's on your Feedback board in Admin." : 'Got it. Every bit of feedback helps make Lobe Limpet better.'}</p></div>`;
      panel.querySelector('.bf-foot').innerHTML = `<button class="bf-btn go" data-bf-close>Done</button>`;
      wireClose(panel);
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Send';
      err.innerHTML = `That didn't send (${esc(e?.message || 'no connection')}). Please try again, or email <a href="mailto:support@lobelimpet.com">support@lobelimpet.com</a>.`;
      err.hidden = false;
    }
  };
}

// "Your feedback": what they've sent, where it's got to, and our replies
async function openMine() {
  const panel = openPanel(`<div class="bf-head"><div style="flex:1"><span class="bf-badge">Beta tester feedback</span><h2 id="bf-title">Your feedback</h2></div><button class="bf-close" aria-label="Close">×</button></div>
    <div class="bf-body" id="bf-mine-body"><p>Loading…</p></div>
    <div class="bf-foot"><button class="bf-btn no" id="bf-back">← Send feedback</button><button class="bf-btn go" data-bf-close>Done</button></div>`);
  panel.querySelector('#bf-back').onclick = () => openFeedback();
  const body = panel.querySelector('#bf-mine-body');
  try {
    const { workerAction } = await import(`./ai.js?v=${VERSION}`);
    const { items = [] } = await workerAction('myFeedback');
    try { localStorage.setItem(REPLY_KEY, String(Date.now())); } catch (e) {}
    newReply = false; const dot = document.querySelector('#bf-tab .bf-dot'); if (dot) dot.hidden = true;
    const day = ms => ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    const typeWord = Object.fromEntries(TYPES.map(([k, i, t]) => [k, `${i} ${t}`]));
    body.innerHTML = items.length
      ? `<p style="font-size:.88rem;color:#5d7c89;">Thank you for all of these. Here's where each one has got to.</p>` + items.map(it => `<div class="bf-item">
          <div class="bf-item-top"><span>${esc(typeWord[it.type] || 'Feedback')}</span>${it.page ? `<span>· ${esc(it.page)}</span>` : ''}<span>· ${esc(day(it.at))}</span>
            <span class="bf-stage${it.stage === 'done' ? ' done' : ''}" style="margin-left:auto">${esc(STAGE_WORDS[it.stage] || 'Received')}</span></div>
          <p>${esc(it.message || '(a screenshot)')}</p>
          ${it.replies.map(r => `<div class="bf-ans"><b>Lobe Limpet replied${r.at ? ', ' + esc(day(r.at)) : ''}</b>${esc(r.text)}</div>`).join('')}
        </div>`).join('')
      : `<p>Nothing yet. When you send feedback, it shows here with any reply from us.</p>`;
  } catch (e) {
    body.innerHTML = `<p>Your feedback couldn't load just now (${esc(e.message || 'no connection')}). Please try again later.</p>`;
  }
}

function pageName() {
  return document.title.replace(/^DEV · /, '').replace(/ · Lobe Limpet$/, '') || (location.pathname.split('/').pop() || 'Home');
}
function context() {
  const ua = navigator.userAgent || '';
  const os = /iPad|Macintosh.*Mobile/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Mac OS X/.test(ua) ? 'Mac' : 'Other';
  const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const file = location.pathname.split('/').pop() || 'index.html';
  return {
    page: file + location.hash, url: location.href.slice(0, 500), title: pageName().slice(0, 160),
    device: `${os} · ${br}${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? ' (installed app)' : ''}`,
    screen: `${innerWidth}×${innerHeight}`, area: WEBSITE_PAGES.test(file) ? 'website' : 'app',
  };
}
// Make a screenshot small enough to send (JPEG, longest side 1400px)
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}
