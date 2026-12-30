"""Show me how, red words (FB-161): the option and the reason, on the real quiz page.
Usage: python3 red_words_check.py [screenshot folder]"""
import asyncio, json, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else ''
c = T.check
Q = {'type': 'mcq', 'question': 'Which statement about arteries is correct?', 'options': [{'text': 'They carry blood away from the heart', 'correct': True}, {'text': 'They carry blood towards the heart <b>'}, {'text': 'They have valves along their length'}], 'explanation': 'Arteries take blood away from the heart.'}
WORDS = {'w': 'towards'}
async def worker(r):
    b = r.request.post_data or ''
    if '"hint"' not in b: return await T.route(r)
    j = {'steps': ['Think about which way arteries take blood.', 'Picture blood leaving with each beat.', 'It leaves the heart, so away.'], 'why': "That's the job of veins.", 'covered': True, 'note': None, 'plus': True, 'cap': None, 'left': None}
    if WORDS['w'] is not None: j['words'] = WORDS['w']
    await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(j))
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for words, want in [('towards', 2), ('', 0), (None, 0), ('not in it', 0)]:
                print('words:', repr(words)); WORDS['w'] = words
                ctx, pg, errs = await T.new_page(b, 'demo-sam', 390, 900)
                await ctx.route('**/*workers.dev/**', worker)
                await ctx.add_init_script(f"for (const k in window.__DEMO) if (/questions\\/[^/]+$/.test(k)) window.__DEMO[k] = {json.dumps(Q)};")
                await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_timeout(2000)
                _, _, _, S, _, Tp = (await pg.evaluate("Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k))[0]")).split('/')
                await pg.goto(f'{T.HUB}/quiz.html?groupId=demo-y10&subjectId={S}&subjectName=Biology&topicId={Tp}&topicName=T'); await pg.wait_for_timeout(2500)
                await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
                await pg.locator('.option-btn', has_text='towards').click(); await pg.locator('#btn-submit').click(); await pg.wait_for_timeout(300)
                await pg.locator('#hint-more').click(); await pg.wait_for_timeout(500)
                c(await pg.locator('.ww').count() == 0, 'nothing red at step 1')
                await pg.locator('#hint-more').click(); await pg.wait_for_timeout(400)
                c(await pg.locator('.ww').count() == want, f'step 2: {want} places in red')
                t = await pg.locator('.option-btn.wrong').inner_text()
                c('They carry blood towards the heart <b>' in t, 'the option still reads the same')
                if OUT and words: await pg.screenshot(path=f'{OUT}/red_{words.replace(" ", "_")}.png', full_page=True)
                await pg.locator('.option-btn', has_text='away').click(); await pg.locator('#btn-submit').click(); await pg.wait_for_timeout(300)
                c('help' in (await pg.locator('#feedback-banner').inner_text()).lower() and not [e for e in errs if not e.startswith('console')], f'then right with help {errs[:2]}')
                await ctx.close()
            await b.close()
    finally: srv.terminate()
    print('FAILED: ' + '; '.join(T.FAILS) if T.FAILS else 'All passed'); sys.exit(bool(T.FAILS))
asyncio.run(main())
