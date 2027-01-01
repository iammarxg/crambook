// What the bot of a pull request says. It shows text that strangers wrote, so nothing in it may work as a mention, a link or HTML.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { results, gist, answer, plain, faults, which, latest } from './bot.mjs';
import { choose, clean, put } from './shown.mjs';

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

const part = (name, data = Buffer.alloc(0)) => { const n = Buffer.from(name, 'latin1'), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(Buffer.concat([n, data]))); return Buffer.concat([size, n, data, sum]); };
const png = ({ w = 20, h = 10, kind = '0802000000', rows = Buffer.alloc((1 + w * 3) * h), more = [], hidden = Buffer.alloc(0) } = {}) => { const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.write(kind, 8, 'hex'); return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', head), ...more, part('IDAT', Buffer.concat([deflateSync(rows, { level: 9 }), hidden])), part('IEND')]); };
const looks = [['home', 'phone, dark'], ['home', 'computer, dark'], ['home', 'computer, light'], ['papers', 'phone, light']].map(([page, layout], i) => ({ page, layout, percent: 9 - i, file: `${page}-${layout.replace(', ', '-')}.png` }));

test('for each page one picture from a computer and one from a phone', () => {
  assert.deepEqual(choose(looks).map(c => c.file), ['home-computer-light.png', 'home-phone-dark.png', 'papers-phone-light.png']);
  assert.deepEqual(choose([{ page: 'home', layout: 'phone, light', file: '../../secret.png' }, { page: '"><script>', layout: 'phone, light', file: 'a.png' }, { page: 'home', layout: 'phone, light" onload="', file: 'a.png' }, null]), []); assert.deepEqual(choose('no list'), []);
  assert.equal(new Set(choose(Array.from({ length: 30 }, (_, i) => ({ page: 'page ' + i, layout: 'phone, light', file: 'a.png' }))).map(c => c.page)).size, 6);
});
test('only what is a picture is shown, and nothing that hides in one', () => {
  const secret = Buffer.from('a secret'), wrong = Buffer.alloc(61 * 10); wrong[61] = 9;
  for (const same of [png(), png({ more: [part('tEXt', secret)] }), png({ hidden: secret }), png({ more: [part('PLTE', secret)] }), Buffer.concat([png(), Buffer.from('<script>')])]) assert.deepEqual(clean(same), png());
  for (const bad of [Buffer.from('<svg onload=x>'), Buffer.alloc(0), png().subarray(0, 60), png({ w: 0 }), png({ w: 90_000, rows: secret }), png({ rows: secret }), png({ rows: Buffer.alloc(9e6) }), png({ rows: wrong }), png({ kind: '0806000000' }), Buffer.concat([png(), Buffer.alloc(3e6)])]) assert.equal(clean(bad), null);
});
test('a picture that is missing is still asked for', () => {
  const none = body.replace(/!\[.*/, ''), one = { page: 'home', layout: 'computer, light', url: 'https://raw' }, ask = shown => answer({ jobs: good, body: none, run, changes: looks.slice(0, 3), shown }).open;
  assert.deepEqual(ask([{ ...one, device: 'computer' }]), ['description']); assert.deepEqual(ask([{ ...one, device: 'computer' }, { ...one, device: 'phone' }]), []); assert.deepEqual(answer({ jobs: good, body: none, run, changes: [{ page: '<b>', layout: 'x' }], shown: [] }).open, ['description']);
});
test('the pictures go beside the branches, and the answer shows them', async t => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'shown-')); t.after(() => rm(folder, { recursive: true, force: true })); for (const c of looks.slice(0, 3)) await writeFile(path.join(folder, c.file), png());
  const asked = [], hub = known => async (method, where, data) => { asked.push([method, where, data]); return where.startsWith('git/refs/') ? (known ? { ref: 'refs/' + where.slice(9) } : { message: 'Reference does not exist' }) : where === 'git/refs' ? { ref: data.ref } : { sha: where.slice(4) + '1' }; };
  const shown = await put({ api: hub(false), repo: 'x/y', number: 7, folder, changes: looks }); assert.deepEqual(shown.map(s => s.url), ['home-computer', 'home-phone'].map(n => `https://raw.githubusercontent.com/x/y/commits1/${n}.png`));
  assert.ok(asked.some(([m, w, d]) => m === 'POST' && w === 'git/refs' && d.ref === 'refs/pictures/7')); assert.ok(!asked.some(([, , d]) => /refs\/heads/.test(d?.ref))); assert.deepEqual(asked.find(([, w]) => w === 'git/commits')[2].parents, []);
  asked.length = 0; await put({ api: hub(true), repo: 'x/y', number: 7, folder, changes: looks }); assert.ok(!asked.some(([, w]) => w === 'git/refs'));
  await assert.rejects(put({ api: async () => ({ message: 'Resource not accessible' }), repo: 'x/y', number: 7, folder, changes: looks }), /not accessible/); assert.deepEqual(await put({ api: hub(true), repo: 'x/y', number: 7, folder, changes: [] }), []);
  const a = answer({ jobs: good, body: body.replace(/!\[.*/, ''), run, changes: looks.slice(0, 3), shown }); assert.deepEqual(a.open, []); assert.match(a.text, /<img src="https:\/\/raw[^"]*home-phone\.png" width="420" alt="home, phone, dark, before and after">/); assert.match(a.text, /home, computer, light: 7 %/);
});
