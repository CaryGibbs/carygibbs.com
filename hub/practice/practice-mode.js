/* ============================================================
   LOBE LIMPET: practice mode ("View as", Dec 2026)
   A parent, guardian, teacher or admin opens a student's pages exactly
   as the student sees them, and can use everything, without changing
   anything for real. Loaded by the hook at the top of dev-flag.js, only
   in a window opened with ?practice=<studentUid> (kept in sessionStorage,
   so other windows stay normal). Runs before any of the page's own
   scripts and:
   1. points every Firebase import at practice/ wrappers: the database is
      read for real (as the adult, so the security rules still decide what
      they can see), but every write goes into a throwaway copy kept for
      this window only (practice/firestore.js); the pages are told the
      signed-in person is the student (practice/auth.js); uploads are off
   2. lets AI requests through (they use the adult's, so the family's,
      AI allowance) and a few read-only Worker questions; blocks every
      other Worker action (emails, nudges, invites, friend requests,
      challenges...), so nothing leaves practice mode
   3. gives the window throwaway browser storage, so "seen it" notes,
      quiz choices and so on aren't left behind for anyone on this device
   The coloured bar saying whose view this is comes from auth.js, once
   the student's name is known.
   ============================================================ */
(function () {
  'use strict';
  var V = '20261217a';
  var SS = window.sessionStorage;
  var uid = SS.getItem('ll_practice') || '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return;
  var realLocal = null;
  try { realLocal = window.localStorage; } catch (e) { /* blocked */ }
  window.__llRealLocal = realLocal;

  var BASE = location.pathname.replace(/[^/]*$/, '');      // /hub/ on dev, / live
  var HERE = BASE + 'practice/';
  window.LL_PRACTICE = { studentUid: uid, base: BASE };

  // ── Throwaway browser storage for this window ──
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
    var fake = makeStore('llpr:' + uid + ':');
    fake.setItem('ll_install_dismissed', String(Date.now()));   // no "install the app" prompt
    Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return fake; } });
  } catch (e) { /* the app's own keys are harmless */ }

  // ── A note at the bottom of the screen ──
  // Short notes fade after long enough to read (longer while the mouse is
  // over them); long ones stay until "Got it" is pressed.
  var noteTimer = null;
  function note(msg) {
    var show = function () {
      var el = document.getElementById('llpr-note');
      if (!el) {
        el = document.createElement('div'); el.id = 'llpr-note'; el.setAttribute('role', 'status');
        el.innerHTML = '<span class="llpr-note-text"></span><button type="button" class="llpr-note-ok">Got it</button>';
        document.body.appendChild(el);
        el.querySelector('.llpr-note-ok').onclick = function () { clearTimeout(noteTimer); el.className = ''; };
        el.onmouseenter = function () { clearTimeout(noteTimer); };
        el.onmouseleave = function () { if (el.dataset.sticky !== '1' && el.className) noteTimer = setTimeout(function () { el.className = ''; }, 3000); };
      }
      el.querySelector('.llpr-note-text').textContent = msg;
      var sticky = msg.length > 120;
      el.dataset.sticky = sticky ? '1' : '0';
      el.className = 'show' + (sticky ? ' sticky' : '');
      clearTimeout(noteTimer);
      if (!sticky) noteTimer = setTimeout(function () { el.className = ''; }, Math.max(6000, msg.length * 90));
    };
    document.body ? show() : document.addEventListener('DOMContentLoaded', show);
  }
  window.LL_PRACTICE.note = note;
  var OFF = 'Practice mode: that isn’t sent or saved for real.';

  // ── Worker requests ──
  // AI (a request with messages, and hints) goes through: it's real work the
  // adult asked for, counted against their (the family's) allowance.
  // These only read (or are AI), so they go through too:
  var ALLOWED = { pushKey: 1, myFeedback: 1, myChallenges: 1, challengeGet: 1, challengeBoard: 1, checkLinks: 1, readPage: 1, paperPages: 1, hint: 1,
    // and a Help or beta feedback message is real: it comes from the adult
    supportNotify: 1, betaFeedback: 1 };
  function json(body, status) {
    return new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (url.indexOf('workers.dev') === -1) return realFetch(input, init);
    var body = {};
    try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { /* not JSON */ }
    if (body.messages || ALLOWED[body.action]) return realFetch(input, init);
    // Calendar link: the page only checks it on load; making one is off
    if (body.action === 'calFeed' && !(body.mode === 'make' || body.mode === 'file')) return Promise.resolve(json({ ok: true, on: false }));
    if (body.action === 'referralCode') return Promise.resolve(json({ ok: true, on: false }));
    if (body.action === 'storageSweep') return Promise.resolve(json({ ok: true }));
    console.info('[practice] Worker action not sent:', body.action);
    note(OFF);
    return Promise.resolve(json({ ok: false, error: { message: OFF, code: 'practice' } }, 403));
  };
  if (navigator.sendBeacon) {
    var realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u, d) { return String(u).indexOf('workers.dev') === -1 ? realBeacon(u, d) : true; };
  }
  // Phone reminders belong to the student's own devices
  try { if (window.Notification) Notification.requestPermission = function () { note(OFF); return Promise.resolve('default'); }; } catch (e) { /* fine */ }

  // ── Firebase imports go through the practice wrappers ──
  // (inside the wrappers themselves the same addresses mean the real SDK)
  var G = 'https://www.gstatic.com/firebasejs/10.12.0/';
  var map = { imports: {}, scopes: {} };
  map.imports[G + 'firebase-firestore.js'] = HERE + 'firestore.js?v=' + V;
  map.imports[G + 'firebase-auth.js'] = HERE + 'auth.js?v=' + V;
  map.imports[G + 'firebase-storage.js'] = HERE + 'storage.js?v=' + V;
  map.scopes[HERE] = {};
  map.scopes[HERE][G + 'firebase-firestore.js'] = G + 'firebase-firestore.js';
  map.scopes[HERE][G + 'firebase-auth.js'] = G + 'firebase-auth.js';
  map.scopes[HERE][G + 'firebase-storage.js'] = G + 'firebase-storage.js';
  document.write('<script type="importmap">' + JSON.stringify(map) + '<\/script>' +
                 '<link rel="stylesheet" href="' + HERE + 'practice.css?v=' + V + '">' +
                 '<meta name="robots" content="noindex, nofollow">');
  document.documentElement.classList.add('llpr');
})();
