"""Memorise it / fading words (FB-35), on the real pages with invented data.
Usage: python3 memorise_check.py [screenshot folder]"""
import asyncio, json, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else ''
c = T.check
SETUP = """(() => { const k = Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k) && (window.__DEMO[k].keyPoints||[]).length)[0]; window.__T = k;
  const D = window.__DEMO; D['users/demo-sam'].myPackId = 'mine';
  D['content/mine'] = { name: 'My flashcards', ownerUid: 'demo-sam' };
  D['content/mine/subjects/eng'] = { name: 'English Literature', emoji: '📚', order: 0 };
  D['content/mine/subjects/eng/topics/mac'] = { name: 'Macbeth quotes', order: 0, cards: [{ id: 'c1', term: 'The witches, Act 1', definition: 'Fair is foul, and foul is fair: hover through the fog and filthy air.' }] };
})();"""
async def shot(pg, n):
    if OUT: await pg.wait_for_timeout(450); await pg.screenshot(path=f'{OUT}/{n}.png')
async def to_end(pg):
    for _ in range(9):
        if await pg.locator('#mm-in').count(): return
        await pg.locator('[data-mm=next]').click()
async def spots(pg): return await pg.evaluate("[...document.querySelectorAll('#mm .mm-w')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })")
async def wide(pg): return await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && document.getElementById('mm-body').scrollWidth <= document.getElementById('mm-body').clientWidth")
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for who, w, h in [('student', 390, 800), ('student', 1280, 850), ('practice', 1280, 850)]:
                print(who, w)
                ctx, pg, errs = await T.new_page(b, 'demo-sam' if who == 'student' else 'demo-parent', w, h)
                await ctx.add_init_script(SETUP)
                await pg.goto(f'{T.HUB}/hub.html' + ('?practice=demo-sam' if who == 'practice' else '')); await pg.wait_for_timeout(2500)
                _, _, _, S, _, Tp = (await pg.evaluate('window.__T')).split('/')
                await pg.goto(f'{T.HUB}/mindmap.html?groupId=demo-y10&subjectId={S}&subjectName=Chemistry&scope={Tp}&view=outline'); await pg.wait_for_timeout(3000)
                await pg.evaluate("document.querySelectorAll('.outline-topic').forEach(t => t.classList.add('open'))")
                await pg.locator('.keypoint-item.learnable:visible').first.click(); await pg.wait_for_timeout(600)
                text = await pg.locator('.learn-short').inner_text()
                c(await pg.locator('#learn-memorise').is_visible(), 'button in the Learn note'); await shot(pg, f'note_{who}{w}')
                writes0 = len(await T.real_writes(pg)); ai0 = T.AI['n']
                await pg.locator('#learn-memorise').click()
                c(await pg.locator('.mm-gap').count() == 0, 'starts with everything showing'); await shot(pg, f'start_{who}{w}')
                place = await spots(pg)
                await pg.locator('[data-order=big]').click(); c(await pg.locator('[data-order=big]').get_attribute('aria-pressed') == 'true', 'big words chosen')
                await pg.locator('[data-mm=next]').click(); a = await pg.locator('.mm-gap').count()
                await pg.locator('[data-mm=next]').click(); d = await pg.locator('.mm-gap').count(); c(0 < a < d, f'more words fade each time ({a}, {d})')
                await pg.locator('.mm-gap').first.click(); c((await pg.locator('.mm-gap.seen').inner_text()).strip() != '', 'tap a gap to peek'); await shot(pg, f'half_{who}{w}')
                c(await wide(pg), 'fits the screen')
                await pg.keyboard.press('ArrowRight'); c(await pg.locator('.learn-short').inner_text() == text, 'keys do not move the page behind')
                await pg.locator('[data-mm=next]').click(); await pg.locator('[data-mm=next]').click(); await shot(pg, f'letters_{who}{w}')
                c(await spots(pg) == place, 'no word has moved, first letters')
                await to_end(pg); c(await pg.locator('#mm-check').is_disabled(), 'Check waits for some typing')
                c(await spots(pg) == place, 'no word has moved, last step')
                words = text.split()
                await pg.locator('#mm-in').fill(' '.join(words[:len(words)//2])); await shot(pg, f'type_{who}{w}'); await pg.locator('#mm-check').click()
                c(await pg.locator('.mm-missed').count() > 0, 'missed words marked'); c(await spots(pg) == place, 'no word has moved, result'); await shot(pg, f'missed_{who}{w}')
                c(await pg.evaluate("!document.querySelector('.learn-mark.on')"), 'not counted as learnt')
                await pg.locator('[data-mm=retry]').click(); await pg.locator('#mm-in').fill(text.lower().replace('.', '')); await pg.locator('#mm-check').click()
                c('Every word!' in await pg.locator('.mm-head').inner_text(), 'whole thing right'); await shot(pg, f'right_{who}{w}')
                await pg.wait_for_timeout(500)
                wr = json.dumps((await T.real_writes(pg))[writes0:])
                c(('learned' in wr) == (who == 'student'), 'counts as learnt for the student, nothing real in practice')
                if await pg.locator('[data-mm=nextone]').count():
                    await pg.locator('[data-mm=nextone]').click(); c(await pg.locator('.mm-gap').count() == 0 and await pg.locator('#mm').count() == 1, 'Next one opens fresh')
                await pg.keyboard.press('Escape'); c(await pg.locator('#mm').count() == 0 and await pg.evaluate("document.body.classList.contains('learn-open')"), 'Escape closes only this')
                c(T.AI['n'] <= ai0 + 1, 'no AI used')
                await pg.locator('#learn-close').click(); await pg.evaluate("switchView('flashcards')"); await pg.wait_for_timeout(700)
                c(await pg.locator('#fc-memorise').is_visible(), 'button on Learn cards'); await shot(pg, f'cards_{who}{w}')
                await pg.locator('#fc-memorise').click(); c(await pg.locator('#mm').count() == 1, 'opens from a card'); await pg.keyboard.press('Escape')
                # My flashcards
                await pg.goto(f'{T.HUB}/cards.html'); await pg.wait_for_timeout(2200); await shot(pg, f'mycards_{who}{w}')
                await pg.locator('[data-action=study]').first.click(); await pg.locator('[data-study=memorise]').click()
                await pg.keyboard.press('Space'); c(await pg.locator('.flip.flipped').count() == 0, 'Space does not flip the card behind')
                await to_end(pg); await pg.locator('[data-mm=said]').click(); await pg.locator('[data-mm=said-yes]').click()
                c("got it" in await pg.locator('.mm-head').inner_text(), 'said aloud, checked by the student'); await pg.locator('.mm-acts [data-mm=close]').click()
                await pg.locator('[data-study=close]').click()
                await pg.locator('#btn-memorise').click()
                await pg.locator('#own-text').fill('Two words'); c(await pg.locator('#own-go').is_disabled(), 'too short to start')
                x = '<img src=x onerror=window.__bad=1> tomorrow and tomorrow and tomorrow, ' + 'creeps in this petty pace from day to day. ' * 6
                await pg.locator('#own-text').fill(x); await pg.locator('#own-go').click()
                c('Part 1 of' in await pg.locator('.mm-part').inner_text() and not await pg.evaluate('window.__bad'), 'long text in parts, typed code is just text')
                for _ in range(8):
                    lab = await pg.locator('.mm-part').inner_text()
                    await to_end(pg); await pg.locator('[data-mm=said]').click(); await pg.locator('[data-mm=said-yes]').click()
                    if not await pg.locator('[data-mm=part]').count(): break
                    await pg.locator('[data-mm=part]').click()
                c(lab == 'Now all together', 'parts, then the whole thing')
                await pg.locator('.mm-acts [data-mm=close]').click(); await pg.locator('#btn-memorise').click()
                c(await pg.locator('[data-own]').count() == 1, 'last quote kept on the device'); await shot(pg, f'own_{who}{w}')
                c(not [e for e in errs if not e.startswith('console')], f'no page errors {errs[:2]}')
                await ctx.close()
            await b.close()
    finally: srv.terminate()
    print('FAILED: ' + '; '.join(T.FAILS) if T.FAILS else 'All passed'); sys.exit(bool(T.FAILS))
asyncio.run(main())
