"""Practice mode: the student's other pages load without errors (cards, My packs builder, profile, learn)."""
import asyncio, subprocess, sys, time
import test_practice as T
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx, pg, errs = await T.new_page(b)
            await pg.goto(f'{T.HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3000)
            for path in ['cards.html', 'admin.html?mine=student', 'profile.html', 'mindmap.html?groupId=demo-y10&subjectId=demo-chem-s&subjectName=Chemistry']:
                errs.clear()
                await pg.goto(f'{T.HUB}/{path}'); await pg.wait_for_timeout(3500)
                bar = await pg.locator('#llpr-bar').count()
                print(f'{path}: bar={bar} url={pg.url.split("/")[-1][:40]} errors={[e for e in errs if "favicon" not in e][:3]}')
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
