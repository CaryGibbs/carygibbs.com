"""Renders real Lobe Limpet pages with invented demo data, for press screenshots.
Firebase is replaced by in-memory stand-ins; nothing touches the live database.
Usage: python3 shoot.py <scenario> [<scenario> ...]"""
import asyncio, json, os, sys, glob
from playwright.async_api import async_playwright

HUB = 'http://localhost:8766'
HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = open(f'{HERE}/demo.json').read()
# The in-app demo's stand-ins (hub/demo/stubs) are the newer ones; storage still uses ours
DEMO_STUBS = f'{HERE}/../../hub/demo/stubs'
STUB = {'firebase-firestore.js': open(f'{DEMO_STUBS}/firestore.js').read(),
        'firebase-auth.js': open(f'{DEMO_STUBS}/auth.js').read(),
        'firebase-app.js': open(f'{DEMO_STUBS}/app.js').read(),
        'firebase-storage.js': open(f'{HERE}/stubs/other.js').read()}
FONTS_CSS = open(f'{HERE}/fonts.css').read()
OUT = f'{HERE}/out'; os.makedirs(OUT, exist_ok=True)
# Plus marking (the quiz_marked shot gives Sam Plus): marks out of the question's 4, points got and missed, how to get full marks
MARK = {"score": 3, "outOf": 4,
        "feedback": "Good answer! You name two hazards Haiti faces and explain clearly how repeated disasters stop it recovering.",
        "covered": ["Haiti faces more than one hazard (earthquakes and hurricanes)", "Repeated disasters cause cumulative damage", "Recovery from one disaster is interrupted by the next"],
        "missed": ["Limited money and resources are spread across every hazard"],
        "toFull": "Add that Haiti's limited money and resources are stretched across every hazard, so it can't prepare well for any of them. That gets you 4/4."}

async def route(r):
    url = r.request.url
    if 'gstatic.com/firebasejs' in url:
        return await r.fulfill(status=200, content_type='application/javascript', body=STUB[url.split('/')[-1].split('?')[0]])
    if 'fonts.googleapis.com' in url:
        return await r.fulfill(status=200, content_type='text/css', body=FONTS_CSS)
    if 'fonts.gstatic.com/__local/' in url:
        name = url.split('/')[-1]
        path = glob.glob(f'{HERE}/fonts/node_modules/@fontsource/*/files/{name}')[0]
        return await r.fulfill(status=200, content_type='font/woff2', body=open(path, 'rb').read())
    if 'workers.dev' in url:
        body = r.request.post_data or ''
        if '"messages"' in body:
            return await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                body=json.dumps({'model': 'claude-haiku-5-5', 'stop_reason': 'end_turn', 'content': [{'type': 'text', 'text': json.dumps(MARK)}]}))
        return await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body='{"ok":true}')
    if 'dev-flag.js' in url:
        return await r.fulfill(status=200, content_type='application/javascript', body='')
    if url.startswith(HUB) or url.startswith('data:') or url.startswith('blob:'):
        return await r.continue_()
    return await r.fulfill(status=204, body='')

async def page_for(b, uid, w, h, mobile=False, more=''):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile)
    await ctx.add_init_script(f"window.__DEMO = {DEMO}; window.__DEMO_UID = {json.dumps(uid)};" + EXTRA + more +
                              "try{localStorage.setItem('ll_lobey','all');localStorage.setItem('ll_install_dismissed', String(Date.now()));['demo-sam','demo-mia','demo-jess'].forEach(function(u){localStorage.setItem('ll_ww_'+u,'1')});}catch(e){}")
    await ctx.route('**/*', route)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: print('  pageerror:', str(e)[:200]))
    return ctx, pg

async def settle(pg, ms=1800):
    await pg.wait_for_timeout(ms)
    await pg.evaluate("document.querySelectorAll('#toast-container > *, .toast').forEach(e => e.remove())")

SCEN = {}
def scenario(f): SCEN[f.__name__] = f; return f

