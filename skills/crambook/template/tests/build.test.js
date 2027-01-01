// What build.mjs says about a course with mistakes in it. One build with many mistakes, so the test stays quick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { slidesIn } from '../slides.mjs';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const topic = (id, more) => ({ id, ch: 'c', level: 'extra', title: id, sum: 'One.', body: '<p>Two.</p>', keys: ['Three'], hook: 'Four.', src: 'Slide 1', ...more });
const calc = (id, part, more) => ({ id, type: 'calc', topic: 'fine', q: 'How much?', parts: [{ label: 'x', ...part }], steps: '<ol class="steps"><li>It is <b>so</b></li></ol>', ...more });
const fill = (id, text, more) => ({ id, type: 'fill', topic: 'fine', q: 'Complete it.', text, why: 'So.', ...more });
const mcq = (id, options, more) => ({ id, type: 'mcq', topic: 'fine', q: 'Which?', options, answer: 0, why: 'So.', ...more });
const COURSE = { id: 'x', code: 'X-1', short: '1', name: 'X', exam: 'Final', similarity: 'none', chapters: [{ id: 'c', title: 'C', blurb: 'One.' }], papers: [], ask: [] };

async function build(t, { course = COURSE, topics = [topic('fine')], questions = [], exams = [], drills = '[]', originals = [], lists = [], comparisons = [], slides = [], pictures = {}, shots = {}, settings = { host: 'static', ai: 'off' } }) {
  const to = await mkdtemp(path.join(tmpdir(), 'study-')); t.after(() => rm(to, { recursive: true, force: true }));
  await cp(here, to, { recursive: true, filter: f => !/(^|[\\/])(node_modules|\.wrangler|\.git|dist|\.env|\.dev\.vars)$/.test(path.relative(here, f)) });
  for (const [f, v] of Object.entries({ course, topics, questions, exams, originals, lists, comparisons, slides })) await writeFile(path.join(to, `public/course/${f}.js`), `export default ${JSON.stringify(v)};`);
  await writeFile(path.join(to, 'public/course/drills.js'), `export default ${drills};`); await writeFile(path.join(to, 'settings.json'), JSON.stringify(settings)); await mkdir(path.join(to, 'public/course/papers'), { recursive: true }); for (const [f, b] of Object.entries(pictures)) await writeFile(path.join(to, 'public/course/papers', f), b);
  await rm(path.join(to, 'public/course/slides'), { recursive: true, force: true }); await mkdir(path.join(to, 'public/course/slides/ch-2'), { recursive: true }); for (const [f, b] of Object.entries(shots)) await writeFile(path.join(to, 'public/course/slides', f), b);
  const r = spawnSync(process.execPath, ['build.mjs'], { cwd: to, encoding: 'utf8' }); return { ok: r.status === 0, said: r.stdout + r.stderr, read: (f, how = 'utf8') => readFile(path.join(to, f), how) };
}

