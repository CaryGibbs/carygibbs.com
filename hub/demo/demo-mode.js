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
  var V = '20261207l';
  var SS = window.sessionStorage;
  var realLocal = null;
  try { realLocal = window.localStorage; } catch (e) { /* blocked */ }

  // ── Where the demo starts (works on the dev site under /hub/ and live at the root) ──
  var BASE = location.pathname.replace(/[^/]*$/, '');      // the app folder, e.g. /hub/ or /
  var DEMO_HOME = BASE + 'demo/';
  var view = SS.getItem('ll_demo_view') === 'student' ? 'student' : 'parent';
  var ref = SS.getItem('ll_demo_ref') || '';
  window.LL_DEMO = true;
  window.__DEMO_UID = view === 'student' ? 'demo-sam' : 'demo-parent';

  // ── Each view has its own home page ──
  var page = (location.pathname.match(/([^/]*)\.html$/) || [])[1] || '';
  if (view === 'student' && page === 'parent') { location.replace(BASE + 'hub.html'); return; }
  if (view === 'parent' && page === 'hub') { location.replace(BASE + 'parent.html'); return; }
  // The pack builder: parents and students each have their own
  if (page === 'admin') {
    var want = view === 'student' ? 'student' : 'parent';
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
    location.href = BASE + 'login.html?signup=' + (view === 'student' ? 'student' : 'parent') + (code ? '&ref=' + encodeURIComponent(code) : '');
  }
  function restart() { location.href = DEMO_HOME + (ref ? '?ref=' + encodeURIComponent(ref) : ''); }
  function switchView(v) {
    if (v === view) return;
    SS.setItem('ll_demo_view', v);
    location.href = BASE + (v === 'student' ? 'hub.html' : 'parent.html');
  }
  window.LLDemo = { view: view, ref: ref, note: note, startFree: startFree, restart: restart, switchView: switchView, leave: leave };

  // ── Outside requests: nothing leaves except page files on this site ──
  var WORKER = 'workers.dev';
  var OFF = 'That is switched off in the demo.';
  // Read-only Worker questions the pages ask as they load: safe demo answers
  var READS = {
    myFeedback: { ok: true, items: [] },
    referralCode: { ok: true, on: false },
    pushKey: { ok: false },
    storageSweep: { ok: true },
  };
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
      '<span class="lldemo-txt">Sam’s an example student. Try anything: it’s all cleared when you close this tab.' +
        (view === 'parent' ? ' <a href="' + DEMO_HOME + 'email.html">See Alex’s Sunday email</a>' : '') + '</span>' +
      '<span class="lldemo-switch" role="group" aria-label="Choose a view">' +
        '<button type="button" data-v="parent"' + (view === 'parent' ? ' aria-pressed="true"' : '') + '>Parent view</button>' +
        '<button type="button" data-v="student"' + (view === 'student' ? ' aria-pressed="true"' : '') + '>Student view</button>' +
      '</span>' +
      '<a class="lldemo-go" href="#">Start free →</a>';
    b.querySelectorAll('[data-v]').forEach(function (x) { x.onclick = function () { switchView(x.getAttribute('data-v')); }; });
    b.querySelector('.lldemo-go').onclick = function (e) { e.preventDefault(); startFree('bar'); };
    document.body.insertBefore(b, document.body.firstChild);
    document.documentElement.classList.add('lldemo');
  }
  document.addEventListener('DOMContentLoaded', bar);
})();
