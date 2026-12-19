// ============================================================
// LOBE LIMPET: Today's plan (the top of a student's Today tab)
// One card with a short, ordered list of what to do today, each step with
// a rough time and a tick once it's done, and one Start button for the
// next step. Built only from what the app already knows:
//   1. Reviews due (srs.js)
//   2. A marked test's areas to work on, while in focus (focus.js)
//   3. A test coming up in the next 2 weeks: its next-up topic (topic-mastery.js)
//   4. The study plan's subject for today: its next-up topic
// Plus "Your subjects": one row per subject with a bar of how strong the
// student is across its topics, tapping through to that subject's Map.
// Nothing is saved. See claude/today-plan.md.
// ============================================================

import { topicMastery, routeOrder, nextUp, STATUS } from './topic-mastery.js?v=20261219f';
import { activeFocus, focusTopics } from './focus.js?v=20261219f';
import { practiseHref } from './paper-insights.js?v=20261219f';
import { deepDive, nextFixStep, fixTopics, boostedTodayList, perDay, stepHref } from './fix-tests.js?v=20261219f';
import { upcomingTests } from './tests.js?v=20261219f';
import { kindBadge } from './kinds.js?v=20261219f';

// Which of the five kinds of revision a step is (kinds.js)
export const stepKind = s => s.kind === 'review' ? 'review' : s.kind === 'test-focus' || (s.kind === 'fix-tests' && s.icon !== 'book-open') ? 'followup' : s.icon === 'book-open' ? 'learn' : 'quiz';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const londonDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const isToday = ms => ms && londonDay(new Date(ms)) === londonDay();
const url = (page, params) => `${page}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''))}`;
const names = (list, n = 2) => list.slice(0, n).map(t => t.name).join(' and ') + (list.length > n ? ` and ${list.length - n} more` : '');

// Sessions today: [{ subjectId, topicId, tids, topic }]
const todaysSessions = profile => (profile?.sessions || []).filter(s => s && isToday(s.date));
const quizzedToday = (profile, subjectId, topicIds = null) => todaysSessions(profile).some(s => s.subjectId === subjectId && s.topic !== 'Review today'
  && (!topicIds || topicIds.includes(s.topicId) || (Array.isArray(s.tids) && s.tids.some(t => topicIds.includes(t)))));
const reviewedToday = profile => todaysSessions(profile).some(s => s.topic === 'Review today' || /^Review/.test(s.topic || ''));

// For one subject: its topics' mastery and the topic to do next
// sub: { id, name, packId }, topics: topic docs (Plus-locked already removed)
export function subjectPicture(profile, sub, topics) {
  const usable = topics.filter(t => !t.cardSet || (t.keyPoints || []).length);
  const m = topicMastery(profile, sub.id, sub.packId, usable);
  const ordered = routeOrder(usable);
  const counts = { strong: 0, getting: 0, focus: 0, never: 0 };
  usable.forEach(t => counts[m[t.id]?.status || 'never']++);
  // Only suggest topics with something in them: notes, or quizzed before (empty topics in a pack wait)
  const ready = ordered.filter(t => (t.keyPoints || []).length || m[t.id]?.answered || m[t.id]?.last);
  return { sub, topics: usable, mastery: m, ordered, ready, counts, next: nextUp(ready, m) };
}

// A step for one topic: learn it first if it hasn't been started, else quiz it
function topicStep(pic, t, { why, kind }) {
  const m = pic.mastery[t.id] || { status: 'never', label: 'Not started' };
  const base = { groupId: pic.sub.packId, subjectId: pic.sub.id, subjectName: pic.sub.name };
  const learn = m.status === 'never' && (t.keyPoints || []).length;
  return {
    kind, subjectId: pic.sub.id, topicIds: [t.id],
    icon: learn ? 'book-open' : 'zap',
    title: learn ? `Learn ${t.name}` : `Quiz ${t.name}`,
    sub: [pic.sub.name, why].filter(Boolean).join(' · '),
    status: m.status,
    mins: learn ? 10 : 8,
    href: learn ? url('mindmap.html', { ...base, scope: t.id, view: 'outline' }) : url('quiz.html', { ...base, topicId: t.id, topicName: t.name }),
    alt: learn ? { label: 'Quiz instead', href: url('quiz.html', { ...base, topicId: t.id, topicName: t.name }) }
      : (t.keyPoints || []).length ? { label: 'Notes first', href: url('mindmap.html', { ...base, scope: t.id, view: 'outline' }) } : null,
  };
}