test('each mistake is named where it is', async t => {
  const r = await build(t, { topics: [topic('fine'), topic('open', { body: '<p>Use the <b> tag.</p>' }), topic('twice', { terms: [['A', 'one'], ['A', 'two']] }), topic('half', { terms: [['A']] }), topic('gap', { sum: 'It costs <b>undefined</b> now.' })],
    questions: [fill('bracket', 'arr[[[0]]]'), fill('empty', 'a [[b|]] c'), fill('entity', 'a [[&lt;p&gt;]] c'), fill('around', '<b>a [[b]] c</b>'), fill('shown', 'Layer [[2]] is weak.', { q: 'Layer [[2]] is weak.' }), fill('told', 'The weak one is layer [[2|two]].', { q: 'The weak one is layer 2.' }), mcq('nine', [...'123456789']), mcq('tag', ['<p>', 'b']), { ...mcq('gone', ['a', 'b']), answer: 2 },
      calc('tiny', { answer: 1.6e-19 }, { steps: '<p>= <b>1.6 × 10⁻¹⁹</b></p>' }), calc('wide', { answer: 2, tol: 3 }), { id: 'pair', type: 'match', topic: 'fine', q: 'Match.', rows: [['', 'a']], choices: ['a', 'b'], why: 'So.' }, { id: 'points', type: 'short', topic: 'fine', q: 'Why?', model: 'So.', points: [''], marks: 1 }],
    drills: `[{ id: 'd', topic: 'fine', title: 'D', blurb: 'D', make: r => ({ q: 'It costs ' + undefined, parts: [{ label: 'x', answer: 1 }], steps: '<p><b>1</b></p>' }) }]` });
  assert.equal(r.ok, false);
  for (const [where, what] of [['topic open body', '<b> is still open'], ['topic twice', 'twice'], ['topic half', 'term 1 must be'], ['topic gap sum', 'a value is missing'], ['question bracket', 'Put a space'], ['question empty', 'empty answer'], ['question entity', 'plain text'], ['question around text', '<b> is never closed'], ['question nine', 'more than 8'], ['question tag option 1', 'never closed|shows nothing'], ['question gone', 'does not point at an option'],
    ['question tiny', 'power of ten'], ['question wide', 'tol'], ['question pair row 1', 'is empty'], ['question shown', 'shows its answer in q'], ['question told', 'shows its answer in q'], ['question points point 1', 'is empty'], ['drill d', 'a value is missing']]) assert.match(r.said, new RegExp(`ERROR  ${where}[^\\n]*(${what})`), where);
});
test('the writing is checked while exams.js is still missing', async t => {
  const r = await build(t, { questions: [mcq('early', ['a', 'b'], { why: 'It is correct.', paper: '2024', n: 'Q1', marks: 1 })] }); assert.equal(r.ok, false);
  assert.match(r.said, /ERROR  question early[^\n]*exams\.js|ERROR  question early[^\n]*paper/); assert.match(r.said, /FIX    question early[^\n]*why only says/);
});
test('the same question may be on two papers, with one answer', async t => {
  const course = { ...COURSE, similarity: 'high', papers: [{ id: 'old', label: 'Old' }, { id: 'new', label: 'New' }] }, on = (id, paper, more) => mcq(id, ['one', 'two'], { paper, n: 'Q1', marks: 2, ...more }), exam = id => ({ id, title: id, total: 2, sections: [{ title: 'Q1', marks: 2, items: ['q-' + id] }] });
  const same = await build(t, { course, questions: [on('q-old', 'old'), on('q-new', 'new')], exams: [exam('old'), exam('new')] }); assert.ok(same.ok, same.said); assert.doesNotMatch(same.said, /asks the same|the same question/);
  const other = await build(t, { course, questions: [on('q-old', 'old'), on('q-new', 'new', { answer: 1 }), mcq('mine', ['one', 'two'])], exams: [exam('old'), exam('new')] }); assert.match(other.said, /question q-new[^\n]*the same question as question q-old, but has another answer/); assert.match(other.said, /question mine[^\n]*asks the same as/);
});
test('without a past paper nothing claims that papers are a guide', async t => {
  const r = await build(t, { course: { ...COURSE, similarity: 'some' }, topics: [topic('fine', { body: '<p>This was <mark>asked</mark>.</p>' })] }); assert.match(r.said, /FIX    course\.similarity[^\n]*Write 'none'/); assert.match(r.said, /FIX    topic fine[^\n]*uses <mark>, but there are no past papers/);
});
test('tags and signs that a browser would silently change are found, and right ones pass', async t => {
  const r = await build(t, { questions: [mcq('field', ['&lt;p&gt;', '<input type="text">', 'c']), fill('raw', '<input type="[[text]]">', { code: 'html' }), fill('sign', 'free(&copy); [[x]]', { code: 'c' }), mcq('url', ['a?b=1&section=2', 'b', 'c'])] });
  assert.equal(r.ok, false); for (const [where, what] of [['question field option 2', 'real <input>'], ['question raw text', 'write < as &lt;'], ['question sign text', '"&copy"'], ['question url option 1', '"&section"']]) assert.match(r.said, new RegExp(`ERROR  ${where}[^\\n]*(${what})`), where);
  const ok = await build(t, { questions: [mcq('field', ['&lt;p&gt;', '&lt;input type="text"&gt;', 'AT&T &notin; R&D']), fill('raw', '&lt;input type="[[text]]"&gt; [[<b>x</b>]]', { code: 'html' }), fill('sign', 'lock(&lock); a &amp;&amp; [[b]]; x &lt; 3', { code: 'c' }), mcq('two', ['Line one.<br>Line two.', 'b', 'c'])] });
  assert.ok(ok.ok, ok.said);
});
test('a course file with the wrong shape is explained, not a crash', async t => {
  const r = await build(t, { course: { ...COURSE, chapters: undefined, papers: null, name: '' } }); assert.equal(r.ok, false);
  for (const what of ['needs chapters', 'needs papers', 'has no name']) assert.match(r.said, new RegExp(`ERROR  course: ${what}`)); assert.doesNotMatch(r.said, /TypeError|at file:/);
});
test('code, powers and fractions reach the AI in a readable form', async t => {
  const half = '<span class="frac"><span>1</span><span>2</span></span>', r = await build(t, { topics: [topic('fine', { body: `<p>x = <span class="frac"><span>${half}</span><span>3</span></span> and 10<sup>−3</sup>; <code>undefined</code> is a value</p>` })], questions: [fill('code', 'x = [[arr[0]]] [[||]] y;', { code: 'js' }), calc('small', { answer: 1.6, unit: '× 10⁻¹⁹ C' }, { steps: '<p>= <b>1.6 × 10⁻¹⁹ C</b></p>' })] });
  assert.ok(r.ok, r.said); const known = await r.read('worker/knowledge.js'); assert.ok(known.includes('((1) / (2)) / (3)') && known.includes('10^(−3)'), known.slice(0, 900));
});
test('the pages of a real paper are there, have the right size and hold nothing about the camera', async t => {
  const png = (w, h, more = '') => { const b = Buffer.alloc(33); b.writeUInt32BE(0x89504e47, 0); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return Buffer.concat([b, Buffer.from(more, 'latin1')]); }, page = (file, size, items) => ({ file, size, items });
  const pictures = { 'a.png': png(100, 141), 'b.png': png(100, 141, 'eXIf GPS'), 'c.png': Buffer.from('not a picture, only some words') }, one = (pages, more) => [{ id: 'real', title: 'Real', pages, ...more }], questions = [mcq('q', ['a', 'b'])];
  const r = await build(t, { questions, pictures, originals: one([page('a.png', [100, 140]), page('b.png', [100, 141], ['nobody']), page('c.png', [1, 1]), page('gone.webp', [1, 1])], { paper: 'x', note: '…' }) }); assert.equal(r.ok, false);
  for (const [where, what] of [['original real, page 1', 'size must be \\[100, 141\\]'], ['original real, page 2', 'unknown question "nobody"'], ['original real, page 2', 'data about the camera'], ['original real, page 3', 'not a WebP'], ['original real, page 4', 'there is no public/course/papers/gone.webp'], ['original real', 'unknown paper'], ['original real', 'note is still empty']]) assert.match(r.said, new RegExp(`ERROR  ${where}[^\\n]*(${what})`), what);
  const ok = await build(t, { questions, pictures, originals: one([page('a.png', [100, 141], ['q', ['q', 'Q2']])]) }); assert.ok(ok.ok, ok.said); assert.match(ok.said, /1 real paper with 1 page/);
});
test('the slides beside a topic are there, belong to it, and no other slide is on the site', async t => {
  const png = (w, h) => { const b = Buffer.alloc(33); b.writeUInt32BE(0x89504e47, 0); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; }, one = (n, more) => ({ n, file: `ch-2/0${n}.png`, size: [160, 90], topics: ['fine'], words: 'Hubs', ...more });
  const topics = [topic('fine', { src: 'Ch 2, slides 4–5; Final A Q3' })], deck = (...slides) => [{ id: 'ch-2', title: 'Ch 2', slides }];
  const r = await build(t, { topics, slides: deck(one(4, { size: [160, 100] }), one(5, { topics: ['gone'] }), one(6), one(7, { topics: [] }), one(7)), shots: { 'ch-2/04.png': png(160, 90), 'ch-2/05.png': png(160, 90), 'ch-2/07.png': png(160, 90), 'ch-2/08.png': png(160, 90), 'ch-2/private': 'words' } }); assert.equal(r.ok, false);
  for (const [where, what] of [['slides.js, Ch 2, slide 4', 'size must be \\[160, 90\\]'], ['slides.js, Ch 2, slide 5', 'unknown topic "gone"'], ['slides.js, Ch 2, slide 6', 'there is no public/course/slides/ch-2/06.png'], ['slides.js, Ch 2, slide 7', 'belongs to no topic'], ['slides.js, Ch 2, slide 7', 'is there twice'], ['public/course/slides/ch-2/08.png', 'everybody with the link could open it'], ['public/course/slides/ch-2/private', 'everybody with the link could open it']]) assert.match(r.said, new RegExp(`ERROR  ${where}[^\\n]*(${what})`), what);
  const shots = { 'ch-2/04.png': png(160, 90), 'ch-2/05.png': png(160, 90) }, ok = await build(t, { topics, slides: deck(one(4), one(5, { words: '' })), shots }); assert.ok(ok.ok, ok.said); assert.match(ok.said, /2 real slides/); assert.match(ok.said, /note   slides.js, Ch 2, slide 5: has no words/); assert.doesNotMatch(ok.said, /its src (names|does not)/);
  const sw = await ok.read('public/sw.js'); assert.match(sw, /SLIDES = \{"course\/slides\/ch-2\/04.png":"\w+","course\/slides\/ch-2\/05.png":"\w+"\}/); assert.doesNotMatch(sw.match(/FILES = (.*?), LATER/)[1], /slides\/ch-2/);
  const old = await build(t, { topics: [topic('fine', { src: 'Ch 2, slides 4–6' })], slides: deck(one(4), one(5)), shots }); assert.ok(old.ok, old.said); assert.match(old.said, /topic fine: its src names slides that are not beside it: Ch 2, slide 6/);
  const more = await build(t, { topics: [topic('fine', { src: 'Ch 2, slide 4' })], slides: deck(one(4), one(5)), shots }); assert.equal(more.ok, false); assert.match(more.said, /ERROR  topic fine: its src does not name Ch 2, slide 5/);
  const file = await build(t, { topics, slides: deck(one(4), one(5)), shots, settings: { host: 'file', ai: 'off' } }); assert.ok(file.ok, file.said); const page = await file.read('dist/x-1-final.html'); assert.equal(page.split(`id="slide:ch-2/04.png">${shots['ch-2/04.png'].toString('base64')}<`).length, 2);
});
test('the slides that a topic names are found in its source line', () => {
  const said = src => slidesIn(src).map(x => `${x.deck}: ${x.n}`).join(' | ');
  for (const [src, is] of [['Ch 2, slides 4–5, 19', 'Ch 2: 4,5,19'], ['Ch 7, slide 230; Final A Q1.5, Q1.6; student notes', 'Ch 7: 230'], ['CCNA3 Module 2, slides 42-43; CCNA3 Module 1, slide 13; Final Q29', 'CCNA3 Module 2: 42,43 | CCNA3 Module 1: 13'], ['Module 13, slides 16, 34–35 (not on this final)', 'Module 13: 16,34,35'], ['Lecture 1, slides 2 and 4', 'Lecture 1: 2,4'], ['المحاضرة 2، الشرائح 3–4، 7', 'المحاضرة 2: 3,4,7'], ['Ch 4, 6 and 7; Final A Q3', ''], ['All chapters', ''], ['Ch 1, slide 3; Ch 1, slides 3–4', 'Ch 1: 3,4']]) assert.equal(said(src), is, src);
  assert.equal(slidesIn('Handout 1, page 3')[0].page, true); assert.deepEqual(slidesIn('Ch 2, slides 5–4, 1–500, 7')[0], { deck: 'Ch 2', page: false, n: [7], wrong: ['5–4', '1–500'] });
});
test('list questions are checked, counted and known to the AI', async t => {
  const one = more => ({ topic: 'fine', q: 'List the two kinds of hubs.', items: [['Active', 'has power'], ['Passive', 'has none']], ...more });
  const r = await build(t, { questions: [mcq('q', ['a', 'b'])], lists: [one({ topic: 'gone' }), one({ items: [['One', '']] }), one({ asked: ['q'] }), one({ any: 2 }), one({ q: 'Use <b>it' })] }); assert.equal(r.ok, false);
  for (const [n, what] of [[1, 'unknown topic'], [2, 'at least two'], [3, 'not a question from a past paper'], [4, 'any must be smaller'], [5, 'never closed']]) assert.match(r.said, new RegExp(`ERROR  list ${n} [^\\n]*(${what})`), what);
  const ok = await build(t, { lists: [one(), one({ q: 'List the steps.', order: true, items: ['Plug in', ['Switch on', 'with the button']] })] }); assert.ok(ok.ok, ok.said); assert.match(ok.said, /2 list questions/); assert.ok((await ok.read('worker/knowledge.js')).includes('1. Plug in; 2. Switch on'));
});
test('comparisons are checked, counted and known to the AI', async t => {
  const one = more => ({ topic: 'fine', q: 'Compare a hub and a switch.', sides: ['Hub', 'Switch'], rows: [['Sends to', 'all ports', 'one port'], ['Layer', '1', '2']], ...more });
  const r = await build(t, { questions: [mcq('q', ['a', 'b'])], comparisons: [one({ topic: 'gone' }), one({ sides: ['Hub'] }), one({ rows: [['Layer', '1']] }), one({ asked: ['q'] }), one({ rows: [] }), one({ same: '<b>it' })] }); assert.equal(r.ok, false);
  for (const [n, what] of [[1, 'unknown topic'], [2, 'two to four'], [3, 'row 1 needs 3 texts'], [4, 'not a question from a past paper'], [5, 'needs rows'], [6, 'never closed']]) assert.match(r.said, new RegExp(`ERROR  comparison ${n} [^\\n]*(${what})`), what);
  const ok = await build(t, { comparisons: [one({ same: 'Both join computers.' })] }); assert.ok(ok.ok, ok.said); assert.match(ok.said, /1 comparison\b/); assert.ok((await ok.read('worker/knowledge.js')).includes('Sends to: Hub = all ports, Switch = one port'));
});
test('marks are never made up: a paper without printed marks has none, and a part of one is said to be a part', async t => {
  const course = { ...COURSE, similarity: 'some', papers: [{ id: 'a', label: 'A' }, { id: 'n', label: 'Notes' }] }, asked = (id, paper, more) => ({ id, type: 'tf', topic: 'fine', q: `Is ${id} so?`, answer: true, why: 'So.', paper, n: 'Q1', ...more });
  const good = await build(t, { course, questions: [asked('one', 'a', { marks: 2 }), asked('two', 'n')], exams: [{ id: 'a', title: 'A', total: 2, part: true, sections: [{ title: 'One', marks: 2, items: ['one'] }] }, { id: 'n', title: 'Notes', unmarked: true, sections: [{ title: 'Two', items: ['two'] }] }] });
  assert.ok(good.ok, good.said); const known = await good.read('worker/knowledge.js'); assert.match(known, /marks not known/); assert.doesNotMatch(known, /undefined/);
  const bad = await build(t, { course, questions: [asked('one', 'a'), asked('two', 'n', { marks: 1 })], exams: [{ id: 'a', title: 'A', total: 0, sections: [{ title: 'One', marks: 0, items: ['one'] }] }, { id: 'n', title: 'Notes', unmarked: true, total: 1, minutes: 20, sections: [{ title: 'Two', marks: 1, items: ['two'] }] }] });
  for (const said of ['marks that are printed on the paper', 'has marks, but its paper is unmarked', 'has marks, but the paper is unmarked', 'is unmarked, so it has no total', 'cannot be sat with a clock']) assert.ok(bad.said.includes(said), said + '\n' + bad.said);
});
test('flags without quotes, a real time, and an answer that can be right', async t => {
  const course = { ...COURSE, papers: [{ id: 'a', label: 'A' }] }, paper = more => ({ id: 'a', title: 'A', total: 2, sections: [{ title: 'One', marks: 2, items: ['one'] }], ...more }), one = { id: 'one', type: 'multi', topic: 'fine', q: 'Which two?', options: ['A', 'B', 'C'], answer: [0, 1], why: 'Because.', paper: 'a', n: 'Q1', marks: 2 };
  const said = async (more, q = {}) => (await build(t, { course, questions: [{ ...one, ...q }], exams: [paper(more)] })).said;
  assert.match(await said({ part: 'false' }), /part must be true or left out/); assert.match(await said({ minutes: 'unknown' }), /minutes must be a number/); assert.match(await said({}, { answer: [0, 1, 1] }), /same option twice/); assert.match(await said({ part: true, minutes: 90 }), /its time is for the whole paper/); assert.doesNotMatch(await said({ part: true }), /must be|whole paper/);
});
test('what the instructor named needs their words, and a topic for each of them', async t => {
  const group = more => ({ id: 'list', label: 'Professor’s notes', note: 'What the email lists.', said: 'Professor’s email', lines: { 'Fine things': ['fine'] }, ...more }), two = [topic('fine'), topic('other')];
  const ok = await build(t, { course: { ...COURSE, named: [group(), group({ id: 'bold', label: 'In bold' })] }, topics: two }); assert.ok(ok.ok, ok.said);
  const r = await build(t, { course: { ...COURSE, named: [group({ lines: { 'Fine things': ['fine', 'gone'], 'Hard things': [] } }), group({ id: 'whole', note: '', lines: ['fine'] })] }, topics: two }); assert.equal(r.ok, false);
  for (const what of ['"Fine things" has the unknown topic "gone"', '"Hard things" has no topic', 'not "whole"', 'has no note', 'needs lines']) assert.ok(r.said.includes(what), what);
});
test('the site keeps itself for the time without internet, and every change makes a new version', async t => {
  const one = await build(t, { pictures: { 'page 1.png': 'x' } }), two = await build(t, { topics: [topic('fine', { hook: 'Five.' })] }), file = await build(t, { settings: { host: 'file', ai: 'off' } });
  assert.ok(one.ok && two.ok && file.ok, one.said + two.said + file.said); const number = async b => (await b.read('public/index.html')).match(/<meta name="build" content="(\w{16})">/)?.[1], sw = await one.read('public/sw.js');
  assert.ok(sw.includes(`BUILD = '${await number(one)}'`)); assert.notEqual(await number(one), await number(two)); assert.match(sw, /FILES = \{"":"","app\/ai\.js":"\w{16}"/); assert.match(sw, /LATER = \{"course\/papers\/page%201\.png":"2d711642b726b044".*"icon-180\.png"/); assert.doesNotMatch(sw.split('\n')[1], /app\/sw\.js|_headers/);
  const icon = await one.read('public/icon-180.png', null); assert.equal(icon.readUInt32BE(16), 180); assert.equal(icon.subarray(1, 4).toString(), 'PNG'); assert.equal(JSON.parse(await one.read('public/manifest.webmanifest')).display, 'standalone');
  const round = JSON.parse(await one.read('public/manifest.webmanifest')).icons.filter(i => i.purpose === 'maskable'); assert.deepEqual(round.map(i => i.src), ['icon-maskable.png']); assert.equal((await one.read('public/icon-maskable.png', null)).readUInt32BE(16), 512);
  assert.equal(await number(file), undefined); await assert.rejects(file.read('public/sw.js'));
});
