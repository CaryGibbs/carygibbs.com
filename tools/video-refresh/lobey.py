import asyncio, sys, re, os
from playwright.async_api import async_playwright
M='/home/claude/carygibbs.com/hub/assets/images/brand/mascot/'
async def render(b, mood, w, h, frames, out):
    svg=open(M+f'limpet-{mood}.svg').read()
    svg=re.sub(r'<g class="hi">.*?</g>\s*</g>?','',svg,flags=re.S) if mood=='wave' else svg
    svg=re.sub(r'<g class="hi">.*?</g>','',svg,flags=re.S)
    svg=svg.replace('<svg ',f'<svg width="{w}" height="{h}" ',1)
    pg=await b.new_page(viewport={'width':w,'height':h}, device_scale_factor=1)
    await pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
    await pg.wait_for_timeout(200)
    os.makedirs(out,exist_ok=True)
    for i in range(frames):
        t=i*1000/30
        await pg.evaluate(f"document.getAnimations().forEach(a=>{{a.pause();a.currentTime={t};}})")
        await pg.screenshot(path=f'{out}/l{i:03d}.png', omit_background=True)
    await pg.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await render(b,'family',290,227,180,'lobey_family')
        await render(b,'wave',215,227,150,'lobey_wave')
        await render(b,'map',215,227,190,'lobey_map')
        await b.close()
if __name__=="__main__": asyncio.run(main())
