import os
OUT = "/mnt/user-data/outputs/artifacts/a871768e/project"

NAVY = "#20394A"
INK = "#1E3442"
CORAL = "#EF8466"
CORAL_DK = "#B4492C"
BG = "#FBF8F4"

def shade(hexc, f=0.82):
    h = hexc.lstrip('#')
    r, g, b = (int(h[i:i+2], 16) for i in (0, 2, 4))
    return "#%02X%02X%02X" % (int(r*f), int(g*f), int(b*f))

# ---------- Lobey (viewBox 0 0 100 100) ----------
def lobey(tx, ty, s, cls="", stuck=False, rot=0):
    scal = "".join(" q-6 8 -12 0" for _ in range(6))
    if stuck:
        dome = '<path d="M14 80 C14 30 30 8 50 8 C70 8 86 30 86 80 Z" fill="#EE8A6E"/>'
        foot = ('<path d="M2 92 C2 72 24 70 50 70 C76 70 98 72 98 92 C98 95 92 96 90 93 C88 83 72 80 50 80 C28 80 12 83 10 93 C8 96 2 95 2 92 Z" fill="#D9694E"/>'
                '<path d="M20 74 v5 M32 72 v6 M44 71 v7 M56 71 v7 M68 72 v6 M80 74 v5" stroke="#B9523A" stroke-width="2" stroke-linecap="round"/>')
        cls = cls or "squish"
    else:
        dome = f'<path d="M14 78 C14 30 30 8 50 8 C70 8 86 30 86 78{scal} Z" fill="#EE8A6E"/>'
        foot = ""
    rt = f" rotate({rot} {50*s:.1f} {80*s:.1f})" if rot else ""
    return f'''<g transform="translate({tx} {ty}){rt} scale({s})"><g class="{cls}">
{dome}
<path d="M24 50 C24 24 36 14 50 14" stroke="#F6B39F" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
<path d="M50 12 V30 M30 36 q6 -8 12 0 M58 36 q6 -8 12 0 M36 24 q5 -6 10 0 M56 24 q5 -6 10 0" stroke="#C65A3F" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="40" cy="56" r="6" fill="#1B2730"/><circle cx="60" cy="56" r="6" fill="#1B2730"/>
<circle cx="42" cy="54" r="2" fill="#fff"/><circle cx="62" cy="54" r="2" fill="#fff"/>
<ellipse cx="31" cy="64" rx="5" ry="3" fill="#F7B3A6"/><ellipse cx="69" cy="64" rx="5" ry="3" fill="#F7B3A6"/>
<path d="M44 66 q6 6 12 0" stroke="#1B2730" stroke-width="2.6" fill="none" stroke-linecap="round"/>
{foot}
</g></g>'''

# ---------- People (viewBox 0 0 200 260) ----------
FACE = "M60 98 C60 62 78 50 100 50 C122 50 140 62 140 98 C140 130 126 152 100 156 C74 152 60 130 60 98 Z"
FACE_SOFT = "M58 100 C58 62 78 52 100 52 C122 52 142 62 142 100 C142 132 126 150 100 152 C74 150 58 132 58 100 Z"
FACE_HIJAB = "M66 102 C66 70 82 60 100 60 C118 60 134 70 134 102 C134 130 122 150 100 154 C78 150 66 130 66 102 Z"

def features(skin, hair, soft=False):
    er = 5 if soft else 4.2
    sd = shade(skin, .78)
    return f'''<path d="M77 93 Q85 88 93 92 M107 92 Q115 88 123 93" stroke="{hair}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
<circle cx="85" cy="106" r="{er}" fill="#1B2730"/><circle cx="115" cy="106" r="{er}" fill="#1B2730"/>
<circle cx="86.5" cy="104.5" r="1.3" fill="#fff"/><circle cx="116.5" cy="104.5" r="1.3" fill="#fff"/>
<path d="M100 109 Q96 120 101 123" stroke="{sd}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
<path d="M90 134 Q100 141 110 134" stroke="#6B3428" stroke-width="2.6" fill="none" stroke-linecap="round"/>'''

