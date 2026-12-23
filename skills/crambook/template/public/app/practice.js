// Practice: questions one at a time, calculations with new numbers, flashcards, and your mistakes.
import { h, fill, icon, shuffle, store, plural, number, random, plain, go, turn, rtl, way, $, reduced } from './util.js';
import { select, field, segmented, toggle, toast } from './ui.js';
import { course, chapters, topics, questions, drills, drillOf, exams, cards, cardBox, isDue, rateCard, mistakeList, weakTopics, topicOf, lastAnswer, marksOf, TYPE_NAMES, paperOf } from './data.js';
import { mount, fromAI } from './question.js';
import { enter, grow } from './motion.js';
import { ai, writeQuestions, askAbout, askPlain } from './ai.js';

export function practice(root, [tab]) {
  const body = h('div.practice-body');
  const options = [{ value: 'questions', label: 'Questions' }, ...(drills.length ? [{ value: 'drills', label: 'Calculations' }] : []), ...(cards.length ? [{ value: 'cards', label: 'Flashcards' }] : []), { value: 'mistakes', label: 'Mistakes', count: mistakeList().length || '' }];
  const place = v => options.findIndex(o => o.value === v), known = v => (place(v) < 0 ? 'questions' : v);
  let now = known(tab), view = {};
  const tabs = segmented({ label: 'Kind of practice', options, value: now, onchange: v => go('practice/' + v) });
  const paint = () => { body.replaceChildren(); view = { questions: quizView, drills: drillView, cards: cardView, mistakes: mistakeView }[now](body) || {}; };
  root.append(h('h1', 'Practice'), tabs, body); paint();
  return { title: 'Practice', key: e => view.key?.(e), context: () => view.context?.(), progress: () => { const c = $('.count', tabs); if (c) c.textContent = mistakeList().length || ''; },
    // the tabs stay, so the pill slides; the content comes in from the side of the tab
    update([to]) { to = known(to); if (to === now) return true; const side = Math.sign(place(to) - place(now)); now = to; tabs.set(to); paint(); for (const el of body.children) enter(el, { x: side * 20 }); return true; } };
}

/** Runs a list of questions one at a time, then shows how it went. */
export function session(host, list, { again, title } = {}) {
  let at = 0, ended = false, redo = null;              // redo: the set behind "Redo the wrong ones". It gets the keys once it is on screen
  const runs = list.map(() => null), dots = h('div.dots', { role: 'group', 'aria-label': 'Questions' }), stage = h('div.stage');
  const marks = list.map((q, i) => h('button', { onclick: () => show(i) }, String(i + 1))); dots.append(...marks);
  const paint = () => marks.forEach((b, i) => {
    const went = !runs[i]?.done ? '' : runs[i].score === null ? 'seen' : runs[i].score >= runs[i].marks * 0.99 ? 'ok' : 'no';
    b.className = `${i === at ? 'on ' : ''}${went}`; b.setAttribute('aria-label', `Question ${i + 1}${{ ok: ', right', no: ', wrong', seen: ', not marked' }[went] || ''}`); i === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current');
  });
  const show = (i, focus = true) => {
    const side = Math.sign(i - at); at = i; runs[i] ||= mount(list[i], { n: i + 1, ondone: () => { paint(); nextBtn.classList.remove('ghost'); if (!$('.btn', runs[i].el)) nextBtn.focus({ preventScroll: true }); } });
    if (stage.firstChild !== runs[i].el) { grow(stage, () => stage.replaceChildren(runs[i].el)); enter(runs[i].el, { x: side * 24 }); } nextBtn.classList.toggle('ghost', !runs[i].done); nextBtn.textContent = i === list.length - 1 ? 'See how you did' : runs[i].done ? 'Next question' : 'Skip'; paint();
    if (focus && !matchMedia('(pointer: coarse)').matches) runs[i].el.focus({ preventScroll: true });
  };
  const nextBtn = h('button.btn', { onclick: () => (at < list.length - 1 ? show(at + 1) : finish()) });
  const watch = new MutationObserver(() => { nextBtn.textContent = at === list.length - 1 ? 'See how you did' : runs[at]?.done ? 'Next question' : 'Skip'; }); watch.observe(stage, { subtree: true, attributes: true, attributeFilter: ['class'] });
  function finish() {
    ended = true;
    const done = runs.filter(r => r?.done && r.score !== null), right = done.filter(r => r.score >= r.marks * 0.99).length, wrong = done.filter(r => r.score < r.marks * 0.99);
    const looked = runs.some(r => r?.done), byTopic = [...new Set(wrong.map(r => r.q.topic).filter(t => topicOf.has(t)))];
    const result = h('div.result', { tabindex: '-1' }, h('h2', done.length ? `${right} of ${done.length} right` : looked ? 'Nothing was marked' : 'You skipped every question'),
      byTopic.length ? [h('p', 'Go back to these before you try again:'), h('ul.links', byTopic.map(t => turn(h('li', h('span.links-icon', icon('learn', 18)), h('a', { href: '#/learn/' + t }, topicOf.get(t).title)), topicOf.get(t).title)))]
        : done.length && !wrong.length ? h('p', 'Nothing to fix in this set.') : looked && !done.length ? h('p', 'Next time, say how you did under the model answer.') : null,
      h('div.row', again ? h('button.btn', { onclick: again }, 'New set') : null, wrong.length ? h('button.btn.ghost', { onclick: () => { redo = session(host, wrong.map(r => r.q), { again }); } }, 'Redo the wrong ones') : null,
        ai.on && wrong.length ? h('button.btn.ghost', { onclick: () => askPlain(`I just practised and got these wrong:\n${wrong.slice(0, 8).map(r => '- ' + plain(r.q.q).slice(0, 180)).join('\n')}\nWhat am I mixing up, and what should I revise first?`) }, icon('spark', 18), 'What am I mixing up?') : null));
    grow(host, () => host.replaceChildren(result)); enter(result, { y: 8 }); result.focus({ preventScroll: true });
  }
  const box = h('div.session', title ? h('h2', title) : null, dots, stage, h('div.row.stage-foot', nextBtn));
  show(0, false); grow(host, () => host.replaceChildren(box)); enter(box, { y: 8 });
  return {
    key(e) {
      if (redo) return redo.key(e); if (ended) return;
      if (e.key === 'Enter' && !e.target.closest('button, a') && runs[at]?.done) { e.preventDefault(); nextBtn.click(); } else if (e.key !== 'Enter' && !runs[at]?.done) runs[at]?.key(e);
    },
    context: () => (redo ? redo.context() : ended ? host.innerText : runs[at]?.el.innerText)
  };
}

