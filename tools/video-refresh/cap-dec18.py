import asyncio, sys, os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from capx import ctx_for, HUB, HIDE
from playwright.async_api import async_playwright
EXTRA=HIDE+" .bp-scrim,.bp-toast,#toast-container{display:none!important}"
async def hide(pg): await pg.add_style_tag(content=EXTRA); await pg.wait_for_timeout(300)
def top_of(txt, off):
    return f"""(()=>{{const els=[...document.querySelectorAll('*')].filter(e=>e.offsetParent&&e.children.length<40&&e.textContent.trim().startsWith({txt!r}));
      const e=els.sort((a,b)=>a.textContent.length-b.textContent.length)[0]; return e? e.getBoundingClientRect().top+scrollY-{off} : -1;}})()"""
async def scroll_film(pg, url, tab, target_js, outdir, N):
    await pg.goto(f'{HUB}/{url}'); await pg.wait_for_timeout(4000); await hide(pg)
    if tab: await pg.evaluate(tab); await pg.wait_for_timeout(1000)
    await pg.evaluate("document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0,0)")
    y1=await pg.evaluate(target_js); print(outdir,'y1',y1)
    os.makedirs(outdir,exist_ok=True)
    for i in range(N+1):
        await pg.evaluate(f"window.scrollTo(0,{y1*i/N})"); await pg.wait_for_timeout(40)
        await pg.screenshot(path=f'{outdir}/s{i:03d}.png')
async def main(which):
    os.makedirs('shots',exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        if 'desk' in which:
            ctx,pg=await ctx_for(b,'student',1280,720,1.5)
            await scroll_film(pg,'hub.html',None,"(()=>{const e=document.getElementById('plan-wrap');return e.getBoundingClientRect().top+scrollY-118})()",'scroll',160)
            # friends league
            await pg.goto(f'{HUB}/hub.html#friends'); await pg.wait_for_timeout(3500); await hide(pg)
            await pg.evaluate("document.getElementById('tabbtn-friends').click()"); await pg.wait_for_timeout(1200)
            y=await pg.evaluate(top_of('🏆 Friends league',120)); await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path='shots/friends.png')
            # Most time
            await pg.evaluate("[...document.querySelectorAll('button')].filter(b=>/Most time/.test(b.textContent)).slice(0,1).forEach(b=>b.click())"); await pg.wait_for_timeout(900)
            await pg.screenshot(path='shots/friends-time.png')
            # tests: result then boost
            await pg.goto(f'{HUB}/hub.html#tests'); await pg.wait_for_timeout(3500); await hide(pg)
            await pg.evaluate("document.getElementById('tabbtn-tests').click()"); await pg.wait_for_timeout(1200)
            await pg.evaluate("[...document.querySelectorAll('summary')].filter(x=>/How this works/.test(x.textContent)).forEach(x=>x.parentElement.open=false)"); await pg.wait_for_timeout(400)
            y=await pg.evaluate(top_of('Test results',110)); await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path='shots/test-result.png')
            y=await pg.evaluate(top_of('Boost weaker areas',110)); await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path='shots/boost.png')
            await ctx.close()
        if 'phone' in which:
            ctx,pg=await ctx_for(b,'student',390,844,2.77,True)
            await scroll_film(pg,'hub.html',None,"(()=>{const e=document.getElementById('plan-wrap');return e.getBoundingClientRect().top+scrollY-118})()",'pscroll',120)
            await ctx.close()
        if 'parent' in which:
            ctx,pg=await ctx_for(b,'parent',1280,720,1.5)
            await pg.goto(f'{HUB}/parent.html'); await pg.wait_for_timeout(3500); await hide(pg)
            await pg.screenshot(path='shots/parent-home.png'); await pg.screenshot(path='shots/parent-home-full.png', full_page=True)
            btn=await pg.query_selector("button:has-text('Send a nudge')")
            if btn: await btn.click(); await pg.wait_for_timeout(1200)
            await pg.screenshot(path='shots/parent-nudge.png')
            await ctx.close()
        await b.close()
asyncio.run(main(sys.argv[1:]))
