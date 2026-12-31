// Practice: questions one at a time, calculations with new numbers, flashcards, and your mistakes.
import { h, fill, icon, shuffle, store, plural, number, random, plain, go, turn, rtl, way, $, reduced } from './util.js';
import { select, multi, field, segmented, toggle, toast } from './ui.js';
import { course, chapters, topics, questions, drills, exams, cards, cardBox, isDue, rateCard, mistakeList, weakTopics, narrowed, narrow, within, topicOf, lastAnswer, TYPE_NAMES, twin } from './data.js';
import { mount, fromAI } from './question.js';
import { enter, grow, tally } from './motion.js';
import { ai, writeQuestions, askAbout, askPlain } from './ai.js';

export function practice(root, [tab]) {
  const body = h('div.practice-body');
  const options = [{ value: 'questions', label: 'Questions' }, ...(drills.length ? [{ value: 'drills', label: 'Calculations' }] : []), ...(cards.length ? [{ value: 'cards', label: 'Flashcards' }] : []), { value: 'mistakes', label: 'Mistakes', count: mistakeList().length || '' }];
  const place = v => options.findIndex(o => o.value === v), known = v => (place(v) < 0 ? 'questions' : v);
  let now = known(tab), view = {};
  const tabs = segmented({ label: 'Kind of practice', options, value: now, onchange: v => go('practice/' + v) });
  const paint = () => { body.replaceChildren(); view = { questions: quizView, drills: drillView, cards: cardView, mistakes: mistakeView }[now](body, redraw) || {}; };
  const redraw = () => { paint(); for (const el of body.children) enter(el, { y: 8 }); };
  root.append(h('h1', 'Practice'), tabs, body); paint();
  const count = () => { const c = $('.count', tabs); if (c) tally(c, mistakeList().length || ''); };
  return { title: 'Practice', key: e => view.key?.(e), context: () => view.context?.(), progress: () => { count(); view.paint?.(); },
    // a set that was begun goes on: nobody loses an answer because the filter was changed, here or in another tab
    narrow() { count(); if (writing || view.busy?.()) return toast('This set stays as it is. Your choice is used for the next one.'); redraw(); },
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
    /** Was something answered or typed that is not finished yet? */
    busy: () => (redo ? redo.busy() : !ended && runs.some(r => r && (r.done || r.answered()))),
    context: () => (redo ? redo.context() : ended ? host.innerText : runs[at]?.el.innerText)
  };
}

/** Any number of topics, whole chapters first. Used wherever a student picks topics, so it is the same everywhere. has: leaves out topics with nothing to show. The filter leaves out topics too, and then "all" means all that it shows. */
export function topicPicker({ value, onchange, has = () => true }) {
  const list = chapters.map(c => ({ c, topics: c.topics.filter(t => within(t.id) && has(t)) })).filter(x => x.topics.length), here = list.flatMap(x => x.topics);
  return multi({ label: 'Topic', all: !narrowed() ? 'All topics' : here.length === 1 ? here[0].title : `All ${here.length} topics`, noun: 'topic', wholes: 'chapter', value, onchange, options: [
    ...(list.length > 1 ? list.map(({ c, topics }) => ({ label: c.title, values: topics.map(t => t.id), group: 'Whole chapters' })) : []),
    ...list.flatMap(({ c, topics }) => topics.map(t => ({ label: t.title, value: t.id, group: c.title })))] });
}

