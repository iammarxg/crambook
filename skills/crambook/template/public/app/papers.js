// Past papers: what keeps coming back, and sitting a paper with or without a clock.
import { h, fill, icon, store, number, plural, plain, go, $, $$ } from './util.js';
import { confirmBox, toast, segmented } from './ui.js';
import { course, exams, ordered, questionOf, topicOf, askedIn, marksOf, round, paperOf } from './data.js';
import { mount } from './question.js';
import { ai, askPlain } from './ai.js';
import { fromAIInto } from './practice.js';
import { enter, grow } from './motion.js';

export function papers(root, [id, mode, extra]) {
  const e = exams.find(x => x.id === id);
  if (e && mode === 'timed') return sit(root, e);
  if (e && mode === 'like') return similar(root, e, +extra || 0);
  if (e) return study(root, e);
  if (!exams.length) { root.append(h('h1', 'Past papers'), h('div.empty', h('p', 'No past papers were available for this course. Use Practice instead.'), h('a.btn', { href: '#/practice' }, 'Practise questions'))); return; }
  const best = store.get('papers', {});
  root.append(h('h1', 'Past papers'), h('p.lead', course.similarity === 'high' ? 'Exams in this course repeat a lot. Sit each paper once with a clock, then go over what you missed.' : 'Use these for the style and level of the questions.'),
    h('div.paper-list', [...exams].reverse().map(e => h('section.paper', h('div', h('h2', e.title), h('p.muted', `${plural(e.total, 'mark')}, ${plural(e.sections.reduce((n, s) => n + s.items.length, 0), 'question')}${e.minutes ? `, ${e.minutes} minutes` : ''}`), best[e.id] ? h('p', 'Your last try: ', h('b', `${number(best[e.id].score)} of ${number(e.total)}`)) : null),
      h('div.row', h('a.btn', { href: `#/papers/${e.id}/timed` }, 'Sit it with a clock'), h('a.btn.ghost', { href: `#/papers/${e.id}` }, 'Go through it with answers'))))));
  const rows = ordered.filter(t => askedIn.get(t.id).length).sort((a, b) => askedIn.get(b.id).length - askedIn.get(a.id).length || marksOf.get(b.id) - marksOf.get(a.id));
  root.append(h('section', h('h2', 'What was asked'), h('p.muted', 'Marks for each topic on each paper. Topics that came up on more papers are first.'), h('div.tablewrap', h('table.heat', h('thead', h('tr', h('th', 'Topic'), course.papers.map(p => h('th.n', p.label)))), h('tbody', rows.map(t => h('tr', h('td', h('a', { href: '#/learn/' + t.id }, t.title)), course.papers.map(p => { const a = askedIn.get(t.id).find(x => x.paper === p.id); return h('td.n', { 'data-label': p.label }, a ? h('mark', { title: a.where.join(', ') }, number(a.marks)) : h('span.muted', '0')); }))))))));
}

function sections(e, make) {
  let n = 0;
  return e.sections.map((s, i) => h('section.paper-part', h('div.section-head', h('h2', s.title), h('span.muted', plural(s.marks, 'mark'))), s.intro ? h('div.prose', { html: s.intro }) : null, s.items.map(id => make(questionOf.get(id), ++n)),
    ai.on ? h('a.link.like', { href: `#/papers/${e.id}/like/${i + 1}` }, icon('spark', 16), 'Write me a new version of this section') : null));
}
const back = () => h('a.link.back', { href: '#/papers' }, icon('back', 18), 'All past papers');

function study(root, e) {
  root.append(back(), h('h1', e.title), e.note ? h('div.note', { html: e.note }) : '', h('div.row', h('a.btn.ghost', { href: `#/papers/${e.id}/timed` }, 'Sit it with a clock instead')), ...sections(e, (q, n) => mount(q, { n }).el));
  return { title: e.title };
}

function similar(root, e, i) {
  const s = e.sections[i - 1] || e.sections[0], stage = h('div'); let view = {};
  root.append(h('a.link.back', { href: '#/papers/' + e.id }, icon('back', 18), e.title), h('h1', 'A new version'), h('p.lead', `Same style as ${s.title}, with new questions.`), stage);
  const run = () => fromAIInto(stage, { count: Math.min(8, Math.max(2, s.items.length)), topics: [...new Set(s.items.map(id => questionOf.get(id).topic))], like: s.items.map(id => { const q = questionOf.get(id); return `(${q.type}) ${plain(q.q)}`; }).join('\n') }, v => { view = v; }, run);
  if (ai.on) run(); else stage.append(h('p.empty', 'The AI helper is off on this site.'));
  return { title: 'New version', key: x => view.key?.(x), context: () => view.context?.() };
}

