// ============================================================
// LOBE LIMPET: which look and default colours suit a student (no imports,
// so auth.js can use it on every page). looks.js passes autoLook on.
// ============================================================
// The look that fits their level (or school year)
export function autoLook(profile = {}) {
  const level = profile.studyProfile?.level || '';
  const year = String(profile.schoolYear || '');
  if (level === 'Year 6' || /^Year [1-6]$/.test(year) || /^P[1-7]$/.test(year)) return 'play';
  if (['A level', 'Higher', 'Other'].includes(level) || /^Year 1[23]$/.test(year) || /^S[56]$/.test(year) || /college|university/i.test(year)) return 'focus';
  if (!level && !year && profile.ageBand === '16+') return 'focus';
  return 'core';
}
// Default colour theme for each look, only used when they haven't chosen one.
// Light for everyone (Cary, 23 Dec 2026); dark themes are a choice in Profile
export const DEFAULT_THEME = { play: 'light', core: 'light', focus: 'light' };
export const defaultTheme = (profile = {}) => DEFAULT_THEME[profile.look] || DEFAULT_THEME[autoLook(profile)];