def person(skin, hair, style, top, soft=False, hood=True):
    sd = shade(skin, .82)
    td = shade(top, .78)
    p = []
    p.append(f'<path d="M24 262 C26 212 52 188 100 186 C148 188 174 212 176 262 Z" fill="{top}"/>')
    if hood and style != "hijab":
        p.append(f'<path d="M70 190 Q100 222 130 190" stroke="{td}" stroke-width="6" fill="none" stroke-linecap="round"/>')
        p.append(f'<path d="M90 206 V236 M110 206 V236" stroke="#E8E2DA" stroke-width="3" stroke-linecap="round"/>')
    if style == "long":
        p.append(f'<path d="M54 96 C50 50 80 40 100 40 C122 40 152 50 146 98 L150 176 Q100 192 50 176 Z" fill="{hair}"/>')
    if style == "puffs":
        p.append(f'<circle cx="54" cy="80" r="19" fill="{hair}"/><circle cx="146" cy="80" r="19" fill="{hair}"/>')
    if style == "afro":
        p.append(f'<ellipse cx="100" cy="76" rx="52" ry="40" fill="{hair}"/>')
    if style == "hijab":
        p.append(f'<path d="M88 140 V188 H112 V140 Z" fill="{sd}"/>')
        p.append(f'<path d="M100 38 C148 38 160 82 156 120 C152 150 146 170 170 200 Q100 214 30 200 C54 170 48 150 44 120 C40 82 52 38 100 38 Z" fill="{hair}"/>')
        p.append(f'<path d="{FACE_HIJAB}" fill="{skin}"/>')
        p.append(f'<path d="M64 104 C62 68 80 56 100 56 C120 56 138 68 136 104" stroke="{shade(hair,.75)}" stroke-width="3" fill="none"/>')
        p.append(features(skin, "#2B1E16"))
        return "".join(p)
    p.append(f'<path d="M88 138 V190 H112 V138 Z" fill="{sd}"/>')
    p.append(f'<ellipse cx="60" cy="104" rx="7" ry="11" fill="{sd}"/><ellipse cx="140" cy="104" rx="7" ry="11" fill="{sd}"/>')
    p.append(f'<path d="{FACE_SOFT if soft else FACE}" fill="{skin}"/>')
    if style == "short":
        p.append(f'<path d="M58 100 C52 56 78 42 104 42 C130 42 150 58 142 100 C138 78 122 66 102 68 C84 70 70 64 58 100 Z" fill="{hair}"/>')
    elif style == "long":
        p.append(f'<path d="M58 100 C58 58 84 44 104 46 C128 48 146 64 142 100 C128 74 104 64 82 74 C70 80 62 90 58 100 Z" fill="{hair}"/>')
    elif style == "puffs":
        p.append(f'<path d="M58 98 C58 60 80 48 100 48 C120 48 142 60 142 98 C132 76 118 68 100 68 C82 68 68 76 58 98 Z" fill="{hair}"/>')
    elif style == "afro":
        p.append(f'<path d="M60 92 C62 64 80 56 100 56 C120 56 138 64 140 92 C130 78 116 72 100 72 C84 72 70 78 60 92 Z" fill="{hair}"/>')
    p.append(features(skin, hair, soft))
    return "".join(p)

def young_today():
    # the current, child-like proportions (for comparison)
    return f'''<path d="M24 262 C26 216 52 196 100 194 C148 196 174 216 176 262 Z" fill="#2F8F83"/>
<path d="M70 198 Q100 226 130 198" stroke="#246F66" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M90 212 V240 M110 212 V240" stroke="#E8E2DA" stroke-width="3" stroke-linecap="round"/>
<path d="M90 164 V196 H110 V164 Z" fill="#D8A17C"/>
<circle cx="40" cy="116" r="11" fill="#D8A17C"/><circle cx="160" cy="116" r="11" fill="#D8A17C"/>
<circle cx="100" cy="108" r="62" fill="#EFC29C"/>
<path d="M40 104 C38 50 80 38 104 40 C140 42 166 66 160 104 C150 80 126 70 100 72 C76 72 52 82 40 104 Z" fill="#3A2A20"/>
<path d="M72 94 Q80 88 90 92 M110 92 Q120 88 128 94" stroke="#3A2A20" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<circle cx="80" cy="116" r="9" fill="#1B2730"/><circle cx="120" cy="116" r="9" fill="#1B2730"/>
<circle cx="83" cy="113" r="3.2" fill="#fff"/><circle cx="123" cy="113" r="3.2" fill="#fff"/>
<ellipse cx="66" cy="136" rx="12" ry="7" fill="#F2A08F" opacity=".8"/><ellipse cx="134" cy="136" rx="12" ry="7" fill="#F2A08F" opacity=".8"/>
<path d="M86 140 Q100 154 114 140 Z" fill="#7A3B2E"/>'''