# Looks by age (Dec 2026): two more invented students for the press shots.
# Mia (Year 6, SATs) is Alex's second child; Jess (Year 12, A level) is on her own.
EXTRA = r"""(function(){
  var D = window.__DEMO, now = Date.now(), ts = function(d){ return { __ts: now - d * 864e5 }; };
  function pack(id, name, level, subs) {
    D['content/' + id] = { name: name, visibility: 'private', ownerUid: 'demo-parent', level: level, createdAt: ts(30) };
    subs.forEach(function(s, i) {
      var sid = id + '-s' + i;
      D['content/' + id + '/subjects/' + sid] = { name: s[0], emoji: s[1], order: i, examBoard: s[2] || '', level: level, createdAt: ts(30) };
      s[3].forEach(function(t, j) {
        D['content/' + id + '/subjects/' + sid + '/topics/' + sid + '-t' + j] = { name: t, order: j, plusOnly: false, createdAt: ts(30),
          keyPoints: [{ group: 'Key ideas', points: [{ term: t, explanation: 'Key points for this topic.' }] }] };
      });
    });
  }
  pack('demo-y6', 'Year 6 SATs revision', 'Year 6', [
    ['Maths', '➗', '', ['Place value', 'Fractions', 'Multiplication and division', 'Measurement']],
    ['Reading', '📖', '', ['Retrieval', 'Inference', 'Vocabulary']],
    ['Grammar', '✏️', '', ['Word classes', 'Punctuation', 'Tenses']],
    ['Science', '🔬', '', ['Living things', 'Light', 'Electricity']]]);
  pack('demo-y12', 'Year 12 A level revision', 'A level', [
    ['Economics', '📈', 'AQA', ['Markets and market failure', 'Individuals, firms and markets', 'The national economy', 'The international economy']],
    ['Maths', '📐', 'Edexcel', ['Algebra and functions', 'Differentiation', 'Integration', 'Statistics']],
    ['History', '🏛️', 'OCR', ['Britain 1930 to 1997', 'The Cold War', 'Civil rights in the USA']]]);
  var base = function(o) { return Object.assign({ role: 'student', roles: ['student'], tier: 'free', createdAt: now - 2 * 864e5, sessions: [], xp: 0, emailConfirmed: true }, o); };
  D['users/demo-mia'] = base({ name: 'Mia Morgan', email: 'mia.morgan@example.com', accountNo: 'LL-DEMO3', schoolYear: 'Year 6', studyProfile: { level: 'Year 6', subjects: [] },
    groupIds: ['demo-y6'], groupId: 'demo-y6', packIds: ['demo-y6'], parentUid: 'demo-parent', guardianIds: ['demo-parent'] });
  D['users/demo-parent/children/demo-mia'] = { name: 'Mia Morgan', email: 'mia.morgan@example.com', groupIds: ['demo-y6'], createdAt: now - 2 * 864e5, sharedBy: 'demo-parent', sessions: [] };
  // A teacher (Ms Patel) with a Year 10 Biology class of invented students
  D['users/demo-teacher'] = { name: 'Ms Patel', email: 'r.patel@example.com', role: 'teacher', roles: ['teacher'], tier: 'plus', createdAt: now - 60 * 864e5,
    firstSteps: { hidden: true, doneAt: now - 30 * 864e5 } };
  D['content/demo-tbio'] = { name: 'Year 10 Biology (AQA)', visibility: 'private', ownerUid: 'demo-teacher', level: 'GCSE', createdAt: ts(50) };
  Object.keys(D).filter(function(k){ return k.indexOf('content/demo-y10/subjects/demo-bio-s') === 0; }).forEach(function(k){
    D[k.replace('content/demo-y10/', 'content/demo-tbio/')] = JSON.parse(JSON.stringify(D[k]));
  });
  var bioTopics = ['Cell biology', 'Organisation', 'Infection and response', 'Bioenergetics', 'Homeostasis and response', 'Inheritance, variation and evolution'];
  // [name, last active days ago, [latest % per topic, or null]]
  var kids = [
    ['Jordan Price', 16, [45, null, null, null, null, null]],
    ['Priya Kaur', 1, [48, 52, 72, 41, null, null]],
    ['Leo Marsh', 11, [64, 61, null, null, null, null]],
    ['Ava Thompson', 0, [88, 70, 66, 52, null, null]],
    ['Noah Bell', 2, [91, 84, 72, 55, 68, null]],
    ['Ella Reid', 0, [95, 90, 86, 74, 71, 66]],
    ['Zak Hussain', 3, [80, 76, 70, 48, 62, null]],
    ['Maya Shah', 1, [92, 88, 80, 58, 75, 70]]];
  D['users/demo-teacher/classes/c10'] = { name: '10B2 Biology', subject: 'Biology', joinCode: 'K7P2QX', joinMethod: 'code', packIds: ['demo-tbio'], createdAt: now - 50 * 864e5 };
  kids.forEach(function(k, i) {
    var id = 'demo-st' + i, ses = [];
    k[2].forEach(function(pct, t) { if (pct === null) return;
      ses.push({ date: now - (k[1] + (5 - t)) * 864e5, subject: 'Biology', topic: bioTopics[t], score: Math.round(pct / 10), total: 10, pct: pct, minutesSpent: 7, secondsSpent: 420, groupId: 'demo-tbio', subjectId: 'demo-bio-s', topicId: 'demo-bio-t' + t }); });
    if (ses.length) ses[ses.length - 1].date = now - k[1] * 864e5;
    D['users/' + id] = { name: k[0], email: 'student' + i + '@example.com', role: 'student', roles: ['student'], tier: 'free', createdAt: now - 45 * 864e5, schoolYear: 'Year 10',
      sessions: ses, classPacks: { c10: ['demo-tbio'] }, classes: { c10: true }, teacherIds: ['demo-teacher'], lastRevisionDate: now - k[1] * 864e5 };
    D['users/demo-teacher/classes/c10/students/' + id] = { name: k[0], email: 'student' + i + '@example.com', joinedAt: now - 45 * 864e5 };
  });
  D['users/demo-jess'] = base({ name: 'Jess Carter', email: 'jess.carter@example.com', accountNo: 'LL-DEMO4', schoolYear: 'Year 12', ageBand: '16+', studyProfile: { level: 'A level', subjects: [] },
    groupIds: ['demo-y12'], groupId: 'demo-y12', packIds: ['demo-y12'], selfPackIds: ['demo-y12'], guardianIds: ['demo-guardian'] });
})();"""

