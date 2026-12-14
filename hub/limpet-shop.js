// ═══════════════════════════════════════════════════════════
// YOUR LIMPET on the Profile page: dress up your limpet with what you've
// unlocked, and spend pearls in the shell shop (shop.js has the catalogue
// and drawing; firestore.rules checks every purchase).
//   mountLimpetShop(box, { uid, profile, level, look, preview, onChange })
// ═══════════════════════════════════════════════════════════
import { db } from './firebase-config.js?v=20261214u';
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { KINDS, CATALOGUE, item, owns, wornLimpet, pearlBalance, limpetSvg, avatarHtml, pearlIcon, limpetIsPicture, PERK_TEXT,
         PEARLS_PER_LEVEL, PEARLS_PER_BADGE } from './shop.js?v=20261214u';

const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toast = (m, t) => window.showToast && window.showToast(m, t);

const CSS = `
.ls-top { display: flex; align-items: center; gap: 18px; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 14px 18px; margin-bottom: 12px; }
.ls-pool { width: 136px; height: 128px; border-radius: 18px; display: grid; place-items: center; flex-shrink: 0; overflow: hidden; }
.ls-info { flex: 1; min-width: 0; }
.ls-pearls { font-family: var(--font-heading); font-size: 1.35rem; font-weight: 800; display: flex; align-items: center; gap: 8px; }
.ls-how { font-size: 0.84rem; color: var(--color-text-muted); margin: 4px 0 8px; }
.ls-toggle { display: flex; align-items: center; gap: 8px; font-size: 0.86rem; cursor: pointer; }
.ls-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.ls-tab { border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); border-radius: 999px; padding: 6px 14px; font: inherit; font-family: var(--font-ui); font-size: 0.85rem; font-weight: 700; cursor: pointer; }
.ls-tab.on { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary); }
.ls-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }
.ls-item { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 6px 8px; border: 2px solid var(--color-border); border-radius: var(--radius-card); background: var(--color-surface); color: var(--color-text); cursor: pointer; font: inherit; font-family: var(--font-ui); text-align: center; }
.ls-item:hover { border-color: var(--color-primary); }
.ls-item.worn { border-color: var(--color-primary); box-shadow: 0 0 0 3px var(--color-primary-glow); }
.ls-item.locked .ls-prev { filter: grayscale(.85); opacity: .55; }
.ls-prev { height: 62px; display: grid; place-items: center; }
.ls-name { font-size: 0.8rem; font-weight: 700; line-height: 1.2; }
.ls-state { font-size: 0.74rem; color: var(--color-text-muted); display: flex; align-items: center; gap: 4px; }
.ls-state.can { color: var(--color-text); font-weight: 700; }
.ls-title-chip { font-size: 0.78rem; font-weight: 700; padding: 6px 10px; border-radius: 999px; background: var(--color-surface-2); max-width: 100%; }
@media (max-width: 600px) { .ls-top { flex-direction: column; text-align: center; } .ls-pearls { justify-content: center; } .ls-toggle { justify-content: center; } }
`;

