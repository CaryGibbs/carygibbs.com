// Show me how, red words (FB-161): which words may be shown in red, and what the student gets.
// Run: node tools/worker-test/red-words.test.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const tmp = `${tmpdir()}/ai-proxy-red.mjs`;
writeFileSync(tmp, readFileSync(new URL('../../workers/ai-proxy.js', import.meta.url), 'utf8') + '\nexport { wrongWords, writeHints, hintCheckPrompt, hintPrompt };');
const W = await import(`file://${tmp}?${Date.now()}`);
let bad = 0; const is = (got, want, what) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? '  ✓' : '  ✗', what, ok ? '' : `got ${JSON.stringify(got)}`); };
const q = { type: 'mcq', question: 'Which describes arteries?', options: [{ text: 'They carry blood away from the heart', correct: true }, { text: 'They carry blood Towards the heart' }, { text: 'Veins' }, { text: 'They pump blood, and pump air' }] };
const w = (o, x, qq = q) => W.wrongWords(qq, o, x);
is(w('They carry blood towards the heart', 'towards'), 'Towards', "the option's own capitals are kept");
is(w('They carry blood Towards the heart', '"towards".'), 'Towards', 'quotes and full stops tidied');
is(w('They carry blood Towards the heart', 'to'), '', 'part of a word');
is(w('They carry blood Towards the heart', 'to the lungs'), '', "words that aren't there");
is(w('They carry blood Towards the heart', 'blood'), '', 'words also in the right option');
is(w('They carry blood Towards the heart', 'They carry blood Towards the'), '', 'most of the option');
is(W.wrongWords({ type: 'mcq', question: 'Name MgO', options: [{ text: 'Magnesium oxide', correct: true }, { text: 'Magnesium oxygen' }] }, 'Magnesium oxygen', 'oxygen'), 'oxygen', 'one word of a two-word option');
is(w('Veins', 'Veins'), '', 'a whole short option');
is(w('They pump blood, and pump air', 'pump'), '', 'there twice');
is(w('They carry blood away from the heart', 'away'), '', 'never on the right option');
is(w('They carry blood Towards the heart', 'towards', { ...q, question: 'Which of these is NOT true of arteries?' }), '', 'a NOT question');
// Written then checked: a doubtful one is dropped, the hints are kept
const good = { covered: true, note: '', steps: ['Think which way arteries take blood.', 'Picture the blood leaving with each beat.', 'It leaves the heart: away.'], wrong: [{ opt: 'They carry blood Towards the heart', why: 'That is veins.', words: 'Towards' }, { opt: 'They pump blood, and pump air', why: 'No.', words: 'pump air' }] };
const run = async check => {
  let n = 0, saved = null;
  globalThis.fetch = async (u, o) => { u = String(u);
    if (u.includes('anthropic')) return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(n++ ? check : good) }], usage: {} }));
    if (u.includes(':commit') && o.body.includes('hints/')) saved ||= o.body; return new Response('{}'); };
  const r = await W.writeHints({}, 'x', { p: 'p', s: 's', t: 't', q: 'q', qd: q, sig: 'z', topic: { name: 'T' }, subj: {}, mode: 'live', user: { uid: 'u' }, who: {} }).catch(e => { console.log(e); return { wrong: [] }; });
  return [r.status, r.wrong.map(x => x.words)];
};
is(await run({ ok: true, problems: [], badWords: [] }), ['ok', ['Towards', 'pump air']], 'both kept when the check agrees');
is(await run({ ok: true, problems: [], badWords: [2] }), ['ok', ['Towards', '']], 'a doubtful one dropped, hints kept');
is(await run({ ok: true, problems: [] }), ['ok', ['', '']], 'no answer about the words: none shown');
console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0);
