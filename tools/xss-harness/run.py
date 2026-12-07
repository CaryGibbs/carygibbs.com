#!/usr/bin/env python3
"""
LOBE LIMPET: script-injection test harness (security sweep, Dec 2026)

Runs the real app pages in demo mode (made-up family, in-memory stand-ins for
Firebase, no network, nothing saved anywhere) with every piece of user text in
the demo data replaced by attack strings. Then, on every page and view, it
checks that:
  1. none of the attack strings ran (they call window.__xss when they do)
  2. no inline handler (onclick=, onerror= ...) contains user text
  3. no link points at a javascript: address made from user text
It also clicks every button that opens something on the page (not links that
leave it) and checks again, so modals and panels are covered too.

Usage (from the repo root):
  pip install playwright && playwright install chromium   # once
  python3 tools/xss-harness/run.py            # all views and pages
  python3 tools/xss-harness/run.py --quick    # page loads only, no clicking
Exit code 0 = clean, 1 = something ran or leaked.
"""
import argparse, functools, http.server, json, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

HUB = Path(__file__).resolve().parents[2] / 'hub'

# Fields that hold text people type (or that come back from AI or imports)
TEXT_KEYS = ['name', 'term', 'definition', 'heading', 'emoji', 'subject', 'description', 'summary',
             'question', 'text', 'explanation', 'label', 'message', 'ownerName', 'byName', 'school',
             'tip', 'title', 'group', 'answer', 'markScheme', 'left', 'right', 'displayName', 'first',
             'notes', 'note', 'point', 'means', 'exam', 'packName', 'topicName', 'subjectName', 'reply',
             'comment', 'feedback', 'hint', 'why', 'reason', 'caption', 'site', 'board', 'spec']
URL_KEYS = ['url', 'shotUrl', 'imageUrl', 'link', 'href']

# One string covering the common ways out: tag, attribute, inline-handler JS (both quote styles)
def payload(n):
    return (f'<img src=x onerror=__xss({n})>"><svg onload=__xss({n})>'
            f"');__xss({n});//'+__xss({n})+'\");__xss({n});//")

INIT = """
window.__xssHits = [];
window.__xss = function (n) { window.__xssHits.push(n); };
try { sessionStorage.setItem('ll_demo', '1'); sessionStorage.setItem('ll_demo_view', %(view)s); } catch (e) {}
"""

POISON = """
;(function () {
  var TEXT = %(text)s, URLS = %(urls)s, P = %(payloads)s;
  function walk(o) {
    if (Array.isArray(o)) { o.forEach(function (v, i) { if (v && typeof v === 'object') walk(v); }); return; }
    Object.keys(o).forEach(function (k) {
      var v = o[k], i = TEXT.indexOf(k);
      if (typeof v === 'string' && i >= 0) o[k] = v + P[i];
      else if (typeof v === 'string' && URLS.indexOf(k) >= 0) o[k] = 'javascript:__xss(' + (900 + URLS.indexOf(k)) + ')';
      else if (v && typeof v === 'object' && !(v instanceof Date)) walk(v);
    });
  }
  try { walk(window.__DEMO || {}); } catch (e) { console.warn('poison failed', e); }
})();
"""

# Pages each view can open (the demo sends other pages back to that view's home)
VIEWS = {
    'parent':  ['parent.html', 'admin.html', 'cards.html', 'stats.html',
                'profile.html', 'paper-results.html', 'plus.html'],
    'student': ['hub.html', 'mindmap.html?groupId=demo-y10&subjectId=demo-bio-s', 'mindmap.html?groupId=demo-y10&subjectId=demo-bio-s&topicId=demo-bio-t0', 'mindmap.html?groupId=demo-y10&subjectId=demo-bio-s&topicId=demo-bio-t0&view=cheatsheet',
                'quiz.html?groupId=demo-y10&subjectId=demo-bio-s', 'quiz.html?groupId=demo-y10&subjectId=demo-bio-s&topicId=demo-bio-t0', 'cards.html', 'stats.html', 'profile.html', 'admin.html'],
    'teacher': ['teacher-dashboard.html', 'admin.html', 'cards.html'],
}

