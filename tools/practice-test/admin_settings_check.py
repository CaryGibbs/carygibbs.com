import asyncio, json
import test_practice as T
from playwright.async_api import async_playwright
import subprocess, sys, time
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(T.PORT)], cwd=T.HUBDIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            T.EXTRA += "\n;window.__DEMO['users/demo-admin'] = { name: 'Cary Gibbs', role: 'admin', roles: ['admin','parent'] };"
            ctx, pg, errs = await T.new_page(b, uid='demo-admin')
            await pg.goto(f'{T.HUB}/hub.html?practice=demo-sam'); await pg.wait_for_timeout(3500)
            bar = await pg.locator('#llpr-bar').inner_text()
            print('bar:', bar.replace('\n', ' | ')[:160])
            await pg.goto(f'{T.HUB}/admin.html?settings=demo-sam'); await pg.wait_for_timeout(6000)
            print('settings section:', await pg.locator('#as-settings select').count(), 'selects')
            await pg.select_option('#ul-why', index=1)
            await pg.locator('#unlock-student .btn-primary').click(); await pg.wait_for_timeout(2500)
            print('settings section after reason:', await pg.locator('#as-settings select').count(), 'selects')
            await pg.select_option('#sts-look', 'focus'); await pg.wait_for_timeout(1200)
            rec = await pg.evaluate("JSON.parse(sessionStorage.getItem('testreal:fs') || '{}')['users/demo-sam'] || {}")
            print('saved look:', rec.get('look'), rec.get('settingsNote'))
            print('errors:', [e for e in errs][:5])
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
