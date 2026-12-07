// ============================================================
// LOBE LIMPET: which level to write for (GCSE, A level, KS3, Year 6 SATs...)
// Small and import-free, so any page can use it (topic-wizard.js, learn.js,
// card-length.js). Moved out of topic-wizard.js on 7 Dec 2026.
// ============================================================

// The level to write for, read from the context ("A level AQA Economics: …").
// Defaults to GCSE, as before.
export function levelOf(context = '') {
  const c = String(context);
  if (/\bAS[ -][Ll]evel\b/.test(c)) return 'AS level';
  if (/\bA[ -][Ll]evel\b/.test(c)) return 'A level';
  // Beyond GCSE (the context starts with the subject's level, e.g. "Driving DVSA Driving Theory Test: Road signs")
  if (/^Driving\b|driving theory|theory test/i.test(c)) return 'driving theory test';
  if (/^Professional\b/.test(c)) return 'professional qualification';
  if (/^University\b/.test(c)) return 'university';
  // Year 6 / end of primary (England's KS2 SATs): written for 10 and 11 year olds
  if (/\bKS2\b|\bYear 6\b|\bSATs\b/i.test(c)) return 'Year 6 (KS2 SATs)';
  if (/\bKS3\b/.test(c)) return 'KS3';
  if (/^National 5\b/.test(c)) return 'National 5';
  if (/^Higher\b/.test(c)) return 'SQA Higher';
  return 'GCSE';
}

// Who that is, for AI prompts: "UK A level student (aged 16 to 18)"
const AGES = { 'Year 6 (KS2 SATs)': '10 to 11', KS3: '11 to 14', GCSE: '14 to 16', 'National 5': '14 to 16', 'AS level': '16 to 18', 'A level': '16 to 18', 'SQA Higher': '16 to 18' };
export function studentFor(level = 'GCSE') {
  const ages = AGES[level];
  return ages ? `UK ${level} student (aged ${ages})` : `student preparing for a ${level}`;
}
