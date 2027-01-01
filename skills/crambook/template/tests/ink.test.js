// The lines on a real paper: their shape, the eraser, how they are saved, and the PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { asSeen, smooth, simplify, pack, unpack, outline, shape, touches, rub, straight, pdf, withNames, applied, joined } from '../public/app/ink.js';

const wave = Array.from({ length: 200 }, (_, i) => [100 + i * 2, 300 + Math.sin(i / 9) * 20, 0.3 + 0.4 * Math.abs(Math.sin(i / 30))]);
/** Every point of an outline, also those that bend a curve. */
const spots = d => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
const off = (p, line) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }));

test('a line keeps its place and its end, with fewer points', () => {
  const calm = smooth(wave), few = simplify(calm); assert.ok(few.length < calm.length / 2, `${few.length} of ${calm.length}`);
  assert.deepEqual(few.at(-1).slice(0, 2), wave.at(-1).slice(0, 2)); for (const p of calm) assert.ok(off(p, few) < 0.3);
  const back = unpack(pack(few)); assert.equal(back.length, few.length); back.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - few[i][k]) < 0.06)));
});
test('the outline lies around the line, and a harder press makes it wider', () => {
  for (const pts of [simplify(wave), [[10, 10, 0.5], [90, 10, 0.5], [12, 14, 0.5], [80, 60, 0.5]], [[5, 5, 0.5], [5, 5, 0.5]], [[7, 7, 0.9]]]) { const d = outline(pts, 6); assert.match(d, /^M[\d. a-zA-Z-]+Z$/); assert.doesNotMatch(d, /NaN|undefined|Infinity/); }
  for (const p of spots(outline(simplify(wave), 6))) assert.ok(off(p, wave) < 6, String(p));
  const tall = press => { const y = spots(outline([[0, 50, press], [50, 50, press], [100, 50, press]], 10)).map(p => p[1]); return Math.max(...y) - Math.min(...y); }; assert.ok(tall(0.9) > tall(0.2) * 1.8);
  assert.equal(shape({ k: 'marker', s: 20, pts: [[0, 0, 0.5], [50, 0, 0.5]] }).wide, 20); assert.equal(shape({ k: 'pen', s: 3, pts: [[0, 0, 0.5], [50, 0, 0.5]] }).wide, undefined);
});
test('the eraser takes what it touches, also when it moves fast across a thin line', () => {
  const line = { k: 'pen', s: 3, pts: [[0, 100, 0.5], [400, 100, 0.5]] }; assert.ok(touches(line, [200, 0], [200, 300], 4)); assert.ok(!touches(line, [200, 0], [200, 80], 4)); assert.ok(touches({ ...line, pts: [[5, 5, 0.5]] }, [0, 0], [10, 10], 1));
  const left = rub(line, [200, 60], [200, 140], 20); assert.equal(left.length, 2); assert.ok(left[0].at(-1)[0] <= 181 && left[0].at(-1)[0] > 175 && left[1][0][0] >= 219 && left[1][0][0] < 225, JSON.stringify(left)); assert.equal(rub(line, [0, 100], [400, 100], 20).length, 0);
});
test('a line that is held still becomes straight, and level when it nearly is', () => {
  assert.deepEqual(straight([0, 0, 0.2], [100, 4, 0.9]).map(p => p.slice(0, 2)), [[0, 0], [100, 0]]); assert.deepEqual(straight([0, 0, 0.2], [3, 90, 0.9])[1].slice(0, 2), [0, 90]); assert.deepEqual(straight([0, 0, 0.2], [60, 50, 0.9])[1].slice(0, 2), [60, 50]);
});
test('the PDF says where each of its parts is', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), all = Buffer.concat(pdf([{ jpeg, w: 100, h: 141 }, { jpeg, w: 200, h: 100 }]).map(p => Buffer.from(p))), text = all.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4')); assert.match(text, /\/Count 2/); assert.equal(text.match(/\/MediaBox/g).length, 2);
  const start = Number(text.match(/startxref\n(\d+)/)[1]); assert.equal(text.slice(start, start + 4), 'xref'); const rows = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)]; assert.equal(rows.length, 8); rows.forEach((r, i) => assert.ok(text.slice(+r[1]).startsWith(`${i + 1} 0 obj`)));
});

