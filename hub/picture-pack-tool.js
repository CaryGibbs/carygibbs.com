// ============================================================
// Admin → Settings → Content tools → Picture packs (Dec 2026)
// Builds revision packs from the picture sets (pics.js), with questions made by
// code, not AI, so every answer is right. Each pack is made as the admin's own
// private pack (in My packs) to check first; "Make official" there shares it.
// Questions carry `pic` (drawn by pics.js in quizzes, printed papers and Admin).
// Road signs wait until they've been checked against the Highway Code (SIGNS_CHECKED).
// ============================================================
import { db, auth } from './firebase-config.js?v=20261221a';
import { collection, getDocs, addDoc, serverTimestamp, query, where } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { HAZARDS, ELEMENTS, SIGNS, SIGNS_CHECKED } from './pics.js?v=20261221a';
import { PLACES, COUNTRIES } from './place-names.js?v=20261221a';
import { MAP_META } from './map-meta.js?v=20261221a';
import { rngFrom } from './rounds.js?v=20261221a';
import { logEvent } from './log.js?v=20261221a';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (rng, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A multiple choice question: the right answer and three different wrong ones
function mcq(rng, question, right, pool, pic, explanation) {
  const wrong = shuffle(rng, [...new Set(pool.filter(x => x && x !== right))]).slice(0, 3);
  if (wrong.length < 3) return null;
  return { type: 'mcq', question, options: shuffle(rng, [right, ...wrong]).map(t => ({ text: t, correct: t === right })), explanation, pic };
}
const CONTINENTS = ['Europe', 'Africa', 'Asia', 'North America', 'South America', 'Oceania'];
const LOOK = [['td', 'ro'], ['id', 'mc'], ['nl', 'lu'], ['ie', 'ci']];
const looks = (a, b) => LOOK.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
const hm = (h, m) => `${h}:${String(m).padStart(2, '0')}`;

// Each pack: name, description, subject, and topics of questions
function plans() {
  const rng = rngFrom('picture-packs-v1');
  const placeTopic = (kind, cont) => {
    const codes = [...COUNTRIES].filter(c => PLACES[c][1] === cont && (kind === 'flag' || MAP_META[c])).sort();
    return codes.map(c => mcq(rng, kind === 'flag' ? "Which country's flag is this?" : 'Which country is picked out on the map?', PLACES[c][0],
      codes.filter(x => x !== c && !looks(x, c)).map(x => PLACES[x][0]), { t: kind, c }, '')).filter(Boolean);
  };
  const els = (a, b) => {
    const out = [], zs = Array.from({ length: b - a + 1 }, (_, i) => a + i);
    for (const z of zs) {
      const [sym, nm] = ELEMENTS[z - 1], near = zs.filter(x => x !== z);
      out.push(mcq(rng, 'Which element is this?', nm, near.map(x => ELEMENTS[x - 1][1]), { t: 'element', z, hide: 'name' }, `${nm} is element number ${z}, symbol ${sym}.`));
      out.push(mcq(rng, "What is this element's symbol?", sym, near.map(x => ELEMENTS[x - 1][0]), { t: 'element', z, hide: 'symbol' }, `${nm} is element number ${z}, symbol ${sym}.`));
    }
    return out.filter(Boolean);
  };
  const clocks = mins => {
    const out = [];
    for (let h = 1; h <= 12; h++) for (const m of mins) {
      const wrap = x => ((x - 1 + 12) % 12) + 1;
      out.push(mcq(rng, 'What time does this clock show?', hm(h, m), [hm(wrap(h + 1), m), hm(wrap(h - 1), m), hm(h, (m + 30) % 60), hm(h, (m + 5) % 60), hm(wrap(h + 6), m)],
        { t: 'clock', h, m }, 'The short hand shows the hour, the long hand the minutes.'));
    }
    return out.filter(Boolean);
  };
  const fractions = ds => {
    const out = [];
    for (const d of ds) for (let n = 1; n < d; n++) for (const s of ['pie', 'bar']) {
      out.push(mcq(rng, 'What fraction is shaded?', `${n}/${d}`, [`${d - n}/${d}`, `${n}/${d + 1}`, `${n + 1}/${d}`, `${n}/${d - n}`, `${Math.max(1, n - 1)}/${d}`, `${d}/${n}`].filter(x => x !== `${n}/${d}`),
        { t: 'fraction', n, d, s }, `${n} of the ${d} equal parts are shaded.`));
    }
    return out.filter(Boolean);
  };
  const hazard = Object.entries(HAZARDS).map(([c, nm]) => mcq(rng, 'What does this hazard symbol mean?', nm, Object.values(HAZARDS), { t: 'hazard', c }, 'These are the GHS hazard symbols on chemical labels.')).filter(Boolean);
  const list = [
    { name: 'Picture pack: Flags of the world', subject: 'Geography', emoji: '🏳️', description: 'Every country\'s flag, by continent. Questions made from the flag set, so every answer is right.',
      topics: CONTINENTS.map(c => ({ name: `Flags of ${c}`, qs: placeTopic('flag', c) })) },
    { name: 'Picture pack: Countries on the map', subject: 'Geography', emoji: '🗺️', description: 'Find each country on the map, by continent.',
      topics: CONTINENTS.map(c => ({ name: `Countries of ${c}`, qs: placeTopic('map', c) })).filter(t => t.qs.length >= 4) },
    { name: 'Picture pack: Hazard symbols', subject: 'Chemistry', emoji: '⚠️', description: 'The nine GHS hazard symbols on chemical labels, as used at GCSE.',
      topics: [{ name: 'Hazard symbols', qs: hazard }] },
    { name: 'Picture pack: The periodic table', subject: 'Chemistry', emoji: '⚗️', description: 'Element names and symbols, from the periodic table.',
      topics: [{ name: 'Elements 1 to 20', qs: els(1, 20) }, { name: 'Elements 21 to 36', qs: els(21, 36) }, { name: 'Elements 37 to 56', qs: els(37, 56) }] },
    { name: 'Picture pack: Telling the time', subject: 'Maths', emoji: '🕒', description: 'Reading an analogue clock, from o\'clock to five-minute times.',
      topics: [{ name: "O'clock and half past", qs: clocks([0, 30]) }, { name: 'Quarter past and quarter to', qs: clocks([15, 45]) }, { name: 'Five-minute times', qs: clocks([5, 10, 20, 25, 35, 40, 50, 55]) }] },
    { name: 'Picture pack: Fractions of shapes', subject: 'Maths', emoji: '🍕', description: 'What fraction of the shape is shaded?',
      topics: [{ name: 'Halves, thirds and quarters', qs: fractions([2, 3, 4]) }, { name: 'Fifths to tenths', qs: fractions([5, 6, 8, 10]) }] },
  ];
  const signs = Object.keys(SIGNS).filter(c => SIGNS_CHECKED.includes(c));
  if (signs.length >= 8) list.push({ name: 'Picture pack: UK road signs', subject: 'Driving theory', emoji: '🚦', description: 'Road signs from the Highway Code.',
    topics: [{ name: 'Road signs', qs: signs.map(c => mcq(rng, 'What does this road sign mean?', SIGNS[c][0], signs.map(x => SIGNS[x][0]), { t: 'sign', c }, '')).filter(Boolean) }] });
  return list;
}

export function mountPicturePackTool(root, { showToast = () => {} } = {}) {
  const list = plans();
  root.innerHTML = `<div class="ai-settings-head"><div><h3>Picture packs</h3>
      <p>Revision packs made from the picture sets (flags, maps, hazard symbols, elements, clocks, fractions). Questions are made by code, not AI, so every answer is right. Each one is made as your own private pack to check first; then use <b>Make official</b> in My packs. Road signs are added once they've been checked against the Highway Code.</p></div></div>
    <div id="pp-list">${list.map((p, i) => `<label class="pl-switch" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" data-i="${i}" checked>
      <span><b>${esc(p.emoji)} ${esc(p.name)}</b><br><small>${esc(p.subject)} · ${p.topics.length} topic${p.topics.length === 1 ? '' : 's'} · ${p.topics.reduce((n, t) => n + t.qs.length, 0)} questions</small></span></label>`).join('')}</div>
    <button class="btn btn-primary" id="pp-go" style="margin-top:8px">Make the ticked packs</button>
    <p class="ai-status" id="pp-msg"></p>`;
  const msg = t => { document.getElementById('pp-msg').textContent = t; };
  document.getElementById('pp-go').addEventListener('click', async () => {
    const uid = auth.currentUser?.uid; if (!uid) return msg('Please sign in again.');
    const pick = [...root.querySelectorAll('[data-i]:checked')].map(b => list[+b.dataset.i]);
    if (!pick.length) return msg('Tick at least one pack.');
    const btn = document.getElementById('pp-go'); btn.disabled = true;
    try {
      const mine = await getDocs(query(collection(db, 'content'), where('ownerUid', '==', uid))).catch(() => null);
      const have = new Set(); mine?.forEach(d => { if (!d.data().binned) have.add(d.data().name); });
      let made = 0;
      for (const p of pick) {
        if (have.has(p.name)) { msg(`Skipped "${p.name}": you already have it.`); continue; }
        msg(`Making ${p.name}…`);
        const pack = await addDoc(collection(db, 'content'), { name: p.name, description: p.description, ownerUid: uid, visibility: 'private', pictures: true, createdAt: serverTimestamp() });
        const subj = await addDoc(collection(db, `content/${pack.id}/subjects`), { name: p.subject, emoji: p.emoji, resources: [], order: 0, createdAt: serverTimestamp() });
        for (const [k, t] of p.topics.entries()) {
          const top = await addDoc(collection(db, `content/${pack.id}/subjects/${subj.id}/topics`), { name: t.name, keyPoints: [], videos: [], order: k, createdAt: serverTimestamp() });
          const col = collection(db, `content/${pack.id}/subjects/${subj.id}/topics/${top.id}/questions`);
          for (let i = 0; i < t.qs.length; i += 25) await Promise.all(t.qs.slice(i, i + 25).map(q => addDoc(col, { ...q, createdAt: serverTimestamp(), source: 'pictures' })));
        }
        logEvent('content.pack', { target: p.name, targetId: pack.id, detail: 'Picture pack made' });
        made++;
      }
      msg(made ? `Made ${made} pack${made === 1 ? '' : 's'}. They're in My packs to check.` : 'Nothing new to make.');
      if (made) showToast('Picture packs made', 'success');
    } catch (e) { msg('Something went wrong: ' + e.message); }
    btn.disabled = false;
  });
}