let quiz = null;                                       // the set in progress stays in memory: opening its topic and going back does not lose it
function quizView(root) {
  if (quiz?.ai === ai.on) { root.append(...quiz.nodes); quiz.paint(); return quiz; }
  const set = { topic: 'all', source: 'all', type: 'all', count: '10', ai: false, ...store.get('quiz', {}) };
  // choices from before the course changed
  if (set.topic !== 'all' && !topicOf.has(set.topic) && !chapters.some(c => 'ch:' + c.id === set.topic)) set.topic = 'all';
  if (!questions.some(q => q.type === set.type)) set.type = 'all';
  if (!['all', 'new', ...(exams.length ? ['papers', 'extra'] : [])].includes(set.source)) set.source = 'all';
  if (!['5', '10', '20'].includes(set.count)) set.count = '10';
  const keep = (k, v) => { set[k] = v; store.set('quiz', { ...set, ai: false }); paint(); };
  const stage = h('div'), note = h('span.muted'), start = h('button.btn', { onclick: () => run() }); let view = {};
  const inTopic = q => set.topic === 'all' || (set.topic.startsWith('ch:') ? topicOf.get(q.topic).ch === set.topic.slice(3) : q.topic === set.topic);
  const pool = () => questions.filter(q => inTopic(q) && (set.type === 'all' || q.type === set.type) && (set.source === 'all' || (set.source === 'papers' ? q.paper : set.source === 'new' ? !lastAnswer(q.id) : !q.paper)));
  function paint() { const n = pool().length; note.textContent = set.ai ? `New questions in the style of the ${exams.length ? 'past papers' : 'exam'}${+set.count > 10 ? ', 10 at a time' : ''}` :`${plural(n, 'question')} to draw from`; start.textContent = set.ai ? 'Write my questions' : 'New set'; start.disabled = !set.ai && !n; source.classList.toggle('off', set.ai); source.inert = set.ai; }
  const source = field('From', select({ label: 'From', value: set.source, options: [{ value: 'all', label: 'Everything' }, ...(exams.length ? [{ value: 'papers', label: 'Past papers only' }, { value: 'extra', label: 'Not on past papers' }] : []), { value: 'new', label: 'Not answered yet' }], onchange: v => keep('source', v) }));
  root.append(h('div.setup',
    field('Topic', select({ label: 'Topic', value: set.topic, options: [{ value: 'all', label: 'All topics' }, ...chapters.flatMap(c => [{ value: 'ch:' + c.id, label: 'Whole chapter', group: c.title, hint: c.title }, ...c.topics.map(t => ({ value: t.id, label: t.title, group: c.title }))])].map(o => (o.value.startsWith('ch:') ? { ...o, label: `All of ${o.hint}`, hint: null } : o)), onchange: v => keep('topic', v) })),
    source, field('Type', select({ label: 'Type', value: set.type, options: [{ value: 'all', label: 'Mixed' }, ...Object.entries(TYPE_NAMES).filter(([t]) => questions.some(q => q.type === t)).map(([value, label]) => ({ value, label }))], onchange: v => keep('type', v) })),
    field('How many', select({ label: 'How many', value: set.count, options: ['5', '10', '20'].map(v => ({ value: v, label: v })), onchange: v => keep('count', v) })),
    h('div.setup-go', start, ai.on ? toggle('Write new ones with AI', set.ai, v => { set.ai = v; paint(); }) : null, note)), stage);
  async function run() {
    if (!set.ai) {
      // unseen and past-paper questions first, then chance
      const list = shuffle(pool()).map(q => ({ q, w: (lastAnswer(q.id) ? (lastAnswer(q.id).ok ? 2 : 0) : 0.5) + (q.paper ? 0 : 0.6) + Math.random() * 1.6 })).sort((a, b) => a.w - b.w).slice(0, +set.count).map(x => x.q);
      if (!list.length) { stage.replaceChildren(h('p.empty', 'No questions match. Choose a different topic, type or source.')); view = {}; return; }
      view = session(stage, shuffle(list), { again: run }); return;
    }
    const topicsWanted = set.topic === 'all' ? [] : set.topic.startsWith('ch:') ? topics.filter(t => t.ch === set.topic.slice(3)).map(t => t.id) : [set.topic];
    await fromAIInto(stage, { count: Math.min(10, +set.count), topics: topicsWanted, types: set.type === 'all' ? [] : [set.type], seen: shuffle(pool()).slice(0, 20).map(q => plain(q.q)) }, s => { view = s; }, run, start);
  }
  paint(); if (pool().length) run();
  return quiz = { ai: ai.on, nodes: [...root.children], paint, key: e => view.key?.(e), context: () => view.context?.() };
}
/** Asks the AI for questions and runs them. */
export async function fromAIInto(stage, body, onready, again, button) {
  const wait = h('div.writing', h('span.thinking', 'Writing your questions'), h('p.muted', 'This takes a few seconds.')); grow(stage, () => stage.replaceChildren(wait)); enter(wait); if (button) button.disabled = true;
  try { const list = (await writeQuestions(body)).map(fromAI); onready?.(session(stage, list, { again })); }
  catch (e) { const failed = h('div.empty', h('p', e.message), h('button.btn.ghost', { onclick: () => fromAIInto(stage, body, onready, again, button) }, 'Try again')); grow(stage, () => stage.replaceChildren(failed)); enter(failed); }
  finally { if (button) button.disabled = false; }
}

