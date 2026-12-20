// ============================================================
// LOBE LIMPET: paint the menu straight away (Dec 2026)
// shell.js builds the sidebar once sign-in has finished, so every page
// used to open with an empty menu that then filled in, and the student
// names arrived last and pushed the rest down. This puts back the menu
// last shown on this device (saved by shell.js) the moment the page
// opens; shell.js then quietly rebuilds the same menu once signed in.
// Include right after <aside id="app-sidebar"></aside>.
// ============================================================
(function () {
  try {
    var q = new URLSearchParams(location.search), p = location.pathname;
    var view = /parent\.html$/.test(p) ? 'parent'
      : /teacher-dashboard\.html$/.test(p) ? 'teacher'
      : /admin\.html$/.test(p) ? (q.get('mine') || 'admin')
      : /paper-results\.html$/.test(p) ? 'parent' : null;
    if (!view) return;
    var html = localStorage.getItem('ll-shell-' + view);
    var a = document.getElementById('app-sidebar');
    if (!html || !a || a.innerHTML.trim()) return;
    a.classList.add('sidebar');
    a.innerHTML = html;
    document.body.dataset.view = view;
    var c = localStorage.getItem('ll-shell-colour-' + view);
    if (c) document.body.style.setProperty('--view-colour', c);
    // Highlight this page's item (shell.js confirms it once signed in)
    a.querySelectorAll('.nav-item.active').forEach(function (e) { e.classList.remove('active'); });
    var file = p.split('/').pop() || 'index.html', here = file + location.search + location.hash;
    var hit = null;
    a.querySelectorAll('a.nav-item').forEach(function (e) {
      var h = e.getAttribute('href') || '';
      if (h === here || (!hit && h === file + location.search)) hit = e;
    });
    var m = location.hash.match(/^#progress\/([^/]+)/);
    if (m) hit = a.querySelector('[data-student="' + m[1] + '"]') || hit;
    if (hit) hit.classList.add('active');
  } catch (e) { /* no saved menu, or storage blocked: shell.js builds it as before */ }
  // Switching Parent / Teacher / Admin on a phone opens another page; keep
  // the menu open there, already in place (no slide), so you can carry on
  // choosing in the new view (Dec 2026). Set by shell.js on the switch tap.
  try {
    var t = +sessionStorage.getItem('ll-menu-reopen') || 0;
    sessionStorage.removeItem('ll-menu-reopen');
    if (t && Date.now() - t < 15000 && window.matchMedia('(max-width: 860px)').matches) {
      document.body.classList.add('shell-open', 'shell-noanim');
    }
  } catch (e) { /* storage blocked: the menu starts closed, as before */ }
})();
