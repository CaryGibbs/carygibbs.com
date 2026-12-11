import numpy as np, cv2, asyncio, re
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
V='/home/claude/carygibbs.com/hub/assets/video/'
M='/home/claude/carygibbs.com/hub/assets/images/brand/mascot/'
async def lobey(mood,w,h,t,out):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        svg=open(M+f'limpet-{mood}.svg').read(); svg=re.sub(r'<g class="hi">.*?</g>','',svg,flags=re.S)
        svg=svg.replace('<svg ',f'<svg width="{w}" height="{h}" ',1)
        pg=await b.new_page(viewport={'width':w,'height':h}, device_scale_factor=2)
        await pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>'); await pg.wait_for_timeout(200)
        await pg.evaluate(f"document.getAnimations().forEach(a=>{{a.pause();a.currentTime={t};}})")
        await pg.screenshot(path=out, omit_background=True); await b.close()
def make(name, src, crop, quad, lob, lobmood, lobsize, lobpos, lobbox):
    po=np.asarray(Image.open(V+f'{name}-web-poster.jpg').convert('RGB')).copy()
    H,W=po.shape[:2]
    # 1. erase old Lobey outside the screen: mask of non-background pixels in its box, inpainted
    x0,y0,x1,y1=lobbox
    sub=po[y0:y1,x0:x1].astype(int)
    bgish=(sub.sum(2)<260)&(sub[...,0]<70)
    mk=np.zeros((H,W),np.uint8); mk[y0:y1,x0:x1]=(~bgish).astype(np.uint8)*255
    mk=cv2.dilate(mk,np.ones((9,9),np.uint8))
    # the new screen covers its quad; don't inpaint inside it
    q=np.array(quad,np.float32)
    qm=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(qm,q.astype(np.int32),255)
    mk[qm>0]=0
    po=cv2.inpaint(po,mk,7,cv2.INPAINT_TELEA)
    # 2. new screen into the same tilted frame, with rounded corners
    s=Image.open(src).convert('RGB').crop(crop); sw,sh=s.size
    rm=Image.new('L',(sw,sh),0); ImageDraw.Draw(rm).rounded_rectangle((0,0,sw-1,sh-1),int(sw*0.02),fill=255)
    S=np.asarray(s); A=np.asarray(rm)
    Hm=cv2.getPerspectiveTransform(np.float32([[0,0],[sw,0],[sw,sh],[0,sh]]),q)
    ws=cv2.warpPerspective(S,Hm,(W,H),flags=cv2.INTER_AREA)
    wa=cv2.warpPerspective(A,Hm,(W,H),flags=cv2.INTER_LINEAR).astype(float)[...,None]/255
    po=(po*(1-wa)+ws*wa).astype(np.uint8)
    out=Image.fromarray(po)
    # 3. Lobey back on top
    asyncio.run(lobey(lobmood,lobsize[0],lobsize[1],400,'/tmp/lob.png'))
    l=Image.open('/tmp/lob.png').resize(lobsize,Image.LANCZOS); out.paste(l,lobpos,l)
    return out
p=make('parents','shots/parent-home.png',(0,0,1920,1080),[(693,129),(1460,100),(1470,507),(705,532)],
       None,'family',(248,194),(609,446),(600,440,880,645))
p.save('out/parents-web-poster.jpg',quality=88)
t=make('teachers','shots/teacher-grid.png',(182,26,1737,1216),[(668,132),(1342,97),(1366,613),(690,648)],
       None,'grad',(204,215),(626,433),(620,425,830,650))
t.save('out/teachers-web-poster.jpg',quality=88)