@scenario
async def parent_progress(b):
    # The Progress page (FB-129): Overview, then each tab
    ctx, pg = await page_for(b, 'demo-parent', 1280, 860)
    await pg.goto(f'{HUB}/parent.html#progress/demo-sam'); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/parent-progress.png')
    for tab in ['subjects', 'tests', 'activity', 'rewards', 'settings']:
        await pg.click(f'#pptab-{tab}'); await settle(pg, 900)
        await pg.screenshot(path=f'{OUT}/parent-progress-{tab}.png', full_page=True)
    await ctx.close()

@scenario
async def parent_home(b):
    ctx, pg = await page_for(b, 'demo-parent', 1280, 860)
    await pg.goto(f'{HUB}/parent.html'); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/parent-home.png'); await ctx.close()

@scenario
async def hub(b):
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 2500)
    await pg.evaluate("window.scrollTo(0, 0)"); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/student-hub.png'); await ctx.close()

@scenario
async def make_pack(b):
    # A student making their own pack: My packs with "What would you like to revise?" filled in
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/admin.html?mine=student&start=newpack'); await settle(pg, 2500)
    await pg.fill('#mr-subj', 'History')
    await pg.select_option('#mr-level', 'GCSE'); await pg.select_option('#mr-board', 'AQA')
    await pg.evaluate("document.activeElement && document.activeElement.blur()")
    await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/student-make-pack.png')
    await pg.click('[data-go="next"]'); await settle(pg, 900)
    await pg.screenshot(path=f'{OUT}/student-make-pack-how.png'); await ctx.close()

@scenario
async def quiz_written(b):
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    geo = 'demo-y10'
    await pg.goto(f'{HUB}/quiz.html?groupId={geo}&subjectId=demo-geo-s&topicId=demo-geo-t0&types=short'); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/quiz-start.png'); await ctx.close()

