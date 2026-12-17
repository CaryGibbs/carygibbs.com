import asyncio, sys, os
from playwright.async_api import async_playwright
import importlib.util
spec=importlib.util.spec_from_file_location('c','/home/claude/vid/cap.py')
src=open('/home/claude/vid/cap.py').read().replace('asyncio.run(main())','pass')
ns={}; exec(src, ns)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx,pg=await ns['ctx_for'](b,'student',390,844,2.77,True)
        await pg.goto(f"{ns['HUB']}/hub.html"); await pg.wait_for_timeout(4000); await ns['hide'](pg)
        await pg.evaluate("document.documentElement.style.scrollBehavior='auto'")
        y1=await pg.evaluate("(()=>{const e=document.getElementById('plan-wrap');return e.getBoundingClientRect().top+scrollY-118})()")
        print('y1',y1); os.makedirs('pscroll',exist_ok=True)
        N=120
        for i in range(N+1):
            await pg.evaluate(f"window.scrollTo(0,{y1*i/N})"); await pg.wait_for_timeout(40)
            await pg.screenshot(path=f'pscroll/s{i:03d}.png')
        await ctx.close()
        await b.close()
asyncio.run(main())
