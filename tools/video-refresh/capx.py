import asyncio, sys, glob
from playwright.async_api import async_playwright
HUB='http://localhost:8766'; R='/home/claude/carygibbs.com/tools/press-shots'
FONTS_CSS=open(f'{R}/fonts.css').read()
HIDE=".ww-overlay,#ww{display:none!important} #lldemo-bar,#lldemo-try,#lldemo-note,.ll-dev-stripe,.ll-dev-badge,#ll-beta-tab,.beta-tab,[class*='beta-tab']{display:none!important} body{padding-top:0!important}"
async def route(r):
    u=r.request.url
    if 'fonts.googleapis.com' in u: return await r.fulfill(status=200, content_type='text/css', body=FONTS_CSS)
    if 'fonts.gstatic.com/__local/' in u:
        n=u.split('/')[-1]; p=glob.glob(f'{R}/fonts/node_modules/@fontsource/*/files/{n}')[0]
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
async def shot(pg, url, name, full=False, wait=3500, js=None):
    await pg.goto(f'{HUB}/{url}'); await pg.wait_for_timeout(wait)
    await pg.add_style_tag(content=HIDE)
    if js: await pg.evaluate(js); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=f'shots/{name}.png', full_page=full); print('ok', name, pg.url)
JOBS=[]
async def main(which):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for view,w,h,sc,mob,items in JOBS:
            if which and not any(i[1] in which for i in items): continue
            ctx,pg=await ctx_for(b,view,w,h,sc,mob)
            for it in items:
                if which and it[1] not in which: continue
                await shot(pg,*it)
            await ctx.close()
        await b.close()
