// The filter for what the instructor named for the exam (named in course.js). It is one switch for the whole site, in the bar beside the search: what is chosen there holds on every page, also after a reload.
import { h, icon, plural, $ } from './util.js';
import { select } from './ui.js';
import { enter } from './motion.js';
import { topics, named, narrowed, narrow } from './data.js';

/** Each part keeps its own direction: an instructor's note in Arabic beside "5 topics" in English. */
const apart = s => `\u2068${s}\u2069`;
const size = g => plural(Object.keys(g.topics).length, 'topic');
/** The dropdown for the bar. A course without named has none. All its words lie on top of each other, so it is always as wide as the longest and nothing beside it moves. */
export function filterMenu() {
  if (!named.length) return null;
  const now = () => narrowed()?.id || 'whole', options = [{ value: 'whole', label: 'All topics', hint: plural(topics.length, 'topic') }, ...named.map(g => ({ value: g.id, label: g.label, hint: `${apart(g.note)} ${apart(size(g))}` }))];
  const root = select({ label: 'Show', value: now(), options, onchange: narrow }), text = $('.clip', root), words = h('span.filter-words'); root.classList.add('filter');
  text.replaceWith(words); words.append(text, ...options.map(o => h('span', { 'aria-hidden': 'true' }, o.label))); words.before(icon('filter', 18));
  root.paint = () => { root.value = now(); root.classList.toggle('on', !!narrowed()); }; root.paint();
  addEventListener('narrow', () => { root.paint(); enter(text, { y: 5 }); });
  return root;
}
/** What the student sees now, in a sentence: "The topics the email lists. 51 topics of 64." */
export const filterNote = () => `${apart(narrowed().note)} ${apart(`${size(narrowed())} of ${topics.length}.`)}`;
