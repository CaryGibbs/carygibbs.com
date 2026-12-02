"""Builds hub/demo/weekly-email.js: the real Sunday parent email code, copied
from workers/ai-proxy.js, so the demo's sample email always looks like the
real one. Run after changing the weekly email in the Worker:
    python3 tools/demo/build_email.py
Fails loudly if the Worker code it copies has moved or been renamed."""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, 'workers/ai-proxy.js'), encoding='utf-8').read().split('\n')

def line_of(pattern):
    for i, l in enumerate(src):
        if re.match(pattern, l): return i
    sys.exit(f'Not found in ai-proxy.js: {pattern}')

def one(name):   # a one-line const
    return src[line_of(rf'^const {name}\b')]

# The weekly email block: from WEEKLY_CRON to the end of weeklyEmail()
a = line_of(r'^const WEEKLY_CRON\b')
b = line_of(r'^async function weeklyEmail\(')
end = next(i for i in range(b + 1, len(src)) if src[i] == '}')
block = src[a:end + 1]
# Leave out the parts that read the real database (the demo works these out itself)
def drop(lines, start_pat):
    s = next((i for i, l in enumerate(lines) if re.match(start_pat, l)), None)
    if s is None: sys.exit(f'Not found in the weekly block: {start_pat}')
    e = next(i for i in range(s + 1, len(lines)) if lines[i] == '}')
    return lines[:s] + lines[e + 1:]
for pat in [r'^async function usersForWeekly\(', r'^async function loadWeeklyDefaults\(', r'^async function addCoverageGaps\(']:
    block = drop(block, pat)

out = ['// ============================================================',
       '// LOBE LIMPET DEMO: the Sunday parent email, made in the browser.',
       '// BUILT FILE: copied from workers/ai-proxy.js by tools/demo/build_email.py.',
       '// Don\'t edit here: change the Worker, then run the script again.',
       '// ============================================================',
       one('londonDay'), one('rolesOf'), one('EMAIL_FROM_DEFAULT'), one('EMAIL_REPLY_TO'), one('LOGO_URL'), one('escH'), one('firstName'),
       *block,
       '',
       'export { studentWeek, weeklyEmail };']
dst = os.path.join(ROOT, 'hub/demo/weekly-email.js')
open(dst, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('wrote', dst, len(out), 'lines')
