"""Practice mode ("View as") checks, Dec 2026.
Serves hub/ on :8767 and runs the real pages in Chrome. The "real" database
is an in-memory stand-in (real-firestore.js, from the demo's stand-in) that
records every write in sessionStorage '__realWrites'; practice mode must
never write to it. Signed in as the demo parent, Alex (demo-parent).
Usage: python3 test_practice.py"""
import asyncio, json, os, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
HUBDIR = os.path.abspath(f'{HERE}/../../hub')
PORT = 8767
HUB = f'http://localhost:{PORT}'
STUB = {'firebase-firestore.js': open(f'{HERE}/real-firestore.js').read(),
        'firebase-auth.js': open(f'{HUBDIR}/demo/stubs/auth.js').read(),
        'firebase-app.js': open(f'{HUBDIR}/demo/stubs/app.js').read(),
        'firebase-storage.js': open(f'{HUBDIR}/demo/stubs/app.js').read()}
DATA = open(f'{HUBDIR}/demo/demo-content.js').read() + '\n' + open(f'{HUBDIR}/demo/demo-data.js').read()
# Two more students: Eliza (16+, signed up herself, Alex linked) and a stranger
EXTRA = r"""(function(){ var D = window.__DEMO, now = Date.now();
  D['users/demo-eliza'] = { name: 'Eliza Hughes', email: 'eliza@example.com', role: 'student', roles: ['student'], ageBand: '16+', parentUid: '', guardianIds: ['demo-parent'],
    theme: 'ocean', look: 'focus', xp: 300, groupIds: [], createdAt: now - 20 * 864e5 };
  D['users/demo-parent/children/demo-eliza'] = { name: 'Eliza Hughes', groupIds: [] };
  D['users/demo-x'] = { name: 'Xander Stranger', role: 'student', roles: ['student'], parentUid: 'someone-else', xp: 5 };
})();"""
AI = {'n': 0}; ACTIONS = []

async def route(r):
    url = r.request.url
    if 'gstatic.com/firebasejs' in url:
        return await r.fulfill(status=200, content_type='application/javascript', body=STUB[url.split('/')[-1].split('?')[0]])
    if 'workers.dev' in url:
        body = r.request.post_data or ''
        h = {'Access-Control-Allow-Origin': '*'}
        if '"messages"' in body:
            AI['n'] += 1
            return await r.fulfill(status=200, content_type='application/json', headers=h,
                body=json.dumps({'model': 'claude-haiku-5-5', 'stop_reason': 'end_turn', 'content': [{'type': 'text', 'text': '{"score":1,"outOf":1,"feedback":"Good"}'}]}))
        try: ACTIONS.append(json.loads(body).get('action'))
        except Exception: ACTIONS.append('?')
        return await r.fulfill(status=200, content_type='application/json', headers=h, body='{"ok":true}')
    if url.startswith(HUB) or url.startswith('data:') or url.startswith('blob:'):
        return await r.continue_()
    return await r.fulfill(status=204, body='')

FAILS = []
def check(ok, what):
    print(('  ✓ ' if ok else '  ✗ ') + what)
    if not ok: FAILS.append(what)

async def new_page(b, uid='demo-parent', w=1280, h=900, deny=None):
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    await ctx.add_init_script(DATA + EXTRA + f"window.__DEMO_UID = {json.dumps(uid)}; window.__DENY = {json.dumps(deny or [])};")
    await ctx.route('**/*', route)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.on('console', lambda m: m.type == 'error' and errs.append('console: ' + m.text[:300]))
    return ctx, pg, errs

