"""Listen (FB-157): what gets read out, on the real pages with invented data and a stand-in voice
that records its words (window.__said). Usage: python3 listen_check.py [screenshot folder]"""
import asyncio, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else ''
VOICE = r"""(() => { window.__said = []; let q = [], cur = null, timer = null;
  const V = [{ name: 'Online Sonia', lang: 'en-GB', localService: false, default: true }, { name: 'US', lang: 'en-US', localService: true }, { name: 'Hazel', lang: 'en-GB', localService: true }, { name: 'Hortense', lang: 'fr-FR', localService: true }, { name: 'Amelie', lang: 'fr-CA', localService: true }, { name: 'Online Elvira', lang: 'es-ES', localService: false }];
  window.SpeechSynthesisUtterance = function (t) { this.text = t; this.volume = 1; };
  const pump = () => { if (cur || !q.length) return; cur = q.shift(); const u = cur; setTimeout(() => { if (cur !== u) return; if (u.text.trim()) window.__said.push([u.text, u.voice && u.voice.name, u.rate]); u.onstart && u.onstart({});
      timer = setTimeout(() => { if (cur !== u) return; cur = null; u.onend && u.onend({}); pump(); }, window.__slow || 25); }, 5); };
  const s = { getVoices: () => window.__novoice ? V.slice(0, 1) : V, speak: u => { q.push(u); pump(); }, cancel: () => { q = []; const u = cur; cur = null; clearTimeout(timer); u && u.onerror && u.onerror({ error: 'canceled' }); },
    resume() {}, addEventListener() {}, removeEventListener() {}, paused: false, get speaking() { return !!cur; }, get pending() { return q.length > 0; } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => s }); })();"""
