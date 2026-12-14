"""Build the new 'Knowledge that sticks' scene as an HTML page driven by window.draw(t).
Variant A: one older student holding a phone; Lobey drops onto the phone and grips.
Variant B: two students; Lobey drops onto a rock between them and grips.
Usage: make_html(variant, W, H, stage=(cx, cy, k), text=(y, size), cast=...)"""
import sys, json, base64
sys.path.insert(0, __import__('os').path.dirname(__file__))
import build as B
B.CAST['kofi'] = dict(B.CAST['kofi'], top='#2F8F83')

FONT = base64.b64encode(open('/home/claude/vid/fonts/package/files/plus-jakarta-sans-latin-700-normal.woff2', 'rb').read()).decode()

def person(name, scale, x, y):
    c = B.CAST[name]
    svg = B.person(**c)
    feats = B.features(c['skin'], '#2B1E16' if c['style'] == 'hijab' else c['hair'], c.get('soft', False))
    assert feats in svg
    hair = '#2B1E16' if c['style'] == 'hijab' else c['hair']
    sd = B.shade(c['skin'], .78)
    er = 5 if c.get('soft') else 4.2
    eyes = f'''<g class="eyes"><circle cx="85" cy="106" r="{er}" fill="#1B2730"/><circle cx="115" cy="106" r="{er}" fill="#1B2730"/>
<circle cx="86.5" cy="104.5" r="1.3" fill="#fff"/><circle cx="116.5" cy="104.5" r="1.3" fill="#fff"/></g>
<path d="M100 109 Q96 120 101 123" stroke="{sd}" stroke-width="2.2" fill="none" stroke-linecap="round"/>'''
    puzz = f'''<g class="puzzled"><path d="M76 90 Q84 85 93 90 M107 94 Q115 92 123 95" stroke="{hair}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
<path d="M90 136 q5 -4 10 0 q5 4 10 0" stroke="#6B3428" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>'''
    happy = f'''<g class="happy" opacity="0"><path d="M77 92 Q85 87 93 91 M107 91 Q115 87 123 92" stroke="{hair}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
<path d="M88 131 Q100 144 112 131" stroke="#6B3428" stroke-width="3" fill="none" stroke-linecap="round"/></g>'''
    blink = f'<g class="blink" opacity="0"><path d="M80 106 h10 M110 106 h10" stroke="#1B2730" stroke-width="2.6" stroke-linecap="round"/></g>'
    svg = svg.replace(feats, eyes + puzz + happy)
    # blink covers eyes with skin then a line
    cover = f'<g class="blink" opacity="0"><ellipse cx="85" cy="106" rx="7" ry="7" fill="{c["skin"]}"/><ellipse cx="115" cy="106" rx="7" ry="7" fill="{c["skin"]}"/><path d="M79 107 h12 M109 107 h12" stroke="#1B2730" stroke-width="2.6" stroke-linecap="round"/></g>'
    return f'<g class="kid" id="kid-{name}" transform="translate({x} {y}) scale({scale})"><g class="kidin">{svg}{cover}</g></g>'