@scenario
async def quiz_marked(b):
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await ctx.add_init_script("window.__DEMO['users/demo-sam'].tier = 'plus';")   # examiner-style marking is Plus
    geo = 'demo-y10'
    await pg.goto(f'{HUB}/quiz.html?groupId={geo}&subjectId=demo-geo-s&topicId=demo-geo-t0'); await settle(pg, 2500)
    await pg.evaluate("['mcq','tf'].forEach(t => toggleType(t)); toggleType('short')"); await pg.wait_for_timeout(300)
    await pg.evaluate("startQuiz()"); await settle(pg, 1500)
    for _ in range(30):   # questions are shuffled: go again until the Haiti question comes first
        if 'Haiti' in (await pg.inner_text('#q-text')): break
        await pg.evaluate("toggleType && 0"); await pg.goto(pg.url); await settle(pg, 2000)
        await pg.evaluate("['mcq','tf'].forEach(t => toggleType(t)); toggleType('short')"); await pg.wait_for_timeout(300)
        await pg.evaluate("startQuiz()"); await settle(pg, 1200)
    await pg.fill('#short-input', "Haiti gets earthquakes and hurricanes, and each disaster damages buildings and roads before it has recovered from the last one, so it never fully rebuilds.")
    await pg.screenshot(path=f'{OUT}/quiz-written-typed.png')
    await pg.evaluate("submitAnswer()"); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/quiz-written-marked.png', full_page=True); await ctx.close()

@scenario
async def hub_more(b):
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/_hub_full.png', full_page=True)
    box = await pg.evaluate("(() => { const r = document.getElementById('review-wrap').getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; })()")
    from PIL import Image
    im = Image.open(f'{OUT}/_hub_full.png'); top = max(0, int((box[0] - 560) * 2)); im.crop((0, top, im.width, min(im.height, top + 932 * 2))).save(f'{OUT}/student-hub-review.png')
    await pg.evaluate("window.scrollTo(0,0); _openMyPlan()"); await settle(pg, 1500)
    await pg.screenshot(path=f'{OUT}/student-plan.png'); await ctx.close()

@scenario
async def learn(b):
    ctx, pg = await page_for(b, 'demo-sam', 1280, 900)
    geo = 'demo-y10'
    await pg.goto(f'{HUB}/mindmap.html?groupId={geo}&subjectId=demo-geo-s&topicId=demo-geo-t0&subjectName=Geography&topicName=The%20challenge%20of%20natural%20hazards'); await settle(pg, 3000)
    fit = await pg.query_selector('text=Fit')
    if fit: await fit.click(); await pg.wait_for_timeout(900)
    await pg.screenshot(path=f'{OUT}/learn-map.png'); await ctx.close()

@scenario
async def learn_map(b):
    # Subject Map (7 Dec 2026): Chemistry coloured by how Sam is doing, links in learning order, test switch
    ctx, pg = await page_for(b, 'demo-sam', 1280, 860)
    await pg.goto(f'{HUB}/mindmap.html?groupId=demo-y10&subjectId=demo-chem-s&subjectName=Chemistry'); await settle(pg, 3000)
    await pg.screenshot(path=f'{OUT}/learn-map.png')
    # Geography: colours from his marked test, then a topic's sheet open
    await pg.goto(f'{HUB}/mindmap.html?groupId=demo-y10&subjectId=demo-geo-s&subjectName=Geography'); await settle(pg, 3000)
    await pg.screenshot(path=f'{OUT}/learn-map-geo.png')
    n = await pg.evaluate("(window.__spider().nodes.find(n => n.pill && /living world/i.test(n.label)) || {})")
    if n.get('x') is not None:
        sp = await pg.evaluate("window.__spider()")
        box = await pg.evaluate("(() => { const r = document.getElementById('spider-canvas').getBoundingClientRect(); return [r.left, r.top]; })()")
        await pg.mouse.click(box[0] + sp['panX'] + n['x'] * sp['zoom'], box[1] + sp['panY'] + n['y'] * sp['zoom']); await settle(pg, 900)
        await pg.screenshot(path=f'{OUT}/learn-map-sheet.png')
    await ctx.close()

