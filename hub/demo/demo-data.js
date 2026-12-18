/* ============================================================
   LOBE LIMPET DEMO: the invented family
   Parent Alex Morgan, student Sam Morgan (Year 10, GCSE, AQA).
   Built fresh in the browser on every page, with every date worked out
   from today, so the demo never looks abandoned. Nothing here is real.
   Sets window.__DEMO = { 'path/to/doc': {...fields} } for the stand-ins.

   UPKEEP RULE: when a feature adds something new to a student's or
   parent's record, give Sam or Alex an example of it here in the same
   piece of work, then check demo/ before promoting to live.
   (Started from tools/press-shots/make_demo.py.)
   ============================================================ */
(function () {
  'use strict';
  // Same "random" family every time
  var seed = 7;
  function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function int(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  var NOW = Date.now();
  var DAY = 86400000;
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function at(daysAgo, hour, min) { var d = new Date(NOW - daysAgo * DAY); d.setHours(hour, min || 0, 0, 0); return +d; }
  function TS(ms) { return { __ts: ms }; }
  function monday(ms) { var d = new Date(ms); d.setHours(12, 0, 0, 0); var wd = (d.getDay() + 6) % 7; return dayKey(+d - wd * DAY); }
  var today = new Date(NOW);
  var ACAD = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;   // school year starts in September

  var D = {};
  var PACK = 'demo-y10', PARENT = 'demo-parent', SAM = 'demo-sam', OWN = 'demo-sam-own';
  D['content/' + PACK] = { name: 'Year 10 GCSE revision', visibility: 'private', ownerUid: PARENT, level: 'GCSE', schoolYear: 'Year 10', schoolYearAcad: ACAD,
    description: "Sam's Year 10 subjects", createdAt: TS(NOW - 40 * DAY) };

  // ── Subjects, topics, notes and questions ──
  // Topics marked * have notes and questions (quizzes and flashcards work on them);
  // the rest are in the pack but not started yet, as in a real family.
  var MCQ = function (q, right, wrong, why) { var o = wrong.map(function (t) { return { text: t, correct: false }; }); o.splice(int(0, wrong.length), 0, { text: right, correct: true }); return { type: 'mcq', question: q, options: o, explanation: why || '' }; };
  var TF = function (q, a, why) { return { type: 'tf', question: q, answer: a, explanation: why || '' }; };
  var FILL = function (s, a, alts) { return { type: 'fill', sentence: s, answer: a, alternatives: alts || [] }; };
  var MATCH = function (ins, pairs) { return { type: 'match', instruction: ins, pairs: pairs.map(function (p) { return { left: p[0], right: p[1] }; }) }; };
  var SHORT = function (q, marks, scheme) { return { type: 'short', question: q, marks: marks, markScheme: scheme }; };
  var KP = function (groups) { return Object.keys(groups).map(function (g) { return { group: g, points: groups[g].map(function (p) { return { term: p[0], explanation: p[1] }; }) }; }); };

  var SUBJECTS = [
    { id: 'demo-bio', name: 'Biology', emoji: '🧬', spec: '8461', topics: [
      { name: '*Cell biology', kp: KP({
          'Cell structure': [['Eukaryotic cells', 'Animal and plant cells: genetic material is inside a nucleus.'], ['Prokaryotic cells', 'Bacteria: smaller, no nucleus; DNA is a single loop, sometimes with plasmids.'], ['Chloroplasts', 'Found in plant cells; absorb light for photosynthesis.']],
          'Transport in cells': [['Diffusion', 'Net movement of particles from a higher to a lower concentration.'], ['Osmosis', 'Diffusion of water through a partially permeable membrane, from a dilute to a more concentrated solution.'], ['Active transport', 'Moves substances against a concentration gradient, using energy from respiration.']],
          'Cell division': [['Mitosis', 'Makes two identical cells for growth and repair.'], ['Stem cells', 'Undifferentiated cells that can become many types of cell.']] }),
        qs: [MCQ('Which part of a cell controls its activities?', 'Nucleus', ['Cell membrane', 'Ribosome', 'Cytoplasm'], 'The nucleus holds the genetic material that controls the cell.'),
             TF('Bacterial cells have a nucleus.', false, 'Bacteria are prokaryotic: their DNA is free in the cytoplasm.'),
             FILL('Water moves into and out of cells by _____.', 'osmosis'),
             MATCH('Match each part to its job', [['Mitochondria', 'Respiration'], ['Ribosomes', 'Make proteins'], ['Cell wall', 'Strengthens the cell'], ['Chloroplasts', 'Photosynthesis']]),
             MCQ('What does active transport need that diffusion does not?', 'Energy from respiration', ['A partially permeable membrane', 'A concentration gradient', 'Water'], 'Active transport moves substances against the gradient, so it needs energy.'),
             SHORT('Explain why root hair cells need many mitochondria.', 3, 'Key points: 1) Root hair cells take in mineral ions by active transport 2) Active transport needs energy 3) Mitochondria release energy by respiration')] },
      { name: '*Organisation', kp: KP({
          'The heart and blood': [['Double circulation', 'Blood goes to the lungs, back to the heart, then round the body.'], ['Arteries', 'Carry blood away from the heart under high pressure; thick muscular walls.'], ['Capillaries', 'One cell thick, so substances diffuse in and out easily.']],
          'Digestion': [['Enzymes', 'Biological catalysts: amylase breaks down starch, protease breaks down protein, lipase breaks down fats.'], ['Bile', 'Made in the liver; neutralises stomach acid and emulsifies fats.']] }),
        qs: [MCQ('Which blood vessel carries blood away from the heart?', 'Artery', ['Vein', 'Capillary', 'Valve'], 'Arteries carry blood away from the heart at high pressure.'),
             FILL('The enzyme _____ breaks down starch into sugars.', 'amylase'),
             TF('Capillary walls are one cell thick.', true, 'Thin walls give a short distance for diffusion.'),
             MATCH('Match each enzyme to what it breaks down', [['Amylase', 'Starch'], ['Protease', 'Proteins'], ['Lipase', 'Fats (lipids)']]),
             SHORT('Explain how the structure of an artery suits its job.', 3, 'Key points: 1) Thick muscular walls 2) Elastic fibres 3) Cope with high pressure from the heart')] },
      { name: '*Infection and response', kp: KP({
          'Pathogens': [['Pathogen', 'A microorganism that causes disease: bacteria, viruses, fungi or protists.'], ['Viruses', 'Live and reproduce inside cells, damaging them.']],
          'Defences': [['White blood cells', 'Engulf pathogens, make antibodies and antitoxins.'], ['Vaccination', 'A dead or inactive pathogen triggers antibodies, so the body responds quickly next time.'], ['Antibiotics', 'Kill bacteria but not viruses.']] }),
        qs: [TF('Antibiotics can be used to treat viral infections.', false, 'Antibiotics kill bacteria; they do not work on viruses.'),
             MCQ('What do white blood cells make to fight pathogens?', 'Antibodies', ['Hormones', 'Enzymes', 'Platelets'], ''),
             FILL('Measles is caused by a _____.', 'virus'),
             SHORT('Explain how vaccination protects someone from a disease.', 4, 'Key points: 1) A small amount of dead or inactive pathogen is injected 2) White blood cells make antibodies 3) Memory cells remain 4) If infected later, antibodies are made quickly, before the person becomes ill')] },
      { name: 'Bioenergetics' }, { name: 'Homeostasis and response' }, { name: 'Inheritance, variation and evolution' }, { name: 'Ecology' }] },
    { id: 'demo-chem', name: 'Chemistry', emoji: '⚗️', spec: '8462', topics: [
      { name: '*Atomic structure and the periodic table', kp: KP({
          'Atoms': [['Protons', 'Positive charge, relative mass 1, in the nucleus.'], ['Neutrons', 'No charge, relative mass 1, in the nucleus.'], ['Electrons', 'Negative charge, very small mass, in shells around the nucleus.']],
          'The periodic table': [['Groups', 'Elements in the same group have the same number of outer electrons, so react in similar ways.'], ['Group 1', 'The alkali metals get more reactive going down the group.'], ['Group 0', 'The noble gases have full outer shells, so they are unreactive.']] }),
        qs: [MCQ('Which particle has no charge?', 'Neutron', ['Proton', 'Electron', 'Ion'], ''),
             FILL('Atoms of the same element with different numbers of neutrons are called _____.', 'isotopes', ['isotope']),
             TF('Group 1 metals get less reactive going down the group.', false, 'They get more reactive: the outer electron is further from the nucleus.'),
             MATCH('Match each particle to its charge', [['Proton', '+1'], ['Neutron', '0'], ['Electron', '−1']]),
             SHORT('Explain why the noble gases are unreactive.', 2, 'Key points: 1) They have a full outer shell of electrons 2) So they do not easily gain, lose or share electrons')] },
      { name: '*Bonding, structure and the properties of matter', kp: KP({
          'Types of bonding': [['Ionic', 'Between a metal and a non-metal: electrons are transferred, making oppositely charged ions.'], ['Covalent', 'Between non-metals: pairs of electrons are shared.'], ['Metallic', 'Positive ions in a sea of delocalised electrons.']],
          'Properties': [['High melting points', 'Ionic compounds and giant covalent structures need lots of energy to break strong bonds.'], ['Conducting', 'Metals conduct because delocalised electrons can move.']] }),
        qs: [MCQ('What happens to electrons in ionic bonding?', 'They are transferred from a metal to a non-metal', ['They are shared between two non-metals', 'They become delocalised', 'They are destroyed'], ''),
             TF('Metals conduct electricity because their delocalised electrons can move.', true, ''),
             FILL('In a covalent bond, atoms _____ a pair of electrons.', 'share'),
             SHORT('Explain why sodium chloride has a high melting point.', 3, 'Key points: 1) Giant ionic lattice 2) Strong electrostatic forces between oppositely charged ions 3) Lots of energy needed to overcome them')] },
      { name: 'Quantitative chemistry' }, { name: 'Chemical changes' }, { name: 'Energy changes' },
      { name: '*Rates of reaction', kp: KP({
          'Measuring rate': [['Mean rate of reaction', 'Quantity of reactant used, or product formed, divided by the time taken.'], ['Units of rate', 'g/s for mass, or cm³/s for volume of gas.']],
          'Collision theory': [['Activation energy', 'The minimum energy particles need to react when they collide.'], ['Temperature', 'Particles move faster, so they collide more often and with more energy.'], ['Catalyst', 'Speeds up a reaction by providing a pathway with a lower activation energy, without being used up.']] }),
        qs: [MCQ('Why does a higher temperature speed up a reaction?', 'Particles collide more often, and with more energy', ['The particles get bigger', 'The activation energy goes up', 'There are more particles'], 'Particles move faster, collide more often and more of the collisions have enough energy to react.'),
             SHORT('Explain how a catalyst increases the rate of a reaction.', 4, 'Key points: 1) Provides an alternative pathway 2) With lower activation energy 3) More collisions are successful 4) Catalyst is not used up'),
             TF('A catalyst is used up during a reaction.', false, 'Catalysts are not used up, so they can be used again.'),
             FILL('The minimum energy needed for particles to react is the _____ energy.', 'activation'),
             MATCH('Match each change to why it speeds up the reaction', [['Higher temperature', 'Faster particles'], ['Higher concentration', 'More particles in the same volume'], ['Smaller pieces', 'Larger surface area'], ['Catalyst', 'Lower activation energy']])] },
      { name: 'Chemistry of the atmosphere' }] },
    { id: 'demo-geo', name: 'Geography', emoji: '🌍', spec: '8035', topics: [
      { name: '*The challenge of natural hazards', kp: KP({
          'Plate tectonics': [['Constructive margin', 'Plates move apart; magma rises to fill the gap, forming gentle shield volcanoes.'], ['Destructive margin', 'The denser oceanic plate sinks under the continental plate, causing explosive volcanoes and strong earthquakes.'], ['Conservative margin', 'Plates slide past each other; friction makes them stick, then slip suddenly, causing earthquakes.']],
          'Reducing the risk': [['Monitoring', 'Seismometers, tiltmeters and gas sensors help scientists spot warning signs of eruptions.'], ['Planning', 'Hazard maps, evacuation routes and drills mean people know what to do.'], ['Protection', 'Earthquake-resistant buildings with cross-bracing and deep foundations save lives.']],
          'Tropical storms': [['Formation', 'Sea temperatures above 27°C, low wind shear and the Coriolis effect let storms grow.'], ['Climate change', 'Warmer oceans may make tropical storms more intense, though not necessarily more frequent.']] }),
        qs: [SHORT("Explain how Haiti's exposure to multiple natural hazards increases its vulnerability.", 4, 'Key points: 1) Haiti faces earthquakes, tropical storms, hurricanes and flooding 2) Repeated disasters cause cumulative damage 3) Recovery from one disaster is interrupted by another 4) Limited resources are spread across multiple hazards'),
             MCQ('What happens at a conservative plate margin?', 'Plates slide past each other and cause earthquakes', ['Plates move apart and magma rises', 'One plate sinks beneath the other', 'Plates collide and form fold mountains'], 'Plates slide past each other, stick, then slip suddenly.'),
             TF('Tropical storms form over seas warmer than 27°C.', true, 'Warm water provides the heat and moisture storms need.'),
             FILL('A _____ measures ground movement and helps monitor earthquakes.', 'seismometer', ['seismograph']),
             MATCH('Match each plate margin to what happens there', [['Constructive', 'Plates move apart'], ['Destructive', 'Oceanic plate sinks'], ['Conservative', 'Plates slide past'], ['Collision', 'Fold mountains form']]),
             SHORT('Explain why people continue to live in areas at risk from tectonic hazards.', 4, 'Key points: 1) Fertile volcanic soils 2) Geothermal energy and jobs 3) Tourism 4) Low perceived risk or no choice due to poverty')] },
      { name: '*The living world', kp: KP({
          'Ecosystems': [['Producer', 'Makes its own food by photosynthesis, e.g. plants.'], ['Consumer', 'Gets energy by eating other organisms.'], ['Nutrient cycling', 'Nutrients move between the soil, plants and the litter layer as things die and decompose.']],
          'Tropical rainforests': [['Biodiversity', 'Rainforests have more species than any other land ecosystem.'], ['Deforestation', 'Caused by logging, farming, mining and roads; leads to soil erosion and climate change.'], ['Sustainable management', 'Selective logging, ecotourism and protected areas reduce damage.']] }),
        qs: [MCQ('What is a producer in a food web?', 'An organism that makes its own food by photosynthesis', ['An organism that eats plants', 'An organism that breaks down dead material', 'The top predator'], ''),
             TF('Tropical rainforests have low biodiversity.', false, 'They have the highest biodiversity of any land ecosystem.'),
             FILL('Breaking down dead material to release nutrients is called _____.', 'decomposition'),
             SHORT('Explain one way tropical rainforests can be managed sustainably.', 3, 'Key points: 1) Names a strategy, e.g. selective logging, ecotourism or protected areas 2) Explains how it reduces damage 3) Explains how it still supports people or the economy')] },
      { name: 'Physical landscapes in the UK' },
      { name: '*Urban issues and challenges', kp: KP({
          'Urban growth': [['Urbanisation', 'An increase in the proportion of people living in towns and cities.'], ['Rural-urban migration', 'People move to cities for jobs, schools and healthcare (pull factors).']],
          'Urban change in the UK': [['Regeneration', 'Improving run-down areas with new housing, jobs and services.'], ['Brownfield site', 'Land that has been built on before and can be reused.']] }),
        qs: [MCQ('What is urbanisation?', 'An increase in the proportion of people living in towns and cities', ['People moving from cities to the countryside', 'Building on greenfield sites', 'The growth of farming'], ''),
             MATCH('Match each word to its meaning', [['Brownfield', 'Land built on before'], ['Greenfield', 'Land not built on before'], ['Regeneration', 'Improving a run-down area']]),
             TF('Jobs and healthcare are examples of pull factors.', true, ''),
             SHORT('Explain one advantage of building on brownfield sites.', 2, 'Key points: 1) Reuses land, protecting the countryside 2) Services and transport are often already there')] },
      { name: 'The changing economic world' }, { name: 'The challenge of resource management' }] },
    { id: 'demo-maths', name: 'Maths', emoji: '📐', spec: '8300', topics: [
      { name: '*Number', kp: KP({ 'Working with numbers': [['Prime number', 'Has exactly two factors: 1 and itself.'], ['Highest common factor', 'The biggest number that divides into two or more numbers.'], ['Standard form', 'A × 10ⁿ, where 1 ≤ A < 10.']] }),
        qs: [MCQ('Which of these is a prime number?', '17', ['21', '27', '15'], '17 has only two factors: 1 and 17.'),
             FILL('3400 in standard form is 3.4 × 10 to the power _____.', '3'),
             TF('1 is a prime number.', false, 'A prime has exactly two factors; 1 has only one.'),
             MCQ('What is the highest common factor of 12 and 18?', '6', ['3', '36', '2'], '')] },
      { name: '*Algebra: expressions and equations', kp: KP({ 'Algebra': [['Expand', 'Multiply out brackets: 3(x + 2) = 3x + 6.'], ['Factorise', 'Put back into brackets: 4x + 8 = 4(x + 2).'], ['Solve', 'Find the value of the letter that makes the equation true.']] }),
        qs: [FILL('Solve 2x + 5 = 17. x = _____', '6'),
             MCQ('Expand 3(x + 4).', '3x + 12', ['3x + 4', 'x + 12', '3x + 7'], ''),
             MATCH('Match each expression to its factorised form', [['4x + 8', '4(x + 2)'], ['6x − 9', '3(2x − 3)'], ['x² + 5x', 'x(x + 5)']]),
             TF('x² + 5x + 6 = (x + 2)(x + 3)', true, '2 × 3 = 6 and 2 + 3 = 5.')] },
      { name: 'Ratio, proportion and rates of change' }, { name: 'Geometry and measures' },
      { name: '*Probability', kp: KP({ 'Probability': [['Probability scale', 'From 0 (impossible) to 1 (certain).'], ['Mutually exclusive', "Events that can't happen at the same time; their probabilities add up to 1 if they cover everything."]] }),
        qs: [MCQ('A fair six-sided dice is rolled. What is the probability of a 4?', '1/6', ['1/4', '4/6', '1/2'], ''),
             FILL('If P(rain) = 0.3, then P(no rain) = _____', '0.7'),
             TF('A probability can be greater than 1.', false, 'Probabilities go from 0 to 1.')] },
      { name: 'Statistics' }] },
  ];

  // ── Every topic from the official AQA packs (demo-content.js): notes and 10 questions each ──
  // Sam's own topics (marked *) keep their questions first and their history; the rest are
  // in his pack with content he hasn't started yet, so every topic can be learnt and quizzed.
  // A topic of Sam's that isn't in the official pack keeps what it has.
  var OFFICIAL = window.__DEMO_CONTENT || {};
  var normName = function (n) { return String(n).replace(/^\*/, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  SUBJECTS.forEach(function (s) {
    var off = OFFICIAL[s.name]; if (!off || !off.length) return;
    var mine = s.topics.slice(), used = {};
    s.topics = off.map(function (o) {
      var m = mine.filter(function (t) { return normName(t.name) === normName(o.name); })[0];
      if (m) used[m.name] = true;
      var own = (m && m.qs) || [];
      var extra = (o.qs || []).filter(function (q) { return own.every(function (x) { return (x.question || x.sentence || x.instruction) !== (q.question || q.sentence || q.instruction); }); });
      return { name: (m && m.name.charAt(0) === '*' ? '*' : '') + o.name, kp: (o.kp && o.kp.length) ? o.kp : (m && m.kp) || [],
        qs: own.concat(extra.map(function (q) { return JSON.parse(JSON.stringify(q)); })).slice(0, Math.max(10, own.length + 6)), started: !!(m && m.name.charAt(0) === '*'), full: o.total || 0 };
    }).concat(mine.filter(function (t) { return !used[t.name] && t.qs; }));
  });

  var SUBJ = {}, TOP = {}, FILLED = {}, QIDS = {};
  SUBJECTS.forEach(function (s, order) {
    var sid = s.id + '-s'; SUBJ[s.id] = sid; TOP[s.id] = []; FILLED[s.id] = [];
    D['content/' + PACK + '/subjects/' + sid] = { name: s.name, emoji: s.emoji, order: order, examBoard: 'AQA', specCode: s.spec, level: 'GCSE', createdAt: TS(NOW - 40 * DAY) };
    s.topics.forEach(function (t, i) {
      // started (*): Sam has quizzed it (history, reviews); any topic with questions can be quizzed
      var filled = t.name.charAt(0) === '*', name = filled ? t.name.slice(1) : t.name, tid = s.id + '-t' + i;
      TOP[s.id].push({ id: tid, name: name });
      D['content/' + PACK + '/subjects/' + sid + '/topics/' + tid] = { name: name, order: i, plusOnly: false, createdAt: TS(NOW - 40 * DAY), keyPoints: t.kp || [] };
      if (filled) FILLED[s.id].push({ id: tid, name: name });
      if (!(t.qs || []).length) return;
      QIDS[tid] = [];
      (t.qs || []).forEach(function (q, k) {
        var qid = tid + '-q' + k; QIDS[tid].push(qid);
        q.source = 'ai'; q.createdAt = TS(NOW - 45 * DAY);
        D['content/' + PACK + '/subjects/' + sid + '/topics/' + tid + '/questions/' + qid] = q;
      });
    });
  });
  // How Chemistry's topics build on each other, for the learning order and arrows on the Learn map (topic-mastery.js)
  var linkTopics = function (pid, name, after) {
    var id = function (n) { var t = TOP[pid].filter(function (x) { return x.name === n; })[0]; return t && t.id; };
    var doc = D['content/' + PACK + '/subjects/' + SUBJ[pid] + '/topics/' + id(name)];
    if (doc) doc.buildsOn = after.map(id).filter(Boolean);
  };
  linkTopics('demo-chem', 'Bonding, structure and the properties of matter', ['Atomic structure and the periodic table']);
  linkTopics('demo-chem', 'Quantitative chemistry', ['Atomic structure and the periodic table']);
  linkTopics('demo-chem', 'Chemical changes', ['Bonding, structure and the properties of matter', 'Quantitative chemistry']);
  linkTopics('demo-chem', 'Energy changes', ['Chemical changes']);
  linkTopics('demo-chem', 'Rates of reaction', ['Energy changes', 'Quantitative chemistry']);
  linkTopics('demo-chem', 'Chemistry of the atmosphere', ['Chemical changes']);
  linkTopics('demo-chem', 'Reversible reactions and equilibrium', ['Energy changes', 'Rates of reaction']);
  linkTopics('demo-chem', 'Organic chemistry: crude oil, hydrocarbons and alkenes', ['Bonding, structure and the properties of matter']);
  linkTopics('demo-chem', 'Chemical analysis', ['Chemical changes']);
  linkTopics('demo-chem', 'Using resources', ['Chemistry of the atmosphere']);

  // Cheat sheets already made for two topics, as they would be in a real pack
  // (the others are laid out from the notes by demo-ai.js when opened)
  var sheetFor = function (pid, name, sheet) { D['content/' + PACK + '/subjects/' + SUBJ[pid] + '/topics/' + TOP[pid].filter(function (t) { return t.name === name; })[0].id].cheatSheet = sheet; };
  sheetFor('demo-geo', 'The challenge of natural hazards', {
    summary: 'Natural hazards put people and property at risk. Where plates meet, earthquakes and volcanoes happen; over warm seas, tropical storms form. The effects depend on how well places can prepare and respond.',
    sections: [
      { heading: 'Plate margins', points: ['Constructive: plates move apart; magma rises; gentle shield volcanoes', 'Destructive: oceanic plate sinks under continental; explosive volcanoes and strong earthquakes', 'Conservative: plates slide past; stick, then slip; earthquakes but no volcanoes', 'Collision: two continental plates push together; fold mountains'] },
      { heading: 'Reducing the risk', points: ['Monitoring: seismometers, tiltmeters, gas sensors', 'Prediction: warning signs give time to evacuate', 'Protection: cross-bracing, deep foundations, shock absorbers', 'Planning: hazard maps, evacuation routes, drills'] },
      { heading: 'Tropical storms', points: ['Form over seas warmer than 27°C', 'Need low wind shear and the Coriolis effect to spin', 'Lose energy over land or cooler water', 'Climate change may make them more intense'] },
    ],
    keyTerms: [{ term: 'Natural hazard', definition: 'A natural event that threatens people or property' }, { term: 'Hazard risk', definition: 'The chance of being affected by a hazard' },
               { term: 'Primary effects', definition: 'The immediate effects, e.g. buildings collapsing' }, { term: 'Secondary effects', definition: 'Effects that follow, e.g. fires, disease, job losses' },
               { term: 'Immediate responses', definition: 'Rescue, shelter, food and water in the first days' }, { term: 'Long-term responses', definition: 'Rebuilding, new building rules, restoring jobs' }],
    remember: ['Con-STRUCT-ive builds new crust; DE-structive destroys it', 'Monitor, Predict, Protect, Plan: the 4 Ps of reducing risk'],
    examTips: ['Use named examples with facts: one in a higher-income country and one in a lower-income country', 'For "explain" questions, add "which means…" to develop each point', 'Read the command word: describe says what, explain says why'],
    mistakes: ['Saying conservative margins cause volcanoes: they don’t', 'Mixing up primary and secondary effects'],
  });
  sheetFor('demo-chem', 'Rates of reaction', {
    summary: 'A reaction goes faster when particles collide more often, or with more energy. Temperature, concentration or pressure, surface area and catalysts all change the rate.',
    sections: [
      { heading: 'Measuring rate', points: ['Mean rate = quantity used or made ÷ time', 'Units: g/s or cm³/s', 'Follow mass lost, gas made, or time for a cross to disappear', 'Steeper graph = faster reaction'] },
      { heading: 'Collision theory', points: ['Particles must collide with enough energy', 'Activation energy: the minimum energy needed', 'More frequent collisions = faster rate', 'More energetic collisions = more successful'] },
      { heading: 'What changes the rate', points: ['Temperature up: faster particles, more and harder collisions', 'Concentration or pressure up: more particles in the same space', 'Smaller pieces: larger surface area', 'Catalyst: lower activation energy, not used up'] },
    ],
    keyTerms: [{ term: 'Rate of reaction', definition: 'How fast reactants are used up or products made' }, { term: 'Activation energy', definition: 'The minimum energy needed for particles to react' },
               { term: 'Catalyst', definition: 'Speeds up a reaction without being used up' }, { term: 'Surface area', definition: 'The area of a solid that particles can collide with' }],
    remember: ['Hotter, stronger, smaller, catalyst: four ways to go faster'],
    examTips: ['When explaining a change, mention both how often particles collide and how much energy they have', 'On graphs, the reaction has finished when the line goes flat', 'Show your working and units in rate calculations'],
    mistakes: ['Saying particles "get more energy" with concentration: it’s more collisions, not more energy', 'Saying a catalyst is used up'],
  });

  var topicOf = function (pid, name) { return TOP[pid].filter(function (t) { return t.name === name; })[0].id; };

  // ── Sam's own flashcards (cards.html) ──
  D['content/' + OWN] = { name: "Sam's own revision", visibility: 'private', ownerUid: SAM, studentOwned: true, createdAt: TS(NOW - 20 * DAY) };
  D['content/' + OWN + '/subjects/demo-span'] = { name: 'Spanish', emoji: '🇪🇸', order: 0, level: 'GCSE', createdAt: TS(NOW - 20 * DAY) };
  D['content/' + OWN + '/subjects/demo-span/topics/demo-span-town'] = { name: 'Spanish: around town', order: 0, cardSet: true, shared: false, createdAt: TS(NOW - 20 * DAY), updatedAt: TS(NOW - 6 * DAY),
    cards: [['el ayuntamiento', 'the town hall'], ['la biblioteca', 'the library'], ['el polideportivo', 'the sports centre'], ['la estación de tren', 'the train station'], ['el mercado', 'the market'],
            ['la plaza', 'the square'], ['el museo', 'the museum'], ['la piscina', 'the swimming pool'], ['el centro comercial', 'the shopping centre'], ['la iglesia', 'the church'],
            ['a la derecha', 'on the right'], ['todo recto', 'straight on']].map(function (c, i) { return { id: 'dc' + i, term: c[0], definition: c[1] }; }) };
  // The quiz questions the app makes from a set when it's saved (cards-core.js questionsFromCards),
  // so Quiz on Sam's set works: pick the word, type it, true or false, and match the pairs
  (function () {
    var setPath = 'content/' + OWN + '/subjects/demo-span/topics/demo-span-town', cards = D[setPath].cards;
    cards.forEach(function (c, i) {
      var wrong = cards.filter(function (o) { return o !== c; }).sort(function () { return rnd() - 0.5; }).slice(0, 3).map(function (o) { return o.term; });
      var opts = wrong.map(function (t) { return { text: t, correct: false }; }); opts.splice(int(0, 3), 0, { text: c.term, correct: true });
      var why = c.term + ': ' + c.definition, base = { source: 'cards', cardId: c.id, createdAt: TS(NOW - 20 * DAY) };
      D[setPath + '/questions/c_' + c.id + '_mcq'] = Object.assign({ type: 'mcq', question: 'Which term matches this? ' + c.definition, options: opts, explanation: why }, base);
      D[setPath + '/questions/c_' + c.id + '_fill'] = Object.assign({ type: 'fill', sentence: c.definition + ' → _____', answer: c.term, alternatives: [], explanation: why }, base);
      var other = cards[(i + 3) % cards.length], falseOne = i % 2 === 1;
      D[setPath + '/questions/c_' + c.id + '_tf'] = Object.assign({ type: 'tf', question: '"' + c.term + '" means: ' + (falseOne ? other.definition : c.definition), answer: !falseOne, explanation: why }, base);
    });
    for (var g = 0; g < cards.length; g += 4) D[setPath + '/questions/m_' + (g / 4)] = { type: 'match', source: 'cards', instruction: 'Match each term to its meaning', createdAt: TS(NOW - 20 * DAY),
      pairs: cards.slice(g, g + 4).map(function (c) { return { left: c.term, right: c.definition }; }) };
  })();

  // ── Settings the pages read ──
  D['settings/ai'] = { learning: 'claude-sonnet-5-5', marking: 'claude-haiku-5-5', generation: 'claude-sonnet-5-5' };
  D['settings/plans'] = { push: { quizzes: 2, days: 7, mins: 60 }, final: { quizzes: 2, mins: 90, days: 7 }, steady: { days: 5, mins: 30, quizzes: 0 }, relaxed: { days: 4, quizzes: 1, mins: 15 } };
  D['settings/signup'] = { studentSelf: true };

  // ── A month of revision: Chemistry and Biology improving, Geography dipping ──
  var subjIds = SUBJECTS.map(function (s) { return s.id; });
  var trend = { 'demo-bio': [62, 1.0], 'demo-chem': [55, 1.3], 'demo-geo': [78, -0.9], 'demo-maths': [66, 0.5] };
  var TYPES = ['mcq', 'tf', 'fill', 'match', 'short'];
  var sessions = [], study = {}, STREAK = 9;
  for (var back = 30; back >= 0; back--) {
    if (back >= STREAK && rnd() < 0.3) continue;   // a few rest days earlier on
    if (back === STREAK) continue;                  // the day before the run began
    var n = rnd() < 0.6 ? 1 : 2;
    for (var k = 0; k < n; k++) {
      var pid = pick(subjIds), tp = pick(FILLED[pid]);
      var tr = trend[pid], pct = Math.round(Math.max(30, Math.min(100, tr[0] + tr[1] * (30 - back) + (rnd() * 16 - 8))));
      var score = Math.round(pct / 10), secs = int(300, 720);
      var when = back === 0 ? NOW - (40 + 30 * k) * 60000 : at(back, pick([16, 17, 18, 19, 20]), int(0, 59));
      var name = SUBJECTS[subjIds.indexOf(pid)].name;
      sessions.push({ date: when, subject: name, topic: tp.name, score: score, total: 10, pct: score * 10,
        minutesSpent: Math.round(secs / 60), secondsSpent: secs, types: TYPES.slice().sort(function () { return rnd() - 0.5; }).slice(0, 4),
        qs: (QIDS[tp.id] || []).map(function (id) { return { id: id }; }), tids: [tp.id], groupId: PACK, subjectId: SUBJ[pid], topicId: tp.id });
    }
    if (rnd() < 0.5) { var sp = pick(subjIds); var dk = dayKey(at(back, 12)); (study[dk] = study[dk] || {})[SUBJ[sp]] = int(240, 1500); }
  }
  sessions.sort(function (a, b) { return a.date - b.date; });

  // Questions due for review today, and some coming up
  var srs = {};
  // (six questions a topic, so reviews due stay a sensible number now topics have 10+)
  var put = function (pid, tid, due, box) { (QIDS[tid] || []).slice(0, 6).forEach(function (qid) { srs[qid] = { d: due, t: tid, s: SUBJ[pid], p: PACK, b: box }; }); };
  put('demo-bio', topicOf('demo-bio', 'Cell biology'), dayKey(NOW), 2);
  put('demo-geo', topicOf('demo-geo', 'The challenge of natural hazards'), dayKey(NOW - DAY), 1);
  put('demo-chem', topicOf('demo-chem', 'Rates of reaction'), dayKey(NOW), 2);
  put('demo-bio', topicOf('demo-bio', 'Organisation'), dayKey(NOW + 2 * DAY), 3);
  put('demo-chem', topicOf('demo-chem', 'Atomic structure and the periodic table'), dayKey(NOW + 3 * DAY), 3);
  put('demo-maths', topicOf('demo-maths', 'Number'), dayKey(NOW + 4 * DAY), 3);
  put('demo-geo', topicOf('demo-geo', 'Urban issues and challenges'), dayKey(NOW + 5 * DAY), 2);

  // ── Study plan: mocks coming up, a Chemistry test with its topics, and a past Geography test ──
  var chemTest = { id: 'demo-chem-test', name: 'Chemistry test', start: dayKey(NOW + 9 * DAY), end: dayKey(NOW + 9 * DAY), packId: PACK, subjectId: SUBJ['demo-chem'], subjectPackId: PACK,
    topicIds: [topicOf('demo-chem', 'Atomic structure and the periodic table'), topicOf('demo-chem', 'Bonding, structure and the properties of matter'), topicOf('demo-chem', 'Rates of reaction')] };
  var mocks = { id: 'demo-mocks', name: 'Year 10 mocks', start: dayKey(NOW + 24 * DAY), end: dayKey(NOW + 28 * DAY), packId: PACK };
  var geoTest = { id: 'demo-geo-test', name: 'Geography test', start: dayKey(NOW - 10 * DAY), end: dayKey(NOW - 10 * DAY), packId: PACK, subjectId: SUBJ['demo-geo'], subjectPackId: PACK,
    topicIds: FILLED['demo-geo'].map(function (t) { return t.id; }), result: '29/44 (66%)', resultBy: PARENT, resultAt: NOW - 3 * DAY };
  var hz = topicOf('demo-geo', 'The challenge of natural hazards'), lw = topicOf('demo-geo', 'The living world'), ui = topicOf('demo-geo', 'Urban issues and challenges');
  var insights = {};
  insights['demo-geo-test'] = { v: 1, exam: 'Geography test', examId: 'demo-geo-test', subjectId: SUBJ['demo-geo'], packId: PACK, subject: 'Geography',
    got: 29, of: 44, grade: '', strengths: [{ id: hz, name: 'The challenge of natural hazards', got: 17, of: 20 }],
    getting: [{ id: ui, name: 'Urban issues and challenges', got: 8, of: 12 }], focus: [{ id: lw, name: 'The living world', got: 4, of: 12 }],
    comments: ['Good use of the Haiti case study. Learn the key terms for ecosystems.'],
    fixes: [{ q: '6', point: 'Name a producer and a consumer from the food web, not just the animals.', model: 'Grass is a producer; the rabbit is a primary consumer.' },
            { q: '9', point: 'Finish the explanation: say why selective logging helps.', model: 'Only some trees are cut, so the canopy and soil are protected and the forest can regrow.' }],
    tip: "For 'explain' questions, add 'which means…' to take each point one step further.",
    skills: [{ skill: 'recall', name: 'Recall and multiple choice', got: 12, of: 14 }, { skill: 'explanation', name: 'Explaining', got: 11, of: 20 }, { skill: 'graphs', name: 'Graphs, charts and diagrams', got: 6, of: 10 }],
    lost: [{ reason: 'incomplete', name: 'Explanation not finished', marks: 7 }, { reason: 'knowledge', name: "Didn't know it yet", marks: 5 }, { reason: 'misread', name: "Didn't do what the question asked", marks: 3 }],
    source: 'ai', pages: 4, by: PARENT, byRole: 'adult', at: NOW - 3 * DAY, focusUntil: NOW + 11 * DAY };

  // ── People ──
  D['users/' + PARENT] = { name: 'Alex Morgan', email: 'alex.morgan@example.com', role: 'parent', roles: ['parent'], theme: 'parent',
    createdAt: NOW - 40 * DAY, accountNo: 'LL-DEMO1', children: { 'demo-sam': true }, emailConfirmed: true,
    firstSteps: { hidden: true, doneAt: NOW - 38 * DAY }, appInstalled: true, weeklyEmail: true };
  D['users/' + SAM] = {
    name: 'Sam Morgan', email: 'sam.morgan@example.com', role: 'student', roles: ['student'], theme: 'spark', emailConfirmed: true,
    createdAt: NOW - 38 * DAY, accountNo: 'LL-DEMO2', tier: 'free', lobey: 'all', schoolYear: 'Year 10', schoolYearAcad: ACAD, ageBand: '13-15', studyProfile: { v: 1, level: 'GCSE', subjects: [] },
    groupIds: [PACK], groupId: PACK, currentPackId: PACK, packIds: [PACK], myPackId: OWN, parentUid: PARENT, guardianIds: [PARENT],
    sessions: sessions, xp: 1180, level: 5, streak: STREAK, bestStreak: 12, lastRevisionDate: NOW - 40 * 60000,
    shields: 1, shieldsUsed: 0, repairsDone: 1, study: study, studySubjects: (function () { var o = {}; SUBJECTS.forEach(function (s) { o[SUBJ[s.id]] = s.name; }); return o; })(), srs: srs,
    badges: ['days_3', 'days_10', 'streak_3', 'streak_7', 'first_quiz', 'quiz_10', 'quiz_25', 'high_scorer', 'perfect_score', 'subjects_2', 'subjects_4', 'level_explorer', 'level_scholar', 'level_expert', 'level_master',
             'pen_to_paper', 'improve_1', 'repair_1', 'time_60', 'review_1'],
    cheatSheetsViewed: [], mindmapsViewed: 4, firstSteps: { hidden: true },
    weeklyGoal: { log: [{ from: monday(NOW - 35 * DAY), days: 4, by: PARENT, byName: 'Alex', at: NOW - 35 * DAY }], pauses: [] }, weeklyGoalMin: 4,
    plan: { mode: 'auto', overrides: {}, exams: [geoTest, chemTest, mocks] }, examInsights: insights,
    planGoals: (function () { var o = {}; [2, 4, 5, 8].forEach(function (n) { o[dayKey(NOW - n * DAY)] = 'steady'; }); return o; })(),
  };
  D['users/' + PARENT + '/children/' + SAM] = { name: 'Sam Morgan', email: 'sam.morgan@example.com', groupIds: [PACK], theme: 'spark',
    createdAt: NOW - 38 * DAY, sharedBy: PARENT, sessions: sessions };

  // ── The teacher view: Ms Bennett and her two Year 10 Chemistry classes ──
  // Her own pack is a copy of the Chemistry above; 10C has Sam in it, so "View" on
  // his row shows the student side. Everyone else is invented here, with each
  // student's quizzes spread over the topics the class has covered so far, so the
  // class grid has strong, middling and weak spots, a few who've gone quiet and
  // a couple who need help. Same "random" class every time.
  var TEACHER = 'demo-teacher', TPACK = 'demo-t10';
  D['content/' + TPACK] = { name: 'Year 10 Chemistry (AQA)', visibility: 'private', ownerUid: TEACHER, level: 'GCSE', schoolYear: 'Year 10', schoolYearAcad: ACAD,
    description: 'AQA GCSE Chemistry for Year 10', createdAt: TS(NOW - 60 * DAY) };
  var chemSid = SUBJ['demo-chem'];
  Object.keys(D).forEach(function (k) {
    var pre = 'content/' + PACK + '/subjects/' + chemSid;
    if (k === pre || k.indexOf(pre + '/') === 0) D['content/' + TPACK + k.slice(('content/' + PACK).length)] = JSON.parse(JSON.stringify(D[k]));
  });
  D['users/' + TEACHER] = { name: 'Jo Bennett', email: 'j.bennett@example.com', role: 'teacher', roles: ['teacher'], school: 'Northfield Academy', theme: 'parent',
    createdAt: NOW - 70 * DAY, accountNo: 'LL-DEMO3', emailConfirmed: true, firstSteps: { hidden: true, doneAt: NOW - 65 * DAY }, appInstalled: true, weeklyEmail: true };
  var chemTopics = TOP['demo-chem'];          // in the pack's order
  var CLASSES = [
    { id: 'demo-10c', name: '10C Chemistry', code: 'LIM7QX', made: 58, covered: 6, names: ['Aisha Khan', 'Ben Carter', 'Chloe Evans', 'Daniel Okoro', 'Ella Hughes', 'Finn Murphy', 'Grace Lewis',
      'Harry Patel', 'Isla Roberts', 'Jack Thompson', 'Leah Davies', 'Mason Wright', 'Mia Turner', 'Noah Ahmed', 'Olivia Price', 'Oscar Green', 'Poppy Walsh', 'Reuben Clarke', 'Ruby Shah',
      'Theo Morris', 'Zara Ali', 'Alfie Brooks', 'Amelia Ward', 'Kai Foster', 'Lily Bennett-Cole'] },
    { id: 'demo-10b', name: '10B Chemistry', code: 'ROK4PZ', made: 57, covered: 5, names: ['Adam Kelly', 'Bella Stone', 'Charlie Hall', 'Darcy Fox', 'Elliot Shaw', 'Freya Mills', 'George Bell',
      'Hannah Webb', 'Isaac Long', 'Jasmine Ray', 'Leo Barker', 'Maya Doyle', 'Nathan Cross', 'Phoebe Lane', 'Rosie Kemp', 'Sami Haddad', 'Toby Marsh', 'Una Byrne', 'Will Fraser', 'Yusuf Demir'] },
  ];
  CLASSES.forEach(function (c, ci) {
    D['users/' + TEACHER + '/classes/' + c.id] = { name: c.name, subject: 'Chemistry', joinCode: c.code, packIds: [TPACK], createdAt: NOW - c.made * DAY };
    D['classCodes/' + c.code] = { classId: c.id, teacherUid: TEACHER, className: c.name, packIds: [TPACK] };
    var roster = c.names.map(function (n, i) { return { id: 'demo-' + c.id.slice(5) + '-' + i, name: n }; });
    if (ci === 0) roster.splice(17, 0, { id: SAM, name: 'Sam Morgan', email: 'sam.morgan@example.com' });
    roster.forEach(function (r, i) {
      var joined = NOW - (c.made - int(1, 4)) * DAY;
      if (ci === 0 && (i === 6 || i === 21)) joined = NOW - int(2, 5) * DAY;          // two new this week
      D['users/' + TEACHER + '/classes/' + c.id + '/students/' + r.id] = { name: r.name, email: r.email || r.name.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com', joinedAt: joined };
      if (r.id === SAM) return;                                                       // Sam has his own record
      var ability = 0.46 + rnd() * 0.48, quiet = rnd() < 0.1, keen = rnd() < 0.3;
      if (i === 3 || i === 12) ability = 0.32 + rnd() * 0.1;                           // a couple who need help
      var lastDay = quiet ? int(9, 16) : int(0, 3), sess = [], studyR = {};
      var nSess = quiet ? int(2, 5) : keen ? int(10, 16) : int(4, 9);
      for (var k = 0; k < nSess; k++) {
        var back = Math.min(40, lastDay + Math.floor(Math.pow(rnd(), 1.4) * 34));
        if (k === 0) back = lastDay;
        // earlier topics have been taught longer, so more students have quizzed them
        var ti = Math.min(c.covered - 1, Math.floor(Math.pow(rnd(), 1.3) * c.covered)), t = chemTopics[ti];
        var p = Math.round(Math.max(10, Math.min(100, (ability + (ti < 2 ? 0.08 : ti > 3 ? -0.08 : 0)) * 100 + (rnd() * 24 - 12))) / 10) * 10;
        var secs = int(240, 720), when = back === 0 ? NOW - int(30, 300) * 60000 : at(back, pick([16, 17, 18, 19, 20]), int(0, 59));
        sess.push({ date: when, subject: 'Chemistry', topic: t.name, score: p / 10, total: 10, pct: p, minutesSpent: Math.round(secs / 60), secondsSpent: secs,
          types: TYPES.slice().sort(function () { return rnd() - 0.5; }).slice(0, 3), qs: (QIDS[t.id] || []).map(function (id) { return { id: id }; }), tids: [t.id],
          groupId: TPACK, subjectId: chemSid, topicId: t.id });
        if (rnd() < 0.4) { var dk2 = dayKey(when); (studyR[dk2] = studyR[dk2] || {})[chemSid] = int(180, 900); }
      }
      sess.sort(function (a, b) { return a.date - b.date; });
      var streak = quiet ? 0 : keen ? int(3, 14) : int(0, 4);
      D['users/' + r.id] = { name: r.name, email: D['users/' + TEACHER + '/classes/' + c.id + '/students/' + r.id].email, role: 'student', roles: ['student'], theme: pick(['spark', 'ocean', 'forest']),
        classes: (function () { var o = {}; o[c.id] = true; return o; })(), createdAt: joined, tier: 'free', schoolYear: 'Year 10', schoolYearAcad: ACAD, ageBand: '13-15', teacherIds: [TEACHER], groupIds: [TPACK], groupId: TPACK, packIds: [TPACK], currentPackId: TPACK,
        sessions: sess, streak: streak, xp: sess.length * 90, level: 1 + Math.floor(sess.length / 4), lastRevisionDate: sess.length ? sess[sess.length - 1].date : 0, study: studyR,
        studySubjects: (function () { var o = {}; o[chemSid] = 'Chemistry'; return o; })(), badges: ['first_quiz'] };
    });
  });
  // Flashcard sets students in 10C have shared with the class
  D['users/' + TEACHER + '/classes/demo-10c/sharedSets/demo-set-1'] = { name: 'Rates of reaction key words', ownerName: 'Aisha Khan', ownerUid: 'demo-10c-0', subject: 'Chemistry', sharedAt: NOW - 3 * DAY,
    cards: [{ term: 'Rate of reaction', definition: 'How fast reactants are used up or products are made.' },
      { term: 'Catalyst', definition: 'Speeds up a reaction without being used up, by giving a route with a lower activation energy.' },
      { term: 'Activation energy', definition: 'The minimum energy particles need to collide and react.' },
      { term: 'Collision theory', definition: 'Particles react only when they collide with enough energy.' },
      { term: 'Surface area', definition: 'Smaller pieces have more surface area, so more collisions happen each second.' }] };
  D['users/' + TEACHER + '/classes/demo-10c/sharedSets/demo-set-2'] = { name: 'Ionic vs covalent bonding', ownerName: 'Harry Patel', ownerUid: 'demo-10c-7', subject: 'Chemistry', sharedAt: NOW - 9 * DAY,
    cards: [{ term: 'Ionic bond', definition: 'Electrostatic attraction between oppositely charged ions, made when a metal gives electrons to a non-metal.' },
      { term: 'Covalent bond', definition: 'A shared pair of electrons between two non-metal atoms.' },
      { term: 'Giant ionic lattice', definition: 'A regular 3D arrangement of ions held by strong forces, so it has a high melting point.' },
      { term: 'Simple molecule', definition: 'Small covalent molecules with weak forces between them, so low melting and boiling points.' }] };
  // Sam is in 10C too: his Chemistry quizzes show on the class grid
  D['users/' + SAM].teacherIds = [TEACHER];
  D['users/' + SAM].classes = { 'demo-10c': true };

  // ── Sam's friends league (Dec 2026): three invented friends, so the Friends tab,
  // subject leagues and Most time have something to show. Their league cards are
  // what friends.js reads; subject keys are friends.js subjKey() of the subject name.
  var SK = { bio: 'b9bc01e54d0e', chem: '5582b0ffec05', geo: 'e6b25ae12bd0', maths: 'b6f62080fbeb' };
  D['users/' + SAM].league = { week: monday(NOW), pts: 286 };
  D['users/' + SAM].friendCode = 'FR-SAM7Q';
  // Sam's own card (the app refreshes it when he opens Home); the parent's Friends tab reads it
  D['leagueCards/' + SAM] = { name: 'Sam M.', ini: 'SM', pic: true, level: 5, levelName: 'Master', icon: '⭐', colour: '',
    limpet: { shell: 's_coral', pattern: 'p_plain', hat: 'h_none', bg: 'b_pool', extra: 'x_none', frame: 'f_rank', title: 't_none' },
    week: monday(NOW), pts: 211, prev: null, friends: ['demo-fr-ruby', 'demo-fr-kai', 'demo-fr-maya'], subj: {}, mins: 73, at: NOW - 3600000 };
  [['demo-fr-ruby', 'Ruby W.', 'RW', 7, 'Reef Diver|🐠', 341, 214, { s: 's_violet', p: 'p_stars', h: 'h_phones', b: 'b_lilac' }, [[SK.bio, 120], [SK.chem, 96], [SK.maths, 125]]],
   ['demo-fr-kai', 'Kai O.', 'KO', 4, 'Expert|🔬', 255, 131, { s: 's_lagoon', p: 'p_waves', h: 'h_cap', b: 'b_sea' }, [[SK.chem, 140], [SK.geo, 75], [SK.maths, 40]]],
   ['demo-fr-maya', 'Maya L.', 'ML', 6, 'Legend|🏆', 198, 167, { s: 's_sunset', p: 'p_spots', h: 'h_bow', b: 'b_coral' }, [[SK.bio, 88], [SK.geo, 110]]]
  ].forEach(function (f) {
    var subj = {}; f[8].forEach(function (x) { subj[x[0]] = x[1]; });
    D['leagueCards/' + f[0]] = { name: f[1], ini: f[2], pic: true, level: f[3], levelName: f[4].split('|')[0], icon: f[4].split('|')[1], colour: f[3] >= 7 ? '#14b8a6' : '',
      limpet: { shell: f[7].s, pattern: f[7].p, hat: f[7].h, bg: f[7].b, extra: 'x_none', frame: 'f_rank', title: 't_none' },
      week: monday(NOW), pts: f[5], prev: null, friends: [SAM], subj: subj, mins: f[6], at: NOW - 3 * 3600000 };
    var pair = SAM < f[0] ? SAM + '_' + f[0] : f[0] + '_' + SAM, names = {};
    names[SAM] = 'Sam M.'; names[f[0]] = f[1].split(' ')[0];
    D['friends/' + pair] = { members: [SAM, f[0]].sort(), by: f[0], to: SAM, names: names, status: 'accepted', at: NOW - 12 * DAY };
  });

  window.__DEMO = D;
})();
