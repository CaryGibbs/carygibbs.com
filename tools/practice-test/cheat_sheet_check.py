"""Cheat sheet and key point messages (FB-147, 28 Dec 2026): allowance used up,
busy, cut-off replies, finished sheets. Uses test_practice.py's stand-ins.
Usage: python3 cheat_sheet_check.py [screenshot folder]"""
import asyncio, json, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
SHOTS = sys.argv[1] if len(sys.argv) > 1 else ''
MODE = {'m': ''}; CALLS = {'n': 0}
FULL = {'summary': 'Big idea', 'sections': [{'heading': 'H', 'points': ['p1', 'p2']}], 'keyTerms': [{'term': 't', 'definition': 'd'}], 'remember': ['r'], 'examTips': ['e'], 'mistakes': ['m']}
NOTE = {'simple': 'Simple', 'keyFacts': ['f'], 'example': 'x', 'mistake': 'm', 'examTip': 't', 'check': {'question': 'q', 'answer': 'a'}}
def reply():
    m = MODE['m']
    err = {'day': (429, "You've used today's allowance. It resets at midnight. If you need more, ask Lobe Limpet to raise your limit.", 0),
           'month': (429, "You've used this month's allowance. It starts again on 1 January. If you need more, ask Lobe Limpet to raise your limit.", 0),
           'family': (429, "Your Plus has used this month's allowance. It's shared by everyone on your plan, and starts again on 1 January. If you need more, ask Lobe Limpet to raise your limit.", 0),
           'busy': (503, 'Lobe Limpet is very busy right now.', 'ai_busy'), 'paused': (503, 'paused', 'ai_paused')}.get(m)
    if err: return err[0], {'error': {'message': err[1], 'code': err[2]}}
    text = {'cut': '{"summary":"Big idea","sections":[{"heading":"H","points":["p1","p2"]},{"heading":"X","poi', 'empty': '', 'ok': json.dumps(FULL), 'note': json.dumps(NOTE), 'notecut': '{"simple":"Simple","keyFacts":["f"],"exam'}[m]
    return 200, {'model': 'x', 'stop_reason': 'max_tokens' if m in ('cut', 'empty', 'notecut') else 'end_turn', 'content': [{'type': 'text', 'text': text}]}
async def worker(r):
    if '"messages"' not in (r.request.post_data or ''): return await T.route(r)
    CALLS['n'] += 1; st, body = reply()
    await r.fulfill(status=st, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(body))
async def run(b, mode, practice=True, w=1280):
    MODE['m'] = mode; CALLS['n'] = 0
    ctx, pg, errs = await T.new_page(b, 'demo-parent' if practice else 'demo-sam', w=w)
    await ctx.route('**/*workers.dev/**', worker)
    # A Chemistry topic with key points and no saved sheet
    await ctx.add_init_script("window.__T = Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k) && (window.__DEMO[k].keyPoints||[]).length)[0]; if (window.__T) delete window.__DEMO[window.__T].cheatSheet;")
    if practice: await pg.goto(f'{T.HUB}/hub.html?practice=demo-sam')
    else: await pg.goto(f'{T.HUB}/hub.html')
    await pg.wait_for_timeout(2500)
    parts = (await pg.evaluate('window.__T')).split('/')
    view = 'outline' if mode.startswith('note') else 'cheatsheet'
    await pg.goto(f'{T.HUB}/mindmap.html?groupId=demo-y10&subjectId={parts[3]}&subjectName=Chemistry&scope={parts[5]}&view={view}')
    await pg.wait_for_timeout(3000)
    return ctx, pg, errs, '/'.join(parts)
async def saved(pg, path): return [x for x in await T.real_writes(pg) if path in json.dumps(x)]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for mode, prac, want, retry, calls in [('day', True, "not Sam's", 0, 1), ('day', False, "You've been busy!", 0, 1), ('month', True, 'on 1 January', 0, 1), ('family', True, 'Your family has used', 0, 1), ('paused', False, 'paused for a moment', 0, 1), ('busy', False, 'very busy', 1, 1), ('empty', False, "Couldn't make", 1, 1)]:
                ctx, pg, errs, path = await run(b, mode, prac)
                t = await pg.locator('#cs-sheet').inner_text()
                print(mode, 'practice' if prac else 'student', '|', t.replace('\n', ' '))
                T.check(want in t, 'right reason'); T.check(await pg.locator('[data-cs-retry]').count() == retry, f'Try again shown: {retry}')
                T.check(not await pg.locator('.cs-next').is_visible(), '"Now test yourself" hidden')
                T.check(CALLS['n'] == calls, f'{calls} request(s) ({CALLS["n"]})')
                T.check(not [e for e in errs if not e.startswith('console')], f'no page errors {errs[:2]}')
                if SHOTS and mode == 'day': await pg.screenshot(path=f'{SHOTS}/day_{"practice" if prac else "student"}.png')
                await ctx.close()
            for mode, n in [('cut', 0), ('ok', 1)]:
                ctx, pg, errs, path = await run(b, mode, False)
                T.check(await pg.locator('.cheatsheet').is_visible(), f'{mode}: sheet shown')
                T.check(await pg.locator('.cs-next').is_visible(), f'{mode}: test yourself shown')
                T.check(await pg.locator('.cs-unfinished').count() == 1 - n, f'{mode}: unfinished note {1 - n}')
                w = [x for x in await saved(pg, path) if 'cheatSheet' in json.dumps(x)]
                T.check(bool(w) == bool(n), f'{mode}: saved {bool(w)}')
                if mode == 'cut':
                    if SHOTS: await pg.screenshot(path=f'{SHOTS}/cut.png')
                    MODE['m'] = 'ok'; await pg.locator('[data-cs-retry]').evaluate('b => b.click()'); await pg.wait_for_timeout(1200)
                    T.check(await pg.locator('.cs-unfinished').count() == 0 and any('cheatSheet' in json.dumps(x) for x in await saved(pg, path)), 'Make it again: finished and saved')
                await ctx.close()
            for mode in ['note', 'notecut', 'noteday']:
                ctx, pg, errs, path = await run(b, mode if mode != 'noteday' else 'note', False)
                if mode == 'noteday': MODE['m'] = 'day'
                await pg.evaluate("""async () => { const m = await import(document.querySelector('script[type=module]:not([src])').textContent.match(/\\.\\/learn\\.js\\?v=\\w+/)[0].replace('./', '/')); const k = window.__T, t = { id: k.split('/')[5], ...window.__DEMO[k] }; m.openPoint(t, m.flatPoints(t)[0].term); }""")
                await pg.wait_for_timeout(1500)
                t = await pg.locator('#learn-more').inner_text(); print(mode, '|', t[:200].replace('\n', ' '))
                w = [x for x in await saved(pg, path + '/notes/')]
                T.check(bool(w) == (mode == 'note'), f'{mode}: saved {bool(w)}')
                T.check(('at midnight' in t and not await pg.locator('#learn-retry').count()) if mode == 'noteday' else 'Simple' in t, f'{mode}: right text')
                await ctx.close()
            await b.close()
    finally: srv.terminate()
    print('FAILED:' if T.FAILS else 'All passed', T.FAILS or '')
asyncio.run(main())
