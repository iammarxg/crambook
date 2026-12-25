// The cram sheet: every topic in a few lines, and every "list the…" question with its answer. Read it the night before, or cover it and test yourself.
import { h, icon, store, plain, turn, rtl, go, $, $$ } from './util.js';
import { segmented, toggle } from './ui.js';
import { chapters, topics, topicOf, questionOf, paperOf, lists, equationsOf } from './data.js';
import { marksTag } from './home.js';
import { topicPicker } from './practice.js';
import { enter } from './motion.js';

export function sheet(root, [tab]) {
  if (!lists.length) { root.append(h('h1', 'Cram sheet')); keyPoints(root); return { title: 'Cram sheet' }; }
  const known = v => (v === 'lists' ? 'lists' : 'points'), body = h('div.sheet-body'); let now = known(tab);
  const tabs = segmented({ label: 'Kind of cram sheet', value: now, options: [{ value: 'points', label: 'Key points' }, { value: 'lists', label: 'List questions' }], onchange: v => go(v === 'lists' ? 'sheet/lists' : 'sheet') });
  const paint = () => { body.replaceChildren(); keyPoints(body, now === 'lists'); };
  root.append(h('h1', 'Cram sheet'), tabs, body); paint();
  return { title: 'Cram sheet', update([to]) { to = known(to); if (to === now) return true; now = to; tabs.set(to); paint(); for (const el of body.children) enter(el, { x: to === 'lists' ? 20 : -20 }); return true; } };
}

/** The key points of every topic. asked: the questions that want a list, instead. Both have the same filters and can be covered. */
function keyPoints(root, asked = false) {
  // "SV = EV − PV" in two parts, so that covering it leaves the name to answer from
  const equation = ([html, caption]) => {
    const at = html.indexOf(' = '), mark = at > 0 && html.lastIndexOf('<mark>', at) > html.lastIndexOf('</mark>', at);
    const [name, rest] = at > 0 ? [html.slice(0, at).trim() + (mark ? '</mark>' : ''), (mark ? '<mark>' : '') + html.slice(at + 3).trim()] : ['', html];
    return h('li', h('div', name ? h('span.eq-name', { html: name + ' = ' }) : null, h('span', { html: rest })), caption ? h('small', { html: caption }) : null);
  };
  // "C not given?" stays readable when the points are covered; what to do about it is hidden
  const hidden = first => h('li.eq-first', h('span.eq-name', { html: first.missing + ' not given? ' }), first.steps.map(s => h('div', { html: [].concat(s)[0] })), h('div', 'Then ', h('span', { html: [].concat(first.into)[0] })));
  const has = l => topics.some(t => t.level === l), body = h('div.sheet');               // without past papers there may be no must-know topics
  const options = [...(has('must') ? [{ value: 'must', label: 'Must know' }] : []), { value: 'exam', label: has('must') ? 'Must and likely' : 'Likely' }, { value: 'all', label: 'Everything' }];
  let level = store.get('sheet', 'exam'); if (!options.some(o => o.value === level)) level = 'exam';
  const any = !asked && topics.some(t => equationsOf(t).length); let only = any && store.get('sheet-equations', false);
  const topic = topicPicker({ value: store.get('sheet-topics', []), onchange: v => { store.set('sheet-topics', v); redo(); } });        // to read or print only some chapters
  /** One question that wants a list. The number of parts stays readable when they are covered: in the exam, count that you have them all. */
  const listed = l => { const t = topicOf.get(l.topic), papers = (l.asked || []).map(id => questionOf.get(id)), parts = l.items.length;
    return h('div.sheet-topic.sheet-list', h('div.sheet-head', h('h3', { dir: rtl(l.q) }, h('a', { href: '#/learn/' + t.id, html: l.q })), h('span.sheet-n', l.order ? `${parts} in order` : l.any ? `any ${l.any} of ${parts}` : String(parts))),
      papers.length ? h('p.sheet-asked', papers.map(q => h('span.asked', { dir: rtl(paperOf.get(q.paper).label) }, `${paperOf.get(q.paper).label}, ${q.n}`))) : null,
      h(l.order ? 'ol' : 'ul', l.items.map(x => { const [name, what] = [].concat(x); return h('li', { html: `<b>${name}</b>${what ? ': ' + what : ''}` }); })), l.hook ? h('p.sheet-hook', { html: l.hook }) : null); };
  const paint = () => {
    const some = topic.value, keep = t => (!some.length || some.includes(t.id)) && (level === 'all' || t.level === 'must' || (level === 'exam' && t.level === 'likely')) && (!only || equationsOf(t).length);
    body.classList.toggle('equations', only);
    if (asked) body.replaceChildren(...chapters.map(c => ({ c, list: c.topics.filter(keep).flatMap(t => lists.filter(l => l.topic === t.id)) })).filter(x => x.list.length).map(({ c, list }) => h('section', h('h2', c.title), list.map(listed))));
    else body.replaceChildren(...chapters.map(c => ({ c, list: c.topics.filter(keep) })).filter(x => x.list.length).map(({ c, list }) => h('section', h('h2', c.title), list.map(t => h('div.sheet-topic', h('div.sheet-head', h('h3', h('a', { href: '#/learn/' + t.id }, t.title)), marksTag(t)), h('ul', only ? [equationsOf(t).map(equation), t.first ? hidden(t.first) : null] : t.keys.map(k => h('li', { html: k }))), only ? null : h('p.sheet-hook', { html: t.hook }))))));
    if (!body.childElementCount) body.append(h('p.muted', only ? 'There are no equations in these topics. Choose more topics above.' : asked ? 'There are no list questions in these topics. Choose more topics above.' : 'There is nothing of this kind in these topics. Choose more above.'));
    else if (only && $('.eq-first', body)) body.prepend(h('p.note', h('b', 'A letter has no number in the question?'), ' Find the equation that starts with that letter. Do it first, then put the result in.'));
    turn(body, ...topics.map(t => t.title));
  };
  // covered points: say each one from memory, then tap it to check
  let covered = false;
  const cover = on => { covered = on; body.classList.toggle('cover', on); $$('li', body).forEach(li => { li.classList.remove('shown'); if (on) { li.tabIndex = 0; li.setAttribute('aria-label', `${only ? plain($('.eq-name', li)?.innerHTML || '') + ' covered' : 'Covered point'}. Press Enter to show it.`); } else { li.removeAttribute('tabindex'); li.removeAttribute('aria-label'); } }); };
  const show = li => { if (!covered || !li || li.classList.contains('shown')) return; li.classList.add('shown'); li.removeAttribute('aria-label'); };
  body.addEventListener('click', e => show(e.target.closest('li')));
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li')) { e.preventDefault(); show(e.target); } });
  const redo = () => { paint(); if (covered) cover(true); enter(body, { y: 8 }); };
  root.append(h('p.lead', asked ? 'Every “list the…” and “what are the types of…” question, with its answer. The number says how many parts you need. To test yourself, cover the answers, say each one, then tap it to check.' : 'The whole course in key points. Read it the night before. To test yourself, cover the points, say each one, then tap it to check.'),
    h('div.sheet-tools', segmented({ label: 'Topics', value: level, options, onchange: v => { level = v; store.set('sheet', v); redo(); } }), topics.length > 1 ? topic : null,
      h('div', any ? toggle('Equations only', only, on => { only = on; store.set('sheet-equations', on); redo(); }) : null,
      toggle(asked ? 'Cover the answers' : 'Cover the points', false, cover), h('button.btn.ghost', { onclick: () => print() }, icon('print', 18), 'Print'))), body);
  paint();
}