def lobey_svg(s):
    sc = s
    dome = '''<path d="M14 80 C14 30 30 8 50 8 C70 8 86 30 86 80 Z" fill="#EE8A6E"/>
<path d="M24 50 C24 24 36 14 50 14" stroke="#F6B39F" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
<path class="folds" d="M50 12 V30 M30 36 q6 -8 12 0 M58 36 q6 -8 12 0 M36 24 q5 -6 10 0 M56 24 q5 -6 10 0" stroke="#C65A3F" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="40" cy="56" r="6" fill="#1B2730"/><circle cx="60" cy="56" r="6" fill="#1B2730"/>
<circle cx="42" cy="54" r="2" fill="#fff"/><circle cx="62" cy="54" r="2" fill="#fff"/>
<ellipse cx="31" cy="64" rx="5" ry="3" fill="#F7B3A6"/><ellipse cx="69" cy="64" rx="5" ry="3" fill="#F7B3A6"/>
<path d="M44 66 q6 6 12 0" stroke="#1B2730" stroke-width="2.6" fill="none" stroke-linecap="round"/>'''
    foot = '''<path d="M2 92 C2 72 24 70 50 70 C76 70 98 72 98 92 C98 95 92 96 90 93 C88 83 72 80 50 80 C28 80 12 83 10 93 C8 96 2 95 2 92 Z" fill="#D9694E"/>
<path d="M20 74 v5 M32 72 v6 M44 71 v7 M56 71 v7 M68 72 v6 M80 74 v5" stroke="#B9523A" stroke-width="2" stroke-linecap="round"/>'''
    grip = '''<g id="grip" opacity="0" stroke="#F7D26A" stroke-width="3.5" stroke-linecap="round">
<path d="M-6 84 l-12 -4 M-4 94 l-14 2 M106 84 l12 -4 M104 94 l14 2"/></g>'''
    return f'''<g id="lob"><circle id="glow" cx="{50*sc}" cy="{48*sc}" r="{95*sc}" fill="url(#glowg)" opacity="0"/>
<g id="lobsq"><g transform="scale({sc})">{foot}<g id="dome">{dome}</g>{grip}</g></g></g>'''

def pill(i, text, x, y, fg):
    w = 26 + 13.2 * len(text)
    return f'''<g class="fact" id="fact{i}" data-x="{x}" data-y="{y}"><g class="factin">
<rect x="{-w/2:.0f}" y="-22" width="{w:.0f}" height="44" rx="22" fill="#F3EEE6"/>
<text x="0" y="8" text-anchor="middle" font-family="PJS" font-weight="700" font-size="22" fill="{fg}">{text}</text></g></g>'''

FACTS = [("Photosynthesis", "#1F6F67"), ("x² + 5x + 6", "#B4492C"), ("1066", "#7A4D0E"),
         ("Mitochondria", "#1F6F67"), ("je suis", "#B4492C"), ("E = mc²", "#7A4D0E")]

def phone_svg():
    return f'''<g id="phone"><rect x="0" y="0" width="150" height="270" rx="22" fill="#12222C"/>
<rect x="10" y="16" width="130" height="238" rx="14" fill="#FBF8F4"/>
<rect x="22" y="32" width="64" height="9" rx="4.5" fill="#1E3442"/>
<rect x="22" y="56" width="106" height="88" rx="10" fill="#fff" stroke="#E4DDD3" stroke-width="2"/>
<rect x="34" y="72" width="60" height="8" rx="4" fill="#EF8466"/>
<rect x="34" y="90" width="82" height="6" rx="3" fill="#C9C2B8"/>
<rect x="34" y="104" width="66" height="6" rx="3" fill="#C9C2B8"/>
<rect x="22" y="206" width="106" height="30" rx="15" fill="#EF8466"/>
LOBEY</g>'''

def card(i):
    return f'''<g class="card" id="card{i}" opacity="0"><rect x="-30" y="-20" width="60" height="40" rx="7" fill="#FBF8F4"/>
<rect x="-20" y="-9" width="34" height="6" rx="3" fill="#EF8466"/><rect x="-20" y="3" width="26" height="4" rx="2" fill="#C9C2B8"/></g>'''

def spark(i, x, y, s=1):
    return f'<g class="spark" id="spark{i}" data-x="{x}" data-y="{y}" data-s="{s}" opacity="0"><path d="M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z" fill="#F7D26A"/></g>'

