// The cram sheet: every topic in a few lines, every "list the…" question, and every "compare X and Y" as a table. Read it the night before, or cover it and test yourself.
import { h, icon, store, plain, turn, rtl, go, $, $$ } from './util.js';
import { segmented, toggle } from './ui.js';
import { chapters, topics, topicOf, questionOf, paperOf, lists, comparisons, equationsOf, narrowed, within } from './data.js';
import { marksTag } from './home.js';
import { topicPicker } from './practice.js';
import { enter } from './motion.js';
import { filterNote } from './filter.js';

/** The tabs. One without anything in it is not shown, and with only the key points there are no tabs. */
const KINDS = [
  { value: 'points', label: 'Key points', cover: 'Cover the points', none: 'There is nothing of this kind in these topics. Choose more above.', about: 'The whole course in key points.', lead: 'Read it the night before. To test yourself, cover the points, say each one, then tap it to check.' },
  { value: 'lists', label: 'List questions', from: lists, cover: 'Cover the answers', none: 'There are no list questions in these topics. Choose more topics above.', about: 'Every “list the…” and “what are the types of…” question, with its answer.', lead: 'The number says how many parts you need. To test yourself, cover the answers, say each one, then tap it to check.' },
  { value: 'comparisons', label: 'Comparisons', from: comparisons, cover: 'Cover the answers', none: 'There are no comparisons in these topics. Choose more topics above.', about: 'Every “compare X and Y” question.', lead: 'Each row is one difference you can write. To test yourself, cover the answers, say each one, then tap it to check.' }
].filter(k => !k.from || k.from.length);

export function sheet(root, [tab]) {
  const place = v => Math.max(0, KINDS.findIndex(k => k.value === v)), body = h('div.sheet-body'); let now = place(tab);
  const tabs = KINDS.length > 1 ? segmented({ label: 'Kind of cram sheet', value: KINDS[now].value, options: KINDS, onchange: v => go(v === 'points' ? 'sheet' : 'sheet/' + v) }) : null;
  const paint = covered => { body.replaceChildren(); view(body, KINDS[now], covered); };
  root.append(h('h1', 'Cram sheet'), tabs || '', body); paint();
  return { title: 'Cram sheet', narrow() { paint(body.querySelector('.sheet')?.classList.contains('cover')); for (const el of body.children) enter(el, { y: 8 }); }, update([to]) { to = place(to); if (to === now) return true; const side = Math.sign(to - now); now = to; tabs.set(KINDS[to].value); paint(); for (const el of body.children) enter(el, { x: side * 20 }); return true; } };
}

