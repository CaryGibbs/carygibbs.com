// ============================================================
// LOBE LIMPET: share a revision pack with a code (PK-XXXXX), Dec 2026
//
// A parent or teacher shares one of their own packs from My packs. We save
// a snapshot of what Lobe Limpet made in it (subjects, topics, notes,
// cheat sheets, questions) at packShares/{code}, in chunks
// (packShares/{code}/chunks/v{ver}_{n}, JSON text). Their own pack and
// their students' progress aren't touched.
//   Never shared: anything personal to the pack's place (owner, students,
//   school year, library state, bin), Plus only marks, and questions with a
//   picture the owner added themselves (it may be a photo of a school sheet).
//   Uploaded sheets, photos and documents are never kept by Lobe Limpet in
//   the first place, so they can't be shared.
// Anyone signed in with the code sees a preview (name, who, subjects and
// topics, counts). Without Plus, one shared pack per family is free: the
// first one anyone in the family adds is recorded at familyFreePacks/{family}
// (made once; the rules won't let it change); more need Plus. A family is a
// parent's account plus the students whose main parent they are (familyOf).
// The rules check it on the chunks too. The copy is a normal private pack in their My packs.
// "Update shared copy" saves a new snapshot (new ver) for people who add it
// from then on; copies already made don't change.
// Admin → Content → Shared packs lists every code and can turn one off
// (adminOff), which the owner can't undo.
// The share link is the home page with ?pack=CODE (and the owner's friend's
// code as ?ref= when that's on). site.js keeps the code in this browser;
// redirectByRole (auth.js) opens My packs with it after signing in.
// ============================================================

import { db } from './firebase-config.js?v=20261220j';
import { hasRole } from './auth.js?v=20261220j';
import { showToast } from './auth.js?v=20261220j';
import { logEvent } from './log.js?v=20261220j';
import { showPlusUpsell } from './plus.js?v=20261220j';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, collection, writeBatch,
  serverTimestamp, getCountFromServer, Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O/1/I
export const makePackCode = () => 'PK-' + Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const tidyPackCode = v => { const c = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return 'PK-' + (c.startsWith('PK') ? c.slice(2) : c).slice(0, 5); };
export const isPackCode = v => /^PK-[A-Z0-9]{5}$/.test(String(v || ''));

const CHUNK = 800000;      // characters per chunk (ASCII only, so also bytes)
const MAX_CHUNKS = 20;     // up to ~16 MB of revision
const PENDING_KEY = 'll_pack';

// Fields that belong to a pack's place, never shared
const PACK_DROP = ['description', 'ownerUid', 'visibility', 'studentMade', 'createdAt', 'updatedAt', 'copiedFrom', 'libraryStatus', 'libraryNote', 'libraryPackId',
  'libraryAuthor', 'librarySubmittedAt', 'librarySubmitNote', 'libraryApprovedAt', 'libraryInfo', 'sourcePackId', 'authorName', 'approvedAt',
  'yearFor', 'schoolYear', 'binned', 'binnedAt', 'binFor', 'shareCode', 'shareOn', 'sharedAt', 'sharedFrom', 'sharedBy', 'adminOff', 'lockable', 'standard'];
const TOPIC_DROP = ['plusOnly', 'shareCode', 'shareOn', 'sharedWith', 'binned', 'binnedAt', 'binFor'];
const SUBJECT_DROP = ['binned', 'binnedAt', 'binFor'];
const drop = (d, keys) => { const o = { ...d }; keys.forEach(k => delete o[k]); return o; };
const binned = d => !!(d && d.binned);

