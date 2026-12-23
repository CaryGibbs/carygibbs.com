"""KS3 "Your subjects" checks (23 Dec 2026): new student → subjects → first
topic, the Start here card, class notes prefilled, and the parent's Add a student.
Uses test_practice.py's server and in-memory database.
Usage: python3 ks3_setup_check.py [screenshot folder]"""
import asyncio, json, os, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else ''
T.EXTRA += """(function(){ var D = window.__DEMO, now = Date.now();
  var base = { email:'n@example.com', role:'student', roles:['student'], ageBand:'13-15', trialEnds: now+6*864e5, emailVerified:true, xp:0, sessions:[], groupIds:[], createdAt: now };
  D['users/ks3-new'] = Object.assign({ name:'Noor Test' }, base);
  D['users/ks3-saved'] = Object.assign({ name:'Noor Test' }, base, { schoolYear:'Year 8', schoolYearAcad:2026, studyProfile:{ v:1, level:'KS3', by:'student', at: now, subjects:[{s:'Maths',b:'',t:'',st:'requested'},{s:'Science',b:'',t:'',st:'requested'},{s:'French',b:'',t:'',st:'none'}] } });
})();"""
READ = """async () => { const F = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js'); const db = F.getFirestore();
  const p = (await F.getDocs(F.query(F.collection(db,'content'), F.where('ownerUid','==','ks3-saved')))).docs[0]; if (!p) return { pack:{}, subject:{}, topic:'' };
  const s = (await F.getDocs(F.collection(db,`content/${p.id}/subjects`))).docs[0]; const t = (await F.getDocs(F.collection(db,`content/${p.id}/subjects/${s.id}/topics`))).docs[0];
  const pd = p.data(), sd = s.data(); return { pack:{ name:pd.name, yearFor:pd.yearFor, schoolYear:pd.schoolYear }, subject:{ name:sd.name, level:sd.level, emoji:sd.emoji }, topic:t.data().name }; }"""