let writing = 0;                                       // how many sets the AI is writing right now: they are paid for, so the page waits for them
let quiz = null;                                       // the set in progress stays in memory: opening its topic and going back does not lose it
const RESULTS = [['new', 'Not answered yet'], ['wrong', 'Got wrong'], ['right', 'Got right']], result = q => { const a = lastAnswer(q.id); return !a ? 'new' : a.ok ? 'right' : 'wrong'; };
const origin = q => (q.paper ? 'paper:' + q.paper : 'extra');
/** The choices from last time. Before a student could tick several, each one was a single word. */
function lastChoices() {
  const s = store.get('quiz', {}), list = (v, one) => (Array.isArray(v) ? v : one && one !== 'all' ? [one].flat() : []);
  return { count: ['5', '10', '20'].includes(s.count) ? s.count : '10', topics: list(s.topics, s.topic?.startsWith('ch:') ? topics.filter(t => 'ch:' + t.ch === s.topic).map(t => t.id) : s.topic), from: list(s.from, s.source === 'papers' ? course.papers.map(p => 'paper:' + p.id) : s.source), types: list(s.types, s.type) };
}
function quizView(root, redraw) {
  if (quiz && (quiz.busy() || (quiz.ai === ai.on && quiz.group === narrowed()))) {          // a set that was begun stays, also when the AI is only found now
    root.append(...quiz.nodes); quiz.paint(); return quiz; }
  const old = lastChoices(), set = { count: old.count, ai: false };
  const places = exams.length ? [...course.papers.map(p => ['paper:' + p.id, p.label]), ['extra', 'Not on past papers']] : [];
  const save = () => { store.set('quiz', { count: set.count, topics: topic.value, from: from.value, types: type.value }); paint(); };
  const topic = topicPicker({ value: old.topics, onchange: save });
  const from = multi({ label: 'From', all: 'Everything', noun: 'choice', value: old.from, onchange: save, options: [...places.map(([value, label]) => ({ value, label, group: 'Where it was asked' })), ...RESULTS.map(([value, label]) => ({ value, label, group: 'Your last answer' }))] });
  const type = multi({ label: 'Type', all: 'All types', noun: 'type', value: old.types, onchange: save, options: Object.entries(TYPE_NAMES).filter(([t]) => questions.some(q => q.type === t)).map(([value, label]) => ({ value, label })) });
  const stage = h('div'), note = h('span.muted'), start = h('button.btn', { onclick: () => run() }, ai.on ? h('span.either', h('span', 'New set'), h('span', 'Write my questions')) : 'New set'); let view = {};
  // Ticks of one kind add up, and the kinds narrow each other: (2023 or 2024) and (not answered yet or wrong)
  const pool = () => {
    const t = topic.value, k = type.value, f = from.value, where = f.filter(v => places.some(p => p[0] === v)), how = f.filter(v => !where.includes(v)), ok = (list, v) => !list.length || list.includes(v);
    const list = questions.filter(q => within(q.topic) && ok(t, q.topic) && ok(k, q.type) && ok(where, origin(q)) && ok(how, result(q))), here = new Set(list.map(q => q.id)); return list.filter(q => !here.has(twin.get(q.id)));
  };
  function paint() { const n = pool().length; note.textContent = group !== narrowed() ? '' : set.ai ? `New questions in the style of the ${exams.length ? 'past papers' : 'exam'}${+set.count > 10 ? ', 10 at a time' : ''}` :`${plural(n, 'question')} to choose from`; start.classList.toggle('second', set.ai); start.disabled = !set.ai && !n && group === narrowed(); source.classList.toggle('off', set.ai); source.inert = set.ai; }
  const source = field('From', from);
  root.append(h('div.setup', field('Topic', topic), source, field('Type', type),
    field('How many', select({ label: 'How many', value: set.count, options: ['5', '10', '20'].map(v => ({ value: v, label: v })), onchange: v => { set.count = v; save(); } })),
    h('div.setup-go', start, ai.on ? toggle('Write new ones with AI', set.ai, v => { set.ai = v; paint(); }) : null, note)), stage);
  const group = narrowed(), helped = ai.on;
  async function run() {
    if (group !== narrowed() || helped !== ai.on) { quiz = null; return redraw(); }              // the filter was changed, or the AI came, while the last set was going on
    if (!set.ai) {
      // unseen and past-paper questions first, then chance
      const list = shuffle(pool()).map(q => ({ q, w: (lastAnswer(q.id) ? (lastAnswer(q.id).ok ? 2 : 0) : 0.5) + (q.paper ? 0 : 0.6) + Math.random() * 1.6 })).sort((a, b) => a.w - b.w).slice(0, +set.count).map(x => x.q);
      if (!list.length) { stage.replaceChildren(h('p.empty', 'No questions match. Tick more topics, types or places.')); view = {}; return; }
      view = session(stage, shuffle(list), { again: run }); return;
    }
    await fromAIInto(stage, { count: Math.min(10, +set.count), topics: topic.value.length || !narrowed() ? topic.value : Object.keys(narrowed().topics), types: type.value, seen: shuffle(pool()).slice(0, 20).map(q => plain(q.q)) }, s => { view = s; }, run, start);
  }
  paint(); if (pool().length) run();
  return quiz = { ai: ai.on, group, nodes: [...root.children], paint, busy: () => !!writing || !!view.busy?.(), key: e => view.key?.(e), context: () => view.context?.() };
}
/** Asks the AI for questions and runs them. */
export async function fromAIInto(stage, body, onready, again, button) {
  const wait = h('div.writing', h('span.thinking', 'Writing your questions'), h('p.muted', 'This takes a few seconds.')); grow(stage, () => stage.replaceChildren(wait)); enter(wait); if (button) button.disabled = true; writing++;
  try { const list = (await writeQuestions(body)).map(fromAI); onready?.(session(stage, list, { again })); }
  catch (e) { const failed = h('div.empty', h('p', e.message), h('button.btn.ghost', { onclick: () => fromAIInto(stage, body, onready, again, button) }, 'Try again')); grow(stage, () => stage.replaceChildren(failed)); enter(failed); }
  finally { writing--; if (button) button.disabled = false; }
}

