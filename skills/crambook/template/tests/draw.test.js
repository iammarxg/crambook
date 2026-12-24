import test from 'node:test';
import assert from 'node:assert/strict';
import { flow, cycle, tree, stairs, graph, timeline, network } from '../public/app/draw.js';
import { way } from '../public/app/kit.js';

const all = [timeline('FCFS', [['P1', 0, 24], ['P2', 24, 27], ['P3', 27, 30]], { unit: 'ms' }), timeline('Plan', [['Design', 0, 4], ['Build', 3, 9], ['Test', 8, 12]], { today: 6 }), flow('Steps', ['Assessment', 'Gap analysis', ['Education and training', true], 'Selection', 'Installation']), cycle('Sprint', ['Requirements', 'Design', 'Implementation', 'Testing', 'Deployment'], 'Every two weeks'),
  tree('Risks', 'Software risks', [['Project risks', ['schedule', 'budget']], 'Technical risks', ['Business risks', ['market & sales']]]), stairs('Levels', [['Initial', 'chaos'], ['Managed', 'each project plans its own work'], 'Defined']),
  network('Two routers', { A: [60, 20], B: [300, 20, 'Router B', ['10.0.0.2', 'priority 1'], true], C: [180, 110] }, [['A', 'B', '10.0.0.0/24'], ['A', 'C', 'cost 5', { arrow: true }], ['B', 'C', 7, { dashed: true, move: [4, 0] }]], [[90, 38, '.1', 'start']]),
  graph('Earned value', { y: 'cost', today: 0.5, lines: [{ name: 'PV', points: [[0, 0], [0.5, 0.5], [1, 0.9]] }, { name: 'EV', main: true, points: [[0, 0], [0.5, 0.3]] }] })];

test('a text in Arabic or Hebrew reads from right to left, also when it starts with an English word', () => {
  for (const s of ['الجملة الاسمية', 'HTTP هو بروتوكول لنقل صفحات الويب.', '<p class="very-long-class-name">نعم</p>', 'ما ناتج <code>console.log(1)</code>؟', 'שלום', 'قانون أوم (Ohm)']) assert.equal(way(s), 'rtl', s);
  for (const s of ['Average speed', 'The word نعم means yes', '5 + 3 = 8', '', 'Größe', 'Скорость', '速度']) assert.equal(way(s), 'ltr', s);
  assert.equal(way(undefined, null, 'الجهد'), 'rtl');
});
test('diagrams have a size, a label, only theme colours, and nothing outside', () => {
  for (const svg of all) {
    assert.match(svg, /viewBox="0 0 400 \d+"/); assert.match(svg, /aria-label="[^"]+"/); assert.doesNotMatch(svg, /#[0-9a-f]{3,6}["';]|NaN|undefined/);
    const h = Number(svg.match(/viewBox="0 0 400 (\d+)"/)[1]);
    for (const [, x, y, w, t] of svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/g)) assert.ok(+x >= 0 && +x + +w <= 400 && +y >= 0 && +y + +t <= h, svg.slice(0, 90));
    for (const [, y] of svg.matchAll(/<text x="[\d.-]+" y="([\d.-]+)"/g)) assert.ok(+y > 8 && +y <= h);
  }
});
test('a network says what is wrong with it', () => { assert.throws(() => network('x', { A: [5, 20], B: [200, 20] }, []), /outside the picture/); assert.throws(() => network('x', { A: [50, 20], B: [200, 20] }, [['A', 'Z']]), /not a node/); });
test('diagrams escape text and refuse too many items', () => { assert.match(all[4], /market &amp; sales/); assert.throws(() => cycle('x', ['a', 'b']), /3 to 6/); assert.throws(() => flow('x', Array(9).fill('a')), /2 to 8/); assert.throws(() => timeline('x', [['P1', 3, 3], ['P2', 3, 5]]), /end after/); });
