// The cram sheet: every topic in a few lines. Read it the night before, or cover the points and test yourself.
import { h, icon, store, plain, turn, $, $$ } from './util.js';
import { segmented, toggle } from './ui.js';
import { chapters, topics, equationsOf } from './data.js';
import { marksTag } from './home.js';
import { topicPicker } from './practice.js';
import { enter } from './motion.js';

export function sheet(root) {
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
  const any = topics.some(t => equationsOf(t).length); let only = any && store.get('sheet-equations', false);
  const topic = topicPicker({ value: store.get('sheet-topics', []), onchange: v => { store.set('sheet-topics', v); redo(); } });        // to read or print only some chapters
  const paint = () => {
    const some = topic.value, keep = t => (!some.length || some.includes(t.id)) && (level === 'all' || t.level === 'must' || (level === 'exam' && t.level === 'likely')) && (!only || equationsOf(t).length);
    body.classList.toggle('equations', only);
    body.replaceChildren(...chapters.map(c => ({ c, list: c.topics.filter(keep) })).filter(x => x.list.length).map(({ c, list }) => h('section', h('h2', c.title), list.map(t => h('div.sheet-topic', h('div.sheet-head', h('h3', h('a', { href: '#/learn/' + t.id }, t.title)), marksTag(t)), h('ul', only ? [equationsOf(t).map(equation), t.first ? hidden(t.first) : null] : t.keys.map(k => h('li', { html: k }))), only ? null : h('p.sheet-hook', { html: t.hook }))))));
    if (!body.childElementCount) body.append(h('p.muted', only ? 'There are no equations in these topics. Choose more topics above.' : 'There is nothing of this kind in these topics. Choose more above.'));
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
  root.append(h('h1', 'Cram sheet'), h('p.lead', 'The whole course in key points. Read it the night before. To test yourself, cover the points, say each one, then tap it to check.'),
    h('div.sheet-tools', segmented({ label: 'Topics', value: level, options, onchange: v => { level = v; store.set('sheet', v); redo(); } }), topics.length > 1 ? topic : null,
      h('div', any ? toggle('Equations only', only, on => { only = on; store.set('sheet-equations', on); redo(); }) : null,
      toggle('Cover the points', false, cover), h('button.btn.ghost', { onclick: () => print() }, icon('print', 18), 'Print'))), body);
  paint();
  return { title: 'Cram sheet' };
}
