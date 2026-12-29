import { themeFor, applyTheme, heroArt, artImage, lookOf } from './play-themes.js?v=20261229g';
import { picHtml, picSrc, picOf } from './pics.js?v=20261229g';
import { setForTopic, SETS } from './rounds.js?v=20261229g';
// ============================================================
// LOBE LIMPET PLAY: challenges and trivia, no account needed
// (project doc claude/trivia-section.md)
//
// Two kinds:
//   - Official quizzes (the Christmas quiz): questions in the page as
//     window.TRIVIA = { code: 'XMAS26', title, questions: [{ topic, q, opts, a, why }] }.
//     Each sharer's link (?r=room) gives their group chat its own scoreboard.
//   - Student challenges: play.html?c=CODE, questions from the Worker.
// Scores go to the Worker (challengePlay), which works out the score and
// keeps the scoreboard. Players pick a nickname; signed-in students show as
// first name and initial. Nothing else about players is kept.
//
// The way into Lobe Limpet: one clear "Save my score, start revising free"
// after the result. The score waits in this browser (ll_challenge) and is
// put on their name once they've signed up (challenge-claim.js on Home).
// ============================================================
// RULE (Cary, 16 Dec 2026): challenge plays never count as revision. Nothing
// here writes sessions, study time, XP, streaks, Tide Tasks, league points or
// the weekly goal; the Worker (challengePlay) only writes challengePlays and the
// challenge's own stats. Keep it that way (weekly.js and weeklyFor in the Worker
// count sessions and study time only).
const PROXY = 'https://curly-recipe-8b84.clasp-hub-app.workers.dev';
const LIVE = /(^|\.)lobelimpet\.com$/.test(location.hostname);
const SITE = LIVE ? 'https://lobelimpet.com/' : location.origin + location.pathname.replace(/[^/]*$/, '');
const P = new URLSearchParams(location.search);
const app = document.getElementById('play');
let TH = 'quiz';   // the quiz's look (play-themes.js): fixed line art only, never pictures from users or AI
const useTheme = () => { TH = themeFor(C, official); applyTheme(TH); };
// A name in someone else's link isn't checked by the Worker, so rude ones are dropped here
const RUDE = ['fuck', 'fuk', 'shit', 'cunt', 'twat', 'wank', 'bitch', 'bastard', 'dick', 'cock', 'pussy', 'slag', 'slut', 'whore', 'nigg', 'fag', 'retard', 'spaz', 'paki', 'rape', 'porn', 'sex', 'nazi', 'hitler', 'kys', 'penis', 'vagina', 'boob', 'tits', 'arse', 'anal', 'piss', 'prick', 'bollock', 'tosser', 'knob', 'bellend', 'nonce', 'pedo', 'paedo'];
const isRude = n => { const l = String(n).toLowerCase().replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's'), flat = l.replace(/[^a-z]/g, ''), words = l.split(/[^a-z]+/).filter(Boolean);
  return RUDE.some(w => w.length >= 5 ? flat.includes(w) : words.some(x => x.startsWith(w))); };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cleanName = s => String(s || '').normalize('NFKC').replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
