// Past papers: what keeps coming back, and sitting a paper with or without a clock.
import { h, fill, icon, store, number, plural, plain, turn, rtl, go, $ } from './util.js';
import { confirmBox, segmented, toast } from './ui.js';
import { course, exams, originals, ordered, questionOf, topicOf, askedIn, marksOf, round } from './data.js';
import { mount } from './question.js';
import { ai, askPlain } from './ai.js';
import { fromAIInto } from './practice.js';
import { desk, inked, picture } from './desk.js';
import { enter, grow } from './motion.js';

export function papers(root, [id, mode, extra]) {
  const e = exams.find(x => x.id === id), real = id === 'originals' && originals.find(o => o.id === mode);
  if (real) return desk(root, real);
  if (e && mode === 'timed') return sit(root, e);
  if (e && mode === 'like') return similar(root, e, +extra || 0);
  if (e) return study(root, e);
  if (!exams.length && !originals.length) { root.append(h('h1', 'Past papers'), h('div.empty', h('p', 'No past papers were available for this course. Use Practice instead.'), h('a.btn', { href: '#/practice' }, 'Practise questions'))); return; }
  // two lists: the papers as questions, and the real ones to write on. With only one of them there is nothing to choose
  const body = h('div.papers-body'), both = exams.length && originals.length, known = v => (originals.length && (v === 'originals' || !exams.length) ? 'originals' : 'questions'); let now = known(id);
  const tabs = both ? segmented({ label: 'Kind of paper', value: now, options: [{ value: 'questions', label: 'Questions' }, { value: 'originals', label: 'Real papers' }], onchange: v => go(v === 'originals' ? 'papers/originals' : 'papers') }) : null;
  const paint = () => { body.replaceChildren(); (now === 'originals' ? realPapers : typedPapers)(body); };
  root.append(h('h1', 'Past papers'), tabs || '', body); paint();
  return { title: 'Past papers', update([to, deeper]) { if (deeper || (to && to !== 'originals')) return false; to = known(to); if (to === now) return true; now = to; tabs.set(to); paint(); for (const el of body.children) enter(el, { x: to === 'originals' ? 20 : -20 }); return true; } };
}

const realOf = e => originals.find(o => o.paper === e.id), writeOn = o => h('a.btn.ghost', { href: `#/papers/originals/${o.id}` }, icon('pen', 18), 'Write on the real paper');
function typedPapers(root) {
  const best = store.get('papers', {});
  root.append(h('p.lead', course.similarity === 'high' ? 'Exams in this course repeat a lot. Sit each paper once with a clock, then go over what you missed.' : 'Use these for the style and level of the questions.'),
    h('div.paper-list', [...exams].reverse().map(e => h('section.paper', h('div', h('h2', h('bdi', e.title)), h('p.muted', `${plural(e.total, 'mark')}, ${plural(e.sections.reduce((n, s) => n + s.items.length, 0), 'question')}${e.minutes ? `, ${e.minutes} minutes` : ''}`), best[e.id] ? h('p', 'Your last try: ', h('b', `${number(best[e.id].score)} of ${number(e.total)}`)) : null),
      h('div.row', h('a.btn', { href: `#/papers/${e.id}/timed` }, timedLabel(e, 'Sit it with a clock')), h('a.btn.ghost', { href: `#/papers/${e.id}` }, 'Go through it with answers'), realOf(e) ? writeOn(realOf(e)) : null)))));
  const rows = ordered.filter(t => askedIn.get(t.id).length).sort((a, b) => askedIn.get(b.id).length - askedIn.get(a.id).length || marksOf.get(b.id) - marksOf.get(a.id));
  root.append(h('section', h('h2', 'What was asked'), h('p.muted', 'Marks for each topic on each paper. Topics that came up on more papers are first.'), h('div.tablewrap', turn(h('table.heat', h('thead', h('tr', h('th', 'Topic'), course.papers.map(p => h('th.n', h('bdi', p.label))))), h('tbody', rows.map(t => h('tr', h('td', h('a', { href: '#/learn/' + t.id }, t.title)), course.papers.map(p => { const a = askedIn.get(t.id).find(x => x.paper === p.id); return h('td.n', { 'data-label': p.label }, a ? h('mark', { title: a.where.join(', ') }, number(a.marks)) : h('span.muted', '0')); }))))), ...rows.map(t => t.title)))));
}
/** The papers as they were printed. Each one opens on the desk (desk.js), where the student writes on it. */
function realPapers(root) {
  root.append(h('p.lead', 'The papers as they looked in the exam. Write on them with a pen, a finger, the mouse or the keyboard. Your writing stays in this browser.'),
    h('div.paper-list', originals.map(o => { const written = inked(o.id), open = `#/papers/originals/${o.id}`; return h('section.paper.real', h('a.cover-page', { href: open, tabindex: '-1', 'aria-hidden': 'true' }, h('img', { src: picture(o.pages[0]), width: o.pages[0].size[0], height: o.pages[0].size[1], alt: '', loading: 'lazy', decoding: 'async' })),
      h('div', h('h2', h('bdi', o.title)), h('p.muted', [plural(o.pages.length, 'page'), written ? `you wrote on ${written}` : ''].filter(Boolean).join(', ')), o.note ? h('p.real-note', { html: o.note, dir: rtl(o.note) }) : null, h('div.row', h('a.btn', { href: open }, icon('pen', 18), written ? 'Go on writing' : 'Write on it')))); })));
}

