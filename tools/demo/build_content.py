#!/usr/bin/env python3
"""Builds hub/demo/demo-content.js from official-sample.json.

official-sample.json is a trimmed copy of the official AQA GCSE Biology,
Chemistry, Geography and Maths packs (made 7 Dec 2026 by a page script in
admin, signed in as Cary). The demo is public, so it shows only a taste of
the packs (Cary, 7 Dec: "are we giving too much content away?"):

- the 12 topics Sam has started (STARTED below): notes up to about 40 key
  points (whole groups) and 10 questions, so his history and tests make sense
- every other topic: its first group of notes (up to 12 points) and 4
  questions (multiple choice, true or false, written, match), enough that
  Learn, Cards and Quiz all work

The full packs (all notes, 30+ questions per topic) come with Plus.

To refresh: export again (any amount: this script trims), save over
official-sample.json, run  python3 tools/demo/build_content.py  and bump the
demo's cache (V). It also rewrites official-sample.json trimmed, so the
public repo only ever holds what the demo shows.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'official-sample.json')
OUT = os.path.join(HERE, '..', '..', 'hub', 'demo', 'demo-content.js')

STARTED = {
    'Biology': ['Cell biology', 'Organisation', 'Infection and response'],
    'Chemistry': ['Atomic structure and the periodic table', 'Bonding, structure and the properties of matter', 'Rates of reaction'],
    'Geography': ['The challenge of natural hazards', 'The living world', 'Urban issues and challenges'],
    'Maths': ['Number', 'Algebra: expressions and equations', 'Probability'],
}
TASTE_TYPES = ['mcq', 'tf', 'short', 'match', 'fill']


def notes_upto(kp, limit, whole_groups=True):
    out, n = [], 0
    for g in kp:
        if n >= limit:
            break
        pts = g.get('points', [])
        if not whole_groups:
            pts = pts[:limit - n]
        out.append({**g, 'points': pts})
        n += len(pts)
    return out


def taste_questions(qs, n=4):
    picked = []
    for ty in TASTE_TYPES:
        q = next((q for q in qs if q.get('type') == ty and q not in picked), None)
        if q:
            picked.append(q)
        if len(picked) >= n:
            break
    return picked


data = json.load(open(SRC, encoding='utf-8'))
slim, trimmed = {}, {}
for subject, topics in data.items():
    keep = STARTED.get(subject, [])
    slim[subject], trimmed[subject] = [], []
    for t in topics:
        kp, qs = t.get('keyPoints') or t.get('kp') or [], t.get('qs', [])
        if t['name'] in keep:
            kp, qs = notes_upto(kp, 40), qs[:10]
        else:
            kp, qs = notes_upto(kp[:1], 12, whole_groups=False), taste_questions(qs)
        slim[subject].append({'name': t['name'], 'total': t.get('total', 0), 'kp': kp, 'qs': qs})
        trimmed[subject].append({'name': t['name'], 'order': t.get('order', 0), 'total': t.get('total', 0), 'keyPoints': kp, 'qs': qs})

json.dump(trimmed, open(SRC, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
body = json.dumps(slim, ensure_ascii=False, separators=(',', ':'))
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('/* LOBE LIMPET DEMO: a taste of the official AQA GCSE packs (Sam\'s 12 started topics: notes and 10\n'
            '   questions; the rest: a few notes and 4 questions). Made by tools/demo/build_content.py from\n'
            '   tools/demo/official-sample.json. Don\'t edit by hand. demo-data.js puts it in Sam\'s pack. */\n'
            'window.__DEMO_CONTENT=' + body + ';\n')
pts = sum(sum(len(g['points']) for g in t['kp']) for s in slim.values() for t in s)
qs = sum(len(t['qs']) for s in slim.values() for t in s)
print('wrote', OUT, len(body) // 1024, 'KB,', pts, 'notes,', qs, 'questions')