said = lambda pg: pg.evaluate('window.__said')
async def fresh(b, uid, extra='', w=1528, h=698):
    ctx, pg, errs = await T.new_page(b, uid, w, h)
    await ctx.add_init_script(VOICE + extra)
    return ctx, pg, errs
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    c = T.check
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx, pg, errs = await fresh(b, 'demo-sam')
            await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_timeout(2500)
            key = await pg.evaluate("Object.keys(window.__DEMO).filter(k => /^content\\/demo-y10\\/subjects\\/[^/]+\\/topics\\/[^/]+$/.test(k))[0]")
            _, _, _, S, _, Tp = key.split('/')
            quiz = f'{T.HUB}/quiz.html?groupId=demo-y10&subjectId={S}&subjectName=Chemistry&topicId={Tp}&topicName=T'
            async def run_quiz(pg, auto, shots=''):
                await pg.goto(quiz); await pg.wait_for_timeout(2500)
                await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
                seen = set()
                for i in range(14):
                    if await pg.locator('#screen-results').is_visible(): break
                    if auto: await pg.wait_for_timeout(500)
                    kind = await pg.locator('#q-type-pill').inner_text()
                    if not auto:
                        c(await pg.locator('#q-listen').is_visible(), f'Listen on a {kind} question') if kind not in seen else None
                        await pg.evaluate('window.__said = []'); await pg.locator('#q-listen').click(); await pg.wait_for_timeout(1000)
                    got = await said(pg)
                    if kind not in seen: print('     ', kind, [g[0] for g in got][:9])
                    if kind not in seen: c(len(got) > 0 and all(g[1] == 'Hazel' for g in got), f'{kind}: read by the British voice on the device')
                    if kind == 'MCQ' and kind not in seen: c(any(g[0].startswith('A: ') for g in got) , 'choices read with their letters')
                    seen.add(kind)
                    if shots and i == 0:
                        await pg.evaluate('window.__slow = 4000'); await pg.locator('#q-listen').click(); await pg.wait_for_timeout(300)
                        c(await pg.locator('.ll-reading').count() == 1 and 'Stop' in await pg.locator('#q-listen').inner_text(), 'words lit up while read, button says Stop')
                        await pg.screenshot(path=f'{shots}.png')
                        await pg.locator('#q-listen').click(); await pg.wait_for_timeout(150)
                        c(await pg.locator('.ll-reading').count() == 0 and 'Listen' in await pg.locator('#q-listen').inner_text(), 'tapped again: stops')
                        await pg.evaluate('window.__slow = 25')
                    await pg.evaluate('window.__said = []')
                    if await pg.locator('#input-mcq').is_visible(): await pg.locator('#mcq-options button').last.click()
                    elif await pg.locator('#input-tf').is_visible(): await pg.locator('.tf-btn.true-btn').click()
                    elif await pg.locator('#input-fill').is_visible(): await pg.locator('#fill-input').fill('zzz')
                    elif await pg.locator('#input-short').is_visible(): await pg.locator('#short-input').fill('An answer with several words')
                    elif await pg.locator('#input-match').is_visible():
                        for n in range(await pg.locator('#match-left .match-item').count()):
                            await pg.locator('#match-left .match-item').nth(n).click(); await pg.locator('#match-right .match-item').nth(n).click()
                    elif await pg.locator('#input-method').is_visible(): await pg.locator('#method-working').fill('1+1'); await pg.locator('#method-answer').fill('2')
                    if await pg.locator('#btn-submit').is_visible(): await pg.locator('#btn-submit').click()
                    await pg.wait_for_timeout(500)
                    if await pg.locator('#hint-answer').is_visible(): await pg.locator('#hint-answer').click(); await pg.wait_for_timeout(200)
                    if not auto and await pg.locator('#fb-listen').is_visible() and 'fb' not in seen:
                        seen.add('fb'); await pg.locator('#fb-listen').click(); await pg.wait_for_timeout(500); g = await said(pg); print('      feedback', [x[0] for x in g]); c(len(g) > 0, 'explanation read')
                        if shots: await pg.screenshot(path=f'{shots}-after.png')
                    if not auto and await pg.locator('#ai-listen').is_visible() and 'ai' not in seen:
                        seen.add('ai'); await pg.locator('#ai-listen').click(); await pg.wait_for_timeout(500); print('      marking', [x[0] for x in await said(pg)])
                    await pg.evaluate('window.__said = []')
                    if await pg.locator('#btn-next').is_visible(): await pg.locator('#btn-next').click()
                    await pg.wait_for_timeout(500)
                if not auto:
                    n = pg.locator('.ans-item.open .ans-listen')
                    c(await n.count() > 0, 'Listen on the answers at the end')
                    if await n.count(): await pg.evaluate('window.__said = []'); await n.first.click(); await pg.wait_for_timeout(600); print('      review', [x[0] for x in await said(pg)])
            print('Quiz, pressing Listen'); await run_quiz(pg, False, f'{OUT}/quiz' if OUT else '')
            # Every kind of question, shown one at a time from the demo's packs
            kinds = await pg.evaluate(r'''() => { const D = window.__DEMO, out = {}; for (const k in D) { const m = k.match(/^content\/([^/]+)\/subjects\/([^/]+)\/topics\/([^/]+)\/questions\/([^/]+)$/); const t = D[k].type; if (m && ['fill','match','short','method'].includes(t) && !out[t]) out[t] = m.slice(1, 4); } return out; }''')
            print('      kinds in the demo:', list(kinds))
            for kind, (P, SS, TT) in kinds.items():
                await pg.goto(f'{T.HUB}/quiz.html?groupId={P}&subjectId={SS}&subjectName=Science&topicId={TT}&topicName=T'); await pg.wait_for_timeout(2000)
                await pg.evaluate(f"['mcq','tf','fill','match','short','method'].forEach(t => {{ const b = [...document.querySelectorAll('#type-list .type-opt')].find(x => (x.getAttribute('onclick') || '').includes(`'${{t}}'`)); if (b && !b.disabled && b.classList.contains('on') !== (t === '{kind}')) b.click(); }})"); await pg.wait_for_timeout(200)
                await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
                await pg.evaluate('window.__said = []'); await pg.locator('#q-listen').click(); await pg.wait_for_timeout(1200)
                g = [x[0] for x in await said(pg)]; print('     ', kind, '|', await pg.locator('#q-type-pill').inner_text(), g[:14]); c(len(g) > 0, f'{kind} question read')
            c(not errs, f'no page errors ({errs[:3]})')
            print('Learn and flashcards'); errs.clear()
            await pg.goto(f'{T.HUB}/mindmap.html?groupId=demo-y10&subjectId={S}&subjectName=Chemistry&topicId={Tp}&view=cards'); await pg.wait_for_timeout(3000)
            c(await pg.locator('#fc-listen').is_visible(), 'Listen under the card')
            await pg.locator('#fc-listen').click(); await pg.wait_for_timeout(300); front = await said(pg)
            await pg.locator('#flashcard').click(); await pg.evaluate('window.__said = []'); await pg.locator('#fc-listen').click(); await pg.wait_for_timeout(300); back = await said(pg)
            print('      ', front, back); c(front and back and front != back, 'reads the side that is showing')
            if OUT: await pg.screenshot(path=f'{OUT}/cards.png')
            await pg.goto(f'{T.HUB}/mindmap.html?groupId=demo-y10&subjectId={S}&subjectName=Chemistry&topicId={Tp}&view=outline'); await pg.wait_for_timeout(3000)
            pt = pg.locator('#view-outline [data-term]:visible, #view-outline .outline-kp:visible').first
            if await pt.count():
                await pt.click(); await pg.wait_for_timeout(1500); await pg.evaluate('window.__said = []')
                if await pg.locator('#learn-listen').is_visible():
                    await pg.locator('#learn-listen').click(); await pg.wait_for_timeout(700); print('      note', [x[0] for x in await said(pg)][:8]); c(len(await said(pg)) > 0, 'Learn note read')
                    if OUT: await pg.screenshot(path=f'{OUT}/learn.png')
                else: c(False, 'Learn Listen visible')
            else: c(False, 'found a Learn point')
            await pg.goto(f'{T.HUB}/cards.html'); await pg.wait_for_timeout(2500)
            if await pg.locator('[data-action="study"]').count():
                ids = await pg.evaluate("[...document.querySelectorAll('[data-action=study]')].map(b => (b.closest('.set-card, .card') || b.parentElement.parentElement).innerText.slice(0, 80))"); print('      ', ids)
                n = 0
                for k in range(len(ids)):
                    await pg.locator('[data-action="study"]').nth(k).click(); await pg.wait_for_timeout(500)
                    if await pg.locator('#st-listen').count(): n = 1; break
                    await pg.locator('[data-study="close"]').click()
                if n: await pg.evaluate('window.__said = []'); await pg.locator('#st-listen').click(); await pg.wait_for_timeout(300); c(await said(pg) == [] and 'Spanish voice' in await pg.locator('body').inner_text(), 'Spanish set: says a Spanish voice is needed')
            else: print('       (no own flashcard sets in the demo)')
            c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()

            ctx, pg, errs = await fresh(b, 'demo-sam', "for (const k in window.__DEMO) if (/demo-span/.test(k) && window.__DEMO[k].name) window.__DEMO[k].name = 'Towns';")
            await pg.goto(f'{T.HUB}/cards.html'); await pg.wait_for_timeout(2500); await pg.locator('[data-action="study"]').first.click(); await pg.wait_for_timeout(500)
            await pg.locator('#st-listen').click(); await pg.wait_for_timeout(300); a = await said(pg)
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(300); n = await said(pg); c(len(a) == 1 and len(n) == 2 and not await pg.locator('.flip.flipped').count(), 'own flashcards read; Space on Listen presses it')
            await pg.locator('.flip').click(); await pg.wait_for_timeout(200); await pg.locator('#st-listen').click(); await pg.wait_for_timeout(300); c((await said(pg))[-1][0] != a[0][0], 'the other side after a flip'); await ctx.close()

            print('Read automatically'); 
            ctx, pg, errs = await fresh(b, 'demo-sam', "window.__DEMO['users/demo-sam'].readAloud = true;")
            await run_quiz(pg, True); c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()

            print('Reading text, Show me how steps')
            ctx, pg, errs = await fresh(b, 'demo-sam', "window.__DEMO['users/demo-sam'].tier = 'plus'; for (const k in window.__DEMO) if (/questions\\/[^/]+$/.test(k)) window.__DEMO[k].passage = { title: 'The Old Pier', text: 'The tide was out. Sam waited.' };")
            async def hint(r):
                if '"hint"' in (r.request.post_data or ''): return await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body='{"steps":["Think about 5 cm³.","Next bit.","The end."],"why":"","plus":true}')
                return await r.fallback()
            await ctx.route('**/*workers.dev/**', hint)
            await pg.goto(quiz); await pg.wait_for_timeout(2500)
            await pg.evaluate("['tf','fill','match','short'].forEach(t => { const x = [...document.querySelectorAll('#type-list .type-opt.on')].find(x => x.getAttribute('onclick').includes(`'${t}'`)); x && x.click(); })")
            await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
            await pg.locator('#psg-listen').click(); await pg.wait_for_timeout(400); g = [x[0] for x in await said(pg)]; c(g == ['The Old Pier.', 'The tide was out.', 'Sam waited.'], f'reading text read ({g})')
            for i in range(7):
                await pg.locator('#mcq-options button').first.click(); await pg.locator('#btn-submit').click(); await pg.wait_for_timeout(400)
                if await pg.locator('#hint-more').is_visible(): break
                await pg.locator('#btn-next').click(); await pg.wait_for_timeout(400)
            c(not await pg.locator('#fb-listen').is_visible(), 'no answer to listen to while hints are on offer')
            await pg.locator('#hint-more').click(); await pg.wait_for_timeout(600); await pg.evaluate('window.__said = []'); await pg.locator('#hint-listen').click(); await pg.wait_for_timeout(400)
            g = [x[0] for x in await said(pg)]; c('Think about 5 cubic centimetres.' in g, f'step read ({g})'); c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()

            print('Language subject, no local voice')
            ctx, pg, errs = await fresh(b, 'demo-sam', f"window.__DEMO['content/demo-y10/subjects/{S}'].name = 'German';")
            await pg.goto(quiz.replace('Chemistry', 'German')); await pg.wait_for_timeout(2500); await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(800)
            c(not await pg.locator('#q-listen').is_visible(), 'no Listen in German'); await ctx.close()
            ctx, pg, errs = await fresh(b, 'demo-sam', 'window.__novoice = true;', 390, 844)
            await pg.goto(quiz); await pg.wait_for_timeout(2500); await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(800)
            if OUT: await pg.screenshot(path=f'{OUT}/phone.png')
            c(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone: no sideways scroll')
            await pg.locator('#q-listen').click(); await pg.wait_for_timeout(300)
            c(await said(pg) == [] and "doesn't have an English voice" in await pg.locator('body').inner_text(), 'only an online voice: says so, sends nothing'); await ctx.close()

            print('French and Spanish')
            Q = {'type': 'mcq', 'question': 'What does la vivienda mean?', 'options': [{'text': 'pan'}, {'text': 'la casa', 'correct': True}, {'text': 'el perro'}], 'explanation': 'La vivienda means housing.'}
            FQ = {'type': 'mcq', 'question': 'Which means "I ate an apple"?', 'options': [{'text': "J'ai mangé une pomme", 'correct': True}, {'text': 'Je mange du pain'}, {'text': 'Nous avons bu'}], 'explanation': "J'ai mangé is the perfect tense."}
            for name, q in (('French', FQ), ('Spanish', Q)):
                import json
                ctx, pg, errs = await fresh(b, 'demo-sam', f"window.__DEMO['content/demo-y10/subjects/{S}'].name = '{name}'; for (const k in window.__DEMO) if (/questions\\/[^/]+$/.test(k)) window.__DEMO[k] = {json.dumps(q)};")
                await pg.goto(quiz.replace('Chemistry', name)); await pg.wait_for_timeout(2500); await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(1200)
                c(await pg.locator('#q-listen').is_visible(), f'Listen in {name}')
                await pg.locator('#q-listen').click(); await pg.wait_for_timeout(1500); g = await said(pg)
                if name == 'French':
                    print('      ', [(x[0], x[1]) for x in g])
                    c(any('mangé' in x[0] and x[1] == 'Hortense' for x in g) and all(x[1] == 'Hazel' for x in g if 'Which' in x[0] or x[0] in ('A:', 'B:', 'C:')), 'each part read by its own voice, France first')
                    await pg.locator('#mcq-options button').first.click(); await pg.locator('#btn-submit').click(); await pg.wait_for_timeout(500)
                    if await pg.locator('#hint-answer').is_visible(): await pg.locator('#hint-answer').click(); await pg.wait_for_timeout(200)
                    await pg.evaluate('window.__said = []'); await pg.locator('#fb-listen').click(); await pg.wait_for_timeout(900); print('       after:', [(x[0], x[1]) for x in await said(pg)])
                else: c(g == [] and "doesn't have a Spanish voice" in await pg.locator('body').inner_text(), 'only an online Spanish voice: says so, sends nothing')
                c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
            ctx, pg, errs = await fresh(b, 'demo-sam', "for (const k in window.__DEMO) if (/demo-span/.test(k)) window.__DEMO[k].name = window.__DEMO[k].name && window.__DEMO[k].name.replace('Spanish', 'French');")
            await pg.goto(f'{T.HUB}/cards.html'); await pg.wait_for_timeout(2500); await pg.locator('[data-action="study"]').first.click(); await pg.wait_for_timeout(700)
            await pg.locator('#st-listen').click(); await pg.wait_for_timeout(700); print('       card', await said(pg)); c(len(await said(pg)) > 0 and not errs, f'cards in a language set ({errs[:3]})'); await ctx.close()

            print('Parent using View as (practice mode)')
            ctx, pg, errs = await fresh(b, 'demo-parent', "window.__DEMO['users/demo-sam'].readAloud = true;")
            await pg.goto(f'{T.HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3000)
            await pg.goto(quiz); await pg.wait_for_timeout(2500)
            await pg.evaluate("document.querySelectorAll('.llpr-note button, .llpr-ok').forEach(x => x.click())")
            await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(700)
            c('practice mode' in (await pg.locator('body').inner_text()).lower(), 'in practice mode')
            c(len(await said(pg)) > 0, "Sam's automatic reading works for the parent")
            await pg.wait_for_timeout(600); await pg.evaluate('window.__said = []'); await pg.locator('#q-listen').click(); await pg.wait_for_timeout(600)
            c(len(await said(pg)) > 0, 'Listen works for the parent')
            c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()

            print('Accents and choosing a voice (FB-167)')
            SPAN = f"window.__DEMO['content/demo-y10/subjects/{S}'].name = 'Spanish'; for (const k in window.__DEMO) if (/questions\\/[^/]+$/.test(k)) window.__DEMO[k] = {json.dumps(Q)};"
            MEX = "speechSynthesis.getVoices().push({ name: 'Microsoft Sabina - Spanish (Mexico)', lang: 'es-MX', localService: true });"
            ctx, pg, errs = await fresh(b, 'demo-sam', SPAN + MEX, 390, 844)
            async def spanish():
                await pg.goto(quiz.replace('Chemistry', 'Spanish')); await pg.wait_for_timeout(2500); await pg.locator('#btn-start-quiz').click(); await pg.wait_for_timeout(1200)
                await pg.locator('#q-listen').click(); await pg.wait_for_timeout(1500); return await said(pg)
            g = await spanish(); note = pg.locator('#ll-voice-note')
            c(any('Sabina' in x[1] for x in g) and await note.count() == 1 and 'Latin American' in await note.inner_text(), 'only a Mexican voice: still reads, and says so')
            await note.locator('[data-how]').click(); c('Spanish (Spain)' in await note.inner_text(), 'how to add one')
            if OUT: await pg.screenshot(path=f'{OUT}/accent-note.png')
            await note.locator('[data-ok]').click(); await spanish(); c(await note.count() == 0, 'not shown again after OK')
            c(await pg.evaluate("document.querySelector('#q-listen') && document.documentElement.scrollWidth <= innerWidth"), 'phone: no sideways scroll')
            c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
            ctx, pg, errs = await fresh(b, 'demo-sam', SPAN + MEX + "speechSynthesis.getVoices().push({ name: 'Mónica', lang: 'es-ES', localService: true }, { name: 'Eddy (Spanish (Spain))', lang: 'es-ES', localService: true });", 390, 844)
            g = await spanish(); c(any(x[1] == 'Mónica' for x in g) and await pg.locator('#ll-voice-note').count() == 0, 'Spain voice there: used, no note')
            await pg.goto(f'{T.HUB}/profile.html'); await pg.wait_for_timeout(2500); await pg.locator('#tabbtn-settings').click()
            sel = pg.locator('#listen-voice-es'); print('      ', (await sel.inner_text()).split('\n'))
            c('Auto: Spain, Mónica' in await sel.inner_text() and 'Online' not in await sel.inner_text(), 'voices by accent, none online')
            await sel.select_option('Microsoft Sabina - Spanish (Mexico)|es-MX'); await pg.evaluate('window.__said = []'); await pg.locator('#listen-try-es').click(); await pg.wait_for_timeout(400)
            g = await said(pg); c(g and all('Sabina' in x[1] for x in g), 'sample uses the chosen voice')
            await pg.locator('#listen-voices').scroll_into_view_if_needed()
            if OUT: await pg.screenshot(path=f'{OUT}/voices.png')
            c(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone: no sideways scroll')
            g = await spanish(); c(any('Sabina' in x[1] for x in g) and await pg.locator('#ll-voice-note').count() == 0, 'chosen voice used in the quiz, no note')
            pick = lambda vs: pg.evaluate("async vs => (await import('/listen.js?v=test')).pickVoice(vs.map(([name, lang, d]) => ({ name, lang, default: !!d, localService: true })), 'es', null)?.name", vs)
            c(await pick([['Eddy', 'es-ES'], ['Paulina', 'es-MX']]) == 'Eddy', 'a basic Spain voice beats a Latin American one')
            c(await pick([['Eddy', 'es-ES', 1], ['Mónica', 'es-ES', 1]]) == 'Mónica', 'every voice marked default: the proper one')
            c(await pick([['a', 'es_US'], ['b', 'es_ES']]) == 'b' and await pick([['m', 'spa-MEX-f000'], ['s', 'spa-ESP-f000']]) == 's', 'Android spellings of es-ES')
            c(await pick([['Helena', 'en-GB']]) is None, 'no Spanish voice: none')
            c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()

            print('Settings')
            ctx, pg, errs = await fresh(b, 'demo-parent')
            await pg.goto(f'{T.HUB}/parent.html#progress/demo-sam/settings'); await pg.wait_for_timeout(3500)
            if await pg.locator('#mtab-goals').is_visible(): await pg.locator('#mtab-goals').click()
            await pg.wait_for_timeout(300); c(await pg.locator('#manage-read').is_visible(), 'parent sees the setting')
            await pg.locator('#manage-read').check()
            if OUT: await pg.locator('#manage-read').scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/parent.png')
            await pg.evaluate("[...document.querySelectorAll('button')].find(b => b.offsetParent && /^\\s*Save/.test(b.textContent))?.click()"); await pg.wait_for_timeout(1500)
            u = await pg.evaluate("(JSON.parse(sessionStorage.getItem('__realWrites') || '[]')).map(w => JSON.stringify(w)).filter(w => w.includes('readAloud'))")
            c(any('readAloud' in x for x in u), f'saved for the student ({[x[:120] for x in u]})'); c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
            ctx, pg, errs = await fresh(b, 'demo-sam')
            await pg.goto(f'{T.HUB}/profile.html'); await pg.wait_for_timeout(2500)
            await pg.locator('#tabbtn-settings').click()
            c(await pg.locator('#listen-section').is_visible(), 'student sees the setting in Profile')
            await pg.locator('#listen-speed').select_option('slow'); await pg.locator('#listen-try').click(); await pg.wait_for_timeout(300); c((await said(pg))[-1][2] == 0.8, 'slower speed used')
            await pg.locator('#listen-auto').check(); await pg.wait_for_timeout(400)
            c(await pg.evaluate("(sessionStorage.getItem('__realWrites') || '').includes('readAloud')"), 'saved')
            if OUT: await pg.locator('#listen-section').scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/profile.png')
            c(not errs, f'no page errors ({errs[:3]})')
            await b.close()
    finally: srv.terminate()
    print('\nFAILED:' if T.FAILS else '\nAll passed', T.FAILS or '')
asyncio.run(main())