CAST = {
    "mia":   dict(skin="#A8714E", hair="#1C1410", style="puffs", top="#E0A93B", soft=True),
    "sam":   dict(skin="#EFC29C", hair="#3A2A20", style="short", top="#2F8F83"),
    "aisha": dict(skin="#D29A72", hair="#5E6FA8", style="hijab", top="#3E4F7E"),
    "jess":  dict(skin="#F3CDB0", hair="#A65A2A", style="long",  top="#8A4F7D"),
    "kofi":  dict(skin="#6E4630", hair="#16110E", style="afro",  top="#5F7480"),
}
def cast(n): return person(**CAST[n])

def card_flash(x, y, w=44, h=30, cls=""):
    return f'''<g class="{cls}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="#FBF8F4"/>
<rect x="{x+7}" y="{y+8}" width="{w-14}" height="4" rx="2" fill="{CORAL}"/>
<rect x="{x+7}" y="{y+16}" width="{w-20}" height="3" rx="1.5" fill="#C9C2B8"/></g>'''

def sparkle(x, y, s=1, cls="spark"):
    return f'<g transform="translate({x} {y}) scale({s})"><path class="{cls}" d="M0 -14 L3.5 -3.5 L14 0 L3.5 3.5 L0 14 L-3.5 3.5 L-14 0 L-3.5 -3.5 Z" fill="#F7D26A"/></g>'

def phone_screen(x, y, w, h):
    return f'''<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="#12222C"/>
<rect x="{x+8}" y="{y+12}" width="{w-16}" height="{h-24}" rx="10" fill="#FBF8F4"/>
<rect x="{x+16}" y="{y+24}" width="{(w-32)*0.5:.0f}" height="7" rx="3.5" fill="{INK}"/>
<rect x="{x+16}" y="{y+42}" width="{w-32}" height="{h*0.34:.0f}" rx="8" fill="#FFFFFF" stroke="#E4DDD3" stroke-width="2"/>
<rect x="{x+26}" y="{y+56}" width="{(w-52)*0.7:.0f}" height="6" rx="3" fill="{CORAL}"/>
<rect x="{x+26}" y="{y+70}" width="{w-52}" height="4" rx="2" fill="#C9C2B8"/>
<rect x="{x+26}" y="{y+80}" width="{(w-52)*0.8:.0f}" height="4" rx="2" fill="#C9C2B8"/>
<rect x="{x+16}" y="{y+h-56}" width="{w-32}" height="24" rx="12" fill="{CORAL}"/>'''

def hands_phone():
    # POV hands holding a phone, viewBox 0 0 400 300; skin via tweak holes
    return f'''<rect width="400" height="300" rx="16" fill="{NAVY}"/>
{card_flash(158, 84, cls="flyA")}{card_flash(196, 90, cls="flyB")}
{sparkle(206, 26, .9)}{sparkle(130, 48, .55)}{sparkle(282, 40, .6)}
{phone_screen(140, 70, 120, 220)}
{lobey(196, 22, .6, stuck=True)}
<path d="M70 300 C78 252 108 228 140 222 L146 250 C138 262 132 280 132 300 Z" fill="{{{{skin}}}}"/>
<path d="M330 300 C322 252 292 228 260 222 L254 250 C262 262 268 280 268 300 Z" fill="{{{{skin}}}}"/>
<ellipse cx="146" cy="214" rx="9" ry="22" transform="rotate(18 146 214)" fill="{{{{skin}}}}"/>
<ellipse cx="252" cy="232" rx="9" ry="24" transform="rotate(-26 252 232)" fill="{{{{skin}}}}"/>
<rect x="52" y="282" width="92" height="18" fill="#2F8F83"/><rect x="256" y="282" width="92" height="18" fill="#2F8F83"/>'''

HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>TITLE</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&amp;family=Inter:wght@400;500;600&amp;display=swap">
<style>
body{margin:0}
a{color:#B4492C}a:hover{color:#8C3720}
h1,h2,h3{font-family:Fredoka,system-ui,sans-serif}
.squish{animation:squish 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.bob{animation:bob 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.hop{animation:hop 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom}
.spark{animation:spark 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.flyA,.flyB{animation:fly 3s ease-in infinite;transform-box:fill-box;transform-origin:center}
.flyB{animation-delay:1.5s}
.pop{animation:pop 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:20% 90%}
@keyframes squish{50%{transform:scale(1.04,.95)}}
@keyframes bob{50%{transform:translateY(-4px)}}
@keyframes hop{0%,60%,100%{transform:translateY(0) scaleY(1)}70%{transform:translateY(0) scaleY(.9)}82%{transform:translateY(-10px) scaleY(1.05)}}
@keyframes spark{50%{transform:scale(.6) rotate(20deg);opacity:.6}}
@keyframes fly{0%{transform:translate(0,0);opacity:0}12%{opacity:1}75%{transform:translate(VAR_FX,VAR_FY) rotate(-18deg) scale(.7);opacity:1}100%{transform:translate(VAR_FX,VAR_FY) scale(.2);opacity:0}}
@keyframes pop{0%,8%{transform:scale(.4);opacity:0}18%,85%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:0}}
@media (prefers-reduced-motion:reduce){.squish,.bob,.hop,.spark,.flyA,.flyB,.pop{animation:none}}
</style>
</helmet>
'''

def foot(props, vals="{}"):
    return f'''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{
renderVals() {{
return {vals};
}}
}}
</script>
</body>
</html>
'''

def head(title, fx="0px", fy="-40px"):
    return HEAD.replace("TITLE", title).replace("VAR_FX", fx).replace("VAR_FY", fy)

def svg(vb, body, w="100%", label=""):
    return f'<svg viewBox="{vb}" style="width:{w};height:auto;display:block" role="img" aria-label="{label}">{body}</svg>'

FONT = "font-family:Inter,system-ui,sans-serif"
CARD = "background:#FFFFFF;border:1px solid #EAE3D9;border-radius:20px;padding:28px;display:flex;flex-direction:column;gap:16px"
H2 = f"margin:0;font-size:26px;font-weight:600;color:{INK}"
P = f"margin:0;font-size:16px;line-height:1.5;color:#3C5260"
EYEBROW = f"margin:0;font-size:13px;font-weight:600;letter-spacing:.12em;color:{CORAL_DK}"

def tag(text, tone="neutral"):
    bg = {"good": "#E2F1EC", "mid": "#FBEBD3", "neutral": "#F0EBE4"}[tone]
    fg = {"good": "#1F5E52", "mid": "#7A4D0E", "neutral": "#3C5260"}[tone]
    return f'<span style="font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;background:{bg};color:{fg}">{text}</span>'

# ================= Main: the student cast =================
def tile(body, label, sub, w="100%"):
    return f'''<div style="display:flex;flex-direction:column;gap:10px">
<div style="background:{NAVY};border-radius:16px;padding:16px 16px 0;overflow:hidden">{svg("0 0 200 260", body, label=label)}</div>
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:16px;font-weight:600;color:{INK}">{label}</span><span style="font-size:14px;color:#56697A">{sub}</span></div>
</div>'''

main = head("Student cast") + f'''<div style="width:1440px;height:1480px;box-sizing:border-box;padding:56px;background:{BG};{FONT};display:flex;flex-direction:column;gap:32px">
<div style="display:flex;flex-direction:column;gap:10px;max-width:980px">
<p style="{EYEBROW}">LOBE LIMPET · CHARACTER REVIEW</p>
<h1 style="margin:0;font-size:48px;font-weight:600;color:{INK};line-height:1.1">A student cast that fits every age</h1>
<p style="{P};font-size:18px">Two routes, used together: no faces where the student could be anyone, and a small, varied cast where we need a person on screen.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:32px">
<div style="{CARD}">
<h2 style="{H2}">Why he looks young, and the fix</h2>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:16px">
{tile(young_today(), "Today", "Round head, big low eyes, blush")}
{tile(cast("sam"), "Proposed", "Same Sam, older proportions")}
</div>
<ul style="margin:0;padding-left:20px;{P};display:flex;flex-direction:column;gap:4px">
<li>Oval face and a visible neck, not a ball on shoulders</li>
<li>Smaller eyes, set higher; no cheek blush</li>
<li>Brows and a nose line give age without detail</li>
<li>Real hairstyles and clothes do the rest</li>
</ul>
</div>
<div style="{CARD}">
<h2 style="{H2}">Option: no faces at all</h2>
<div style="border-radius:16px;overflow:hidden">{svg("0 0 400 300", hands_phone(), label="Hands holding a phone, Lobey on top, flashcards flying up")}</div>
<p style="{P}">Hands and screen only. Nobody looks too young, every viewer can picture themselves, and the app stays the star. Best for hero images and older-student videos. Try other skin tones in Tweaks.</p>
</div>
</div>
<div style="{CARD}">
<div style="display:flex;justify-content:space-between;align-items:baseline;gap:24px;flex-wrap:wrap">
<h2 style="{H2}">The cast</h2>
<p style="{P}">Rotate them across the site and videos, matched to each audience and age look.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));gap:20px">
{tile(cast("mia"), "Mia", "Year 6 · Playful look")}
{tile(cast("sam"), "Sam", "Year 10 · Lively look")}
{tile(cast("aisha"), "Aisha", "Year 11 · Lively look")}
{tile(cast("jess"), "Jess", "Year 12 · Focused look")}
{tile(cast("kofi"), "Kofi", "Year 13 · Focused look")}
</div>
</div>
</div>
''' + foot('{"skin":{"editor":"color","default":"#D29A72","options":["#F3CDB0","#D29A72","#A8714E","#6E4630"]},"$preview":{"width":1440,"height":1480}}',
           "{ skin: this.props.skin ?? '#D29A72' }")

# ================= Lobey treatments =================
def scene_a():
    return f'''<rect width="400" height="300" rx="16" fill="{NAVY}"/>