/* Build today's steps.
   opts: { profile, pictures: { 'pack/subject': subjectPicture }, due: reviews due now,
           reviewSize, reviewHref, reviewAlt: { label, href } (e.g. review by topic),
           planFocus: [{ s }] from the study plan } */
export function todaySteps({ profile, pictures = {}, due = 0, reviewSize = 15, reviewHref = '', reviewAlt = null, planFocus = [] }) {
  const steps = [];
  const usedTopics = new Set();
  const pic = (packId, subjectId) => pictures[`${packId}/${subjectId}`] || Object.values(pictures).find(p => p.sub.id === subjectId) || null;

  // 1. Reviews
  if (due) {
    const n = Math.min(due, reviewSize);
    steps.push({ kind: 'review', icon: 'repeat', title: `Review ${n} question${n === 1 ? '' : 's'}`, sub: 'Things you\'ve met before, back at just the right time', mins: Math.max(3, Math.round(n * 0.4)), href: reviewHref, done: false, ...(reviewAlt ? { alt: reviewAlt } : {}) });
  } else if (reviewedToday(profile)) {
    steps.push({ kind: 'review', icon: 'repeat', title: 'Reviews', sub: 'All caught up', mins: 0, href: '', done: true });
  }

  // 2. Boost weaker areas (fix-tests.js): during a boost, the next steps on its route,
  //    as many topics a day as the boost says (1 to 3). Otherwise a marked test's areas to work on (while in focus)
  const fix = deepDive(profile) ? nextFixStep(profile) : null;
  if (fix) {
    fixTopics(profile).forEach(t => usedTopics.add(t.id));
    const n = perDay(profile);
    const did = boostedTodayList(profile);
    const day = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    const skip = new Set(did.map(t => t.key));
    // Done today first (one step each, up to the day's number), then the next topics to do
    const after = did.length >= n ? nextFixStep(profile, Date.now(), { skip }) : null;
    did.slice(0, n).forEach((t, i) => {
      steps.push({ kind: 'fix-tests', icon: 'target', title: `${t.subject ? t.subject + ': ' : ''}${t.name} boosted today`,
        sub: t.fixed ? 'Boosted: 70% or more on the check back' : t.next === 'check' && t.checkFrom > Date.now() ? `Check back from ${day(t.checkFrom)}` : `Its next step: ${(t.next === 'check' ? 'check back' : t.next === 'notes' ? 'read the notes' : t.next === 'cards' ? 'go through the cards' : 'take the quiz')}`,
        done: true, mins: 8, href: stepHref(t, t.next || 'again'),
        ...(after && i === n - 1 ? { alt: { label: 'Boost another', href: after.href, keep: true, fx: { step: after.step, key: after.t.key } } } : {}) });
    });
    const first = steps.length;
    for (let i = did.length; i < n; i++) {
      const nx = nextFixStep(profile, Date.now(), { skip });
      if (!nx) {
        // Nothing more to boost today (only check backs that aren't due yet)
        if (i === 0) steps.push({ kind: 'fix-tests', icon: 'target', title: `Check back on ${fix.t.name}`, sub: `Ready ${day(fix.readyOn)}: nothing to boost today`, done: true, mins: 0, href: '' });
        break;
      }
      skip.add(nx.t.key);
      const t = nx.t;
      const alt = nx.step === 'notes' ? { label: 'Quiz instead', href: stepHref(t, 'quiz'), keep: true }
        : nx.step === 'cards' ? { label: 'Notes', href: stepHref(t, 'notes'), keep: true, fx: { step: 'notes', key: t.key } }
        : { label: 'Notes first', href: stepHref(t, 'notes'), keep: true, fx: { step: 'notes', key: t.key } };
      steps.push({ kind: 'fix-tests', icon: nx.step === 'notes' || nx.step === 'cards' ? 'book-open' : 'target', title: nx.title,
        sub: nx.sub, boostNo: i + 1, done: false,
        mins: nx.step === 'cards' ? 6 : 8, href: nx.href, fixStep: nx.step, fixKey: t.key, alt });
    }
    // "Boost 1 of 3 today": the number is the day's (or, for all of them, what was found)
    const total = Math.min(n, did.length + steps.slice(first).length);
    if (total > 1) steps.slice(first).forEach(st => { st.sub = st.sub.replace('Boost weaker areas', `Boost ${st.boostNo} of ${total} today`); });
  }
  const ins = fix ? null : activeFocus(profile).find(x => practiseHref(x));
  if (ins) {
    const list = focusTopics(ins);
    list.forEach(t => usedTopics.add(t.id));
    steps.push({ kind: 'test-focus', icon: 'target', title: list.length === 1 ? `Practise ${list[0].name}` : `Practise your ${list.length} test topics to work on`,
      sub: [ins.subject, list.length > 1 ? names(list) : '', `from ${ins.exam || 'your test'}`].filter(Boolean).join(' · '),
      mins: 8, href: practiseHref(ins), done: quizzedToday(profile, ins.subjectId, list.map(t => t.id)) });
  }

  // 3. A test coming up in the next 2 weeks: its topic to do next
  const test = upcomingTests(profile, 14)[0];
  if (test) {
    const p = pic(test.subjectPackId, test.subjectId);
    if (p) {
      const inTest = p.ready.filter(t => test.topicIds.includes(t.id) && !usedTopics.has(t.id));
      const t = nextUp(inTest, p.mastery);
      const days = Math.round((new Date(test.start + 'T12:00:00') - new Date(londonDay() + 'T12:00:00')) / 86400000);
      if (t && p.mastery[t.id]?.status !== 'strong') {
        usedTopics.add(t.id);
        const st = topicStep(p, t, { kind: 'test', why: `${test.name || 'Test'} ${days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}` });
        st.done = quizzedToday(profile, p.sub.id, [t.id]);
        steps.push(st);
      }
    }
  }

  // 4. The study plan's subject today: its next-up topic
  const f = planFocus.find(x => x?.s && !steps.some(st => st.subjectId === x.s.id && st.kind !== 'review'));
  if (f) {
    const p = pic(f.s.packId, f.s.id);
    const t = p ? nextUp(p.ready.filter(x => !usedTopics.has(x.id)), p.mastery) : null;
    if (t) {
      const mt = p.mastery[t.id] || {};
      const why = mt.status === 'never' ? 'next in your plan' : mt.status === 'strong' ? `a quick refresher${mt.last ? ` · ${mt.lastText.toLowerCase()}` : ''}` : `next up · ${mt.label.toLowerCase()}`;
      const st = topicStep(p, t, { kind: 'plan', why });
      st.done = quizzedToday(profile, p.sub.id, [t.id]);
      steps.push(st);
    } else if (f.s) {
      // A subject with no topics we can read: the whole-subject quiz, as before
      const base = { groupId: f.s.packId, subjectId: f.s.id, subjectName: f.s.name };
      steps.push({ kind: 'plan', icon: f.s.learnOnly ? 'book-open' : 'zap', title: `${f.s.learnOnly ? 'Learn' : 'Quiz on'} ${f.s.name}`, sub: 'Today\'s subject in your plan',
        mins: 10, href: f.s.learnOnly ? url('mindmap.html', base) : url('quiz.html', base), done: quizzedToday(profile, f.s.id) });
    }
  }
  // Reviews, the day's boosts, then the usual plan (a test topic and today's subject)
  const boosts = steps.filter(x => x.kind === 'fix-tests').length;
  return steps.slice(0, Math.max(4, 3 + boosts));
}