/** On a topic page (learn) the equations are open. Each place remembers if the student closed or opened them. */
export function drillBox(drill, learn = false) {
  const key = learn ? 'equations-learn' : 'equations-practice';
  const stage = h('div'), host = h('div.drill', stage, h('button.btn.ghost', { onclick: () => { fresh(); $('input', stage)?.focus({ preventScroll: true }); } }, icon('shuffle', 18), 'New numbers'));
  const fresh = () => {
    const q = { ...drill.make(random()), id: 'drill', drill: drill.id, type: 'calc', topic: drill.topic };
    const run = mount(q, { showTopic: false, equations: store.get(key, learn), onequations: on => store.set(key, on) }); grow(stage, () => stage.replaceChildren(run.el)); enter(run.el, { x: 24 });
  };
  fresh(); return host;
}
function drillView(root) {
  let id = store.get('drill', drills[0].id); if (!drillOf.has(id)) id = drills[0].id;
  const stage = h('div.drill-stage'), blurb = h('p.muted');
  const paint = () => { const d = drillOf.get(id); blurb.replaceChildren(d.blurb + '. ', h('a', { href: '#/learn/' + d.topic }, 'Read the topic')); turn(blurb, d.blurb); const box = drillBox(d); grow(stage, () => stage.replaceChildren(box)); enter(box, { y: 8 }); };
  root.append(h('div.setup', field('Calculation', select({ label: 'Calculation', value: id, options: drills.map(d => ({ value: d.id, label: d.title })), onchange: v => { id = v; store.set('drill', v); paint(); } })), blurb), stage);
  paint(); return { context: () => stage.innerText };
}

