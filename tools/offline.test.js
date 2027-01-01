// What the browser keeps for the time without internet (app/sw.js), with a storage in place of the real one: it can be full, and an answer can never come. check_use.py tries the rest in real browsers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../skills/crambook/template/public/app/sw.js'), 'utf8');
const AT = 'https://site.example/', OLD = `crambook ${AT} old`, NEW = `crambook ${AT} new`, slide = n => `course/slides/ch-1/0${n}.webp`, bytes = n => `the picture ${n}`, mark = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

/** room: how many bytes fit into the storage. broken: nothing can be written, anywhere. */
function browser({ room = Infinity, slides = 3, answer } = {}) {
  const b = { broken: false };
  const all = new Map(), used = () => [...all.values()].reduce((sum, c) => sum + [...c.values()].reduce((a, b) => a + b.length, 0), 0), url = k => (typeof k === 'string' ? k : k.url);
  const open = async name => {
    if (!all.has(name)) all.set(name, new Map()); const kept = all.get(name);
    return { keys: async () => [...kept.keys()].map(k => new Request(k)), match: async k => (kept.has(url(k)) ? new Response(kept.get(url(k))) : undefined), delete: async k => kept.delete(url(k)),
      put: async (k, r) => { const body = await r.text(); if (b.broken || used() - (kept.get(url(k))?.length || 0) + body.length > room) throw new DOMException('full', 'QuotaExceededError'); kept.set(url(k), body); } };
  };
  const caches = { open, keys: async () => [...all.keys()], has: async n => all.has(n), delete: async n => all.delete(n) }, events = {}, self = { registration: { scope: AT }, navigator: {}, clients: { matchAll: async () => [], claim: async () => {} }, addEventListener: (type, fn) => { events[type] = fn; } };
  const SLIDES = Object.fromEntries(Array.from({ length: slides }, (_, i) => [slide(i + 1), mark(bytes(i + 1))]));
  const { more } = new Function('self', 'caches', 'fetch', 'AbortSignal', 'BUILD', 'FILES', 'LATER', 'SLIDES', `${source}\nreturn { more };`)(self, caches, answer || (async () => { throw new Error('no internet'); }), { timeout: () => AbortSignal.timeout(60) }, 'new', {}, {}, SLIDES);
  const fire = (type, more = {}) => new Promise((done, fail) => { const wait = []; let said; events[type]({ waitUntil: p => wait.push(p), respondWith: p => { said = p; }, ...more }); Promise.resolve(said).then(r => Promise.all(wait).then(() => done(r)), fail); });
  return Object.assign(b, { all, used, open, more, fire, names: n => [...(all.get(n)?.keys() || [])].map(k => k.slice(AT.length)).sort() });
}
const before = async b => { const old = await b.open(OLD); await old.put(AT, new Response('the old page')); await old.put(AT + 'app/main.js', new Response('the old program')); for (const n of [1, 2, 3]) await old.put(AT + slide(n), new Response(bytes(n))); };
const asks = file => ({ request: { url: AT + file, method: 'GET', mode: 'no-cors', cache: 'default' }, clientId: 'a' });

test('a new version takes the slides along, also when the storage has no room for a second copy', async () => {
  const b = browser(); await before(b); const full = browser({ room: b.used() }); await before(full);
  await full.fire('activate'); assert.deepEqual(full.names(NEW), [1, 2, 3].map(slide)); assert.ok(!full.all.has(OLD), 'the old version is still there');
});
test('slides that can not move stay where they are, and open without internet', async () => {
  const b = browser(); await before(b); b.broken = true; await b.fire('activate'); assert.deepEqual(b.names(OLD), [1, 2, 3].map(slide));
  const r = await b.fire('fetch', asks(slide(2))); assert.equal(await r.text(), bytes(2));
});
test('a slide that never comes does not hold up the others', async () => {
  const never = signal => new Promise((_, fail) => signal?.addEventListener('abort', () => fail(signal.reason))), answer = (request, { signal } = {}) => { const n = Number(request.url.match(/0(\d)\.webp/)[1]); return n === 1 ? never(signal) : Promise.resolve(new Response(bytes(n))); };
  const b = browser({ slides: 6, answer }), left = await Promise.race([b.more(), new Promise(done => setTimeout(done, 3000, 'it still waits'))]); assert.equal(left, 1); assert.deepEqual(b.names(NEW), [2, 3, 4, 5, 6].map(slide));
});
