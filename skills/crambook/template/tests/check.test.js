import test from 'node:test';
import { identity } from '../public/app/check.js';
import assert from 'node:assert/strict';
import { BLANK, answersOf, checkBlank, checkNumber, readNumber, nearly } from '../public/app/check.js';
import { united, unitedList, merged } from '../public/app/merge.js';
import { unitedText, onePad } from '../public/app/onepad.js';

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
test('a percent sign counts, and a unit counts with and without a space', () => {
  const eighty = { answer: 80, unit: '%' }, half = { answer: .5 }, line = { answer: 8, unit: 'Mbps' }, metres = { answer: 2, unit: 'm' }, ms = { answer: 8, unit: 'ms' };
  for (const [typed, part, right] of [['0.8%', eighty, false], ['8e-1%', eighty, false], ['0.8', eighty, true], ['٨٠٪', eighty, true], ['4/5', eighty, true], ['1/2%', half, false], ['1/2', half, true], ['50%', half, true], ['80 percent', eighty, true],
    ['1MB/s', line, true], ['1 MB/s', line, true], ['8MB/s', line, false], ['8 MB/s', line, false], ['8Mb/s', line, true], ['8Mbps', line, true], ['2000000', metres, false], ['2e6 m', metres, false], ['200 cm', metres, true], ['2', metres, true], ['300000', { answer: 300, unit: 'K' }, false], ['5000', { answer: 5, label: 'People (k)' }, true], ['5000000', { answer: 5, unit: 'm', pre: '$' }, true],
    ['8 volts', ms, false], ['8 kW', ms, false], ['8 V', ms, false], ['2 V', { answer: .002, unit: 'kV' }, true], ['2 volts', { answer: .002, unit: 'kV' }, true], ['2 V', { answer: 2, unit: 'kV' }, false], ['5 V', { answer: 5, unit: 'V' }, true], ['5 kV', { answer: 5000, unit: 'volts' }, true], ['12 W', { answer: 12, label: 'Duration (weeks)' }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
});
test('what is counted is right or wrong, what is measured may be rounded', () => {
  for (const [typed, part, right] of [['28540', { answer: 28680, label: 'Physical address' }, false], ['28,680', { answer: 28680, label: 'Physical address' }, true], ['2290', { answer: 2288, unit: 'bytes' }, false], ['1333.33', { answer: 1333, unit: 'bytes' }, true], ['20150', { answer: 20160, pre: '$', label: 'Risk exposure' }, true], ['1005', { answer: 1000, unit: 'bytes/s' }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
  assert.ok(!checkBlank('a + +', 'a++', true).ok); assert.ok(checkBlank('a ++', 'a++', true).ok); assert.ok(checkBlank('i == 0', 'i==0', true).ok);
});
test('percent of a whole sum, mixed fractions, money in sums, bits and bytes', () => {
  const half = { answer: .5 }, fifty = { answer: 50, unit: '%' }, usd = { answer: 3e6, unit: 'USD' };
  for (const [typed, part, right] of [['1/2 percent', half, false], ['1/2 percent', { answer: .005 }, true], ['1/2 × 100%', fifty, true], ['1/2 * 100 %', half, true], ['8 / 0%', { answer: 8, unit: '%' }, false], ['8/0', { answer: 8 }, false], ['50% × 200', { answer: 100 }, true], ['٥٠٪', half, true],
    ['1 1/2', { answer: 1.5 }, true], ['1 1/2', { answer: 5.5 }, false], ['1½', { answer: 1.5 }, true], ['-1 1/2', { answer: -1.5 }, true], ['20 160/2', { answer: 10080 }, true], ['1 1/2 days', { answer: 1.5, unit: 'days' }, true],
    ['$2m + $1m', usd, true], ['$2m + $1m', { answer: 3, unit: 'USD' }, false], ['1.5k + 2.5k', { answer: 4000, pre: '$' }, true], ['2 million + 1 million', { answer: 3e6 }, true], ['2 m + 1 m', { answer: 3, unit: 'm' }, true],
    ['10 MB', { answer: 80, unit: 'Mb' }, true], ['10 MB', { answer: 10, unit: 'Mb' }, false], ['10 MB', { answer: 10, unit: 'MB' }, true], ['10 mb', { answer: 10, unit: 'MB' }, true], ['80 Mb', { answer: 10, unit: 'MB' }, true], ['512 KB', { answer: 512, unit: 'KB' }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
  const known = w => ['caches', 'interval', 'headaches'].includes(w);
  assert.ok(checkBlank('web caches', 'web cache', false, known).ok); assert.ok(checkBlank('headaches', 'headache', false, known).ok); assert.ok(!checkBlank('intervals', 'internal', false, known).ok); assert.ok(!checkBlank('BCWS', 'BCW').ok); assert.ok(checkBlank('boxes', 'box').ok);
});
test('something that is not finished is not an answer', () => {
  for (const [typed, answer, right] of [['8+', 8, false], ['8 -', 8, false], ['8.0.1', 8, false], ['2 plus 3', 2, false], ['2 plus 3', 5, true], ['10 minus 3', 7, true], ['6 divided by 2', 3, true], ['8 ms.', 8, true], ['8.', 8, true], ['12 person-months', 12, true]]) assert.equal(checkNumber(typed, { answer }), right, `${typed} for ${answer}`);
  for (const [typed, right] of [['1e-6', false], ['0.01', false], ['1e-12', true], ['10⁻¹²', true]]) assert.equal(checkNumber(typed, { answer: 1e-12 }), right, typed);
  assert.ok(!checkNumber('0.0000000005', { answer: 1e-3, tol: 0 })); assert.ok(checkNumber('0.3', { answer: .1 + .2, tol: 0 }));
});
test('a word of the course is another term, not a spelling mistake', () => {
  const known = w => ['interval', 'adopters', 'internal'].includes(w);
  assert.ok(!checkBlank('interval', 'internal', false, known).ok); assert.ok(!checkBlank('adopters', 'adapters', false, known).ok); assert.ok(checkBlank('intermal', 'internal', false, known).ok); assert.ok(checkBlank('internal', 'internal', false, known).ok);
  assert.ok(checkBlank('٨٠٪', '80%').ok);
});
test('rounding is fine, wrong is wrong', () => {
  assert.ok(nearly(0.83, { answer: 0.8333 }));
  assert.ok(nearly(0.8, { answer: 80, unit: '%' }));
  assert.ok(!nearly(0.93, { answer: 0.8333 }));
  assert.ok(!nearly(-5000, { answer: 5000 }));
  assert.ok(!nearly(NaN, { answer: 0 }));
});
test('units in Arabic count like the others, and what is not finished is not an answer', () => {
  const ms = { answer: 8, unit: 'ms' }, days = { answer: 12, unit: 'days' }, second = { answer: 8, unit: 'ثانية' };
  for (const [typed, part, right] of [['٨ ملغ', ms, false], ['٨ مللي ثانية', ms, true], ['8 م.ث', ms, true], ['8e', ms, false], ['8 ± 2', ms, false], ['12 ثواني', days, false], ['12 يوماً', days, true], ['12 أيام', days, true], ['8', second, true], ['8 ثواني', second, true], ['8 s', second, true], ['8000 ms', second, true], ['8 دقائق', second, false],
    ['3000 جم', { answer: 3, unit: 'kg' }, true], ['8 ريال', { answer: 8, unit: 'SAR' }, true], ['تقريبا 8', ms, true], ['8 مرات', { answer: 8, unit: 'times' }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
});

test('a note that was changed in two tabs keeps the words of both', () => {
  for (const [was, mine, theirs, want] of [['ABC', '1ABC3', 'AB2C', '1AB2C3'], ['', 'x', 'y', 'x\ny'], ['one two three', 'one two three four', 'zero one two three', 'zero one two three four'], ['one two three', 'one 2 three', 'one two 3', 'one 2 3'],
    ['a cat', 'a dog', 'a cow', 'a dog\ncow'], ['a b c', 'a c', 'a b c d', 'a c d'], ['same', 'same x', 'same x', 'same x'], ['l1\nl2\nl3', 'l1\nl2 more\nl3', 'l1\nl2\nl3\nl4', 'l1\nl2 more\nl3\nl4'], ['سلام', 'سلام عليكم', 'يا سلام', 'يا سلام عليكم']]) assert.equal(merged(was, mine, theirs), want);
  assert.equal(merged('😀', 'a😀', '😀b'), 'a😀b'); const long = 'a'.repeat(3000); assert.equal(merged(long, `X${long}Y`, `${'a'.repeat(1500)}Z${'a'.repeat(1500)}`).length, 3003);
});

test('a sum with units, percent signs or something missing is worked out as it was meant', () => {
  const ms = { answer: 8, unit: 'ms' }, ns = { answer: 110, unit: 'ns' }, percent = { answer: 80, unit: '%' }, bits = { answer: 16, unit: 'Mb' }, bytes = { answer: 2288, unit: 'bytes' };
  for (const [typed, part, right] of [['8 s.', ms, false], ['0.008 s.', ms, true], ['8 + (', ms, false], ['8 + 1 =', ms, false], ['7 + 1 =', ms, true], ['1/2 s + 8 ms', ms, false], ['1/2 s + 8 ms', { answer: 508, unit: 'ms' }, true], ['1/200 s + 3 ms', ms, true], ['3 + 5)', ms, false],
    ['90% × 100 ns + 10% × 200 ns', ns, true], ['100 ns × 90% + 200 ns × 10%', ns, true], ['50% + 30%', percent, true], ['50 + 30 %', percent, true], ['30.5%', percent, false], ['200 × 50%', { answer: 100 }, true], ['1 - 20%', { answer: .8 }, true], ['0.8%', { answer: .8 }, false],
    ['1 MB + 8 Mb', bits, true], ['1 MB + 8 Mb', { answer: 9, unit: 'Mb' }, false], ['1 million + 2287 bytes', bytes, false], ['1 thousand + 1288 bytes', bytes, true], ['≈ 3/4', { answer: .75 }, true], ['8 ms (per process)', ms, true], ['8 ms - fast', ms, true], ['5 m/s', { answer: 5, unit: 'm/s' }, true], ['5 m^2', { answer: 5, unit: 'm²' }, true]]) assert.equal(checkNumber(typed, part), right, `${typed} for ${JSON.stringify(part)}`);
});

test('the many ways people type a right answer count, and what only looks like it does not', () => {
  const all = [[8, 's', { Y: ['٨ ثوانٍ', '8 ثواني', '٨ ثوان'], N: ['٨ ميكروثانية'] }], [8000, 'ms', { Y: ['٨ ثوانٍ'], N: [] }], [1, 'ms', { Y: ['١٠٠٠ ميكروثانية', '١٠٠٠ ميكرو ثانية'], N: [] }], [80, '٪', { Y: ['٠٫٨', '٨٠٪', '80'], N: ['0.8%'] }], [8, 'Kb', { Y: ['1 kB', '1 KB'], N: ['8 KB'] }], [8, 'ms', { Y: ['0.008 s','8e-3 s','8 × 10⁻³ s','4e-3 s + 4 ms','4 × 10⁻³ s + 4 ms','0.004 s + 4 ms','(4 ms + 4 ms)','8 (ms)','(8 ms)','٨ ملي ثانية','٠٫٠٠٨ ثانية','16 ms × 50%','50% × 16 ms','50% of 16 ms','50 percent of 16 ms','4 ms + 4 ms = 8 ms','8 ms + 0 s','4 ms + 4000 µs','0.004 s + 4e-3 s','4 x 2 ms','(1/200) s + 3 ms','(0.004 + 0.004) s','0.016 / 2 s','8*10^-3s','8 =','8000 µsec','0.008 secs','8 milliseconds','8000 microseconds','0.008 s.','0.008 seconds (8 ms)','8 ms (0.008 s)','2^3 ms','2^(1+2)','8x','8 ms.','５ + 3 ms','8 ms each','8 ms, so P2 is first','16 × 50%','50% × 16','0.008 (seconds)','8 (per process)'], N: ['8ms +','8 s + 0.008 s','8 ms + (','8 + (4','8 ms + ?','8 + ?','8 + )','8 ms + …','8 + (4 ms)','8 ms. + 2 ms.','8 s. + 1 ms','8 ms or 4 ms','8 ± 3','8 µsec','8 secs','8ns','8 s.','8e-3 s + 8 ms','8 ms + 1e-3 s','8%','8 kg','8 (seconds)','8 (kg)'] }],
 [110, 'ns', { Y: ['(90% × 100 ns) + (10% × 200 ns)','90% x 100 ns + 10% x 200 ns','100 ns × 90% + 200 ns × 10%','100ns(90%) + 200ns(10%)','0.11 µs','1.1e-7 s','100 ns + 1e-8 s','90% of 100 ns + 10% of 200 ns','90 percent of 100 ns + 10 percent of 200 ns','110% × 100 ns','0.9(100) + 0.1(200) ns','0.9*100 + 0.1*200','90% × 100 + 10% × 200','100 × 90% + 200 × 10%','(100 × 90%) + (200 × 10%)'], N: ['110%','100 + 200'] }],
 [80, '%', { Y: ['80 percent','80%','(80%)','(50% + 30%)','50% + 30%','80% × 1','1 × 80%','80% / 1','160% / 2','(4/5) × 100%','4/5 × 100%','4/5 × 100','4/5','8e1%','80% of 100%','80 + 0%','80% + 0','0.5 + 0.3','50%+0.3','80 percent + 0 percent','50% + 30 percent','2 × 40%','10% × 800%','(50 + 30)%','50 + 30 %','100% - 20%','1 - 20%','100 - 20%','0.8','80','50 + 30 percent','50 percent + 30 %','50 % + 30 percent','40% / 50%'], N: ['0.8%','30.5%','50% + 20%','8%','800%'] }],
 [100, '$', { Y: ['$100','200 × 50%','50% of $200'], N: ['100 × 1%'] }], [100, 'days', { Y: ['100 (days)'], N: ['100 (weeks)'] }], [-5000, '$', { Y: ['-$5,000','$-5000','($5,000)','-5k','-$5k','$1k - $6k','$5k - $10k','-$5,000.00','- 5000'], N: ['$5,000','5k'] }],
 [2288, 'bytes', { Y: ['2288 B','18304 bits','2288 b','2,288 bytes','٢٬٢٨٨ بايت','2288 byte','2287 + (1 byte)','2.288e3 bytes','２２８８','1 thousand + 1288 bytes'], N: ['2288 bits','2288 kb','2288 bytes + ?','2288 / (','1 million + 2287 bytes'] }],
 [8, 'Mbps', { Y: ['1 MB/s','1 MBps','1 megabyte per second','8 Mb/s','8 Mbps','8000 kb/s','1 MB/s + 0 Mbps','8 Mb/s + 0 Mbps','8 Mb','8M'], N: ['8 MB/s','8 kb/s'] }],
 [8, 'Mb', { Y: ['1 MB','1 megabyte','8 megabits','8 mb','8'], N: ['8 MB','8 megabytes'] }], [4, 'KB', { Y: ['4 KB','4K','4 kb','4 kilobytes','32 Kb','32 kilobits','4'], N: ['4 Kb','4 MB'] }],
 [0.8, '', { Y: ['80%','4/5','0.8','.8','8/10','80 %','160% / 2','1 - 0.2','1 - 20%','40/50 = 80%','40% / 50%','(40%)/(50%)'], N: ['0.8%','80'] }], [0.0375, '', { Y: ['0.0375','3.75%','3/80','0.04'], N: ['3.75'] }], [100, '', { Y: ['50% × 200','200 × 50%','50% of 200','100'], N: ['50%'] }],
 [5, 'm/s', { Y: ['5 m/s','5','5m/s','10/2 m/s'], N: ['6 m/s'] }], [5, 'm²', { Y: ['5 m^2','5m^2','5 m²','5'], N: ['4 m²'] }], [80, 's', { Y: ['1 min 20 s','1 min + 20 s','80 sec','80s'], N: ['1 min 2 s'] }], [15, 'days', { Y: ['15','15 days','5 + 10','15 d','15 days (A-C-E)'], N: ['17 days'] }], [3.5, 'million SAR', { Y: ['3.5','3.5 million','3,500,000','3.5M SAR','SAR 3.5 million'], N: ['35'] }]];
  for (const [answer, unit, sets] of all) for (const [k, list] of Object.entries(sets)) for (const typed of list) assert.equal(checkNumber(typed, { answer, unit }), k === 'Y', `${typed} for ${answer} ${unit}`);
});
test('the same question on two papers is known, and a different table is a different question', () => {
  const q = { id: 'a', paper: 'x', n: 'Q1', marks: 2, topic: 't', type: 'calc', q: 'Fill in the table', layout: '<p>120 km in 2 h {{0}}</p>', parts: [{ label: 'Speed', answer: 60, tol: 0.1 }], steps: 's' }, on = more => identity({ ...q, id: 'b', paper: 'y', n: 'Q7', marks: 5, ...more });
  assert.equal(on(), identity(q)); assert.equal(on({ parts: [{ answer: 61, label: 'Speed' }], steps: 'other' }), identity(q)); assert.notEqual(on({ layout: '<p>180 km in 3 h {{0}}</p>' }), identity(q)); assert.notEqual(on({ parts: [{ label: 'Time', answer: 60 }] }), identity(q)); assert.notEqual(on({ topic: 'u' }), identity(q));
});
test('two devices that never met: everything of both is there once, whichever of them opens the file', () => {
  const both = (a, b) => [unitedText(a, b), unitedText(b, a)];
  for (const [a, b, lines] of [['one\ntwo', 'one\ntwo', ['one', 'two']], ['', 'x', ['x']], ['one', 'one\ntwo', ['one', 'two']], ['same\nhere', 'same\nthere', ['here', 'same', 'there']], ['a\nsame', 'same\nb', ['a', 'b', 'same']], ['FCFS: first', 'FCFS: first come', ['FCFS: first come']], ['a\n\nb', 'a\n\nb\nc', ['', 'a', 'b', 'c']]]) for (const now of both(a, b)) { assert.deepEqual(now.split('\n').sort(), lines, `${a} + ${b}`); assert.equal(unitedText(now, a), now); assert.equal(unitedText(now, b), now); }
  const answers = [{ q: { ok: true, n: 1 }, r: { ok: false, n: 1 }, s: { ok: true, n: 3 } }, { q: { ok: false, n: 1 }, r: { ok: true, n: 2 }, t: { ok: true, n: 1 } }], sum = { q: { ok: false, n: 1 }, r: { ok: true, n: 2 }, s: { ok: true, n: 3 }, t: { ok: true, n: 1 } };
  assert.deepEqual(united('answers', ...answers), sum); assert.deepEqual(united('answers', ...answers.reverse()), sum); assert.deepEqual(united('cards', { a: { box: 1, at: 5 } }, { a: { box: 2, at: 9 }, b: { box: 0, at: 1 } }), { a: { box: 2, at: 9 }, b: { box: 0, at: 1 } });
  for (const [x, y] of [[{ a: { box: 1, at: 5 } }, { a: { box: 3, at: 5 } }], [{ a: { box: 3, at: 5 } }, { a: { box: 1, at: 5 } }]]) assert.deepEqual(united('cards', x, y), { a: { box: 3, at: 5 } });          // in the same moment: the same one on both
  assert.deepEqual(united('learned', { a: 5 }, { a: 1, b: 2 }), { a: 5, b: 2 }); assert.deepEqual(united('learned', { a: 1 }, { a: 5 }), { a: 5 }); assert.deepEqual(united('chats', [{ id: 'x', at: 1, items: [{ n: '1' }] }], [{ id: 'x', at: 2, items: [{ n: '2' }] }, { id: 'gone', at: 3, items: [] }], ['gone']).map(c => [c.id, c.items.map(m => m.n).join()]), [['x', '1,2']]);
  const list = unitedList([{ i: 'o0', pts: [1] }, { i: 'b', pts: [2] }], [{ i: 'o0', pts: [3] }, { i: 'c', pts: [2] }]); assert.equal(list.length, 3); assert.equal(new Set(list.map(x => x.i)).size, 3); assert.equal(unitedList(list, [{ i: 'o0', pts: [3] }]).length, 3);
});
test('two devices: an answer that was changed on one of them is there once, and a longer line stays one line', () => {
  const was = { i: 'a', k: 'text', text: '12' }, now = { i: 'b', from: 'a', was: ['a'], k: 'text', text: '34' }, later = { i: 'c', from: 'b', was: ['a', 'b'], k: 'text', text: '56' }, own = { i: 'x', k: 'pen', pts: [1] }, texts = list => list.map(x => x.text || 'line').sort().join();
  for (const [a, b, is] of [[[was], [now], '34'], [[now], [was], '34'], [[was, own], [later], '56,line'], [[now], [later], '56'], [[{ i: 'd', from: 'a', was: ['a'], k: 'text', text: '78' }], [now], '34,78'], [[{ ...was, i: 'o0' }], [{ ...now, from: 'o0', was: ['o0'] }], '12,34']]) assert.equal(texts(unitedList(a, b)), is);
  const mine = 'Response time: until the first answer\nMine', theirs = 'Response time\nTheirs', one = unitedText(mine, theirs); assert.deepEqual(one.split('\n').sort(), ['Mine', 'Response time: until the first answer', 'Theirs']); assert.equal(unitedText(one, theirs), one); assert.equal(unitedText(one, mine), one); assert.equal(unitedText('P1', 'P1 = 18').split('\n').length, 2);
  const twice = unitedText('Response time: until the first answer\nResponse', 'Response time\nResponse time'); assert.equal(twice, 'Response time: until the first answer\nResponse time'); assert.equal(unitedText(twice, 'Response time\nResponse time'), twice);          // the same file again
});
test('two devices: both wrote the same answer, and one changes it later. And an AI answer stays with its question', () => {
  const mine = { i: 'b', from: 'a', was: ['a'], k: 'text', text: '34' }, theirs = { i: 'c', from: 'a', was: ['a'], k: 'text', text: '34' }, later = { i: 'd', from: 'c', was: ['a', 'c'], k: 'text', text: '56' }, texts = list => list.map(x => x.text).join();
  const one = unitedList([mine], [theirs]); assert.equal(one.length, 1); assert.equal(texts(unitedList(one, [later])), '56'); assert.equal(texts(unitedList([later], one)), '56'); assert.deepEqual(unitedList(one, [theirs]), one); assert.equal(texts(unitedList([{ i: 'e', was: ['a'], k: 'text', text: '78' }], one)), '78,34');
  const plain = n => ({ role: n[0] === 'q' ? 'user' : 'assistant', content: n }), old4 = [{ id: 'x', at: 1, items: ['q1', 'a1', 'q2', 'a2'].map(plain) }], twice = united('chats', united('chats', old4, old4), old4); assert.equal(twice[0].items.map(x => x.content).join(' '), 'q1 a1 q2 a2');          // messages from before the names
  // answers from before the names, on both: however often the files go to and fro, there are three things
  const pen = { k: 'pen', pts: [1], i: 'o0' }, old = n => ({ k: 'text', text: `old ${n}`, y: n, i: 'o1' }); let a = [pen, old(0)], b = [pen, old(1)]; for (let k = 0; k < 3; k++) { b = unitedList(b, a); a = unitedList(a, b); } for (const list of [a, b]) { assert.deepEqual(list.map(x => x.text || 'line').sort(), ['line', 'old 0', 'old 1']); assert.equal(new Set(list.map(x => x.i)).size, 3); }
  const m = n => ({ n, role: n[0] === 'q' ? 'user' : 'assistant' }), chat = (...list) => [{ id: 'x', at: 1, items: list.map(m) }], order = list => list[0].items.map(x => x.n).join(' ');
  for (const [a, b] of [[['q1', 'a1'], ['q1', 'q2', 'a2']], [['q1', 'q2', 'a2'], ['q1', 'a1']]]) assert.equal(order(united('chats', chat(...a), chat(...b))), 'q1 a1 q2 a2');
});
// A sheet of letters that are all as wide as half their height, in place of the browser
const sheet = {
  split(line, wide, size) { const most = Math.floor((wide - 28) / (size / 2)), out = ['']; for (const w of line.split(/(?<= )/)) if (out.at(-1) && (out.at(-1) + w).trimEnd().length > most) out.push(w); else out[out.length - 1] += w; return out; },
  rows(list, wide, size) { return { high: size * 1.6, rows: list.map(t => this.split(t, wide, size).length), rtl: list.map(t => /^[\u0590-\u08ff]/.test(t)) }; }
}, UNIT = .5;
const seen = p => p.text.split('\n').flatMap(t => sheet.split(t, p.wrap || 1e4, p.size || 17)), note = (text, wrap = 390, size = 17) => ({ text, wrap, size, lines: [] });
/** A circle around a word, and the word that stands in a circle. */
const drawn = (p, word, n = word) => { const row = seen(p).findLastIndex(r => r.includes(word)), at = seen(p)[row].indexOf(word), x = 14 + at * p.size / 2, y = 12 + row * p.size * 1.6, k = 10 / UNIT; return { n, c: 'red', pts: [x, y - 3, 5, x + word.length * p.size / 2, y - 3, 5, x, y + p.size * 1.6 + 3, 5].map((v, i) => (i % 3 === 2 ? v : Math.round(v * k))) }; };
const rowOf = (p, l) => Math.round((l.pts[1] * UNIT / 10 + 3 - 12) / (p.size * 1.6)), inCircle = (p, n) => { const l = p.lines.find(x => x.n === n), at = Math.round((l.pts[0] * UNIT / 10 - 14) / (p.size / 2)); return (seen(p)[rowOf(p, l)] || '').slice(at).split(' ')[0]; };
const put = (mine, theirs) => onePad(mine, theirs, mine.lines, theirs.lines, sheet, UNIT), circled = (p, ...list) => ({ ...p, lines: list.map(w => drawn(p, w)) }), right = (p, ...list) => { for (const w of list) assert.equal(inCircle(p, w), w, `${w} in\n${p.text}`); };
test('two devices: a line that was drawn stays around its words, however often the files go to and fro', () => {
  const a = circled(note('one\ntwo'), 'two'), b = circled(note('three'), 'three'), both = put(a, b); right(both, 'two', 'three'); assert.ok(rowOf(both, both.lines[1]) > 2); assert.deepEqual(put(both, b), both);
  // the other device goes on, and gets the note that was put together: nothing gets above the sheet, and each line stays at its words
  const on = { ...note('three\nafter'), lines: [b.lines[0], drawn(note('three\nafter'), 'after')] }, went = put(on, both); right(went, 'two', 'three', 'after'); assert.equal(went.lines.length, 3); assert.deepEqual(seen(went).filter(Boolean), ['one', 'two', 'three', 'after']); assert.deepEqual(put(went, on), went);
  // both wrote another line in the middle
  const common = note('heading\nend'), x = { ...note('heading\nlocal\nend'), lines: [drawn(common, 'heading'), drawn(note('heading\nlocal\nend'), 'local')] }, y = { ...note('heading\nremote\nend'), lines: [drawn(common, 'heading'), drawn(note('heading\nremote\nend'), 'remote'), drawn(note('heading\nremote\nend'), 'end')] };
  for (const [p, q] of [[x, y], [y, x]]) { const now = put(p, q); right(now, 'heading', 'local', 'remote', 'end'); assert.equal(seen(now).length, 4); assert.deepEqual(put(now, q), now); }
  assert.equal(put({ ...note('one\ntwo'), wrap: 0 }, circled(note('one', 640), 'one')).wrap, 640); right(put(note('one\ntwo'), circled(note('two'), 'two')), 'two');
});
test('two devices: the sheet of the phone is narrower and has smaller letters, and each line still stays at its words', () => {
  const text = 'first second third fourth fifth sixth seventh eighth ninth tenth\nlast', phone = circled(note(text, 200, 16), 'seventh', 'last'), computer = circled(note(text, 300, 17), 'second', 'ninth'), to = put(computer, phone), back = put(phone, to);
  right(to, 'seventh', 'last', 'second', 'ninth'); assert.deepEqual(back, { ...to, lines: back.lines }); right(back, 'seventh', 'last', 'second', 'ninth'); assert.deepEqual(put(to, phone), to); assert.equal(to.size, 16); assert.ok(put(circled(note('short', 210, 17), 'short'), phone).wrap <= 201, 'wider than the phone');
  const alone = put(note('', 0), phone); right({ ...alone, lines: alone.lines }, 'seventh', 'last'); assert.equal(alone.size, 16);
  // Arabic stands at the right edge, which is further to the right on the wider sheet
  const arabic = { ...note('\u0633\u0624\u0627\u0644', 200), lines: [{ n: 'r', c: 'red', pts: [3000, 300, 5, 3700, 700, 5] }] }, wide = put(circled(note('left', 300), 'left'), arabic); assert.equal(wide.lines.find(l => l.n === 'r').pts[0], 3000 + 100 / UNIT * 10);
});
test('two devices: a drawing below the words gets room of its own, and what was added to it stays with it', () => {
  const sketch = (p, n, row, x = 30) => ({ n, c: 'red', pts: [x, 12 + row * 27.2 + 4, 5, x + 50, 12 + (row + 2) * 27.2 - 4, 5].map((v, i) => (i % 3 === 2 ? v : Math.round(v * 20))) }), top = (p, n) => (p.lines.find(l => l.n === n).pts[1] / 20 - 16) / 27.2, text = 'heading\nend';
  const a = { ...note(text), lines: [drawn(note(text), 'end'), sketch(0, 's', 2)] }, b = { ...note(text + '\nmore'), lines: [drawn(note(text), 'end')] }, now = put(a, b), other = put(b, a);
  assert.deepEqual(seen(now), ['heading', 'end', '', '', 'more']); assert.equal(Math.round(top(now, 's')), 2); assert.deepEqual(seen(other), ['heading', 'end', 'more']); assert.equal(Math.round(top(other, 's')), 3);          // it is there once, and never over words
  for (const p of [now, other]) { right(p, 'end'); assert.deepEqual(put(p, b), p); assert.deepEqual(put(p, a), p); }
  const two = put(a, { ...note(text), lines: [drawn(note(text), 'end'), sketch(0, 't', 2)] }); assert.equal(Math.round(Math.abs(top(two, 's') - top(two, 't'))), 2); assert.equal(seen(two).filter(r => r).length, 2);          // one on each device: not over each other
  const low = { ...note('before\n' + text), lines: a.lines.map(l => ({ ...l, pts: l.pts.map((v, i) => (i % 3 === 1 ? v + 544 : v)) })) }, more = put(low, { ...a, lines: [...a.lines, sketch(0, 'u', 3, 60)] }); assert.equal(Math.round(top(more, 'u') - top(more, 's')), 1);
  const long = { n: 'h', c: 'red', pts: Array.from({ length: 300000 }, (_, i) => i % 900) }; assert.equal(put({ ...note('one'), lines: [long] }, circled(note('two'), 'two')).lines.length, 2);          // more points than a function may take
});
