"""\"I think mine's right\" on a fill-in marked wrong, Accept in Admin, and same-meaning words in fading words.
Usage: python3 mine_right_check.py [screenshot folder]"""
import asyncio, json, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else ''
c = T.check
Q = {'type': 'fill', 'sentence': 'When a gas is heated, its particles move _____.', 'answer': 'faster', 'alternatives': ['more quickly'], 'explanation': 'Heating gives the particles more kinetic energy.'}
async def shot(pg, n):
    if OUT: await pg.wait_for_timeout(500); await pg.screenshot(path=f'{OUT}/{n}.png')
async def start(b, who, w, q=Q, extra=''):
    ctx, pg, errs = await T.new_page(b, who, w, 850)
    await ctx.add_init_script(f"for (const k in window.__DEMO) if (/questions\\/[^/]+$/.test(k)) window.__DEMO[k] = {json.dumps(q)};" + extra)
    await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_timeout(1800)
    k = (await pg.evaluate("Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k))[0]")).split('/')
    return ctx, pg, errs, k
async def answer(pg, text):
    await pg.locator('#fill-input').fill(text); await pg.locator('#btn-submit').click(); await pg.wait_for_timeout(400)
    if await pg.locator('#hint-answer').is_visible():
        c(not await pg.locator('#mine-right').is_visible(), 'not offered before the answer shows')
        await pg.locator('#hint-answer').click(); await pg.wait_for_timeout(400)
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for w in (390, 1280):
                print('quiz', w)
                ctx, pg, errs, k = await start(b, 'demo-sam', w)
                await pg.goto(f'{T.HUB}/quiz.html?groupId=demo-y10&subjectId={k[3]}&subjectName=Chemistry&topicId={k[5]}&topicName=T'); await pg.wait_for_timeout(2500)
                await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
                await answer(pg, 'quicker')
                c(await pg.locator('#mine-right-btn').is_visible(), 'button shows when marked wrong'); await shot(pg, f'offer{w}')
                await pg.locator('#mine-right-btn').click(); await pg.wait_for_timeout(900)
                c('Thanks' in await pg.locator('#mine-right-note').inner_text() and not await pg.locator('#mine-right-btn').is_visible(), 'thanks, and the button goes'); await shot(pg, f'sent{w}')
                rep = await pg.evaluate("Object.entries(window.__sent || {}).filter(([k]) => k.startsWith('supportRequests/')).map(([, v]) => v)")
                j = json.dumps(rep, ensure_ascii=False); c(len(rep) == 1 and 'quicker' in j and 'q-marking' in j and k[5] in j, 'one report, with their answer and which question')
                await pg.locator('#btn-next').click(); await pg.wait_for_timeout(500)
                await answer(pg, 'faster'); c(not await pg.locator('#mine-right').is_visible(), 'not offered when right')
                c(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'fits the screen')
                c(not [e for e in errs if not e.startswith('console')], f'no page errors {errs[:2]}'); await ctx.close()
            print('a failed send')
            ctx, pg, errs, k = await start(b, 'demo-sam', 390, extra="window.__DENY_WRITE = ['supportRequests'];")
            await pg.goto(f'{T.HUB}/quiz.html?groupId=demo-y10&subjectId={k[3]}&subjectName=Chemistry&topicId={k[5]}&topicName=T'); await pg.wait_for_timeout(2500)
            await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700); await answer(pg, 'quicker'); await pg.locator('#mine-right-btn').click(); await pg.wait_for_timeout(900)
            c("didn't send" in await pg.locator('#mine-right-note').inner_text() and await pg.locator('#mine-right-btn').is_enabled(), 'says so, and can try again'); await ctx.close()

            print('admin')
            setup = """(() => { const D = window.__DEMO, k = Object.keys(D).filter(k => /^content\\/demo-y10\\/.*questions\\/[^/]+$/.test(k))[0].split('/'); window.__Q = k.join('/');
              Object.assign(D['users/demo-parent'], { role: 'admin', roles: ['admin'] }); D['content/demo-y10'].visibility = 'official'; D['content/theirs'] = { name: 'Theirs', ownerUid: 'x', visibility: 'private' };
              const r = (id, p) => { D['supportRequests/' + id] = { uid: 'demo-sam', at: Date.now(), status: 'new', kind: 'question', category: 'q-marking', message: "I think mine's right", name: 'Sam', email: 's@example.com', roles: ['student'], ctx: {}, question: { packId: p, subjectId: k[3], topicId: k[5], questionId: k[7], type: 'fill', text: 'x', right: 'faster', yours: 'quicker' } }; };
              r('rep1', 'demo-y10'); r('rep2', 'theirs'); })();"""
            ctx, pg, errs, k = await start(b, 'demo-parent', 1280, extra=setup)
            said = []
            async def dlg(d): said.append(d.message); await d.accept()
            pg.on('dialog', dlg)
            await pg.goto(f'{T.HUB}/admin.html#support'); await pg.wait_for_timeout(4000); await shot(pg, 'admin')
            n = await pg.locator('[data-action=sp-accept]').count(); c(n == 1, f'Accept shows for our packs only ({n})')
            if n:
                await pg.locator('[data-action=sp-accept]').click(); await pg.wait_for_timeout(1200)
                c(len(said) == 1 and 'quicker' in said[0] and 'more quickly' in said[0], 'asks first, showing what is accepted now')
                wr = await pg.evaluate("Object.entries(window.__sent || {}).filter(([k]) => /questions\\//.test(k)).map(([, v]) => v)")
                j = json.dumps(wr); c(len(wr) == 1 and 'quicker' in j and 'more quickly' in j, f'added, the others kept {j[:200]}')
                c('sp-chip done' in await pg.locator('#sp-list').inner_html() or await pg.locator('.sp-item').count() == 1, 'marked done')
            c(not [e for e in errs if not e.startswith('console')], f'no page errors {errs[:2]}'); await ctx.close()

            print('fading words on a flashcard')
            cards = """(() => { const D = window.__DEMO; D['users/demo-sam'].myPackId = 'mine'; D['content/mine'] = { name: 'My flashcards', ownerUid: 'demo-sam' };
              D['content/mine/subjects/s'] = { name: 'Science', order: 0 }; const c = (id, name, d) => { D['content/mine/subjects/s/topics/' + id] = { name, order: 0, cards: [{ id: 'c' + id, term: 'Heating', definition: d }] }; };
              c('NAME' === 'q' ? 'q' : 'n', SETNAME, 'Particles move faster when they are heated.'); })();"""
            for name, want in [('Particles', True), ('Macbeth quotes', False)]:
                ctx, pg, errs, _ = await start(b, 'demo-sam', 390, extra=cards.replace('SETNAME', json.dumps(name)))
                await pg.goto(f'{T.HUB}/cards.html'); await pg.wait_for_timeout(2200)
                await pg.locator('[data-action=study]').first.click(); await pg.locator('[data-study=memorise]').click()
                for _ in range(9):
                    if await pg.locator('#mm-in').count(): break
                    await pg.locator('[data-mm=next]').click()
                await pg.locator('#mm-in').fill('Particles move quicker when they are heated'); await pg.locator('#mm-check').click(); await shot(pg, f'fade_{want}')
                t = await pg.locator('#mm').inner_text()
                c(('Same meaning' in t and 'You know it' in t) == want and (await pg.locator('.mm-missed').count() == 0) == want, f'{name}: {"counts" if want else "exact words only"}')
                c(not [e for e in errs if not e.startswith('console')], f'no page errors {errs[:2]}'); await ctx.close()
            await b.close()
    finally: srv.terminate()
    print('FAILED: ' + '; '.join(T.FAILS) if T.FAILS else 'All passed'); sys.exit(bool(T.FAILS))
asyncio.run(main())
