// ============================================================
// Lobe Limpet: where a pack comes from, as a small label (Dec 2026)
// Lobe Limpet pack · your own pack · made by the student · their
// flashcards · from their teacher · shared · another parent's.
// Used on the parent's student page (parent-progress.js has its own copy
// of these rules), parent Settings → Revision packs, and the student's Home.
// ============================================================

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// d: the pack's content doc (or null). student: the student's record.
// viewer: 'parent' (labels about the student) or 'student' (labels about "you")
export function packKindOf(id, d, { student = {}, studentUid = '', parentUid = '', viewer = 'parent' } = {}) {
  const first = String(student.name || 'Student').split(' ')[0];
  const me = viewer === 'student';
  const classIds = new Set(Object.values(student.classPacks || {}).flat());
  if (id && id === student.myPackId) return { k: 'cards', label: me ? 'Your flashcards' : `${first}'s flashcards` };
  if (!d) return null;
  if (d.visibility === 'official' || !d.ownerUid) return { k: 'official', label: 'Lobe Limpet pack' };
  if (d.visibility === 'library') return { k: 'library', label: 'Shared pack' };
  // Who made it comes first: a parent who is also a teacher has their own packs in a class too
  if (d.ownerUid === studentUid) return { k: 'student', label: me ? 'Made by you' : `Made by ${first}` };
  if (!me && d.ownerUid === parentUid) return { k: 'mine', label: 'Your own pack' };
  const parents = [student.parentUid, ...(student.guardianIds || [])].filter(Boolean);
  if (parents.includes(d.ownerUid)) return { k: me ? 'mine' : 'other', label: me ? 'From your parent' : 'Made by another parent' };
  if (classIds.has(id)) return { k: 'teacher', label: me ? 'From your teacher' : 'From their teacher' };
  return { k: 'other', label: me ? 'Shared with you' : 'Shared with them' };
}

export function packTagHtml(kind) {
  return kind ? `<span class="pk-tag pk-tag-${kind.k}">${esc(kind.label)}</span>` : '';
}

// Text in the theme's own colour on a light tint, so it reads on light and dark looks
export const PACK_TAG_CSS = `
.pk-tag { display: inline-block; vertical-align: 1px; margin-left: 6px; padding: 1px 7px; border-radius: 999px; font: 600 .68rem var(--font-ui, system-ui); white-space: nowrap;
  color: var(--color-text, #1c1917); background: color-mix(in srgb, var(--pk, #888) 16%, transparent); border: 1px solid color-mix(in srgb, var(--pk, #888) 40%, transparent); }
.pk-tag-official { --pk: #1f8a9a; } .pk-tag-mine { --pk: #d97706; } .pk-tag-student { --pk: #7c3aed; }
.pk-tag-cards { --pk: #2563eb; } .pk-tag-teacher { --pk: #0e9f6e; } .pk-tag-library, .pk-tag-other { --pk: #8a8178; }
`;
export function addPackTagCss() {
  if (document.getElementById('pk-tag-css')) return;
  const s = document.createElement('style'); s.id = 'pk-tag-css'; s.textContent = PACK_TAG_CSS; document.head.appendChild(s);
}