def stage_A(kid):
    c = B.CAST[kid]
    top, skin = c['top'], c['skin']
    top = B.CAST[kid]['top']
    kidsvg = person(kid, 2.3, 170, 202)
    lob = lobey_svg(1.25)
    phone = phone_svg().replace("LOBEY", f'<g id="lobwrap" transform="translate({75-62.5} {-80*1.25:.0f})">{lob}</g>')
    arm = f'''<path d="M520 812 C540 760 590 716 640 700 L672 744 C630 760 600 790 596 812 Z" fill="{top}"/>
<path d="M528 812 C546 768 590 728 636 712" stroke="{B.shade(top,.8)}" stroke-width="6" fill="none" stroke-linecap="round"/>
<rect x="626" y="640" width="70" height="92" rx="28" fill="{skin}"/>
<path d="M668 660 h26 M668 684 h28 M668 708 h26" stroke="{B.shade(skin,.75)}" stroke-width="4" stroke-linecap="round"/>'''
    facts_pos = [(200, 230), (520, 170), (140, 410), (620, 330), (180, 590), (720, 260)]
    facts = "".join(pill(i, t, *facts_pos[i], fg) for i, (t, fg) in enumerate(FACTS))
    q = '<text class="q" x="300" y="330" font-family="PJS" font-weight="700" font-size="40" fill="#7FC7BD" opacity="0">?</text><text class="q" x="505" y="300" font-family="PJS" font-weight="700" font-size="34" fill="#7FC7BD" opacity="0">?</text>'
    sparks = spark(0, 520, 330, 1.3) + spark(1, 300, 250, .8) + spark(2, 590, 420, .7) + spark(3, 880, 300, .6) + spark(4, 140, 560, .6)
    cards = card(0) + card(1) + card(2)
    return f'''<g mask="url(#fade)"><g id="kidg">{kidsvg}</g></g>{facts}{q}
<g id="phoneg" transform="translate(660 470)"><g id="phonerot">{phone}</g></g><g mask="url(#fade)">{arm}</g>{cards}{sparks}''', \
        dict(phone=(660, 470), heads=[(520, 330)], kids=[kid])

def stage_B(k1, k2):
    k1s = person(k1, 2.05, 40, 272)
    k2s = person(k2, 2.05, 550, 272)
    rock = '''<g id="rock"><path d="M340 812 C344 730 414 684 500 682 C586 684 656 730 660 812 Z" fill="#7D93A0"/>
<path d="M380 730 C420 704 460 696 500 694" stroke="#A9BBC5" stroke-width="10" fill="none" stroke-linecap="round"/>
<path d="M560 760 q20 -10 40 4 M420 790 q18 -8 34 2" stroke="#63798A" stroke-width="6" fill="none" stroke-linecap="round"/></g>'''
    lob = f'<g id="lobwrap" transform="translate({500-75} {683-100*1.5+18})">{lobey_svg(1.5)}</g>'
    facts_pos = [(170, 230), (480, 170), (830, 230), (110, 430), (880, 440), (500, 320)]
    facts = "".join(pill(i, t, *facts_pos[i], fg) for i, (t, fg) in enumerate(FACTS))
    q = '<text class="q" x="350" y="420" font-family="PJS" font-weight="700" font-size="40" fill="#7FC7BD" opacity="0">?</text><text class="q" x="630" y="420" font-family="PJS" font-weight="700" font-size="34" fill="#7FC7BD" opacity="0">?</text>'
    sparks = spark(0, 330, 410, 1.2) + spark(1, 800, 410, 1.2) + spark(2, 500, 560, .7) + spark(3, 120, 600, .6) + spark(4, 900, 620, .6)
    cards = card(0) + card(1) + card(2)
    return f'''<g mask="url(#fade)"><g id="kidg">{k1s}{k2s}</g>{rock}</g>{facts}{q}{lob}{cards}{sparks}''', \
        dict(rock=(500, 683), heads=[(330, 410), (800, 410)], kids=[k1, k2])

