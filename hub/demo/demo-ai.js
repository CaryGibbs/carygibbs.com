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
   - making revision (topics for a subject or from a sheet, notes and
     questions): from the official AQA packs in demo-content.js where it's
     one of those, otherwise from the words given; each says it's an example
   - anything else (reading photos and test papers) says what it would do,
     with Start free.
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

  // ── Making revision: ready-made examples instead of a dead end ──
  // Built from the official AQA packs in demo-content.js where the subject or
  // topic is one of them, and otherwise from the words given (a sheet's lines,
  // or topics typed), so what comes back is always real content, labelled as a demo.
  var OFFICIAL = function () { return window.__DEMO_CONTENT || {}; };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  function officialSubject(text) {
    var t = norm(text), all = OFFICIAL(), hit = null;
    Object.keys(all).forEach(function (k) { if (!hit && t.indexOf(norm(k)) !== -1) hit = k; });
    return hit;
  }
  function officialTopic(name) {
    var n = norm(name), all = OFFICIAL(), best = null;
    if (!n) return null;
    Object.keys(all).forEach(function (k) {
      all[k].forEach(function (t) {
        var tn = norm(t.name);
        if (!best && (tn === n || n.indexOf(tn) === 0 || (tn.length > 6 && n.indexOf(tn) !== -1))) best = t;
      });
    });
    return best;
  }
  var demoNote = function (msg) { window.LLDemo && window.LLDemo.note(msg); };

  // When the demo can't write about a topic (anything not in the four packs, or words it can't
  // turn into notes), it never stops: it uses the nearest ready-made topic (by shared words), or
  // one of Sam's, and says so plainly. In the app, notes and questions are written for the topic itself.
  var STAND_INS = ['Rates of reaction', 'The living world', 'Cell biology', 'Probability', 'The challenge of natural hazards', 'Infection and response'];
  function standIn(name) {
    var words = norm(name).split(' ').filter(function (w) { return w.length > 3; }), all = OFFICIAL(), best = null, score = 0;
    Object.keys(all).forEach(function (k) { all[k].forEach(function (t) {
      var tw = norm(t.name + ' ' + (t.kp || []).map(function (g) { return g.group; }).join(' ')), sc = words.filter(function (w) { return tw.indexOf(w) !== -1; }).length;
      if (sc > score && (t.qs || []).length) { score = sc; best = t; }
    }); });
    if (!best) {
      var h = 0; String(name).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
      var pick = STAND_INS[h % STAND_INS.length];
      Object.keys(all).forEach(function (k) { all[k].forEach(function (t) { if (t.name === pick) best = t; }); });
    }
    return best;
  }
  var lastStandIn = null;
  // The stand-in's notes, with the first section saying where they're from (so it shows on the topic too)
  function standInNotes(asked, used) {
    standInNote(asked, used); lastStandIn = used.name;
    var kp = JSON.parse(JSON.stringify(used.kp || []));
    if (kp[0]) kp[0].group = 'Demo example, from “' + used.name + '”: ' + kp[0].group;
    return kp;
  }
  function standInNote(asked, used) {
    demoNote('Demo example: the demo can’t write new notes, so “' + (asked || 'this topic').slice(0, 40) + '” shows our ready-made “' + used.name + '” notes and questions, to show how it works. In the app, they’re written for your topic.');
  }

  // The topics for a subject: what was typed, or the official course topics
  function subjectTopics(p) {
    var typed = between(p, 'The parent typed what the student is revising (between the lines of dashes):\n-----\n', '\n-----');
    if (typed) {
      demoNote('Demo example: the topics you typed, tidied into a list.');
      return typed.split('\n').map(function (l) { return l.replace(/^[\s\-•*\d.)]+/, '').trim(); }).filter(Boolean).slice(0, 12)
        .map(function (n) { var o = officialTopic(n); return { name: o ? o.name : n.charAt(0).toUpperCase() + n.slice(1), existing: '', about: '' }; });
    }
    var subj = officialSubject(between(p, 'set up revision for', '.') || p);
    if (!subj) {
      var course = (between(p, 'set up revision for', '.') || 'this subject').trim();
      demoNote('Demo example: the demo only knows the topics for Biology, Chemistry, Geography and Maths, so these are example topics. In the app, it lists ' + course + '’s real topics, or type your own.');
      return ['First example topic', 'Second example topic', 'Third example topic'].map(function (n) { return { name: n, existing: '', about: '' }; });
    }
    demoNote('Demo example: the topics from our ready-made AQA ' + subj + ' pack.');
    return OFFICIAL()[subj].map(function (t) { return { name: t.name, existing: '', about: (t.kp || []).map(function (g) { return g.group; }).slice(0, 4).join(', ') }; });
  }

  // The topics on a sheet: its headings, with the lines under each
  function sheetTopics(p) {
    var lines = between(p, 'Document:\n', '').split('\n').map(function (l) { var m = l.match(/^\[(\d+)\]\s?(.*)$/); return m ? { n: +m[1], t: m[2].trim() } : null; }).filter(Boolean);
    var isHead = function (t) { return t && t.length < 70 && !/:\s*\S/.test(t) && !/^[-•*]/.test(t) && /[a-z]/i.test(t) && !/\.$/.test(t); };
    var topics = [], cur = null;
    lines.forEach(function (l, i) {
      var next = lines[i + 1];
      if (isHead(l.t) && next && !isHead(next.t)) { cur = { name: l.t.replace(/:$/, '').replace(/^(topic|unit)\s*\d+[:.\s-]*/i, ''), from: l.n, to: l.n }; topics.push(cur); }
      else if (cur && l.t) cur.to = l.n;
    });
    if (!topics.length) {
      var first = (lines.filter(function (l) { return l.t; })[0] || { t: 'Your sheet' }).t.replace(/[:.]$/, '').slice(0, 60);
      demoNote('Demo example: no headings found, so the whole sheet is one topic. In the app, it splits a sheet the way a teacher would.');
      return [{ name: first, existing: '', lines: (lines[0] ? lines[0].n : 1) + '-' + (lines.length ? lines[lines.length - 1].n : 1), about: '' }];
    }
    demoNote('Demo example: topics found from the headings on the sheet.');
    return topics.slice(0, 12).map(function (t) { return { name: t.name, existing: '', lines: t.from + '-' + t.to, about: '' }; });
  }

  // Notes for a topic: the official pack's, when it's one of them
  function researchNotes(p) {
    var name = between(p, 'Topic:', '\n').replace(/\.\s*Cover:.*$/, '');
    var o = officialTopic(name.replace(/^.*?:\s*/, '')) || officialTopic(name);
    if (!o) { var u = standIn(name); return standInNotes(name.replace(/^.*?:\s*/, ''), u); }
    demoNote('Demo example: notes from our ready-made AQA pack. In the app they’re written for any subject you choose.');
    return o.kp;
  }

  // Notes from a sheet or pasted words: its "term: explanation" lines, under its headings
  function sheetNotes(p) {
    var text = between(p, '\nContent:\n', '');
    var groups = [], cur = null;
    text.split('\n').forEach(function (l) {
      l = l.replace(/^\[\d+\]\s?/, '').trim(); if (!l) return;
      var m = l.replace(/^[-•*]\s*/, '').match(/^(.{2,60}?)\s*(?::|–| - )\s+(.{6,})$/);
      if (m) { if (!cur) { cur = { group: 'Key points', points: [] }; groups.push(cur); } cur.points.push({ term: m[1], explanation: m[2] }); }
      else if (l.length < 70) { cur = { group: l.replace(/:$/, ''), points: [] }; groups.push(cur); }
    });
    groups = groups.filter(function (g) { return g.points.length; });
    if (!groups.length) { var where = between(p, 'Where this will be saved:', '(').trim(), u = standIn(where || text.slice(0, 80)); return standInNotes(where.replace(/^.*?:\s*/, '') || 'your sheet', u); }
    demoNote('Demo example: notes taken from the sheet as it’s written. In the app, notes also explain anything the sheet only lists.');
    return groups;
  }

  // Questions from notes: the official pack's for that topic, or simple ones from the notes themselves
  function questionsFrom(p) {
    var content = between(p, 'Revision content:\n', '');
    var pts = [];
    content.split('\n').forEach(function (l) { var k = l.indexOf(': '); if (k > 0 && l.indexOf('## ') !== 0) pts.push({ term: l.slice(0, k).trim(), def: l.slice(k + 2).trim() }); });
    // The official topic whose notes these are
    var all = OFFICIAL(), match = null;
    Object.keys(all).forEach(function (s) { all[s].forEach(function (t) {
      if (match) return;
      var terms = []; (t.kp || []).forEach(function (g) { (g.points || []).forEach(function (q) { terms.push(q.term); }); });
      var same = pts.filter(function (x) { return terms.indexOf(x.term) !== -1; }).length;
      if (pts.length && same >= Math.min(3, pts.length)) match = t;
    }); });
    if (match) {
      demoNote(match.name === lastStandIn
        ? 'Demo example: the demo can’t write new notes, so this topic has our ready-made “' + match.name + '” notes and questions, to show how it works. In the app, they’re written for your topic.'
        : 'Demo example: questions from our ready-made AQA pack. The full pack has 30 or more for each topic.');
      return match.qs;
    }
    if (pts.length < 2) { var u = standIn(between(p, 'question writer for ', '.') || content.slice(0, 80)); return u.qs; }
    demoNote('Demo example: simple questions made from these notes. In the app they’re exam-style, with written answers too.');
    var qs = [], used = 0;
    var others = function (i, n) { var o = []; for (var j = 1; o.length < n && j < pts.length; j++) o.push(pts[(i + j) % pts.length]); return o; };
    for (var i = 0; i < pts.length && qs.length < 10; i++) {
      var x = pts[i], kind = pts.length < 4 ? 1 + (i % 2) : i % 3;
      if (kind === 0) {
        var opts = others(i, 3).map(function (o) { return { text: o.term, correct: false }; });
        opts.splice(i % 4, 0, { text: x.term, correct: true });
        qs.push({ type: 'mcq', question: 'Which term means: ' + x.def.replace(/\.$/, '') + '?', options: opts, explanation: x.term + ': ' + x.def });
      } else if (kind === 1) {
        var wrong = !!(i % 2), y = others(i, 1)[0];
        qs.push({ type: 'tf', question: x.term + ': ' + (wrong ? y.def : x.def), answer: !wrong, explanation: x.term + ': ' + x.def });
      } else {
        qs.push({ type: 'fill', sentence: '_____: ' + x.def, answer: x.term, alternatives: [] });
      }
      if (pts.length < 4 && kind === 1) qs.push({ type: 'fill', sentence: '_____: ' + x.def, answer: x.term, alternatives: [] });
      used++;
    }
    if (pts.length >= 4) qs.push({ type: 'match', instruction: 'Match each term to what it means', pairs: pts.slice(0, 4).map(function (x) { return { left: x.term, right: x.def.length > 70 ? x.def.slice(0, 67) + '…' : x.def }; }) });
    return qs;
  }

  // An example sheet to try "From a sheet" without a photo (subject-builder.js shows the
  // button in the demo): a knowledge organiser made from the official pack's notes when
  // the subject is one of them, otherwise a short Physics one written for the demo.
  window.LLDemoExampleSheet = function (subjectName) {
    var subj = officialSubject(subjectName);
    if (subj) {
      var out = [subj + ' knowledge organiser (example)', ''];
      OFFICIAL()[subj].slice(0, 3).forEach(function (t) {
        out.push(t.name);
        var pts = []; (t.kp || []).forEach(function (g) { (g.points || []).forEach(function (q) { pts.push(q); }); });
        pts.slice(0, 5).forEach(function (q) { out.push('- ' + q.term + ': ' + q.explanation); });
        out.push('');
      });
      return out.join('\n').trim();
    }
    return ['Physics: Energy knowledge organiser (example)', '',
      'Energy stores',
      '- Kinetic store: energy an object has because it is moving.',
      '- Gravitational potential store: energy an object has because of its height above the ground.',
      '- Elastic potential store: energy stored when an object is stretched or squashed.',
      '- Thermal store: energy an object has because of its temperature.', '',
      'Energy transfers',
      '- Conservation of energy: energy cannot be created or destroyed, only transferred between stores.',
      '- Wasted energy: energy transferred to stores that are not useful, often the thermal store of the surroundings.',
      '- Efficiency: useful output energy divided by total input energy.', '',
      'Power',
      '- Power: the rate at which energy is transferred, measured in watts.',
      '- One watt: one joule of energy transferred every second.',
      '- Power equation: power equals energy transferred divided by time.'].join('\n');
  };

  // Flashcards from key points: a question for the front, and a shorter answer
  function itemsOf(p, label) { try { return JSON.parse(between(p, label, '')); } catch (e) { return null; } }
  function cardQuestions(p) {
    var items = itemsOf(p, 'Items:\n'); if (!items) return null;
    return { items: items.map(function (it) {
      var pt = String(it.point || '').trim(), sec = String(it.section || '').trim();
      var q = /^(what|why|how|when|where|which|who)\b/i.test(pt) ? pt : 'What is meant by “' + pt + '”?';
      return { id: it.id, q: q };
    }) };
  }
  function shortAnswers(p) {
    var items = itemsOf(p, 'Flashcards:\n'); if (!items) return null;
    return { items: items.map(function (it) {
      var w = String(it.answer || '').replace(/\s+/g, ' ').trim().split(' ');
      var s = w.slice(0, 14).join(' ').replace(/[,;:]$/, '') + (w.length > 14 ? '…' : '');
      var k = w.filter(function (x) { return x.replace(/[^a-z]/gi, '').length > 4; }).slice(0, 3).join(' ').replace(/[,.;:]/g, '');
      return { id: it.id, s: s, k: k || w.slice(0, 3).join(' ') };
    }) };
  }

  // A marked test paper: the demo can't read one, so it gives made-up marks across the
  // student's own topics (clearly labelled), to show the results screen it leads to
  function paperExample(p) {
    var list = between(p, '(id: name):\n', '\n\n').split('\n').map(function (l) { var k = l.indexOf(': '); return k > 0 ? { id: l.slice(0, k).trim(), name: l.slice(k + 2) } : null; }).filter(Boolean);
    var inTest = list.filter(function (t) { return /\(in this test\)/.test(t.name); });
    var use = (inTest.length ? inTest : list).slice(0, 4);
    if (!use.length) use = [{ id: '', name: '' }];
    var plan = [[2, 2, 'recall', ''], [3, 4, 'explanation', 'incomplete'], [1, 1, 'recall', ''], [2, 3, 'calculation', 'slip'], [4, 6, 'writing', 'incomplete'],
                [0, 2, 'recall', 'knowledge'], [3, 3, 'graphs', ''], [1, 3, 'explanation', 'misread'], [2, 2, 'practical', ''], [2, 4, 'explanation', 'knowledge']];
    var qs = plan.map(function (x, i) { var t = use[i % use.length]; return { q: String(i + 1), got: x[0], of: x[1], topic: t.id, newTopic: t.id ? '' : 'Example topic', note: '', skill: x[2], lost: x[3] }; });
    demoNote('Demo example: the demo can’t read your paper, so these marks are made up to show what you get. In the app, it reads the teacher’s marking on your photos.');
    return { questions: qs, total: null, grade: '',
      comments: ['Good recall of the key terms. Develop your explanations further.'],
      fixes: [{ q: '2', point: 'The explanation stopped after the first point.', model: 'Make the point, then add “which means…” to explain its effect.' },
              { q: '8', point: 'The question asked for a reason, not a description.', model: 'Start with “because…” and give the cause.' }],
      tip: 'For explain questions, add “which means…” to take each point one step further.' };
  }

  window.LLDemoAI = function (task, body) {
    if (task === 'papers' || /how a student did on a marked school test/.test(promptOf(body))) return paperExample(promptOf(body));
    var p = promptOf(body);
    if (/You are writing flashcards for a/.test(p) && /Items:\n/.test(p)) return cardQuestions(p);
    if (/revise with flashcards/.test(p) && /Flashcards:\n/.test(p)) return shortAnswers(p);
    if (task === 'marking' || /Student's answer:/.test(p)) return marking(p);
    if (/Point to explain:/.test(p)) return pointNote(p);
    if (/cheat sheet/i.test(p) && /Their revision notes:/.test(p)) return cheatSheet(p);
    if (/helping a parent set up revision for/.test(p)) return subjectTopics(p);
    if (/These are pages of revision material for a UK GCSE student/.test(p)) {
      demoNote('Demo example: the demo can’t read photos, so here’s an example sheet in its place. In the app, it reads your photo, handwriting and diagrams included.');
      return window.LLDemoExampleSheet('');
    }
    if (/turn ONE revision document into separate revision topics/.test(p)) return sheetTopics(p);
    if (/revision question writer/.test(p) && /Revision content:/.test(p)) return questionsFrom(p);
    if (/Write comprehensive key points for the following/.test(p)) return researchNotes(p);
    if (/writing revision notes for a student/.test(p) && /\nContent:\n/.test(p)) return sheetNotes(p);
    return null;
  };

  // ── "Show me how" (action 'hint'): three steps made from the question itself ──
  // The app writes and checks hints for each question. Here they come from the
  // question's own answer, explanation and the topic's notes, so they are always
  // right, and the first step is labelled as a demo example.
  function demoDoc(path) {
    try { var j = JSON.parse(sessionStorage.getItem('lldemo:fs') || '{}'); if (path in j) return j[path]; } catch (e) { /* no tab store */ }
    return (window.__DEMO || {})[path];
  }
  function findQuestion(b) {
    var base = 'content/' + b.p + '/subjects/' + b.s + '/topics/' + b.t;
    var q = demoDoc(base + '/questions/' + b.q);
    if (!q) {
      var all = Object.assign({}, window.__DEMO || {});
      try { Object.assign(all, JSON.parse(sessionStorage.getItem('lldemo:fs') || '{}')); } catch (e) { /* none */ }
      var end = '/questions/' + b.q;
      for (var k in all) if (all[k] && k.slice(-end.length) === end) { q = all[k]; base = k.slice(0, -end.length).replace(/\/questions$/, ''); break; }
    }
    return q ? { q: q, topic: demoDoc(base) || {} } : null;
  }
  var HSTOP = /^(the|and|for|with|from|that|this|which|what|when|where|why|how|are|was|were|has|have|had|its|into|than|then|they|them|their|there|these|those|does|did|can|could|would|should|will|not|but|you|your|about|each|some|more|most|also|only|just|very|use|used|uses)$/;
  function hWords(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(function (w) { return w.length >= 3 && !HSTOP.test(w); }).map(function (w) { return w.length > 4 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }); }
  function topicNotes(topic) {
    var out = [];
    (topic.keyPoints || []).forEach(function (k) {
      if (k && Array.isArray(k.points)) k.points.forEach(function (p) { if (p && p.term && p.explanation) out.push({ term: p.term, text: p.explanation }); });
      else if (k && k.term && k.explanation) out.push({ term: k.term, text: k.explanation });
    });
    (topic.cards || []).forEach(function (c) { if (c && c.term && c.definition) out.push({ term: c.term, text: c.definition }); });
    return out;
  }
  function qText(q) { return q.type === 'fill' ? String(q.sentence || q.question || '') : String(q.question || ''); }
  function rightText(q) {
    if (q.type === 'mcq') { var o = (q.options || []).filter(function (x) { return x && x.correct; })[0]; return o ? String(o.text) : ''; }
    return String(q.answer == null ? '' : q.answer);
  }
  // The note that best fits the question, or null. A note counts only when
  // every word of its name is in the question, and at least one of those
  // words is one that few of the topic's notes share (not "cell" in Cell
  // biology), so an unrelated note is never shown.
  function bestNote(q, topic) {
    var notes = topicNotes(topic), want = hWords(qText(q));
    if (!notes.length || !want.length) return null;
    var df = {};
    notes.forEach(function (n) { hWords(n.term + ' ' + n.text).filter(function (w, i, a) { return a.indexOf(w) === i; }).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
    var rare = function (w) { return notes.length < 6 || df[w] / notes.length < 0.25; };
    var best = null, score = 0;
    notes.forEach(function (n) {
      var tw = hWords(n.term);
      if (!tw.length || !tw.every(function (w) { return want.indexOf(w) >= 0; }) || !tw.some(rare)) return;
      var hit = tw.filter(rare).length;
      var have = hWords(n.text), sc = hit * 3;
      want.forEach(function (w) { if (rare(w) && have.indexOf(w) >= 0) sc++; });
      if (sc > score) { score = sc; best = n; }
    });
    return best ? { term: String(best.term).slice(0, 200), text: String(best.text).slice(0, 600) } : null;
  }
  // Would showing the note with step 1 give the answer away? Then it goes with step 3.
  function noteGives(q, note) {
    var inNote = hWords(note.term + ' ' + note.text), ans = rightText(q);
    var squash = function (x) { return String(x || '').toLowerCase().replace(/[\s.,;:'"()\u2018\u2019\u201c\u201d-]+/g, ''); };
    var noteSq = squash(note.term + ' ' + note.text);
    if (squash(ans).length >= 2 && noteSq.indexOf(squash(ans)) >= 0) return true;
    // Short answers like "g/s or cm³/s" or "17": most of their parts are in the note
    var parts = ans.toLowerCase().split(/\s+/).filter(function (x) { return x && !/^(or|and|the|a|an|of|to|in)$/.test(x); }).map(squash).filter(Boolean);
    if (parts.length && parts.filter(function (x) { return noteSq.indexOf(x) >= 0; }).length / parts.length >= 0.75) return true;
    if (q.type === 'mcq') { var w = hWords(ans); return w.length > 0 && w.filter(function (x) { return inNote.indexOf(x) >= 0; }).length / w.length >= 0.6; }
    var a = ans.toLowerCase().trim();
    return a.length >= 3 && (' ' + (note.term + ' ' + note.text).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ').indexOf(' ' + a.replace(/[^a-z0-9]+/g, ' ').trim() + ' ') >= 0;
  }
  function sentenceEnd(x) { x = String(x || '').trim(); return x && !/[.!?]$/.test(x) ? x + '.' : x; }
  window.LLDemoHint = function (body) {
    var f = findQuestion(body || {});
    if (!f) return null;
    var q = f.q, ans = rightText(q);
    if (!ans && q.type !== 'method') return null;
    var note = bestNote(q, f.topic);
    if (note) note.at = noteGives(q, note) ? 3 : 1;
    var lead = 'Demo example: ';
    var s1 = note && note.at === 1
      ? lead + 'start with what you know about \u201c' + note.term + '\u201d, then read the question again and pick out exactly what it asks for.'
      : lead + 'read the question again and pick out exactly what it asks for. Before you look at any answers, think what you know about this.';
    var s2, s3;
    if (q.type === 'mcq') {
      var left = (q.options || []).length - 1 - (body.chosen ? 1 : 0);
      s2 = 'Go through the options one at a time and rule out any that don\u2019t fit' + (body.chosen && left > 0 ? ': you can already rule out \u201c' + body.chosen + '\u201d, which leaves ' + (left + 1) + '.' : '.');
      s3 = (q.explanation ? sentenceEnd(q.explanation) + ' ' : '') + 'So the answer is \u201c' + ans + '\u201d.';
    } else if (q.type === 'fill') {
      var words = ans.trim().split(/\s+/);
      s2 = /^[\d.,\/\s%£-]+$/.test(ans) ? 'The answer is a number. Work it out from what the sentence tells you.'
        : words.length > 1 ? 'The answer is ' + words.length + ' words, and the first starts with \u201c' + words[0].charAt(0).toUpperCase() + '\u201d.'
        : /^[a-z]+$/i.test(ans) ? 'The missing word starts with \u201c' + ans.charAt(0).toUpperCase() + '\u201d and has ' + ans.length + ' letters.'
        : 'The answer starts with \u201c' + ans.charAt(0) + '\u201d and is ' + ans.length + ' characters long.';
      var full = String(q.sentence || '').replace(/_{2,}/, ans);
      s3 = (q.explanation ? sentenceEnd(q.explanation) + ' ' : '') + 'The answer is \u201c' + ans + '\u201d' + (full && full !== q.sentence ? ': ' + sentenceEnd(full) : '.');
    } else {
      s2 = 'Write down the numbers the question gives you, then decide which calculation comes first.';
      s3 = sentenceEnd(q.method || q.explanation || 'Work through each step, showing your working.') + (ans ? ' The answer is ' + ans + '.' : '');
    }
    demoNote('Demo example: these steps are made from the question\u2019s own answer. In the app, Show me how writes steps for each question and checks them before anyone sees them.');
    return { steps: [s1, s2, s3], why: '', note: note && note.at ? note : null, covered: !!note, plus: true, cap: 0, left: null };
  };
})();
