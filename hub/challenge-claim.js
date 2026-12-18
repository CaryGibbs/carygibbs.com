// ============================================================
// LOBE LIMPET: a challenge score waiting from before sign-up
// play.js keeps { code, title, device, score, of, make } in ll_challenge
// when someone taps "Save my score · Sign up free". Once they're signed in
// and on Home, this puts their name on that score (Worker challengeClaim,
// which also counts the sign-up for Admin → Challenges), then points them
// straight at real revision: a card at the top of Home whose button starts
// Today's plan (or sets up their subjects if they haven't any yet).
// ============================================================
import { workerAction } from './ai.js?v=20261218c';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function claimChallenge(toast, { onSetup = null } = {}) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('ll_challenge') || 'null'); } catch (e) {}
  if (!s) return;
  try { localStorage.removeItem('ll_challenge'); } catch (e) {}
  if (Date.now() - (s.at || 0) > 14 * 86400000) return;
  let d = null;
  if (s.code && s.device) {
    try { d = await workerAction('challengeClaim', { code: s.code, device: s.device }); } catch (e) { console.warn('Challenge claim', e.message); }
  }
  const scored = d && d.score != null;
  const box = document.getElementById('top-wrap'); if (!box) { if (scored) toast(`Your ${d.score}/${d.of} is on the scoreboard with your name.`, 'success'); return; }
  const card = document.createElement('div');
  card.className = 'card';
  card.style.cssText = 'margin-bottom:var(--space-lg);border:2px solid var(--color-primary);display:flex;gap:var(--space-md);align-items:center;flex-wrap:wrap;justify-content:space-between';
  card.innerHTML = `<div style="flex:1 1 260px">
      <div style="font-family:var(--font-heading);font-weight:800;font-size:1.05rem">${scored ? `🏆 Your ${d.score}/${d.of} on "${esc(d.title || s.title)}" is on the scoreboard` : '⚡ Welcome to Lobe Limpet'}</div>
      <div style="color:var(--color-text-muted);font-size:0.92rem;margin-top:4px">Now point that brain at your real subjects: 5 minutes of revision, the same quick quizzes, on what you'll be tested on.</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn btn-primary" data-cc="start">Start revising</button>
      <a class="btn btn-secondary" href="challenge.html">Make a challenge</a>
      <button type="button" class="btn btn-ghost" data-cc="x" aria-label="Close">✕</button>
    </div>`;
  box.prepend(card);
  card.querySelector('[data-cc="x"]').onclick = () => card.remove();
  card.querySelector('[data-cc="start"]').onclick = () => {
    // Today's plan's Start button, once Home has drawn it; no subjects yet → set them up
    const go = document.querySelector('.tp-start');
    if (go?.getAttribute('href') && go.getAttribute('href') !== '#') { location.href = go.getAttribute('href'); return; }
    if (onSetup) onSetup(); else document.querySelector('.today-plan, #first-steps')?.scrollIntoView({ behavior: 'smooth' });
  };
}