<g transform="translate(-6 44)">{cast("jess")}</g>
<path d="M286 120 Q230 40 150 78" stroke="{CORAL}" stroke-width="2.5" stroke-dasharray="5 7" fill="none" opacity=".8"/>
{card_flash(270, 112, cls="flyA")}{card_flash(278, 118, cls="flyB")}
{sparkle(150, 78, 1)}
<g transform="rotate(-8 300 210)">{phone_screen(250, 140, 96, 170)}{lobey(267, 90, .62, stuck=True)}</g>'''

def scene_b():
    return f'''<rect width="400" height="300" rx="16" fill="{NAVY}"/>
<g transform="translate(70 44)">{cast("kofi")}</g>
{lobey(172, 181, .7, stuck=True, rot=12)}
<g><rect x="254" y="104" width="128" height="50" rx="14" fill="#FBF8F4"/><path d="M272 152 L262 172 L290 152 Z" fill="#FBF8F4"/>
<text x="318" y="135" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="15" font-weight="600" fill="{INK}">That one stuck!</text></g>'''

def scene_c():
    return f'''<rect width="400" height="300" rx="16" fill="{NAVY}"/>
<g transform="translate(-10 44)">{cast("aisha")}</g>
<g class="pop"><circle cx="186" cy="132" r="6" fill="#FBF8F4"/><circle cx="208" cy="112" r="10" fill="#FBF8F4"/>
<ellipse cx="292" cy="92" rx="88" ry="66" fill="#FBF8F4"/>
{lobey(246, 40, .78)}{sparkle(352, 52, .8)}
<path d="M332 112 l8 8 l14 -16" stroke="#2F8F83" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'''

def ref_today():
    return f'''<rect width="200" height="200" rx="16" fill="{NAVY}"/>
<g transform="translate(20 28) scale(.8)">{young_today()}</g>
{lobey(64, 0, .72)}'''

def option(letter, title, body, tags, scene, label, rec=False):
    badge = (f'<span style="align-self:flex-start;font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;background:{CORAL};color:#2A1209">Option {letter} · Recommended</span>'
             if rec else f'<span style="align-self:flex-start;font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;background:#F0EBE4;color:#3C5260">Option {letter}</span>')
    border = f"border:2px solid {CORAL}" if rec else "border:1px solid #EAE3D9"
    return f'''<div style="{CARD};{border};padding:24px">
