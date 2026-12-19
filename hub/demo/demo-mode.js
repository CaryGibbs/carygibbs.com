/* ============================================================
   LOBE LIMPET DEMO: demo mode for the real app pages
   Loaded (by the hook at the top of dev-flag.js) only when this tab
   is in the demo, i.e. the visitor came in through demo/ and hasn't
   left. Runs before any of the page's own scripts and:
   1. builds the invented family (demo-data.js), dates relative to today
   2. points every Firebase import at in-memory stand-ins (demo/stubs/),
      so nothing reads or writes the real database
   3. blocks every other outside request (AI Worker, emails, Stripe,
      sign-up), answering a few read-only ones with demo answers
   4. gives the page its own throwaway browser storage, so nothing the
      demo does is left behind for a real account on the same device
   5. adds the demo bar (parent/student switch and Start free)
   Nothing here can save anything: that is the point.
   ============================================================ */
(function () {
  'use strict';
  var V = '20261216r';
  var SS = window.sessionStorage;
  var realLocal = null;
  try { realLocal = window.localStorage; } catch (e) { /* blocked */ }

  // ── Where the demo starts (works on the dev site under /hub/ and live at the root) ──
  var BASE = location.pathname.replace(/[^/]*$/, '');      // the app folder, e.g. /hub/ or /
  var DEMO_HOME = BASE + 'demo/';
  var view = ({ student: 'student', teacher: 'teacher' })[SS.getItem('ll_demo_view')] || 'parent';
  var HOME = { parent: 'parent.html', student: 'hub.html', teacher: 'teacher-dashboard.html' };
  var ref = SS.getItem('ll_demo_ref') || '';
  window.LL_DEMO = true;
  window.__DEMO_UID = ({ student: 'demo-sam', teacher: 'demo-teacher' })[view] || 'demo-parent';

  // ── Each view has its own home page ──
  var page = (location.pathname.match(/([^/]*)\.html$/) || [])[1] || '';
  // (a teacher's "View" on a student opens hub.html?viewAs=…, which is fine)
  var homePage = HOME[view].replace('.html', '');
  if (/^(parent|hub|teacher-dashboard)$/.test(page) && page !== homePage && !(page === 'hub' && /[?&]viewAs=/.test(location.search))) {
    location.replace(BASE + HOME[view]); return;
  }
  // The pack builder: parents and students each have their own
  if (page === 'admin') {
    var want = view;
    if ((location.search.match(/[?&]mine=([a-z]+)/) || [])[1] !== want) {
      location.replace(BASE + 'admin.html' + location.search.replace(/([?&]mine=)[a-z]+/, '$1' + want)); return;
    }
  }

  // ── Throwaway storage: lasts while this tab is open, never touches the real one ──
  function makeStore(prefix) {
    var keys = function () { var a = []; for (var i = 0; i < SS.length; i++) { var k = SS.key(i); if (k && k.indexOf(prefix) === 0) a.push(k.slice(prefix.length)); } return a; };
    var api = {
      getItem: function (k) { var v = SS.getItem(prefix + k); return v === null ? null : v; },
      setItem: function (k, v) { try { SS.setItem(prefix + k, String(v)); } catch (e) { /* full */ } },
      removeItem: function (k) { SS.removeItem(prefix + k); },
      clear: function () { keys().forEach(function (k) { SS.removeItem(prefix + k); }); },
      key: function (i) { return keys()[i] || null; },
    };
    Object.defineProperty(api, 'length', { get: function () { return keys().length; } });
    return api;
  }
  try {
    var fakeLocal = makeStore('lldemo:');
    fakeLocal.setItem('ll_lobey', 'all');
    fakeLocal.setItem('ll_install_dismissed', String(Date.now()));
    Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return fakeLocal; } });
  } catch (e) { /* some browsers won't allow it; the app's own keys are harmless */ }

  // ── Notes to the visitor ("switched off in the demo") ──
  var noteTimer = null;
  function note(msg) {
    var show = function () {
      var el = document.getElementById('lldemo-note');
      if (!el) { el = document.createElement('div'); el.id = 'lldemo-note'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
      el.innerHTML = '';
      var t = document.createElement('span'); t.textContent = msg; el.appendChild(t);
      var a = document.createElement('a'); a.href = '#'; a.textContent = 'Start free'; a.onclick = function (e) { e.preventDefault(); startFree('note'); }; el.appendChild(a);
      el.className = 'show';
      clearTimeout(noteTimer); noteTimer = setTimeout(function () { el.className = ''; }, 4500);
    };
    document.body ? show() : document.addEventListener('DOMContentLoaded', show);
  }

  // ── Leaving the demo ──
  function leave() {
    SS.removeItem('ll_demo'); SS.removeItem('ll_demo_view');
    // Forget what was tried in the demo (packs made, quizzes played…)
    for (var i = SS.length - 1; i >= 0; i--) { var k = SS.key(i); if (k && k.indexOf('lldemo:') === 0) SS.removeItem(k); }
  }
  function startFree(where) {
    var code = ref;
    // Keep the friend's code in the real browser storage too (referral.js reads it at Plus)
    if (code && realLocal) { try { realLocal.setItem('ll_ref', JSON.stringify({ code: code, at: Date.now() })); } catch (e) { /* blocked */ } }
    window.LLDemoCount && window.LLDemoCount('start', where);
    leave();
    // The code also travels in the link, in case this is an in-app browser whose storage won't follow
    location.href = BASE + 'login.html?signup=' + view + (code ? '&ref=' + encodeURIComponent(code) : '');
  }
  // Exit demo: back to your own home if you're signed in on this browser
  // (ll_home is in the real storage), otherwise the website's home page
  function exitDemo() {
    var home = '';
    try { home = realLocal && realLocal.getItem('ll_home') || ''; } catch (e) { /* blocked */ }
    leave();
    location.href = BASE + (/^[a-z-]+\.html$/.test(home) ? home : 'index.html');
  }
  function restart() { location.href = DEMO_HOME + (ref ? '?ref=' + encodeURIComponent(ref) : ''); }
  function switchView(v) {
    if (v === view) return;
    SS.setItem('ll_demo_view', v);
    location.href = BASE + HOME[v];
  }
  window.LLDemo = { view: view, ref: ref, note: note, startFree: startFree, restart: restart, switchView: switchView, leave: leave, exit: exitDemo };

  // ── Outside requests: nothing leaves except page files on this site ──
  var WORKER = 'workers.dev';
  var OFF = 'That is switched off in the demo.';
  // Read-only Worker questions the pages ask as they load: safe demo answers
  var READS = {
    myFeedback: { ok: true, items: [] },
    referralCode: { ok: true, on: false },
    pushKey: { ok: false },
    storageSweep: { ok: true },
    leagueChallenges: { ok: true, list: [] },   // friends.js: no league challenges this week
    myChallenges: { ok: true, list: [] },
    friendNotify: { ok: true },                 // a new friend: the parent email isn't sent
  };
  // The parent's full friends league for a student: Sam's league card and his
  // friends' cards from demo-data.js (and this tab's changes), as the Worker gives them
  function demoLeague(uid) {
    var D = Object.assign({}, window.__DEMO || {});
    try { var j = JSON.parse(SS.getItem('lldemo:fs') || '{}'); for (var k in j) { if (j[k] === null) delete D[k]; else D[k] = j[k]; } } catch (e) { /* none */ }
    var mine = D['leagueCards/' + uid];
    if (!mine) return { ok: true, cards: [] };
    var card = function (id, me) { var c = D['leagueCards/' + id]; return c && { name: c.name, level: c.level, icon: c.icon, pts: c.pts || 0, mins: c.mins || 0, week: c.week, me: !!me }; };
    return { ok: true, cards: [card(uid, true)].concat((mine.friends || []).map(function (f) { return card(f, false); })).filter(Boolean) };
  }
  function json(body, status) {
    return new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  function workerAnswer(bodyText, task) {
    var body = {};
    try { body = JSON.parse(bodyText || '{}'); } catch (e) { /* not JSON */ }
    if (body.messages) {
      // AI: a ready-made example where we have one (demo-ai.js), otherwise a polite no
      var ex = window.LLDemoAI && window.LLDemoAI(task, body);
      if (ex) return json({ model: 'demo', stop_reason: 'end_turn', content: [{ type: 'text', text: typeof ex === 'string' ? ex : JSON.stringify(ex) }] });
      note('In the app this makes notes, flashcards and questions from your own revision, like Sam\u2019s. Start free to try it.');
      return json({ error: { message: 'This is a demo, so this is switched off here.', code: 'demo' } }, 403);
    }
    if (body.action && READS[body.action]) return json(READS[body.action]);
    if (body.action === 'parentLeague') return json(demoLeague(body.student || 'demo-sam'));
    // Reading a web page for notes: an example page's words in its place
    if (body.action === 'readPage') {
      note('Demo example: the demo can\u2019t read web pages, so here are an example page\u2019s words. In the app, it reads the page you give it.');
      var ex = window.LLDemoExampleSheet ? window.LLDemoExampleSheet('') : 'Example page';
      return json({ ok: true, pages: (body.urls || ['https://example.com']).slice(0, 1).map(function (u) { return { url: u, finalUrl: u, title: 'Example page', site: 'Example', words: ex.split(/\s+/).length, text: ex }; }) });
    }
    // Show me how: steps made from the question itself (demo-ai.js), never "switched off"
    if (body.action === 'hint') {
      var hint = window.LLDemoHint && window.LLDemoHint(body);
      if (hint) return json(hint);
      return json({ error: { message: "Show me how isn't ready for this question yet.", code: 'hints_unavailable' } }, 404);
    }
    if (body.action === 'paperPages') return json({ kind: 'plus', key: 'demo', used: 0, cap: 100, left: 100 });
    // Send a nudge: shows as sent (nothing leaves the demo)
    if (body.action === 'sendNudge') { note('Demo: nothing is really sent. In the app, Sam sees your nudge on their Home page, and on their phone if reminders are on.'); return json({ ok: true, delivery: 'hub' }); }
    // Calendar link: quietly "off" when a page just checks or saves settings, and a word on what it does when asked for one
    if (body.action === 'calFeed') {
      if (body.mode === 'make' || body.mode === 'file') { note('In the app this gives a link that puts Sam’s exams and revision time in your phone’s calendar.'); return json({ ok: false, error: { message: 'Not in the demo.', code: 'demo' } }, 403); }
      return json({ ok: true, on: false });
    }
    console.info('[demo] Worker action switched off:', body.action);
    note(OFF);
    return json({ ok: false, error: { message: OFF, code: 'demo' } }, 403);
  }
  function sameSite(u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } }
  function allowedOutside(u) {
    // Fonts and the cookieless visit counter (live site only) are fine
    return /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|static\.cloudflareinsights\.com|cloudflareinsights\.com)\//.test(u);
  }
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.__llRealFetch = realFetch;   // demo/count.js counts visits and Start free clicks with it
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (url.indexOf(WORKER) !== -1) {
      var h = (init && init.headers) || {};
      var task = h['X-Task'] || (h.get && h.get('X-Task')) || '';
      return Promise.resolve(workerAnswer(init && init.body, task));
    }
    if ((sameSite(url) && method === 'GET') || allowedOutside(url) || /^(data|blob):/.test(url)) return realFetch(input, init);
    console.info('[demo] blocked', method, url);
    return Promise.reject(new TypeError('Blocked in the demo'));
  };
  var realOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var u = String(url);
    if (!((sameSite(u) && String(method).toUpperCase() === 'GET') || allowedOutside(u))) {
      console.info('[demo] blocked XHR', method, u);
      arguments[1] = 'data:application/json,%7B%22demo%22%3Atrue%7D';
    }
    return realOpen.apply(this, arguments);
  };
  if (navigator.sendBeacon) {
    var realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u, d) { return allowedOutside(String(u)) ? realBeacon(u, d) : true; };
  }
  // Push reminders and the service worker aren't part of the demo
  try { if (window.Notification) Notification.requestPermission = function () { note(OFF); return Promise.resolve('default'); }; } catch (e) { /* fine */ }

  // ── The family, then the stand-ins (must come before any module script) ──
  var stub = function (n) { return DEMO_HOME + 'stubs/' + n + '.js?v=' + V; };
  var G = 'https://www.gstatic.com/firebasejs/10.12.0/';
  var map = { imports: {} };
  map.imports[G + 'firebase-app.js'] = stub('app');
  map.imports[G + 'firebase-storage.js'] = stub('app');
  map.imports[G + 'firebase-auth.js'] = stub('auth');
  map.imports[G + 'firebase-firestore.js'] = stub('firestore');
  document.write('<script src="' + DEMO_HOME + 'count.js?v=' + V + '"><\/script>' +
                 '<script src="' + DEMO_HOME + 'demo-content.js?v=' + V + '"><\/script>' +
                 '<script src="' + DEMO_HOME + 'demo-data.js?v=' + V + '"><\/script>' +
                 '<script src="' + DEMO_HOME + 'demo-ai.js?v=' + V + '"><\/script>' +
                 '<script type="importmap">' + JSON.stringify(map) + '<\/script>' +
                 '<script type="module" src="' + DEMO_HOME + 'demo-ready.js?v=' + V + '"><\/script>' +
                 '<link rel="stylesheet" href="' + DEMO_HOME + 'demo.css?v=' + V + '">' +
                 '<meta name="robots" content="noindex, nofollow">');

  // ── The demo bar ──
  function bar() {
    if (document.getElementById('lldemo-bar')) return;
    var b = document.createElement('div');
    b.id = 'lldemo-bar';
    b.innerHTML =
      '<span class="lldemo-tag">Demo</span>' +
      '<span class="lldemo-txt">' + (view === 'teacher' ? 'Ms Bennett is an example teacher with two classes.' : 'Sam’s an example student.') + ' Try anything: it’s all cleared when you close this tab.' +
        (view === 'parent' ? ' <a href="' + DEMO_HOME + 'email.html">See Alex’s Sunday email</a>' : '') + '</span>' +
      '<span class="lldemo-switch" role="group" aria-label="Choose a view">' +
        '<button type="button" data-v="parent"' + (view === 'parent' ? ' aria-pressed="true"' : '') + '>Parent view</button>' +
        '<button type="button" data-v="student"' + (view === 'student' ? ' aria-pressed="true"' : '') + '>Student view</button>' +
        '<button type="button" data-v="teacher"' + (view === 'teacher' ? ' aria-pressed="true"' : '') + '>Teacher view</button>' +
      '</span>' +
      '<button type="button" class="lldemo-try" aria-expanded="false">✨ Things to try</button>' +
      '<a class="lldemo-go" href="#">Start free →</a>' +
      '<a class="lldemo-exit" href="#">Exit demo</a>';
    b.querySelectorAll('[data-v]').forEach(function (x) { x.onclick = function () { switchView(x.getAttribute('data-v')); }; });
    b.querySelector('.lldemo-go').onclick = function (e) { e.preventDefault(); startFree('bar'); };
    b.querySelector('.lldemo-exit').onclick = function (e) { e.preventDefault(); exitDemo(); };
    b.querySelector('.lldemo-try').onclick = function () { tryPanel(!document.getElementById('lldemo-try')); };
    document.body.insertBefore(b, document.body.firstChild);
    document.documentElement.classList.add('lldemo');
    markTried();
    // Open the list once, on the first app page of the visit
    if (!SS.getItem('lldemo:tryShown')) { SS.setItem('lldemo:tryShown', '1'); setTimeout(function () { tryPanel(true); }, 900); }
  }

  // ── Things to try: a short tour of the best bits, ticked off as they're seen ──
  function topicLink(subj, topic) {
    var D = window.__DEMO || {}, k = Object.keys(D).filter(function (x) { return /^content\/demo-y10\/subjects\/[^/]+\/topics\/[^/]+$/.test(x) && D[x].name === topic && x.indexOf(subj) !== -1; })[0];
    if (!k) return BASE + 'hub.html#subjects';
    var parts = k.split('/'), sname = (D['content/demo-y10/subjects/' + parts[3]] || {}).name || '';
    return BASE + 'quiz.html?groupId=demo-y10&subjectId=' + parts[3] + '&subjectName=' + encodeURIComponent(sname) + '&topicId=' + parts[5] + '&topicName=' + encodeURIComponent(topic);
  }
  function trySteps() {
    var TD = BASE + 'teacher-dashboard.html';
    if (view === 'teacher') return [
      { id: 't-home', t: 'Your classes at a glance', d: 'Who’s revising, who’s gone quiet and what needs your attention.', href: TD, on: /teacher-dashboard\.html(#home)?$/ },
      { id: 't-grid', t: 'See the gaps in 10C', d: 'Every student against every topic, colour coded, with who needs a nudge.', href: TD + '?progress=demo-10c', on: /progress=/ },
      { id: 't-code', t: 'The class join code', d: 'Students sign up with it and get the class’s revision.', href: TD + '?code=demo-10c', on: /code=/ },
      { id: 't-make', t: 'Make revision from your own material', d: 'Tap ＋ Make revision, then From a sheet, then the example sheet.', href: BASE + 'admin.html?mine=teacher', on: /admin\.html\?mine=teacher/ },
      { id: 't-sam', t: 'See it as a student', d: 'Sam is in 10C: his plan, the subject map and a quiz.', go: 'student' },
    ];
    if (view === 'parent') return [
      { id: 'p-home', t: 'Sam’s week at a glance', d: 'Revision time, the weekly goal and what needs your attention.', href: BASE + 'parent.html', on: /parent\.html$/ },
      { id: 'p-progress', t: 'Sam’s page', d: 'His week day by day, how it’s going and what needs you, each subject topic by topic, and his settings.', href: BASE + 'parent.html#progress/demo-sam', on: /parent\.html#progress\// },
      { id: 'p-email', t: 'Read Alex’s Sunday email', d: 'The summary parents get every Sunday at 6pm.', href: DEMO_HOME + 'email.html', on: /demo\/email\.html/ },
      { id: 'p-nudge', t: 'Send Sam a nudge', d: 'A short, encouraging message to their phone.', href: BASE + 'parent.html?nudge=demo-sam', on: /nudge=/ },
      { id: 'p-make', t: 'Make revision from a sheet', d: 'Tap ＋ Make revision, then From a sheet, then the example sheet.', href: BASE + 'admin.html?mine=parent', on: /admin\.html\?mine=parent/ },
      { id: 'p-sam', t: 'See it as Sam', d: 'Today’s plan, the subject map and a quiz.', go: 'student' },
    ];
    return [
      { id: 's-today', t: 'Today’s plan', d: 'What to do today, in order, with how long it takes.', href: BASE + 'hub.html#today', on: /hub\.html(#today)?$/ },
      { id: 's-map', t: 'The Chemistry map', d: 'Every topic coloured by how well Sam knows it, in learning order.', href: BASE + 'mindmap.html?groupId=demo-y10&subjectId=demo-chem-s&subjectName=Chemistry', on: /mindmap\.html/ },
      { id: 's-quiz', t: 'Do a quiz', d: 'Rates of reaction: try a written answer and see it marked.', href: topicLink('demo-chem', 'Rates of reaction'), on: /quiz\.html/ },
      { id: 's-test', t: 'Sam’s test results', d: 'A marked test paper turned into strengths and areas to work on.', href: BASE + 'hub.html#tests', on: /hub\.html#tests/ },
      { id: 's-make', t: 'Make a pack from a sheet', d: 'Tap ＋ Make revision, then From a sheet, then the example sheet.', href: BASE + 'admin.html?mine=student', on: /admin\.html\?mine=student/ },
    ];
  }
  function tried() { try { return JSON.parse(SS.getItem('lldemo:tried') || '{}'); } catch (e) { return {}; } }
  function markTried() {
    var t = tried(), here = location.pathname.replace(/^.*\//, '') + location.search + location.hash;
    trySteps().forEach(function (s) { if (s.on && s.on.test(here)) t[s.id] = 1; });
    try { SS.setItem('lldemo:tried', JSON.stringify(t)); } catch (e) { /* fine */ }
    var n = trySteps().filter(function (s) { return t[s.id]; }).length, btn = document.querySelector('#lldemo-bar .lldemo-try');
    if (btn) btn.textContent = '✨ Things to try' + (n ? ' ' + n + '/' + trySteps().length : '');
  }
  window.addEventListener('hashchange', markTried);
  function tryPanel(open) {
    var old = document.getElementById('lldemo-try'), btn = document.querySelector('#lldemo-bar .lldemo-try');
    if (old) old.remove();
    if (btn) btn.setAttribute('aria-expanded', String(!!open));
    if (!open) return;
    var t = tried(), p = document.createElement('div');
    p.id = 'lldemo-try'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Things to try');
    p.innerHTML = '<div class="lldemo-try-h"><strong>Things to try</strong><button type="button" class="lldemo-try-x" aria-label="Close">✕</button></div>' +
      '<ol>' + trySteps().map(function (s) {
        return '<li class="' + (t[s.id] ? 'done' : '') + '"><a href="' + (s.href || '#') + '" data-id="' + s.id + '"' + (s.go ? ' data-go="' + s.go + '"' : '') + '><span class="lldemo-tick">' + (t[s.id] ? '✓' : '') + '</span><span><b></b><small></small></span></a></li>';
      }).join('') + '</ol>' +
      '<p class="lldemo-try-f">' + (view === 'teacher' ? 'The classes and students are made up. ' : '') + 'Sam’s topics show notes and 10 questions each from our ready-made AQA packs. The full packs have 30 or more questions per topic, with Plus.</p>';
    var steps = trySteps();
    p.querySelectorAll('li').forEach(function (li, i) { li.querySelector('b').textContent = steps[i].t; li.querySelector('small').textContent = steps[i].d; });
    p.querySelector('.lldemo-try-x').onclick = function () { tryPanel(false); };
    p.querySelectorAll('a[data-id]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var x = tried(); x[a.getAttribute('data-id')] = 1; try { SS.setItem('lldemo:tried', JSON.stringify(x)); } catch (err) { /* fine */ }
        if (a.getAttribute('data-go')) { e.preventDefault(); switchView(a.getAttribute('data-go')); return; }
        // Same page, another tab: the page's own hash handling switches tab
        if (a.href.split('#')[0] === location.href.split('#')[0] && a.hash) { tryPanel(false); setTimeout(markTried, 50); }
      });
    });
    document.body.appendChild(p);
  }
  document.addEventListener('DOMContentLoaded', bar);
})();