@scenario
async def today(b):
    # Today's plan and Your subjects (phone)
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 3000)
    await pg.evaluate("document.getElementById('plan-wrap').scrollIntoView({block:'start'}); window.scrollBy(0, -70)"); await pg.wait_for_timeout(500)
    await pg.screenshot(path=f'{OUT}/student-today.png'); await ctx.close()

@scenario
async def badge_video(b):
    import shutil
    ctx, pg = await page_for(b, 'demo-sam', 430, 760, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 2500)
    fdir = f'{OUT}/_frames'; shutil.rmtree(fdir, ignore_errors=True); os.makedirs(fdir)
    await pg.evaluate("import('./badge-pop.js?v=20261115f').then(m => { m.showBadgePops(['streak_14']); })")
    await pg.wait_for_selector('.bp-card'); await pg.wait_for_timeout(60)
    fps, secs = 25, 4.4
    for i in range(int(fps * secs)):
        t = i * 1000 / fps
        await pg.evaluate(f"document.getAnimations().forEach(a => {{ a.pause(); a.currentTime = {t}; }})")
        await pg.screenshot(path=f'{fdir}/f{i:04d}.png')
    await ctx.close()

@scenario
async def badge(b):
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 2500)
    await pg.evaluate("import('./badge-pop.js?v=20261115f').then(m => { m.showBadgePops(['streak_14']); })"); 
    await pg.wait_for_timeout(2600)
    await pg.screenshot(path=f'{OUT}/badge-pop.png')
    await ctx.close()

# The three student looks on a first visit (phone)
async def look_shot(b, uid, name, init=''):
    ctx, pg = await page_for(b, uid, 430, 932, mobile=True)
    if init: await ctx.add_init_script(init)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 3000)
    await pg.evaluate("window.scrollTo(0, 0)"); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/{name}.png')
    await pg.screenshot(path=f'{OUT}/_{name}-full.png', full_page=True)
    await ctx.close()

@scenario
async def look_play(b):
    await look_shot(b, 'demo-mia', 'student-look-playful', "try{localStorage.removeItem('ll_lobey')}catch(e){}")

@scenario
async def look_core(b):
    # Sam on his first visit: no history yet, default colours
    await look_shot(b, 'demo-sam', 'student-look-lively',
        "(function(){var u=window.__DEMO['users/demo-sam']; u.sessions=[]; u.study={}; u.srs={}; u.xp=0; delete u.theme; u.studyProfile={level:'GCSE',subjects:[]}; u.plan={exams:[{name:'Chemistry test', start:new Date(Date.now()+9*864e5).toISOString().slice(0,10)}]};})();")

@scenario
async def look_focus(b):
    await look_shot(b, 'demo-jess', 'student-look-focused', "try{localStorage.removeItem('ll_lobey')}catch(e){}")

@scenario
async def teacher_grid(b):
    ctx, pg = await page_for(b, 'demo-teacher', 1280, 860)
    await pg.goto(f'{HUB}/teacher-dashboard.html'); await settle(pg, 3000)
    await pg.screenshot(path=f'{OUT}/_teacher-home.png')
    await pg.evaluate("window._openProgress('c10')"); await settle(pg, 2500)
    await pg.screenshot(path=f'{OUT}/teacher-topic-grid.png'); await ctx.close()

