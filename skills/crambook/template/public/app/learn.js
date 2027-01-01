// One topic at a time: the idea, what to remember, then questions on it.
import { h, fill, icon, plain, go, reduced, turn, rtl, $ } from './util.js';
import { disclosure, tick } from './ui.js';
import { mine as language, course, chapters, ordered, topicOf, chapterOf, questions, drillOf, askedIn, paperOf, isLearned, setLearned, within, saidOf, LEVELS, lastAnswer, once } from './data.js';
import { mount } from './question.js';
import { firstSteps } from './kit.js';
import { ai, askAbout } from './ai.js';
import { enter, follow, grow, sift } from './motion.js';
import { marksTag } from './home.js';
import { drillBox } from './practice.js';
import { slideBox } from './slides.js';

/** The list of topics. A box ticks its topic without opening it. paint(t) marks t as the open one and refreshes the ticks. The open topic is always in the list, also when the filter leaves it out. */
function contents() {
  let open = null;
  const here = r => within(r.t.id) || r.t === open, kept = () => list.map(({ dis, rows }) => ({ el: dis, rows: rows.map(r => [r.li, here(r)]) }));
  const list = chapters.map(c => {
    const count = h('span.toc-n'), rows = c.topics.map(t => ({ t, a: h('a', { href: '#/learn/' + t.id }, t.title), box: h('button.tickbox', { role: 'checkbox', 'aria-label': `Learned: ${t.title}`, onclick: () => setLearned(t.id, !isLearned(t.id)) }, tick()) }));
    return { c, count, rows, dis: disclosure([h('span.toc-title', c.title), count], h('ul', rows.map(r => r.li = h('li', r.a, r.box))), { cls: 'toc-ch' }) };
  });
  const nav = follow(turn(h('nav.toc', { 'aria-label': 'Topics' }, list.map(x => x.dis)), ...ordered.map(t => t.title)), '.toc-ch > .dis-btn, li');
  return { el: nav, ticks() { for (const { count, rows } of list) { const all = rows.filter(here); count.textContent = `${all.filter(r => isLearned(r.t.id)).length}/${all.length}`; for (const r of rows) r.box.setAttribute('aria-checked', String(isLearned(r.t.id))); } },
    narrow() { sift(kept()); this.ticks(); },
    paint(t) { open = t; for (const { el, rows } of kept()) { el.hidden = !rows.some(r => r[1]); rows.forEach(([li, on]) => { li.hidden = !on; }); } this.ticks(); for (const { c, rows, dis } of list) { for (const r of rows) r.t === t ? r.a.setAttribute('aria-current', 'page') : r.a.removeAttribute('aria-current'); if (c.id === t.ch) dis.toggle(true); } } };
}

export function learn(root, [id, ...slide]) {
  const pick = id => topicOf.get(id) || ordered.find(x => within(x.id) && !isLearned(x.id)) || ordered.find(x => within(x.id));
  const list = contents(), side = h('div.side', list.el); let t = pick(id), page = topicPage(t);
  const reader = h('div.reader', side, page.el), room = () => reader.classList.toggle('with-slides', !!page.slides?.open); list.paint(t); room(); root.append(reader); page.slides?.open && page.slides.load();
  /** #/learn/topic/lecture-1/02 opens that slide. */
  const find = file => { if (file.length && page.slides?.find(file.join('/'))) page.slides.el.scrollIntoView({ block: 'nearest', behavior: 'instant' }); };
  if (slide.length) find(slide);
  const reach = smooth => { const here = $('[aria-current]', side); if (!here) return; const y = here.getBoundingClientRect().top - side.getBoundingClientRect().top + side.scrollTop; if (!smooth || y < side.scrollTop + 40 || y > side.scrollTop + side.clientHeight - 60) side.scrollTo({ top: y - 140, behavior: smooth && !reduced() ? 'smooth' : 'auto' }); };
  reach(false);
  const noteOf = t => ({ key: 'topic.' + t.id, title: t.title });
  const view = { title: t.title, note: noteOf(t), context: () => page.context(), progress() { page.progress(); list.ticks(); }, narrow() { list.narrow(); page.narrow(); }, key: e => page.key(e),
    update([id, ...slide]) { const to = pick(id); if (to === t) { find(slide); return true; } const side = Math.sign(ordered.indexOf(to) - ordered.indexOf(t)); t = to; const old = page; page = topicPage(t); old.el.replaceWith(page.el); room(); page.slides?.open && page.slides.load(); find(slide); enter(page.el, { x: side * (page.el.dir === 'rtl' ? -20 : 20) }); view.title = t.title; view.note = noteOf(t); list.paint(t); setTimeout(() => reach(true), 300); return 'top'; } };
  return view;
}

