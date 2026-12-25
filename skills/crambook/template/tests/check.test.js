import test from 'node:test';
import assert from 'node:assert/strict';
import { BLANK, answersOf, checkBlank, checkNumber, readNumber, nearly } from '../public/app/check.js';

test('capitals never make a blank wrong, but the student is told', () => {
  assert.deepEqual(checkBlank('bcwp', 'BCWP'), { ok: true, expected: 'BCWP', caps: true });
  assert.equal(checkBlank('BCWP', 'BCWP').caps, false);
  assert.equal(checkBlank('queryselector', 'querySelector', true).caps, true);
  assert.equal(checkBlank('Critical path', 'critical path').caps, false);      // the start of a sentence
  assert.equal(checkBlank('Console.log', 'console.log', true).caps, true);     // but not in code
});
test('spaces, full stops, articles and other accepted answers', () => {
  for (const typed of ['  the critical  path. ', 'critical-path']) assert.ok(checkBlank(typed, 'critical path').ok, typed);
  assert.ok(checkBlank('AC', 'ACWP|AC').ok);
  assert.ok(checkBlank('a=b', 'a = b;', true).ok);
  for (const typed of ['', 'critical', 'BCWS']) assert.equal(checkBlank(typed, 'BCWP').ok, false, typed);
});
test('plurals, spelling variants, numbers and one wrong letter are accepted', () => {
  for (const [typed, answer] of [['defect', 'defects'], ['Defects', 'defect'], ['losses', 'loss'], ['quality', 'qualities'], ['optimising', 'optimizing'], ['use case', 'use cases'], ['.65', '0.65'], ['40 %', '40'], ['40 percent', '40']]) { const r = checkBlank(typed, answer); assert.ok(r.ok && !r.spelling, `${typed} for ${answer}`); }
  for (const [typed, answer] of [['maintainabilty', 'maintainability'], ['correctnes', 'correctness'], ['intergity', 'integrity'], ['integirty', 'integrity'], ['uncertianty', 'uncertainty']]) { const r = checkBlank(typed, answer); assert.ok(r.ok, `${typed} for ${answer}`); }
  assert.equal(checkBlank('integirty', 'integrity').spelling, true); assert.equal(checkBlank('integirty', 'integrity').expected, 'integrity');
});
test('but a different word is still wrong', () => {
  for (const [typed, answer] of [['BCW', 'BCWS'], ['BCWP', 'BCWS'], ['threat', 'treat'], ['transfer', 'tolerate'], ['indirect', 'direct'], ['predictable', 'unpredictable'], ['external', 'internal'], ['reactive', 'proactive'], ['atypical', 'typical'], ['cos', 'cost'], ['5', '4'], ['0.1', '0.01'], ['level 2', 'level 3'], ['', 'defects'], ['.', 'defects'], ['C', 'RE']]) assert.equal(checkBlank(typed, answer).ok, false, `${typed} for ${answer}`);
  assert.equal(checkBlank('getElementById', 'getElementsById', true).ok, false);      // code must be exact
});
test('Arabic answers, however they are typed', () => {
  for (const [typed, answer] of [['فعلية', 'فعليّة'], ['اسميـــة', 'اسمية'], ['اسمية', 'الاسمية'], ['جملة اسمية', 'الجملة الاسمية'], ['فعلية؟', 'فعلية']]) assert.deepEqual(checkBlank(typed, answer), { ok: true, expected: answer, caps: false }, typed);
  for (const [typed, answer] of [['فعليه', 'فعلية'], ['الإسمية', 'الاسمية'], ['مبني', 'مبنى'], ['إلتزام', 'التزام'], ['التزام', 'إلتزام']]) assert.deepEqual(checkBlank(typed, answer), { ok: true, expected: answer, caps: false, spelling: true }, typed);
  for (const [typed, answer] of [['الرسمية', 'الاسمية'], ['المبتدأ', 'الفاعل'], ['ال', 'الاسم']]) assert.equal(checkBlank(typed, answer).ok, false, typed);
  for (const typed of ['٣٫١٤', '٣،١٤', '3,14']) assert.ok(checkNumber(typed, { answer: 3.14 }), typed);
});
test('an address is not a number, and a short word is never a spelling mistake', () => {
  assert.ok(!checkBlank('10.0.5.0', '10.0.3.2').ok); assert.ok(!checkBlank('255.255.0.0', '255.255.255.0').ok); assert.ok(checkBlank('10.0.3.2', '10.0.3.2').ok); assert.ok(checkBlank('١٠.٠.٣.٢', '10.0.3.2').ok); assert.ok(!checkBlank('١٠.٠.٥.٠', '10.0.3.2').ok); assert.ok(checkBlank('1.234.567', '1234567').ok);
  assert.ok(!checkBlank('router E', 'router D').ok); assert.ok(!checkBlank('phase to one', 'phase of one').ok); assert.ok(checkBlank('critcal path', 'critical path').ok); assert.ok(checkBlank('Router d', 'router D').ok);
});
test('a unit or a sum that changes the number', () => {
  const ms = { answer: 8, unit: 'ms' }, money = { answer: 268888.89, pre: '$' }, s = { answer: 80, unit: 'seconds' };
  for (const [typed, part, right] of [['8 ms', ms, true], ['8 seconds', ms, false], ['0.008 s', ms, true], ['8 s', { answer: 8, label: 'Average waiting time (ms)' }, false], ['1 min 20 s', s, true], ['80 sec', s, true], ['12 weeks', { answer: 12, unit: 'days' }, false], ['12 days', { answer: 12, unit: 'working days' }, true], ['12 hours', { answer: 12, unit: 'person-hours' }, true], ['5000 kbps', { answer: 5, unit: 'Mbps' }, true],
    ['268,888.89 million', money, false], ['0.268889 million', money, true], ['7 + 1', { answer: 7 }, false], ['3 + 4', { answer: 7 }, true], ['7 or 8', { answer: 7 }, false], ['1,000 - 250', { answer: 750 }, true],['8 kg', ms, false], ['-0.008 s', ms, false], ['0.004 + 0.004 s', ms, true], ['4 + 4 ms', ms, true], ['0.016 s / 2', ms, true], ['0.008 s * 2', ms, false], ['0.007 s + 1 ms', ms, true], ['8%', ms, false], ['(3+4)', { answer: 7 }, true], ['7 + (1)', { answer: 7 }, false], ['(3 + 4) / 2', { answer: 3.5 }, true], ['7 / 0', { answer: 7 }, false], ['1 + 2 * 3', { answer: 7 }, true], ['3 x 4', { answer: 12 }, true], ['(3,500)', { answer: -3500 }, true], ['1.2e-3', { answer: 0.0012 }, true], ['about 7', { answer: 7 }, true], ['SAR 1,200 + SAR 300', { answer: 1500 }, true], ['8 MB', { answer: 8, unit: 'MB' }, true], ['8 ms (approx.)', ms, true], ['-5 days', { answer: -5, unit: 'days' }, true],
    ...[['10M', 10, 'Mbps', true], ['10 Mb', 10, 'Mbps', true], ['64k', 64, 'kbps', true], ['4K', 4, 'KB', true], ['5 bits per second', 5, 'bps', true], ['10 megabits per second', 10, 'Mbps', true], ['1 MB/s', 1, 'Mbps', false], ['1 MBps', 8, 'Mbps', true], ['1 MB/s', 1, 'MB/s', true], ['8 × 10^-3 s', 8, 'ms', true], ['8e-3 s', 8, 'ms', true], ['8 × 10⁻³ s', 8, 'ms', true], ['2 × 10^6 bps', 2, 'Mbps', true], ['0.8(10) + 0.2(110)', 30, 'ns', true], ['8 m', 8, 'min', true]].map(([t, answer, unit, right]) => [t, { answer, unit }, right]),
    ['2^8 - 2', { answer: 256 }, false], ['2^8 - 2', { answer: 254 }, true], ['2^10', { answer: 1024 }, true], ['7 to 8', { answer: 7 }, false], ['7 and 8', { answer: 7 }, false], ['268,888.89 m', { answer: 268888.89, pre: 'SAR ' }, false], ['2.5 x 10^-3', { answer: 0.0025 }, true], ['1.2 million', { answer: 1.2e6 }, true], ['5 m', { answer: 5 }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
});
test('numbers the way people type them', () => {
  for (const [typed, value] of [['$20,160', 20160], ['-5', -5], ['(5)', -5], ['−$3.5k', -3500], ['80 %', 80], ['.8', 0.8], ['٢٠', 20], ['20 160', 20160]]) assert.equal(readNumber(typed), value, typed);
  for (const [typed, value] of [['1,234.5', 1234.5], ['12,5', 12.5], ['0,125', .125], ['1.250,5', 1250.5], ['1.250.000', 1250000], ['1,23,456', 123456], ["1'234'567", 1234567], ['5.', 5], ['3/4', .75], ['-3/4', -.75], ['40/50 = 0.8', .8], ['x = 12', 12], ['12 =', 12], ['- 5', -5],
    ['2.5e3', 2500], ['2.5E-3', .0025], ['2.5 x 10^-3', .0025], ['2.5*10**3', 2500], ['2.5 × 10⁻³', .0025], ['10^3', 1000], ['2^10', 1024], ['1.2 million', 1.2e6], ['3 thousand', 3000], ['3 bn', 3e9], ['5 months', 5], ['12 km', 12], ['SAR 1,500', 1500], ['1500 SAR', 1500], ['about 7.5 days', 7.5], ['۱۲٫۵', 12.5]]) assert.ok(Math.abs(readNumber(typed) - value) < 1e-9, `${typed}: ${readNumber(typed)}`);
  for (const nothing of ['', 'abc', '-', '.', ',', '%', '=']) assert.ok(Number.isNaN(readNumber(nothing)), nothing);
});
test('a box knows what it counts in', () => {
  const thousands = { answer: 429, label: 'Cost (SAR k)' }, share = { answer: .8 }, small = { answer: .0375 }, tiny = { answer: 1.6, unit: '× 10⁻¹⁹ C' };
  for (const [typed, part, right = true] of [['5 m', { answer: 5, unit: 'm' }], ['5m', { answer: 5e6 }], ['300 K', { answer: 300, unit: 'K' }], ['12 person-months', { answer: 12, unit: 'person-months' }], ['5m^2', { answer: 5, unit: 'm²' }], ['1.2 million', { answer: 1.2, unit: 'million' }],
    ['429', thousands], ['$429k', thousands], ['429,000', thousands], ['5000', { answer: 5, unit: 'km' }, false], ['300 g', { answer: .3, unit: 'kg' }],
    ['80%', share], ['0.8', share], ['80', share, false], ['0.8', { answer: 80, unit: '%' }], ['80%', { answer: 80, label: 'Done (%)' }],
    ['0.0375', small], ['0.038', small], ['0.04', small], ['0.03', small, false], ['0', small, false], ['-0.0375', small, false], ['0', { answer: 2.8e-14 }],
    ['1.6', tiny], ['1.6 × 10^-19', tiny], ['1.6×10⁻¹⁹ C', tiny], ['1.6e-19', tiny], ['1.7', tiny, false], ['', { answer: 0 }, false], ['abc', { answer: 0 }, false], ['(3,500)', { answer: -3500 }]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
});
test('blanks in code may have brackets and bars of their own', () => {
  assert.deepEqual('x = [[arr[0]]]; [[a|b]]'.split(BLANK), ['x = ', 'arr[0]', '; ', 'a|b', '']);
  assert.deepEqual(answersOf('a || b|b || a'), ['a || b', 'b || a']);
  for (const [typed, answer] of [['arr[ 0 ]', 'arr[0]'], ['||', '||'], ['a||b', 'a || b'], [';', ';'], [':', ':']]) assert.ok(checkBlank(typed, answer, true).ok, answer);
  for (const [typed, answer] of [['', ';'], ['', ':'], ['.', ':'], ['&&', '||']]) assert.equal(checkBlank(typed, answer, true).ok, false, `"${typed}" for ${answer}`);
});
test('rounding is fine, wrong is wrong', () => {
  assert.ok(nearly(0.83, { answer: 0.8333 }));
  assert.ok(nearly(0.8, { answer: 80, unit: '%' }));
  assert.ok(!nearly(0.93, { answer: 0.8333 }));
  assert.ok(!nearly(-5000, { answer: 5000 }));
  assert.ok(!nearly(NaN, { answer: 0 }));
});
