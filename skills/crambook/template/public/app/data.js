// The course, indexed, and this student's progress.
import course from '../course/course.js';
import topics from '../course/topics.js';
import questions from '../course/questions.js';
import exams from '../course/exams.js';
import drills from '../course/drills.js';
import originals from '../course/originals.js';
import lists from '../course/lists.js';
import comparisons from '../course/comparisons.js';
import decks from '../course/slides.js';
import { store, plain } from './util.js';
import { identity } from './check.js';
export { course, topics, questions, exams, drills, originals, lists, comparisons, decks };

export const topicOf = new Map(topics.map(t => [t.id, t]));
export const questionOf = new Map(questions.map(q => [q.id, q]));
export const drillOf = new Map(drills.map(d => [d.id, d]));
export const paperOf = new Map(course.papers.map(p => [p.id, p]));
/** The real slides of a topic: [{ n, file, size, words, name: 'Ch 2, slide 4' }]. Only topics that have some are in it. */
export const slidesOf = new Map(); for (const d of decks) for (const s of d.slides) for (const t of s.topics) { if (!slidesOf.has(t)) slidesOf.set(t, []); slidesOf.get(t).push({ ...s, words: String(s.words || ''), name: `${d.title}, ${d.page ? 'page' : 'slide'} ${s.n}` }); }
export const LEVELS = { must: 'Must know', likely: 'Good to know', extra: 'Read once' };
export const TYPE_NAMES = { tf: 'True or false', mcq: 'Multiple choice', multi: 'Choose several', fill: 'Fill in the blank', match: 'Matching', calc: 'Calculation', short: 'Written answer' };

export const chapters = course.chapters.map((c, i) => ({ ...c, n: i + 1, topics: topics.filter(t => t.ch === c.id) }));
export const ordered = chapters.flatMap(c => c.topics);
/** Buttons that explain in the student's own language: course.explainIn ('French'), or arabic: true on older sites. [label, what the AI is asked]. */
const own = course.explainIn || (course.arabic ? 'Arabic' : '');
export const mine = !own ? null : own === 'Arabic' ? { here: ['بالعربي', 'اشرح هذا بالعربي باختصار، مع إبقاء المصطلحات بالإنجليزية.'], topic: ['اشرحها بالعربي', 'اشرح هذا الموضوع بالعربي بشكل مبسط، مع إبقاء المصطلحات والمعادلات بالإنجليزية.'] }
  : { here: [`In ${own}`, `Explain this briefly in ${own}. Keep the technical terms as they are in the exam.`], topic: [`Explain it in ${own}`, `Explain this topic simply in ${own}. Keep the technical terms and formulas as they are in the exam.`] };
/** A topic's equations, [html, caption] each: its own eqs, else every formula() in its explanation. A line break starts a new one. */
export const equationsOf = t => (t.eqs ? t.eqs.map(e => [].concat(e)) : [...t.body.matchAll(/<div class="formula"><div>([\s\S]*?)<\/div>(?:<small>([\s\S]*?)<\/small>)?<\/div>/g)].flatMap(m => m[1].split(/<br\s*\/?>/).map((e, i, all) => [e, i === all.length - 1 ? m[2] : ''])));
/** What a calculation needs: its own list of equations and topic ids, else those of its topic (or of the topic its hidden step belongs to). */
export const equationsFor = q => (q.equations || [typeof q.first === 'string' ? q.first : q.topic].filter(id => topicOf.has(id))).flatMap(e => (topicOf.has(e) ? equationsOf(topicOf.get(e)) : [[].concat(e)]));
export const chapterOf = t => chapters.find(c => c.id === t.ch);

