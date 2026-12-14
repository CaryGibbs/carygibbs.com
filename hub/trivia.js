// ============================================================
// LOBE LIMPET: shareable trivia (no account needed)
// Reads window.TRIVIA = { id, title, shareTitle, url, questions: [
//   { topic, q, opts: [..], a: <index of right option>, why } ] }
// and renders into <div id="trivia">. Built for the Christmas quiz first,
// and meant to be reused for the Daily Dip and challenge links later
// (project doc claude/trivia-section.md).
//
// Challenge links: ?from=Abi&s=9 shows "Abi scored 9/12. Can you beat that?"
// Nothing is sent anywhere: scores and the name stay in this browser.
// ============================================================
(function () {
  var T = window.TRIVIA, box = document.getElementById('trivia');
  if (!T || !box) return;
  var QS = T.questions, N = QS.length, KEY = 'll_trivia_' + T.id;

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // First names only: letters, spaces, hyphens and apostrophes, 15 characters
  var cleanName = function (s) { return String(s || '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ' \-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 15); };
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  var save = function (o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  var signedIn = false; try { signedIn = !!localStorage.getItem('ll_home'); } catch (e) {}
  var homeUrl = 'login.html'; try { homeUrl = localStorage.getItem('ll_home') || 'login.html'; } catch (e) {}

  // Who challenged them (if anyone)
  var P = new URLSearchParams(location.search);
  var chFrom = cleanName(P.get('from')), chScore = parseInt(P.get('s'), 10);
  if (!(chScore >= 0 && chScore <= N)) chScore = null;

  var i = 0, right = 0, marks = [];
  var mine = load();

  // ── Screens ────────────────────────────────────────────────
  function intro() {
    var ch = chScore != null
      ? '<div class="tv-challenge">🎯 <b>' + (chFrom ? esc(chFrom) : 'Someone') + '</b> scored <b>' + chScore + '/' + N + '</b>. Can you beat that?</div>' : '';
    var again = mine.best != null ? '<p class="tv-note">Your best so far: ' + mine.best + '/' + N + '</p>' : '';
    box.innerHTML = ch +
      '<div class="tv-card tv-intro">' +
        '<p class="tv-count">' + N + ' questions · about 3 minutes · no sign-up</p>' +
        '<p>Everyone gets the same questions, so you can compare scores with friends and family.</p>' +
        again +
        '<p><button type="button" class="btn btn-coral" id="tv-start">' + (chScore != null ? 'Take the challenge' : 'Start the quiz') + '</button></p>' +
      '</div>';
    document.getElementById('tv-start').addEventListener('click', function () { i = 0; right = 0; marks = []; ask(); });
  }

  function dots() {
    var s = '';
    for (var k = 0; k < N; k++) s += '<span class="tv-dot' + (k < marks.length ? (marks[k] ? ' ok' : ' no') : (k === i ? ' now' : '')) + '"></span>';
    return '<div class="tv-dots" aria-hidden="true">' + s + '</div>';
  }

  function ask() {
    var q = QS[i];
    box.innerHTML = '<div class="tv-card">' +
      '<div class="tv-top"><span>Question ' + (i + 1) + ' of ' + N + '</span><span class="tv-tally" aria-label="' + right + ' right, ' + (marks.length - right) + ' wrong">✓ ' + right + ' &nbsp;✗ ' + (marks.length - right) + '</span></div>' +
      dots() +
      '<p class="tq-topic">' + esc(q.topic) + '</p>' +
      '<p class="tv-stem">' + esc(q.q) + '</p>' +
      '<div class="tq-opts">' + q.opts.map(function (o, k) { return '<button type="button" data-k="' + k + '">' + esc(o) + '</button>'; }).join('') + '</div>' +
      '<div id="tv-after" aria-live="polite"></div>' +
    '</div>';
    var btns = [].slice.call(box.querySelectorAll('.tq-opts button'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        if (box.dataset.locked) return; box.dataset.locked = '1';
        var ok = +b.dataset.k === q.a; if (ok) right++; marks.push(ok);
        btns.forEach(function (o) { o.disabled = true; if (+o.dataset.k === q.a) o.classList.add('ok'); });
        if (!ok) b.classList.add('no');
        var tally = box.querySelector('.tv-tally'); tally.innerHTML = '✓ ' + right + ' &nbsp;✗ ' + (marks.length - right);
        box.querySelector('.tv-dots').outerHTML = dots();
        var last = i === N - 1;
        document.getElementById('tv-after').innerHTML =
          '<p class="tq-why"><strong>' + (ok ? 'Correct! ' : 'Not quite. ') + '</strong>' + esc(q.why) + '</p>' +
          '<button type="button" class="btn btn-deep" id="tv-next">' + (last ? 'See my score' : 'Next question') + '</button>';
        var nx = document.getElementById('tv-next'); nx.focus();
        nx.addEventListener('click', function () { delete box.dataset.locked; i++; if (i < N) ask(); else finish(); });
      });
    });
    btns[0].focus({ preventScroll: true });
    if (i > 0) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function grid() {
    var rows = [], per = N > 10 ? Math.ceil(N / 2) : N;
    for (var k = 0; k < N; k += per) rows.push(marks.slice(k, k + per).map(function (m) { return m ? '🐚' : '❌'; }).join(''));
    return rows.join('\n');
  }
  function shareUrl() {
    // Live links point at lobelimpet.com; on dev they stay on dev so they can be tested
    var u = new URL(T.url && /(^|\.)lobelimpet\.com$/.test(location.hostname) ? T.url : location.origin + location.pathname);
    var nm = cleanName((document.getElementById('tv-name') || {}).value || mine.name);
    if (nm) u.searchParams.set('from', nm);
    u.searchParams.set('s', right);
    return u.toString();
  }
  function shareText() {
    return T.shareTitle + ': ' + right + '/' + N + '\n' + grid() + '\nCan you beat me?';
  }

  function finish() {
    mine.best = Math.max(mine.best || 0, right); mine.last = right; mine.played = (mine.played || 0) + 1; save(mine);
    var mood = right >= N - 2 ? 'party' : right >= Math.ceil(N / 2) ? 'stretch' : 'think';
    var line = right === N ? 'A perfect score! Christmas genius.' :
      right >= N - 2 ? 'Brilliant. That will take some beating.' :
      right >= Math.ceil(N / 2) ? 'Nicely done. Now see who can beat you.' :
      'Tricky one! Have another go, or send it on and see how others get on.';
    var vs = '';
    if (chScore != null) {
      var who = chFrom ? esc(chFrom) : 'them';
      vs = '<p class="tv-vs">' + (right > chScore ? '🏆 You beat ' + who + '!' : right === chScore ? '🤝 A draw with ' + who + '.' : (chFrom ? esc(chFrom) : 'They') + ' wins this time. Rematch?') + '</p>';
    }
    box.innerHTML = '<div class="tv-card tv-end">' +
      '<img class="tv-lobey" src="assets/images/brand/mascot/limpet-' + mood + '.svg" alt="" width="120" height="98">' +
      '<p class="tq-score">' + right + ' out of ' + N + '</p>' + vs +
      '<p>' + line + '</p>' +
      '<pre class="tv-grid" aria-label="' + right + ' right out of ' + N + '">' + grid() + '</pre>' +
      '<div class="tv-share">' +
        '<h2>Challenge your friends</h2>' +
        '<p>Send them the same questions and see who knows more. Only your score and first name go in the link.</p>' +
        '<label class="tv-label" for="tv-name">Your first name (optional)</label>' +
        '<input id="tv-name" class="tv-input" maxlength="15" autocomplete="given-name" placeholder="e.g. Abi" value="' + esc(mine.name || '') + '">' +
        '<div class="tv-btns">' +
          (navigator.share ? '<button type="button" class="btn btn-coral" id="tv-native">Share my challenge</button>' : '') +
          '<a class="btn btn-ghost" id="tv-wa" target="_blank" rel="noopener">WhatsApp</a>' +
          '<button type="button" class="btn btn-ghost" id="tv-copy">Copy link</button>' +
          '<button type="button" class="btn btn-ghost" id="tv-card">Score card picture</button>' +
        '</div>' +
        '<p class="tv-note" id="tv-msg" aria-live="polite"></p>' +
      '</div>' +
      '<p><button type="button" class="btn btn-ghost" id="tv-again">Play again</button></p>' +
    '</div>' + bridge();

    var nameEl = document.getElementById('tv-name');
    var msg = document.getElementById('tv-msg');
    var keep = function () { mine.name = cleanName(nameEl.value); save(mine); };
    var wa = document.getElementById('tv-wa');
    var setWa = function () { wa.href = 'https://wa.me/?text=' + encodeURIComponent(shareText() + '\n' + shareUrl()); };
    setWa(); nameEl.addEventListener('input', setWa); nameEl.addEventListener('change', keep);
    wa.addEventListener('click', keep);
    var nat = document.getElementById('tv-native');
    if (nat) nat.addEventListener('click', function () {
      keep();
      navigator.share({ title: T.shareTitle, text: shareText(), url: shareUrl() }).catch(function () {});
    });
    document.getElementById('tv-copy').addEventListener('click', function () {
      keep();
      var t = shareText() + '\n' + shareUrl();
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () {
        msg.textContent = 'Copied. Paste it into a message to send your challenge.';
      }).catch(function () { window.prompt('Copy your challenge:', t); });
    });
    document.getElementById('tv-card').addEventListener('click', function () { keep(); scoreCard(mood, msg); });
    document.getElementById('tv-again').addEventListener('click', function () { i = 0; right = 0; marks = []; ask(); });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // From trivia to revision: one ask, at the high point, never a gate
  function bridge() {
    if (signedIn) {
      return '<div class="tv-card tv-bridge"><h2>Back to revising?</h2>' +
        '<p>Your revision is waiting where you left it. Send this quiz to your friends league too, and see who tops the table.</p>' +
        '<p><a class="btn btn-coral" href="' + esc(homeUrl) + '" style="color:#fff">Go to my home</a></p></div>';
    }
    return '<div class="tv-card tv-bridge">' +
      '<h2>Liked that? That\'s how Lobe Limpet revises</h2>' +
      '<p>Short quizzes like this one, on whatever you need to learn. Turn your class notes or any topic into quizzes and flashcards in seconds, see what to revise next, and keep it fresh with a few minutes a day.</p>' +
      '<ul class="tv-ticks"><li>GCSEs, A levels, and every exam after</li><li>Streaks, badges and your own limpet to dress up</li><li>A weekly league with your friends</li></ul>' +
      '<p><a class="btn btn-coral" href="login.html?signup=student" style="color:#fff">Sign up free as a student</a> <a class="btn btn-ghost" href="login.html?signup=parent">I\'m a parent</a></p>' +
      '<p class="tv-note">Free to start, no card needed. Under 13? Ask a parent to set you up.</p>' +
      (T.taster ? '<p class="tv-taster">Or try a free revision quiz first, no sign-up: ' + T.taster + '</p>' : '') +
    '</div>';
  }

  // ── Score card picture (for stories and chats) ─────────────
  function scoreCard(mood, msg) {
    var W = 1080, H = 1350;
    var draw = function (lobey) {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#123a4a'); g.addColorStop(1, '#1d5a6e');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // snow
      var seed = 7; var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      x.fillStyle = 'rgba(255,255,255,0.3)';
      for (var k = 0; k < 90; k++) { x.beginPath(); x.arc(rnd() * W, rnd() * H, 2 + rnd() * 5, 0, 7); x.fill(); }
      x.textAlign = 'center'; x.fillStyle = '#d4f1ea';
      x.font = '600 52px Fredoka, system-ui, sans-serif'; x.fillText(T.title, W / 2, 140);
      if (lobey) x.drawImage(lobey, W / 2 - 170, 190, 340, 277);
      x.fillStyle = '#fff'; x.font = '600 200px Fredoka, system-ui, sans-serif';
      x.fillText(right + '/' + N, W / 2, 680);
      // shells as dots: coral for right, outline for wrong
      var per = N > 10 ? Math.ceil(N / 2) : N, r = 30, gap = 26, rowW = per * (2 * r) + (per - 1) * gap;
      marks.forEach(function (m, k) {
        var row = Math.floor(k / per), col = k % per;
        var cx = (W - rowW) / 2 + r + col * (2 * r + gap), cy = 780 + row * 90;
        x.beginPath(); x.arc(cx, cy, r, 0, 7);
        if (m) { x.fillStyle = '#ff7a59'; x.fill(); } else { x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,0.6)'; x.stroke(); }
      });
      var nm = cleanName((document.getElementById('tv-name') || {}).value);
      x.fillStyle = '#fff'; x.font = '700 64px "Plus Jakarta Sans", system-ui, sans-serif';
      x.fillText('Can you beat ' + (nm ? nm : 'me') + '?', W / 2, 1030);
      x.fillStyle = '#d4f1ea'; x.font = '500 40px Inter, system-ui, sans-serif';
      x.fillText('Same questions for everyone', W / 2, 1095);
      x.fillStyle = '#ff7a59'; x.font = '600 54px Fredoka, system-ui, sans-serif';
      x.fillText((T.cardUrl || 'lobelimpet.com'), W / 2, 1250);
      try { x.getImageData(0, 0, 1, 1); } catch (e) { if (lobey) return draw(null); } // some browsers block Lobey's SVG: draw without him
      c.toBlob(function (blob) {
        if (!blob) { msg.textContent = 'Sorry, the picture couldn\'t be made on this device.'; return; }
        var file = new File([blob], 'lobe-limpet-' + T.id + '-' + right + '.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: T.shareTitle, text: shareText() + '\n' + shareUrl() }).catch(function () {});
        } else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
          document.body.appendChild(a); a.click(); a.remove();
          msg.textContent = 'Saved. Post it to your story, then send your challenge link too.';
        }
      }, 'image/png');
    };
    // Lobey's SVG needs a size before it can be drawn on a canvas (Safari)
    var go = function () {
      fetch('assets/images/brand/mascot/limpet-' + mood + '.svg').then(function (r) { return r.text(); }).then(function (svg) {
        svg = svg.replace('<svg ', '<svg width="340" height="277" ');
        var img = new Image();
        img.onload = function () { draw(img); };
        img.onerror = function () { draw(null); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }).catch(function () { draw(null); });
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  }

  intro();
})();