async def shot(pg, n):
    if OUT: await pg.screenshot(path=f'{OUT}/{n}.png')
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    c = T.check
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for w, h, tag in ((1280, 900, 'desk'), (390, 844, 'phone')):
                print('New KS3 student', tag)
                ctx, pg, errs = await T.new_page(b, 'ks3-new', w, h)
                await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_selector('#sx-setup [data-sx-level="KS3"]', timeout=15000)
                await pg.click('[data-sx-level="GCSE"]'); await pg.click('[data-sx-subject="Drama"]')
                c(await pg.locator('.sx-r.none').count() == 1 and not await pg.locator('.sx-own').count(), 'GCSE still shows Not here yet with a request')
                await pg.click('[data-sx-level="KS3"]')
                await pg.click('[data-sx-year="Year 8"]')
                for s in ('Maths', 'English', 'Science', 'French'): await pg.click(f'[data-sx-subject="{s}"]')
                body = await pg.locator('#sx-setup').inner_text()
                c('not here yet' not in body.lower() and await pg.locator('.sx-own').count() == 1, 'one panel, no "Not here yet"')
                c((await pg.inner_text('#sx-save')) == 'Next: add a topic', 'button moves them on')
                await pg.locator('.sx-tell').scroll_into_view_if_needed(); await shot(pg, f'1-{tag}')
                await pg.click('#sx-save'); await pg.wait_for_selector('.sx-first-b'); await shot(pg, f'2-{tag}')
                c(await pg.locator('.sx-first-b').count() == 4, 'four subjects, one button each')
                w_ = json.dumps(await T.real_writes(pg)); c('schoolYear' in w_ and 'subjectRequests' in w_, 'school year and requests saved')
                c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
                print('Back on Home', tag)
                ctx, pg, errs = await T.new_page(b, 'ks3-saved', w, h)
                await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_selector('.start-here .sx-first-b', timeout=15000); await pg.wait_for_timeout(1500); await shot(pg, f'3-{tag}')
                c(await pg.locator('.start-here .sx-first-b').count() == 3, 'Start here lists their subjects')
                c(await pg.locator('#sx-setup').count() == 0, 'set-up does not reopen')
                await pg.click('.start-here .sx-first-b:has-text("Science")'); await pg.wait_for_selector('#cn-start', timeout=15000); await pg.wait_for_timeout(700); await shot(pg, f'4-{tag}')
                c(await pg.locator('#cn-pack').is_hidden(), 'not asked about packs')
                c(await pg.input_value('#cn-subj') == '__sub:Science', 'Science chosen')
                c(await pg.locator('#cn-subj').is_hidden() and await pg.locator('#cn-topic').is_hidden(), 'no dropdowns, just the topic')
                c(await pg.evaluate("document.body.dataset.theme") == 'light', 'light theme when none chosen')
                await pg.fill('#cn-topic-new', 'Cells'); await pg.click('#cn-go'); await pg.wait_for_timeout(2500); await shot(pg, f'5-{tag}')
                D = await pg.evaluate(READ)
                c(D['subject'].get('level') == 'KS3' and D['subject'].get('name') == 'Science', f"subject saved as KS3 ({D['subject']})")
                c(D['pack'].get('schoolYear') == 'Year 8' and D['pack'].get('yearFor') == 'ks3-saved' and D['topic'] == 'Cells', f"year pack and topic made ({D['pack'].get('name')}, {D['topic']})")
                c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
            print('Home with subjects, light and dark')
            for th in ('', 'edge'):
                ctx, pg, errs = await T.new_page(b, 'demo-sam')
                await ctx.add_init_script(f"window.__DEMO['users/demo-sam'].theme = {json.dumps(th)}")
                await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_timeout(3500)
                await pg.keyboard.press('Escape'); await pg.evaluate("localStorage.clear()")
                await pg.evaluate("document.querySelector('[data-tab=subjects],[href=\"#subjects\"]')?.click()"); await pg.wait_for_timeout(600); await pg.evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Got it')?.click()"); await pg.wait_for_timeout(500); await shot(pg, f'7-home-{th or "default"}')
                c(await pg.locator('.si-tile svg.si').count() > 0, 'subject icons on Home'); c(not errs, f'no page errors ({errs[:3]})'); await ctx.close()
            ctx, pg, errs = await T.new_page(b, 'ks3-new'); await pg.goto(f'{T.HUB}/hub.html'); await pg.wait_for_selector('#sx-setup'); await pg.click('#sx-setup .modal-close'); await pg.wait_for_timeout(900); await shot(pg, '8-start'); await ctx.close()
            print('Parent, Add a student')
            ctx, pg, errs = await T.new_page(b)
            await pg.goto(f'{T.HUB}/parent.html'); await pg.wait_for_timeout(3500)
            await pg.evaluate("""() => { window._openAddModal(); const m = document.getElementById('child-name'); m.value='Noor Test'; document.getElementById('child-email').value='noor@example.com'; document.getElementById('child-year').value='Year 8'; const o=m.closest('.modal-overlay'); o && o.classList.add('open'); window._addStep(2); }""")
            await pg.wait_for_selector('#add-subjects [data-sx-subject="Maths"]', timeout=8000)
            await pg.click('#add-subjects [data-sx-subject="Maths"]'); await pg.click('#add-subjects [data-sx-subject="Science"]')
            c(await pg.locator('#add-subjects .sx-own').count() == 1 and not await pg.locator('#add-subjects .sx-r.none').count(), 'one panel for the parent too')
            c(not await pg.locator('#add-subjects [data-sx-year]').count(), 'year not asked twice')
            await pg.locator('#add-subjects .sx-own').scroll_into_view_if_needed(); await shot(pg, '6-parent')
            c(not errs, f'no page errors ({errs[:3]})')
            await b.close()
    finally: srv.terminate()
    print('FAILED' if T.FAILS else 'ALL OK', T.FAILS); return bool(T.FAILS)
if __name__ == '__main__': sys.exit(asyncio.run(main()))
