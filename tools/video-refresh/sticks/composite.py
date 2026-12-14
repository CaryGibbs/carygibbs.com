import cv2, numpy as np, subprocess, sys, os, json, shutil
sys.path.insert(0,'/home/claude/vid')
from render import render
V='/home/claude/carygibbs.com/hub/assets/video/'
OUTD='/home/claude/vid/out/'; os.makedirs(OUTD,exist_ok=True)
LAND=39
JOBS={
 'students-web':            dict(land=1453, variant='A', kids=['kofi'],        stage=(960,470,1.05), text=(940,64)),
 'students-social-vertical':dict(land=663,  variant='A', kids=['kofi'],        stage=(540,960,1.05), text=(1464,68)),
 'parents-web':             dict(land=1401, variant='B', kids=['mia','sam'],   stage=(960,470,1.05), text=(940,64)),
 'parents-social-4x5':      dict(land=555,  variant='B', kids=['mia','sam'],   stage=(540,640,1.0),  text=(1142,64)),
 'teachers-web':            dict(land=1329, variant='A', kids=['aisha'],       stage=(960,470,1.05), text=(940,64)),
 'teachers-social-4x5':     dict(land=555,  variant='A', kids=['aisha'],       stage=(540,640,1.0),  text=(1142,64)),
}
def frames(path, idxs):
    cap=cv2.VideoCapture(path); out={}
    for i in sorted(idxs):
        cap.set(cv2.CAP_PROP_POS_FRAMES,i); ok,f=cap.read(); out[i]=f.astype(np.float32)
    return out
def read_range(path,a,b):
    cap=cv2.VideoCapture(path); cap.set(cv2.CAP_PROP_POS_FRAMES,a); res=[]
    for i in range(a,b):
        ok,f=cap.read(); res.append(f.astype(np.float32))
    return res
def lum(x): return x[...,0]*.114+x[...,1]*.587+x[...,2]*.299
def plate_from(S,E):
    H,W=S.shape[:2]
    dis=(np.abs(S-E).max(2)>=4).astype(np.uint8)
    dis=cv2.dilate(dis,np.ones((5,5),np.uint8)); dis=cv2.morphologyEx(dis,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    dis=cv2.dilate(dis,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(61,61)))
    agree=(1-dis).astype(np.uint8)
    sm=8; s=cv2.resize(S,(W//sm,H//sm),interpolation=cv2.INTER_AREA); a=cv2.resize(agree,(W//sm,H//sm),interpolation=cv2.INTER_NEAREST)
    yy,xx=np.mgrid[0:H//sm,0:W//sm]; xn=xx/(W/sm)-.5; yn=yy/(H/sm)-.5
    terms=[xn**i*yn**j for i in range(5) for j in range(5-i)]
    A=np.stack([t[a>0] for t in terms],1)
    fit=np.zeros_like(s)
    for c in range(3):
        coef,*_=np.linalg.lstsq(A,s[...,c][a>0],rcond=None)
        fit[...,c]=sum(cf*t for cf,t in zip(coef,terms))
    fit=cv2.resize(fit,(W,H),interpolation=cv2.INTER_CUBIC)
    m=cv2.GaussianBlur(cv2.erode(agree,np.ones((31,31),np.uint8)).astype(np.float32),(0,0),10)[...,None]
    return m*S+(1-m)*fit
def run(name, J):
    path=V+name+'.mp4'
    cap=cv2.VideoCapture(path); n=int(cap.get(7)); W=int(cap.get(3)); H=int(cap.get(4))
    f0=J['land']-LAND
    # fade-in
    seg=read_range(path,f0-30,f0+20)
    P0=seg[0]; Q=seg[46]; d=(Q-P0); dd=(d*d).sum()
    a=[float(((x-P0)*d).sum()/dd) for x in seg]
    s_in=f0-30+next(i for i,v in enumerate(a) if v>0.03)
    full=f0-30+next(i for i,v in enumerate(a) if v>0.95)
    if full-s_in>16: s_in=full-12
    # fade-out
    ty=J['text'][0]; box=(slice(int(ty-J['text'][1]*0.9),int(ty+J['text'][1]*0.35)),slice(int(W*.2),int(W*.8)))
    seg2=read_range(path,f0+95,f0+200)
    B=seg2[-1]; Sref=seg2[0]
    M=np.abs(lum(Sref)-lum(B))[box]>40
    w=[]
    for x in seg2:
        num=(lum(x)-lum(B))[box][M]; den=(lum(Sref)-lum(B))[box][M]
        w.append(float(np.clip(np.median(num/den),0,1.2)))
    fo=f0+95+next(i for i,v in enumerate(w) if v<0.97)
    fe=f0+95+next(i for i,v in enumerate(w) if v<0.02 and i>fo-f0-95)
    S=seg2[fo-1-(f0+95)]
    wmap={f0+95+i:min(1,v) for i,v in enumerate(w)}
    E=frames(path,[n-1])[n-1]
    plate=plate_from(S,E)
    print(name,'f0',f0,'in',s_in,full,'out',fo,fe, flush=True)
    # render new scene
    times=[(f-f0)/30 for f in range(s_in,fe+1)]
    rd=f'/home/claude/vid/r_{name}'; shutil.rmtree(rd,ignore_errors=True)
    render('r_'+name, J['variant'], W, H, J['stage'], J['text'], J['kids'], times, rd)
    P=frames(path,[s_in-1])[s_in-1]
    enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-i',path,
        '-map','0:v','-map','1:a?','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart',OUTD+name+'.mp4'],stdin=subprocess.PIPE)
    cap=cv2.VideoCapture(path)
    for f in range(n):
        ok,O=cap.read()
        if s_in<=f<=fe:
            im=cv2.imread(f'{rd}/{f-s_in:04d}.png',cv2.IMREAD_UNCHANGED).astype(np.float32)
            al=im[...,3:]/255.; N=plate*(1-al)+im[...,:3]*al
            Of=O.astype(np.float32)
            if f<full:
                k=(f-s_in+1)/(full-s_in+1); k=k*k*(3-2*k)
                out=(1-k)*P+k*N
            elif f<fo: out=N
            else:
                ww=wmap.get(f,0); out=Of+ww*(N-S)
            O=np.clip(out,0,255).astype(np.uint8)
        enc.stdin.write(O.tobytes())
    enc.stdin.close(); enc.wait()
    json.dump(dict(f0=f0,s_in=s_in,full=full,fo=fo,fe=fe),open(OUTD+name+'.json','w'))
if __name__=='__main__':
    for nm in sys.argv[1:]: run(nm, JOBS[nm])
