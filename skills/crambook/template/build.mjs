// Checks the course files and writes what the Worker and the page need from them.
//   node build.mjs [folder]          check, then write what the settings ask for: worker/knowledge.js, public/index.html, public/ai/, dist/
//   node build.mjs --check [folder]  only check
//   node build.mjs --strict          also stop when the writing needs fixing (quality.mjs). Must pass before a site is handed over
// `wrangler dev` and `wrangler deploy` run this first, so a broken course never goes live.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { quality, flat } from './quality.mjs';
import { BLANK, answersOf } from './public/app/check.js';
import { pack } from './pack.mjs';
import { icon as drawing } from './icon.mjs';
import { PRESETS } from './worker/ai.js';
import { slidesIn } from './slides.mjs';

const args = process.argv.slice(2), checkOnly = args.includes('--check'), strict = args.includes('--strict');
const root = path.resolve(args.find(a => !a.startsWith('--')) || path.dirname(process.argv[1]));
const load = async f => (await import(pathToFileURL(path.join(root, 'public/course', f + '.js')))).default;
const problems = [], warnings = [];
const bad = (where, what) => problems.push(`${where}: ${what}`), warn = (where, what) => warnings.push(`${where}: ${what}`);

const [course, topics, questions, exams, drills] = await Promise.all(['course', 'topics', 'questions', 'exams', 'drills'].map(load));
const originals = existsSync(path.join(root, 'public/course/originals.js')) ? await load('originals') : (bad('originals.js', 'is missing in public/course/. Put it there with: node <skill>/scripts/site.mjs update <site folder>'), []);
const lists = existsSync(path.join(root, 'public/course/lists.js')) ? await load('lists') : (bad('lists.js', 'is missing in public/course/. Put it there with: node <skill>/scripts/site.mjs update <site folder>'), []);
const comparisons = existsSync(path.join(root, 'public/course/comparisons.js')) ? await load('comparisons') : (bad('comparisons.js', 'is missing in public/course/. Put it there with: node <skill>/scripts/site.mjs update <site folder>'), []);
const decks = existsSync(path.join(root, 'public/course/slides.js')) ? await load('slides') : (bad('slides.js', 'is missing in public/course/. Put it there with: node <skill>/scripts/site.mjs update <site folder>'), []);
for (const k of ['id', 'code', 'short', 'name', 'exam']) if (!course[k]) bad('course', `has no ${k}`);
for (const [k, what] of [['chapters', 'a list'], ['papers', 'a list, or [] when there are none']]) if (!Array.isArray(course[k])) { bad('course', `needs ${k}: ${what}`); course[k] = []; }
const chapters = new Set(course.chapters.map(c => c.id)), papers = new Set(course.papers.map(p => p.id));
const topicIds = new Set(topics.map(t => t.id)), drillIds = new Set(drills.map(d => d.id)), questionById = new Map(questions.map(q => [q.id, q]));

const TYPES = ['tf', 'mcq', 'multi', 'fill', 'match', 'calc', 'short'];
const unique = (list, what) => { const seen = new Set(); for (const x of list) { if (!x.id) bad(what, 'something has no id'); if (seen.has(x.id)) bad(what, `the id "${x.id}" is used twice`); seen.add(x.id); } };
unique(topics, 'topics'); unique(questions, 'questions'); unique(drills, 'drills'); unique(exams, 'exams');