/* The card. head: the goal ring and chips (HTML from the hub), steps from todaySteps. */
export function todayPlanHtml({ steps, head = '', tail = '', allDoneText = '', goalDone = false }) {
  const next = steps.find(s => !s.done);
  const left = steps.filter(s => !s.done).reduce((a, s) => a + (s.mins || 0), 0);
  const rows = steps.map((s, i) => {
    const col = s.status ? STATUS[s.status]?.colour : '';
    return `<li class="tp-step${s.done ? ' done' : ''}${s === next ? ' next' : ''}${s.kind === 'fix-tests' ? ' tp-fix' : ''}">
      <span class="tp-tick" aria-hidden="true">${s.done ? '<i data-icon="check"></i>' : i + 1}</span>
      <a class="tp-main" href="${esc(s.href || '#')}"${s.href ? '' : ' aria-disabled="true"'}${s.fixStep ? ` data-fx-step="${esc(s.fixStep)}" data-fx-key="${esc(s.fixKey)}"` : ''}>
        <span class="tp-title">${kindBadge(stepKind(s), { small: true })} ${esc(s.title)}${s.done ? '<span class="sr-only"> (done)</span>' : ''}</span>
        <span class="tp-sub">${col ? `<span class="tp-dot" style="background:${col}"></span>` : ''}${esc(s.sub)}${s.mins && !s.done ? ` · ~${s.mins} min` : ''}</span>
      </a>
      ${s.alt && (!s.done || (s.kind === 'fix-tests' && s.alt.keep)) ? `<a class="tp-alt${s.alt.keep ? ' keep' : ''}" href="${esc(s.alt.href)}"${s.alt.fx ? ` data-fx-step="${esc(s.alt.fx.step)}" data-fx-key="${esc(s.alt.fx.key)}"` : ''}>${esc(s.alt.label)}</a>` : ''}
    </li>`;
  }).join('');
  const start = next
    ? `<a class="btn btn-primary tp-start" href="${esc(next.href)}"${next.fixStep ? ` data-fx-step="${esc(next.fixStep)}" data-fx-key="${esc(next.fixKey)}"` : ''}><i data-icon="play"></i> ${goalDone ? `Extra: step ${steps.indexOf(next) + 1}` : `${steps.some(s => s.done) ? 'Carry on' : 'Start'}${steps.filter(s => !s.done).length > 1 ? ` with step ${steps.indexOf(next) + 1}` : ''}`}</a>
       ${left ? `<span class="tp-left">${goalDone ? `Today's goal is done, so the rest is extra · about ${left} min` : `About ${left} min${steps.filter(s => !s.done).length > 1 ? ' for the lot' : ''}`}</span>` : ''}`
    : `<div class="tp-done">${esc(allDoneText || 'All done for today. Anything more is a bonus!')}</div>`;
  return `<div class="today-plan">
    ${head}
    ${steps.length ? `<ol class="tp-steps">${rows}</ol>` : ''}
    <div class="tp-foot">${start}</div>
    ${tail}
  </div>`;
}