function cardView(root) {
  let ch = 'all', deck = [], open = false; const stage = h('div.card-stage'), count = h('span.muted');
  const deal = () => { deck = shuffle(cards.filter(c => (ch === 'all' || topicOf.get(c.topic).ch === ch) && isDue(c.id))).sort((a, b) => cardBox(a.id) - cardBox(b.id)); next(); };
  const inDeck = () => cards.filter(c => ch === 'all' || topicOf.get(c.topic).ch === ch);
  const rate = knew => { const c = deck.shift(); rateCard(c.id, knew); if (!knew) deck.splice(Math.min(deck.length, 3), 0, c); next(); };
  function next() {
    open = false; const all = inDeck(), known = all.filter(c => cardBox(c.id) > 0).length; count.textContent = `${known} of ${all.length} known`;
    const c = deck[0];
    if (!c) { fill(stage, h('div.empty', h('p', 'No cards are due. The ones you know come back later today.'), h('button.btn.ghost', { onclick: () => { deck = shuffle(inDeck()); next(); } }, 'Go through them again'))); enter(stage.firstChild, { y: 8 }); return; }
    const card = h('button.flash', { onclick: () => flip() }, h('span.flash-in', h('span.flash-side', h('b', { html: c.term, dir: way(c.term) }), h('small', 'Say it out loud, then turn the card')), h('span.flash-side.back', { 'aria-hidden': 'true' }, h('span', { html: c.meaning, dir: way(c.meaning) }))));
    const rateRow = h('div.row.rate', h('button.btn.ghost', { onclick: () => rate(false) }, 'Not yet'), h('button.btn', { onclick: () => rate(true) }, 'I knew it'));
    const extra = h('div.row.help', h('a.link', { href: '#/learn/' + c.topic, dir: rtl(topicOf.get(c.topic).title) }, topicOf.get(c.topic).title), ai.on ? h('button.link', { onclick: () => askAbout('Give me one short, vivid way to remember this.', `${plain(c.term)}: ${plain(c.meaning)}`, plain(c.term)) }, icon('spark', 16), 'Help me remember it') : null);
    const rated = !!stage.flip; rateRow.inert = true; fill(stage, card, rateRow, extra); if (rated) { enter(card, { x: 24 }); enter(extra); if (!reduced()) rateRow.animate([{ opacity: 1 }, {}], 200); }
    const flip = () => { open = !open; card.classList.toggle('open', open); $('.back', card).setAttribute('aria-hidden', String(!open)); $('.flash-side', card).setAttribute('aria-hidden', String(open)); rateRow.inert = !open; };
    stage.flip = flip;
  }
  root.append(h('div.setup', field('Chapter', select({ label: 'Chapter', value: ch, options: [{ value: 'all', label: 'All chapters' }, ...chapters.filter(c => cards.some(k => topicOf.get(k.topic).ch === c.id)).map(c => ({ value: c.id, label: c.title }))], onchange: v => { ch = v; deal(); } })), count), stage);
  deal();
  return { key(e) { if (!deck[0]) return; if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest('button, a')) { e.preventDefault(); stage.flip(); } if (open && e.key === '1') rate(false); if (open && e.key === '2') rate(true); }, context: () => deck[0] && `Flashcard: ${plain(deck[0].term)} = ${plain(deck[0].meaning)}` };
}

function mistakeView(root) {
  let view = {}; const list = mistakeList();
  if (!list.length) { root.append(h('div.empty', h('p', 'Questions you get wrong are kept here until you get them right.'), h('a.btn', { href: '#/practice/questions' }, 'Practise questions'))); return; }
  const weak = weakTopics().slice(0, 4), stage = h('div');
  root.append(weak.length ? h('p.muted', 'Weakest so far: ', weak.map((w, i) => [i ? ', ' : '', h('a', { href: '#/learn/' + w.topic.id, dir: rtl(w.topic.title) }, w.topic.title)]), '.') : '',
    ai.on ? h('div.row', h('button.btn.ghost', { onclick: e => fromAIInto(stage, { count: Math.min(8, list.length + 2), topics: [...new Set(list.map(q => q.topic).filter(Boolean))], missed: list.map(q => plain(q.q)) }, s => { view = s; }, null, e.currentTarget) }, icon('spark', 18), 'Write new questions on my mistakes')) : '', stage);
  view = session(stage, shuffle(list).slice(0, 20));
  return { key: e => view.key?.(e), context: () => view.context?.() };
}