function sections(e, make, again = ai.on) {
  let n = 0;
  return e.sections.map((s, i) => turn(h('section.paper-part', h('div.section-head', h('h2', s.title), h('span.muted', plural(s.marks, 'mark'))), s.intro ? h('div.prose', { html: s.intro }) : null, s.items.map(id => make(questionOf.get(id), ++n)),
    again ? h('a.link.like', { href: `#/papers/${e.id}/like/${i + 1}` }, icon('spark', 16), 'Write me a new version of this section') : null), s.title, s.intro, ...s.items.map(id => questionOf.get(id).q)));
}
const back = () => h('a.link.back', { href: '#/papers' }, icon('back', 18), 'All past papers');

function study(root, e) {
  root.append(back(), h('h1', h('bdi', e.title)), e.note ? turn(h('div.note', { html: e.note }), e.note) : '', h('div.row', h('a.btn.ghost', { href: `#/papers/${e.id}/timed` }, timedLabel(e, 'Sit it with a clock instead')), realOf(e) ? writeOn(realOf(e)) : null), ...sections(e, (q, n) => mount(q, { n }).el));
  return { title: e.title };
}

function similar(root, e, i) {
  const s = e.sections[i - 1] || e.sections[0], stage = h('div'); let view = {};
  root.append(h('a.link.back', { href: '#/papers/' + e.id }, icon('back', 18), h('bdi', e.title)), h('h1', 'A new version'), h('p.lead', 'Same style as ', h('bdi', s.title), ', with new questions.'), stage);
  const run = () => fromAIInto(stage, { count: Math.min(8, Math.max(2, s.items.length)), topics: [...new Set(s.items.map(id => questionOf.get(id).topic))], like: s.items.map(id => { const q = questionOf.get(id); return `(${q.type}) ${plain(q.q)}`; }).join('\n') }, v => { view = v; }, run);
  if (ai.on) run(); else stage.append(h('p.empty', 'The AI helper is off on this site.'));
  return { title: 'New version', key: x => view.key?.(x), context: () => view.context?.() };
}

/* ---------- with a clock ----------
   A paper that was started is not lost. While the site is open, the page itself stays in memory, also after it is marked. The start and the
   answers are kept in this browser too, so a reload or a phone that closes the tab leads back to the same paper. Only photos are gone then. */
const sittings = new Map();
const left = (e, started) => (e.minutes || 120) * 60 - Math.floor((Date.now() - started) / 1000);
const keep = (e, value) => { const { [e.id]: old, ...others } = store.get('sitting', {}); store.set('sitting', value ? { ...others, [e.id]: value } : others); };
/** The paper as it was left, when there is something to go on with. */
const kept = e => { const s = store.get('sitting', {})[e.id]; return s?.started && s.answers && (left(e, s.started) > 0 || Object.keys(s.answers).length) ? s : null; };
const timedLabel = (e, first) => ({ open: 'Go on with your paper', over: 'See your marked paper' }[sittings.get(e.id)?.state() || (kept(e) ? 'open' : '')] || first);

function sit(root, e) {
  if (!sittings.has(e.id)) sittings.set(e.id, sitting(e));
  const s = sittings.get(e.id);
  root.append(back(), h('h1', h('bdi', e.title)), s.stage); s.resume();
  return { title: e.title, leave: s.pause };
}

