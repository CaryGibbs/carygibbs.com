// ============================================================
// LOBE LIMPET: picture rounds page (pictures.html, Dec 2026)
// Free to play, no account. Questions are made by code from the picture sets
// (rounds.js), so every answer is right and there's always another round.
//   Daily Dip: 5 mixed pictures, the same for everyone today (seeded by the date)
//   A round:   10 questions, then "Next round" (no repeats this visit)
//   Streak:    keep going until you get one wrong
// Best scores stay in this browser only. Nothing is sent anywhere.
// RULE (Cary, 16 Dec 2026): like challenges, these never count as revision.
// ============================================================
import { SETS, readySets, playable, makeRound, makeQuestion, rngFrom } from './rounds.js?v=20261220j';
import { picHtml, picSrc } from './pics.js?v=20261220j';
import { applyTheme } from './play-themes.js?v=20261220j';

const app = document.getElementById('pics');
const P = new URLSearchParams(location.search);
const LIVE = /(^|\.)lobelimpet\.com$/.test(location.hostname);
const SITE = LIVE ? 'https://lobelimpet.com/' : location.origin + location.pathname.replace(/[^/]*$/, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cleanName = s => String(s || '').normalize('NFKC').replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
const store = {
  get(k, d = null) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const likelyIn = (() => { try { return !!localStorage.getItem('ll_home'); } catch (e) { return false; } })();
// KS2 students (the playful look, saved by hub.html) also see Telling the time and Fractions
const young = (() => { try { return localStorage.getItem('ll_look') === 'play'; } catch (e) { return false; } })();
const homeUrl = (() => { try { return localStorage.getItem('ll_home') || 'login.html'; } catch (e) { return 'login.html'; } })();
const RUDE = /fuck|shit|cunt|twat|wank|bitch|dick|cock|puss|slut|whore|nigg|fag|retard|rape|porn|sex|nazi|penis|vagina|tits|piss|prick|nonce|pedo|paedo/i;
const LEVELS = { easy: 'Easy', mixed: 'Mixed', hard: 'Hard' };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });   // YYYY-MM-DD, London time
const todayText = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
function toast(msg) { const t = document.createElement('div'); t.className = 'p-toast'; t.textContent = msg; t.setAttribute('role', 'status'); document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

// Signed in on this browser: the logo and "My home" go back into the app
if (likelyIn) {
  const mark = document.querySelector('.p-mark'); if (mark) mark.href = homeUrl;
  const a = document.createElement('a'); a.className = 'p-top-link'; a.href = homeUrl; a.textContent = '← My home';
  document.querySelector('.p-top')?.appendChild(a);
}

// A dare from someone's link: ?set=flags&mode=round&level=easy&from=Abi&s=8
const dare = (() => {
  const from = cleanName(P.get('from')), s = parseInt(P.get('s'), 10);
  const d = { set: playable(P.get('set')) ? P.get('set') : '', mode: P.get('mode') === 'streak' ? 'streak' : 'round',
    level: LEVELS[P.get('level')] ? P.get('level') : 'mixed', from: RUDE.test(from) ? '' : from, s: Number.isFinite(s) && s >= 0 && s <= 999 ? s : null };
  if (P.get('from') || P.get('s')) { const u = new URL(location.href); u.searchParams.delete('from'); u.searchParams.delete('s'); history.replaceState(null, '', u.pathname + u.search); }
  return d;
})();

let level = store.get('ll_pics_level', 'mixed');
if (!LEVELS[level]) level = 'mixed';
if (P.get('level') && LEVELS[P.get('level')]) level = P.get('level');
// One visit's state
let S = null;   // { set, mode, qs, i, marks, round, used, rng }
const usedBySet = {};

// ── The menu ────────────────────────────────────────────────
function menu() {
  applyTheme('quiz');
  history.replaceState(null, '', location.pathname);
  const dip = store.get('ll_dip_' + today);
  const best = id => { const r = store.get(`ll_pics_best_${id}_${level}`), k = store.get(`ll_pics_streak_${id}_${level}`);
    return [r != null ? `Best ${r}/10` : '', k ? `Streak ${k}` : ''].filter(Boolean).join(' · '); };
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">Picture rounds</p><h1>Flags, maps, signs and symbols</h1>
      <p class="p-muted">Free to play, as many rounds as you like. ${likelyIn ? '' : 'Play now, then keep going with a free account.'}</p></div>
    <button type="button" class="p-card p-dip" id="g-dip">
      <span class="p-dip-k">Today's Picture Dip · ${esc(todayText)}</span>
      <b>${dip ? `You scored ${dip.score}/5 today` : '5 quick picture questions, the same for everyone today'}</b>
      <span class="p-small">${dip ? 'See your result and share it. A new Dip tomorrow.' : 'How many can you get? Then send it to your group chat.'}</span></button>
    <div class="p-seg" role="group" aria-label="How hard" style="margin:4px 0 12px">${Object.entries(LEVELS).map(([k, v]) => `<button type="button" data-l="${k}" class="${k === level ? 'on' : ''}">${v}</button>`).join('')}</div>
    <div class="p-sets">${readySets({ young }).map(id => `<button type="button" class="p-set" data-set="${id}">
        <span class="p-set-ic" aria-hidden="true">${SETS[id].icon}</span><b>${esc(SETS[id].title)}</b><span class="p-small">${esc(SETS[id].blurb)}</span>
        <span class="p-set-best">${esc(best(id))}</span></button>`).join('')}</div>
    <p class="p-small" style="text-align:center;margin-top:14px">Want to quiz your friends on anything? <a href="challenge.html">Make a challenge</a></p>
    <p class="p-small" style="text-align:center">Spotted a mistake? <a href="contact.html?about=picture-rounds">Tell us</a> and we'll fix it.</p>`;
  app.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => { level = b.dataset.l; store.set('ll_pics_level', level); menu(); }));
  app.querySelectorAll('.p-set').forEach(b => b.addEventListener('click', () => chooseMode(b.dataset.set)));
  document.getElementById('g-dip').addEventListener('click', () => dip ? dipResult(dip) : startDip());
}
function chooseMode(id) {
  const set = SETS[id];
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">${esc(LEVELS[level])}</p><h1>${set.icon} ${esc(set.title)}</h1><p class="p-muted">${esc(set.blurb)}</p></div>
    <button type="button" class="p-btn p-btn-main p-btn-wide" id="m-round">Play a round of 10</button>
    <button type="button" class="p-btn p-btn-alt p-btn-wide" id="m-streak" style="margin-top:10px">Streak: keep going until you miss one</button>
    <button type="button" class="p-btn p-btn-alt p-btn-wide" id="m-back" style="margin-top:10px">All picture rounds</button>`;
  document.getElementById('m-round').addEventListener('click', () => start(id, 'round'));
  document.getElementById('m-streak').addEventListener('click', () => start(id, 'streak'));
  document.getElementById('m-back').addEventListener('click', menu);
}

// ── Playing ─────────────────────────────────────────────────
function start(id, mode, round = 1) {
  applyTheme(SETS[id].theme || 'quiz');
  const used = usedBySet[`${id}_${level}`] ||= new Set();
  const rng = rngFrom(`${Date.now()}_${Math.random()}`);
  S = { set: id, mode, round, used, rng, i: 0, marks: [], qs: mode === 'round' ? makeRound(id, 10, rng, { level, used }) : [makeQuestion(id, rng, { level, used })].filter(Boolean) };
  if (!S.qs.length) { toast("Couldn't make a round. Please try again."); return menu(); }
  history.replaceState(null, '', `${location.pathname}?set=${id}&mode=${mode}&level=${level}`);
  ask();
}
function startDip() {
  applyTheme('quiz');
  const rng = rngFrom('dip_' + today);
  S = { set: 'mixed', mode: 'dip', round: 1, used: new Set(), rng, i: 0, marks: [], qs: makeRound('mixed', 5, rng, { level: 'mixed', used: new Set() }) };
  ask();
}
const bar = () => S.mode === 'streak' ? '' : `<div class="p-bar" aria-hidden="true">${S.qs.map((_, k) => `<i class="${k < S.marks.length ? (S.marks[k] ? 'ok' : 'no') : k === S.i ? 'now' : ''}"></i>`).join('')}</div>`;
function ask() {
  const q = S.qs[S.i], right = S.marks.filter(Boolean).length;
  const next = S.qs[S.i + 1]; if (next && picSrc(next.pic)) new Image().src = picSrc(next.pic);
  const head = S.mode === 'streak' ? `<span>Streak: ${right}</span>` : `<span>${S.mode === 'dip' ? 'Picture Dip' : `Round ${S.round}`} · ${S.i + 1} of ${S.qs.length}</span>`;
  app.innerHTML = `<div class="p-card">
    <div class="p-qtop">${head}<span class="p-tally"><span class="ok">✓ ${right}</span>&nbsp; <span class="no">✗ ${S.marks.length - right}</span></span></div>
    ${bar()}
    <p class="p-topic">${esc(SETS[q.set]?.title || '')}</p>
    ${picHtml(q.pic)}
    <p class="p-q">${esc(q.q)}</p>
    <div class="p-opts">${q.opts.map((o, k) => `<button type="button" class="p-opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>
    <div id="p-after" aria-live="polite"></div></div>`;
  const btns = [...app.querySelectorAll('.p-opt')];
  btns.forEach(b => b.addEventListener('click', () => {
    if (S.marks.length > S.i) return;
    const k = +b.dataset.k, ok = k === q.a;
    S.marks.push(ok);
    btns.forEach(o => { o.disabled = true; if (+o.dataset.k === q.a) o.classList.add('ok'); });
    if (!ok) b.classList.add('no');
    const r2 = S.marks.filter(Boolean).length;
    app.querySelector('.p-tally').innerHTML = `<span class="ok">✓ ${r2}</span>&nbsp; <span class="no">✗ ${S.marks.length - r2}</span>`;
    const b2 = app.querySelector('.p-bar'); if (b2) b2.outerHTML = bar();
    const over = S.mode === 'streak' ? !ok : S.i === S.qs.length - 1;
    const answer = q.opts[q.a];
    document.getElementById('p-after').innerHTML = `<p class="p-why"><strong>${ok ? 'Yes! ' : `Not quite. It's ${esc(answer)}. `}</strong>${esc(q.why || '')}</p>
      <button type="button" class="p-btn p-btn-alt p-btn-wide" id="p-next">${over ? 'See my score' : 'Next'}</button>`;
    const nx = document.getElementById('p-next'); nx.focus({ preventScroll: true });
    nx.addEventListener('click', () => {
      if (over) return finish();
      S.i++;
      if (S.mode === 'streak') { const nq = makeQuestion(S.set, S.rng, { level, used: S.used }); if (!nq) return finish(); S.qs.push(nq); }
      ask(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }));
}

// ── Results ─────────────────────────────────────────────────
const grid = () => S.marks.map(m => (m ? '✅' : '❌')).join('');
function linkFor(score) {
  const u = new URL('pictures.html', SITE);
  if (S.mode !== 'dip') { u.searchParams.set('set', S.set); u.searchParams.set('mode', S.mode); u.searchParams.set('level', level); }
  const n = cleanName(store.get('ll_nick', '')); if (n) u.searchParams.set('from', n);
  u.searchParams.set('s', score);
  return u.toString();
}
function shareRow(text, url) {
  return `<div class="p-row" style="margin-top:10px">${navigator.share ? '<button type="button" class="p-btn p-btn-alt" id="r-share">Share</button>' : ''}
    <a class="p-btn p-btn-alt" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}">WhatsApp</a>
    <button type="button" class="p-btn p-btn-alt" id="r-copy">Copy</button></div>`;
}
function wireShare(text, url) {
  document.getElementById('r-share')?.addEventListener('click', () => navigator.share({ text, url }).catch(() => {}));
  document.getElementById('r-copy')?.addEventListener('click', () => (navigator.clipboard ? navigator.clipboard.writeText(text + '\n' + url) : Promise.reject()).then(() => toast('Copied')).catch(() => window.prompt('Copy this:', url)));
}
function joinCard() {
  if (likelyIn) return `<div class="p-card p-join"><h2>Now point that brain at your real subjects</h2><p class="p-muted">Back to your revision, or make a challenge for your friends.</p>
    <div class="p-row" style="margin-top:12px"><a class="p-btn p-btn-main" href="${esc(homeUrl)}">Back to revising</a><a class="p-btn p-btn-alt" href="challenge.html">Make a challenge</a></div></div>`;
  return `<div class="p-card p-join"><h2>Like this? That's how Lobe Limpet revises</h2>
    <p class="p-muted">Short quizzes on your real subjects, from your notes or any topic, so it sticks before exams.</p>
    <ul class="p-ticks"><li>From SATs to GCSEs, A levels, and beyond</li><li>Make your own challenges for friends</li><li>Streaks, your own limpet and a weekly friends league</li></ul>
    <a class="p-btn p-btn-main p-btn-wide" href="login.html?signup=student">Sign up free</a>
    <p class="p-small" style="text-align:center;margin:10px 0 0">Takes a minute. No card. Under 13? A parent sets you up.<br>A parent? <a href="login.html?signup=parent">Set up your family</a> · Already on Lobe Limpet? <a href="login.html">Sign in</a></p></div>`;
}
function finish() {
  const score = S.marks.filter(Boolean).length, set = SETS[S.set];
  if (S.mode === 'dip') { const r = { score, grid: grid() }; store.set('ll_dip_' + today, r); return dipResult(r); }
  const key = S.mode === 'streak' ? `ll_pics_streak_${S.set}_${level}` : `ll_pics_best_${S.set}_${level}`;
  const prev = store.get(key, 0), newBest = score > prev; if (newBest) store.set(key, score);
  const beat = dare.set === S.set && dare.mode === S.mode && dare.s != null ? (score > dare.s ? `You beat ${esc(dare.from || 'your friend')}'s ${dare.s}!` : score === dare.s ? `A draw with ${esc(dare.from || 'your friend')}!` : `${esc(dare.from || 'Your friend')} got ${dare.s}. So close.`) : '';
  const text = S.mode === 'streak' ? `I got a streak of ${score} on ${set.title} (${LEVELS[level]}) on Lobe Limpet. Can you beat it?`
    : `${set.title} (${LEVELS[level]}), round ${S.round}: ${score}/10 on Lobe Limpet\n${grid()}\nCan you beat me?`;
  const url = linkFor(score);
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">${esc(set.title)} · ${esc(LEVELS[level])}</p>
      <h1>${S.mode === 'streak' ? `Streak of ${score}` : `${score}/10`}</h1>
      <p class="p-muted">${newBest && prev ? 'A new best on this browser! ' : ''}${beat}</p></div>
    ${S.mode === 'round' ? `<p class="p-grid" aria-label="${score} right out of 10">${grid()}</p>` : ''}
    <button type="button" class="p-btn p-btn-main p-btn-wide" id="r-more">${S.mode === 'streak' ? 'Go again' : `Next round (round ${S.round + 1})`}</button>
    <div class="p-row" style="margin-top:10px"><button type="button" class="p-btn p-btn-alt" id="r-other">${S.mode === 'streak' ? 'Play a round of 10' : 'Try a streak'}</button><button type="button" class="p-btn p-btn-alt" id="r-menu">Other picture rounds</button></div>
    <div class="p-card" style="margin-top:14px"><h2>Send it to your friends</h2>${shareRow(text, url)}</div>
    ${joinCard()}
    <p class="p-small" style="text-align:center">Spotted a mistake? <a href="contact.html?about=picture-rounds">Tell us</a> and we'll fix it.</p>`;
  wireShare(text, url);
  document.getElementById('r-more').addEventListener('click', () => S.mode === 'streak' ? start(S.set, 'streak') : start(S.set, 'round', S.round + 1));
  document.getElementById('r-other').addEventListener('click', () => start(S.set, S.mode === 'streak' ? 'round' : 'streak'));
  document.getElementById('r-menu').addEventListener('click', menu);
}
function dipResult(r) {
  applyTheme('quiz');
  const text = `Lobe Limpet Picture Dip, ${todayText}: ${r.score}/5\n${r.grid}`, url = linkFor(r.score);
  app.innerHTML = `<div class="p-hero"><p class="p-kicker">Today's Picture Dip · ${esc(todayText)}</p><h1>${r.score}/5</h1>
      <p class="p-muted">${dare.mode === 'round' && !dare.set && dare.s != null ? `${esc(dare.from || 'Your friend')} got ${dare.s}/5. ` : ''}A new Dip tomorrow. Same pictures for everyone, so compare in your group chat.</p></div>
    <p class="p-grid">${esc(r.grid)}</p>
    <div class="p-card"><h2>Share today's Dip</h2>${shareRow(text, url)}</div>
    <button type="button" class="p-btn p-btn-main p-btn-wide" id="r-menu">Play more picture rounds</button>
    ${joinCard()}`;
  wireShare(text, url);
  document.getElementById('r-menu').addEventListener('click', menu);
}

// Straight in from a link: ?set=flags&mode=round, or ?dip=1
if (P.get('dip') === '1' || (dare.s != null && !dare.set && P.get('s'))) { const d = store.get('ll_dip_' + today); d ? dipResult(d) : startDip(); }
else if (dare.set) {
  if (dare.s != null) {
    app.innerHTML = `<div class="p-hero"><p class="p-kicker">Picture rounds</p><h1>${esc(dare.from || 'Your friend')} ${dare.mode === 'streak' ? `got a streak of ${dare.s}` : `scored ${dare.s}/10`}</h1>
        <p class="p-muted">${SETS[dare.set].icon} ${esc(SETS[dare.set].title)} · ${esc(LEVELS[dare.level])}. Can you beat that?</p></div>
      <button type="button" class="p-btn p-btn-main p-btn-wide" id="d-go">Play</button>
      <p class="p-small" style="text-align:center;margin-top:10px">Free to play. <a href="pictures.html">See all picture rounds</a></p>`;
    level = dare.level;
    document.getElementById('d-go').addEventListener('click', () => start(dare.set, dare.mode));
  } else { level = dare.level; chooseMode(dare.set); }
} else menu();
