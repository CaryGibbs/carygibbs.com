// ============================================================
// LOBE LIMPET: website videos (students, parents and teachers)
// - <div class="llv" data-video="parents|students|teachers"></div> becomes a poster
//   with a play button; nothing downloads until it's pressed.
// - Phones and slow connections get the 720p file.
// - [data-video-picker] buttons open a small player that asks
//   "I'm a student / parent / teacher" first.
// Captions are burnt into the videos, so they work muted.
// ============================================================
(function () {
  var V = '20261207z3';
  var BASE = 'assets/video/';
  var VIDEOS = {
    parents: {
      title: 'Lobe Limpet for parents, in under a minute',
      label: 'Watch the parents video (55 seconds)'
    },
    students: {
      title: 'Lobe Limpet for students, in under a minute',
      label: 'Watch the students video (57 seconds)'
    },
    teachers: {
      title: 'Lobe Limpet for teachers, in under a minute',
      label: 'Watch the teachers video (53 seconds)'
    }
  };

  function small() {
    var c = navigator.connection || {};
    return window.innerWidth < 900 || c.saveData || /(^|-)2g$/.test(c.effectiveType || '');
  }
  function src(key) { return BASE + key + '-web' + (small() ? '-720' : '') + '.mp4?v=' + V; }
  function poster(key) { return BASE + key + '-web-poster.jpg?v=' + V; }

  function play(box, key) {
    var v = document.createElement('video');
    v.src = src(key);
    v.controls = true;
    v.autoplay = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.preload = 'auto';
    v.poster = poster(key);
    v.setAttribute('aria-label', VIDEOS[key].title);
    box.innerHTML = '';
    box.appendChild(v);
    var p = v.play();
    if (p && p.catch) p.catch(function () { /* the controls are there if autoplay is blocked */ });
    return v;
  }

  function mount(box) {
    var key = box.getAttribute('data-video');
    if (!VIDEOS[key] || box.getAttribute('data-ready')) return;
    box.setAttribute('data-ready', '1');
    box.innerHTML =
      '<button type="button" class="llv-start" aria-label="' + VIDEOS[key].label + '">' +
        '<img src="' + poster(key) + '" alt="" loading="lazy" width="1280" height="720">' +
        '<span class="llv-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>Watch <b>' + ({ parents: '0:55', students: '0:57', teachers: '0:53' })[key] + '</b></span>' +
      '</button>';
    box.querySelector('.llv-start').addEventListener('click', function () { play(box, key); });
  }

  // ── The home page player: choose student or parent first ──
  var modal, lastFocus;
  function close() {
    if (!modal) return;
    var v = modal.querySelector('video'); if (v) v.pause();
    modal.remove(); modal = null;
    document.removeEventListener('keydown', onKey);
    if (lastFocus) lastFocus.focus();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function openPicker() {
    lastFocus = document.activeElement;
    modal = document.createElement('div');
    modal.className = 'llv-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'See Lobe Limpet in under a minute');
    modal.innerHTML =
      '<div class="llv-dialog">' +
        '<button type="button" class="llv-close" aria-label="Close">×</button>' +
        '<div class="llv-choose">' +
          '<h2>See it in under a minute</h2>' +
          '<p>Which fits you best?</p>' +
          '<div class="llv-pick"><button type="button" class="btn btn-coral" data-k="students">I\'m a student</button>' +
          '<button type="button" class="btn btn-deep" data-k="parents">I\'m a parent</button>' +
          '<button type="button" class="btn btn-outline" data-k="teachers">I\'m a teacher</button></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    modal.querySelector('.llv-close').addEventListener('click', close);
    modal.querySelectorAll('[data-k]').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-k');
        var box = document.createElement('div'); box.className = 'llv llv-in-modal';
        var swap = document.createElement('p'); swap.className = 'llv-swap';
        var ch = modal.querySelector('.llv-choose'); ch.replaceWith(box);
        box.after(swap);
        // A link to the page for this audience, and the other two videos
        function swaps() {
          swap.innerHTML = '<a href="' + key + '.html">More for ' + key + '</a>' +
            Object.keys(VIDEOS).filter(function (k) { return k !== key; }).map(function (k) {
              return ' · <button type="button" data-k2="' + k + '">Watch the ' + k + ' video</button>';
            }).join('');
          swap.querySelectorAll('[data-k2]').forEach(function (x) {
            x.addEventListener('click', function () { key = x.getAttribute('data-k2'); play(box, key); swaps(); });
          });
        }
        play(box, key); swaps();
      });
    });
    document.addEventListener('keydown', onKey);
    modal.querySelector('[data-k]').focus();
  }

  function init() {
    document.querySelectorAll('.llv[data-video]').forEach(mount);
    document.querySelectorAll('[data-video-picker]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); openPicker(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
