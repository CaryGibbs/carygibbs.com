// ============================================================
// LOBE LIMPET: names that make content hard to use later
//   genericTopicName  "Revision sheet", "Test", "Notes": doesn't say what
//       the topic covers (weakest topics, coverage and tests all show topic
//       names, so "Rivers" is far more useful)
//   testLikePackName  "November tests", "Mock exams": a pack named after a
//       test; better one pack per school year, with tests added to it
// ============================================================

const GENERIC = /^(revision|revision (sheet|list|notes|guide|pack)|test|tests|notes|my notes|class notes|topic|topics|topic \d+|untitled|new topic|sheet|worksheet|homework|work|stuff|misc|other|general|assessment|exam|quiz)( \d+)?$/i;
export function genericTopicName(name) {
  return GENERIC.test(String(name || '').trim().replace(/[^a-z0-9 ]+/gi, ' ').replace(/\s+/g, ' ').trim());
}
export function testLikePackName(name) {
  const n = String(name || '');
  return /\b(test|tests|assessment|assessments|exam|exams|mocks?|end of (unit|term|year))\b/i.test(n) && !/^(gcse|a level|ks3)/i.test(n.trim());
}
// "This topic name doesn't say what it covers…" (or '' when it's fine)
export function topicNameHint(name) {
  return genericTopicName(name) ? `“${String(name).trim()}” doesn't say what it covers. Try the part of the course, like “Rivers” or “Cell structure”, so weak spots and tests are easy to see.` : '';
}
export function packNameHint(name) {
  return testLikePackName(name) ? 'Tip: name packs after the school year (like “Year 9”), not a test. Next term\'s tests can then go in the same pack, and everything stays in one place.' : '';
}
