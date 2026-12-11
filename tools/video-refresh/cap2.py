import asyncio, sys
sys.path.insert(0,'/home/claude/vid')
from cap import ctx_for, hide, HUB
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx,pg=await ctx_for(b,'student',1280,720,1.5)
        await pg.goto(f'{HUB}/hub.html'); await pg.wait_for_timeout(4000); await hide(pg)
        await pg.evaluate("document.documentElement.style.scrollBehavior='auto'")
        y1=await pg.evaluate("(()=>{const e=document.getElementById('plan-wrap');return e.getBoundingClientRect().top+scrollY-118})()")
        print('y1',y1)
        import os; os.makedirs('scroll',exist_ok=True)
        N=160
        for i in range(N+1):
            await pg.evaluate(f"window.scrollTo(0,{y1*i/N})"); await pg.wait_for_timeout(40)
            await pg.screenshot(path=f'scroll/s{i:03d}.png')
        await ctx.close(); await b.close()
asyncio.run(main())
