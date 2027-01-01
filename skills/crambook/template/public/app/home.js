// Home: how many past-paper marks you can already answer, then every topic in order.
import { h, fill, icon, number, plural, turn, rtl } from './util.js';
import { tick } from './ui.js';
import { enter, follow, grow, relabel, roll, sift } from './motion.js';
import { filterNote } from './filter.js';
import { offlineLine } from './offline.js';
import { moveLine } from './move.js';
import { course, chapters, ordered, topics, exams, complete, marksOf, totalMarks, learnedMarks, learnedCount, isLearned, setLearned, mistakeList, named, narrowed, within, round, LEVELS } from './data.js';

export const marksTag = t => { const m = marksOf.get(t.id); return m >= 0.25 ? h('span.marks', { title: complete.length > 1 ? 'Average marks on past papers' : 'Marks on the past paper' }, h('mark', number(round(m) || 0.5)), round(m) === 1 ? ' mark' : ' marks') : null; };

export function home(root) {
  const said = h('p.strip-said', { 'aria-live': 'polite' }), next = h('div.row.home-go'), hasPapers = totalMarks > 0;
  // these stay, and only their words change, so nothing is built again when a topic is ticked
  const got = h('b'), goOn = h('a.btn.big'), other = h('a.btn.ghost.big'), say = (link, href, ...words) => { const text = h('span', ...words); link.href = href; if (link.textContent !== text.textContent) relabel(link, () => fill(link, text)); };

  const lists = chapters.map(c => {
    const count = h('span.chapter-done'), rows = c.topics.map(t => {
      const box = h('button.tickbox', { role: 'checkbox', 'aria-label': `Learned: ${t.title}`, onclick: () => setLearned(t.id, !isLearned(t.id)) }, tick());
      return { t, box, li: h('li', box, h('a', { href: '#/learn/' + t.id }, h('span.topic-line', h('b', t.title), h('small', { html: t.sum })), h('span.topic-tags', h('span.level', { class: t.level }, LEVELS[t.level]), marksTag(t)))) };
    });
    const el = turn(h('section.chapter', h('div.chapter-head', h('span.chapter-n', { 'aria-hidden': 'true' }, String(c.n)), h('h3', c.title), count, c.blurb ? h('p', c.blurb) : null), follow(h('ul.topics', rows.map(r => r.li)), 'li')), c.title, c.blurb, ...c.topics.map(t => `${t.title} ${t.sum}`));
    const kept = () => ({ el, rows: rows.map(r => [r.li, within(r.t.id)]) });
    return { el, kept, paint() { const here = c.topics.filter(t => within(t.id)), done = here.filter(t => isLearned(t.id)).length; if (!here.length) return; roll(count, `${done}/${here.length}`); count.setAttribute('aria-label', `${done} of ${here.length} learned`); el.classList.toggle('all', done === here.length); rows.forEach(({ t, box, li }) => { const on = isLearned(t.id); box.setAttribute('aria-checked', String(on)); li.classList.toggle('done', on); }); } };
  });

  const paint = () => {
    const todo = ordered.find(t => within(t.id) && !isLearned(t.id)), done = learnedCount(), wrong = mistakeList().length;
    roll(got, hasPapers ? number(round(learnedMarks(topics))) : done);
    grow(next, () => {
      todo ? say(goOn, '#/learn/' + todo.id, ...(done ? ['Continue with ', h('bdi', todo.title)] : ['Start with the first topic'])) : exams.length ? say(goOn, '#/papers', 'Sit a past paper') : say(goOn, '#/practice', 'Practise questions');
      wrong ? say(other, '#/practice/mistakes', `Fix ${plural(wrong, 'mistake')}`) : say(other, '#/sheet', 'Open the cram sheet');
    });
    lists.forEach(l => l.paint());
  };
  // the filter in the bar: all topics, or only what the instructor named
  const about = h('p.muted'), tell = () => fill(about, narrowed() ? filterNote() : exams.length ? ['A ', h('mark', 'highlight'), ' means it was asked on a past paper. ', course.similarity === 'high' ? 'Exams in this course repeat a lot, so know those first.' : ''] : '');
  tell(); lists.forEach(l => { const { el, rows } = l.kept(); el.hidden = !rows.some(r => r[1]); rows.forEach(([li, on]) => { li.hidden = !on; }); });
  next.append(goOn, other);
  fill(said, hasPapers ? ['The topics you have learned were worth ', got, ` of ${number(round(totalMarks))} marks on `, ...(complete.length > 1 ? ['an average past paper'] : exams.length > 1 ? ['the past paper ', h('bdi', complete[0].title)] : ['the past paper']), '.'] : ['You have learned ', got, ` of ${topics.length} topics.`]);
  root.append(h('div.home-top', h('h1', { dir: rtl(`${course.name} ${course.exam}`) }, h('bdi', course.name), ' ', h('bdi', course.exam.toLowerCase())), said, next),
    h('section.home-topics', h('h2', 'Topics'), named.length || exams.length ? about : null, lists.map(l => l.el)),
    course.credit ? h('p.credit', { dir: rtl(course.credit) }, course.credit) : '', offlineLine(), moveLine());
  paint();
  return { progress: paint, narrow() { grow(about, tell); enter(about); sift(lists.map(l => l.kept())); paint(); }, context: () => `The list of all topics. Learned: ${ordered.filter(t => isLearned(t.id)).map(t => t.title).join(', ') || 'none yet'}. Not learned yet: ${ordered.filter(t => !isLearned(t.id)).map(t => `${t.title} (${LEVELS[t.level]})`).join(', ')}.` };
}