function sit(root, e) {
  let started = 0, timer = 0, runs = [], over = false; const limit = (e.minutes || 120) * 60;
  const clock = h('b.clock', { role: 'timer' }), count = h('span'), stage = h('div');
  const paint = () => { count.textContent = `${runs.filter(r => r.answered()).length} of ${runs.length} answered`; };
  const time = () => { const left = limit - Math.floor((Date.now() - started) / 1000), s = Math.abs(left); clock.textContent = `${left < 0 ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; clock.classList.toggle('late', left < 0); };
  const unload = ev => { if (started && !over) ev.preventDefault(); };
  root.append(back(), h('h1', e.title), stage);
  stage.append(e.note ? h('div.note', { html: e.note }) : '', h('p.lead', `${plural(e.total, 'mark')} in ${limit / 60} minutes. Nothing is marked until you hand it in. The clock keeps counting if you run over.`), h('button.btn.big', { onclick: begin }, 'Start the clock'));
  function begin() {
    started = Date.now(); addEventListener('beforeunload', unload);
    const parts = sections(e, (q, n) => { const r = mount(q, { n, mode: 'exam' }); runs.push(r); return r.el; });
    stage.replaceChildren(h('div.exam-bar', clock, count, h('button.btn', { onclick: hand }, 'Hand it in')), ...parts, h('button.btn.big', { onclick: hand }, 'Hand it in'));
    $$('.like', stage).forEach(a => a.remove()); for (const el of stage.children) enter(el, { y: 8 }); time(); paint(); timer = setInterval(() => { time(); paint(); }, 1000);
  }
  async function hand() {
    const left = runs.filter(r => !r.answered()).length;
    if (left && !await confirmBox('Hand it in now?', `${plural(left, 'question is', 'questions are')} still empty.`, 'Hand it in')) return;
    over = true; clearInterval(timer); removeEventListener('beforeunload', unload);
    const used = Math.round((Date.now() - started) / 60000), wasEmpty = runs.filter(r => !r.answered());
    runs.forEach(r => r.finish());
    const head = h('div.result'), written = runs.filter(r => r.q.type === 'short' && !wasEmpty.includes(r)), foot = $$(':scope > .btn', stage); foot.forEach(b => b.remove());
    wasEmpty.filter(r => r.q.type === 'short').forEach(r => { r.score = 0; $('.selfmark', r.el)?.replaceWith(h('p.muted', 'Left empty: 0 marks.')); });
    $('.exam-bar', stage).replaceWith(head);
    const total = () => {
      const open = runs.filter(r => r.score === null), sum = runs.reduce((s, r) => s + (r.score || 0), 0);
      store.set('papers', { ...store.get('papers', {}), [e.id]: { score: round(sum), at: Date.now() } });
      const lost = {}; runs.forEach(r => { if (r.score !== null && r.score < r.marks) lost[r.q.topic] = (lost[r.q.topic] || 0) + r.marks - r.score; });
      const worst = Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 6);
      grow(head, () => fill(head, h('h2', `${number(round(sum))} of ${number(e.total)}`), h('p', `You used ${plural(used, 'minute')}.`, open.length ? ` ${plural(open.length, 'written answer')} still ${open.length === 1 ? 'needs' : 'need'} marking${ai.on ? '.' : ': compare with the model answers below.'}` : ''),
        open.length && ai.on ? h('button.btn', { onclick: async ev => { const b = ev.currentTarget; b.disabled = true; b.textContent = 'Marking'; for (const r of written) if (r.score === null && !await r.gradeWithAI()) break; total(); } }, icon('spark', 18), 'Mark my written answers') : null,
        worst.length ? [h('h3', 'Where the marks went'), h('ul.links', worst.map(([t, m]) => h('li', h('span.links-icon', icon('learn', 18)), h('a', { href: '#/learn/' + t }, topicOf.get(t).title), h('span.lost', `-${number(round(m) || 0.5)}`))))] : null,
        ai.on && worst.length && !open.length ? h('button.btn.ghost', { onclick: () => askPlain(`I scored ${number(round(sum))} of ${e.total} on the ${e.title} paper. I lost marks on: ${worst.map(([t, m]) => `${topicOf.get(t).title} (-${number(m)})`).join(', ')}. Give me a short revision plan in order, with what to do for each.`) }, icon('spark', 18), 'Plan my revision from this') : null));
    };
    addEventListener('progress', total); stopTotal = () => removeEventListener('progress', total); total(); scrollTo(0, 0); enter(stage, { y: 8 });
  }
  let stopTotal = () => {};
  return { title: e.title, leave() { clearInterval(timer); stopTotal(); removeEventListener('beforeunload', unload); } };
}