<div style="border-radius:16px;overflow:hidden">{svg("0 0 400 300", scene, label=label)}</div>
{badge}
<h2 style="{H2};font-size:24px">{title}</h2>
<p style="{P}">{body}</p>
<div style="display:flex;flex-wrap:wrap;gap:8px">{tags}</div>
</div>'''

lob = head("Lobey options", "-122px", "-40px") + f'''<div style="width:1440px;height:1400px;box-sizing:border-box;padding:56px;background:{BG};{FONT};display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px;max-width:1000px">
<p style="{EYEBROW}">LOBE LIMPET · LOBEY REVIEW</p>
<h1 style="margin:0;font-size:48px;font-weight:600;color:{INK};line-height:1.1">Let Lobey stick to the revision, not the student</h1>
<p style="{P};font-size:18px">Three ways to show knowledge sticking without a limpet on anyone's head. All three can run together, one per age look.</p>
</div>
<div style="{CARD};flex-direction:row;align-items:center;gap:28px;padding:20px 28px">
<div style="width:150px;flex:none;border-radius:14px;overflow:hidden">{svg("0 0 200 200", ref_today(), label="Today: Lobey sits on the student's head")}</div>
<div style="display:flex;flex-direction:column;gap:6px">
<h3 style="margin:0;font-size:20px;font-weight:600;color:{INK}">Today: on the head</h3>
<p style="{P}">Can read as a hat, a growth or a jellyfish attack. We also looked at the head flipping open for Lobey to jump in, and parked it: a skull opening is a bit body-horror for younger children's parents, and fiddly to animate well.</p>
</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">
{option("A", "Sticks to the revision", "Lobey is suctioned onto the phone, its foot gripping the edge. Facts fly from the card into a sparkle by the student's head, with a little thunk as they stick. The grip is the metaphor.",
        tag("Every age", "good") + tag("Fits Stuck fast Lobey", "good") + tag("Medium effort", "mid"), scene_a(), "Lobey on a phone, flashcards flying to the student's head", rec=True)}
{option("B", "Revision sidekick", "Lobey clamps onto the shoulder or onto its rock beside the student, cheering when something sticks. A buddy, not a passenger.",
        tag("Best for Playful look", "good") + tag("Low effort", "good") + tag("Younger feel", "mid"), scene_b(), "Lobey on the student's shoulder saying that one stuck")}
{option("C", "Thought bubble", "Lobey pops up inside a thought bubble the moment something clicks. Light, quick, and works for any face or none.",
        tag("Every age", "good") + tag("Lowest effort", "good") + tag("Less ownable", "mid"), scene_c(), "Lobey in a thought bubble with a tick")}
</div>
<div style="background:{NAVY};border-radius:20px;padding:24px 28px;display:flex;flex-direction:column;gap:6px">
<h3 style="margin:0;font-size:20px;font-weight:600;color:#FBF8F4">Suggested mix</h3>
<p style="margin:0;font-size:16px;line-height:1.5;color:#D9E2E8">A as the main brand moment in videos and the site. B for the Playful look and parent material. C as a quick in-app reaction. For A level, Lobey stays small and appears only at the "it stuck" moment, matching the Focused look. Whenever Lobey touches something, it grips with its foot like a real limpet, never perched on a flat base.</p>
</div>
</div>
''' + foot('{"$preview":{"width":1440,"height":1400}}')

# ================= Video posters =================
def poster_students():
    return f'''<rect width="400" height="360" fill="{NAVY}"/>
{card_flash(158, 124, cls="flyA")}{card_flash(196, 130, cls="flyB")}
{sparkle(208, 38, 1)}{sparkle(130, 70, .55)}{sparkle(290, 60, .6)}
{phone_screen(140, 110, 120, 220)}
{lobey(196, 62, .6, stuck=True)}
<path d="M70 360 C78 300 108 272 140 264 L146 292 C138 304 132 330 132 360 Z" fill="#A8714E"/>
<path d="M330 360 C322 300 292 272 260 264 L254 292 C262 304 268 330 268 360 Z" fill="#A8714E"/>
<ellipse cx="146" cy="256" rx="9" ry="22" transform="rotate(18 146 256)" fill="#A8714E"/>
<ellipse cx="252" cy="274" rx="9" ry="24" transform="rotate(-26 252 274)" fill="#A8714E"/>
<rect x="52" y="342" width="92" height="18" fill="#2F8F83"/><rect x="256" y="342" width="92" height="18" fill="#2F8F83"/>'''

def poster_parents():
    return f'''<rect width="400" height="360" fill="{NAVY}"/>