/* What the instructor named for the exam, and the filter that shows only that (filter.js). lines: the instructor's own words, each with its topics. topics: the same the other way round. */
export const named = (course.named || []).map(g => ({ ...g, topics: Object.fromEntries(Object.entries(g.lines).flatMap(([words, ids]) => ids.map(id => [id, words])).reverse()) }));       // reverse: of two lines, the first one counts
const groupOf = id => named.find(g => g.id === id) || null;
let group = groupOf(store.get('named', ''));
/** The group that is chosen, or null for the whole course. */
export const narrowed = () => group;
export const within = id => !group || Object.hasOwn(group.topics, id);
const choose = to => { if (to !== group) { group = to; dispatchEvent(new Event('narrow')); } };
export function narrow(id) { const to = groupOf(id); store.set('named', to ? to.id : ''); choose(to); }
// from another tab. It is not written again: a tab that was opened before the group existed would take it away from all the others
addEventListener('storage', e => { if (e.key === `${course.id}.named`) choose(groupOf(store.get('named', ''))); });
/** Where the instructor named a topic: the last group that has it, since that is the narrowest one. */
export const saidOf = id => { const g = named.findLast(x => Object.hasOwn(x.topics, id)); return g && `${g.said}: “${g.topics[id]}”`; };

/* How many marks a topic gets on an average past paper: worked out from the printed marks of complete papers, never guessed.
   A paper that is only partly there, or without printed marks, shows that something was asked, but not for how many marks. */
export const complete = exams.filter(e => !e.part && !e.unmarked);
const papers = Math.max(1, complete.length), counts = new Set(complete.map(e => e.id));
export const marksOf = new Map(topics.map(t => [t.id, 0]));
export const askedIn = new Map(topics.map(t => [t.id, []]));        // [{ paper, marks, where: ['Q1.3'] }]
for (const q of questions) {
  if (!q.paper || !marksOf.has(q.topic)) continue;
  if (counts.has(q.paper)) marksOf.set(q.topic, marksOf.get(q.topic) + q.marks / papers);
  const list = askedIn.get(q.topic); let entry = list.find(a => a.paper === q.paper);
  if (!entry) list.push(entry = { paper: q.paper, marks: 0, where: [] });
  entry.marks += q.marks || 0; entry.where.push(q.n);
}
/* The same question came on two papers: each paper keeps its own, with its marks. Everywhere else it is shown once. */
const twins = new Map(), age = q => course.papers.findIndex(p => p.id === q?.paper); {          // id → all that ask the same
  const seen = new Map(); for (const q of questions) if (q.paper) { const key = identity(q); seen.set(key, [...seen.get(key) || [], q.id]); }
  for (const all of seen.values()) if (all.length > 1) for (const id of all) twins.set(id, all);
}
/** A list in which each question is only once: from the newest paper that is in the list. */
export function once(list) {
  const best = new Map(); for (const q of list) { const all = twins.get(q.id); if (all && age(best.get(all)) < age(q)) best.set(all, q); }
  return list.filter(q => !twins.has(q.id) || best.get(twins.get(q.id)) === q);
}
for (const list of askedIn.values()) list.sort((a, b) => course.papers.findIndex(p => p.id === a.paper) - course.papers.findIndex(p => p.id === b.paper));
export const totalMarks = [...marksOf.values()].reduce((a, b) => a + b, 0);
/** An average is shown in halves, the marks of a single paper as they are printed. */
export const round = n => (complete.length > 1 ? Math.round(n * 2) / 2 : exact(n));
/** The marks for a part of a question: in halves, or in quarters when the question itself is worth 1.25 or 0.5. Never more than there are. */
export const earned = (share, marks) => { const step = marks >= 1 && Number.isInteger(marks * 2) ? 2 : 4; return share >= 0.99 ? marks : Math.min(marks, Math.round(share * marks * step) / step); };
export const exact = n => Math.round(n * 100) / 100;

/* ---------- progress ----------
   Read again before every change, and when another tab changes it, so two open tabs never undo each other's work. */