JS = r'''
const C = CONF;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const cl = (x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease = x => { x=cl(x); return x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2; };
const easeIn = x => { x=cl(x); return x*x*x; };
const backOut = x => { x=cl(x); const c1=1.70158,c3=c1+1; return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2); };
const rng = (t,a,b)=>cl((t-a)/(b-a));
const LAND = 1.3;
function lobPos() { // stage coords of Lobey centre (for facts to fly to)
  return C.variant==='A' ? [735, 410] : [500, 610];
}
window.draw = function(t){
  // whole scene fade (only used for the standalone loop)
  $('#scene').setAttribute('opacity', C.fadeIn ? ease(rng(t,0,.25)) : 1);
  // kids: idle breathe
  $$('.kidin').forEach((k,i)=>{ const b=Math.sin((t+i)*2.4)*1.2; k.setAttribute('transform',`translate(0 ${b})`); });
  // expressions
  const happy = ease(rng(t,2.25,2.45));
  $$('.puzzled').forEach(e=>e.setAttribute('opacity',1-happy));
  $$('.happy').forEach(e=>e.setAttribute('opacity',happy));
  const bl = [0.7,3.6,4.7].some(b=>t>b&&t<b+0.12) ? 1 : 0;
  $$('.blink').forEach(e=>e.setAttribute('opacity',bl));
  $$('.q').forEach((e,i)=>{ const a=ease(rng(t,.5+i*.25,.8+i*.25))*(1-ease(rng(t,1.5,1.8))); e.setAttribute('opacity',a); e.setAttribute('transform',`translate(0 ${Math.sin(t*3+i)*4})`);});
  // facts: pop in, bob, then get pulled into Lobey
  const [lx,ly] = lobPos();
  $$('.fact').forEach((f,i)=>{
    const x0=+f.dataset.x, y0=+f.dataset.y;
    const pin = backOut(rng(t,.1+i*.13,.4+i*.13));
    const pullStart = 1.55 + i*0.08, p = easeIn(rng(t,pullStart,pullStart+.45));
    const bob = Math.sin(t*2.2+i*1.3)*6;
    const x = x0+(lx-x0)*p, y = y0+bob*(1-p)+(ly-y0)*p;
    const s = Math.max(0.001,pin*(1-0.85*p));
    const rot = Math.sin(t*1.7+i)*4*(1-p);
    f.setAttribute('transform',`translate(${x} ${y}) rotate(${rot}) scale(${s})`);
    f.setAttribute('opacity', p>0.97?0:1);
  });
  // Lobey drop, land, squash, grip
  const lw = $('#lobwrap'); const base = lw.dataset.base || lw.getAttribute('transform'); lw.dataset.base = base;
  const fall = rng(t,1.0,LAND);
  let dy = t<1.0 ? -2000 : -(1-easeIn(fall))*C.dropH;
  // squash after landing
  const sl = t-LAND; let sx=1, sy=1;
  if (sl>0 && sl<0.45){ const k=Math.exp(-sl*9)*Math.cos(sl*28); sx=1+0.16*k; sy=1-0.2*k; }
  // tug test: dome stretches up and snaps back, base stays
  let stretch=1; const tg=t-2.55;
  if (tg>0 && tg<0.7){ stretch = tg<0.28 ? 1+0.22*ease(tg/0.28) : 1+0.22*Math.exp(-(tg-0.28)*10)*Math.cos((tg-0.28)*30); }
  // gentle squish idle
  if (t>3.3){ const q=Math.sin((t-3.3)*2.6); sx*=1+0.02*q; sy*=1-0.025*q; }
  const sc = C.variant==='A'?1.25:1.5;
  const cx=50*sc, cy=88*sc;
  lw.setAttribute('transform', base + ` translate(0 ${dy})`);
  $('#lobsq').setAttribute('transform',`translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`);
  $('#dome').setAttribute('transform',`translate(50 80) scale(${1/Math.sqrt(stretch)} ${stretch}) translate(-50 -80)`);
  const gripA = (sl>0? Math.max(0,1-sl/0.5):0) + (tg>0 && tg<0.6 ? 1-Math.abs(tg-0.3)/0.3 : 0);
  $('#grip').setAttribute('opacity', cl(gripA));
  $('#glow').setAttribute('opacity', 0.85*ease(rng(t,1.45,1.75))*(1-ease(rng(t,2.4,2.9))) );
  // phone waggle (A): student shakes the phone during the tug test, Lobey stays put on it
  if (C.variant==='A'){
    let r=0; const w=t-2.55; if (w>0&&w<0.75) r = Math.sin(w*26)*7*(1-w/0.75);
    $('#phonerot').setAttribute('transform',`rotate(${r} 75 270)`);
  }
  // cards fly from Lobey to the heads
  $$('.card').forEach((c,i)=>{
    const h = C.heads[i % C.heads.length];
    const s0 = 2.0 + i*0.12, p = rng(t,s0,s0+.45);
    if (p<=0||p>=1){ c.setAttribute('opacity',0); return; }
    const e=ease(p); const mx=(lx+h[0])/2, my=Math.min(ly,h[1])-140;
    const x=(1-e)*(1-e)*lx+2*(1-e)*e*mx+e*e*h[0], y=(1-e)*(1-e)*ly+2*(1-e)*e*my+e*e*h[1];
    c.setAttribute('opacity', p<.15? p/.15 : (p>.8?(1-p)/.2:1));
    c.setAttribute('transform',`translate(${x} ${y}) rotate(${-25*e}) scale(${1-0.6*e})`);
  });
  // sparkles: burst at heads, then twinkle
  $$('.spark').forEach((s,i)=>{
    const x=+s.dataset.x,y=+s.dataset.y,sc0=+s.dataset.s;
    let a=0, k=0;
    const b0 = i<2 ? 2.4+i*0.1 : 2.7+i*0.15;
    const p=rng(t,b0,b0+.35);
    if (t>b0){ a=1; k = p<1 ? backOut(p) : 0.75+0.25*Math.sin((t-b0)*4+i*2); }
    s.setAttribute('opacity',a*(i<2?1:0.85)); s.setAttribute('transform',`translate(${x} ${y}) rotate(${t*40+i*20}) scale(${sc0*k})`);
  });
  // text
  const tx = ease(rng(t,2.0,2.35));
  const te = $('#kts'); te.setAttribute('opacity',tx); te.setAttribute('transform',`translate(0 ${(1-tx)*18})`);
};
'''

