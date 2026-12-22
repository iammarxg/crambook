import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBlank, readNumber, nearly } from '../public/app/check.js';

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
test('numbers the way people type them', () => {
  for (const [typed, value] of [['$20,160', 20160], ['-5', -5], ['(5)', -5], ['−$3.5k', -3500], ['80 %', 80], ['.8', 0.8], ['٢٠', 20], ['20 160', 20160]]) assert.equal(readNumber(typed), value, typed);
  assert.ok(Number.isNaN(readNumber('')) && Number.isNaN(readNumber('abc')));
});
test('rounding is fine, wrong is wrong', () => {
  assert.ok(nearly(0.83, { answer: 0.8333 }));
  assert.ok(nearly(0.8, { answer: 80, unit: '%' }));
  assert.ok(!nearly(0.93, { answer: 0.8333 }));
  assert.ok(!nearly(-5000, { answer: 5000 }));
  assert.ok(!nearly(NaN, { answer: 0 }));
});
