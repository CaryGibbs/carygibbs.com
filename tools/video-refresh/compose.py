import subprocess, numpy as np, sys, os, math, json
from PIL import Image, ImageDraw
SRC='/home/claude/carygibbs.com/hub/assets/video/'
W,H=1920,1080
CARD=(240,46,1440,810)
RADIUS=20
BGBOX=(1460,630,1860,910)
def ease(p): p=min(1,max(0,p)); return 0.5-0.5*math.cos(math.pi*p)
def smooth(p): p=min(1,max(0,p)); return p*p*(3-2*p)
def mkmask():
    m=Image.new('L',(CARD[2],CARD[3]),0); ImageDraw.Draw(m).rounded_rectangle((0,0,CARD[2]-1,CARD[3]-1),RADIUS,fill=255); return m
mask=mkmask()
def frames(path):
    p=subprocess.Popen(['ffmpeg','-v','error','-i',path,'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    n=W*H*3
    while True:
        b=p.stdout.read(n)
        if len(b)<n: break
        yield np.frombuffer(b,np.uint8).reshape(H,W,3)
_cache={}
def img(path):
    if path not in _cache: _cache[path]=Image.open(path).convert('RGB')
    return _cache[path]
def zoom_crop(im, p, z1, focus, z0=1.0, src=None):
    w,h=im.size; z=z0+(z1-z0)*ease(p)
    SW,SH=src or (1920,1080)
    cw,ch=SW/z,SH/z
    W2,H2=SW,SH
    # centre moves from image centre to focus
    cx=W2/2+(focus[0]-W2/2)*ease(p); cy=H2/2+(focus[1]-H2/2)*ease(p)
    x0=min(max(cx-cw/2,0),w-cw); y0=min(max(cy-ch/2,0),h-ch)
    return im.resize((CARD[2],CARD[3]),Image.LANCZOS,box=(x0,y0,x0+cw,y0+ch))
def pan_crop(im, p, y1):
    y=y1*ease(p); return im.resize((CARD[2],CARD[3]),Image.LANCZOS,box=(0,y,W,y+H))
# ---- content kinds ----
def content(kind, p, k):
    if kind=='scroll':
        i=round(ease(p)*160); return img(f'scroll/s{i:03d}.png').resize((CARD[2],CARD[3]),Image.LANCZOS)
    if kind=='parent':
        return zoom_crop(img('shots/parent-home.png'), p, 1.32, (740,620))
    if kind=='nudge':
        home=zoom_crop(img('shots/parent-home.png'), 1, 1.32, (740,620))
        nud=zoom_crop(img('shots/parent-nudge.png'), p, 1.05, (960,520))
        a=smooth((k-12)/9)
        return Image.blend(home,nud,a) if a<1 else nud
    if kind=='friends':   # All subjects, then Most time (Dec 2026)
        a=smooth((k-72)/14)
        A=zoom_crop(img('shots/friends.png'),p,1.1,(960,560)); 
        if a<=0: return A
        B=zoom_crop(img('shots/friends-time.png'),p,1.1,(960,560)); return Image.blend(A,B,a) if a<1 else B
    if kind=='tests':     # a marked test, then Boost to close the gaps (Dec 2026)
        a=smooth((k-64)/14)
        A=zoom_crop(img('shots/test-result.png'),p,1.12,(760,520))
        if a<=0: return A
        B=zoom_crop(img('shots/boost.png'),p,1.12,(820,560)); return Image.blend(A,B,a) if a<1 else B
    if kind=='grid':
        return pan_crop(img('shots/teacher-grid.png'), p, 330)
    if kind=='pscroll':
        i=round(ease(p)*120); return img(f'pscroll/s{i:03d}.png').resize((CARD[2],round(CARD[2]*2338/1080)),Image.LANCZOS).crop((0,0,CARD[2],CARD[3]))
    if kind=='parent45':
        return zoom_crop(img('shots/parent-home-full.png'), p, 1.25, (760,640), src=(1920,1498))
    if kind=='thome':
        return zoom_crop(img('shots/teacher-home.png'), p, 1.22, (1180,560))
    if kind=='thome45':
        return zoom_crop(img('shots/teacher-home-tall.png'), p, 1.12, (1100,640), src=(1920,1498))
    if kind=='grid45':
        return zoom_crop(img('shots/teacher-grid.png'), p, 1.15, (900,700), src=(1920,1498))
LOBEY={'family':((1497,662),'lobey_family'),'wave':((1533,662),'lobey_wave'),'map':((1533,662),'lobey_map'),'family45':((819,916),'lobey45_family'),'map45':((870,916),'lobey45_map'),'grad':((1533,662),'lobey_grad'),'streak':((1533,662),'lobey_streak'),'grad45':((870,916),'lobey45_grad')}
def scene_frame(sc, f, base, bgpatch):
    ws,we=sc['ws'],sc['we']; p=(f-ws)/(we-ws); k=f-ws
    out=Image.fromarray(base.copy())
    if sc.get('lobey') and bgpatch is not None:
        out.paste(bgpatch,(BGBOX[0],BGBOX[1]))
    out.paste(content(sc['kind'],p,k),(CARD[0],CARD[1]),mask)
    if sc.get('lobey'):
        pos,d=LOBEY[sc['lobey']]; n=len(os.listdir(d))
        l=Image.open(f'{d}/l{min(k,n-1):03d}.png'); out.paste(l,pos,l)
    return np.asarray(out)
def run(video, scenes, bgframe, outpath):
    # scenes: dict(kind, s0,s1 start window, e0,e1 end window, lobey)
    for sc in scenes: sc['ws']=sc['s0']; sc['we']=sc['e1']
    need={sc['s0']-1 for sc in scenes}|{sc['e1']+1 for sc in scenes}|{sc['s1']+1 for sc in scenes}|{sc['e0']-1 for sc in scenes}|({bgframe} if bgframe else set())
    refs={}
    for i,fr in enumerate(frames(SRC+video+'.mp4')):
        if i in need: refs[i]=fr.copy()
    bgpatch=Image.fromarray(refs[bgframe]).crop(BGBOX) if bgframe else None
    enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-i',SRC+video+'.mp4',
        '-map','0:v','-map','1:a','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','copy',outpath],stdin=subprocess.PIPE)
    starts={sc['s0']:sc for sc in scenes}
    for i,fr in enumerate(frames(SRC+video+'.mp4')):
        out=fr
        for j,sc in enumerate(scenes):
            if sc['s0']<=i<=sc['e1']:
                if i<=sc['s1']:   # coming in
                    a=smooth((i-sc['s0']+1)/(sc['s1']-sc['s0']+2))
                    me=scene_frame(sc,i,refs[sc['s1']+1],bgpatch).astype(float)
                    prev=next((x for x in scenes if x['e1']==sc['s1'] and x is not sc),None)
                    if prev: break   # handled by the outgoing scene
                    out=((1-a)*refs[sc['s0']-1]+a*me).astype(np.uint8)
                elif i>=sc['e0']:  # going out
                    a=smooth((i-sc['e0']+1)/(sc['e1']-sc['e0']+2))
                    me=scene_frame(sc,i,refs[sc['e0']-1],bgpatch).astype(float)
                    nxt=next((x for x in scenes if x['s0']==sc['e0'] and x is not sc),None)
                    other=scene_frame(nxt,i,refs[nxt['s1']+1],bgpatch).astype(float) if nxt else refs[sc['e1']+1].astype(float)
                    out=((1-a)*me+a*other).astype(np.uint8)
                else:
                    out=scene_frame(sc,i,fr,bgpatch)
                break
        enc.stdin.write(np.ascontiguousarray(out).tobytes())
    enc.stdin.close(); enc.wait()
if __name__=='__main__':
    cfg=json.load(open(sys.argv[1]))
    if 'geom' in cfg:
        g=cfg['geom']; W,H=g['W'],g['H']; CARD=tuple(g['card']); RADIUS=g['r']; BGBOX=tuple(g.get('bgbox',BGBOX)); mask=mkmask()
    SRC=cfg.get('src',SRC)
    run(cfg['video'],cfg['scenes'],cfg.get('bg'),cfg['out'])