function sitting(e) {
  const clock = h('b.clock', { role: 'timer' }), count = h('span'), stage = h('div'), head = h('div.result', { tabindex: '-1' });
  let started = 0, timer = 0, runs = [], paper = [], saved = '', over = false, used = 0, written = [], marking = false;
  const unload = ev => ev.preventDefault();

  function tick() {
    const s = left(e, started), size = Math.abs(s), answers = {};
    clock.textContent = `${s < 0 ? '+' : ''}${Math.floor(size / 60)}:${String(size % 60).padStart(2, '0')}`; clock.classList.toggle('late', s < 0);
    count.textContent = `${runs.filter(r => r.answered()).length} of ${runs.length} answered`;
    for (const r of runs) { const v = r.save(); if (v !== null) answers[r.q.id] = v; }
    const now = JSON.stringify(answers); if (now !== saved) { saved = now; keep(e, { started, answers }); }
  }
  function run() { tick(); timer = setInterval(tick, 1000); addEventListener('beforeunload', unload); document.addEventListener('visibilitychange', tick); }
  function stop() { clearInterval(timer); timer = 0; removeEventListener('beforeunload', unload); document.removeEventListener('visibilitychange', tick); }

  /** Before the clock starts. When the time ran out while the student was away, they choose what to do. */
  function intro(old) {
    fill(stage, e.note ? turn(h('div.note', { html: e.note }), e.note) : null, h('p.lead', `${plural(e.total, 'mark')} in ${e.minutes || 120} minutes. Nothing is marked until you hand it in. The clock keeps counting if you run over.`),
      old ? h('div.result', h('p', 'The time for this paper ran out while you were away. Your answers are still here.'), h('div.row', h('button.btn', { onclick: () => begin(old) }, 'Go on with it'), h('button.btn.ghost', { onclick: () => begin() }, 'Start again')))
        : h('button.btn.big', { onclick: () => begin() }, 'Start the clock'));
  }
  function begin(old) {
    if (!old || !runs.length) {
      started = old?.started || Date.now(); saved = ''; runs = [];
      const parts = sections(e, (q, n) => {
        const r = mount(q, { n, mode: 'exam' }), answer = old?.answers[q.id]; runs.push(r);
        if (answer !== undefined) try { r.load(answer); } catch { /* the question has changed since */ }
        return r.el;
      }, false);
      paper = [h('div.exam-bar', clock, count, h('button.btn', { onclick: hand }, 'Hand it in')), ...parts, h('button.btn.big', { onclick: hand }, 'Hand it in')];
    }
    stage.replaceChildren(...paper); for (const el of paper) enter(el, { y: 8 });
    run();
  }

  async function hand() {
    const empty = runs.filter(r => !r.answered()).length;
    if (empty && !await confirmBox('Hand it in now?', `${plural(empty, 'question is', 'questions are')} still empty.`, 'Hand it in')) return;
    const blank = runs.filter(r => !r.answered()); stop(); over = true; keep(e, null);
    used = Math.round((Date.now() - started) / 60000); runs.forEach(r => r.finish());
    written = runs.filter(r => r.q.type === 'short' && !blank.includes(r));
    for (const r of blank) if (r.q.type === 'short') { r.score = 0; $('.selfmark', r.el)?.replaceWith(h('p.muted.latin', 'Left empty: 0 marks.')); }
    stage.replaceChildren(head, ...paper.slice(1, -1));
    addEventListener('progress', total); total(); scrollTo(0, 0); enter(stage, { y: 8 }); head.focus({ preventScroll: true });
  }
  async function mark() { marking = true; total(); for (const r of written) if (r.score === null && !await r.gradeWithAI()) break; marking = false; total(); }
  function total() {
    const open = runs.filter(r => r.score === null), sum = round(runs.reduce((s, r) => s + (r.score || 0), 0));
    store.set('papers', { ...store.get('papers', {}), [e.id]: { score: sum, at: Date.now() } });
    const lost = {}; runs.forEach(r => { if (r.score !== null && r.score < r.marks) lost[r.q.topic] = (lost[r.q.topic] || 0) + r.marks - r.score; });
    const worst = Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 6);
    grow(head, () => fill(head, h('h2', `${number(sum)} of ${number(e.total)}`), h('p', `You used ${plural(used, 'minute')}.`, open.length ? ` ${plural(open.length, 'written answer')} still ${open.length === 1 ? 'needs' : 'need'} marking${ai.on ? '.' : ': compare with the model answers below.'}` : ''),
      open.length && ai.on ? h('button.btn', { onclick: mark, disabled: marking }, icon('spark', 18), marking ? 'Marking' : 'Mark my written answers') : null,
      worst.length ? [h('h3', 'Where the marks went'), h('ul.links', worst.map(([t, m]) => turn(h('li', h('span.links-icon', icon('learn', 18)), h('a', { href: '#/learn/' + t }, topicOf.get(t).title), h('span.lost', `-${number(round(m) || 0.5)}`)), topicOf.get(t).title)))] : null,
      h('div.row', ai.on && worst.length && !open.length ? h('button.btn.ghost', { onclick: () => askPlain(`I scored ${number(sum)} of ${e.total} on the ${e.title} paper. I lost marks on: ${worst.map(([t, m]) => `${topicOf.get(t).title} (-${number(m)})`).join(', ')}. Give me a short revision plan in order, with what to do for each.`) }, icon('spark', 18), 'Plan my revision from this') : null,
        marking ? null : h('button.btn.ghost', { onclick: again }, 'Sit it again'))));
  }
  function again() { removeEventListener('progress', total); started = 0; over = false; runs = []; intro(); scrollTo(0, 0); enter(stage, { y: 8 }); }

  return {
    stage, state: () => (over ? 'over' : started ? 'open' : ''),
    resume() {
      if (over) { addEventListener('progress', total); return total(); }
      if (started && left(e, started) > 0) return run();                    // everything is still on the stage
      const old = started ? { started } : kept(e);
      if (old && left(e, old.started) > 0) { begin(old); toast('Here is your paper again. The clock kept running.'); } else intro(old);
    },
    pause() { const on = !!timer; if (on) tick(); stop(); removeEventListener('progress', total); if (on) toast('Your paper is kept and its clock keeps running. Go back to it under Past papers.'); }
  };
}
