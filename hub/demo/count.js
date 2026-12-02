/* LOBE LIMPET DEMO: count a visit or a "Start free" click, per friend's code
   (AI Worker action 'demoCount': counts only, no personal data, no cookies).
   A visit counts once per tab. Sent as plain text so the browser doesn't
   need to ask first, and with keepalive so a click that leaves the page
   still gets there. window.LLDemoCount('visit' | 'start', where) */
(function () {
  var URL_ = 'https://curly-recipe-8b84.clasp-hub-app.workers.dev';
  window.LLDemoCount = function (kind, where) {
    try {
      var ss = window.sessionStorage;
      if (kind === 'visit') { if (ss.getItem('ll_demo_counted')) return; ss.setItem('ll_demo_counted', '1'); }
      var f = window.__llRealFetch || window.fetch;
      f(URL_, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'demoCount', kind: kind, code: ss.getItem('ll_demo_ref') || '', where: where || '' }) }).catch(function () {});
    } catch (e) { /* counting never gets in the way */ }
  };
})();