/** One or several drills. With several, each press on "New numbers" brings a different one, and the student has to see which rule it needs, as in the exam.
 *  On a topic page (learn) the equations are open. Each place remembers if the student closed or opened them. */
export function drillBox(drills, learn = false) {
  const key = learn ? 'equations-learn' : 'equations-practice'; let list = [drills].flat(), now = null;
  const stage = h('div'), host = h('div.drill', stage, h('button.btn.ghost', { onclick: () => { if (host.renew?.()) return; fresh(); $('input', stage)?.focus({ preventScroll: true }); } }, icon('shuffle', 18), 'New numbers'));
  const fresh = () => {
    const others = list.filter(d => d !== now), r = random(); now = r.pick(others.length ? others : list);
    const q = { ...now.make(r), id: 'drill', drill: now.id, type: 'calc', topic: now.topic };
    const run = mount(q, { showTopic: list.length > 1, equations: store.get(key, learn), onequations: on => store.set(key, on) }); grow(stage, () => stage.replaceChildren(run.el)); enter(run.el, { x: 24 });
  };
  host.use = to => { list = to; if (!list.includes(now)) fresh(); };             // a question that still fits stays
  host.busy = () => [...stage.querySelectorAll('input')].some(i => i.value.trim() && !i.readOnly);
  fresh(); return host;
}
function drillView(root, redraw) {
  const group = narrowed();
  const here = drills.filter(d => within(d.topic)); if (!here.length) { root.append(h('p.empty', 'There are no calculations in these topics.')); return; }
  const blurb = h('p.muted'), pick = multi({ label: 'Calculation', all: 'All calculations', noun: 'calculation', value: [store.get('drill', drills[0].id)].flat(), options: here.map(d => ({ value: d.id, label: d.title })), onchange: v => { store.set('drill', v); paint(); box.use(chosen()); } });
  const chosen = () => { const v = pick.value; return v.length ? here.filter(d => v.includes(d.id)) : here; };
  const paint = () => { const list = chosen(), d = list[0], line = list.length > 1 ? h('span', 'A different one each time') : h('span', d.blurb + '. ', h('a', { href: '#/learn/' + d.topic }, 'Read the topic')); if (line.textContent === blurb.textContent) return; blurb.replaceChildren(line); if (list.length === 1) turn(blurb, d.blurb); enter(line); };
  const box = drillBox(chosen()); paint(); box.renew = () => { if (group === narrowed()) return false; redraw(); return true; };          // the filter was changed while something was typed: it counts from the next numbers
  root.append(h('div.setup', field('Calculation', pick), blurb), h('div.drill-stage', box));
  return { context: () => box.innerText, busy: () => box.busy() };
}