// ── Snapshot encoding: Firestore values → plain JSON and back ──
function enc(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') {
    if (typeof v.toMillis === 'function') return { __ts: v.toMillis() };
    if (v instanceof Date) return { __ts: v.getTime() };
    if (Array.isArray(v)) return v.map(enc);
    if (v.constructor && v.constructor !== Object) return null;   // references, geo points: not in packs
    const o = {}; for (const [k, x] of Object.entries(v)) o[k] = enc(x); return o;
  }
  return v;
}
function dec(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(dec);
  if (Object.keys(v).length === 1 && typeof v.__ts === 'number') return Timestamp.fromMillis(v.__ts);
  const o = {}; for (const [k, x] of Object.entries(v)) o[k] = dec(x); return o;
}
// ASCII-only JSON, so a chunk's character count is its size in bytes
const asciiJson = x => JSON.stringify(x).replace(/[\u007f-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
// Older records may have ids the rules no longer accept for new records
const safeId = id => /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : (String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128) || 'x');

// ── Reading a pack into a snapshot ──────────────────────────
async function snapshotPack(packId) {
  const src = await getDoc(doc(db, 'content', packId));
  if (!src.exists()) throw new Error('That pack no longer exists');
  const pack = drop(src.data(), PACK_DROP);
  const items = [];
  const outline = [];
  let topics = 0, questions = 0, notes = 0, pictures = 0;
  const subjects = await getDocs(collection(db, `content/${packId}/subjects`));
  const subjectDocs = subjects.docs.filter(s => !binned(s.data()))
    .sort((a, b) => (a.data().order ?? 999) - (b.data().order ?? 999));
  for (const s of subjectDocs) {
    const sid = safeId(s.id);
    items.push([`subjects/${sid}`, drop(s.data(), SUBJECT_DROP)]);
    const line = { s: String(s.data().name || 'Subject').slice(0, 80), t: [] };
    const tSnap = await getDocs(collection(db, `content/${packId}/subjects/${s.id}/topics`));
    const topicDocs = tSnap.docs.filter(t => !binned(t.data()))
      .sort((a, b) => (a.data().order ?? 999) - (b.data().order ?? 999));
    const parts = await Promise.all(topicDocs.map(async t => {
      const base = `content/${packId}/subjects/${s.id}/topics/${t.id}`;
      const [qs, ns] = await Promise.all(['questions', 'notes'].map(sub => getDocs(collection(db, `${base}/${sub}`)).catch(() => null)));
      return { t, qs, ns };
    }));
    for (const { t, qs, ns } of parts) {
      const tid = safeId(t.id);
      const td = drop(t.data(), TOPIC_DROP);
      if (Array.isArray(td.cards)) td.cards = td.cards.map(c => { const x = { ...c }; delete x.imageUrl; return x; });
      items.push([`subjects/${sid}/topics/${tid}`, td]);
      topics++;
      if (line.t.length < 80) line.t.push(String(t.data().name || 'Topic').slice(0, 80));
      qs?.forEach(q => {
        const d = q.data();
        if (binned(d)) return;
        if (d.imageUrl) { pictures++; return; }   // the owner's own picture: not shared
        items.push([`subjects/${sid}/topics/${tid}/questions/${safeId(q.id)}`, d]);
        questions++;
      });
      ns?.forEach(n => {
        const d = n.data();
        if (binned(d)) return;
        items.push([`subjects/${sid}/topics/${tid}/notes/${safeId(n.id)}`, d]);
        notes++;
      });
    }
    if (outline.length < 40) outline.push(line);
  }
  const subjectData = subjectDocs.map(d => d.data());
  const info = {
    subjects: subjectDocs.length, topics, questions, notes, pictures,
    levels: [...new Set(subjectData.map(d => d.level).filter(Boolean))].slice(0, 6),
    boards: [...new Set(subjectData.map(d => d.examBoard).filter(Boolean))].slice(0, 6),
  };
  return { name: src.data().name || 'Untitled pack', pack, items, outline, info };
}

// Save a snapshot as chunks under a new version, then point the code at it
async function saveSnapshot(code, snap) {
  const json = asciiJson({ pack: enc(snap.pack), items: snap.items.map(([p, d]) => [p, enc(d)]) });
  const n = Math.ceil(json.length / CHUNK) || 1;
  if (n > MAX_CHUNKS) throw new Error('This pack is too big to share with a code. Try sharing a smaller pack, for example one subject.');
  const ver = Date.now();
  for (let i = 0; i < n; i++) {
    await setDoc(doc(db, 'packShares', code, 'chunks', `v${ver}_${i}`), { json: json.slice(i * CHUNK, (i + 1) * CHUNK) });
  }
  return { ver, chunks: n };
}
async function clearOldChunks(code, keepVer) {
  const all = await getDocs(collection(db, 'packShares', code, 'chunks')).catch(() => null);
  await Promise.all((all?.docs || []).filter(d => !d.id.startsWith(`v${keepVer}_`)).map(d => deleteDoc(d.ref).catch(() => {})));
}

const shortName = name => { const p = String(name || '').trim().split(/\s+/); return p[0] ? `${p[0]}${p.length > 1 ? ' ' + p[p.length - 1][0] + '.' : ''}` : 'A parent'; };

function shareMeta(snap, profile, name) {
  return { name: String(name || snap.name).trim().slice(0, 120) || 'Shared pack', ownerName: shortName(profile?.name), outline: snap.outline, info: snap.info };
}

// Share a pack (or update its shared copy). Returns the code.
// name: what other parents see (the pack's own name may have a child's name in it);
// an update keeps the name it was shared with unless a new one is given.
export async function sharePack(packId, { uid, profile }, name = '') {
  const snap = await snapshotPack(packId);
  if (!snap.info.questions && !snap.info.notes) throw new Error('There\'s nothing to share in this pack yet. Add some notes or questions first.');
  const p = (await getDoc(doc(db, 'content', packId))).data() || {};
  if (p.sharedFrom) throw new Error('This pack was shared with you, so it can\'t be shared on. Its owner can share it.');
  let code = p.shareCode && isPackCode(p.shareCode) ? p.shareCode : null;
  let existing = null;
  if (code) existing = await getDoc(doc(db, 'packShares', code)).then(d => d.exists() ? d.data() : null).catch(() => null);
  const shownName = name || existing?.name || snap.name;
  if (!existing || existing.ownerUid !== uid) {
    // A new code; one that's already taken can't be overwritten (the rules refuse it), so try another
    code = null;
    let err = null;
    for (let i = 0; i < 4 && !code; i++) {
      const c = makePackCode();
      try {
        await setDoc(doc(db, 'packShares', c), { code: c, ownerUid: uid, packId, ...shareMeta(snap, profile, shownName), ver: 0, chunks: 0, active: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        code = c;
      } catch (e) { err = e; }
    }
    if (!code) throw new Error('Could not make a code: ' + (err?.message || 'please try again'));
  }
  const { ver, chunks } = await saveSnapshot(code, snap);
  await updateDoc(doc(db, 'packShares', code), { ...shareMeta(snap, profile, shownName), ver, chunks, active: true, updatedAt: serverTimestamp() });
  await updateDoc(doc(db, 'content', packId), { shareCode: code, shareOn: true, sharedAt: Date.now() }).catch(() => {});
  clearOldChunks(code, ver);
  logEvent('packs.code', { target: shownName, targetId: packId, detail: `${existing ? 'Updated' : 'Shared'} with code ${code}: ${snap.info.topics} topics, ${snap.info.questions} questions` });
  return { code, info: snap.info, again: !!existing };
}

export async function stopSharing(packId, code) {
  await updateDoc(doc(db, 'packShares', code), { active: false, updatedAt: serverTimestamp() });
  await updateDoc(doc(db, 'content', packId), { shareOn: false }).catch(() => {});
  logEvent('packs.code_off', { targetId: packId, detail: `Code ${code}` });
}

// The preview anyone signed in can see (null if no such code, or it's off)
export async function findPackCode(code) {
  const d = await getDoc(doc(db, 'packShares', code)).then(s => s.exists() ? s.data() : null).catch(() => null);
  if (!d || d.active !== true || d.adminOff === true || !d.chunks) return null;
  return d;
}

// The family, as the rules see it (firestore.rules familyOf)
export const familyOf = (profile, uid) => profile?.parentUid || (profile?.guardianIds || [])[0] || uid;
// Without Plus: may this family add this pack? { state: 'free' (none used yet),
// 'same' (it's the family's free one, e.g. adding it again) or 'used', name }
export async function familyFreeState(profile, uid, code) {
  const d = await getDoc(doc(db, 'familyFreePacks', familyOf(profile, uid))).then(x => x.exists() ? x.data() : null).catch(() => null);
  return { state: !d?.code ? 'free' : d.code === code ? 'same' : 'used', name: d?.name || '', by: d?.byName || '' };
}
// Add a copy to my packs (Plus, or the one free shared pack; the rules check it too)
export async function addFromCode(code, { uid, profile, fields, plus }) {
  const d = await findPackCode(code);
  if (!d) throw new Error('That code isn\'t working any more.');
  if (!plus && !hasRole(profile, 'admin')) {
    const f = await familyFreeState(profile, uid, code);
    if (f.state === 'used') throw new Error('Your family has already added its free shared pack. Plus lets you add as many as you like.');
    if (f.state === 'free') {
      await setDoc(doc(db, 'familyFreePacks', familyOf(profile, uid)),
        { code, name: String(d.name || '').slice(0, 120), by: uid, byName: shortName(profile?.name).slice(0, 40), at: Date.now() });
    }
  }
  let json = '';
  for (let i = 0; i < d.chunks; i++) {
    const c = await getDoc(doc(db, 'packShares', code, 'chunks', `v${d.ver}_${i}`));
    if (!c.exists()) throw new Error('This pack was being updated. Please try again in a moment.');
    json += c.data().json || '';
  }
  const snap = JSON.parse(json);
  const pack = dec(snap.pack) || {};
  PACK_DROP.forEach(k => delete pack[k]);
  // The pack itself first: the security rules check it before anything inside can be written
  const ref = await addDoc(collection(db, 'content'), { ...pack, name: d.name || pack.name || 'Shared pack', ...fields,
    sharedFrom: code, sharedBy: d.ownerName || '', createdAt: serverTimestamp() });
  const items = (snap.items || []).map(([p, x]) => [p, dec(x)]);
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db);
    items.slice(i, i + 400).forEach(([p, x]) => batch.set(doc(db, `content/${ref.id}/${p}`), x));
    await batch.commit();
  }
  setDoc(doc(db, 'packShares', code, 'copies', uid), { at: serverTimestamp(), name: shortName(profile?.name) }).catch(() => {});
  logEvent('packs.copy_code', { target: d.name, targetId: ref.id, detail: `Code ${code} · from ${d.ownerName || 'someone'}` });
  return { id: ref.id, name: d.name, info: d.info || {} };
}

// ── A code from a share link, kept in this browser for 30 days ──
export function pendingPackCode() {
  try {
    const r = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
    if (r?.code && isPackCode(r.code) && Date.now() - (r.at || 0) < 30 * 86400000) return r.code;
  } catch (e) { /* storage blocked */ }
  return '';
}
export function clearPendingPackCode() { try { localStorage.removeItem(PENDING_KEY); } catch (e) { /* storage blocked */ } }

export function packShareLink(code, refCode = '') {
  const home = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${home}?pack=${encodeURIComponent(code)}${refCode ? `&ref=${encodeURIComponent(refCode)}` : ''}`;
}
export function packShareMessage(d, code, link) {
  const i = d.info || {};
  const bits = [i.topics ? plural(i.topics, 'topic') : '', i.questions ? plural(i.questions, 'question') : ''].filter(Boolean).join(', ');
  return `I've set up "${d.name}" on Lobe Limpet${bits ? ` (${bits})` : ''}. You can add your own copy with my code ${code}:\n${link}`;
}

// ── Dialogs ────────────────────────────────────────────────
function addCss() {
  if (document.getElementById('pks-css')) return;
  const s = document.createElement('style');
  s.id = 'pks-css';
  s.textContent = `
  .pks-overlay { position: fixed; inset: 0; z-index: 1200; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .pks-box { background: var(--color-surface, #fff); color: var(--color-text, #222); border-radius: 16px; max-width: 520px; width: 100%; max-height: 90vh; overflow: auto; padding: 22px; box-shadow: 0 20px 60px rgba(0,0,0,.3); font-family: var(--font-body, system-ui); }
  .pks-box h2 { font-family: var(--font-ui, system-ui); font-size: 1.15rem; margin: 0 0 10px; display: flex; gap: 8px; align-items: center; }
  .pks-box p { margin: 0 0 10px; font-size: .92rem; line-height: 1.45; }
  .pks-box ul { margin: 0 0 10px 18px; padding: 0; font-size: .9rem; }
  .pks-muted { color: var(--color-text-muted, #666); font-size: .84rem !important; }
  .pks-checks label { display: flex; gap: 8px; align-items: flex-start; font-size: .9rem; margin: 6px 0; cursor: pointer; }
  .pks-checks input { margin-top: 3px; }
  .pks-code { font-family: var(--font-ui, monospace); font-size: 1.9rem; font-weight: 800; letter-spacing: .08em; text-align: center; padding: 12px; margin: 6px 0 12px; border: 2px dashed var(--color-border, #ccc); border-radius: 12px; }
  .pks-input { width: 100%; font-family: var(--font-ui, monospace); font-size: 1.3rem; letter-spacing: .08em; text-transform: uppercase; text-align: center; padding: 10px; border-radius: 10px; border: 2px solid var(--color-border, #ccc); background: var(--color-bg, #fff); color: inherit; box-sizing: border-box; }
  .pks-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; align-items: center; margin-top: 14px; }
  .pks-grow { flex: 1; }
  .pks-status { font-size: .85rem; color: var(--color-text-muted, #666); }
  .pks-status.err { color: var(--color-danger, #c0392b); }
  .pks-found { margin-top: 14px; padding: 12px 14px; border: 1px solid var(--color-border, #ddd); border-radius: 12px; background: var(--color-bg, #fafafa); }
  .pks-found strong { font-family: var(--font-ui, system-ui); }
  .pks-outline { margin: 8px 0 0; font-size: .85rem; max-height: 180px; overflow: auto; }
  .pks-outline div { margin: 0 0 6px; }
  .pks-outline small { color: var(--color-text-muted, #666); display: block; }
  .pks-off { color: var(--color-danger, #c0392b); font-weight: 600; }
  .pks-link { width: 100%; font-size: .8rem; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--color-border, #ccc); background: var(--color-bg, #fff); color: inherit; box-sizing: border-box; }
  .pks-box .btn-sm { padding: 6px 12px; font-size: .84rem; }`;
  document.head.appendChild(s);
}
function dialog(html) {
  addCss();
  document.getElementById('pks')?.remove();
  const o = document.createElement('div');
  o.className = 'pks-overlay'; o.id = 'pks';
  o.innerHTML = `<div class="pks-box" role="dialog" aria-modal="true">${html}</div>`;
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-pks-close]')) o.remove(); });
  document.body.appendChild(o);
  return o.querySelector('.pks-box');
}
const closeDialog = () => document.getElementById('pks')?.remove();
const setStatus = (el, text, err = false) => { el.textContent = text; el.className = 'pks-grow pks-status' + (err ? ' err' : ''); };
const copyText = (t, what) => navigator.clipboard?.writeText(t).then(() => showToast(`${what} copied`, 'success')).catch(() => showToast('Could not copy. Select it and copy it yourself.', 'error'));

