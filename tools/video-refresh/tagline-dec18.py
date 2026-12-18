import numpy as np, cv2, subprocess, sys, json
from PIL import Image, ImageDraw, ImageFont
OLD='From SATs to GCSEs to A levels, and beyond.'
NEW='From SATs to GCSEs, A levels, and beyond.'
FONT='/home/claude/vid/fonts/pjs-600.ttf'
def render(text, size, w, h, cx, by):
    f=ImageFont.truetype(FONT,size); im=Image.new('L',(w,h),0); d=ImageDraw.Draw(im)
    d.text((cx, by),text,font=f,fill=255,anchor='ms'); return np.asarray(im).astype(float)/255
def frames(path,W,H):
    p=subprocess.Popen(['ffmpeg','-v','error','-i',path,'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    n=W*H*3
    while True:
        b=p.stdout.read(n)
        if len(b)<n: break
        yield np.frombuffer(b,np.uint8).reshape(H,W,3)
def prep(S, box, up=4, down=24, pad=10):
    x0,y0,x1,y1=box
    X0,Y0,X1,Y1=x0-150,y0-up,x1+150,y1+down   # wide enough for the longer new line
    R=S[Y0:Y1,X0:X1].astype(float); L=R.mean(2)
    bgL=cv2.medianBlur(L.astype(np.uint8),41).astype(float)
    m=((L-bgL)>12).astype(np.uint8)*255
    m[:, :max(0,x0-X0-pad)]=0; m[:, x1-X0+pad:]=0
    m=cv2.dilate(m,np.ones((5,5),np.uint8))
    bg=cv2.inpaint(R.astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(float)
    Lb=bg.mean(2)
    core=np.percentile(L[m>0],98); C=R[L>=core-4].mean(0)
    a=np.clip((L-Lb)/np.maximum(C.mean()-Lb,1),0,1); a[m==0]=0
    return (X0,Y0,X1,Y1), bg, a, C
def fit_old(a, size_guess):
    H,W=a.shape; best=None
    for sz in range(size_guess-3,size_guess+4):
        for by in range(H//2,H):
            for dx in range(-8,9):
                r=render(OLD,sz,W,H,W/2+dx,by)
                c=(r*a).sum()/np.sqrt((r*r).sum()*(a*a).sum()+1e-9)
                if best is None or c>best[0]: best=(c,sz,by,dx)
    return best
def shift(m,dy):
    out=np.zeros_like(m)
    if dy>=0: out[:m.shape[0]-dy]=m[dy:]   # dy>0: text lower in the stable frame -> earlier frames sit lower; we shift up/down accordingly
    else: out[-dy:]=m[:dy]
    return out
def run(cfg):
    W,H=cfg['W'],cfg['H']; src=cfg['src']; occ=cfg['occ']
    S=None
    # stable frames
    need={o['stable'] for o in occ}; got={}
    for i,fr in enumerate(frames(src,W,H)):
        if i in need: got[i]=fr.copy()
        if len(got)==len(need): break
    for o in occ:
        o['reg'],o['bg'],o['a'],o['C']=prep(got[o['stable']],tuple(o['box']))
        c,sz,by,dx=fit_old(o['a'],o['size'])
        h,w=o['a'].shape
        o['n']=render(NEW,sz,w,h,w/2+dx,by)
        print('fit',o['box'],round(c,3),sz,by,dx,'colour',o['C'].round(), flush=True)
    enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-i',src,
        '-map','0:v','-map','1:a','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','copy',cfg['out']],stdin=subprocess.PIPE)
    for i,fr in enumerate(frames(src,W,H)):
        out=fr
        for o in occ:
            if o['f0']<=i<=o['f1']:
                X0,Y0,X1,Y1=o['reg']; R=fr[Y0:Y1,X0:X1].astype(float); L=R.mean(2); Lb=o['bg'].mean(2)
                best=None
                for dy in range(-22,5):   # negative: text sits lower than in the stable frame (sliding up into place)
                    A=shift(o['a'],dy); den=(A*(o['C'].mean()-Lb))
                    k=(den*(L-Lb)).sum()/((den*den).sum()+1e-9); k=min(max(k,0),1.05)
                    res=((L-Lb-k*den)**2).sum()
                    if best is None or res<best[0]: best=(res,dy,k)
                _,dy,k=best
                if k<0.02: continue
                A=shift(o['a'],dy)
                m=(cv2.dilate((A>0.03).astype(np.uint8)*255,np.ones((5,5),np.uint8)))
                clean=cv2.inpaint(R.astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(float)
                N=shift(o['n'],dy)[...,None]*min(k,1)
                R2=clean*(1-N)+o['C'][None,None,:]*N
                out=fr.copy() if out is fr else out
                out[Y0:Y1,X0:X1]=np.clip(R2,0,255).astype(np.uint8)
        enc.stdin.write(np.ascontiguousarray(out).tobytes())
    enc.stdin.close(); enc.wait()
if __name__=='__main__':
    run(json.load(open(sys.argv[1])))
