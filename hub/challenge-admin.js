// ============================================================
// ADMIN → Content → Challenges
// Every challenge students have made, plus official ones (the Christmas
// quiz): plays, players, how many came from a shared link, shares, and
// sign-ups that came from a challenge. View the questions and scoreboard;
// Turn off a challenge (the student can't turn it back on).
// All through the Worker (challengeAdminList, challengeOff, challengeBoardFull).
// ============================================================
import { workerAction } from './ai.js?v=20261223g';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';

/* ── What challenges cost (an estimate). Challenge AI use is counted per month
   in challengeUsage (tokens in and out, writing plus the safety check together).
   Priced at the writing model's list price, so a little high (the check runs on
   the cheaper model). Keep PRICES in step with admin.html. ─────────────────── */
const PRICES = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-4-5': [3, 15] }; // US$ per million [in, out]
const USD_TO_GBP = 0.78;          // rough exchange rate
const gbp = v => v < 0.01 ? 'under 1p' : v < 1 ? `${Math.round(v * 100)}p` : `£${v.toFixed(2)}`;
const monthName = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); };
function costHtml(d) {
  const months = Array.isArray(d.usageMonths) ? d.usageMonths.slice() : (d.usage ? [{ month: d.thisMonth || '', ...d.usage }] : []);
  if (!months.length) return '';
  const [pin, pout] = PRICES[d.models?.write] || PRICES['claude-sonnet-5-5'];
  const cost = m => ((m.input || 0) * pin + (m.output || 0) * pout) / 1e6 * USD_TO_GBP;
  const now = new Date();
  const thisKey = d.thisMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [ty, tm] = thisKey.split('-').map(Number);
  const lastKey = tm === 1 ? `${ty - 1}-12` : `${ty}-${String(tm - 1).padStart(2, '0')}`;
  const pick = k => months.find(m => m.month === k) || { month: k, made: 0, input: 0, output: 0 };
  const cur = pick(thisKey), prev = pick(lastKey);
  const all = months.reduce((a, m) => ({ made: a.made + (m.made || 0), input: a.input + (m.input || 0), output: a.output + (m.output || 0) }), { made: 0, input: 0, output: 0 });
  const first = months.map(m => m.month).sort()[0];
  const daysIn = new Date(ty, tm, 0).getDate(), dayNow = Math.max(1, now.getDate());
  const pace = cost(cur) / dayNow * daysIn;
  const each = all.made ? cost(all) / all.made : 0;
  const card = (l, n, sub) => `<div class="card" style="padding:12px 16px;min-width:150px"><div style="font-size:0.78rem;color:var(--color-text-muted)">${l}</div><div style="font-size:1.5rem;font-weight:800">${n}</div><div style="font-size:0.75rem;color:var(--color-text-muted)">${sub}</div></div>`;
  return `<div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--color-text-muted);margin:0 0 8px">AI cost of making challenges (estimate)</div>
    <div class="stat-row" style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:8px">
      ${card('So far this month', gbp(cost(cur)), `${cur.made} made in ${monthName(thisKey).split(' ')[0]} · ${((cur.input + cur.output) / 1000).toFixed(0)}k tokens`)}
      ${card('This month at this pace', `~${gbp(pace)}`, `${dayNow} of ${daysIn} days so far`)}
      ${card('Last month', gbp(cost(prev)), `${prev.made} made in ${monthName(lastKey).split(' ')[0]}`)}
      ${card('All time', gbp(cost(all)), `${all.made} made since ${monthName(first)}${each ? ` · about ${gbp(each)} each` : ''}`)}
    </div>
    <p style="color:var(--color-text-muted);font-size:0.8rem;margin:0 0 6px">Kept apart from students' own AI allowance. Priced at list prices with £1 = $${(1 / USD_TO_GBP).toFixed(2)}; a little high, as the safety check uses a cheaper model. Your Claude Console shows the exact spend for everything.</p>`;
}

