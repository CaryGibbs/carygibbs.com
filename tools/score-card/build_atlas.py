"""Letters, marks and line art for the challenge score pictures (FB-123).
The Worker draws the pictures itself, so everything it needs is packed into one line of
workers/ai-proxy.js (CH_CARD_DATA). Run this again only if the font, the art or the colours in
hub/play-themes.js change:

  npm i @fontsource/plus-jakarta-sans        (OFL font)
  pip install cairosvg pillow fonttools brotli
  python3 tools/score-card/build_atlas.py path/to/plus-jakarta-sans-latin-800-normal.woff2
"""
import sys, io, json, base64, zlib, subprocess, re, pathlib
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
import cairosvg
ROOT = pathlib.Path(__file__).resolve().parents[2]
f = TTFont(sys.argv[1]); f.flavor = None; buf = io.BytesIO(); f.save(buf); ttf = buf.getvalue()
have = set(f.getBestCmap())
ASCII = [chr(c) for c in range(0x21, 0x7f)]
LATIN = [chr(c) for c in range(0xc0, 0x100) if c not in (0xd7, 0xf7)] + list('£–—’‘“”…°×½²³')
NAME = [c for c in ASCII if c.isalnum()] + ['?']
SETS = {'t': (44, ASCII + LATIN), 'n': (64, NAME), 'd': (206, list('0123456789/'))}
raw = bytearray(); meta = {'f': {}, 'm': {}}

def pack(img):   # 4-bit alpha, two pixels a byte, rows padded to a whole byte
    w, h = img.size; px = img.tobytes(); at = len(raw)
    for y in range(h):
        row = [min(15, (v + 8) // 17) for v in px[y * w:(y + 1) * w]]
        if w % 2: row.append(0)
        raw.extend(row[i] << 4 | row[i + 1] for i in range(0, len(row), 2))
    return at, w, h

for key, (size, chars) in SETS.items():
    font = ImageFont.truetype(io.BytesIO(ttf), size); g = {}
    for ch in chars:
        if ord(ch) not in have: print('not in the font:', ch); continue
        x0, y0, x1, y1 = font.getbbox(ch, anchor='ls')
        im = Image.new('L', (x1 - x0, y1 - y0)); ImageDraw.Draw(im).text((-x0, -y0), ch, 255, font=font, anchor='ls')
        at, w, h = pack(im); g[ch] = [at, w, h, x0, y0, round(font.getlength(ch), 1)]
    g[' '] = [0, 0, 0, 0, 0, round(font.getlength(' '), 1)]
    meta['f'][key] = g

def svg(body, size, box=64):
    png = cairosvg.svg2png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {box} {box}">{body}</svg>'.encode(), output_width=size, output_height=size)
    return Image.open(io.BytesIO(png)).getchannel('A')
S = 'fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"'
meta['m']['sq'] = pack(svg('<rect width="56" height="56" rx="13"/>', 56, 56))
meta['m']['ok'] = pack(svg(f'<path {S} stroke-width="7" d="M15 29l9 9 17-19"/>', 56, 56))
meta['m']['no'] = pack(svg(f'<path {S} stroke-width="7" d="M18 18l20 20M38 18L18 38"/>', 56, 56))
js = ROOT / 'hub/play-themes.js'
out = subprocess.run(['node', '--input-type=module', '-e',
  "import fs from 'fs';const s=fs.readFileSync(process.argv[1],'utf8').replace(/^export /gm,'')+'\\n;globalThis.o={ART,look:Object.fromEntries(Object.keys(LOOK).map(k=>[k,lookOf(k)]))}';(0,eval)('{'+s+'}');console.log(JSON.stringify(o))", str(js)], capture_output=True, text=True)
if out.returncode: sys.exit(out.stderr)
o = json.loads(out.stdout); looks = {}
for k, art in o['ART'].items():
    meta['m']['a_' + k] = pack(svg(f'<g {S} stroke-width="1.8">{art}</g>'.replace('currentColor', '#000'), 230))
for k, l in o['look'].items(): looks[k] = [l['bg'], l['kick']]
meta['l'] = looks
z = zlib.compressobj(9, zlib.DEFLATED, -15); data = base64.b64encode(z.compress(bytes(raw)) + z.flush()).decode()
line = 'const CH_CARD_DATA = ' + json.dumps({'z': data, **meta}, separators=(',', ':'), ensure_ascii=False) + ';'
wk = ROOT / 'workers/ai-proxy.js'; src = wk.read_text()
new, n = re.subn(r'^const CH_CARD_DATA = .*$', lambda m: line, src, flags=re.M)
if n != 1: sys.exit('CH_CARD_DATA line not found')
wk.write_text(new); print('raw', len(raw), 'line', len(line))