function topicPage(t) {
  const ch = chapterOf(t), at = ordered.indexOf(t);
  const asked = askedIn.get(t.id), mine = once(questions.filter(q => q.topic === t.id)).sort((a, b) => !!b.paper - !!a.paper);

  const inside = contents(), spot = h('span.toc-n'); inside.paint(t);
  const mobile = disclosure([h('span', `${ch.title}: ${t.title}`), spot], inside.el, { cls: 'toc-mobile' });

  const learnBtn = h('button.btn.big.learn-btn', { 'aria-pressed': String(isLearned(t.id)), onclick: () => setLearned(t.id, !isLearned(t.id)) }, tick(), h('span.either', h('span', 'Mark as learned'), h('span', 'Learned')));
  const paintBtn = () => learnBtn.setAttribute('aria-pressed', String(isLearned(t.id)));
  paintBtn();

  const slides = slideBox(t);
  const text = () => `${t.title}\n${plain(t.sum)}\n${plain(t.body)}${t.first ? `\nCalculate first: ${plain(t.first.spot)} ${plain(firstSteps(t.first, true))}` : ''}\nKey points: ${t.keys.map(plain).join(' ')}${slides ? slides.words() : ''}`;
  const quick = ai.on ? h('div.quick', { 'aria-label': 'Ask AI about this topic' }, [['Explain it more simply', 'Explain this topic more simply, with one everyday example.'], ['Show an example question', 'Give me an example question about this topic in the style of the past papers, with a model answer that would get full marks.'], ['Quiz me', 'Quiz me on this topic: ask one short question, wait for my answer, mark it, then ask the next. Three questions.'],
    ...(language ? [language.topic] : [])].map(([label, q]) => h('button.chip', { dir: rtl(label), onclick: () => askAbout(q, `${t.title}: ${plain(t.sum)}`, t.title) }, label))) : null;

  // a few questions now, the rest on request, so the page stays short
  const list = h('div.q-list'); let shown = 0;
  const more = h('button.btn.ghost', { onclick: () => grow(more.parentNode, () => add(5)) });
  const add = n => { mine.slice(shown, shown + n).forEach(q => { const { el } = mount(q, { showTopic: false, draft: true }); list.append(el); enter(el, { y: 8 }); }); shown = Math.min(mine.length, shown + n); more.hidden = shown >= mine.length; more.textContent = `Show ${mine.length - shown} more`; };
  add(4);

  // Previous and Next stay inside the filter
  let prev, next; const said = saidOf(t.id), way = h('div.prevnext');
  const paintWay = () => {
    const list = ordered.filter(x => within(x.id)), n = list.indexOf(t); prev = list.findLast(x => ordered.indexOf(x) < at); next = list.find(x => ordered.indexOf(x) > at); spot.textContent = n < 0 ? '' : `${n + 1}/${list.length}`;
    fill(way, prev ? h('a', { href: '#/learn/' + prev.id }, icon('back', 18), h('span', h('small', 'Previous'), prev.title)) : h('span'), next ? h('a.next', { href: '#/learn/' + next.id }, h('span', h('small', 'Next'), next.title), icon('next', 18)) : null);
  };
  paintWay();
  const el = h('article.topic', mobile,
    h('header', h('h1', t.title),
      h('div.topic-meta', h('span.level', { class: t.level }, LEVELS[t.level]), marksTag(t), asked.length ? h('span', 'Asked in ', asked.map((a, i) => [i ? ', ' : '', h('a', { href: '#/papers/' + a.paper, dir: rtl(paperOf.get(a.paper).label) }, `${paperOf.get(a.paper).label} (${a.where.length > 3 ? `${a.where.length} questions` : a.where.join(', ')})`)])) : null, slides ? slides.button : t.src ? h('span', { dir: rtl(t.src) }, t.src) : null, said ? h('span', { dir: rtl(said) }, said) : null),
      h('p.sum', { html: t.sum })),
    slides?.el, quick,
    h('div.prose', { html: t.body }),
    t.first ? h('section.first', h('h2', 'Calculate this first'), h('p', { html: t.first.spot }), t.first.from ? h('p.muted', { html: t.first.from }) : null, h('div', { html: firstSteps(t.first, true) })) : null,
    h('section.keys', h('h2', 'Remember'), h('ul', t.keys.map(k => h('li', { html: k }))), h('p.hook', h('b', 'Memory trick'), h('span', { html: t.hook }))),
    t.drill ? h('section', h('h2', 'Practise with new numbers'), drillBox(drillOf.get(t.drill), true)) : null,
    mine.length ? h('section', h('h2', asked.length ? 'Exam questions on this' : 'Check yourself'), list, more) : null,
    h('footer.topic-foot', learnBtn, way));
  turn(el, t.title, t.sum);
  const [ahead, behind] = el.dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
  return { el, slides, context: text, progress() { paintBtn(); inside.ticks(); }, narrow() { inside.narrow(); grow(way, paintWay); enter(way); }, key(e) { if (e.shiftKey || e.target.closest?.('pre, .formula, .tablewrap, .select')) return;       // selecting text, or moving along a wide line
      if (e.key === ahead && next) go('learn/' + next.id); if (e.key === behind && prev) go('learn/' + prev.id); } };
}