test('two tabs that change the same page lose nothing', () => {
  const old = withNames([{ k: 'pen', s: 1 }, { k: 'text', text: 'hi' }]); assert.deepEqual(old.map(it => it.i), ['o0', 'o1']); assert.deepEqual(withNames(old), old);
  const a = [{ gone: [], come: [{ i: 'a', k: 'pen' }] }], b = [{ gone: ['o1'], come: [{ i: 'b', k: 'text' }] }], both = applied(applied([...old], a), b);
  assert.deepEqual(both.map(it => it.i), ['o0', 'a', 'b']); assert.deepEqual(applied([...both], a), both);            // the same change again, after a reload, makes no difference
  assert.deepEqual(applied([...both], [{ gone: ['a'], come: [] }, { gone: [], come: [{ i: 'a', k: 'pen' }] }]).map(it => it.i), ['o0', 'b', 'a']);
});

test('a chat that goes on in two tabs keeps each answer with its question', () => {
  const m = (n, role = n[0] === 'q' ? 'user' : 'assistant') => ({ n, role }), names = list => list.map(x => x.n).join(' '), base = [m('q1'), m('a1')];
  const asked2 = joined(base, [...base, m('q2')]), asked3 = joined(asked2, [...base, m('q3')]), answered3 = joined(asked3, [...base, m('q3'), m('a3')]), all = joined(answered3, [...base, m('q2'), m('a2')]);
  assert.equal(names(all), 'q1 a1 q3 a3 q2 a2'); assert.equal(names(joined(all, all)), names(all)); assert.equal(names(joined(asked2, base, new Set(['q2']))), 'q1 a1');
});
test('the words of a page can be searched in the PDF, in every language, and its table of places stays right', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), word = (text, y, turned) => ({ text, x: .1, y, size: .02, wide: .3, turned }), all = Buffer.concat(pdf([{ jpeg, w: 100, h: 141, words: [word('Don’t π ≤ 5 €', .2), word('RR تعني', .3), word('صف 12 ab', .4, true)] }, { jpeg, w: 100, h: 141 }]).map(p => Buffer.from(p))), text = all.toString('latin1');
  assert.deepEqual([...text.matchAll(/<([0-9a-f]+)> Tj/g)].map(m => String.fromCharCode(...m[1].match(/.{4}/g).map(x => parseInt(x, 16)))), ['Don’t π ≤ 5 €', 'RR ينعت', 'ab 12 فص']);
  const map = text.match(/beginbfrange[^]*?endcmap/)[0]; for (const c of ['<00', '<06', '<22', '<fe']) assert.ok(map.includes(`${c}00> ${c}ff> ${c}00>`), c); assert.ok(!map.includes('<d800>'));
  const at = Number(text.match(/startxref\n(\d+)/)[1]), places = [...text.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].map(m => Number(m[1])); assert.equal(places.length, 12); places.forEach((p, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, p), `object ${i + 1}`));
});
test('a line with Arabic and Latin words stands in the PDF as it is seen', () => {
  const back = s => [...s].reverse().join('');
  for (const [text, turned, is] of [['الجدولة', true, back('الجدولة')], ['الجدولة RR', true, `RR ${back('الجدولة')}`], ['بروتوكول TCP مهم', true, `${back('مهم')} TCP ${back('بروتوكول')}`], ['الفصل 3: الجدولة', true, `${back('الجدولة')} :3 ${back('الفصل')}`], ['الانتظار = 3.5 ms', true, `ms 3.5 = ${back('الانتظار')}`], ['RR تعني التناوب', false, `RR ${back('تعني التناوب')}`], ['ماذا (نعم)', true, `(${back('نعم')}) ${back('ماذا')}`], ['a (b) 12', false, 'a (b) 12'], ['', false, '']]) assert.equal(asSeen(text, turned), is, text);
});
test('a change that comes late does not bring back what was changed again since', () => {
  const now = [{ i: 'c', was: ['a', 'b'], text: '56' }]; assert.deepEqual(applied(now, [{ gone: ['a'], come: [{ i: 'b', text: '34' }] }]), now); assert.deepEqual(applied([{ i: 'b', was: ['a'], text: '34' }], [{ gone: ['b'], come: [{ i: 'a', text: '12' }] }]).map(x => x.text), ['12']);
});