const changed = () => dispatchEvent(new Event('progress'));
let learned = {}, answers = {}, mistakes = {}, boxes = {};
const unsaved = new Map();      // the browser's storage is full: these entries are newer on screen than what is saved. Only these, because another tab may have saved others since
const keep = (key, value, ...ids) => { if (store.set(key, value)) return unsaved.delete(key); if (!unsaved.size) dispatchEvent(new Event('unsaved')); const mine = unsaved.get(key) || new Map(); unsaved.set(key, mine); for (const id of ids) mine.set(id, value[id]); };
const saved = (key, now) => { const all = store.get(key, now); for (const [id, v] of unsaved.get(key) || []) if (v === undefined) delete all[id]; else all[id] = v; return all; };
const read = () => { learned = saved('learned', learned); answers = saved('answers', answers); mistakes = saved('mistakes', mistakes); boxes = saved('cards', boxes); };
read();
addEventListener('storage', e => { if (['learned', 'answers', 'mistakes', 'cards'].some(k => e.key === `${course.id}.${k}`)) { read(); changed(); } });
/** What is true on the screen now, also when the storage had no room for it (move.js). */
export const now = () => { read(); return { learned, answers, mistakes, cards: boxes }; };
/** All of it was just saved as it is on the screen, so nothing here is newer any more. */
export const isSaved = key => unsaved.delete(key);
export const isLearned = id => !!learned[id];
export function setLearned(id, on) { read(); if (on) learned[id] = Date.now(); else delete learned[id]; keep('learned', learned, id); changed(); }
export const learnedCount = () => topics.filter(t => learned[t.id]).length;
export const learnedMarks = list => list.reduce((sum, t) => sum + (learned[t.id] ? marksOf.get(t.id) : 0), 0);

/* answers: { questionId: { ok, n } }. Mistakes keep AI-written questions whole, so they can be asked again. */
export function record(q, ok) {
  read();
  if (!q.drill) {
    answers[q.id] = { ok, n: (answers[q.id]?.n || 0) + 1, topic: q.topic };
    const ids = Object.keys(answers); if (ids.length > 800) ids.filter(i => !questionOf.has(i)).slice(0, 200).forEach(i => delete answers[i]);
    keep('answers', answers, q.id);
    const all = twins.get(q.id) || [q.id]; if (ok) for (const id of all) delete mistakes[id]; else mistakes[q.id] = questionOf.has(q.id) ? 1 : q;
    keep('mistakes', mistakes, ...all);
  }
  changed();
}
export const lastAnswer = id => answers[id];
/** Is this a word of the course, such as "interval"? Then typing it for "internal" is a wrong answer and no spelling mistake. */
let words = null;
export const isTerm = w => (words ||= new Set(topics.flatMap(t => plain([t.title, t.sum, t.body, ...t.keys, ...(t.terms || []).flat()].join(' ')).toLowerCase().match(/\p{L}{5,}/gu) || []))).has(w);
export const mistakeList = () => once(Object.entries(mistakes).map(([id, q]) => questionOf.get(id) || (q === 1 ? null : q)).filter(q => q && Object.hasOwn(TYPE_NAMES, q.type) && within(q.topic)));
/** Topics the student gets wrong, worst first. */
export function weakTopics() {
  const by = {};
  for (const a of Object.values(answers)) if (topicOf.has(a.topic) && within(a.topic)) { const t = by[a.topic] ||= { right: 0, total: 0 }; t.total++; if (a.ok) t.right++; }
  return Object.entries(by).filter(([, s]) => s.right < s.total).map(([id, s]) => ({ topic: topicOf.get(id), ...s, share: s.right / s.total })).sort((a, b) => a.share - b.share || b.total - a.total);
}

/* flashcards: Leitner boxes 0–3. A card in a higher box comes back later. */
export const cards = topics.flatMap(t => (t.terms || []).map(([term, meaning]) => ({ id: `${t.id}:${plain(term.replace(/<\/?sup>/g, ''))}`, term, meaning, topic: t.id })));
const WAIT = [0, 10 * 60e3, 4 * 3600e3, 20 * 3600e3];
export const cardBox = id => boxes[id]?.box || 0;
export const isDue = id => !boxes[id] || Date.now() < boxes[id].at || Date.now() >= boxes[id].at + (WAIT[boxes[id].box] || 0);          // the first one: the clock of the computer was set back
export function rateCard(id, knew) { read(); boxes[id] = { box: knew ? Math.min(3, cardBox(id) + 1) : 0, at: Date.now() }; keep('cards', boxes, id); changed(); }