function cardView(root) {
  let deck = [], open = false; const stage = h('div.card-stage'), count = h('span.muted');
  const topic = topicPicker({ value: store.get('card-topics', []), has: t => t.terms?.length, onchange: v => { store.set('card-topics', v); deal(); } });
  const inDeck = () => { const v = topic.value; return cards.filter(c => within(c.topic) && (!v.length || v.includes(c.topic))); };
  const tell = () => { const all = inDeck(); count.textContent = `${all.filter(c => cardBox(c.id) > 0).length} of ${all.length} known`; };
  function deal() {
    const top = deck[0]; deck = shuffle(inDeck().filter(c => isDue(c.id))).sort((a, b) => cardBox(a.id) - cardBox(b.id));
    if (top && deck.includes(top)) { deck = [top, ...deck.filter(c => c !== top)]; tell(); } else next();          // the card on the table stays when it still fits
  }
  const rate = knew => { const c = deck.shift(); rateCard(c.id, knew); if (!knew) deck.splice(Math.min(deck.length, 3), 0, c); next(); };
  function next() {
    open = false; tell();
    const c = deck[0];
    if (!c && !inDeck().length) { fill(stage, h('p.empty', 'There are no flashcards for these topics.')); return; }
    if (!c) { fill(stage, h('div.empty', h('p', 'No cards are due. The ones you know come back later.'), h('button.btn.ghost', { onclick: () => { deck = shuffle(inDeck()); next(); } }, 'Go through them again'))); enter(stage.firstChild, { y: 8 }); return; }
    const card = h('button.flash', { onclick: () => flip() }, h('span.flash-in', h('span.flash-side', h('b', { html: c.term, dir: way(c.term) }), h('small', 'Say it out loud, then turn the card')), h('span.flash-side.back', { 'aria-hidden': 'true' }, h('span', { html: c.meaning, dir: way(c.meaning) }))));
    const rateRow = h('div.row.rate', h('button.btn.ghost', { onclick: () => rate(false) }, 'Not yet'), h('button.btn', { onclick: () => rate(true) }, 'I knew it'));
    const extra = h('div.row.help', h('a.link', { href: '#/learn/' + c.topic, dir: rtl(topicOf.get(c.topic).title) }, topicOf.get(c.topic).title), ai.on ? h('button.link', { onclick: () => askAbout('Give me one short, vivid way to remember this.', `${plain(c.term)}: ${plain(c.meaning)}`, plain(c.term)) }, icon('spark', 16), 'Help me remember it') : null);
    const rated = !!stage.flip; rateRow.inert = true; fill(stage, card, rateRow, extra); if (rated) { enter(card, { x: 24 }); enter(extra); if (!reduced()) rateRow.animate([{ opacity: 1 }, {}], 200); }
    const flip = () => { open = !open; card.classList.toggle('open', open); $('.back', card).setAttribute('aria-hidden', String(!open)); $('.flash-side', card).setAttribute('aria-hidden', String(open)); rateRow.inert = !open; };
    stage.flip = flip;
  }
  root.append(h('div.setup', field('Topic', topic), count), stage);
  deal();
  return { paint() { tell(); if (!deck.length && inDeck().some(c => isDue(c.id))) deal(); }, key(e) { if (!deck[0]) return; if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest('button, a')) { e.preventDefault(); stage.flip(); } if (open && e.key === '1') rate(false); if (open && e.key === '2') rate(true); }, context: () => deck[0] && `Flashcard: ${plain(deck[0].term)} = ${plain(deck[0].meaning)}` };
}

function mistakeView(root, redraw) {
  const group = narrowed();
  let view = {}; const list = mistakeList(), first = { paint() { if (mistakeList().length) redraw(); } };          // nothing here yet: the first mistake may come from another tab
  if (!list.length && narrowed()) { root.append(h('div.empty', h('p', 'You have no mistakes in these topics.'), h('button.btn.ghost', { onclick: () => narrow('') }, 'Look in all topics'))); return first; }
  if (!list.length) { root.append(h('div.empty', h('p', 'Questions you get wrong are kept here until you get them right.'), h('a.btn', { href: '#/practice/questions' }, 'Practise questions'))); return first; }
  const weak = weakTopics().slice(0, 4), stage = h('div'), many = new Set(list.map(q => q.topic)).size > 1;
  const topic = topicPicker({ value: [], has: t => list.some(q => q.topic === t.id), onchange: () => (group === narrowed() ? begin() : redraw()) }), wanted = () => { const v = topic.value; return list.filter(q => !v.length || v.includes(q.topic)); };
  const begin = () => { view = session(stage, shuffle(wanted()).slice(0, 20)); };
  root.append(weak.length ? h('p.muted', 'Weakest so far: ', weak.map((w, i) => [i ? ', ' : '', h('a', { href: '#/learn/' + w.topic.id, dir: rtl(w.topic.title) }, w.topic.title)]), '.') : '',
    many || ai.on ? h('div.setup', many ? field('Topic', topic) : null, ai.on ? h('button.btn.ghost', { onclick: e => { const l = wanted(); fromAIInto(stage, { count: Math.min(8, l.length + 2), topics: [...new Set(l.map(q => q.topic).filter(Boolean))], missed: l.map(q => plain(q.q)) }, s => { view = s; }, null, e.currentTarget); } }, icon('spark', 18), 'Write new questions on my mistakes') : null) : '', stage);
  begin();
  return { key: e => view.key?.(e), busy: () => !!view.busy?.(), context: () => view.context?.() };
}