CHECK = """
() => {
  const bad = [];
  for (const el of document.querySelectorAll('*')) {
    for (const a of el.attributes) {
      if (/^on/i.test(a.name) && a.value.includes('__xss')) bad.push(`${el.tagName.toLowerCase()} ${a.name}="${a.value.slice(0, 120)}"`);
      if (/^(href|src|action|formaction)$/i.test(a.name) && /^\\s*javascript:/i.test(a.value) && a.value.includes('__xss'))
        bad.push(`${el.tagName.toLowerCase()} ${a.name}="${a.value.slice(0, 120)}"`);
    }
  }
  return { hits: window.__xssHits || [], bad };
}
"""

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def handle(self):
            try: super().handle()
            except (BrokenPipeError, ConnectionResetError): pass
    handler = functools.partial(Quiet, directory=str(HUB))
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}/'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--quick', action='store_true', help='page loads only')
    ap.add_argument('--view', choices=list(VIEWS))
    ap.add_argument('--hub', help='app folder to test (default: hub/ in this repo)')
    args = ap.parse_args()
    global HUB
    if args.hub: HUB = Path(args.hub).resolve()
    srv, base = serve()
    names = {i: k for i, k in enumerate(TEXT_KEYS)} | {900 + i: k for i, k in enumerate(URL_KEYS)}
    poison = POISON % {'text': json.dumps(TEXT_KEYS), 'urls': json.dumps(URL_KEYS),
                       'payloads': json.dumps([payload(i) for i in range(len(TEXT_KEYS))])}
    problems, checked = [], 0
    with sync_playwright() as pw:
        try: browser = pw.chromium.launch()
        except Exception: browser = pw.chromium.launch(channel='chrome')   # use installed Chrome
        for view, pages in VIEWS.items():
            if args.view and view != args.view: continue
            ctx = browser.new_context()
            ctx.add_init_script(INIT % {'view': json.dumps(view)})
            # Nothing leaves the machine; demo-data.js gets the attack strings added
            def route(r):
                u = r.request.url
                if not u.startswith(base): return r.abort()
                if '/demo/demo-data.js' in u:
                    body = (HUB / 'demo' / 'demo-data.js').read_text() + poison
                    return r.fulfill(status=200, content_type='application/javascript', body=body)
                return r.continue_()
            ctx.route('**/*', route)
            ctx.on('dialog', lambda d: d.dismiss())
            for p in pages:
                page = ctx.new_page()
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                try:
                    page.goto(base + p, wait_until='load', timeout=20000)
                    page.wait_for_timeout(2500)
                except Exception as e:
                    problems.append(f'{view}/{p}: did not load ({e.__class__.__name__})'); page.close(); continue
                if not page.url.endswith(p.split('?')[0]) and p.split('?')[0] not in page.url:
                    print(f'  {view}/{p}: demo sent it to {page.url.rsplit("/", 1)[-1]}')
                res = page.evaluate(CHECK); checked += 1
                clicks = 0
                if not args.quick:
                    # Buttons that open things on this page (not ones that leave it or delete)
                    for i in range(60):
                        btns = page.locator('button:visible, [role=button]:visible, summary:visible')
                        n = btns.count()
                        if i >= n: break
                        b = btns.nth(i)
                        try:
                            t = (b.inner_text(timeout=500) or '').lower()
                            if any(w in t for w in ('delete', 'sign out', 'remove', 'exit', 'start free', 'leave')): continue
                            b.click(timeout=800, no_wait_after=True); clicks += 1
                            page.wait_for_timeout(250)
                            r2 = page.evaluate(CHECK)
                            res['hits'] += r2['hits']; res['bad'] += r2['bad']
                            if not page.url.endswith(p.split('?')[0]) and p.split('?')[0] not in page.url:
                                page.goto(base + p, wait_until='load'); page.wait_for_timeout(1500)
                            page.keyboard.press('Escape')
                        except Exception:
                            pass
                hits = sorted(set(names.get(h, h) for h in res['hits']))
                bad = sorted(set(res['bad']))
                status = 'OK ' if not hits and not bad else 'BAD'
                print(f'{status} {view:8} {p[:60]:60} clicks {clicks:3}  js errors {len(errors)}')
                if hits: problems.append(f'{view}/{p}: attack string RAN from fields {hits}')
                for b in bad[:10]: problems.append(f'{view}/{p}: user text in {b}')
                page.close()
            ctx.close()
        browser.close()
    srv.shutdown()
    print(f'\n{checked} page loads checked.')
    if problems:
        print('PROBLEMS:'); [print(' -', x) for x in problems]; return 1
    print('Clean: no attack string ran and no user text reached handler code or javascript: links.')
    return 0

if __name__ == '__main__':
    sys.exit(main())
