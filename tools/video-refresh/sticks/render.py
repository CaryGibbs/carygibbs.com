import sys, os, json
sys.path.insert(0,'/home/claude/vid')
from scene import make_html
from playwright.sync_api import sync_playwright
def render(name, variant, W, H, stage, text, kids, times, outdir, fadeIn=False):
    os.makedirs(outdir, exist_ok=True)
    html = make_html(variant, W, H, stage, text, kids, fadeIn)
    p = f'/home/claude/vid/{name}.html'; open(p,'w').write(html)
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={'width':W,'height':H})
        pg.goto('file://'+p); pg.wait_for_timeout(300)
        for i,t in enumerate(times):
            pg.evaluate(f'draw({t})')
            pg.screenshot(path=f'{outdir}/{i:04d}.png', omit_background=True)
        b.close()
if __name__=='__main__':
    for v,kids in [('A',['kofi']),('B',['mia','sam'])]:
        render('test'+v, v, 1920, 1080, (960,470,1.05), (940,64), kids, [0.6,1.2,1.35,1.7,2.2,2.6,2.9,4.0], f'/home/claude/vid/test{v}')