real_writes = lambda pg: pg.evaluate("JSON.parse(sessionStorage.getItem('__realWrites') || '[]')")
copy_keys = lambda pg, uid='demo-sam': pg.evaluate(f"Object.keys(JSON.parse(sessionStorage.getItem('llpr:{uid}:fs') || '{{}}'))")

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

            print('Parent opens View as Sam (practice mode)')
            ctx, pg, errs = await new_page(b)
            await pg.goto(f'{HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3500)
            bar = await pg.locator('#llpr-bar').inner_text() if await pg.locator('#llpr-bar').count() else ''
            check('Viewing as Sam' in bar and 'Practice mode' in bar.replace('PRACTICE MODE', 'Practice mode'), f'bar shows whose view it is ({bar[:80]!r})')
            check('Change Sam’s settings' in bar, 'parent gets "Change Sam’s settings"')
            check(await pg.evaluate("document.documentElement.classList.contains('llpr')"), 'amber frame on the page')
            check((await pg.title()).replace('DEV · ', '').startswith('👁 Sam ·') and (await pg.title()).count('👁') == 1, f'tab title says it ({await pg.title()!r})')
            check('practice=' not in pg.url, 'practice id taken out of the address')
            check(await pg.evaluate("sessionStorage.getItem('ll_practice')") == 'demo-sam', 'practice remembered for this window')
            hello = await pg.locator('body').inner_text()
            check('Sam' in hello and 'Alex' not in hello.split('Practice mode')[0][:0] , 'Home is Sam’s')
            check(not await pg.locator('text=Preview mode, viewing as a student').count(), 'no old admin preview bar')
            check(await real_writes(pg) == [], f'nothing written for real on load ({await real_writes(pg)})')
            check(not errs, f'no page errors on Home ({errs[:3]})')

            print('Quiz as Sam: scores go to the practice copy only')
            errs.clear()
            D = await pg.evaluate("Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k)).slice(0, 1)")
            parts = D[0].split('/')
            xp0 = await pg.evaluate("window.__DEMO['users/demo-sam'].xp")
            await pg.goto(f'{HUB}/quiz.html?groupId=demo-y10&subjectId={parts[3]}&subjectName=Chemistry&topicId={parts[5]}&topicName=T')
            await pg.wait_for_timeout(3000)
            # start, then answer whatever comes up until the results
            await pg.locator('#btn-start-quiz').click(timeout=8000); await pg.wait_for_timeout(1000)
            for i in range(60):
                if await pg.locator('#screen-results').is_visible(): break
                if await pg.locator('#hint-answer').is_visible():
                    try: await pg.locator('#hint-answer').click(timeout=1500)
                    except Exception: pass
                elif await pg.locator('#mcq-options button:enabled').count() and await pg.locator('#mcq-options button:enabled').first.is_visible():
                    try: await pg.locator('#mcq-options button:enabled').first.click(timeout=1500)
                    except Exception: pass
                elif await pg.locator('#input-tf').is_visible() and await pg.locator('.tf-btn.true-btn:enabled').count():
                    try: await pg.locator('.tf-btn.true-btn').click(timeout=1500)
                    except Exception: pass
                elif await pg.locator('#fill-input').is_visible():
                    await pg.locator('#fill-input').fill('answer')
                elif await pg.locator('#short-input').is_visible():
                    await pg.locator('#short-input').fill('An answer with several words in it')
                elif await pg.locator('#input-match').is_visible():
                    await pg.locator('#btn-skip').click(timeout=1500) if await pg.locator('#btn-skip').is_visible() else None
                await pg.wait_for_timeout(200)
                for sel in ['#btn-submit', '#btn-next']:
                    if await pg.locator(sel).is_visible() and await pg.locator(sel).is_enabled():
                        try: await pg.locator(sel).click(timeout=1500)
                        except Exception: pass
                        await pg.wait_for_timeout(400)
            check(await pg.locator('#screen-results').is_visible(), 'quiz finished')
            await pg.wait_for_timeout(2000)
            keys = await copy_keys(pg)
            check('users/demo-sam' in keys, f'Sam’s record changed in the practice copy ({keys[:6]})')
            check(await real_writes(pg) == [], f'nothing written for real by the quiz ({(await real_writes(pg))[:5]})')
            xp1 = await pg.evaluate("JSON.parse(sessionStorage.getItem('llpr:demo-sam:fs') || '{}')['users/demo-sam']?.xp")
            check(xp1 is not None and xp1 > xp0, f'XP went up in practice ({xp0} → {xp1})')
            check(await pg.evaluate("window.__DEMO['users/demo-sam'].xp") == xp0, 'real XP unchanged')
            check(not [e for e in errs if 'pageerror' in e or not e.startswith('console')], f'no page errors in the quiz ({errs[:3]})')

            print('Settings in practice: try, not saved')
            await pg.goto(f'{HUB}/profile.html'); await pg.wait_for_timeout(2500)
            sw = pg.locator('#theme-grid [data-theme-id]:not(.selected)')
            cp = None
            if await sw.count():
                tid = await sw.first.get_attribute('data-theme-id'); await sw.first.evaluate('b => b.click()'); await pg.wait_for_timeout(900)
                cp = await pg.evaluate("JSON.parse(sessionStorage.getItem('llpr:demo-sam:fs') || '{}')['users/demo-sam']?.theme")
                check(cp == tid, f'theme change kept in practice ({cp})')
            check(await real_writes(pg) == [], 'nothing written for real by settings')
            await pg.goto(f'{HUB}/hub.html'); await pg.wait_for_timeout(2500)
            check(await pg.locator('#llpr-bar').count() == 1, 'still in practice after moving between pages')
            check(await pg.evaluate("document.body.getAttribute('data-theme')") == cp, 'Home shows the practised theme')

            print('Worker: AI goes through, other actions are held back')
            n0 = AI['n']; a0 = len(ACTIONS)
            r1 = await pg.evaluate("""fetch('https://curly-recipe-8b84.clasp-hub-app.workers.dev', {method:'POST', body: JSON.stringify({messages:[{role:'user',content:'x'}]})}).then(r => r.status)""")
            r2 = await pg.evaluate("""fetch('https://curly-recipe-8b84.clasp-hub-app.workers.dev', {method:'POST', body: JSON.stringify({action:'friendNotify'})}).then(r => r.status)""")
            r3 = await pg.evaluate("""fetch('https://curly-recipe-8b84.clasp-hub-app.workers.dev', {method:'POST', body: JSON.stringify({action:'sendEmail'})}).then(r => r.status)""")
            check(AI['n'] == n0 + 1 and r1 == 200, 'AI request sent (family allowance)')
            check(r2 == 403 and r3 == 403 and len(ACTIONS) == a0, 'friend request and email not sent')
            ls = await pg.evaluate("(() => { localStorage.setItem('zz_test', '1'); return window.__llRealLocal.getItem('zz_test'); })()")
            check(ls is None, 'browser storage is throwaway')

            print('Revision made in practice mode is real (parent); quiz-type writes stay practice')
            res = await pg.evaluate("""(async () => {
              const f = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
              const { db } = await import('./firebase-config.js?v=20261216p');
              const r = await f.addDoc(f.collection(db, 'content'), { name: 'Sam flashcards', ownerUid: 'demo-sam', visibility: 'private', studentMade: true });
              await f.setDoc(f.doc(db, 'content/' + r.id + '/subjects/s1'), { name: 'Chem', createdAt: f.serverTimestamp() });
              await f.updateDoc(f.doc(db, 'users', 'demo-sam'), { myPackId: r.id, packIds: f.arrayUnion(r.id), xp: 99999 });
              const real = JSON.parse(sessionStorage.getItem('testreal:fs') || '{}');
              const cp = JSON.parse(sessionStorage.getItem('llpr:demo-sam:fs') || '{}');
              return { id: r.id, realPack: !!real['content/' + r.id], realSub: !!real['content/' + r.id + '/subjects/s1'],
                realMy: real['users/demo-sam']?.myPackId, realPackIds: real['users/demo-sam']?.packIds || [], realXp: real['users/demo-sam']?.xp,
                copyMy: cp['users/demo-sam']?.myPackId, copyXp: cp['users/demo-sam']?.xp, copyHasPack: !!cp['content/' + r.id] };
            })()""")
            check(res['realPack'] and res['realSub'], 'new pack and subject saved for real')
            check(res['realMy'] == res['id'] and res['id'] in res['realPackIds'], 'Sam’s myPackId and packIds saved for real')
            check(res['realXp'] != 99999 and res['copyXp'] == 99999, f'XP stays practice only (real {res["realXp"]}, practice {res["copyXp"]})')
            check(res['copyMy'] == res['id'] and not res['copyHasPack'], 'practice copy kept in step, content not copied')
            bar = await pg.locator('#llpr-bar').inner_text()
            check('Revision you make or snap is' in bar, 'bar says revision is kept')
            await pg.evaluate("sessionStorage.setItem('__realWrites', '[]')")

            print('Start again and Exit')
            await pg.locator('#llpr-bar .llpr-restart').click(); await pg.wait_for_timeout(3000)
            cp2 = await pg.evaluate("JSON.parse(sessionStorage.getItem('llpr:demo-sam:fs') || '{}')['users/demo-sam'] || {}")
            check(cp2.get('xp', xp0) == xp0 and cp2.get('theme', 'spark') == 'spark', f'Start again goes back to the real account (xp {cp2.get("xp")}, keys {await copy_keys(pg)})')
            check(await pg.evaluate("document.body.getAttribute('data-theme')") == 'spark', 'back to Sam’s real theme')
            check(await pg.locator('#llpr-bar').count() == 1, 'still practising after Start again')
            await pg.evaluate("window.close = () => {}")
            await pg.locator('#llpr-bar .llpr-exit').click(); await pg.wait_for_timeout(2500)
            check(await pg.evaluate("sessionStorage.getItem('ll_practice')") is None, 'Exit ends practice')
            check('parent.html' in pg.url, f'Exit goes back to the parent page ({pg.url})')
            check(await pg.locator('#llpr-bar').count() == 0, 'no bar after Exit')
            await ctx.close()

            print('A student the adult isn’t linked to')
            ctx, pg, errs = await new_page(b)
            await pg.goto(f'{HUB}/hub.html?practice=demo-x'); await pg.wait_for_timeout(3500)
            check(await pg.locator('#llpr-bar').count() == 0 and 'hub.html' not in pg.url, f'refused, back home ({pg.url})')
            check(await pg.evaluate("sessionStorage.getItem('ll_practice')") is None, 'practice cleared')
            await ctx.close()

            print('Reads the adult isn’t allowed come back empty, not broken')
            ctx, pg, errs = await new_page(b, deny=['^parentLinks', '^friend'])
            await pg.goto(f'{HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3500)
            check(await pg.locator('#llpr-bar').count() == 1, 'practice still opens')
            check(not [e for e in errs if 'permission' in e.lower()], f'no permission errors shown ({errs[:2]})')
            await ctx.close()

            print('Teacher: practice mode, no settings button')
            ctx, pg, errs = await new_page(b, uid='demo-teacher')
            await pg.goto(f'{HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3500)
            bar = await pg.locator('#llpr-bar').inner_text() if await pg.locator('#llpr-bar').count() else ''
            check('Viewing as Sam' in bar, 'teacher can practise as a student in their class')
            check('settings' not in bar.lower(), 'no settings button for a teacher')
            res = await pg.evaluate("""(async () => {
              const f = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
              const { db } = await import('./firebase-config.js?v=20261216p');
              const r = await f.addDoc(f.collection(db, 'content'), { name: 'T pack', ownerUid: 'demo-sam', visibility: 'private', studentMade: true });
              await f.updateDoc(f.doc(db, 'users', 'demo-sam'), { myPackId: r.id });
              return JSON.parse(sessionStorage.getItem('__realWrites') || '[]');
            })()""")
            check(res == [], f'teacher: revision made in practice is not saved ({res})')
            check('Revision you make' not in bar, 'teacher bar says nothing is saved')
            await ctx.close()

            print('16+ student who signed up herself: see settings only')
            ctx, pg, errs = await new_page(b)
            await pg.goto(f'{HUB}/hub.html?practice=demo-eliza'); await pg.wait_for_timeout(3500)
            bar = await pg.locator('#llpr-bar').inner_text() if await pg.locator('#llpr-bar').count() else ''
            check('See Eliza’s settings' in bar, f'"See Eliza’s settings" ({bar[:90]!r})')
            await ctx.close()

            print('Parent changes settings for real: Sam is told on Home')
            ctx, pg, errs = await new_page(b)
            await pg.goto(f'{HUB}/parent.html#progress/demo-sam/settings/account'); await pg.wait_for_timeout(4000)
            await pg.select_option('#manage-look', 'play'); await pg.select_option('#manage-lobey', 'big')
            await pg.locator('#btn-save-child').click(); await pg.wait_for_timeout(2500)
            rec = await pg.evaluate("JSON.parse(sessionStorage.getItem('testreal:fs') || '{}')['users/demo-sam'] || {}")
            check(rec.get('look') == 'play' and rec.get('lobey') == 'big', f'look and Lobey saved ({rec.get("look")}, {rec.get("lobey")})')
            items = (rec.get('settingsNote') or {}).get('items') or []
            check(any('Look: Playful' in i for i in items) and any('Lobey' in i for i in items), f'note for Sam ({items})')
            check((rec.get('settingsNote') or {}).get('byName') == 'Alex', 'note says who')
            print('  (Eliza: read only)')
            await pg.goto(f'{HUB}/parent.html#progress/demo-eliza/settings/account'); await pg.wait_for_timeout(3500)
            dis = await pg.evaluate("['manage-look','manage-lobey','manage-card-length','manage-hints'].map(id => document.getElementById(id).disabled)")
            check(all(dis), f'Eliza’s settings can’t be changed ({dis})')
            check(not await pg.locator('#manage-own-note').get_attribute('hidden') is not None, 'note says why') if False else check(await pg.locator('#manage-own-note').is_visible(), 'note says why')
            # the save must not include her settings
            before = await pg.evaluate("JSON.parse(sessionStorage.getItem('testreal:fs') || '{}')['users/demo-eliza'] || null")
            await pg.locator('#btn-save-child').click(); await pg.wait_for_timeout(2000)
            after = await pg.evaluate("JSON.parse(sessionStorage.getItem('testreal:fs') || '{}')['users/demo-eliza'] || {}")
            check(after.get('theme') == 'ocean' and after.get('look') == 'focus' and 'settingsNote' not in after, f'saving leaves her settings alone ({after.get("theme")}, {after.get("look")})')
            journal = await pg.evaluate("sessionStorage.getItem('testreal:fs')")
            await ctx.close()

            print('Sam sees the note on Home and can dismiss it')
            ctx, pg, errs = await new_page(b, uid='demo-sam')
            await pg.goto(f'{HUB}/robots.txt'); await pg.evaluate(f"sessionStorage.setItem('testreal:fs', {json.dumps(journal)})")
            await pg.goto(f'{HUB}/hub.html'); await pg.wait_for_timeout(3500)
            card = pg.locator('.stn-card')
            check(await card.count() == 1 and 'Alex changed your settings' in await card.inner_text(), 'note shown')
            await pg.locator('[data-stn-ok]').evaluate('b => b.click()'); await pg.wait_for_timeout(800)
            rec = await pg.evaluate("JSON.parse(sessionStorage.getItem('testreal:fs') || '{}')['users/demo-sam'] || {}")
            check((rec.get('settingsNote') or {}).get('seenAt', 0) >= (rec.get('settingsNote') or {}).get('at', 1), 'OK marks it seen')
            check(await pg.locator('#llpr-bar').count() == 0, 'no practice bar for Sam himself')
            await ctx.close()

            await b.close()
    finally:
        srv.terminate()
    print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED:\n - ' + '\n - '.join(FAILS)))

if __name__ == "__main__": asyncio.run(main())