<g transform="translate(-10 104)">{cast("mia")}</g>
<g transform="translate(196 104)">{cast("aisha")}</g>
<ellipse cx="200" cy="350" rx="44" ry="12" fill="#5F7480"/>
{lobey(162, 277, .76, stuck=True)}
{sparkle(200, 250, .7)}'''

def poster(pill, headline_a, headline_b, sub, art, label):
    return f'''<div style="width:640px;height:360px;border-radius:20px;overflow:hidden;background:{NAVY};display:flex;position:relative">
<div style="flex:1;padding:32px 0 28px 36px;display:flex;flex-direction:column;gap:14px;min-width:0">
<span style="align-self:flex-start;font-size:12px;font-weight:600;letter-spacing:.1em;padding:6px 14px;border-radius:999px;background:{CORAL};color:#2A1209">{pill}</span>
<p style="margin:0;font-family:Fredoka,system-ui,sans-serif;font-size:30px;font-weight:600;line-height:1.08;color:#FBF8F4">{headline_a}<span style="color:{CORAL}">{headline_b}</span></p>
<p style="margin:0;font-size:14px;line-height:1.45;color:#D9E2E8">{sub}</p>
<p style="margin:auto 0 0;font-family:Fredoka,system-ui,sans-serif;font-size:24px;font-weight:600;color:#FBF8F4">lobe <span style="color:{CORAL}">limpet</span></p>
</div>
<div style="width:300px;flex:none">{svg("0 0 400 360", art, w="300px", label=label)}</div>
<span style="position:absolute;right:18px;bottom:18px;font-size:15px;font-weight:600;padding:10px 18px;border-radius:999px;background:{CORAL};color:#2A1209;display:flex;align-items:center"><svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" style="margin-right:8px"><path d="M1 0 L10 5 L1 10 Z" fill="#2A1209"/></svg>Watch</span>
</div>'''

post = head("Video posters", "0px", "-50px") + f'''<div style="width:1440px;height:680px;box-sizing:border-box;padding:56px;background:{BG};{FONT};display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:8px">
<p style="{EYEBROW}">PUTTING IT TOGETHER</p>
<h1 style="margin:0;font-size:40px;font-weight:600;color:{INK};line-height:1.1">How the video posters could look</h1>
</div>
<div style="display:flex;gap:48px">
<div style="display:flex;flex-direction:column;gap:12px">
{poster("FOR STUDENTS", "Revise ten minutes a day, and ", "make it stick.", "Notes, flashcards and quizzes from your own revision list, with written answers marked.", poster_students(), "Hands holding a phone with Lobey and flashcards flying up")}
<p style="{P};font-size:14px">No faces, Lobey on the phone (Option A). Works for Year 7 to Year 13.</p>
</div>
<div style="display:flex;flex-direction:column;gap:12px">
{poster("FOR PARENTS", "From SATs to GCSEs to A levels, ", "and beyond.", "[PARENT SUBLINE: e.g. see what they have revised and where they need help]", poster_parents(), "Two students with Lobey on its rock between them")}
<p style="{P};font-size:14px">Two of the cast spanning ages, Lobey as sidekick on its rock (Option B).</p>
</div>
</div>
</div>
''' + foot('{"$preview":{"width":1440,"height":680}}')

canvas = '''{"v":3,"createdOnFiles":{"v":1,"at":"2026-12-14T20:05:00Z"},"title":"Student cast and Lobey options","launch":{"view":"canvas"},"pages":[],
"boards":{"Main.dc.html":{"x":0,"y":0,"w":1440,"h":1480,"title":"Student cast"},
"Lobey.dc.html":{"x":1520,"y":0,"w":1440,"h":1400,"title":"Lobey options"},
"Posters.dc.html":{"x":0,"y":1600,"w":1440,"h":680,"title":"Video posters"}},
"order":["Main.dc.html","Lobey.dc.html","Posters.dc.html"],"notes":{},"designSystems":[]}'''

if __name__ == '__main__':
  for name, txt in [("Main.dc.html", main), ("Lobey.dc.html", lob), ("Posters.dc.html", post), ("canvas.json", canvas)]:
      with open(os.path.join(OUT, name), "w") as f:
          f.write(txt)
      print(name, len(txt))