@scenario
async def parent_extra(b):
    # Dec 2026: the Boost tab and the day-by-day plan on the student's page
    ctx, pg = await page_for(b, 'demo-parent', 1280, 860)
    await pg.goto(f'{HUB}/parent.html#progress/demo-sam'); await settle(pg, 2500)
    await pg.click('#pptab-boost'); await settle(pg, 900)
    await pg.screenshot(path=f'{OUT}/parent-boost.png')
    await pg.click('#pptab-activity'); await settle(pg, 900)
    loc = pg.locator(':is(button,a):visible', has_text='Day-by-day plan')
    if await loc.count(): await loc.first.click(); await settle(pg, 1200)
    await pg.screenshot(path=f'{OUT}/_plan-desktop.png')
    await ctx.close()
    ctx, pg = await page_for(b, 'demo-sam', 430, 932, mobile=True)
    await pg.goto(f'{HUB}/hub.html'); await settle(pg, 3000)
    loc = pg.locator(':is(button,a):visible', has_text='See my plan')
    if await loc.count(): await loc.first.click(); await settle(pg, 1200)
    await pg.screenshot(path=f'{OUT}/study-plan.png')
    await pg.goto(f'{HUB}/hub.html#subjects'); await settle(pg, 2500)
    await pg.evaluate("document.getElementById('tabbtn-subjects').click()"); await settle(pg, 900)
    await pg.evaluate("window.scrollTo(0,0)"); await pg.wait_for_timeout(300)
    await pg.screenshot(path=f'{OUT}/student-subjects.png')
    await ctx.close()

# Dec 2026: the Revision packs page (tabs, compact cards, ready-made packs folded by subject)
PACKS_MORE = """(function(){ var D = window.__DEMO, t = Date.now(), ts = function(d){ return { __ts: t - d * 864e5 }; };
  [['demo-x1','Year 9 (last year)',300],['demo-x2','Geography fieldwork',60],['demo-x3','Christmas maths practice',8]].forEach(function(p){
    D['content/' + p[0]] = { name: p[1], visibility: 'private', ownerUid: 'demo-parent', createdAt: ts(p[2]) }; });
  var off = { 'Year 6': [['SATs Maths',''],['SATs Reading',''],['SATs Grammar, Punctuation and Spelling','']],
    'KS3': [['Science',''],['Maths',''],['English','']],
    'GCSE': [['Biology','AQA'],['Biology','Edexcel'],['Biology','OCR'],['Chemistry','AQA'],['Chemistry','Edexcel'],['Physics','AQA'],['Combined Science','AQA'],['Maths','AQA'],['Maths','Edexcel'],['English Literature','AQA'],['English Language','AQA'],['History','AQA'],['History','Edexcel'],['Geography','AQA'],['French','AQA'],['Spanish','AQA'],['Computer Science','OCR'],['Business','AQA'],['Psychology','AQA']],
    'A level': [['Biology','OCR'],['Chemistry','OCR'],['Maths','Edexcel'],['Economics','AQA'],['Psychology','AQA']] };
  var n = 0; Object.keys(off).forEach(function(lv){ off[lv].forEach(function(x){
    var nm = (lv === 'Year 6' ? '' : lv + ' ') + x[0] + (x[1] ? ' (' + x[1] + ')' : '');
    D['content/demo-off' + (n++)] = { name: nm, visibility: 'official', level: lv, subject: x[0], examBoard: x[1], standard: true,
      description: 'Notes, cheat sheets and quiz questions for every topic', createdAt: ts(90) }; }); });
})();"""

@scenario
async def revision_packs(b):
    ctx, pg = await page_for(b, 'demo-parent', 1280, 860, more=PACKS_MORE)
    await pg.goto(f'{HUB}/admin.html?mine=parent'); await settle(pg, 3000)
    await pg.evaluate("document.querySelector('[data-mp-tab=mine]').click(); window.scrollTo(0,0)"); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/parent-revision-packs.png')
    await pg.evaluate("document.querySelector('.pack-card [data-pm-toggle]').click()"); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/_revision-packs-menu.png')
    await pg.keyboard.press('Escape')
    await pg.evaluate("document.querySelector('[data-mp-tab=official]').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("[...document.querySelectorAll('#official-copy summary')].find(s => /Biology/.test(s.textContent) && s.closest('[data-pp-group]').parentElement.textContent.includes('GCSE')).click()"); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f'{OUT}/parent-ready-made-packs.png')
    await ctx.close()

async def main(names):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        for n in names:
            print('scenario', n)
            await SCEN[n](b)
        await b.close()

if __name__ == '__main__':
    asyncio.run(main(sys.argv[1:] or list(SCEN)))
