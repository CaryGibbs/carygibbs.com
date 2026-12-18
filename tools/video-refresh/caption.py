# Swap a two-line caption in a video (generalised from tools/video-refresh/tagline.py).
import numpy as np, cv2, subprocess, sys, json
from PIL import Image, ImageDraw, ImageFont
def render(lines, font, size, w, h, cx, b1, pitch):
    f=ImageFont.truetype(font,size); im=Image.new('L',(w,h),0); d=ImageDraw.Draw(im)
    for i,t in enumerate(lines): d.text((cx, b1+i*pitch),t,font=f,fill=255,anchor='ms')
    return np.asarray(im).astype(float)/255
def frames(path,W,H):
    p=subprocess.Popen(['ffmpeg','-v','error','-i',path,'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    n=W*H*3
    while True:
        b=p.stdout.read(n)
        if len(b)<n: break
        yield np.frombuffer(b,np.uint8).reshape(H,W,3)
def prep(S, box, padx=120, up=10, down=30):
    x0,y0,x1,y1=box
    X0,Y0,X1,Y1=x0-padx,y0-up,x1+padx,y1+down
    R=S[Y0:Y1,X0:X1].astype(float); L=R.mean(2)
    bgL=cv2.medianBlur(L.astype(np.uint8),41).astype(float)
    m=((L-bgL)>12).astype(np.uint8)*255
    m=cv2.dilate(m,np.ones((5,5),np.uint8))
    bg=cv2.inpaint(R.astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(float)
    Lb=bg.mean(2)
    core=np.percentile(L[m>0],98); C=R[L>=core-4].mean(0)
    a=np.clip((L-Lb)/np.maximum(C.mean()-Lb,1),0,1); a[m==0]=0
    return (X0,Y0,X1,Y1), bg, a, C
def fit(a, old, fonts, sizes, b1g, pitchg):
    H,W=a.shape; best=None
    for font in fonts:
        for sz in sizes:
            for pitch in range(pitchg-3,pitchg+4):
                for b1 in range(b1g-4,b1g+5):
                    for dx in range(-4,5,2):
                        r=render(old,font,sz,W,H,W/2+dx,b1,pitch)
                        c=(r*a).sum()/np.sqrt((r*r).sum()*(a*a).sum()+1e-9)
                        if best is None or c>best[0]: best=(c,font,sz,b1,pitch,dx)
    return best
def shift(m,dy):
    out=np.zeros_like(m)
    if dy>=0: out[:m.shape[0]-dy]=m[dy:]
    else: out[-dy:]=m[:dy]
    return out
def run(cfg):
    W,H=cfg['W'],cfg['H']; src=cfg['src']; o=cfg
    got=None
    for i,fr in enumerate(frames(src,W,H)):
        if i==o['stable']: got=fr.copy(); break
    o['reg'],o['bg'],o['a'],o['C']=prep(got,tuple(o['box']))
    X0,Y0,X1,Y1=o['reg']
    # other captions in the same place (the scenes before and after), to measure the old one's opacity only where they have no ink
    others=np.zeros_like(o['a'])
    if 'neighbours' in o:
        want=set(o['neighbours']); gotn={}
        for i,fr in enumerate(frames(src,W,H)):
            if i in want: gotn[i]=fr.copy()
            if len(gotn)==len(want): break
        global NB; NB={}
        for i in want:
            R=gotn[i][Y0:Y1,X0:X1].astype(float); L=R.mean(2); Lb=o['bg'].mean(2)
            mt=np.clip((L-Lb)/max(o['C'].mean()-Lb.mean(),1),0,1); mt[mt<0.08]=0; NB[i]=mt
            others=np.maximum(others,mt)
    global others_mask; others_mask=others
    o["probe"]=(o["a"]>0.6)&(cv2.dilate((others>0.3).astype(np.uint8),np.ones((7,7),np.uint8))==0)
    print('probe pixels',int(o['probe'].sum()),flush=True)
    c,font,sz,b1,pitch,dx=fit(o['a'],o['old'],o['fonts'],range(o['size']-2,o['size']+3),o['b1']-Y0,o['pitch'])
    h,w=o['a'].shape
    o['n']=render(o['new'],font,sz,w,h,w/2+dx,b1,pitch)
    print('fit',round(c,3),font,sz,b1,pitch,dx,'colour',o['C'].round(),flush=True)
    Image.fromarray((o['n']*255).astype(np.uint8)).save('newcap.png'); Image.fromarray((o['a']*255).astype(np.uint8)).save('oldcap.png')
    enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-i',src,
        '-map','0:v','-map','1:a','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','copy',cfg['out']],stdin=subprocess.PIPE)
    ks=[]
    for i,fr in enumerate(frames(src,W,H)):
        out=fr
        if o['f0']<=i<=o['f1']:
            R=fr[Y0:Y1,X0:X1].astype(float); L=R.mean(2); Lb=o['bg'].mean(2)
            best=None
            for dy in range(-24,6):
                A=shift(o['a'],dy); den=(A*(o['C'].mean()-Lb))
                k=(den*(L-Lb)).sum()/((den*den).sum()+1e-9); k=min(max(k,0),1.05)
                res=((L-Lb-k*den)**2).sum()
                if best is None or res<best[0]: best=(res,dy,k)
            _,dy,k=best
            if 'neighbours' in o:   # opacity of the old caption, measured where no other caption has ink
                P=o['probe']; DEN=o['a']*(o['C'].mean()-Lb); den=DEN[P]
                dy=0; k=float(((L-Lb)[P]*den).sum()/((den*den).sum()+1e-9)); k=min(max(k,0),1.0)
                if k>0.97: k=1.0
                # the fade isn't even across the width: opacity per 80px band, smoothed
                w_=o['a'].shape[1]; kx=np.full(w_,k)
                cs=[]; vs=[]
                for x0 in range(0,w_,80):
                    Pb=P.copy(); Pb[:, :x0]=False; Pb[:, x0+80:]=False
                    if Pb.sum()>60:
                        kb=float(((L-Lb)[Pb]*DEN[Pb]).sum()/((DEN[Pb]**2).sum()+1e-9)); cs.append(x0+40); vs.append(min(max(kb,0),1.0))
                if len(cs)>=2: kx=np.interp(np.arange(w_),cs,vs)
                if k>=1.0 and min(vs or [1])>0.97: kx[:]=1.0
                k=max(k,float(kx.max()))
            ks.append((i,dy,round(k,2)))
            sc=1.0
            if k>=0.02:   # the caption can grow or slide as it leaves: find its scale and shift
                h,w=o['a'].shape; cx,cy=w/2,(o['a'].sum(1)*np.arange(h)).sum()/max(o['a'].sum(),1)
                D=(L-Lb); keep=(cv2.dilate((others_mask>0.3).astype(np.uint8),np.ones((7,7),np.uint8))==0)
                best2=None
                for s_ in np.arange(0.98,1.10,0.005):
                    for d_ in range(-10,11,2):
                        M=np.float32([[s_,0,cx*(1-s_)],[0,s_,cy*(1-s_)+d_]])
                        Aw=cv2.warpAffine(o['a'],M,(w,h))
                        c_=(D*Aw*keep).sum()/np.sqrt(((Aw*keep)**2).sum()*((D*keep)**2).sum()+1e-9)
                        if best2 is None or c_>best2[0]: best2=(c_,s_,d_,M)
                _,sc,dy,M=best2
                A=cv2.warpAffine(o['a'],M,(w,h)); Nw=cv2.warpAffine(o['n'],M,(w,h))
                if k>=0.999 and kx.min()>=0.999:
                    m=(cv2.dilate((A>0.03).astype(np.uint8)*255,np.ones((5,5),np.uint8)))
                    clean=cv2.inpaint(R.astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(float)
                    N=Nw[...,None]*min(k,1)
                    R2=clean*(1-N)+o['C'][None,None,:]*N
                else:   # mid-crossfade: rebuild the line: clean background, the other caption at (1-k), the new one at k
                    nb=sorted(NB); oth=NB[nb[0]] if i<(o['f0']+o['f1'])/2 else NB[nb[-1]]
                    m=(cv2.dilate(((A>0.03)|(oth>0.03)).astype(np.uint8)*255,np.ones((7,7),np.uint8))>0)
                    clean=cv2.inpaint(R.astype(np.uint8),m.astype(np.uint8)*255,5,cv2.INPAINT_TELEA).astype(float)
                    C=o['C'][None,None,:]
                    R2=clean+(1-k)*oth[...,None]*(C-clean)
                    R2=R2+k*Nw[...,None]*(C-R2)
                out=fr.copy(); out[Y0:Y1,X0:X1]=np.clip(R2,0,255).astype(np.uint8)
                if i%6==0: print(i,round(k,2),round(sc,3),dy,flush=True)
        enc.stdin.write(np.ascontiguousarray(out).tobytes())
    enc.stdin.close(); enc.wait()
    print(ks[::6])
if __name__=='__main__':
    run(json.load(open(sys.argv[1])))