export async function loadChallengeAdmin(box, { showToast }) {
  box.innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>`;
  let d;
  try { d = await workerAction('challengeAdminList'); }
  catch (e) { box.innerHTML = `<div class="empty-state"><p>Could not load challenges: ${esc(e.message)}. (Has the updated Worker been deployed?)</p></div>`; return; }
  const list = d.list || [];
  const made = list.filter(c => c.kind === 'student'), live = made.filter(c => c.status === 'live');
  const sum = k => list.reduce((a, c) => a + (c[k] || 0), 0);
  const players = sum('players'), linkPlayers = sum('linkPlayers'), shares = sum('shares');
  const creator = c => c.kind === 'official' ? 'Lobe Limpet' : (c.by || 'a student');
  const statusOf = c => c.held && c.adminOff ? 'reported' : c.kind === 'official' ? 'official' : c.adminOff ? 'off' : c.status !== 'live' ? 'draft' : c.active ? 'live' : 'stopped';
  const st = box._chState || (box._chState = { q: '', sort: 'new', show: 'all' });
  box.innerHTML = `<div class="stat-row" style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-md)">
      ${[['Challenges made', made.length, `${live.length} published`], ['Players', players, `${linkPlayers} from a shared link`], ['Plays', sum('plays'), 'including replays'],
        ['Shares', shares, shares ? `${(linkPlayers / shares).toFixed(1)} new players per share` : 'none yet'], ['Sign-ups', d.joined || 0, d.funnel ? `${d.funnel.revisedWeek1} revised in week 1 · ${d.funnel.withParent} with a parent · ${d.funnel.plus} on Plus` : 'from a challenge']]
        .map(([l, n, s]) => `<div class="card" style="padding:12px 16px;min-width:150px"><div style="font-size:0.78rem;color:var(--color-text-muted)">${l}</div><div style="font-size:1.5rem;font-weight:800">${n}</div><div style="font-size:0.75rem;color:var(--color-text-muted)">${s}</div></div>`).join('')}
    </div>
    ${costHtml(d)}
    <p style="color:var(--color-text-muted);font-size:0.85rem;margin:0 0 var(--space-md)">New players per share above about 0.3 means it's spreading on its own. Students make up to 5 a day and 40 a month (settings/aiLimits challengesDay / challengesMonth; 0 pauses making).</p>
    ${!list.length ? '<div class="empty-state"><p>No challenges yet.</p></div>' : `
    <div class="ch-tools">
      <label class="ch-search"><i data-icon="search"></i><input type="search" id="ch-q" placeholder="Search title, code, creator or topic" value="${esc(st.q)}" aria-label="Search challenges"></label>
      <label class="ch-sel">Show <select id="ch-show">${[['all', 'All'], ['live', 'Live'], ['draft', 'Draft'], ['reported', 'Reported or paused'], ['off', 'Turned off or stopped'], ['official', 'Official']].map(([v, l]) => `<option value="${v}"${st.show === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="ch-sel">Sort <select id="ch-sort">${[['new', 'Newest first'], ['old', 'Oldest first'], ['az', 'Title A–Z'], ['by', 'Creator A–Z'], ['played', 'Last played'], ['players', 'Most players']].map(([v, l]) => `<option value="${v}"${st.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <span class="ch-count" id="ch-count"></span>
    </div>
    <div id="ch-list"></div>`}
    <style>
      .ch-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 0 0 var(--space-md); }
      .ch-search { flex: 1 1 260px; display: flex; align-items: center; gap: 8px; border: 1px solid var(--color-border); border-radius: 999px; padding: 0 14px; background: var(--color-surface); }
      .ch-search svg { width: 16px; height: 16px; color: var(--color-text-muted); flex: none; }
      .ch-search input { border: 0; background: none; padding: 9px 0; flex: 1; min-width: 0; font: inherit; color: var(--color-text); outline: none; }
      .ch-search:focus-within { border-color: var(--color-primary); }
      .ch-sel { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; color: var(--color-text-muted); }
      .ch-sel select { padding: 7px 10px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); font: inherit; color: var(--color-text); }
      .ch-count { font-size: 0.82rem; color: var(--color-text-muted); margin-left: auto; }
      #ch-list .lib-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: start; }
      #ch-list .lib-row > span:first-child { min-width: 0; }
      #ch-list .lib-actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
      #ch-list .ch-dates { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 0.8rem; color: var(--color-text-muted); margin: 4px 0 2px; }
      #ch-list .ch-dates b { color: var(--color-text); font-weight: 600; }
      @media (max-width: 760px) { #ch-list .lib-row { grid-template-columns: 1fr; } #ch-list .lib-actions { justify-content: flex-start; } }
    </style>`;
  const dateLong = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const timeOf = t => t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const rowHtml = c => `<div class="lib-row" data-code="${esc(c.code)}">
      <span><strong>${esc(c.title || c.code)}</strong> <code>${esc(c.code)}</code>
        ${c.held && c.adminOff ? '<span class="lib-status bad">Paused after reports</span>' : ''}${!c.held && c.reports ? `<span class="lib-status wait">${c.reports} report${c.reports === 1 ? '' : 's'}</span>` : ''}
        ${c.kind === 'official' ? '<span class="lib-status ok">Official</span>' : c.held && c.adminOff ? '' : c.adminOff ? '<span class="lib-status bad">Turned off by admin</span>' : c.status !== 'live' ? '<span class="lib-status wait">Draft</span>' : c.active ? '<span class="lib-status ok">Live</span>' : '<span class="lib-status wait">Stopped by the student</span>'}
        <span class="ch-dates"><span>Created <b>${c.createdAt ? dateLong(c.createdAt) : 'unknown'}</b></span><span>Last played <b>${c.lastPlayAt ? `${dateLong(c.lastPlayAt)}, ${timeOf(c.lastPlayAt)}` : 'not yet'}</b></span></span>
        <small>${c.kind === 'official' ? 'Official quiz' : `By ${esc(c.by || 'a student')} · topic "${esc(c.topic)}" · ${c.of} questions${c.dropped ? ` (${c.dropped} dropped by the check)` : ''}`}
          · ${c.players} players (${c.linkPlayers} from links) · ${c.plays} plays · ${c.shares} shares · ${c.signups} sign-ups</small></span>
      <span class="lib-actions">
        ${c.kind !== 'official' ? `<button class="btn btn-secondary btn-sm" data-a="qs">Questions</button>` : ''}
        <button class="btn btn-secondary btn-sm" data-a="board">Scoreboard</button>
        <button class="btn btn-secondary btn-sm" data-a="who">Who shared</button>
        ${c.reports ? `<button class="btn btn-secondary btn-sm" data-a="reports">Reports (${c.reports})</button>` : ''}
        ${c.kind !== 'official' ? (c.adminOff ? `<button class="btn btn-secondary btn-sm" data-a="on">Allow again</button>` : `<button class="btn btn-secondary btn-sm" data-a="off">Turn off</button>`) : ''}
      </span></div><div class="ch-more" data-for="${esc(c.code)}" style="margin:0 0 12px 12px"></div>`;
  const byText = (a, b) => a.localeCompare(b, 'en-GB', { sensitivity: 'base', numeric: true });
  const SORTS = {
    new: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    old: (a, b) => (a.createdAt || 0) - (b.createdAt || 0),
    az: (a, b) => byText(a.title || a.code, b.title || b.code),
    by: (a, b) => byText(creator(a), creator(b)) || (b.createdAt || 0) - (a.createdAt || 0),
    played: (a, b) => (b.lastPlayAt || 0) - (a.lastPlayAt || 0) || (b.createdAt || 0) - (a.createdAt || 0),
    players: (a, b) => (b.players || 0) - (a.players || 0) || (b.createdAt || 0) - (a.createdAt || 0),
  };
  const SHOW = { all: () => true, live: c => statusOf(c) === 'live', draft: c => statusOf(c) === 'draft', reported: c => statusOf(c) === 'reported' || c.reports > 0, off: c => ['off', 'stopped'].includes(statusOf(c)), official: c => c.kind === 'official' };
  const draw = () => {
    const holder = box.querySelector('#ch-list');
    if (!holder) return;
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = list.filter(SHOW[st.show] || SHOW.all)
      .filter(c => { const hay = [c.title, c.code, creator(c), c.topic].join(' ').toLowerCase(); return words.every(w => hay.includes(w)); })
      .sort(SORTS[st.sort] || SORTS.new);
    holder.innerHTML = rows.length ? rows.map(rowHtml).join('') : '<div class="empty-state"><p>No challenges match.</p></div>';
    box.querySelector('#ch-count').textContent = rows.length === list.length ? `${list.length} challenge${list.length === 1 ? '' : 's'}` : `Showing ${rows.length} of ${list.length}`;
  };
  if (list.length) {
    box.querySelector('#ch-q').addEventListener('input', e => { st.q = e.target.value; draw(); });
    box.querySelector('#ch-sort').addEventListener('change', e => { st.sort = e.target.value; draw(); });
    box.querySelector('#ch-show').addEventListener('change', e => { st.show = e.target.value; draw(); });
    draw();
  }
  if (box._chClick) box.removeEventListener('click', box._chClick);
  box._chClick = async e => {
    const b = e.target.closest('.lib-row [data-a]');
    if (!b || !box.contains(b)) return;
    const code = b.closest('.lib-row').dataset.code, c = list.find(x => x.code === code), more = box.querySelector(`.ch-more[data-for="${code}"]`);
    if (b.dataset.a === 'qs') {
      more.innerHTML = more.dataset.v === 'qs' ? '' : `<ol style="font-size:0.88rem">${(c.questions || []).map(q => `<li>${esc(q.q)}<br><small>${q.opts.map((o, k) => k === q.a ? `<b>✓ ${esc(o)}</b>` : esc(o)).join(' · ')}</small></li>`).join('')}</ol>`;
      more.dataset.v = more.dataset.v === 'qs' ? '' : 'qs'; return;
    }
    if (b.dataset.a === 'board') {
      if (more.dataset.v === 'board') { more.innerHTML = ''; more.dataset.v = ''; return; }
      more.innerHTML = 'Loading…'; more.dataset.v = 'board';
      try {
        const r = await workerAction('challengeBoardFull', { code });
        more.innerHTML = !r.rows.length ? '<p>No plays yet.</p>' : `<table style="font-size:0.85rem;border-collapse:collapse">${r.rows.slice(0, 200).map((x, k) => `<tr style="${x.hidden ? 'opacity:.5' : ''}"><td style="padding:2px 8px">${k + 1}</td><td style="padding:2px 8px">${esc(x.name || 'Player')}${x.member ? ' ✓' : ''}</td><td style="padding:2px 8px">${x.score}/${x.of}</td><td style="padding:2px 8px">${x.plays} play${x.plays === 1 ? '' : 's'}</td>
          <td><button class="btn btn-ghost btn-sm" data-d="${esc(x.device)}" data-h="${x.hidden ? 0 : 1}">${x.hidden ? 'Show' : 'Hide'}</button></td></tr>`).join('')}</table>`;
        more.querySelectorAll('[data-d]').forEach(h => h.addEventListener('click', async () => {
          try { await workerAction('challengeKick', { code, device: h.dataset.d, hidden: h.dataset.h === '1' }); h.closest('tr').style.opacity = h.dataset.h === '1' ? '.5' : '1'; h.textContent = h.dataset.h === '1' ? 'Show' : 'Hide'; h.dataset.h = h.dataset.h === '1' ? '0' : '1'; }
          catch (e) { showToast(e.message, 'error'); }
        }));
      } catch (e) { more.innerHTML = esc(e.message); }
      return;
    }
    if (b.dataset.a === 'reports') {
      if (more.dataset.v === 'reports') { more.innerHTML = ''; more.dataset.v = ''; return; }
      more.innerHTML = 'Loading…'; more.dataset.v = 'reports';
      const WHY = { rude: 'Rude or offensive', unkind: 'About a real person or unkind', wrong: 'Wrong answers', picture: 'Wrong or misleading picture', other: 'Something else' };
      try {
        const r = await workerAction('challengeReports', { code });
        more.innerHTML = `<ul style="font-size:0.85rem;margin:0">${r.rows.map(x => `<li>${esc(WHY[x.why] || x.why)} · ${when(x.at)}</li>`).join('')}</ul>
          <p style="font-size:0.8rem;color:var(--color-text-muted)">Three reports from different people pause a challenge. Check the questions, then Turn off, or Allow again if it's fine.</p>`;
      } catch (e) { more.innerHTML = esc(e.message); }
      return;
    }
    if (b.dataset.a === 'who') {
      if (more.dataset.v === 'who') { more.innerHTML = ''; more.dataset.v = ''; return; }
      more.innerHTML = 'Loading…'; more.dataset.v = 'who';
      try {
        const r = await workerAction('challengeSharers', { code });
        const people = p => p.map(x => `${esc(x.name)}${x.member ? ' ✓' : ''} <span style="color:var(--color-text-muted)">${x.score}/${x.of}</span>`).join(', ');
        more.innerHTML = (!r.list.length ? '<p style="font-size:0.85rem">No one has passed a link on yet.</p>' : `<table style="font-size:0.85rem;border-collapse:collapse">
          <tr style="color:var(--color-text-muted);text-align:left"><th style="padding:2px 8px">Shared by</th><th style="padding:2px 8px">Shares</th><th style="padding:2px 8px">Played from their link</th><th style="padding:2px 8px">Sign-ups</th></tr>
          ${r.list.map(x => `<tr style="vertical-align:top"><td style="padding:4px 8px"><strong>${esc(x.name)}</strong>${x.maker ? ' (maker)' : x.member ? ' ✓' : ''}</td><td style="padding:4px 8px">${x.shares}</td>
            <td style="padding:4px 8px">${x.players.length}${x.players.length ? `<br><small>${people(x.players)}</small>` : ''}${x.earlier ? '<br><small style="color:var(--color-text-muted)">Includes earlier players from the group scoreboard they started</small>' : ''}</td><td style="padding:4px 8px">${x.signups}</td></tr>`).join('')}</table>`)
          + `<p style="font-size:0.8rem;color:var(--color-text-muted);margin-top:6px">${r.untagged} of ${r.total} players have no sharer: they opened it without a tagged link, or played before 18 Dec when links weren't tagged. ✓ = signed-in student. We can't see who a link was sent to, only who played from it.</p>`;
      } catch (e) { more.innerHTML = esc(e.message) + ' (Has the updated Worker been deployed?)'; }
      return;
    }
    const off = b.dataset.a === 'off';
    if (off && !confirm(`Turn off "${c.title}"? The link stops working, and ${c.by || 'the student'} can't turn it back on.`)) return;
    try { await workerAction('challengeOff', { code, off }); showToast(off ? 'Challenge turned off' : 'Challenge allowed again', 'success'); loadChallengeAdmin(box, { showToast }); }
    catch (e) { showToast(e.message, 'error'); }
  };
  box.addEventListener('click', box._chClick);
}
