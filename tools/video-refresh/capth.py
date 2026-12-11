import asyncio
from cap import ctx_for, hide, HUB
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w,h,name in ((1280,720,'teacher-home'),(1280,1000,'teacher-home-tall')):
            ctx,pg=await ctx_for(b,'teacher',w,h,1.5)
            await pg.goto(f'{HUB}/teacher-dashboard.html'); await pg.wait_for_timeout(4000); await hide(pg)
            await pg.screenshot(path=f'shots/{name}.png'); await ctx.close()
        await b.close()
asyncio.run(main())
