import asyncio, sys, glob, os
from playwright.async_api import async_playwright
HUB='http://localhost:8766'
FONTS_CSS=open('/home/claude/carygibbs.com/tools/press-shots/fonts.css').read()
HIDE=".ww-overlay,#ww{display:none!important} #lldemo-bar,#lldemo-try,#lldemo-note,.ll-dev-stripe,.ll-dev-badge,#ll-beta-tab,.beta-tab,[class*='beta-tab']{display:none!important} body{padding-top:0!important}"
async def route(r):
    u=r.request.url
    if 'fonts.googleapis.com' in u: return await r.fulfill(status=200, content_type='text/css', body=FONTS_CSS)
    if 'fonts.gstatic.com/__local/' in u:
        n=u.split('/')[-1]; p=glob.glob(f'/home/claude/carygibbs.com/tools/press-shots/fonts/node_modules/@fontsource/*/files/{n}')[0]
        return await r.fulfill(status=200, content_type='font/woff2', body=open(p,'rb').read())
    if u.startswith(HUB) or u.startswith('data:') or u.startswith('blob:'): return await r.continue_()
    return await r.fulfill(status=204, body='')
async def ctx_for(b, view, w, h, scale, mobile=False):
    ctx=await b.new_context(viewport={'width':w,'height':h}, device_scale_factor=scale, is_mobile=mobile, has_touch=mobile)
    await ctx.route('**/*', route)
    await ctx.add_init_script("try{localStorage.setItem('ll_install_dismissed',String(Date.now()))}catch(e){}; document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=%r;document.head.appendChild(s)});" % HIDE)
    pg=await ctx.new_page()
    pg.on('pageerror', lambda e: print('  pageerror', str(e)[:160]))
    await pg.goto(f'{HUB}/demo/?view={view}'); await pg.wait_for_timeout(2500)
    return ctx, pg
async def hide(pg):
    await pg.add_style_tag(content=HIDE); await pg.wait_for_timeout(300)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # 1. student hub, desktop, full page
        ctx,pg=await ctx_for(b,'student',1280,720,1.5)
        await pg.goto(f'{HUB}/hub.html'); await pg.wait_for_timeout(3500); await hide(pg)
        print('student url', pg.url)
        await pg.screenshot(path='shots/hub-desk-full.png', full_page=True)
        await ctx.close()
        # 2. student hub phone
        ctx,pg=await ctx_for(b,'student',390,844,2.77,True)
        await pg.goto(f'{HUB}/hub.html'); await pg.wait_for_timeout(3500); await hide(pg)
        await pg.screenshot(path='shots/hub-phone-full.png', full_page=True)
        await ctx.close()
        # 3. parent home + nudge
        ctx,pg=await ctx_for(b,'parent',1280,720,1.5)
        await pg.goto(f'{HUB}/parent.html'); await pg.wait_for_timeout(3500); await hide(pg)
        await pg.screenshot(path='shots/parent-home.png')
        await pg.screenshot(path='shots/parent-home-full.png', full_page=True)
        btn=await pg.query_selector("button:has-text('Send a nudge')")
        if btn: await btn.click(); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='shots/parent-nudge.png')
        await ctx.close()
        # 4. teacher class grid
        ctx,pg=await ctx_for(b,'teacher',1280,1000,1.5)
        await pg.goto(f'{HUB}/teacher-dashboard.html?progress=demo-10c'); await pg.wait_for_timeout(4000); await hide(pg)
        await pg.screenshot(path='shots/teacher-grid.png')
        await ctx.close()
        await b.close()
if __name__=="__main__": asyncio.run(main())
