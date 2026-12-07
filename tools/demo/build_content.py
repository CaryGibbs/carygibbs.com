#!/usr/bin/env python3
"""Builds hub/demo/demo-content.js from official-sample.json.

official-sample.json is a trimmed copy of the official AQA GCSE Biology,
Chemistry, Geography and Maths packs (made 7 Dec 2026 by a page script in
admin, signed in as Cary): for every topic, notes up to about 40 key points
(whole groups) and 10 of its questions (a mix of types). The demo shows these
so every topic of Sam's works; the full packs (all notes, 30+ questions per
topic) come with Plus.

To refresh: export again in the same shape, save over official-sample.json,
then run  python3 tools/demo/build_content.py  and bump the demo's cache (V).
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'official-sample.json')
OUT = os.path.join(HERE, '..', '..', 'hub', 'demo', 'demo-content.js')

data = json.load(open(SRC, encoding='utf-8'))
slim = {}
for subject, topics in data.items():
    slim[subject] = [{'name': t['name'], 'total': t.get('total', 0), 'kp': t['keyPoints'], 'qs': t['qs']} for t in topics]

body = json.dumps(slim, ensure_ascii=False, separators=(',', ':'))
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('/* LOBE LIMPET DEMO: notes and 10 questions per topic from the official AQA GCSE packs.\n'
            '   Made by tools/demo/build_content.py from tools/demo/official-sample.json. Don\'t edit by hand.\n'
            '   demo-data.js gives every topic of Sam\'s pack this content (his own questions first). */\n'
            'window.__DEMO_CONTENT=' + body + ';\n')
print('wrote', OUT, len(body) // 1024, 'KB', {k: len(v) for k, v in slim.items()})
