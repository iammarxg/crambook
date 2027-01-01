import test from 'node:test';
import assert from 'node:assert/strict';
import { quality, wrongSums } from '../quality.mjs';
import { table } from '../public/app/kit.js';

test('finds sums that do not add up', () => {
  for (const s of ['C = 22 × 200 × 12 = $52,900', '40% × 100,000 = 4,000', 'SV = 40 − 50 = 10', '<span class="frac"><span>134</span><span>12.1</span></span> = 12.07', 'FP = 200 × (0.65 + 0.01 × 45) = 200 × 1.10 = 230', '2 × 10<sup>3</sup> = 200', '300 × 400 = 1.3 × 10⁵']) assert.equal(wrongSums(s).length, 1, s);
});
test('and leaves right ones and plain text alone', () => {
  for (const s of ['C = 22 × 200 × 12 = <b>$52,800</b>', '0.30 × 380 + 0.70 × 450 = 114 + 315 = $429k', '220 ÷ 9 = 24.44 person-months', '24.44… × 11,000 = $268,889', '(80,000 − 50,000) ÷ 50,000 × 100% = 60%', 'Week 3 = the start. 5 + 5 = 10 days', 'P1 × 5 = 3', 'SV = 40 − 50 = −10 (behind)', '10 ÷ 3 = 3.33, then × 2', 'EV = 40 and PV = 50', '<code>x = 5 - 3 = y</code>', '2 × 10<sup>3</sup> = 2,000', '300 × 400 = 1.2 × 10⁵', '3.2 × 10⁻¹⁹ ÷ 2 = 1.6 × 10⁻¹⁹', '2<sup>10</sup> = 1,024', '<span class="frac"><span>8</span><span><span class="frac"><span>4</span><span>2</span></span></span></span> = 4']) assert.deepEqual(wrongSums(s), [], s);
});

