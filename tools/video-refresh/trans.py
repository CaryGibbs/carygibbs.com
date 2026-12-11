import subprocess, numpy as np, sys
def load(v, s, n, w=480, h=270):
    p=subprocess.run(['ffmpeg','-v','error','-ss',str(s),'-i',f'/home/claude/carygibbs.com/hub/assets/video/{v}.mp4','-frames:v',str(n),'-vf',f'scale={w}:{h}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(p,np.uint8).reshape(-1,h,w,3).astype(float)
def boundary(v, t, region):
    # frames from t-1 to t+1 sec
    a=load(v, t-1.0, 60)
    y0,y1,x0,x1=region
    c=a[:,y0:y1,x0:x1]
    P=c[0]; B=c[-1]; d=(B-P).ravel(); dd=d@d
    al=[float((c[i]-P).ravel()@d/dd) for i in range(len(c))]
    first=next(i for i,x in enumerate(al) if x>0.02); last=next(i for i,x in enumerate(al) if x>0.98)
    f0=round((t-1.0)*30)
    return f0+first, f0+last, [round(x,2) for x in al[first-1:last+2]]
if __name__=='__main__':
    v=sys.argv[1]; reg=tuple(map(int,sys.argv[2].split(',')))
    for t in map(float,sys.argv[3:]): print(t, boundary(v,t,reg))
