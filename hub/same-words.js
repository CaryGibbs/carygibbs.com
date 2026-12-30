/* ── Same meaning: everyday words that can stand in for each other ──
   Used by fading words (fade-core.js) for notes and flashcards, never quotes:
   "quicker" for "faster" counts. English only.
   Picked by hand, not from a thesaurus, because exams care about the exact term.
   Rules for adding a line:
   - each word can replace any other on its line in nearly any sentence
   - same form on each line (faster / quicker, never fast / quicker)
   - nothing with a special meaning in a subject: no speed / velocity, weight / mass,
     power / force, heat / temperature, normal, area, odd, right, significant, error; and no word from a
     set phrase (large intestine, closed system, active transport). */
const LINES = `
fast quick
faster quicker
fastest quickest
quickly rapidly swiftly
bigger larger
biggest largest
begin start
begins starts
began started
beginning starting
make create produce
makes creates produces
made created produced
making creating producing
get obtain
gets obtains
got obtained
need require
needs requires
needed required
use utilise utilize
uses utilises utilizes
stop prevent
stops prevents
stopped prevented
stopping preventing
happen occur
happens occurs
happened occurred
happening occurring
increase rise
increases rises
increasing rising
decrease fall
decreases falls
decreasing falling
decrease reduce
decreases reduces lowers
decreased reduced lowered
decreasing reducing lowering
connect link join
connects links joins
connected linked joined
connecting linking joining
give provide
gives provides
gave provided
given provided
giving providing
keep maintain
keeps maintains
kept maintained
keeping maintaining
help assist
helps assists
helped assisted
helping assisting
let allow permit
lets allows permits
try attempt
tries attempts
tried attempted
trying attempting
choose pick select
chooses picks selects
chose picked selected
chosen picked selected
choosing picking selecting
build construct
builds constructs
built constructed
buy purchase
buys purchases
bought purchased
buying purchasing
carries transports
carried transported
carrying transporting
damage harm
damages harms
damaged harmed
damaging harming
usually generally typically
often frequently
nearly almost
completely entirely totally fully
mainly mostly largely
approximately roughly about
maybe perhaps possibly
therefore thus hence so
but however
because since
while whilst
although though
until till
among amongst
towards toward
below beneath under
inside within
near close
nearer closer
nearest closest
enough sufficient
whole entire
kind type sort
kinds types sorts
wrong incorrect
incorrectly wrongly
rich wealthy
richer wealthier
scared afraid frightened
clever intelligent smart
sad unhappy
ill sick unwell
children kids
child kid
`;
const lines = LINES.trim().split('\n').map(l => l.trim().split(/\s+/));
const where = new Map();
lines.forEach((l, i) => l.forEach(w => { if (!where.has(w)) where.set(w, new Set()); where.get(w).add(i); }));

// Both words lower case and without punctuation
export function sameMeaning(a, b) {
  if (a === b) return false;
  const x = where.get(a), y = where.get(b);
  return !!x && !!y && [...x].some(i => y.has(i));
}
export const sameWordLines = lines;   // for the tests