/** One tab. All have the same filters and can be covered. */
function view(root, kind, start = false) {
  const asked = !!kind.from;
  // "SV = EV − PV" in two parts, so that covering it leaves the name to answer from
  const equation = ([html, caption]) => {
    const at = html.indexOf(' = '), mark = at > 0 && html.lastIndexOf('<mark>', at) > html.lastIndexOf('</mark>', at);
    const [name, rest] = at > 0 ? [html.slice(0, at).trim() + (mark ? '</mark>' : ''), (mark ? '<mark>' : '') + html.slice(at + 3).trim()] : ['', html];
    return h('li', h('div', name ? h('span.eq-name', { html: name + ' = ' }) : null, h('span', { html: rest })), caption ? h('small', { html: caption }) : null);
  };
  // "C not given?" stays readable when the points are covered; what to do about it is hidden
  const hidden = first => h('li.eq-first', h('span.eq-name', { html: first.missing + '<bdi dir="ltr"> not given? </bdi>' }), first.steps.map(s => h('div', { html: [].concat(s)[0] })), h('div', 'Then ', h('span', { html: [].concat(first.into)[0] })));
  const has = l => topics.some(t => t.level === l), body = h('div.sheet');               // without past papers there may be no must-know topics
  const options = [...(has('must') ? [{ value: 'must', label: 'Must know' }] : []), { value: 'exam', label: has('must') ? '+ Good to know' : 'Good to know' }, { value: 'all', label: 'Everything' }];
  let level = store.get('sheet', 'exam'); if (!options.some(o => o.value === level)) level = 'exam';
  const any = !asked && topics.some(t => within(t.id) && equationsOf(t).length); let only = any && store.get('sheet-equations', false);
  const topic = topicPicker({ value: store.get('sheet-topics', []), onchange: v => { store.set('sheet-topics', v); redo(); }, has: asked ? t => kind.from.some(l => l.topic === t.id) : undefined });        // to read or print only some chapters
  /** One question that wants a list. The number of parts stays readable when they are covered: in the exam, count that you have them all. */
  const listed = l => { const parts = l.items.length;
    return question(l, 'sheet-list', l.order ? `${parts} in order` : l.any ? `any ${l.any} of ${parts}` : String(parts), h(l.order ? 'ol' : 'ul', l.items.map(x => { const [name, what] = [].concat(x); return h('li', { html: `<b>${name}</b>${what ? ': ' + what : ''}` }); }))); };
  /** Things side by side. What a row is about stays readable when the answers are covered. On a phone, two things stay side by side and three or more become cards. */
  const compared = c => { const cell = s => h('div.cell', { html: s });
    return question(c, 'sheet-compare', null, h('div.tablewrap', h('table', { class: c.sides.length === 2 ? 'two' : '' }, h('thead', h('tr', h('td'), c.sides.map(s => h('th', { scope: 'col', html: s })))),
      h('tbody', c.rows.map(([about, ...sides]) => h('tr', h('th', { scope: 'row', html: about }), sides.map((s, i) => h('td', { 'data-label': plain(c.sides[i]) }, cell(s))))), c.same ? h('tr.same', h('th', { scope: 'row' }, 'The same'), h('td', { colspan: String(c.sides.length) }, cell(c.same))) : null)))); };
  const question = (l, cls, n, answer) => { const t = topicOf.get(l.topic), papers = (l.asked || []).map(id => questionOf.get(id));
    return h('div.sheet-topic', { class: cls }, h('div.sheet-head', h('h3', { dir: rtl(l.q) }, h('a', { href: '#/learn/' + t.id, html: l.q })), n ? h('span.sheet-n', n) : null),
      papers.length ? h('p.sheet-asked', papers.map(q => h('span.asked', { dir: rtl(paperOf.get(q.paper).label) }, `${paperOf.get(q.paper).label}, ${q.n}`))) : null,
      answer, l.hook ? h('p.sheet-hook', { html: l.hook }) : null); };
  const paint = () => {
    const some = topic.value, keep = t => within(t.id) && (!some.length || some.includes(t.id)) && (narrowed() || level === 'all' || t.level === 'must' || (level === 'exam' && t.level === 'likely')) && (!only || equationsOf(t).length);
    body.classList.toggle('equations', only);
    if (asked) body.replaceChildren(...chapters.map(c => ({ c, list: c.topics.filter(keep).flatMap(t => kind.from.filter(l => l.topic === t.id)) })).filter(x => x.list.length).map(({ c, list }) => h('section', h('h2', c.title), list.map(kind.value === 'lists' ? listed : compared))));
    else body.replaceChildren(...chapters.map(c => ({ c, list: c.topics.filter(keep) })).filter(x => x.list.length).map(({ c, list }) => h('section', h('h2', c.title), list.map(t => h('div.sheet-topic', h('div.sheet-head', h('h3', h('a', { href: '#/learn/' + t.id }, t.title)), marksTag(t)), h('ul', only ? [equationsOf(t).map(equation), t.first ? hidden(t.first) : null] : t.keys.map(k => h('li', { html: k }))), only ? null : h('p.sheet-hook', { html: t.hook }))))));
    if (!body.childElementCount) body.append(h('p.muted', only ? 'There are no equations in these topics. Choose more topics above.' : kind.none));
    else if (only && $('.eq-first', body)) body.prepend(h('p.note', { dir: 'ltr' }, h('b', 'A letter has no number in the question?'), ' Find the equation that starts with that letter. Do it first, then put the result in.'));
    turn(body, ...topics.map(t => t.title));
  };
  // covered points: say each one from memory, then tap it to check
  let covered = false;
  const PART = 'li, .cell', name = part => (only ? plain($('.eq-name', part)?.innerHTML || '') + ' covered' : part.matches('.cell') ? `Covered: ${[$('th', part.closest('tr')).textContent, part.parentNode.dataset.label].filter(Boolean).join(', ')}` : 'Covered point');
  const cover = on => { covered = on; body.classList.toggle('cover', on); $$(PART, body).forEach(part => { part.classList.remove('shown'); if (on) { part.tabIndex = 0; if (part.matches('.cell')) part.setAttribute('role', 'button'); part.setAttribute('aria-label', `${name(part)}. Press Enter to show it.`); } else for (const a of ['tabindex', 'aria-label', 'role']) part.removeAttribute(a); }); };
  const show = part => { if (!covered || !part || part.classList.contains('shown')) return; part.classList.add('shown'); part.removeAttribute('aria-label'); part.removeAttribute('role'); };
  body.addEventListener('click', e => show(e.target.closest(PART)));
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches(PART)) { e.preventDefault(); show(e.target); } });
  const redo = () => { paint(); if (covered) cover(true); enter(body, { y: 8 }); };
  // what the instructor named is shown in full: our own three levels are for the whole course
  root.append(h('p.lead', narrowed() ? filterNote() : kind.about, ' ', kind.lead),
    h('div.sheet-tools', narrowed() ? null : segmented({ label: 'Topics', value: level, options, onchange: v => { level = v; store.set('sheet', v); redo(); } }), topics.filter(t => within(t.id)).length > 1 ? topic : null,
      h('div', any ? toggle('Equations only', only, on => { only = on; store.set('sheet-equations', on); redo(); }) : null,
      toggle(kind.cover, start, cover), h('button.btn.ghost', { onclick: () => print() }, icon('print', 18), 'Print'))), body);
  paint(); if (start) cover(true);                                       // the filter was changed while the points were covered
}
