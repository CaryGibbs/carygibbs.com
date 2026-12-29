"""Builds hub/listen-words.js: how French or Spanish (rather than English) a word looks.
Common words get their own score; the rest go by their letters (trigrams).
pip install wordfreq, then: python3 listen_lang_gen.py ../../hub/listen-words.js
Word frequencies: the wordfreq package (Robyn Speer), data CC BY-SA 4.0."""
import collections, json, math, re, sys
from wordfreq import top_n_list, zipf_frequency as z
OK = re.compile(r"^[a-zàâäæçèéêëîïôœùûüÿáíóúñ']+$")
def grams(w): w = f'^{w}$'; return [w[i:i+3] for i in range(len(w)-2)]
def build(lang, extra_en=()):
    en, fo = [[w for w in top_n_list(l, 30000) if OK.match(w)] for l in ('en', lang)]
    # Clean lists: words each language uses clearly more than the other
    E = [w for w in en if z(w,'en') - z(w,lang) > .8 and w.isascii()]
    F = [w for w in fo if z(w,lang) - z(w,'en') > .8]
    ce, cf = collections.Counter(), collections.Counter()
    for w in E: ce.update(set(grams(w)))
    for w in F: cf.update(set(grams(w)))
    ne, nf = len(E), len(F)
    G = {}
    for g in set(ce)|set(cf):
        if ce[g]+cf[g] < 12: continue
        s = math.log10(((cf[g]+.7)/nf)/((ce[g]+.7)/ne))
        if abs(s) >= .15: G[g] = round(s*10)
    def look(w): return sum(G.get(g,0) for g in grams(w))/10
    W = {}
    for w in dict.fromkeys(en[:9000]+fo[:9000]):
        d = max(-3, min(3, z(w,lang)-z(w,'en'))); p = max(-3, min(3, look(w)))
        top = max(z(w,'en'), z(w,lang))
        if abs(d-p) > (1.0 if top > 4.6 else 1.7) or (d*p <= 0 and abs(d) > .4) or top > 5.7: W[w] = round(d*10)
    return G, W
def pack(d):   # score → keys, so each score is written once
    by = collections.defaultdict(list)
    for k, v in d.items(): by[v].append(k)
    return {str(v): ' '.join(sorted(k)) for v, k in sorted(by.items())}
out = {l: dict(zip(('g','w'), map(pack, build(l)))) for l in ('fr','es')}
js = "// Made by tools/content/listen_lang_gen.py: scores for telling French or Spanish from English\n// (tens; plus is French or Spanish). Word frequencies from wordfreq, CC BY-SA 4.0.\n"
for l in out: js += f"export const {l} = {json.dumps(out[l], ensure_ascii=False, separators=(',',':'))};\n"
open(sys.argv[1], 'w', encoding='utf8').write(js)
print({l: (sum(len(v.split()) for v in out[l]['g'].values()), sum(len(v.split()) for v in out[l]['w'].values())) for l in out}, len(js.encode()))