const VOID = new Set('area base br col hr img input link meta source track wbr path circle rect line polyline polygon ellipse use stop'.split(' '));
/** made: written by a drill, where "undefined" is always a mistake. In a text it can be the word itself, and in code it is code. */
function html(where, s, made) {
  if (typeof s !== 'string' || !s.trim()) return bad(where, 'is empty');
  const words = s.replace(/<(code|pre)\b[\s\S]*?<\/\1>/g, ' ');
  if (/\[object |>\s*(undefined|NaN)\s*</.test(words) || (made && /undefined|NaN/.test(words))) bad(where, 'contains "undefined", "NaN" or "[object": a value is missing');
  else if (/\b(undefined|NaN)\b/.test(words)) warn(where, 'says "undefined" or "NaN". Is a value missing there? If it is code, put it in <code>');
  if (/<script/i.test(s)) bad(where, 'contains a <script>');
  shown(where, s); tags(where, s);
}
/** What a browser silently turns into something else: a tag that was meant to be read, and "&copy" or "&section", which become © and §. */
function shown(where, s) {
  const t = s.replace(/<div class="code"[\s\S]*?<\/pre><\/div>/g, ' '), page = t.replace(/<svg\b[\s\S]*?<\/svg>/g, ' '), tag = page.match(/<(input|button|form|select|option|textarea|label|fieldset|iframe|meta|link|title|head|body|html|style|base|hr)\b[^>]*>/i) || page.match(/<(img)\b(?![^>]*\ssrc=)[^>]*>/i);
  if (tag) bad(where, `makes a real <${tag[1].toLowerCase()}> on the page. To show the tag itself, write &lt;${tag[1].toLowerCase()}&gt;`);
  const sign = t.match(/&(?:copy|reg|not|sect|para|times|deg|micro|yen|cent|pound|curren|divide|middot|plusmn|uml|shy|macr|lt|gt|amp|quot)(?![a-z0-9]*;)\w*/i);
  if (sign) bad(where, `has "${sign[0]}", which a browser shows as a special sign. Write &amp; for the &`);
  if (/[\p{L}\p{N}] <br> ?[\p{L}\p{N}?,)]/u.test(t)) warn(where, 'has <br> in the middle of a sentence. To show the tag itself, write &lt;br&gt;');
}
function tags(where, s) {
  const stack = [];
  for (const m of s.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const tag = m[2].toLowerCase();
    if (VOID.has(tag) || m[4]) continue;
    if (!m[1]) { stack.push(tag); continue; }
    const open = stack.pop(); if (open !== tag) return bad(where, open ? `</${tag}> comes while <${open}> is still open. To show the tag itself, write &lt;${open}&gt;` : `</${tag}> closes nothing`);
  }
  if (stack.length) { const tag = stack.pop(); bad(where, `<${tag}> is never closed. To show the tag itself, write &lt;${tag}&gt;`); }
}
/** Titles, choices and units go on the page as they are, so markup in them would be read out. */
const plainText = (where, s) => { const m = String(s ?? '').match(/<(b|i|em|strong|sup|sub|code|span|mark)\b[^>]*>[^<]*<\/\1>|&(\w+|#\d+);/i); if (m) warn(where, `is plain text, so students will see "${m[0]}" as it is written here`); };
function parts(where, q, made) {
  if (q.equations) q.equations.forEach((e, i) => { const eq = [].concat(e)[0]; if (!topicIds.has(eq) && !String(eq).includes(' = ')) bad(where, `equations ${i + 1} is not a topic id or an equation`); });
  if (q.first && !topics.find(t => t.id === (q.first === true ? q.topic : q.first))?.first) bad(where, `first points at a topic without first`);
  if (!Array.isArray(q.parts) || !q.parts.length) return bad(where, 'needs parts');
  q.parts.forEach((p, i) => {
    const size = Math.abs(p.answer), unit = `Put the power of ten in the unit: answer: 1.6, unit: '× 10⁻¹⁹ C'`;
    if (!p.label) bad(where, `part ${i + 1} has no label`); else html(`${where} label ${i + 1}`, p.label, made);
    if (!Number.isFinite(p.answer)) bad(where, `the answer of part ${i + 1} is not a number`);
    else if (size > 0 && size < 1e-9 && /10(⁻|<sup>\s*[−–-]|\^\(?[−–-])/.test(q.steps)) bad(where, `the answer of part ${i + 1} is too small to show. ${unit}`);          // without a power in the steps it is a rounding error of 0
    else if (!made && size > 0 && ((size >= 1e-9 && size < 1e-4) || size >= 1e12)) warn(where, `the answer of part ${i + 1} is hard to read and to type (${p.answer}). ${unit}`);
    if (p.tol !== undefined && !(p.tol >= 0)) bad(where, `the tol of part ${i + 1} is not a number`); else if (!made && size > 0 && p.tol >= size) bad(where, `the tol of part ${i + 1} is so wide that 0 counts as right`);
    if (!made) for (const k of ['pre', 'unit']) plainText(`${where}, ${k} of part ${i + 1}`, p[k]);
  });
  html(where + ' steps', q.steps, made);
  if (q.layout) { html(where + ' layout', q.layout, made); q.parts.forEach((_, i) => { if (q.layout.split(`{{${i}}}`).length !== 2) bad(where, `the layout must contain {{${i}}} once`); }); }
}

for (const c of course.chapters) { if (!topics.some(t => t.ch === c.id)) bad(`chapter ${c.id}`, 'has no topics'); plainText(`chapter ${c.id} title`, c.title); plainText(`chapter ${c.id} blurb`, c.blurb); }
if (!['high', 'some', 'none'].includes(course.similarity)) bad('course', 'similarity must be high, some or none');
/* What the instructor named for the exam. Every topic stands under the instructor's own words, so nobody can put one there without them. */
if (course.named !== undefined && (!Array.isArray(course.named) || course.named.length > 2)) bad('course', 'named must be a list with one or two groups: the dropdown has room for "All topics" and two more. Leave it out when the instructor named nothing');
else for (const g of course.named || []) {
  const at = `course.named ${g.id || g.label || ''}`.trim();
  if (!/^[a-z0-9-]+$/.test(g.id || '') || g.id === 'whole') bad(at, 'needs an id with only a-z, 0-9 and -, and not "whole"');
  for (const [k, what] of [['label', 'the words in the dropdown'], ['note', 'one sentence about where it comes from, with a full stop'], ['said', 'what stands before the instructor\'s words on a topic page, such as "Professor’s email"']]) if (typeof g[k] !== 'string' || !g[k].trim()) bad(at, `has no ${k}: ${what}`); else plainText(`${at} ${k}`, g[k]);
  if (g.label?.length > 18) warn(at, `the label has ${g.label.length} letters. More than 18 are cut off on a phone`);
  if (!g.lines || typeof g.lines !== 'object' || Array.isArray(g.lines) || !Object.keys(g.lines).length) { bad(at, "needs lines: { 'the instructor\'s own words': ['topic-id', …] }"); continue; }
  for (const [words, ids] of Object.entries(g.lines)) {
    if (!words.trim()) { bad(at, 'has a line without words. Each line is what the instructor wrote or said'); continue; }
    plainText(`${at} line`, words);
    if (!Array.isArray(ids) || !ids.length) bad(at, `"${words}" has no topic. The instructor named it, so the site must teach it`);
    else for (const id of ids) if (!topicIds.has(id)) bad(at, `"${words}" has the unknown topic "${id}"`);
  }
  if (new Set(Object.values(g.lines).flat()).size === topics.length) warn(at, 'has every topic of the course, so choosing it changes nothing. Leave the group out');
}
if (new Set((course.named || []).map?.(g => g.id)).size !== (course.named || []).length) bad('course.named', 'has the same id twice');
for (const t of topics) {
  const at = `topic ${t.id}`;
  if (!/^[a-z0-9-]+$/.test(t.id)) bad(at, 'the id may only have a-z, 0-9 and -');
  if (!chapters.has(t.ch)) bad(at, `unknown chapter "${t.ch}"`);
  if (!['must', 'likely', 'extra'].includes(t.level)) bad(at, 'level must be must, likely or extra');
  if (!t.title) bad(at, 'has no title'); plainText(at + ' title', t.title); if (t.src) plainText(at + ' src', t.src);
  html(at + ' sum', t.sum); html(at + ' body', t.body); html(at + ' hook', t.hook);
  if (!Array.isArray(t.keys) || !t.keys.length) bad(at, 'needs keys'); else t.keys.forEach((k, i) => html(`${at} key ${i + 1}`, k));
  if (t.eqs !== undefined && (!Array.isArray(t.eqs) || !t.eqs.length)) bad(at, 'eqs must be a list of equations');
  else for (const [i, e] of (t.eqs || []).entries()) { const [eq, caption] = [].concat(e); html(`${at} equation ${i + 1}`, eq); if (caption) html(`${at} equation ${i + 1} caption`, caption); if (!String(eq).includes(' = ')) bad(at, `equation ${i + 1} has no = with a space on both sides`); }
  if (!t.eqs && !/class="(formula|slot)"/.test(t.body) && [...(t.keys || []), t.body].some(k => /(^|>)[^<=.]{1,40} = [^<=.]*[A-Za-z][^<=.]* [÷×−/*] [^<=.]*[A-Za-z]/.test(k))) warn(at, 'looks like it has an equation, but the cram sheet will not list it: use formula() or eqs');
  if (t.first) {
    const f = t.first, into = [].concat(f.into || '');
    if (!f.missing) bad(at, 'first needs missing: the part the question does not give, such as "C"'); else html(at + ' first missing', f.missing);
    html(at + ' first spot', f.spot); if (f.from) html(at + ' first from', f.from); into.forEach(x => html(at + ' first into', x));
    if (!into[0].includes('class="slot"')) bad(at, "first into must mark the part that was worked out with slot(), such as into: [`RE = P × ${slot('C')}`, '0.40 × 52,800 = $21,120']");
    if (!Array.isArray(f.steps) || !f.steps.length) bad(at, 'first needs steps'); else { f.steps.flat().forEach((s, i) => html(`${at} first step text ${i + 1}`, s)); if (!f.steps.some(s => [].concat(s)[0].includes('class="slot"'))) bad(at, "the step in first that gives the missing part must mark it with slot(), such as steps: [[`${slot('C')} = parts × cost each`, '22 × 2,400 = $52,800']]"); }
  }
  if (t.terms !== undefined && !Array.isArray(t.terms)) bad(at, "terms must be a list of ['name', 'meaning']");
  else (t.terms || []).forEach((x, i, all) => { if (!Array.isArray(x) || x.length < 2) return bad(at, `term ${i + 1} must be ['name', 'meaning']`); html(`${at} term ${i + 1}`, x[0]); html(`${at} meaning of term ${i + 1}`, x[1]); if (all.findIndex(y => y?.[0] === x[0]) !== i) bad(at, `has the term "${x[0]}" twice, so its flashcards would get mixed up`); });
  if (t.drill && !drillIds.has(t.drill)) bad(at, `unknown drill "${t.drill}"`);
  const n = questions.filter(q => q.topic === t.id).length;
  if (t.level !== 'extra' && n < 2) warn(at, `only ${n} question${n === 1 ? '' : 's'}; must and likely topics want at least 2`);
  const words = t.body.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).length;
  if (words > 420) warn(at, `the explanation is long (${words} words)`);
}
for (const q of questions) {
  const at = `question ${q.id}`;
  if (!TYPES.includes(q.type)) { bad(at, `unknown type "${q.type}"`); continue; }
  if (!topicIds.has(q.topic)) bad(at, `unknown topic "${q.topic}"`);
  html(at + ' q', q.q);
  if (q.why) html(at + ' why', q.why); else if (!['calc', 'short'].includes(q.type)) bad(at, 'has no why');
  if (q.paper) { if (!papers.has(q.paper)) bad(at, `unknown paper "${q.paper}"`); const e = exams.find(x => x.id === q.paper); if (e?.unmarked ? q.marks !== undefined : !(q.marks > 0)) bad(at, e?.unmarked ? 'has marks, but its paper is unmarked. Never make marks up: leave them out' : "a past-paper question needs the marks that are printed on the paper. None printed? Then the paper gets unmarked: true, and no marks are made up"); if (!q.n) bad(at, 'a past-paper question needs n, such as "Q1.3"'); }
  if (q.type === 'tf' && typeof q.answer !== 'boolean') bad(at, 'answer must be true or false');
  if (q.type === 'mcq' || q.type === 'multi') {
    if (!Array.isArray(q.options) || q.options.length < 2) { bad(at, 'needs options'); continue; }
    if (q.options.length > 8) bad(at, 'has more than 8 options');
    q.options.forEach((o, i) => { html(`${at} option ${i + 1}`, o); if (typeof o === 'string' && o.trim() && !o.replace(/<(?!svg|img)[^>]+>/g, '').trim()) bad(`${at} option ${i + 1}`, `shows nothing. To show a tag itself, write ${o.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}`); });
    if (new Set(q.options).size !== q.options.length) bad(at, 'two options are the same');
    const answers = q.type === 'mcq' ? [q.answer] : q.answer;
    if (!Array.isArray(answers) || (q.type === 'multi' && answers.length < 2) || !answers.every(a => Number.isInteger(a) && a >= 0 && a < q.options.length)) bad(at, 'answer does not point at an option'); else if (new Set(answers).size !== answers.length) bad(at, 'answer has the same option twice, so nobody could get it right');
  }
  if (q.type === 'fill') {
    const pieces = String(q.text || '').split(BLANK); if (pieces.length < 2) bad(at, 'text has no [[blank]]');
    // q stands above the sentence. Found in a trial with a small model: the same sentence in both, with the answer in sight
    const easy = s => String(s).replace(/<[^>]+>/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase(), says = easy(q.q), whole = easy(pieces.map((p, i) => (i % 2 ? answersOf(p)[0] : p)).join(''));
    if (/\[\[.*\]\]/s.test(q.q) || (whole.length > 12 && says.includes(whole))) bad(at, 'shows its answer in q, above the blank. q only says what to do, such as "Complete the sentence.", and the sentence with its [[blank]] stands in text');
    pieces.forEach((p, i) => {
      if (i % 2 === 0) { const where = `${at} text, ${i ? 'after' : 'before'} blank ${i / 2 || 1}`, raw = q.code && p.match(/<\/?[a-z][^>\n]*>?/i); if (raw) bad(where, `is code, so write < as &lt;, or "${raw[0]}" is not shown`); else { shown(where, p); tags(where, p); } if (p.includes('[[')) warn(at, `has "[[" that is not a blank: ${p.slice(p.indexOf('[[')).slice(0, 30)}`); return; }
      if (answersOf(p).some(a => !a)) bad(at, `the blank [[${p}]] has an empty answer`);
      if (!q.code && /&(lt|gt|amp|quot|nbsp);|<(b|i|code|sup|sub|mark)>[^<]*<\//.test(p)) bad(at, `the blank [[${p}]] is what the student types, so write it as plain text, without HTML. If the HTML itself is the answer, add code: 'html' to the question`);
    });
    if ((q.text || '').includes('[[[')) bad(at, 'has [[[. Put a space between a bracket and a blank: arr[ [[0]] ]');
  }
  if (q.type === 'match') {
    if (!q.rows?.length || !q.choices?.length) bad(at, 'needs rows and choices');
    else { q.rows.forEach(([a, b], i) => { html(`${at} row ${i + 1}`, a); if (!q.choices.includes(b)) bad(at, `"${b}" is not in choices`); }); q.choices.forEach((c, i) => plainText(`${at} choice ${i + 1}`, c)); if (new Set(q.choices).size !== q.choices.length) bad(at, 'two choices are the same'); }
  }
  if (q.type === 'calc') parts(at, q);
  if (q.type === 'short') { html(at + ' model', q.model); if (!q.points?.length) bad(at, 'needs points'); else q.points.forEach((p, i) => html(`${at} point ${i + 1}`, p)); if (!(q.marks > 0) && !q.paper) bad(at, 'needs marks: how many points the model answer has. Students see them only on questions from a paper'); }
}
for (const [i, l] of lists.entries()) {
  const at = `list ${i + 1} (${String(l.q || '').slice(0, 40)})`;
  html(at + ' q', l.q); if (!topicIds.has(l.topic)) bad(at, `unknown topic "${l.topic}"`); if (l.hook) html(at + ' hook', l.hook);
  if (!Array.isArray(l.items) || l.items.length < 2) bad(at, 'needs items, at least two: [\'name\', \'what it is\'] each'); else { l.items.forEach((x, k) => [].concat(x).forEach(s => html(`${at} item ${k + 1}`, s))); if (l.any && !(l.any < l.items.length)) bad(at, 'any must be smaller than the number of items'); }
  for (const id of l.asked || []) if (!questionById.get(id)?.paper) bad(at, `asked: "${id}" is not a question from a past paper`);
}
for (const [i, c] of comparisons.entries()) {
  const at = `comparison ${i + 1} (${String(c.q || '').slice(0, 40)})`;
  html(at + ' q', c.q); if (!topicIds.has(c.topic)) bad(at, `unknown topic "${c.topic}"`); for (const k of ['same', 'hook']) if (c[k]) html(`${at} ${k}`, c[k]);
  if (!Array.isArray(c.sides) || c.sides.length < 2 || c.sides.length > 4) { bad(at, 'needs sides: the two to four things that are compared'); continue; } c.sides.forEach((s, k) => html(`${at} side ${k + 1}`, s));
  if (!Array.isArray(c.rows) || !c.rows.length) bad(at, "needs rows: ['what it is about', 'the first', 'the second'] each"); else c.rows.forEach((row, k) => { if (!Array.isArray(row) || row.length !== c.sides.length + 1) bad(at, `row ${k + 1} needs ${c.sides.length + 1} texts: what it is about, then one for each side`); else row.forEach(s => html(`${at} row ${k + 1}`, s)); });
  for (const id of c.asked || []) if (!questionById.get(id)?.paper) bad(at, `asked: "${id}" is not a question from a past paper`);
}
const close = (a, b) => Math.abs(a - b) < 1e-6, used = new Set();
for (const e of exams) {
  if (!papers.has(e.id)) bad(`exam ${e.id}`, 'is not in course.papers');
  for (const k of ['part', 'unmarked']) if (e[k] !== undefined && typeof e[k] !== 'boolean') bad(`exam ${e.id}`, `${k} must be true or left out, without quotes`);
  if (e.minutes !== undefined && !(Number.isFinite(e.minutes) && e.minutes > 0)) bad(`exam ${e.id}`, 'minutes must be a number, such as 90. Not known? Leave it out');
  let total = 0; if (e.note) html(`exam ${e.id} note`, e.note);
  for (const s of e.sections) {
    const at = `exam ${e.id}, ${s.title}`;
    let sum = 0; if (s.intro) html(`${at} intro`, s.intro); plainText(`${at}, title`, s.title);
    for (const id of s.items) { const q = questionById.get(id); if (used.has(id)) bad(at, `"${id}" is on the papers twice`); used.add(id); if (!q) bad(at, `unknown question "${id}"`); else { sum += q.marks || 0; if (q.paper !== e.id) bad(at, `"${id}" is not tagged paper: '${e.id}'`); } }
    if (e.unmarked) { if (s.marks !== undefined) bad(at, 'has marks, but the paper is unmarked. Leave them out'); continue; }
    if (!close(sum, s.marks)) bad(at, `the questions add up to ${sum} marks, not ${s.marks}`);
    total += s.marks;
  }
  if (e.unmarked ? e.total !== undefined : !close(total, e.total)) bad(`exam ${e.id}`, e.unmarked ? 'is unmarked, so it has no total' : `the sections add up to ${total} marks, not ${e.total}`);
  if (e.part && e.minutes) bad(`exam ${e.id}`, 'is only a part, and its time is for the whole paper. Leave minutes out, and say the time in the note if it is printed');
  if (e.unmarked && e.minutes) bad(`exam ${e.id}`, 'is unmarked, so it cannot be sat with a clock. Leave minutes out');
}
for (const q of questions) if (q.paper && !used.has(q.id)) bad(`question ${q.id}`, 'has a paper but is not in exams.js');

/* ---------- the real papers, as pictures to write on ---------- */
/** What a picture says about itself: { w, h, tells }. tells: it also holds data about the camera, such as the place. */
function measure(b) {
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16), tells = b.indexOf('EXIF', 12, 'latin1') > 0 && kind === 'VP8X' && !!(b[20] & 8);
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }; if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; } if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1, tells };
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), tells: b.includes('eXIf', 0, 'latin1') };
  if (b[0] === 0xff && b[1] === 0xd8) { let tells = false; for (let i = 2; i < b.length - 9;) { const m = b[i + 1], size = b.readUInt16BE(i + 2); if (m === 0xe1) tells = true; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), tells }; i += 2 + size; } }
  return null;
}
unique(originals, 'originals'); const drawn = new Set(); let weight = 0;
for (const o of originals) {
  const at = `original ${o.id}`;
  if (!/^[a-z0-9-]+$/.test(o.id || '')) bad(at, 'the id may only have a-z, 0-9 and -'); if (!o.title || o.title === '…') bad(at, 'has no title'); plainText(at + ' title', o.title); if (o.note === '…') bad(at, 'the note is still empty'); else if (o.note) html(at + ' note', o.note);
  if (o.paper && !papers.has(o.paper)) bad(at, `unknown paper "${o.paper}"`); if (!Array.isArray(o.pages) || !o.pages.length) { bad(at, 'needs pages'); continue; }
  for (const [i, p] of o.pages.entries()) {
    const where = `${at}, page ${i + 1}`, raw = await readFile(path.join(root, 'public/course/papers', String(p.file))).catch(() => null);
    if (drawn.has(p.file)) bad(where, `the file "${p.file}" is there twice`); drawn.add(p.file); for (const x of p.items || []) { const [id] = [].concat(x); if (!questionById.has(id)) bad(where, `unknown question "${id}"`); }
    if (!raw) { bad(where, `there is no public/course/papers/${p.file}`); continue; } const real = measure(raw); weight += raw.length;
    if (!real) { bad(where, `${p.file} is not a WebP, JPEG or PNG picture. Make it with scripts/papers.py`); continue; } if (!Array.isArray(p.size) || p.size[0] !== real.w || p.size[1] !== real.h) bad(where, `size must be [${real.w}, ${real.h}]`);
    if (real.tells) bad(where, `${p.file} holds data about the camera, maybe also the place and the person. Make it with scripts/papers.py, which leaves that out`); if (raw.length > 1.5e6) warn(where, `${p.file} has ${(raw.length / 1e6).toFixed(1)} MB. Phones load it slowly: make it with scripts/papers.py`);
  }
  if (o.paper && !o.pages.some(p => p.items?.length)) warn(at, 'says which paper it is, but no page has items, so students cannot open the answers beside it');
}