function outlineHtml(d) {
  return `<div class="pks-outline">${(d.outline || []).map(l => `<div><strong>${esc(l.s)}</strong><small>${esc(l.t.join(' · '))}</small></div>`).join('')}</div>`;
}
function countsText(i = {}) {
  return [i.subjects ? plural(i.subjects, 'subject') : '', i.topics ? plural(i.topics, 'topic') : '', i.questions ? plural(i.questions, 'question') : '']
    .filter(Boolean).join(' · ');
}

// The owner's dialog (My packs → Share with a code)
// ctx: { uid, profile, refCode: () => Promise<string>, onChange() }
export async function openPackShare(packId, packName, ctx) {
  const p = (await getDoc(doc(db, 'content', packId)).catch(() => null))?.data() || {};
  const code = p.shareCode && isPackCode(p.shareCode) ? p.shareCode : '';
  const d = code ? await getDoc(doc(db, 'packShares', code)).then(s => s.exists() ? s.data() : null).catch(() => null) : null;
  if (!d) return firstShare(packId, packName, ctx);
  const off = d.adminOff === true, on = d.active === true && !off;
  const copies = (await getCountFromServer(collection(db, 'packShares', code, 'copies')).catch(() => null))?.data().count || 0;
  const ref = on ? await Promise.resolve(ctx.refCode?.()).catch(() => '') : '';
  const link = packShareLink(code, ref || '');
  const when = d.updatedAt?.toDate ? d.updatedAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  const box = dialog(`<h2><i data-icon="key-round"></i> "${esc(packName)}"</h2>
    <div class="pks-code">${esc(code)}</div>
    ${d.name && d.name !== packName ? `<p class="pks-muted">Other parents see it as "${esc(d.name)}".</p>` : ''}
    ${off ? '<p class="pks-off">This code has been turned off by Lobe Limpet.</p>'
      : on ? `<p>Give this code or link to other parents. They tap <strong>Got a pack code?</strong> in Revision packs, see what's in it, and add their own copy. Each family's first shared pack is free.</p>
        <input class="pks-link" id="pks-link" readonly value="${esc(link)}">
        <p class="pks-muted" style="margin-top:8px">Shared copy saved ${esc(when)}: ${esc(countsText(d.info))}. ${copies ? `${plural(copies, 'family has', 'families have')} added a copy.` : 'Nobody has added a copy yet.'}</p>
        <p class="pks-muted">Added more since? <strong>Update shared copy</strong> so people who add it from now on get the latest. Copies already added don't change.</p>`
      : `<p>Not shared at the moment.${copies ? ` ${plural(copies, 'family', 'families')} added a copy before.` : ''}</p>`}
    <div class="pks-actions">
      ${on ? `<button class="btn btn-ghost btn-sm" id="pks-stop">Stop sharing</button><span class="pks-grow"></span>
        <button class="btn btn-secondary btn-sm" id="pks-copy"><i data-icon="copy"></i> Copy code</button>
        <button class="btn btn-secondary btn-sm" id="pks-copylink"><i data-icon="link"></i> Copy link</button>
        <a class="btn btn-secondary btn-sm" id="pks-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(packShareMessage(d, code, link))}">WhatsApp</a>
        <button class="btn btn-primary btn-sm" id="pks-update"><i data-icon="refresh-cw"></i> Update shared copy</button>`
      : !off ? `<span class="pks-grow"></span><button class="btn btn-ghost btn-sm" data-pks-close>Close</button><button class="btn btn-primary btn-sm" id="pks-update">Share again</button>`
      : `<span class="pks-grow"></span><button class="btn btn-ghost btn-sm" data-pks-close>Close</button>`}
    </div>
    <div class="pks-actions" style="margin-top:6px"><span class="pks-grow pks-status" id="pks-st"></span></div>`);
  const st = box.querySelector('#pks-st');
  box.querySelector('#pks-copy')?.addEventListener('click', () => copyText(code, 'Code'));
  box.querySelector('#pks-copylink')?.addEventListener('click', () => copyText(link, 'Link'));
  box.querySelector('#pks-stop')?.addEventListener('click', async () => {
    try { await stopSharing(packId, code); ctx.onChange?.(); openPackShare(packId, packName, ctx); }
    catch (e) { setStatus(st, 'Could not stop sharing: ' + e.message, true); }
  });
  box.querySelector('#pks-update')?.addEventListener('click', async e => {
    e.target.disabled = true; setStatus(st, 'Saving the shared copy…');
    try { await sharePack(packId, ctx); ctx.onChange?.(); showToast('Shared copy updated', 'success'); openPackShare(packId, packName, ctx); }
    catch (err) { setStatus(st, err.message, true); e.target.disabled = false; }
  });
}

// A name with one of my students' first names in it (whole word)
const kidIn = (name, kids = []) => kids.find(k => k.length > 1 && new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(name)) || '';
// A school-year pack is named "Sam · Year 10": suggest "Year 10 Biology, Chemistry" instead
async function suggestName(packId, packName) {
  const year = packName.includes('·') ? packName.split('·').pop().trim() : packName;
  const subs = (await getDocs(collection(db, `content/${packId}/subjects`)).catch(() => null))?.docs
    .filter(d => !d.data().binned).map(d => d.data().name).filter(Boolean) || [];
  const s = subs.length > 3 ? `${subs.slice(0, 3).join(', ')} and more` : subs.join(', ');
  return (year && s && !year.toLowerCase().includes(s.toLowerCase()) ? `${year} ${s}` : year || s || packName).slice(0, 120);
}
async function firstShare(packId, packName, ctx) {
  const kids = ctx.childNames || [];
  const suggested = (packName.includes('·') || kidIn(packName, kids)) ? await suggestName(packId, packName) : packName;
  const box = dialog(`<h2><i data-icon="key-round"></i> Share "${esc(packName)}" with a code</h2>
    <p>You'll get a short code and link to give to other parents. Anyone with it can see what's in the pack and add their own copy to use with their children (each family's first shared pack is free; more need Plus). Your pack and your students' progress aren't affected.</p>
    <label class="pks-muted" for="pks-name" style="display:block;font-weight:600;margin:0 0 4px">Name other parents will see</label>
    <input class="pks-link" id="pks-name" maxlength="120" value="${esc(suggested)}" style="font-size:.92rem;padding:8px 10px;margin-bottom:4px">
    <p class="pks-muted" id="pks-name-note">${suggested !== packName ? `We've left out the name from "${esc(packName)}". ` : ''}Check it doesn't include your child's name, for example "Year 9 Science (Collingwood)".</p>
    <p class="pks-muted">Only the revision Lobe Limpet made is shared: notes, cheat sheets and questions. Sheets, photos and documents you uploaded are never shared, and questions with a picture you added are left out. They'll see your first name and initial.</p>
    <div class="pks-checks">
      <label><input type="checkbox" id="pks-ok1"> There are no names or personal details of my children or anyone else in it.</label>
      <label><input type="checkbox" id="pks-ok2"> I'm happy for other families to use it, and I'll stop sharing if the school asks me to.</label>
    </div>
    <div class="pks-actions"><span class="pks-grow pks-status" id="pks-st"></span><button class="btn btn-ghost btn-sm" data-pks-close>Cancel</button><button class="btn btn-primary btn-sm" id="pks-go"><i data-icon="key-round"></i> Make a code</button></div>`);
  const st = box.querySelector('#pks-st');
  box.querySelector('#pks-name').addEventListener('input', e => {
    const kid = kidIn(e.target.value, kids);
    const note = box.querySelector('#pks-name-note');
    note.innerHTML = kid ? `<span class="pks-off">"${esc(kid)}" is one of your children's names. Other parents will see this name.</span>` : 'Check it doesn\'t include your child\'s name, for example "Year 9 Science (Collingwood)".';
  });
  box.querySelector('#pks-go').onclick = async e => {
    if (!(box.querySelector('#pks-ok1').checked && box.querySelector('#pks-ok2').checked)) { setStatus(st, 'Tick both boxes to share.', true); return; }
    const shown = box.querySelector('#pks-name').value.trim();
    if (!shown) { setStatus(st, 'Give it a name other parents will see.', true); return; }
    const kid = kidIn(shown, kids);
    if (kid) { setStatus(st, `Take "${kid}" out of the name first: other parents will see it.`, true); box.querySelector('#pks-name').focus(); return; }
    e.target.disabled = true; setStatus(st, 'Making your code…');
    try { await sharePack(packId, ctx, shown); ctx.onChange?.(); openPackShare(packId, packName, ctx); }
    catch (err) { setStatus(st, err.message, true); e.target.disabled = false; }
  };
}

