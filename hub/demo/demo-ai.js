/* ============================================================
   LOBE LIMPET DEMO: ready-made AI answers (no AI is ever called)
   demo-mode.js asks this for each AI request a demo page makes.
   window.LLDemoAI(task, requestBody) -> reply object, or null for
   "In the demo this shows a ready-made example…".

   Everything here is built only from Sam's own notes and mark schemes,
   so nothing is made up, and each one says it's a demo example:
   - marking: checks the answer against the mark scheme's key points
     (a quick word match, not the real marker)
   - learning: a point's explanation and a topic's cheat sheet, laid out
     from the notes (the real app writes fuller ones). Two topics have
     full cheat sheets saved in demo-data.js, like a real pack.
   - anything else (making revision from a sheet, reading test papers)
     says what it would do, with Start free.
   ============================================================ */
(function () {
  'use strict';
  var STOP = ' that this with from have they their them then than into when what which will would could should there these those about because while where more most some such only also each other your just like make made does done very much many over under after before being been were '.split(' ');
  function words(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9° ]+/g, ' ').split(/\s+/)
      .filter(function (w) { return w.length >= 4 && STOP.indexOf(' ' + w + ' ') === -1 && STOP.indexOf(w) === -1; })
      .map(function (w) { return w.slice(0, 5); });   // rough stem: "collides" ~ "collision"
  }
  function between(text, start, end) {
    var i = text.indexOf(start); if (i === -1) return '';
    var rest = text.slice(i + start.length), j = end ? rest.indexOf(end) : -1;
    return (j === -1 ? rest : rest.slice(0, j)).trim();
  }
  function promptOf(body) {
    var c = body && body.messages && body.messages[0] && body.messages[0].content;
    if (Array.isArray(c)) return c.map(function (b) { return b.text || ''; }).join('\n');
    return String(c || '');
  }

  // ── Written answers: the mark scheme's points, and which the answer mentions ──
  function marking(p) {
    var scheme = between(p, 'Mark scheme / model answer:', '\nStudent');
    var answer = between(p, "Student's answer:", '\n\nThis question');
    var outOf = Number((p.match(/worth (\d+) mark/) || [])[1]) || 1;
    var points = scheme.replace(/^key points:\s*/i, '').split(/\s*\d+\)\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!points.length) points = [scheme];
    var have = words(answer);
    var covered = [], missed = [];
    points.forEach(function (pt) {
      var w = words(pt), hit = w.filter(function (x) { return have.indexOf(x) !== -1; }).length;
      (w.length && hit / w.length >= 0.5 ? covered : missed).push(pt);
    });
    var score = Math.min(outOf, covered.length);
    var fb = 'Demo example: this is a quick check of your answer against the mark scheme, not the real marker. ' +
      (covered.length ? 'You made ' + covered.length + ' of the ' + points.length + ' key points' + (missed.length ? '; to add: ' + missed[0].charAt(0).toLowerCase() + missed[0].slice(1) + '.' : '. Well done.') : 'It didn’t match the key points yet: try ' + points[0].charAt(0).toLowerCase() + points[0].slice(1) + '.') +
      ' In the app, every written answer is marked properly, like a teacher would.';
    var r = { score: score, outOf: outOf, feedback: fb };
    if (/"covered"/.test(p)) { r.covered = covered; r.missed = missed; r.toFull = missed.length ? 'Add: ' + missed.join('; ') + '.' : 'Nothing to add: that would get full marks.'; }
    return r;
  }

  // ── Learning: one point explained, from the notes ──
  function pointNote(p) {
    var term = between(p, 'Point to explain:', '\n').replace(/\s*\(in the section.*$/, '');
    var says = between(p, 'What their notes say:', '\n');
    var others = between(p, 'Other points in this topic (for context only):', '\n\n').split('\n')
      .map(function (l) { return l.replace(/^-\s*/, '').trim(); }).filter(function (l) { return l && l !== '(none)'; }).slice(0, 3);
    window.LLDemo && window.LLDemo.note('Demo example, laid out from Sam’s notes. In the app each point gets a fuller explanation, an example and an exam tip.');
    return { simple: term + ': ' + says, keyFacts: [says].concat(others),
      check: { question: 'In your own words, what is meant by “' + term + '”?', answer: says } };
  }

  // ── Learning: a topic's cheat sheet, from the notes ──
  function cheatSheet(p) {
    var lines = between(p, 'Their revision notes:', '\n\nMake').split('\n').map(function (l) { return l.replace(/^-\s*/, '').trim(); }).filter(Boolean);
    var groups = {}, order = [], terms = [];
    lines.forEach(function (l) {
      var m = l.match(/^\[(.+?)\]\s*(.*)$/), g = m ? m[1] : 'Key points', rest = m ? m[2] : l;
      var k = rest.indexOf(': ');
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push(rest);
      if (k > 0) terms.push({ term: rest.slice(0, k), definition: rest.slice(k + 2) });
    });
    window.LLDemo && window.LLDemo.note('Demo example, laid out from Sam’s notes. In the app, cheat sheets add memory aids, exam tips and common mistakes.');
    return { summary: 'The key points for this topic, on one page.', sections: order.map(function (g) { return { heading: g, points: groups[g] }; }),
      keyTerms: terms.slice(0, 10) };
  }

  window.LLDemoAI = function (task, body) {
    var p = promptOf(body);
    if (task === 'marking' || /Student's answer:/.test(p)) return marking(p);
    if (/Point to explain:/.test(p)) return pointNote(p);
    if (/cheat sheet/i.test(p) && /Their revision notes:/.test(p)) return cheatSheet(p);
    return null;
  };
})();