def make_html(variant, W, H, stage, text, kids, fadeIn=False):
    cx, cy, k = stage
    ty, tsize = text
    if variant == 'A':
        body, conf = stage_A(kids[0])
        dropH = 520
    else:
        body, conf = stage_B(kids[0], kids[1])
        dropH = 640
    conf.update(variant=variant, fadeIn=fadeIn, dropH=dropH)
    ox, oy = cx - 500 * k, cy - 400 * k
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:PJS;src:url(data:font/woff2;base64,{FONT}) format('woff2');font-weight:700}}
html,body{{margin:0;background:transparent;width:{W}px;height:{H}px;overflow:hidden}}</style></head><body>
<svg id="sv" width="{W}" height="{H}" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="fadeg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".88" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="fade" maskUnits="userSpaceOnUse" x="-2000" y="-1000" width="5000" height="1800"><rect x="-2000" y="-1000" width="5000" height="1800" fill="url(#fadeg)"/></mask><radialGradient id="glowg"><stop offset="0" stop-color="#FFD98A" stop-opacity=".9"/><stop offset=".45" stop-color="#FFC46B" stop-opacity=".35"/><stop offset="1" stop-color="#FFC46B" stop-opacity="0"/></radialGradient></defs>
<g id="scene"><g transform="translate({ox:.1f} {oy:.1f}) scale({k})">{body}</g>
<g id="kts"><text x="{W/2}" y="{ty}" text-anchor="middle" font-family="PJS" font-weight="700" font-size="{tsize}" fill="#FBF8F4">Knowledge that <tspan fill="#EF8466">sticks.</tspan></text></g></g>
</svg><script>const CONF={json.dumps(conf)};{JS}</script></body></html>'''