/* ---------- the real slides beside the topics ---------- */
const AGAIN = 'Run scripts/slides.py again'; let slideWeight = 0; const shownSlides = new Set(), named = new Map(decks.map(d => [d.title, d]));
unique(decks, 'slides.js');
for (const d of decks) {
  const at = `slides.js, ${d.title || d.id}`, numbers = new Set(); if (!d.title) bad(at, 'has no title'); if (!Array.isArray(d.slides) || !d.slides.length) { bad(at, 'needs slides'); continue; }
  for (const s of d.slides) {
    const where = `${at}, ${d.page ? 'page' : 'slide'} ${s.n}`, raw = await readFile(path.join(root, 'public/course/slides', String(s.file))).catch(() => null), real = raw && measure(raw);
    if (numbers.has(s.n)) bad(where, 'is there twice'); numbers.add(s.n); shownSlides.add(s.file); slideWeight += raw?.length || 0;
    if (!Array.isArray(s.topics) || !s.topics.length) bad(where, 'belongs to no topic. Only slides of a topic may be on the site'); for (const id of s.topics || []) if (!topicIds.has(id)) bad(where, `has the unknown topic "${id}". ${AGAIN}`);
    if (!real) bad(where, raw ? `${s.file} is not a picture. ${AGAIN}` : `there is no public/course/slides/${s.file}. ${AGAIN}`); else if (!Array.isArray(s.size) || s.size[0] !== real.w || s.size[1] !== real.h) bad(where, `size must be [${real.w}, ${real.h}]. ${AGAIN}`); else if (real.tells) bad(where, `${s.file} holds data about a camera or a person. Make it with scripts/slides.py, which leaves that out`);
    if (typeof s.words !== 'string') bad(where, `has no words: '…'. ${AGAIN}`); else if (!s.words.trim()) warn(where, 'has no words. Write into words what the picture shows, for the search and for students who can\'t see it or have no internet');
  }
}
// every file in the folder can be opened by everybody, so nothing may lie there that no topic needs
for (const f of await readdir(path.join(root, 'public/course/slides'), { recursive: true, withFileTypes: true }).catch(() => [])) { const file = path.relative(path.join(root, 'public/course/slides'), path.join(f.parentPath ?? f.path, f.name)).split(path.sep).join('/'); if (!f.isDirectory() && !shownSlides.has(file)) bad(`public/course/slides/${file}`, `is not in slides.js, and everybody with the link could open it. Delete it, or ${AGAIN[0].toLowerCase()}${AGAIN.slice(1)}`); }
// the line under the title says "slides 4–5", so these have to be there, and no others
if (decks.length) for (const t of topics) {
  for (const x of slidesIn(t.src)) if (x.wrong) bad(`topic ${t.id}`, `src has ${x.wrong.join(' and ')}, which can't be a range of slides`);
  const want = new Set(slidesIn(t.src).flatMap(x => (named.has(x.deck) ? x.n.map(n => `${x.deck}, slide ${n}`) : []))), has = new Set(decks.flatMap(d => (d.slides || []).filter(s => s.topics?.includes(t.id)).map(s => `${d.title}, slide ${s.n}`)));
  const less = [...want].filter(x => !has.has(x)), more = [...has].filter(x => !want.has(x)); if (less.length || more.length) warn(`topic ${t.id}`, `the slides beside it are not those of its src (${[less.length ? `missing: ${less.slice(0, 4).join('; ')}` : '', more.length ? `too many: ${more.slice(0, 4).join('; ')}` : ''].filter(Boolean).join('. ')}). ${AGAIN}`);
}
if (slideWeight > 40e6) warn('slides.js', `the pictures have ${(slideWeight / 1e6).toFixed(0)} MB, and every student loads them once. Make them smaller: scripts/slides.py with --wide 1280`);