/* "Your subjects": a row per subject, its bar, and its next-up topic. Tapping opens its Map. */
export function subjectsStripHtml(pictures) {
  const list = Object.values(pictures).filter(p => p.topics.length);
  if (!list.length) return '';
  const order = ['strong', 'getting', 'focus', 'never'];
  return `<div class="subj-strip">
    <div class="ss-head"><span>Your subjects</span><span class="ss-key">${order.map(k => `<span><i class="tp-dot" style="background:${STATUS[k].colour}"></i>${STATUS[k].label}</span>`).join('')}</span></div>
    ${list.map(p => {
      const n = p.topics.length;
      const bar = order.map(k => p.counts[k] ? `<span style="flex:${p.counts[k]};background:${STATUS[k].colour}" title="${p.counts[k]} ${STATUS[k].label.toLowerCase()}"></span>` : '').join('');
      const nx = p.next && p.mastery[p.next.id]?.status !== 'strong' ? `Next up: ${p.next.name}` : p.counts.strong === n ? 'Every topic strong' : '';
      const href = url('mindmap.html', { groupId: p.sub.packId, subjectId: p.sub.id, subjectName: p.sub.name });
      return `<a class="ss-row" href="${esc(href)}" title="Open the ${esc(p.sub.name)} map">
        <span class="ss-name">${esc(p.sub.emoji || '📚')} ${esc(p.sub.name)}${p.sub.packTag ? `<small>${esc(p.sub.packTag)}</small>` : ''}</span>
        <span class="ss-bar" aria-label="${order.filter(k => p.counts[k]).map(k => `${p.counts[k]} ${STATUS[k].label.toLowerCase()}`).join(', ')}">${bar}</span>
        <span class="ss-next">${esc(nx)}</span>
        <i data-icon="chevron-right" class="ss-go"></i>
      </a>`; }).join('')}
  </div>`;
}