const store = {
  get(k, d = null) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
// This browser's id for the scoreboard (random, nothing to do with who they are)
function deviceId() {
  let d = store.get('ll_dev');
  if (!/^[a-z0-9]{16,40}$/.test(d || '')) {
    const a = 'abcdefghijklmnopqrstuvwxyz0123456789', b = crypto.getRandomValues(new Uint8Array(24));
    d = [...b].map(x => a[x % a.length]).join(''); store.set('ll_dev', d);
  }
  return d;
}
const DEVICE = deviceId();
const likelyIn = (() => { try { return !!localStorage.getItem('ll_home'); } catch (e) { return false; } })();
const homeUrl = (() => { try { return localStorage.getItem('ll_home') || 'login.html'; } catch (e) { return 'login.html'; } })();
// Opened from a friends league challenge (friends.js, ?lg=1): back to the league, where its league-only scoreboard is
const fromLeague = P.get('lg') === '1';
const leagueUrl = /hub\.html/.test(homeUrl) ? homeUrl.replace(/#.*$/, '') + '#friends' : 'hub.html#friends';

// Signed in? Only load Firebase if this browser has signed in before
let tokenP = null;
function idToken() {
  if (!likelyIn) return Promise.resolve('');
  if (!tokenP) tokenP = (async () => {
    try {
      const [{ auth }, { onAuthStateChanged }] = await Promise.all([
        import('./firebase-config.js?v=20261229g'),
        import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js'),
      ]);
      const user = await new Promise(res => { const off = onAuthStateChanged(auth, u => { off(); res(u); }); setTimeout(() => res(null), 4000); });
      return user ? await user.getIdToken() : '';
    } catch (e) { return ''; }
  })();
  return tokenP;
}
let signedIn = false;
async function api(action, payload = {}, withAuth = false) {
  const h = { 'Content-Type': 'application/json' };
  if (withAuth) { const t = await idToken(); if (t) { h.Authorization = 'Bearer ' + t; signedIn = true; } }
  const r = await fetch(PROXY, { method: 'POST', headers: h, body: JSON.stringify({ action, ...payload }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw Object.assign(new Error(d.error?.message || `Something went wrong (${r.status})`), { status: r.status });
  return d;
}
function toast(msg) {
  const t = document.createElement('div'); t.className = 'p-toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

// ── What we're playing ──────────────────────────────────────
const official = window.TRIVIA || null;
let C = null;            // { code, title, by, kind, questions, friend }
const dare = { from: isRude(cleanName(P.get('from'))) ? '' : cleanName(P.get('from')), s: parseInt(P.get('s'), 10) };
const room = /^[a-z0-9]{16,40}$/.test(P.get('r') || '') ? P.get('r') : '';
const cameByLink = !!(room || P.get('from') || P.get('c'));
// Whose link brought them (by = the sharer's device, or 'm' for the maker), kept for this challenge
// so a later play still counts it. Admin → Challenges → Who shared shows it.
const linkCode = (official?.code || P.get('c') || '').toUpperCase();
const inBy = /^([a-z0-9]{16,40}|m)$/.test(P.get('by') || '') ? P.get('by') : '';
if (inBy && linkCode) store.set('ll_by_' + linkCode, inBy);
// Clean the dare (and the sharer's tag) out of the address bar, so a copied link doesn't carry someone else's score
if (P.get('from') || P.get('s') || P.get('by')) { const u = new URL(location.href); u.searchParams.delete('from'); u.searchParams.delete('s'); u.searchParams.delete('by'); history.replaceState(null, '', u.pathname + u.search); }

let i = 0, answers = [], marks = [], t0 = 0, ms = 0, posted = null, myRoom = room;

// Signed in on this browser: the logo and a "My home" button go back into the app
function homeLinks() {
  if (!likelyIn) return;
  const mark = document.querySelector('.p-mark'); if (mark) mark.href = homeUrl;
  const top = document.querySelector('.p-top');
  if (top && !document.getElementById('p-home')) {
    const a = document.createElement('a'); a.id = 'p-home'; a.className = 'p-top-link'; a.href = fromLeague ? leagueUrl : homeUrl; a.textContent = fromLeague ? '← My league' : '← My home';
    const right = top.querySelector('.p-top-link');
    if (right) { const wrap = document.createElement('span'); wrap.style.cssText = 'display:flex;gap:6px'; right.replaceWith(wrap); wrap.append(a, right); } else top.appendChild(a);
  }
}
homeLinks();

async function boot() {
  if (official) {
    C = { code: official.code, title: official.title, by: '', kind: 'official', questions: official.questions, emoji: official.emoji || '' };
    // Coming back without a link: the group scoreboard they played on last time
    if (!myRoom) myRoom = store.get('ll_room_' + C.code, '') || '';
    else store.set('ll_room_' + C.code, myRoom);
    useTheme();
    return intro();
  }
  const code = String(P.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) return landing();
  app.innerHTML = '<div class="p-spin" aria-label="Loading"></div>';
  try {
    const d = await api('challengeGet', { code }, true);
    if (!d.ok) return gone(d.reason);
    C = d.challenge;
    useTheme();
    if (C.status === 'draft') toast('Only you can see this until you publish it');
    intro();
  } catch (e) { gone('error', e.message); }
}

function gone(reason, msg) {
  app.innerHTML = `<div class="p-hero"><h1>${reason === 'off' ? 'This challenge has finished' : reason === 'error' ? "That didn't load" : "We can't find that challenge"}</h1>
    <p class="p-muted">${reason === 'error' ? esc(msg || 'Please check your connection and try again.') : 'Check the link, or make your own challenge on anything you like.'}</p></div>
    <a class="p-btn p-btn-main p-btn-wide" href="challenge.html">Make a challenge</a>
    <p style="text-align:center;margin-top:12px"><a href="christmas-quiz.html">Or play the Christmas quiz</a></p>`;
}

function landing() {
  app.innerHTML = `<div class="p-hero">
      <p class="p-kicker">Challenges</p>
      <h1>Quiz your friends on anything</h1>
      <p class="p-muted">Pick a topic, get 10 questions in seconds, and send the link to your group chat. Everyone plays the same questions and lands on one scoreboard.</p>
    </div>
    <div class="p-card"><p class="p-kicker">Got a code?</p>
      <div class="p-row"><input class="p-input" id="p-code" maxlength="8" placeholder="e.g. K7M2QP" autocomplete="off" autocapitalize="characters" style="flex:2 1 150px;text-transform:uppercase;letter-spacing:2px">
      <button type="button" class="p-btn p-btn-main" id="p-code-go">Play</button></div>
      <p class="p-err" id="p-code-err"></p></div>
    <a class="p-btn p-btn-alt p-btn-wide" href="challenge.html">Make a challenge</a>
    <div class="p-card" style="margin-top:16px"><p class="p-kicker">Play now</p>
      <a class="p-btn p-btn-alt p-btn-wide" href="christmas-quiz.html">🎄 The Christmas Quiz</a></div>`;
  const box = document.getElementById('p-code');
  const go = () => {
    const c = box.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(c)) { document.getElementById('p-code-err').textContent = 'Codes are 6 letters and numbers, like K7M2QP'; return; }
    location.href = 'play.html?c=' + c;
  };
  document.getElementById('p-code-go').addEventListener('click', go);
  box.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

const isRevision = () => C.kind === 'revision' || C.kind === 'notes';
// ── Intro ───────────────────────────────────────────────────
function intro() {
  const N = C.questions.length;
  const dareLine = dare.s >= 0 && dare.s <= N
    ? `<div class="p-dare">${dare.from ? esc(dare.from) : 'Your friend'} scored <b>${dare.s}/${N}</b>. Can you beat that?</div>` : '';
  app.innerHTML = `${dareLine}
    <div class="p-hero">
      ${heroArt(TH)}
      <p class="p-kicker">${C.kind === 'official' ? esc(official?.kicker || 'Quiz') : isRevision() ? `📚 Revision challenge${C.subject ? ' · ' + esc(C.subject) : ''}` : 'Fun challenge'}</p>
      <h1>${esc(C.title)}</h1>
      ${C.by ? `<p class="p-by">Made by ${esc(C.by)}</p>` : ''}
      <div class="p-meta"><span class="p-chip">${N} questions</span><span class="p-chip">About ${Math.max(1, Math.round(N * 15 / 60))} min</span><span class="p-chip">Free to play</span></div>
      ${homeUrl === 'login.html' ? '<p class="p-small" style="margin:-6px 0 16px">Play now, then keep your score with a free account.</p>' : ''}
    </div>
    <button type="button" class="p-btn p-btn-main p-btn-wide" id="p-go">${dareLine ? 'Take the challenge' : 'Start'}</button>
    <div id="p-lead" class="p-small" style="text-align:center;margin-top:12px"></div>
    <p style="text-align:center;margin:8px 0 0"><a href="#" id="p-see">See the scoreboard</a></p>
    ${reportLink()}`;
  document.getElementById('p-go').addEventListener('click', start);
  wireReport();
  document.getElementById('p-see').addEventListener('click', e => { e.preventDefault(); scoreboard(); });
  // Who's ahead (a nudge to play)
  api('challengeBoard', { code: C.code, device: DEVICE, room: myRoom || undefined }).then(d => {
    const b = d.board, el = document.getElementById('p-lead'); if (!el || !b?.total) return;
    const top = b.top[0];
    el.innerHTML = `🏆 ${esc(top.name)} leads with ${top.score}/${N} · ${b.total} played${b.me ? ` · your best ${b.me.score}/${N}` : ''}`;
  }).catch(() => {});
}

// The live scoreboard, without playing (to check who's ahead later)
async function scoreboard() {
  const N = C.questions.length;
  app.innerHTML = `<div class="p-hero" style="padding-bottom:0"><p class="p-kicker">${esc(C.title)}</p><h1>Scoreboard</h1></div>
    <div class="p-card"><div id="p-board"><div class="p-spin" aria-label="Loading"></div></div></div>
    <div class="p-row"><button type="button" class="p-btn p-btn-main" id="p-play">Play</button><button type="button" class="p-btn p-btn-alt" id="p-refresh">Refresh</button></div>`;
  document.getElementById('p-play').addEventListener('click', start);
  document.getElementById('p-refresh').addEventListener('click', scoreboard);
  try {
    const d = await api('challengeBoard', { code: C.code, device: DEVICE, room: myRoom || undefined });
    if (!d.board?.total) { document.getElementById('p-board').innerHTML = '<p class="p-muted" style="text-align:center;margin:0">Nobody on it yet. Be the first!</p>'; return; }
    drawBoard(d.board, N);
  } catch (e) { document.getElementById('p-board').innerHTML = `<p class="p-err">The scoreboard isn't available right now.</p>`; }
}

function start() { i = 0; answers = []; marks = []; posted = null; t0 = Date.now(); ask(); }

// ── A question ──────────────────────────────────────────────
function bar() {
  return `<div class="p-bar" aria-hidden="true">${C.questions.map((_, k) => `<i class="${k < marks.length ? (marks[k] ? 'ok' : 'no') : k === i ? 'now' : ''}"></i>`).join('')}</div>`;
}
function ask() {
  const q = C.questions[i], N = C.questions.length, right = marks.filter(Boolean).length;
  const pic = picHtml(picOf(q)), nextPic = picSrc(picOf(C.questions[i + 1]));
  if (nextPic) new Image().src = nextPic;   // ready before they tap Next (pictures: pics.js)
  app.innerHTML = `<div class="p-card">
    <div class="p-qtop"><span>${i + 1} of ${N}</span><span class="p-tally" aria-label="${right} right, ${marks.length - right} wrong"><span class="ok">✓ ${right}</span>&nbsp; <span class="no">✗ ${marks.length - right}</span></span></div>
    ${bar()}
    ${q.topic ? `<p class="p-topic">${esc(q.topic)}</p>` : ''}
    ${pic}
    <p class="p-q">${esc(q.q)}</p>
    <div class="p-opts">${q.opts.map((o, k) => `<button type="button" class="p-opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>
    <div id="p-after" aria-live="polite"></div></div>`;
  const btns = [...app.querySelectorAll('.p-opt')];
  btns.forEach(b => b.addEventListener('click', () => {
    if (answers.length > i) return;
    const k = +b.dataset.k, ok = k === q.a;
    answers.push(k); marks.push(ok);
    btns.forEach(o => { o.disabled = true; if (+o.dataset.k === q.a) o.classList.add('ok'); });
    if (!ok) b.classList.add('no');
    const r2 = marks.filter(Boolean).length;
    app.querySelector('.p-tally').innerHTML = `<span class="ok">✓ ${r2}</span>&nbsp; <span class="no">✗ ${marks.length - r2}</span>`;
    app.querySelector('.p-bar').outerHTML = bar();
    const last = i === N - 1;
    document.getElementById('p-after').innerHTML = `${q.why ? `<p class="p-why"><strong>${ok ? 'Yes! ' : 'Not quite. '}</strong>${esc(q.why)}</p>` : `<p class="p-why"><strong>${ok ? 'Yes!' : 'Not quite.'}</strong></p>`}
      <button type="button" class="p-btn p-btn-alt p-btn-wide" id="p-next">${last ? 'See my score' : 'Next'}</button>`;
    const nx = document.getElementById('p-next'); nx.focus({ preventScroll: true });
    nx.addEventListener('click', () => { i++; if (i < N) { ask(); window.scrollTo({ top: 0, behavior: 'smooth' }); } else finish(); });
  }));
}

// ── The result ──────────────────────────────────────────────
// Shared text uses ✅ / ❌ and no 🎄: WhatsApp shows newer emoji (🟩 🟥 🎄) as �,
// however the text reaches it (its link, the share sheet or a paste). The screen keeps the squares.
const gridText = (wa = false) => { if (wa) { const per = marks.length > 10 ? Math.ceil(marks.length / 2) : marks.length, rows = []; for (let k = 0; k < marks.length; k += per) rows.push(marks.slice(k, k + per).map(m => (m ? '✅' : '❌')).join('')); return rows.join('\n'); }
  return gridSquares(); };
const gridSquares = () => { const per = marks.length > 10 ? Math.ceil(marks.length / 2) : marks.length, rows = []; for (let k = 0; k < marks.length; k += per) rows.push(marks.slice(k, k + per).map(m => (m ? '🟩' : '🟥')).join('')); return rows.join('\n'); };
// Once the score is on the scoreboard, the Worker gives this round its own short link, whose preview
// picture shows the real score and squares (FB-123). Until then (no nickname yet, or the Worker
// can't be reached) the quiz's own link goes out, with the ordinary picture.
function shareUrl(name) {
  const score = marks.filter(Boolean).length;
  if (/^[A-Za-z0-9]{9}$/.test(posted?.share || '') && posted.score === score) return `${PROXY}/s/${posted.share}`;
  const u = official ? new URL(official.page || 'christmas-quiz.html', SITE) : new URL('play.html', SITE);
  if (!official) u.searchParams.set('c', C.code);
  if (official && myRoom) u.searchParams.set('r', myRoom);
  if (name) u.searchParams.set('from', name);
  u.searchParams.set('s', score);
  u.searchParams.set('by', DEVICE);
  return u.toString();
}
// WhatsApp on a computer (Mac and Windows) shows every emoji in shared text as �,
// so computers send words only; phones also get the ✅/❌ grid
const onPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const shareText = () => onPhone
  ? `${C.title}: ${marks.filter(Boolean).length}/${marks.length}\n${gridText(true)}\nCan you beat me?`
  : `I got ${marks.filter(Boolean).length}/${marks.length} on ${C.title}. Can you beat me?`;

function finish() {
  ms = Date.now() - t0;
  const N = marks.length, score = marks.filter(Boolean).length;
  const best = store.get('ll_best_' + C.code, 0); if (score > best) store.set('ll_best_' + C.code, score);
  const line = score === N ? 'Perfect score. Unbeatable?' : score >= N - 2 ? 'Brilliant. That will take some beating.' : score >= Math.ceil(N / 2) ? 'Solid. Now see who can beat you.' : 'Tough one! Send it on and see how they do.';
  const vs = dare.s >= 0 && dare.s <= N ? `<span class="p-vs">${score > dare.s ? `You beat ${esc(dare.from || 'them')}! 🏆` : score === dare.s ? `A draw with ${esc(dare.from || 'them')}` : `${esc(dare.from || 'They')} wins this time`}</span>` : '';
  const savedNick = store.get('ll_nick', '');
  app.innerHTML = `<div class="p-card p-result">
      ${heroArt(TH).replace('p-art', 'p-art p-art-sm')}
      <p class="p-kicker">${esc(C.title)}</p>
      <p class="p-score">${score}<small>/${N}</small></p>
      ${vs}
      <p class="p-line">${line}</p>
      <div class="p-grid" aria-label="${score} right out of ${N}">${gridText()}</div>
    </div>
    <div class="p-card" id="p-boardcard">
      <h2>Scoreboard</h2>
      <div id="p-post"></div>
      <div id="p-board"></div>
    </div>
    <div class="p-card">
      <h2>Send it to your group chat</h2>
      <p class="p-small">Same questions for everyone. ${official ? 'Everyone who plays from your link joins your scoreboard.' : 'Everyone lands on this scoreboard.'}</p>
      <div class="p-row" style="margin-top:12px">
        ${navigator.share ? '<button type="button" class="p-btn p-btn-main" id="p-share">Share</button>' : ''}
        <a class="p-btn p-btn-alt" id="p-wa" target="_blank" rel="noopener">WhatsApp</a>
        <button type="button" class="p-btn p-btn-alt" id="p-copy">Copy link</button>
        <button type="button" class="p-btn p-btn-alt" id="p-card">Post to your story</button>
      </div>
    </div>
    ${joinCard(score, N)}
    ${keepGoing()}
    <button type="button" class="p-btn p-btn-alt p-btn-wide" id="p-again">Play again</button>
    ${reportLink()}`;

  // Post the score: signed in, or a nickname they've used before, goes straight on
  const postBox = document.getElementById('p-post');
  const doPost = async (nick, rename = false) => {
    postBox.innerHTML = '<div class="p-spin" aria-label="Saving"></div>';
    try {
      const d = await api('challengePlay', { code: C.code, device: DEVICE, nick, answers, ms, look: TH, room: myRoom || undefined, by: store.get('ll_by_' + C.code, '') || undefined, via: cameByLink ? 'link' : 'direct', ...(rename ? { rename: true } : {}) }, true);
      posted = d; myRoom = d.room || myRoom; if (official && myRoom) store.set('ll_room_' + C.code, myRoom);
      if (nick) store.set('ll_nick', nick);
      postBox.innerHTML = '';
      drawBoard(d.board, N);
      // A shared phone, or a nickname they want to change: post again under a new one
      if (!signedIn) {
        postBox.innerHTML = `<p class="p-small" style="margin:0 0 6px">Playing as <b>${esc(nick || 'Player')}</b> · <a href="#" id="p-renick">Not you? Change nickname</a></p>`;
        document.getElementById('p-renick').addEventListener('click', e => { e.preventDefault(); askNick('', true); });
      }
      setShare();
    } catch (e) {
      if (e.status === 400 && /nickname/i.test(e.message)) return askNick(e.message, rename);
      postBox.innerHTML = `<p class="p-small">The scoreboard isn't available right now. Your score still counts for sharing.</p>`;
    }
  };
  const askNick = (err, rename = false) => {
    postBox.innerHTML = `<p class="p-small">Add a nickname to go on the scoreboard. Don't use your full name.</p>
      <div class="p-row" style="margin-top:8px"><input class="p-input" id="p-nick" maxlength="14" placeholder="Nickname" value="${esc(savedNick)}" autocomplete="nickname" style="flex:2 1 160px">
      <button type="button" class="p-btn p-btn-main" id="p-post-go">Post my score</button></div>
      <p class="p-err" id="p-nick-err">${esc(err || '')}</p>`;
    const go = () => {
      const n = cleanName(document.getElementById('p-nick').value);
      if (n.length < 2) { document.getElementById('p-nick-err').textContent = 'Pick a nickname of at least 2 letters'; return; }
      doPost(n, rename);
    };
    document.getElementById('p-post-go').addEventListener('click', go);
    document.getElementById('p-nick').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  };
  idToken().then(t => { if (t || savedNick) doPost(savedNick); else askNick(''); });

  // Sharing
  const myName = () => cleanName(posted?.board?.me?.name || store.get('ll_nick', '') || '');
  const wa = document.getElementById('p-wa');
  const setShare = () => { wa.href = 'https://wa.me/?text=' + encodeURIComponent(shareText() + '\n' + shareUrl(myName())); };
  setShare();
  const counted = () => api('challengeShare', { code: C.code, device: DEVICE }).catch(() => {});
  wa.addEventListener('click', counted);
  document.getElementById('p-share')?.addEventListener('click', () => { counted(); navigator.share({ title: C.title, text: shareText(), url: shareUrl(myName()) }).catch(() => {}); });
  document.getElementById('p-copy').addEventListener('click', () => {
    counted();
    const t = shareText() + '\n' + shareUrl(myName());
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied. Paste it in your group chat.')).catch(() => window.prompt('Copy this:', t));
  });
  document.getElementById('p-card').addEventListener('click', () => {
    counted();
    // A picture can't hold a link, so copy it now: on Instagram it goes in a link sticker
    const link = shareUrl(myName());
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => toast('Link copied. Add it to your story as a link sticker.')).catch(() => {});
    storyCard(score, N, myName());
  });
  document.getElementById('p-again').addEventListener('click', () => { start(); window.scrollTo({ top: 0 }); });
  wireJoin(score, N);
  wireReport();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function drawBoard(b, N) {
  const el = document.getElementById('p-board'); if (!el || !b) return;
  const row = r => `<li class="${r.me ? 'me' : ''}"><span class="pl">${r.place}</span><span class="nm">${esc(r.name)}${r.member ? '<span class="tick" title="On Lobe Limpet">✓</span>' : ''}${r.me ? ' <span class="p-small">(you)</span>' : ''}</span><span class="sc">${r.score}/${N}</span><span class="tm">${r.secs != null ? r.secs + 's' : ''}</span></li>`;
  const meShown = b.top.some(r => r.me);
  el.innerHTML = `<ol class="p-board">${b.top.map(row).join('')}${!meShown && b.me ? `<li style="background:none;justify-content:center;color:var(--p-muted)">…</li>${row(b.me)}` : ''}</ol>
    <p class="p-board-more">${b.total} played${official ? ' from this link' : ''} · ties go to the fastest · <a href="#" class="p-board-refresh">Refresh</a></p>`;
  el.querySelector('.p-board-refresh')?.addEventListener('click', async e => {
    e.preventDefault();
    try { const d = await api('challengeBoard', { code: C.code, device: DEVICE, room: myRoom || undefined }); drawBoard(d.board, N); } catch (x) { toast("Couldn't refresh just now"); }
  });
}

// ── Into Lobe Limpet: one clear step ────────────────────────
// Liked it? More to play. Picture rounds are made by code (free, always right); a topic with no
// picture set sends signed-in players to make round 2 themselves (no AI is spent on anonymous players)
function keepGoing() {
  if (official) return '';
  const set = setForTopic(`${C.title} ${C.topic || ''}`);
  if (set) return `<div class="p-card"><h2>Keep going</h2><p class="p-small" style="margin:0 0 10px">More ${esc(SETS[set].title.toLowerCase())}, as many rounds as you like.</p>
    <a class="p-btn p-btn-main p-btn-wide" href="pictures.html?set=${set}&mode=round">Play 10 more</a></div>`;
  if (likelyIn) return `<div class="p-card"><h2>Want another round?</h2><p class="p-small" style="margin:0 0 10px">Make round 2 on ${esc(C.topic || C.title)} and send it back to ${esc(C.by || 'them')}.</p>
    <a class="p-btn p-btn-main p-btn-wide" href="challenge.html?topic=${encodeURIComponent(C.topic || C.title)}">Make round 2</a></div>`;
  return `<div class="p-card"><h2>Want more?</h2><p class="p-small" style="margin:0 0 10px">Try the picture rounds: flags, maps, symbols and more. Free, as many as you like.</p>
    <a class="p-btn p-btn-alt p-btn-wide" href="pictures.html">Picture rounds</a></div>`;
}
function joinCard(score, N) {
  if (likelyIn && fromLeague) {
    return `<div class="p-card p-join"><h2>How did your league do?</h2>
      <p class="p-muted">Your score is on your friends league's scoreboard until Sunday night. Fancy setting the next one?</p>
      <div class="p-row" style="margin-top:12px"><a class="p-btn p-btn-main" href="${esc(leagueUrl)}">See the league scores</a><a class="p-btn p-btn-alt" href="challenge.html?league=1">Challenge the league</a></div></div>`;
  }
  if (likelyIn) {
    return `<div class="p-card p-join"><h2>Your turn to set one</h2>
      <p class="p-muted">Make a fun or revision challenge and send it to your friends, family or class.</p>
      <div class="p-row" style="margin-top:12px"><a class="p-btn p-btn-main" href="challenge.html">Make a challenge</a><a class="p-btn p-btn-alt" href="${esc(homeUrl)}">Back to revising</a></div></div>`;
  }
  return `<div class="p-card p-join">
    <h2>Save your ${score}/${N} and start revising free</h2>
    <p class="p-muted">Lobe Limpet does this for your real subjects: short quizzes from your notes or any topic, so it actually sticks before exams.</p>
    <ul class="p-ticks"><li>GCSEs, A levels and every exam after</li><li>Make your own challenges for friends</li><li>Streaks, your own limpet and a weekly friends league</li></ul>
    <button type="button" class="p-btn p-btn-main p-btn-wide" id="p-join">Save my score · Sign up free</button>
    <p class="p-small" style="text-align:center;margin:10px 0 0">Takes a minute. No card. Under 13? A parent sets you up.<br>${C.kind === 'official' ? `A parent? <a href="login.html?signup=parent" id="p-parent">Set up your family</a> · ` : ''}Already on Lobe Limpet? <a href="login.html" id="p-signin">Sign in</a></p>
  </div>`;
}
function wireJoin(score, N) {
  const stash = make => {
    store.set('ll_challenge', { code: C.code, title: C.title, device: DEVICE, score, of: N, make: !!make, at: Date.now() });
    // The challenge's maker: their friend request will be waiting after sign-up (friends.js)
    if (C.friend && /^FR-[A-HJ-NP-Z2-9]{5}$/.test(C.friend) && !store.get('ll_friend')) store.set('ll_friend', { code: C.friend, from: C.by || '', at: Date.now() });
  };
  document.getElementById('p-join')?.addEventListener('click', () => { stash(false); location.href = 'login.html?signup=student'; });
  document.getElementById('p-signin')?.addEventListener('click', () => stash(false));
}

// ── Story picture (1080 × 1350) ─────────────────────────────
// ── Report (Dec 2026): anyone playing can flag a challenge. Three reports from
// different people pause it until an admin looks (Admin → Content → Challenges).
const reportLink = () => C.kind === 'official' ? '' : `<p class="p-foot" style="margin-top:14px"><a href="#" id="p-report">Report this challenge</a></p><div id="p-report-box"></div>`;
function wireReport() {
  const a = document.getElementById('p-report'); if (!a) return;
  a.addEventListener('click', e => {
    e.preventDefault();
    if (store.get('ll_reported_' + C.code, '')) return toast("Thanks, you've already reported this one");
    const box = document.getElementById('p-report-box');
    box.innerHTML = `<div class="p-card"><h2>What's wrong?</h2><div class="p-ideas">
      ${[['rude', 'Rude or offensive'], ['unkind', 'About a real person or unkind'], ['wrong', 'Wrong answers'], ...(C.questions.some(q => picOf(q)) ? [['picture', 'Wrong or misleading picture']] : []), ['other', 'Something else']].map(([k, t]) => `<button type="button" class="p-idea" data-why="${k}">${t}</button>`).join('')}</div></div>`;
    box.querySelectorAll('[data-why]').forEach(b => b.addEventListener('click', async () => {
      box.innerHTML = '<div class="p-spin" aria-label="Sending"></div>';
      try { await api('challengeReport', { code: C.code, device: DEVICE, why: b.dataset.why }); store.set('ll_reported_' + C.code, '1'); box.innerHTML = '<p class="p-small" style="text-align:center">Thanks. We\'ll take a look.</p>'; }
      catch (x) { box.innerHTML = '<p class="p-small" style="text-align:center">That didn\'t send. Please try again in a moment.</p>'; }
    }));
  });
}

function storyCard(score, N, name) {
  const W = 1080, H = 1350;
  const L = lookOf(TH);
  const draw = art => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, L.bg); g.addColorStop(1, L.glow);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // The quiz's line art, large and faint, in two corners
    if (art) { x.globalAlpha = 0.16; x.drawImage(art, W - 330, -40, 420, 420); x.globalAlpha = 0.09; x.drawImage(art, -120, H - 420, 460, 460); x.globalAlpha = 1; }
    x.textAlign = 'center';
    x.fillStyle = L.kick; x.font = '800 40px "Plus Jakarta Sans", system-ui, sans-serif';
    x.fillText((C.kind === 'official' ? (official?.kicker || 'QUIZ') : isRevision() ? 'REVISION CHALLENGE' : 'CHALLENGE').toUpperCase(), W / 2, 170);
    x.fillStyle = '#fff'; x.font = '800 66px "Plus Jakarta Sans", system-ui, sans-serif';
    wrap(x, C.title, W / 2, 260, 900, 78);
    x.font = '800 300px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillText(String(score), W / 2 - 70, 700);
    x.fillStyle = '#a9c7cf'; x.font = '800 120px "Plus Jakarta Sans", system-ui, sans-serif'; x.textAlign = 'left'; x.fillText('/' + N, W / 2 + 60, 700); x.textAlign = 'center';
    const per = N > 10 ? Math.ceil(N / 2) : N, s = 56, gap = 14, rowW = per * s + (per - 1) * gap;
    marks.forEach((m, k) => { const row = Math.floor(k / per), col = k % per;
      x.fillStyle = m ? '#3ccf8e' : '#ff6b6b'; roundRect(x, (W - rowW) / 2 + col * (s + gap), 780 + row * (s + gap), s, s, 12); });
    x.fillStyle = '#fff'; x.font = '800 70px "Plus Jakarta Sans", system-ui, sans-serif';
    x.fillText(`Can you beat ${name || 'me'}?`, W / 2, 1050);
    // Easy to find without the link: the address to type, and the code
    x.fillStyle = L.btn; x.font = '600 56px Fredoka, system-ui, sans-serif';
    x.fillText(C.kind === 'official' ? 'lobelimpet.com/' + String(official?.page || 'christmas-quiz.html').replace(/\.html$/, '') : 'lobelimpet.com/play', W / 2, 1200);
    if (C.kind !== 'official') { x.fillStyle = '#a9c7cf'; x.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillText('Code  ' + C.code.split('').join(' '), W / 2, 1270); }
    c.toBlob(blob => {
      if (!blob) return toast("The picture couldn't be made here");
      const file = new File([blob], `lobe-limpet-${C.code}-${score}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], text: shareText() + '\n' + shareUrl(name) }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); toast('Saved. Post it, then send the link too.'); }
    }, 'image/png');
  };
  Promise.all([document.fonts?.ready || Promise.resolve(), artImage(TH, '#ffffff')]).then(([, art]) => draw(art));
}
function wrap(x, text, cx, y, maxW, lh) {
  const words = String(text).split(' '); let line = '', lines = [];
  words.forEach(w => { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
  lines.push(line); lines.slice(0, 2).forEach((l, k) => x.fillText(l, cx, y + k * lh));
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.fill(); }

boot();