// the same number source as the site (app/util.js), so drills are tested the way students get them
const random = seed => { const next = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (a, b, step = 1) => a + step * Math.floor(next() * (Math.floor((b - a) / step) + 1)), pick: list => list[Math.floor(next() * list.length)] }; };
for (const d of drills) {
  if (!topicIds.has(d.topic)) bad(`drill ${d.id}`, `unknown topic "${d.topic}"`);
  for (let seed = 1; seed <= 200; seed++) {
    const before = problems.length;
    try { const q = d.make(random(seed * 7919)); html(`drill ${d.id} q`, q.q, true); parts(`drill ${d.id}`, { topic: d.topic, ...q }, true); } catch (e) { bad(`drill ${d.id}`, `crashed: ${e.message}`); }
    if (problems.length > before) { problems[problems.length - 1] += ` (seed ${seed * 7919})`; break; }
  }
}

/* ---------- settings.json: where the site lives, and whose AI key it uses ---------- */
const HOSTS = { cloudflare: 'Cloudflare', server: 'a server of your own', static: 'any website host, only files', file: 'one HTML file' }, AI = ['off', 'shared', 'own'];
const settings = { models: {}, baseUrl: '', photos: 'auto', dailyLimit: 3000, ...await readFile(path.join(root, 'settings.json'), 'utf8').then(JSON.parse).catch(e => { bad('settings.json', `cannot be read (${e.code || e.message}). See DEPLOY.md`); return { host: 'cloudflare', ai: 'off', providers: [] }; }) };
if (!HOSTS[settings.host]) bad('settings.json', `host must be one of: ${Object.keys(HOSTS).join(', ')}`);
if (!AI.includes(settings.ai)) bad('settings.json', `ai must be one of: ${AI.join(', ')}`);
if (settings.ai === 'off') settings.providers = [];
else {
  if (!Array.isArray(settings.providers) || !settings.providers.length) { bad('settings.json', 'providers needs at least one AI, such as ["deepseek"]'); settings.providers = []; }
  if (settings.ai === 'shared' && settings.providers.length > 1) bad('settings.json', 'with one shared key there is one provider. Several are for "ai": "own"');
  for (const id of settings.providers) {
    if (!PRESETS[id]) bad('settings.json', `unknown provider "${id}". Use: ${Object.keys(PRESETS).join(', ')}`);
    else if (![settings.models?.[id] ?? PRESETS[id].model ?? []].flat().filter(m => typeof m === 'string' && m.trim()).length) bad('settings.json', `"${id}" needs a model: "models": { "${id}": "…" }. The user chooses it: node <skill>/scripts/models.mjs ${id}`);
    else if (settings.ai === 'own' && PRESETS[id].web === false) bad('settings.json', `"${id}" refuses calls from a web page, so it can't be used with "ai": "own". Ask the user which they prefer: another AI, such as openrouter with the same models, or "ai": "shared"`);
    if (id === 'custom' && !/^https:\/\//.test(settings.baseUrl)) bad('settings.json', 'the provider "custom" needs a baseUrl that starts with https://');
  }
  if (!['auto', 'on', 'off'].includes(settings.photos)) bad('settings.json', 'photos must be auto, on or off');
  if (!(settings.dailyLimit > 0)) bad('settings.json', 'dailyLimit must be a number above 0');
}
// A shared key needs a server that keeps it. In a page or a file, every visitor could read it and spend the money.
if (settings.ai === 'shared' && ['static', 'file'].includes(settings.host)) bad('settings.json', `one shared key cannot be protected with "host": "${settings.host}", because everything there can be read by visitors. Ask the user which they prefer: "ai": "own" (each student uses their own key), "ai": "off", or "host": "cloudflare" or "server"`);

/* ---------- no API key in any file ---------- */
const KEYS = /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{30,}|gsk_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{20,})/;
const secret = new Set(process.env.AI_API_KEY ? [process.env.AI_API_KEY] : []);
for (const f of ['.env', '.dev.vars']) { const m = (await readFile(path.join(root, f), 'utf8').catch(() => '')).match(/^\s*(?:export\s+)?AI_API_KEY\s*=\s*["']?([^"'\r\n]+)/m); if (m?.[1].trim()) secret.add(m[1].trim()); }
async function* everyFile(dir) { for (const e of await readdir(path.join(root, dir), { withFileTypes: true }).catch(() => [])) { const f = path.posix.join(dir, e.name); if (e.isDirectory()) { if (!/^(node_modules|\.git|\.wrangler)$/.test(e.name)) yield* everyFile(f); } else if (!/^(\.env|\.dev\.vars)$|\.(woff2|png|jpe?g|webp|pdf)$/.test(e.name)) yield f; } }
for await (const f of everyFile('')) { const s = await readFile(path.join(root, f), 'utf8').catch(() => ''); if (!f.startsWith('tests/') && (KEYS.test(s) || [...secret].some(k => k.length > 7 && s.includes(k)))) bad(f, 'has an API key in it. Take it out, and tell the user to delete that key at the provider and make a new one. Never repeat the key. See "The API key" in DEPLOY.md'); }

/* ---------- is the engine still the tested one? engine.json has a fingerprint of every file (site.mjs seal) ---------- */
const sealed = await readFile(path.join(root, 'engine.json'), 'utf8').then(JSON.parse).catch(() => null);
if (sealed) for (const [file, mark] of Object.entries(sealed)) {
  const now = await readFile(path.join(root, file)).then(b => createHash('sha256').update(/\.woff2$/.test(file) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16)).catch(() => null);
  if (now !== mark) bad(file, `this engine file was ${now ? 'changed' : 'deleted'}. Put it back with: node <skill>/scripts/site.mjs update <site folder>. A course only changes public/course/, knowledge/, settings.json and wrangler.jsonc`);
} else bad('engine.json', 'is missing. Put it back with: node <skill>/scripts/site.mjs update <site folder>');

/* ---------- is it well written? ---------- */
const sources0 = (await readdir(path.join(root, 'knowledge')).catch(() => [])).filter(f => /\.(md|txt)$/.test(f));
let written = { fix: [], note: [] };          // also while something is wrong: a course is written chapter by chapter, and exams.js comes last
if (course.id !== 'sample') try { written = quality({ course, topics, questions, exams, drills, originals, lists, comparisons, knowledge: sources0, random }); } catch (e) { if (!problems.length) throw e; }
warnings.push(...written.note);
for (const f of sources0) { const key = (await readFile(path.join(root, 'knowledge', f), 'utf8')).match(/^\W*((?:answer key|answers|solutions)\b[^?\n]{0,60}?)[\s\-–—=*#:]*$/im); if (key) warn(`knowledge/${f}`, `has answers in it ("${key[1].trim()}"). The AI believes what is written there: correct the wrong ones, or leave them out. The answers on the site reach the AI by themselves`); }

for (const w of warnings) console.log('  note   ' + w);
for (const w of written.fix) console.log('  FIX    ' + w);
if (problems.length) { for (const p of problems) console.error('  ERROR  ' + p); console.error(`\n${problems.length} problem${problems.length > 1 ? 's' : ''} in the course files.`); process.exit(1); }
const some = (list, one) => `${list.length} ${one}${list.length === 1 ? '' : 's'}`;
console.log(`${course.code}: ${some(topics, 'topic')}, ${some(questions, 'question')}, ${some(exams, 'paper')}, ${some(drills, 'drill')}${lists.length ? `, ${some(lists, 'list question')}` : ''}${comparisons.length ? `, ${some(comparisons, 'comparison')}` : ''}${originals.length ? `, ${some(originals, 'real paper')} with ${some([...drawn], 'page')} (${(weight / 1e6).toFixed(1)} MB)` : ''}${shownSlides.size ? `, ${shownSlides.size} real slide${shownSlides.size === 1 ? '' : 's'} (${(slideWeight / 1e6).toFixed(1)} MB)` : ''}. All good.`);
if (shownSlides.size) console.log('Everybody who has the link can see the real slides.');
if (course.id === 'sample') console.log('This is still the sample course from the template.');
if (written.fix.length) { console.log(`${written.fix.length} thing${written.fix.length > 1 ? 's' : ''} to FIX in the writing before this is finished.`); if (strict) process.exit(1); } else if (course.id !== 'sample') console.log('The writing passes every quality check.');
if (checkOnly) process.exit(0);

/* ---------- what the AI knows ---------- */
const plain = s => flat(String(s || '').replace(/<svg[\s\S]*?<\/svg>/g, ' '), '/')
  .replace(/<\/(td|th)>/g, ' | ').replace(/<(li)[^>]*>/g, '\n- ').replace(/<\/?(p|div|tr|table|ul|ol|h\d|br|figcaption|pre)[^>]*>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
function answer(q) {
  if (q.type === 'tf') return q.answer ? 'True' : 'False';
  if (q.type === 'mcq') return plain(q.options[q.answer]);
  if (q.type === 'multi') return q.answer.map(i => plain(q.options[i])).join('; ');
  if (q.type === 'fill') { const keys = []; return plain(q.text.replace(new RegExp(BLANK, 'g'), (_, k) => `\u0001${keys.push(answersOf(k)[0]) - 1}\u0001`)).replace(/\u0001(\d+)\u0001/g, (_, i) => `_${keys[i]}_`); }
  if (q.type === 'match') return q.rows.map(([a, b]) => `${plain(a)} = ${b}`).join('; ');
  if (q.type === 'calc') return q.parts.map(p => `${plain(p.label)}: ${p.pre || ''}${p.answer}${p.unit ? ' ' + p.unit : ''}`).join('; ') + '. Working: ' + plain(q.steps);
  return plain(q.model);
}
const ask = q => plain(q.q) + (q.options ? ' Options: ' + q.options.map((o, i) => `${'ABCDEFGH'[i]}) ${plain(o)}`).join('  ') : '') + (q.layout ? '\n' + plain(q.layout).replace(/\{\{\d+\}\}/g, '__') : '');
const files = (await readdir(path.join(root, 'knowledge')).catch(() => [])).filter(f => /\.(md|txt)$/.test(f)).sort();
const sources = await Promise.all(files.map(f => readFile(path.join(root, 'knowledge', f), 'utf8')));
const knowledge = [
  ...exams.map(e => `# PAST PAPER ${e.title} (id ${e.id})\n${plain(e.note)}\n` + e.sections.map(s => `## ${plain(s.title)}${e.unmarked ? ' (marks not known)' : ` (${s.marks} marks)`}\n${plain(s.intro)}\n` + s.items.map(id => { const q = questionById.get(id); return `${q.n}${e.unmarked ? '' : ` (${q.marks})`} ${ask(q)}\nANSWER: ${answer(q)}${q.why ? '\nWHY: ' + plain(q.why) : ''}`; }).join('\n')).join('\n')),
  '# THE STUDY SITE\nWhat the site teaches, topic by topic.\n' + topics.map(t => `## ${t.title} (id ${t.id}; ${t.src || ''})\n${plain(t.sum)}\n${plain(t.body)}\nKey points: ${t.keys.map(plain).join(' ')}${t.eqs ? '\nEquations: ' + t.eqs.map(e => plain([].concat(e).join(' : '))).join('; ') : ''}${t.first ? `\nWhen ${plain(t.first.missing)} is not given: ${plain(t.first.spot)} Calculate first: ${t.first.steps.map(s => plain([].concat(s).join(' : '))).join('; ')}. Then: ${plain([].concat(t.first.into).join(' : '))}` : ''}\nMemory trick: ${plain(t.hook)}`).join('\n\n'),
  ...(lists.length ? ['# LIST QUESTIONS the exam may ask, with the parts of the answer\n' + lists.map(l => `- ${plain(l.q)} ${l.items.map((x, i) => (l.order ? `${i + 1}. ` : '') + plain([].concat(x)[0])).join('; ')}`).join('\n')] : []),
  ...(comparisons.length ? ['# COMPARISONS the exam may ask\n' + comparisons.map(c => `- ${plain(c.q)} ${c.rows.map(([about, ...sides]) => `${plain(about)}: ${sides.map((s, i) => `${plain(c.sides[i])} = ${plain(s)}`).join(', ')}`).join('; ')}${c.same ? `. The same: ${plain(c.same)}` : ''}`).join('\n')] : []),
  ...sources.map((s, i) => `# SOURCE FILE ${files[i]}\n${s.trim()}`)
].join('\n\n');
await writeFile(path.join(root, 'worker/knowledge.js'), `// Written by build.mjs. Do not edit: change public/course/ or knowledge/ and run the build.\nexport const COURSE = ${JSON.stringify({ code: course.code, name: course.name, exam: course.exam, similarity: course.similarity, topics: topics.map(t => ({ id: t.id, title: t.title })) })};\nexport const KNOWLEDGE = ${JSON.stringify(knowledge)};\n`);

/* ---------- the AI in the student's browser: only for "own", because these files hold the course material ---------- */
const { ai, providers, models, baseUrl, photos, dailyLimit } = settings;
await writeFile(path.join(root, 'worker/settings.js'), `// Written by build.mjs from settings.json. Do not edit.\nexport const SETTINGS = ${JSON.stringify({ ai, providers, models, baseUrl, photos, dailyLimit })};\n`);
await rm(path.join(root, 'public/ai'), { recursive: true, force: true });
if (ai === 'own') { await mkdir(path.join(root, 'public/ai')); for (const f of ['ai', 'chat', 'knowledge', 'prompts', 'settings', 'tasks']) await cp(path.join(root, 'worker', f + '.js'), path.join(root, 'public/ai', f + '.js')); }

/* ---------- title, description and icon in index.html ---------- */
const page = path.join(root, 'public/index.html'), old = await readFile(page, 'utf8');
const e = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const icon = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#4338ca"/><rect x="8" y="35" width="48" height="13" rx="2" fill="#ffd84d"/><text x="32" y="43" font-size="26" text-anchor="middle" fill="#fff" stroke="#4338ca" stroke-width="5" paint-order="stroke" font-family="Arial" font-weight="700">${e(course.short)}</text></svg>`);
const title = `${course.code} ${course.exam}`, about = `Study guide for the ${course.code} ${course.name} ${course.exam.toLowerCase().replace(/ exam$/, '')} exam: short topics${exams.length ? ', past papers' : ''} and practice.`;
// Where students type in a key, the page may only talk to the AI provider, so nothing on it could send the key anywhere else.
const policy = page => { const scripts = [...page.matchAll(/<script(?: type="(?:importmap|module)")?>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`), one = settings.host === 'file', self = one ? '' : "'self' ";
  return ["default-src 'none'", `script-src ${self}${scripts.join(' ')}${one ? ' data:' : ''}`, `style-src ${self}'unsafe-inline'`, `font-src ${one ? 'data:' : "'self'"}`, `img-src ${self}data: blob:`, ...(one ? [] : ["worker-src 'self'", "manifest-src 'self'"]), `connect-src ${[...new Set(providers.map(id => new URL(id === 'custom' ? baseUrl : PRESETS[id].url).origin))].join(' ')}`, "base-uri 'none'", "form-action 'none'"].join('; '); };
// for the home screen, and for the site without internet (public/app/sw.js). A site that is one file is on the device already
const single = settings.host === 'file', extra = `\n<meta name="build" content="">\n<meta name="apple-mobile-web-app-title" content="${e(`${course.short} ${course.exam}`)}">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">`;
const head = `<!-- course -->\n<meta name="ai" content="${ai}">\n<title>${e(title)}</title>\n<meta name="description" content="${e(about)}">\n<meta property="og:title" content="${e(title)}">\n<meta property="og:description" content="${e(about)}">\n<link rel="icon" href="data:image/svg+xml,${icon}">${single ? '' : extra}\n<!-- /course -->`;
const guarded = html => (ai === 'own' ? html.replace('<!-- course -->\n', m => `${m}<meta http-equiv="Content-Security-Policy" content="${policy(html)}">\n`) : html);
const bare = old.replace(/<!-- course -->[\s\S]*?<!-- \/course -->/, () => head); let fresh = guarded(bare);
const put = async (f, data) => { const at = path.join(root, 'public', f), was = await readFile(at).catch(() => null); if (!was?.equals(Buffer.from(data))) await writeFile(at, data); };          // only what changed, or `wrangler dev` builds for ever
const OWN = ['sw.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];
if (single) for (const f of OWN) await rm(path.join(root, 'public', f), { force: true });
else {
  for (const size of [180, 192, 512]) await put(`icon-${size}.png`, drawing(String(course.short), size)); await put('icon-maskable.png', drawing(String(course.short), 512, .76));
  await put('manifest.webmanifest', JSON.stringify({ name: title, short_name: `${course.short} ${course.exam}`, description: about, start_url: './', scope: './', display: 'standalone', background_color: '#f6f7f4', theme_color: '#f6f7f4',
    icons: [[192, 192, 'any'], [512, 512, 'any'], ['maskable', 512, 'maskable']].map(([name, n, purpose]) => ({ src: `icon-${name}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose })) }, null, 1) + '\n');
  // what is kept on the device: the site itself at once, the pages of real papers after it. With students' own keys also public/ai/, so that only the question needs the internet
  const all = []; for (const dir of ['app', 'course', ...(ai === 'own' ? ['ai'] : [])]) for (const f of await readdir(path.join(root, 'public', dir), { recursive: true })) if (/\.(js|css|woff2|svg|png|jpe?g|webp)$/i.test(f)) all.push(`${dir}/${f.split(path.sep).join('/')}`);
  const kept = [...all.filter(f => f !== 'app/sw.js'), ...OWN.slice(1)].sort(), mark = createHash('sha256').update(fresh), code = await readFile(path.join(root, 'public/app/sw.js')); mark.update(code);
  const prints = new Map(); for (const f of kept) { let bytes = await readFile(path.join(root, 'public', f)); if (/\.(js|css|svg|webmanifest)$/.test(f)) bytes = bytes.filter(b => b !== 13); const print = createHash('sha256').update(bytes).digest('hex').slice(0, 16); prints.set(f, print); mark.update(f + print); }
  const id = mark.digest('hex').slice(0, 16), names = l => JSON.stringify(Object.fromEntries(l.map(f => [new URL('http://x/' + f.replace(/[%?#]/g, encodeURIComponent)).pathname.slice(1), prints.get(f) || '']))), big = f => f.startsWith('course/papers/') || OWN.includes(f), slide = f => f.startsWith('course/slides/');          // what the site can do without comes after it, and the slides last, a few at a time
  fresh = fresh.replace('<meta name="build" content="">', `<meta name="build" content="${id}">`);
  await put('sw.js', `// Written by build.mjs. Do not edit: it is public/app/sw.js with the files of this site in front.\nconst BUILD = '${id}', FILES = ${names(['', ...kept.filter(f => !big(f) && !slide(f))])}, LATER = ${names(kept.filter(big))}, SLIDES = ${names(kept.filter(slide))};\n${code}`);
}
if (fresh !== old) await writeFile(page, fresh);
await rm(path.join(root, 'dist'), { recursive: true, force: true });
if (settings.host === 'file') {
  const name = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'study-site'}.html`, one = guarded(await pack(root, bare));
  await mkdir(path.join(root, 'dist')); await writeFile(path.join(root, 'dist', name), one); console.log(`The whole site is in dist/${name} (${(one.length / 1e6).toFixed(1)} MB). That one file is all students need.`);
}
if (ai === 'own') console.log('Each student uses their own AI key. The AI then runs in their browser, so anyone who opens the site can also read the texts in knowledge/.');
console.log(`Settings: ${HOSTS[settings.host]}; AI ${ai === 'off' ? 'off' : `${ai === 'own' ? 'with each student’s own key' : 'with one shared key, kept on the server'} (${providers.join(', ')})`}. How to put it online: DEPLOY.md.`);
if (ai !== 'off') console.log(`The AI knows ${Math.round(knowledge.length / 1000)} thousand characters of course material (about ${Math.max(1, Math.round(knowledge.length / 4000))}k tokens).`);