// Anyone's dialog (My packs → Got a code?)
// ctx: { uid, profile, plus, fields, beforeAdd() → bool, afterAdd(id), onChange() }
export function openGotPackCode(ctx, prefill = '') {
  const box = dialog(`<h2><i data-icon="key-round"></i> Got a code?</h2>
    <p>Type the pack code another parent gave you to see what's in it.</p>
    <input class="pks-input" id="pks-in" placeholder="PK-XXXXX" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(prefill)}">
    <div id="pks-found"></div>
    <div class="pks-actions"><span class="pks-grow pks-status" id="pks-st"></span><button class="btn btn-ghost btn-sm" data-pks-close>Cancel</button><button class="btn btn-primary btn-sm" id="pks-find">Find pack</button></div>`);
  const input = box.querySelector('#pks-in'), st = box.querySelector('#pks-st'), found = box.querySelector('#pks-found');
  input.focus();
  input.addEventListener('keydown', e => { if (e.key === 'Enter') box.querySelector('#pks-find').click(); });
  const find = async () => {
    const code = tidyPackCode(input.value);
    if (!isPackCode(code)) { setStatus(st, 'Pack codes look like PK-7KQ2M.', true); return; }
    input.value = code; setStatus(st, 'Looking…'); found.innerHTML = '';
    const d = await findPackCode(code);
    clearPendingPackCode();
    if (!d) { setStatus(st, 'No pack found with that code. Check it with whoever gave it to you.', true); return; }
    setStatus(st, '');
    const mine = d.ownerUid === ctx.uid;
    const fam = ctx.plus ? { state: 'plus' } : await familyFreeState(ctx.profile, ctx.uid, code);
    const free = fam.state;
    found.innerHTML = `<strong>${esc(d.name)}</strong>
      <p class="pks-muted" style="margin:4px 0 0">${esc(countsText(d.info))} · shared by ${esc(d.ownerName || 'a parent')}</p>
      ${outlineHtml(d)}
      ${mine ? '<p class="pks-muted" style="margin-top:8px">This is your own pack.</p>'
        : ctx.plus || free !== 'used' ? `<p class="pks-muted" style="margin-top:8px">You'll get your own copy in Revision packs${ctx.student ? ', on your Home page,' : ' to give to your students'} to change however you like.${ctx.plus ? '' : free === 'free' ? ' <strong>Your family\'s first shared pack is free.</strong> Plus lets you add as many as you like.' : ''}</p>`
        : `<p class="pks-muted" style="margin-top:8px">Your family has already added its free shared pack${fam.name ? ` ("${esc(fam.name)}"${fam.by ? `, added by ${esc(fam.by)}` : ''})` : ''}. Plus lets you add as many as you like, each yours to change however you like.</p>`}`;
    found.className = 'pks-found';
    const acts = box.querySelector('.pks-actions');
    acts.querySelector('#pks-find')?.remove();
    acts.querySelector('#pks-add')?.remove();
    if (mine) return;
    acts.insertAdjacentHTML('beforeend', `<button class="btn btn-primary btn-sm" id="pks-add"><i data-icon="plus"></i> ${free === 'free' ? 'Add my free pack' : 'Add to my packs'}${free === 'used' ? ' (Plus)' : ''}</button>`);
    acts.querySelector('#pks-add').onclick = async e => {
      if (free === 'used') { closeDialog(); showPlusUpsell('Adding more than one shared pack'); return; }
      if (ctx.beforeAdd && !(await ctx.beforeAdd())) return;
      e.target.disabled = true; setStatus(st, 'Adding your copy…');
      try {
        const r = await addFromCode(code, ctx);
        await ctx.afterAdd?.(r.id);
        closeDialog();
        showToast(`Added "${r.name}" to My packs: ${countsText(r.info)}.${ctx.student ? ' It\'s on your Home page.' : ` Next, give it to a ${ctx.giveLink?.includes('teacher') ? 'class' : 'student'} in ${ctx.giveLink?.includes('teacher') ? 'My classes' : 'My students'}.`}`, 'success');
        ctx.onChange?.();
      } catch (err) { setStatus(st, 'Could not add it: ' + err.message, true); e.target.disabled = false; }
    };
  };
  box.querySelector('#pks-find').onclick = find;
  if (prefill) find();
}