export function mountLimpetShop(box, { uid, profile, level, look, preview = false, rankColour = null, perks = new Set(), onChange = () => {} }) {
  if (!document.getElementById('ls-css')) { const s = document.createElement('style'); s.id = 'ls-css'; s.textContent = CSS; document.head.appendChild(s); }
  let kind = 'shell';
  let busy = false;

  const draw = () => {
    const worn = wornLimpet(profile, level, perks);
    const bal = pearlBalance(profile, level);
    const pic = limpetIsPicture(profile, look);
    // Rank shells show from 5 levels before; family perks only if you have them
    const items = CATALOGUE.filter(c => c.kind === kind && (!c.rank || owns(profile, level, c.id) || c.level <= level + 5)
      && (!c.perk || owns(profile, level, c.id, perks)));
    box.innerHTML = `
      <div class="ls-top">
        <div class="ls-pool" style="background:${item(worn.bg)?.colour || '#d6eff2'}">${limpetSvg(worn, { size: 124 })}</div>
        <div class="ls-info">
          <div class="ls-pearls">${pearlIcon(24)} ${bal.toLocaleString('en-GB')} pearl${bal === 1 ? '' : 's'}</div>
          <p class="ls-how">You get ${PEARLS_PER_LEVEL} pearls for every level, ${PEARLS_PER_BADGE} for every badge and more for Tide Tasks on Home. They're just for fun: spend them on your limpet. Some things unlock as you level up.</p>
          <label class="ls-toggle"><input type="checkbox" id="ls-pic"${pic ? ' checked' : ''}${preview ? ' disabled' : ''}> Use my limpet as my profile picture</label>
        </div>
      </div>
      <div class="ls-tabs" role="tablist">${KINDS.map(k => `<button type="button" class="ls-tab${k.id === kind ? ' on' : ''}" data-kind="${k.id}" role="tab" aria-selected="${k.id === kind}">${k.name}</button>`).join('')}</div>
      <div class="ls-grid">${items.map(it => cardHtml(it, worn, bal)).join('')}</div>`;
    box.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; draw(); });
    box.querySelectorAll('[data-item]').forEach(b => b.onclick = () => choose(b.dataset.item));
    const cb = box.querySelector('#ls-pic');
    if (cb) cb.onchange = () => save({ limpet: { ...cleanLimpet(), on: cb.checked } }, cb.checked ? 'Your limpet is your picture' : 'Back to your initials');
  };

  function cardHtml(it, worn, bal) {
    const have = owns(profile, level, it.id, perks);
    const isWorn = worn[it.kind] === it.id;
    let prev;
    if (it.kind === 'frame' || it.kind === 'bg') prev = avatarHtml({ size: 52, rankColour, picture: true, limpet: { ...worn, [it.kind]: it.id } });
    else if (it.kind === 'title') prev = `<span class="ls-title-chip">${it.id === 't_none' ? '—' : esc(it.name)}</span>`;
    else prev = limpetSvg({ ...worn, [it.kind]: it.id }, { size: 64, still: true, label: it.name });
    const state = isWorn ? 'Wearing ✓'
      : have && it.perk ? PERK_TEXT[it.perk]
      : have ? 'Tap to wear'
      : it.level ? `🔒 Level ${it.level}`
      : `${pearlIcon(13)} ${it.price}`;
    const canBuy = !have && it.price && bal >= it.price;
    const cls = ['ls-item', isWorn ? 'worn' : '', !have && !canBuy ? 'locked' : ''].join(' ');
    return `<button type="button" class="${cls}" data-item="${it.id}" title="${esc(it.note || it.name)}">
      <span class="ls-prev">${prev}</span><span class="ls-name">${esc(it.name)}</span>
      <span class="ls-state${canBuy ? ' can' : ''}">${state}</span></button>`;
  }

  // What's worn, as saved (only ids from the catalogue)
  function cleanLimpet() {
    const w = wornLimpet(profile, level, perks);
    const out = {};
    KINDS.forEach(k => { out[k.id] = w[k.id]; });
    if (typeof profile.limpet?.on === 'boolean') out.on = profile.limpet.on;
    return out;
  }

  async function save(changes, msg) {
    if (preview) { toast('This is their limpet: only they can change it.', 'info'); draw(); return false; }
    if (busy) return false;
    busy = true;
    const before = { limpet: profile.limpet, shopOwned: profile.shopOwned, pearlsSpent: profile.pearlsSpent, level: profile.level, lastBuy: profile.lastBuy };
    Object.assign(profile, changes); draw(); onChange(profile);
    try {
      await updateDoc(doc(db, 'users', uid), changes);
      if (msg) toast(msg, 'success');
      return true;
    } catch (e) {
      Object.assign(profile, before); draw(); onChange(profile);
      toast('Could not save. Try again.', 'error');
      return false;
    } finally { busy = false; }
  }

  async function choose(id) {
    const it = item(id); if (!it) return;
    const worn = cleanLimpet();
    if (owns(profile, level, id, perks)) {
      if (worn[it.kind] === id) return;
      await save({ limpet: { ...worn, [it.kind]: id } }, `${it.name} on`);
      return;
    }
    if (it.level) { toast(`${it.name} unlocks at level ${it.level}. Keep going!`, 'info'); return; }
    if (preview) { toast('Only they can spend their pearls.', 'info'); return; }
    const bal = pearlBalance(profile, level);
    if (bal < it.price) { toast(`You need ${it.price - bal} more pearls for ${it.name}. Level up and earn badges to get more.`, 'info'); return; }
    if (!confirm(`Get ${it.name} for ${it.price} pearls?\nYou'll have ${bal - it.price} left.`)) return;
    const ok = await save({
      shopOwned: [...(profile.shopOwned || []), id],
      pearlsSpent: (profile.pearlsSpent || 0) + it.price,
      lastBuy: id,
      level,                                   // the rules check pearls against your level
      limpet: { ...worn, [it.kind]: id },
    }, `${it.name} is yours!`);
    if (!ok) return;
  }

  draw();
}
