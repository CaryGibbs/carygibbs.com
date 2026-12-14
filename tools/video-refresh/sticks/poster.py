import cv2, numpy as np, sys
sys.path.insert(0,'/home/claude/vid')
import scene as SC
from playwright.sync_api import sync_playwright
src='/home/claude/carygibbs.com/hub/assets/video/students-web-poster.jpg'
img=cv2.imread(src).astype(np.float32); H,W=img.shape[:2]
L=img[...,0]*.114+img[...,1]*.587+img[...,2]*.299
ok=(L<95)
ok[:, :660]=ok[:, :660]  # keep left bg pixels too
ok[110:700, 720:1150]=False
ok[130:520, 60:640]=False; ok[600:690,60:320]=False
sm=4; s=cv2.resize(img,(W//sm,H//sm),interpolation=cv2.INTER_AREA); a=cv2.resize(ok.astype(np.uint8),(W//sm,H//sm),interpolation=cv2.INTER_NEAREST)
yy,xx=np.mgrid[0:H//sm,0:W//sm]; xn=xx/(W/sm)-.5; yn=yy/(H/sm)-.5
terms=[xn**i*yn**j for i in range(6) for j in range(6-i)]
A=np.stack([t[a>0] for t in terms],1); fit=np.zeros_like(s)
for c in range(3):
    coef,*_=np.linalg.lstsq(A,s[...,c][a>0],rcond=None); fit[...,c]=sum(cf*t for cf,t in zip(coef,terms))
fit=cv2.resize(fit,(W,H),interpolation=cv2.INTER_CUBIC)
# replace right side with plate (feathered from x=660)
m=np.clip((np.arange(W)-660)/40,0,1)[None,:,None]
base=img*(1-m)+fit*m
# art
lob=SC.lobey_svg(1.9).replace('id="glow"','id="glow2"').replace('opacity="0"','opacity="1"',1)
lob=lob.replace('<g id="grip" opacity="0"','<g id="grip" opacity="0"')
skin='#A8714E'; sd='#7E5236'; top='#2F8F83'
card=lambda x,y,r,s,o: f'<g transform="translate({x} {y}) rotate({r}) scale({s})" opacity="{o}"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#FBF8F4"/><rect x="-23" y="-10" width="38" height="7" rx="3.5" fill="#EF8466"/><rect x="-23" y="4" width="30" height="5" rx="2.5" fill="#C9C2B8"/></g>'
spark=lambda x,y,s: f'<g transform="translate({x} {y}) scale({s})"><path d="M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z" fill="#F7D26A"/></g>'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><radialGradient id="glowg"><stop offset="0" stop-color="#FFD98A" stop-opacity=".9"/><stop offset=".45" stop-color="#FFC46B" stop-opacity=".35"/><stop offset="1" stop-color="#FFC46B" stop-opacity="0"/></radialGradient>
<linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".86" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="fade" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="url(#fg)"/></mask></defs>
{card(1010,175,-18,1,.95)}{card(1085,110,-30,.75,.7)}{card(850,150,14,.8,.85)}
{spark(1120,70,1.3)}{spark(790,90,.8)}{spark(1170,250,.7)}{spark(760,260,.6)}
<g transform="translate(860 300)">
<rect x="0" y="0" width="200" height="380" rx="28" fill="#12222C"/>
<rect x="13" y="20" width="174" height="340" rx="18" fill="#FBF8F4"/>
<rect x="30" y="42" width="86" height="12" rx="6" fill="#1E3442"/>
<rect x="30" y="76" width="140" height="120" rx="12" fill="#fff" stroke="#E4DDD3" stroke-width="2"/>
<rect x="46" y="98" width="80" height="10" rx="5" fill="#EF8466"/>
<rect x="46" y="122" width="108" height="7" rx="3.5" fill="#C9C2B8"/><rect x="46" y="140" width="88" height="7" rx="3.5" fill="#C9C2B8"/>
<rect x="30" y="300" width="140" height="38" rx="19" fill="#EF8466"/>
<circle cx="{100}" cy="{-62}" r="150" fill="url(#glowg)" opacity=".55"/>
<g transform="translate({100-95} {-80*1.9:.0f}) scale(1.9)">
<path d="M2 92 C2 72 24 70 50 70 C76 70 98 72 98 92 C98 95 92 96 90 93 C88 83 72 80 50 80 C28 80 12 83 10 93 C8 96 2 95 2 92 Z" fill="#D9694E"/>
<path d="M20 74 v5 M32 72 v6 M44 71 v7 M56 71 v7 M68 72 v6 M80 74 v5" stroke="#B9523A" stroke-width="2" stroke-linecap="round"/>
<path d="M14 80 C14 30 30 8 50 8 C70 8 86 30 86 80 Z" fill="#EE8A6E"/>
<path d="M24 50 C24 24 36 14 50 14" stroke="#F6B39F" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
<path d="M50 12 V30 M30 36 q6 -8 12 0 M58 36 q6 -8 12 0 M36 24 q5 -6 10 0 M56 24 q5 -6 10 0" stroke="#C65A3F" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="40" cy="56" r="6" fill="#1B2730"/><circle cx="60" cy="56" r="6" fill="#1B2730"/><circle cx="42" cy="54" r="2" fill="#fff"/><circle cx="62" cy="54" r="2" fill="#fff"/>
<ellipse cx="31" cy="64" rx="5" ry="3" fill="#F7B3A6"/><ellipse cx="69" cy="64" rx="5" ry="3" fill="#F7B3A6"/>
<path d="M44 66 q6 6 12 0" stroke="#1B2730" stroke-width="2.6" fill="none" stroke-linecap="round"/></g></g>
<g mask="url(#fade)">
<path d="M760 730 C770 650 810 610 860 590 L880 640 C860 660 850 700 852 730 Z" fill="{skin}"/>
<path d="M1160 730 C1150 650 1110 610 1060 590 L1040 640 C1060 660 1070 700 1068 730 Z" fill="{skin}"/>
<ellipse cx="866" cy="560" rx="15" ry="40" transform="rotate(16 866 560)" fill="{skin}"/>
<ellipse cx="1054" cy="590" rx="15" ry="42" transform="rotate(-22 1054 590)" fill="{skin}"/>
<path d="M740 730 C746 690 760 670 780 660 L850 680 C846 700 846 716 848 730 Z" fill="{top}"/>
<path d="M1180 730 C1174 690 1160 670 1140 660 L1070 680 C1074 700 1074 716 1072 730 Z" fill="{top}"/></g>
</svg>'''
open('/home/claude/vid/poster.svg','w').write(svg)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':W,'height':H})
    pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
    pg.screenshot(path='/home/claude/vid/poster_art.png',omit_background=True); b.close()
art=cv2.imread('/home/claude/vid/poster_art.png',cv2.IMREAD_UNCHANGED).astype(np.float32)
al=art[...,3:]/255.; out=base*(1-al)+art[...,:3]*al
cv2.imwrite('/home/claude/vid/out/students-web-poster.jpg',np.clip(out,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,90])
