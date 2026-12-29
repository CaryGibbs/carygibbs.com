"""Builds hub/real-words.js: a compact "is this a real word?" check, so a typing slip that makes
another French, Spanish or English word isn't forgiven. A Bloom filter: it never misses a listed word,
and about 1 in 100 other words is wrongly taken for one (then the answer is simply marked strictly).
pip install wordfreq, then: python3 real_words_gen.py ../../hub/real-words.js   (data CC BY-SA 4.0)"""
import base64, sys, unicodedata
from wordfreq import top_n_list
def fold(w):
    w = unicodedata.normalize('NFC', w).replace('ñ', '\1').replace('œ', 'oe').replace('æ', 'ae')
    return ''.join(c for c in unicodedata.normalize('NFD', w) if not unicodedata.combining(c)).replace('\1', 'ñ')
def h(s, seed):   # FNV-1a, 32 bit
    x = (2166136261 ^ seed) & 0xffffffff
    for c in s: x = ((x ^ ord(c)) * 16777619) & 0xffffffff
    x ^= x >> 15
    return x
K = 7
out = "// Made by tools/content/real_words_gen.py. Word lists from wordfreq, CC BY-SA 4.0.\n"
for l in ('fr', 'es'):
    ws = {fold(w) for src, n in ((l, 24000), ('en', 16000)) for w in top_n_list(src, n) if w.isalpha() and len(w) >= 4}
    m = len(ws) * 10 // 8 * 8; bits = bytearray(m // 8)
    for w in ws:
        for k in range(K):
            i = h(w, k * 2654435769 & 0xffffffff) % m; bits[i >> 3] |= 1 << (i & 7)
    out += f"export const {l} = {{ m: {m}, b: '{base64.b64encode(bytes(bits)).decode()}' }};\n"
    print(l, len(ws), m // 8)
out += f"""const mem = {{}};
const hash = (s, seed) => {{ let x = (2166136261 ^ seed) >>> 0; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619) >>> 0; return (x ^ (x >>> 15)) >>> 0; }};
export function isRealWord(word, lang) {{   // word: lower case, without accents (ñ kept)
  const t = {{ fr, es }}[lang]; if (!t) return true;
  const b = mem[lang] = mem[lang] || Uint8Array.from(atob(t.b), c => c.charCodeAt(0));
  for (let k = 0; k < {K}; k++) {{ const i = hash(word, Math.imul(k, 2654435769) >>> 0) % t.m; if (!(b[i >> 3] & (1 << (i & 7)))) return false; }}
  return true;
}}
"""
open(sys.argv[1], 'w').write(out)
