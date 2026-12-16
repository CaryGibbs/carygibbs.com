// ============================================================
// LOBE LIMPET: "Got a code?" box (Dec 2026)
// One small box for signed-in people to type a code they've been sent:
//   challenge code (6 letters/numbers, e.g. K7M2QP) → play.html?c=CODE
//   pack code (PK-XXXXX) → My packs, which opens "Add a shared pack"
//   XMAS / XMAS26 → the Christmas quiz; PQ- (printed quiz) → Log paper results
// Used on the parent Home (parent.html), the student Home strip (hub.html)
// and the Challenge page (challenge.js). play.html has its own box for
// people who aren't signed in.
// ============================================================
const CHALLENGE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

// Work out where a typed code goes. Returns { href } or { err }.
export function routeCode(raw, { packHref = 'admin.html?mine=parent' } = {}) {
  const c = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!c) return { err: 'Type the code you were sent.' };
  if (c === 'XMAS' || c === 'XMAS26') return { href: 'christmas-quiz.html' };
  if (/^PK[A-Z0-9]{5}$/.test(c)) return { href: `${packHref}${packHref.includes('?') ? '&' : '?'}code=PK-${c.slice(2)}` };
  if (/^PQ[A-Z0-9]{5}$/.test(c)) return { href: 'paper-results.html' };   // a printed quiz: log its marks
  if (/^FR[A-Z0-9]{5}$/.test(c)) return { err: 'That’s a friend code. Students add friends from the Friends tab on their Home.' };
  if (CHALLENGE_RE.test(c)) return { href: 'play.html?c=' + c };
  if (c.length === 6) return { err: 'That code has a character that codes never use (O, I, 0 or 1). Check it and try again.' };
  return { err: 'Challenge codes are 6 letters and numbers, like K7M2QP.' };
}

// Draw the box into `el`. look: 'app' (ui.css buttons) or 'play' (play.css).
export function mountCodeBox(el, { look = 'app', title = 'Got a code?', sub = 'Type a challenge or pack code to play it or add it.', packHref, autofocus = false } = {}) {
  if (!el) return;
  const id = 'cb' + Math.random().toString(36).slice(2, 7);
  const play = look === 'play';
  el.innerHTML = play
    ? `<div class="p-card"><p class="p-kicker">${title}</p>
        <form class="p-row" id="${id}-f" style="margin:0">
          <input class="p-input" id="${id}" maxlength="9" placeholder="e.g. K7M2QP" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code" style="flex:2 1 150px;text-transform:uppercase;letter-spacing:2px">
          <button type="submit" class="p-btn p-btn-main">Play</button></form>
        <p class="p-err" id="${id}-e" role="alert"></p></div>`
    : `<div class="code-box">
        <div class="code-box-text"><strong>⚡ ${title}</strong><span>${sub}</span></div>
        <form class="code-box-form" id="${id}-f">
          <input id="${id}" maxlength="9" placeholder="e.g. K7M2QP" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code">
          <button type="submit" class="btn btn-primary">Go</button></form>
        <p class="code-box-err" id="${id}-e" role="alert"></p></div>`;
  if (!play && !document.getElementById('code-box-css')) {
    const s = document.createElement('style'); s.id = 'code-box-css';
    s.textContent = `.code-box{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;background:var(--color-surface,#fff);border:1px solid var(--color-border,#e2e8f0);border-radius:var(--radius-card,14px);padding:14px 16px;margin:0 0 16px}
.code-box-text{flex:1 1 220px;display:flex;flex-direction:column;gap:2px}.code-box-text span{font-size:.85rem;color:var(--color-text-muted,#64748b)}
.code-box-form{display:flex;gap:8px;flex:1 1 240px;margin:0}
.code-box-form input{flex:1;min-width:0;padding:9px 12px;border:1px solid var(--color-border,#cbd5e1);border-radius:10px;font:inherit;text-transform:uppercase;letter-spacing:2px;background:var(--color-bg,#fff);color:inherit}
.code-box-err{flex-basis:100%;margin:0;font-size:.85rem;color:var(--color-danger,#c2410c)}.code-box-err:empty{display:none}`;
    document.head.appendChild(s);
  }
  const box = document.getElementById(id), err = document.getElementById(id + '-e');
  document.getElementById(id + '-f').addEventListener('submit', e => {
    e.preventDefault();
    const r = routeCode(box.value, { packHref });
    if (r.err) { err.textContent = r.err; box.focus(); return; }
    location.href = r.href;
  });
  box.addEventListener('input', () => { err.textContent = ''; });
  if (autofocus) box.focus();
}
