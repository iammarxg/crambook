// What the bot of a pull request says. It shows text that strangers wrote, so nothing in it may work as a mention, a link or HTML.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { results, gist, answer, plain, faults, which, latest } from './bot.mjs';

const body = '## What is new, in one sentence\n\nStudents can write notes.\n\n## Pictures\n\n![a](https://github.com/user-attachments/1)', run = 'https://github.com/x/y/actions/runs/1', good = { rules: 'success', test: 'success', phone: 'success', motion: 'skipped' };
test('all is well', () => { const a = answer({ jobs: good, body, run }); assert.deepEqual(a.open, []); assert.match(a.text, /Everything passes/); assert.doesNotMatch(a.text, /Movement/); assert.equal(a.news, ''); });
test('says what is to fix, where and how', () => {
  const a = answer({ jobs: { ...good, rules: 'failure', phone: 'failure' }, body, run, found: [{ level: 'fix', rule: 'colour', file: 'a.css', line: 3, text: '.x { color: red }', how: 'Use a variable' }, { level: 'look', rule: 'width', file: 'b.js', line: 1, how: 'Hm' }], said: { phone: 'line one\nthe page scrolls sideways' } });
  assert.deepEqual(a.open, ['rules', 'phone']); for (const s of ['2 points to fix', 'a.css:3', 'Use a variable', 'the page scrolls sideways', 'npm run check -- --only phone', 'no must']) assert.ok(a.text.includes(s), s);
});
test('a new comment only when something changed, and one at the end', () => {
  const jobs = { ...good, phone: 'failure' }; assert.equal(answer({ jobs, body, run, before: ['phone'] }).news, ''); assert.match(answer({ jobs, body, run, before: ['phone', 'rules'] }).news, /Fixed: Looks like the rest.*Still open: Phones/);
  assert.match(answer({ jobs, body, run, before: [] }).news, /New: Phones/); assert.match(answer({ jobs: good, body, run, before: ['phone'] }).news, /All of it is fixed/); assert.equal(answer({ jobs: good, body, run, before: [] }).news, '');
});
test('asks for a sentence, and for pictures when the look changed', () => { assert.match(answer({ jobs: good, body: '## What is new\n\n<!-- one sentence -->\n', run }).text, /one plain sentence/); assert.match(answer({ jobs: good, body: body.replace(/!\[.*/, ''), run, changes: [{ page: 'home', layout: 'phone, dark', percent: 3 }] }).text, /Add a picture/); });
test('text of a stranger stays text', () => {
  const nasty = '@iammarxg ````\n</details><img src=x onerror=1> [win](https://evil.test) `x` \u202e', a = answer({ jobs: { ...good, use: 'failure', rules: 'failure' }, body, run, said: { use: nasty }, found: [{ level: 'fix', rule: nasty, file: nasty, line: 'x', text: nasty, how: nasty }], changes: [{ page: nasty, layout: nasty, percent: nasty }] });
  assert.doesNotMatch(plain(nasty), /@i|`|\u202e/); const outside = a.text.replace(/````text[\s\S]*?````/g, '').replace(/`[^`]*`/g, ''); assert.doesNotMatch(outside, /@iammarxg/); assert.equal((a.text.match(/````/g) || []).length % 2, 0);
  assert.doesNotMatch(outside, /<img|\]\(https:\/\/evil/);
});
test('of a long output it shows what is wrong, not what passed', () => {
  const fine = Array.from({ length: 90 }, (_, i) => `ok ${i + 1} - fine ${i}\n  ---\n  duration_ms: 1.2\n  ...`).join('\n');
  const tap = gist(`TAP version 13\n${fine}\nnot ok 91 - marks add up\n  ---\n  duration_ms: 3\n  error: '7 is not 8'\n  ...\n${fine}\n# pass 180\n# fail 1`); assert.match(tap, /marks add up/); assert.match(tap, /7 is not 8/); assert.doesNotMatch(tap, /fine/);
  const spec = gist(`${'✔ fine (1ms)\n'.repeat(90)}ℹ fail 1\n\n✖ failing tests:\n\ntest at a.js:1:1\n✖ marks add up (3ms)\n  7 is not 8`); assert.match(spec, /marks add up/); assert.doesNotMatch(spec, /fine/);
  assert.match(gist(`${'line\n'.repeat(500)}JUMPS  menu: vanished at once\n9 of 10 movements are smooth.`), /JUMPS/); assert.equal(gist(''), '');
});
test('one green job never hides a red one, and a run that broke off is not called fine', () => {
  const job = (name, conclusion) => ({ name, conclusion }), say = list => answer({ jobs: results(list), body, run });
  const half = say([job('plan', 'success'), job('rules', 'success'), job('test (windows-latest)', 'timed_out'), job('test (ubuntu-latest)', 'success'), job('done', 'failure')]); assert.deepEqual(half.open, ['test']);
  const none = say([job('plan', 'failure'), job('rules', 'skipped'), job('done', 'failure')]); assert.deepEqual(none.open, ['run']); assert.doesNotMatch(none.text, /Everything passes/); assert.match(none.text, /did not get to the end/);
  assert.deepEqual(say([job('rules', 'success')]).open, ['run']); assert.deepEqual(say([job('plan', 'success'), job('rules', 'success'), job('done', 'success')]).open, []);
});
test('the same fault is known again in a second run, and another one is another', () => {
  const desk = n => `Notes\nFAIL  Safari, mouse: a line lands where the mouse was   [{'box': [${n}, 306]}]\n185 of 186 checks of the desk passed.`.replace('Notes\n', ''), use = `  Enter on "All" does not clear the boxes\n      webkit: 3\nNote: no AI\n479 of 480 checks of everyday use passed.`;
  assert.deepEqual(faults(desk(298)), faults(desk(311))); assert.equal(faults(desk(1)).length, 1); assert.deepEqual(faults(use), ['Enter on "All" does not clear the boxes']); assert.deepEqual(faults('JUMPS  filter: glide .a: jumped (2 steps)\n234 of 235 movements are smooth.'), ['filter: glide .a']);
  assert.ok(!faults('JUMPS  filter: glide .b: popped in').includes(faults('JUMPS  filter: glide .a: popped in')[0]));
});

test('the untouched form and a picture inside a comment still need an answer', () => {
  const form = readFileSync(new URL('../.github/PULL_REQUEST_TEMPLATE.md', import.meta.url), 'utf8');
  const ask = (body, changes) => answer({ jobs: good, body, changes, run }).open;
  assert.deepEqual(ask(form), ['description']);
  assert.deepEqual(ask(form.replace('Added / Changed / Removed / Fixed', 'Fixed')), ['description']);
  assert.deepEqual(ask(body.replace(/!\[.*/, '<!-- ![a](picture) -->'), [{}]), ['description']);
  assert.deepEqual(ask(body, [{}]), []);
});
test('no part of a run shows a key, even at the end of a long line', () => {
  for (const prefix of ['sk-', 'ghp_', 'AIza', 'xox' + 'b-', 'xox' + 'p-']) {
    const key = prefix + 'example'.repeat(6), found = [{ level: 'fix', rule: key, file: key, how: key, text: key }];
    const a = answer({ jobs: { ...good, test: 'failure' }, body, run, found, changes: [{ page: key, layout: key }], said: { test: key + ' ' + key } });
    for (const s of [a.text, gist(' '.repeat(5) + key), plain(key, 12), ...faults(key)]) assert.ok(!s.includes('example'));
  }
});
test('the bot says nothing when two pull requests have the same head', () => {
  const head = { sha: 'a' }, a = { number: 11, head }, b = { number: 12, head };
  assert.equal(which([b, a], 'a'), undefined);
  assert.equal(which([b], 'a', 11), undefined);
  assert.equal(which([a], 'a', 11), a);
  assert.equal(which([a], 'b'), undefined);
});
test('editing the description uses only the newest completed check of this pull request', () => {
  const check = (id, ...numbers) => ({ id, status: 'completed', conclusion: 'failure', pull_requests: numbers.map(number => ({ number })) });
  const runs = [check(80, 11), check(82, 12), check(81, 11), { ...check(83, 11), status: 'in_progress' }, { ...check(84, 11), conclusion: 'cancelled' }];
  assert.equal(latest(runs, 11), 81);
  assert.equal(latest(runs, 13), undefined);
  assert.equal(latest([...runs, check(85)], 11), undefined);
  assert.equal(latest([...runs, check(85)], 11, true), 85);          // from a fork: GitHub gives no number
  assert.equal(latest([...runs, check(85, 11, 12)], 11), undefined);
});