const topic = { id: 'a', ch: 'c', level: 'must', title: 'Average speed', sum: 'Distance divided by time.', src: 'Slide 1', hook: 'Cover the letter you want in the triangle.', keys: ['Speed = distance ÷ time.', 'Stops count as time.'], terms: [['Speed', 'Distance ÷ time']], body: `<p>${'A car covers a distance in some time, for example on a road. '.repeat(7)}</p><ul><li>One</li></ul>` };
const question = { id: 'q', type: 'mcq', topic: 'a', q: 'What is speed?', options: ['Distance ÷ time', 'Time ÷ distance', 'Distance × time'], answer: 0, why: 'Speed says how much distance fits in one hour.' };
const run = (t = {}, q = {}, extra = {}) => quality({ course: { chapters: [{ id: 'c', title: 'C', blurb: 'One.' }], ask: ['a', 'b', 'c'], similarity: 'some' }, topics: [{ ...topic, ...t }], questions: [{ ...question, ...q }], exams: [], drills: [], knowledge: ['slides.md'], random: () => ({}), ...extra }).fix;
test('a well written topic and question pass', () => assert.deepEqual(run(), []));
test('words that only look like a left-over are fine', () => {
  assert.deepEqual(run({ body: topic.body + '<p>A todo list uses the placeholder attribute.</p>' }), []);
  for (const left of ['TODO: add an example', 'Placeholder', 'Your answer here']) assert.ok(run({ body: `${topic.body}<p>${left}</p>`, sum: left }).some(f => f.includes('placeholder text')), left);
});
test('a calculation inside a sentence in Arabic', () => {
  const body = s => ({ body: `${topic.body}<p>${s}</p>` }), found = s => run(body(s)).some(f => f.includes('turned round'));
  for (const s of ['الناتج 10 ÷ 5 = 2.', 'اقسم <b>10 ÷ 5</b> أولاً.', 'السرعة = 100 ÷ 5']) assert.ok(found(s), s);
  for (const s of ['الناتج <bdi>10 ÷ 5 = 2</bdi>.', 'من القانون V = 5 × 10 = 50 V.', 'بين 2020-2024، أي 5 سنوات.', 'السرعة = المسافة ÷ الزمن', 'It is 10 ÷ 5 = 2, in Arabic اثنان.']) assert.ok(!found(s), s);
});
test('powers, code and blanks that are written well pass', () => {
  assert.deepEqual(run({ body: topic.body + '<p>About 2 × 10<sup>8</sup> m/s. In C, <code>a^b</code> is XOR.</p>', eqs: ['Hosts = 2<sup>32 − n</sup> − 2'] }), []);
  assert.deepEqual(run({}, { type: 'fill', options: undefined, text: 'First [[SYN]], then the [[transmission]] delay. [[Delay]] adds up, as in SYN-ACK.' }), []);
});
test('lines of code, wrapped sentences and pictures with a caption pass', () => {
  assert.deepEqual(run({}, { type: 'fill', options: undefined, code: 'text', text: 'Mask: [[255]]\nWildcard: [[0]]' }), []);
  assert.deepEqual(run({}, { type: 'fill', options: undefined, text: 'A long sentence with a [[blank]] that goes on\nin the next line of the file.' }), []);
  assert.deepEqual(run({}, { q: 'Look. <figure><svg viewBox="0 0 1 1" aria-label="x"></svg><figcaption>A and B are joined.</figcaption></figure>' }), []);
});
test('a web or programming course may show tags, styles, colours and code as text', () => {
  const more = s => ({ body: topic.body + s });
  for (const [t, q] of [[more('<p>Write <code>&lt;p style="color:#ff0000" class="box"&gt;</code> for red text.</p>')], [{}, { options: ['&lt;p style="color:red"&gt;', '&lt;p class="red"&gt;', '#ff0000'] }], [{}, { type: 'fill', options: undefined, text: 'The largest heading is [[<h1>]], and [[<font color="red">]] is old.' }],
    [more('<p>Use <code>a[href^="https"]</code>. The pattern ^a means: starts with a. <code>5 * 3 - 1</code> is code.</p>')], [more('<p>10.0.0.0/8, version 3.10-2, 24/7, 1920 × 1080.</p>'), { options: ['COUNT(*)', '<code>2 ** 3</code>', 'i++'] }]]) assert.deepEqual(run(t, q), []);
});
test('the usual mistakes of a hurried writer are caught', () => {
  const calc = { type: 'calc', options: undefined, answer: undefined, parts: [{ label: 'Speed', answer: 50 }] };
  for (const [what, t, q] of [
    ['Markdown', { body: topic.body + '<p>**Speed** matters</p>' }], ['LaTeX', { body: topic.body + '<p>$$\\frac{a}{b}$$</p>' }], ['own style', { body: topic.body + '<p style="color:red">x</p>' }], ['the class', { body: topic.body + '<div class="card">x</div>' }],
    ['emoji', { hook: 'Fast car 🚗 on a long road' }], ['em dash', { sum: 'Speed — distance over time.' }], ['filler', { body: topic.body + '<p>It is important to note that speed matters.</p>' }], ['hyphen', { body: topic.body + '<p>It is 5 - 3 here.</p>' }],
    ['memory trick', { hook: 'Remember this formula well.' }], ['only', { body: '<p>Speed is distance over time.</p>' }], ['Title Case', { title: 'The Average Speed Formula' }], ['repeats', { hook: topic.keys[1] }], ['no src', { src: '' }], ['with ^', { body: topic.body + '<p>About 2 × 10^8 m/s.</p>' }], ['with ^', { eqs: ['Hosts = 2^(32 − n) − 2'] }], ['calculation is wrong', { first: { steps: [['A', '2 × 4 = 9']] } }], ['fixed colours', { body: topic.body + '<figure><svg viewBox="0 0 1 1" aria-label="x"><path fill="#ff0000"/></svg></figure>' }],
    ['delay delay', {}, { type: 'fill', options: undefined, text: 'It is the [[transmission delay|transmission]] delay.' }], ['Markdown', {}, { points: ['**One**'] }], ['line breaks', {}, { type: 'fill', options: undefined, text: '1. [[Listen]]\n2. [[Send]]' }], ['line breaks', {}, { type: 'fill', options: undefined, text: 'Mask: [[255]]\nWildcard: [[0]]' }], ['caption', {}, { q: 'Look. <figure><svg viewBox="0 0 1 1" aria-label="x"></svg></figure>' }],
    ['only says', {}, { why: 'This is the correct answer.' }], ['above', {}, { options: ['Distance ÷ time', 'Time', 'All of the above'] }], ['gives it away', {}, { options: ['The whole distance divided by the whole time with stops', 'Time', 'Distance'] }],
    ['no equation', {}, { ...calc, steps: '<ol class="steps"><li>100 ÷ 2 = <b>50</b></li></ol>' }], ['nowhere in the steps', {}, { ...calc, steps: '<ol class="steps"><li>100 ÷ 4 = <b>25</b></li></ol>' }], ['bold', {}, { ...calc, steps: '<ol class="steps"><li>100 ÷ 2 = 50</li></ol>' }], ['calculation is wrong', {}, { ...calc, steps: '<ol class="steps"><li>100 ÷ 2 = 60, so <b>50</b></li></ol>' }]
  ]) { const found = run(t, q); assert.ok(found.some(f => f.includes(what)), `${what}: ${found.join(' | ') || 'nothing found'}`); }
});
test('an answer with several parts has a line for each', () => {
  const short = model => run({}, { type: 'short', options: undefined, answer: undefined, marks: 1, model, points: ['One', 'Two'] }).some(f => f.includes('its own line'));
  for (const s of ['1. Listen. 2. Send. 3. Wait.', '<b>Hub</b>: sends to all ports. <b>Switch</b>: sends to one.', '<b>Hub</b> is old. <b>Switch</b> (new) is better.', '<p><b>A</b> controls this. </p><p><b>Hub</b>: all. <b>Switch</b>: one.</p>']) assert.ok(short(s), s);
  for (const s of ['<ul><li><b>Hub</b>: sends to all ports.</li><li><b>Switch</b>: sends to one.</li></ul>', '<ol class="steps"><li>Listen</li><li>Send</li></ol>', '<b>Hub</b>: all.<br><b>Switch</b>: one.', 'The <b>first</b> part and the <b>second</b> part.', 'Version 1.2 has 2.5 GB.']) assert.ok(!short(s), s);
});
test('list questions: short items, no question twice', () => {
  const list = more => ({ topic: 'a', q: 'List two kinds of hubs.', items: [['Active', 'has power'], ['Passive', 'has none']], ...more }), said = lists => run({}, {}, { lists }).join('\n');
  assert.equal(said([list()]), ''); assert.match(said([list(), list()]), /there twice/); assert.match(said([list({ items: [['Active', 'word '.repeat(26)], ['Passive', '']] })]), /too long/);
});
test('comparisons: short cells, real differences, no question twice', () => {
  const one = more => ({ topic: 'a', q: 'Compare a hub and a switch.', sides: ['Hub', 'Switch'], rows: [['Sends to', 'all ports', 'one port'], ['Layer', '1', '2']], ...more }), said = comparisons => run({}, {}, { comparisons }).join('\n');
  assert.equal(said([one()]), ''); assert.equal(said([one({ rows: [['Command', '<code>show a</code>', '<code>show b</code>'], ['Layer', '1', '2']] })]), ''); assert.match(said([one(), one()]), /there twice/); assert.match(said([one({ rows: [['Layer', '1', '2']] })]), /only one difference/);
  assert.match(said([one({ rows: [['Layer', '1', '2'], ['Cable', 'copper', 'Copper']] })]), /no difference/); assert.match(said([one({ rows: [['Layer', '1', '2'], ['Job', 'word '.repeat(15), 'none']] })]), /At most 14/);
});
test('claims about the exam in other words and languages, and honest sentences that sound alike', () => {
  const said = s => run({ body: `${topic.body}<p>${s}</p>` }).some(f => f.includes('nobody can prove'));
  for (const s of ['This question is guaranteed to appear on the exam.', 'It is sure to come up.', 'The name alone usually earns half.', 'This is often tested in the final.', 'غالبًا ما يُسأل هذا السؤال في الامتحان.', 'Cette question revient souvent à l’examen.', 'Esta pregunta siempre sale en el examen.', 'Das wird oft gefragt.', 'The 2023 final gave half a mark each. This question is guaranteed to appear on the exam.', 'It is likely to come up on the exam.']) assert.ok(said(s), s);
  for (const s of ['An operating system is often tested under load.', 'The instructor will provide a formula sheet, as confirmed by email.', 'The 2023 paper awards half a mark each for the two definitions.', 'Software is usually tested by another team.', 'يعمل النظام غالبًا بسرعة.', 'Le système répond souvent vite.', 'Frequently asked questions', 'The next page is likely to be on disk.', 'A fair die is equally likely to come up six as one.', 'Nothing is guaranteed to appear on the exam.', 'El sol siempre sale por el este.', 'Le prix revient souvent au niveau initial.']) assert.ok(!said(s), s);
});
test('claims about the exam that nobody can prove are caught, and facts pass', () => {
  const found = s => run({ body: `${topic.body}<p>${s}</p>` }).some(f => f.includes('nobody can prove'));
  for (const s of ['This is often asked.', 'It is the favorite trick in multiple choice.', 'The name alone is usually half the marks.', 'The exam loves this list.', 'This will probably be asked.', 'Two reasons earn full marks.', 'A number alone often loses the last mark.']) assert.ok(found(s), s);
  for (const s of ['It was asked on the 2023 final.', 'The instructor’s email names it.', 'Requirements are often unclear at the start.', 'Changes are often beneficial.', 'It was worth 1 mark on that paper.', 'A car usually costs more.']) assert.ok(!found(s), s);
});
test('a table of short words stays a table on a phone, and a long one that does not is pointed out', () => {
  const short = table(['Activity', 'Predecessor', 'Duration (days)'], [['A', '–', '3'], ['B', 'A', '4']]), five = table(['Activity', 'Predecessor', 'Optimistic', 'Most likely', 'Pessimistic'], Array.from({ length: 8 }, (_, i) => ['ABCDEFGH'[i], '–', '3', '4', '5']));
  assert.match(short, /class="fit"/); assert.doesNotMatch(five, /class="fit"/); assert.doesNotMatch(table(['Kind', 'Meaning'], [['a', 'b'], ['c', 'd']]), /class="fit"/); assert.doesNotMatch(table(['Kind', 'Meaning', 'Example'], [['Tangible', 'Easily measured in dollars', 'Rent'], ['Sunk', 'Spent in the past', 'Old']]), /class="fit"/); assert.doesNotMatch(table(['A', 'B', 'C'], [['x', '{{0}}', '1'], ['y', '{{1}}', '2']]), /class="fit"/);
  const said = body => quality({ course: { chapters: [{ id: 'c', title: 'C', blurb: 'One.' }], ask: ['a', 'b', 'c'], similarity: 'some' }, topics: [{ ...topic, body: topic.body + body }], questions: [question], exams: [], drills: [], knowledge: ['slides.md'], random: () => ({}) }).note.some(n => n.includes('8 cards on a phone'));
  assert.ok(said(five)); assert.ok(!said(short));
});
