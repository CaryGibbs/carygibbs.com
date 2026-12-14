import cv2, numpy as np, subprocess, sys
sys.path.insert(0,'/home/claude/vid')
from render import render
V='/home/claude/carygibbs.com/hub/assets/video/lobey-knowledge-that-sticks.mp4'
cap=cv2.VideoCapture(V); cap.set(1,120); ok,f=cap.read()
H,W=f.shape[:2]
bg=f.astype(np.float32)
# flat background? sample corners
print('corners',f[5,5],f[5,-5],f[-5,5],f[-5,-5],f[540,30])
times=[i/30 for i in range(156)]
render('press', 'A', 1080,1080,(540,500,0.92),(948,60),['kofi'],times,'/home/claude/vid/r_press',fadeIn=True)
col=np.array(f[5,5],np.float32)
plate=np.ones((H,W,3),np.float32)*col
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart','/home/claude/vid/out/lobey-knowledge-that-sticks.mp4'],stdin=subprocess.PIPE)
for i in range(156):
    im=cv2.imread(f'/home/claude/vid/r_press/{i:04d}.png',cv2.IMREAD_UNCHANGED).astype(np.float32)
    a=im[...,3:]/255.; o=plate*(1-a)+im[...,:3]*a
    enc.stdin.write(np.clip(o,0,255).astype(np.uint8).tobytes())
enc.stdin.close(); enc.wait()