export const TODAY_CSS = `
.today-plan { background: var(--color-surface); border: 2px solid var(--color-text); border-radius: var(--radius-card, 16px); padding: 16px 18px; margin-bottom: var(--space-lg, 24px); }
.today-plan .plan-top { margin-bottom: 10px; }
.tp-steps { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.tp-step { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 12px; background: var(--color-surface-2); }
.tp-step.next { outline: 2px solid var(--color-primary); }
.tp-step.done { opacity: 0.6; }
.tp-step.done .tp-title { text-decoration: line-through; }
.tp-step.done.tp-fix { opacity: 0.85; }
.tp-step.done.tp-fix .tp-title { text-decoration: none; }
.tp-tick { flex: 0 0 auto; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--color-border); display: inline-flex; align-items: center; justify-content: center; font-family: var(--font-ui); font-weight: 800; font-size: 0.8rem; color: var(--color-text-muted); }
.tp-step.next .tp-tick { border-color: var(--color-primary); color: var(--color-primary); }
.tp-step.done .tp-tick { background: var(--color-success, #2e9e6a); border-color: var(--color-success, #2e9e6a); color: #fff; }
.tp-tick .icon { width: 14px; height: 14px; }
.tp-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-decoration: none; color: inherit; }
.tp-title { font-family: var(--font-ui); font-weight: 700; font-size: 0.95rem; display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.tp-title .icon { width: 15px; height: 15px; color: var(--color-text-muted); flex-shrink: 0; }
.tp-sub { font-size: 0.8rem; color: var(--color-text-muted); }
.tp-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
.tp-alt { flex: 0 0 auto; font-size: 0.78rem; color: var(--color-text-muted); white-space: nowrap; }
.tp-alt.keep { color: var(--color-primary); font-weight: 700; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--color-primary); text-decoration: none; background: var(--color-surface); }
.tp-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin-top: 12px; }
.tp-start { font-size: 0.95rem; padding: 10px 18px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tp-left { font-size: 0.8rem; color: var(--color-text-muted); }
.tp-done { font-family: var(--font-ui); font-weight: 700; color: var(--color-success, #2e9e6a); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.subj-strip { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-card, 16px); padding: 12px 14px; margin-bottom: var(--space-lg, 24px); }
.ss-head { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; margin: 0 4px 6px; font-family: var(--font-ui); font-weight: 800; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-muted); }
.ss-key { display: flex; flex-wrap: wrap; gap: 2px 10px; font-weight: 600; text-transform: none; letter-spacing: 0; font-size: 0.72rem; }
.ss-key span { display: inline-flex; align-items: center; }
.ss-row { display: grid; grid-template-columns: minmax(110px, 1.1fr) 1.4fr minmax(0, 1.3fr) 16px; align-items: center; gap: 12px; padding: 9px 6px; border-radius: 10px; text-decoration: none; color: inherit; }
.ss-row + .ss-row { border-top: 1px solid var(--color-border); }
.ss-row:hover { background: var(--color-surface-2); }
.ss-name { font-family: var(--font-ui); font-weight: 700; font-size: 0.92rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ss-name small { display: block; font-weight: 500; font-size: 0.72rem; color: var(--color-text-muted); }
.ss-bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; background: var(--color-border); gap: 2px; }
.ss-bar span { min-width: 6px; }
.ss-next { font-size: 0.8rem; color: var(--color-text-muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ss-go { width: 16px; height: 16px; color: var(--color-text-muted); }
@media (max-width: 600px) {
  .today-plan .plan-head { flex: 1; min-width: 0; }
  .today-plan .plan-count { display: flex; align-items: baseline; gap: 6px; width: 100%; text-align: left; background: var(--color-surface-2); border-radius: 10px; padding: 6px 12px; }
  .today-plan .plan-count b { display: inline; font-size: 1.3rem; }
  .ss-row { grid-template-columns: 1fr 16px; grid-template-areas: "name go" "bar go" "next go"; gap: 4px 10px; }
  .ss-name { grid-area: name; } .ss-bar { grid-area: bar; } .ss-next { grid-area: next; } .ss-go { grid-area: go; }
  .tp-step { flex-wrap: wrap; row-gap: 6px; }
  .tp-step .tp-main { flex: 1 1 calc(100% - 52px); }
  .tp-alt, .tp-alt.keep { display: inline-block; margin-left: 40px; }
}
`;
