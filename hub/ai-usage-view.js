// ============================================================
// LOBE LIMPET: Admin → Reports → AI usage
// AI use and cost against limits, per person, for any period, as charts.
//
// Data (written by the Worker, workers/ai-proxy.js):
//   aiUsage/{uid}_{YYYY-MM-DD}   per person per day, kept 90 days
//   aiUsageMonth/{uid}_{YYYY-MM} per person per month, kept ~13 months
// Periods inside the last 90 days use the daily records; longer or older
// periods use whole months (and say so).
//
// Limits: settings/aiLimits (free/plus a day, freeMonth/plusMonth a month)
// or a person's own users.aiLimit / aiLimitMonth. Admins have no limit.
// A period's allowance = for each calendar month it touches, the smaller of
// (daily limit × its days in that month) and the full monthly limit, which
// is how the Worker checks them. Plus family members also share a family
// pot each month; that isn't split per person here.
// ============================================================

import { db } from './firebase-config.js?v=20261228d';
import { PERIODS, rangeOf, addCss as addFilterCss } from './content-made.js?v=20261228d';
import {
  collection, getDocs, getDoc, doc, query, where,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// What counts towards the making limits (learning and a new family's extra don't)
const makingOf = r => Math.max(0, (r.tokens || 0) - (r.learnTokens || 0) - (r.welcomeTokens || 0));
const DAY = 86400000, MONTH_DAYS = 30.44, KEEP_DAYS = 90;
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const rolesOf = u => new Set(Array.isArray(u?.roles) && u.roles.length ? u.roles : [u?.role || 'student']);
const ownPlusNow = d => !!d && ((d.tier === 'plus' && !(Number(d.plusUntil) > 0 && Number(d.plusUntil) <= Date.now())) || d.plan === 'plus');

// What each AI request was for (the Worker counts aiUsage tasks.{task} per day)
const FEATURES = {
  generation: 'Making revision', learning: 'Learning notes', marking: 'Marking answers',
  papers: 'Test papers', hints: 'Show me how hints',
};
const featureName = k => FEATURES[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Other');

const state = { period: 'month', from: '', to: '', search: '', admins: false, show: 'tokens', pick: null, data: null, busy: false };
let H = {};   // helpers from admin.html: usageCost, fmtGbp, fmtTok, limitDefaults

export async function loadAiUsageView(el, helpers) {
  H = helpers;
  if (!el.dataset.on) { el.dataset.on = '1'; addFilterCss(); el.innerHTML = shellHtml(); wire(el); addCss(); }
  await run(el);
}

function shellHtml() {
  return `
    <div class="cm-filters">
      <label class="cm-f"><span>Period</span><select id="au-period">${PERIODS.map(([k, l]) => `<option value="${k}"${k === state.period ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="cm-f au-dates cm-off"><span>From</span><input type="date" id="au-from"></label>
      <label class="cm-f au-dates cm-off"><span>To</span><input type="date" id="au-to"></label>
      <label class="cm-f cm-search"><span>Search</span><input type="search" id="au-search" placeholder="Name or email"></label>
      <label class="cm-check"><input type="checkbox" id="au-admins"> Include admins</label>
      <div class="au-seg" role="group" aria-label="Show">
        <button type="button" data-show="tokens" class="on">Tokens</button><button type="button" data-show="cost">Cost</button>
      </div>
      <span class="cm-btns"><button class="btn btn-ghost btn-sm" id="au-refresh"><i data-icon="refresh-cw"></i> Refresh</button></span>
    </div>
    <div id="au-status" class="cm-status"></div>
    <div id="au-tiles" class="cm-tiles"></div>
    <div class="card au-card"><div class="au-card-head"><h3 id="au-time-title">Over time</h3><span id="au-time-note" class="au-note"></span></div><div id="au-time"></div></div>
    <div class="card au-card"><div class="au-card-head"><h3>By person, against their limit</h3><span class="au-note">Tap a person to see what they used AI for</span></div><div id="au-people"></div>
      <div class="au-key"><span><i class="au-sw ok"></i>Under 80%</span><span><i class="au-sw near"></i>80% or more</span><span><i class="au-sw over"></i>At or over the limit</span><span><i class="au-sw nolim"></i>No limit (admin)</span><span><i class="au-mark-key"></i>Allowance for the period</span></div>
      <p class="cm-note">Allowance for a period = for each calendar month in it, the smaller of their daily limit × the days and their full monthly limit, as the limits are checked. Limits are for making revision: learning (cheat sheets, explanations, marking) and a new family's welcome extra don't count towards them. Plus families also share a monthly family allowance, shown in the detail below. Costs are estimates from the models used. Limits are changed in Settings → Site settings → AI limits.</p>
    </div>
    <div class="card au-card"><div class="au-card-head"><h3>In detail</h3><span class="au-note" id="au-detail-note"></span></div><div id="au-detail"></div></div>`;
}

function wire(el) {
  const $ = id => el.querySelector('#' + id);
  $('au-period').onchange = () => {
    state.period = $('au-period').value;
    const custom = state.period === 'custom';
    el.querySelectorAll('.au-dates').forEach(d => d.classList.toggle('cm-off', !custom));
    if (custom) {
      const r0 = state.data && !state.data.range.all ? state.data.range : rangeOf('30');
      const iso = t => dayKey(t);
      if (!$('au-from').value) $('au-from').value = state.from = iso(r0.from);
      if (!$('au-to').value) $('au-to').value = state.to = iso(r0.to - DAY);
    }
    run(el);
  };
  $('au-from').onchange = () => { state.from = $('au-from').value; run(el); };
  $('au-to').onchange = () => { state.to = $('au-to').value; run(el); };
  let t; $('au-search').oninput = () => { clearTimeout(t); t = setTimeout(() => { state.search = $('au-search').value.trim().toLowerCase(); render(el); }, 150); };
  $('au-admins').onchange = () => { state.admins = $('au-admins').checked; render(el); };
  $('au-refresh').onclick = () => { state.data = null; run(el, true); };
  el.querySelector('.au-seg').addEventListener('click', e => {
    const b = e.target.closest('[data-show]'); if (!b) return;
    state.show = b.dataset.show; el.querySelectorAll('.au-seg button').forEach(x => x.classList.toggle('on', x === b)); render(el);
  });
  $('au-people').addEventListener('click', e => {
    if (e.target.closest('.au-feat')) return;
    const r = e.target.closest('[data-uid]'); if (!r) return;
    state.pick = state.pick === r.dataset.uid ? null : r.dataset.uid; render(el);
  });
  $('au-time').addEventListener('click', e => { if (e.target.closest('[data-clear]')) { state.pick = null; render(el); } });
}

async function run(el, fresh = false) {
  if (state.busy) return;
  state.busy = true;
  const say = s => { el.querySelector('#au-status').textContent = s; };
  el.querySelector('#au-people').innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto;"></div></div>`;
  try {
    let range = rangeOf(state.period, state.from, state.to);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const daily = !range.all && range.from >= today.getTime() - (KEEP_DAYS - 1) * DAY;
    say('Loading AI use…');
    if (fresh || !state.users) {
      const [us, ls] = await Promise.all([getDocs(collection(db, 'users')), getDoc(doc(db, 'settings', 'aiLimits')).catch(() => null)]);
      state.users = {}; us.forEach(d => { state.users[d.id] = d.data(); });
      state.lim = { ...(H.limitDefaults || {}), ...(ls?.exists() ? ls.data() : {}) };
    }
    const recs = [];
    let buckets;
    if (daily) {
      const fromK = dayKey(range.from), toK = dayKey(range.to);
      (await getDocs(query(collection(db, 'aiUsage'), where('day', '>=', fromK), where('day', '<', toK)))).forEach(d => recs.push({ ...d.data(), key: d.data().day }));
      buckets = []; for (let t = range.from; t < range.to; t += DAY) buckets.push(dayKey(t + 12 * 3600000));
    } else {
      // Whole months
      const first = new Date(range.all ? 0 : range.from), last = new Date(range.to - DAY);
      const mk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const q = range.all ? query(collection(db, 'aiUsageMonth')) : query(collection(db, 'aiUsageMonth'), where('month', '>=', mk(first)), where('month', '<=', mk(last)));
      (await getDocs(q)).forEach(d => recs.push({ ...d.data(), key: d.data().month }));
      const months = [...new Set(recs.map(r => r.key))].sort();
      const start = range.all ? (months[0] || mk(last)) : mk(first);
      buckets = []; for (let d = new Date(+start.slice(0, 4), +start.slice(5) - 1, 1); mk(d) <= mk(last); d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) buckets.push(mk(d));
      range = { ...range, from: new Date(+buckets[0].slice(0, 4), +buckets[0].slice(5) - 1, 1).getTime(),
        to: Math.min(range.to, new Date(+last.getFullYear(), last.getMonth() + 1, 1).getTime()) };
    }
    state.data = { range, daily, recs, buckets };
    // Detail tables (admin.html): last 7 days, plus family pots and test papers for the period's last month
    const detailMonth = dayKey(range.to - DAY).slice(0, 7);
    el.querySelector('#au-detail-note').textContent = `Last 7 days per person; Plus families and marked test papers for ${new Date(detailMonth + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;
    if (H.renderUsageDetail) H.renderUsageDetail(el.querySelector('#au-detail'), detailMonth).catch(e => { el.querySelector('#au-detail').textContent = `Couldn't load the detail: ${e.message}`; });
    const when = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    say(`${range.to - range.from <= DAY ? when(range.from) : `${when(range.from)} to ${when(range.to - DAY)}`}${daily ? '' : ' · whole months (day-by-day detail is only kept for 90 days)'}`);
    render(el);
  } catch (e) {
    say('');
    el.querySelector('#au-people').innerHTML = `<div class="empty-state"><h3>Couldn't load AI use</h3><p>${esc(e.message)}</p></div>`;
  } finally { state.busy = false; }
}

function personInfo(uid, fallback) {
  const u = state.users?.[uid];
  const src = u?.plusFrom ? state.users[u.plusFrom] : null;
  const admin = !!u && rolesOf(u).has('admin');
  const plan = admin ? 'admin' : ownPlusNow(u) ? 'plus' : (src && (ownPlusNow(src) || rolesOf(src).has('admin'))) ? 'plus (family)' : 'free';
  return { name: u?.name || fallback?.name || u?.email || fallback?.email || 'Someone', email: u?.email || fallback?.email || '', admin, plan,
    own: Number(u?.aiLimit) > 0 || Number(u?.aiLimitMonth) > 0, dayCap: Number(u?.aiLimit) || 0, monthCap: Number(u?.aiLimitMonth) || 0 };
}
// The most they could have used in the period, the way the Worker checks it:
// for each calendar month the period touches, the smaller of (daily limit ×
// the period's days in that month) and the whole monthly limit.
function allowanceFor(p, range) {
  if (p.admin) return 0;
  const L = state.lim, plus = /^plus/.test(p.plan);
  const dayCap = p.dayCap || (plus ? L.plus : L.free), monthCap = p.monthCap || (plus ? L.plusMonth : L.freeMonth);
  const days = {};
  for (let t = range.from; t < range.to; t += DAY) { const m = dayKey(t + 12 * 3600000).slice(0, 7); days[m] = (days[m] || 0) + 1; }
  let total = 0;
  for (const n of Object.values(days)) {
    const m = Math.min(dayCap ? dayCap * n : Infinity, monthCap || Infinity);
    if (!Number.isFinite(m)) return 0;
    total += m;
  }
  return Math.round(total);
}

function people() {
  const { recs, range } = state.data;
  const by = {};
  recs.forEach(r => {
    const p = by[r.uid] ||= { uid: r.uid, tokens: 0, making: 0, cost: 0, requests: 0, peak: 0, peakKey: '', series: {}, tasks: {}, days: [] };
    const tok = r.tokens || 0, c = H.usageCost(r);
    p.tokens += tok; p.making += makingOf(r); p.cost += c; p.requests += r.requests || 0;
    // Feature counts (daily records only). Anything not counted by feature shows as "Other".
    const t = {}; let counted = 0;
    Object.entries(r.tasks || {}).forEach(([k, n]) => { n = Number(n) || 0; if (n) { t[k] = (t[k] || 0) + n; counted += n; } });
    if ((r.requests || 0) > counted) t[''] = (t[''] || 0) + (r.requests - counted);
    Object.entries(t).forEach(([k, n]) => { p.tasks[k] = (p.tasks[k] || 0) + n; });
    p.days.push({ key: r.key, tokens: tok, cost: c, requests: r.requests || 0, tasks: t });
    p.series[r.key] = { tokens: (p.series[r.key]?.tokens || 0) + tok, cost: (p.series[r.key]?.cost || 0) + c };
    if (tok > p.peak) { p.peak = tok; p.peakKey = r.key; }
    p._name ||= { name: r.name, email: r.email };
  });
  return Object.values(by).map(p => {
    const info = personInfo(p.uid, p._name);
    const allow = allowanceFor(info, range);
    return { ...p, ...info, allow, pct: allow ? p.making / allow * 100 : 0 };
  });
}

function render(el) {
  if (!state.data) return;
  const { daily, buckets } = state.data;
  const all = people();
  const list = all.filter(p => (state.admins || !p.admin) && (!state.search || `${p.name} ${p.email}`.toLowerCase().includes(state.search)))
    .sort((a, b) => state.show === 'cost' ? b.cost - a.cost : b.tokens - a.tokens);
  const val = x => state.show === 'cost' ? x.cost : x.tokens;
  const show = v => state.show === 'cost' ? H.fmtGbp(v) : H.fmtTok(v);
  // Tiles
  const sum = k => list.reduce((a, p) => a + p[k], 0);
  const atLimit = list.filter(p => p.allow && p.pct >= 100).length, near = list.filter(p => p.allow && p.pct >= 80 && p.pct < 100).length;
  el.querySelector('#au-tiles').innerHTML = [
    [list.length, list.length === 1 ? 'person used AI' : 'people used AI'],
    [H.fmtTok(sum('tokens')), 'tokens'], [H.fmtGbp(sum('cost')), 'estimated cost'],
    [atLimit, 'at or over their limit', atLimit ? 'over' : ''], [near, '80% or more of their limit', near ? 'near' : ''],
  ].map(([v, l, c]) => `<div class="cm-tile${c ? ' au-' + c : ''}"><b>${v}</b><span>${l}</span></div>`).join('');

  // Over time (everyone shown, or the picked person)
  const picked = state.pick && all.find(p => p.uid === state.pick);
  const series = buckets.map(k => {
    const src = picked ? [picked] : list;
    return { k, v: src.reduce((a, p) => a + (p.series[k] ? (state.show === 'cost' ? p.series[k].cost : p.series[k].tokens) : 0), 0) };
  });
  // The picked person's daily (or monthly) limit as a line
  let capLine = 0;
  if (picked && !picked.admin && picked.making === picked.tokens) {   // (the bars are everything, so the line only fits when it all counts)
    const L = state.lim, plus = /^plus/.test(picked.plan);
    const tokCap = daily ? (picked.dayCap || (plus ? L.plus : L.free)) : (picked.monthCap || (plus ? L.plusMonth : L.freeMonth));
    capLine = state.show === 'cost' ? (picked.tokens ? tokCap * picked.cost / picked.tokens : 0) : tokCap;
  }
  el.querySelector('#au-time-title').textContent = picked ? `${picked.name}: ${daily ? 'by day' : 'by month'}` : `Everyone shown: ${daily ? 'by day' : 'by month'}`;
  el.querySelector('#au-time-note').innerHTML = picked ? `<button class="pack-link-btn" data-clear>Show everyone</button>` : '';
  el.querySelector('#au-time').innerHTML = timeChart(series, capLine, daily, show);

  // People
  const box = el.querySelector('#au-people');
  if (!list.length) { box.innerHTML = `<div class="empty-state"><h3>No AI use in this period</h3><p>${all.length && !state.admins ? 'Only admins used AI. Tick "Include admins" to see it.' : 'Try a longer period.'}</p></div>`; return; }
  const maxScale = Math.max(...list.map(p => Math.max(p.tokens, p.allow || 0)), 1);
  box.innerHTML = list.map(p => {
    const cls = !p.allow ? 'nolim' : p.pct >= 100 ? 'over' : p.pct >= 80 ? 'near' : 'ok';
    const w = (p.allow ? p.making : p.tokens) / maxScale * 100, mark = p.allow ? p.allow / maxScale * 100 : null;
    const planTxt = p.admin ? 'Admin' : p.plan === 'plus (family)' ? 'Plus (family)' : p.plan === 'plus' ? 'Plus' : 'Free';
    return `<div class="au-row${state.pick === p.uid ? ' on' : ''}" data-uid="${esc(p.uid)}" title="Chart just ${esc(p.name)}">
      <div class="au-who"><b>${esc(p.name)}</b><span class="au-plan ${esc(cls)}">${planTxt}${p.own ? ' · own limit' : ''}</span></div>
      <div class="au-bar"><div class="au-fill ${cls}" style="width:${Math.max(0.5, w).toFixed(2)}%"></div>${mark != null ? `<div class="au-mark" style="left:${Math.min(100, mark).toFixed(2)}%" title="Allowance for this period: ${H.fmtTok(p.allow)}"></div>` : ''}</div>
      <div class="au-nums"><b>${H.fmtTok(p.tokens)}</b>${p.allow ? ` <span class="${cls === 'over' ? 'au-red' : cls === 'near' ? 'au-amber' : ''}">${Math.round(p.pct)}% of ${H.fmtTok(p.allow)}</span>${p.making < p.tokens ? `<small>${H.fmtTok(p.tokens - p.making)} of it learning or welcome extra, outside the limit</small>` : ''}` : ' <span class="muted">no limit</span>'}
        <small>${H.fmtGbp(p.cost)} · ${p.requests} request${p.requests === 1 ? '' : 's'}${p.peak ? ` · busiest ${daily ? 'day' : 'month'} ${esc(keyText(p.peakKey, daily))}: ${H.fmtTok(p.peak)}` : ''}</small></div>
      ${state.pick === p.uid ? featuresHtml(p, daily) : ''}
    </div>`;
  }).join('');
}

// What the picked person used AI for: totals by feature, then day by day
function featuresHtml(p, daily) {
  if (!daily) return `<div class="au-feat"><p class="au-feat-note">What people used AI for is only kept day by day for the last 90 days. Pick a period inside that (for example "Last 30 days") to see it.</p></div>`;
  const n = x => `${x} request${x === 1 ? '' : 's'}`;
  const order = Object.entries(p.tasks).sort((a, b) => b[1] - a[1]);
  const totals = order.map(([k, v]) => `<span class="au-chip"><b>${esc(featureName(k))}</b> ${n(v)}</span>`).join('');
  const days = p.days.filter(d => d.requests || d.tokens).sort((a, b) => b.key.localeCompare(a.key)).map(d => {
    const parts = Object.entries(d.tasks).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(featureName(k))} ×${v}`).join(', ');
    return `<li><b>${esc(keyText(d.key, true))}</b><span>${parts || 'Not recorded'}</span><em>${H.fmtTok(d.tokens)} · ${H.fmtGbp(d.cost)}</em></li>`;
  }).join('');
  return `<div class="au-feat">
    <h4>What ${esc(p.name.split(' ')[0])} used AI for</h4>
    <div class="au-chips">${totals || '<span class="muted">Nothing recorded</span>'}</div>
    ${days ? `<ul class="au-days">${days}</ul>` : ''}
    <p class="au-feat-note">Counted in requests. Tokens and cost are per day, not split by feature. Exactly what they asked isn't kept.</p>
  </div>`;
}

function keyText(k, daily) {
  if (!k) return '';
  return daily ? new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

// Bar chart over time (SVG), with an optional limit line
function timeChart(series, capLine, daily, show) {
  if (!series.length) return '';
  const W = 900, Hh = 220, L = 56, R = 10, T = 12, B = 34;
  const max = Math.max(...series.map(s => s.v), capLine || 0) || 1;
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })();
  const y = v => T + (Hh - T - B) * (1 - v / nice);
  const bw = (W - L - R) / series.length;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => nice * f);
  const every = Math.ceil(series.length / (daily ? 12 : 12));
  const bars = series.map((s, i) => {
    const x = L + i * bw, h = Math.max(0, y(0) - y(s.v));
    const over = capLine && s.v >= capLine;
    return `<rect x="${(x + bw * 0.15).toFixed(1)}" y="${(y(0) - h).toFixed(1)}" width="${Math.max(1, bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="2" class="au-b${over ? ' over' : ''}"><title>${esc(keyText(s.k, daily))}: ${esc(show(s.v))}</title></rect>`
      + (i % every === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${Hh - B + 16}" text-anchor="middle" class="au-t">${esc(keyText(s.k, daily))}</text>` : '');
  }).join('');
  const grid = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="au-g"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="au-t">${esc(show(v))}</text>`).join('');
  const cap = capLine ? `<line x1="${L}" x2="${W - R}" y1="${y(capLine).toFixed(1)}" y2="${y(capLine).toFixed(1)}" class="au-cap"/><text x="${W - R}" y="${(y(capLine) - 5).toFixed(1)}" text-anchor="end" class="au-t au-capt">${daily ? 'Daily' : 'Monthly'} limit ${esc(show(capLine))}</text>` : '';
  return `<svg viewBox="0 0 ${W} ${Hh}" class="au-svg" role="img" aria-label="AI use over time">${grid}${bars}${cap}</svg>`;
}

function addCss() {
  if (document.getElementById('au-css')) return;
  const s = document.createElement('style'); s.id = 'au-css';
  s.textContent = `
  .au-seg { display: inline-flex; border: 1px solid var(--color-border); border-radius: 8px; overflow: hidden; height: 40px; }
  .au-seg button { border: 0; background: var(--color-surface); color: var(--color-text-muted); padding: 0 14px; font: inherit; font-size: 0.88rem; cursor: pointer; }
  .au-seg button.on { background: var(--color-primary); color: var(--color-on-primary, #fff); font-weight: 600; }
  .au-card { margin-bottom: 16px; padding: 14px 16px; }
  .au-card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
  .au-card-head h3 { margin: 0; font-size: 1rem; }
  .au-note { font-size: 0.8rem; color: var(--color-text-muted); }
  .au-svg { width: 100%; height: auto; display: block; }
  .au-b { fill: var(--color-primary); opacity: 0.85; } .au-b.over { fill: var(--color-danger); }
  .au-g { stroke: var(--color-border); stroke-width: 1; }
  .au-t { font-size: 11px; fill: var(--color-text-muted); font-family: var(--font-ui); }
  .au-cap { stroke: var(--color-danger); stroke-width: 1.5; stroke-dasharray: 5 4; } .au-capt { fill: var(--color-danger); }
  .au-row { display: grid; grid-template-columns: minmax(150px, 220px) 1fr minmax(190px, 260px); gap: 14px; align-items: center; padding: 9px 6px; border-top: 1px solid var(--color-border); cursor: pointer; border-radius: 6px; }
  .au-row:first-child { border-top: 0; }
  .au-row:hover, .au-row.on { background: var(--color-surface-2); }
  .au-who b { display: block; font-size: 0.92rem; }
  .au-plan { font-size: 0.75rem; color: var(--color-text-muted); }
  .au-bar { position: relative; height: 16px; background: var(--color-surface-2); border-radius: 8px; }
  .au-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 8px; }
  .au-fill.ok { background: #3a9d7a; } .au-fill.near { background: #e0a030; } .au-fill.over { background: var(--color-danger); } .au-fill.nolim { background: var(--color-text-faint, #999); }
  .au-mark { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1px; background: var(--color-text); border-radius: 2px; }
  .au-nums { font-size: 0.88rem; text-align: right; }
  .au-nums small { display: block; font-size: 0.75rem; color: var(--color-text-muted); }
  .au-red { color: var(--color-danger); font-weight: 700; } .au-amber { color: #b97a10; font-weight: 700; }
  .au-key { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 0.78rem; color: var(--color-text-muted); margin-top: 10px; }
  .au-key span { display: inline-flex; align-items: center; gap: 6px; }
  .au-sw { display: inline-block; width: 14px; height: 10px; border-radius: 5px; }
  .au-sw.ok { background: #3a9d7a; } .au-sw.near { background: #e0a030; } .au-sw.over { background: var(--color-danger); } .au-sw.nolim { background: var(--color-text-faint, #999); }
  .au-mark-key { display: inline-block; width: 3px; height: 14px; background: var(--color-text); border-radius: 2px; }
  .cm-tile.au-over b { color: var(--color-danger); } .cm-tile.au-near b { color: #b97a10; }
  .au-feat { grid-column: 1 / -1; cursor: default; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 8px; padding: 10px 12px; }
  .au-feat h4 { margin: 0 0 8px; font-size: 0.9rem; }
  .au-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .au-chip { font-size: 0.8rem; background: var(--color-surface-2); border-radius: 999px; padding: 4px 10px; }
  .au-days { list-style: none; margin: 10px 0 0; padding: 0; }
  .au-days li { display: grid; grid-template-columns: 64px 1fr auto; gap: 10px; padding: 6px 0; border-top: 1px solid var(--color-border); font-size: 0.82rem; align-items: baseline; }
  .au-days em { font-style: normal; color: var(--color-text-muted); white-space: nowrap; }
  .au-feat-note { margin: 8px 0 0; font-size: 0.75rem; color: var(--color-text-muted); }
  @media (max-width: 700px) { .au-days li { grid-template-columns: 56px 1fr; } .au-days em { grid-column: 2; } }
  @media (max-width: 700px) { .au-row { grid-template-columns: 1fr; gap: 6px; } .au-nums { text-align: left; } }`;
  document.head.appendChild(s);
}
