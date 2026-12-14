// ============================================================
// LOBE LIMPET: a challenge score waiting from before sign-up
// play.js keeps { code, title, device, score, of, make } in ll_challenge
// when someone taps "Save my score · Sign up free". Once they're signed in
// and on Home, this puts their name on that score (Worker challengeClaim,
// which also counts the sign-up for Admin → Challenges) and says so.
// ============================================================
import { workerAction } from './ai.js?v=20261214x';

export async function claimChallenge(toast) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('ll_challenge') || 'null'); } catch (e) {}
  if (!s) return;
  try { localStorage.removeItem('ll_challenge'); } catch (e) {}
  if (Date.now() - (s.at || 0) > 14 * 86400000) return;
  if (s.code && s.device) {
    try {
      const d = await workerAction('challengeClaim', { code: s.code, device: s.device });
      if (d.score != null) toast(`Your ${d.score}/${d.of} on "${d.title || s.title}" is on the scoreboard with your name. Ready to make your own? Tap ⚡ Challenge.`, 'success');
      return;
    } catch (e) { console.warn('Challenge claim', e.message); }
  }
  if (s.make) toast('Welcome! Tap ⚡ Challenge at the top to make your first challenge.', 'success');
}
