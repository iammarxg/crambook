// Keeps the site on the device, so that it opens without internet. This is not loaded by the page: build.mjs puts BUILD, and FILES, LATER and SLIDES with a fingerprint for each file, in front of it and writes public/sw.js.
// A page asks the internet first. Is the site there the one that is kept here, every file comes from here, which is faster too. Is there a new one, every file comes from the internet, and the next worker keeps it.
// So a page is never put together from an old and a new version. No answer, or none for some seconds: the site that is kept here opens.
// No question to the AI and no answer goes through here (/api/ and other addresses), and nothing that a student writes is kept here.
const scope = self.registration.scope, NAME = `crambook ${scope} `, CACHE = NAME + BUILD, WAIT = 3500, mine = { ...FILES, ...LATER, ...SLIDES };
// Which version each tab shows, when it is not this one. '*': a browser that doesn't say which tab it is. Also kept in the storage, because a browser stops this worker whenever nothing is asked for some seconds
const tabs = new Map(), LIST = scope + '?tabs'; let read = null;
const remembered = () => read ||= caches.open(CACHE).then(c => c.match(LIST)).then(r => (r ? r.json() : [])).then(all => all.forEach(([id, build]) => tabs.set(id, build)), () => {});
async function shows(tab, build) { await remembered(); if ((tabs.get(tab) ?? BUILD) === build) return; build === BUILD ? tabs.delete(tab) : tabs.set(tab, build); await (await caches.open(CACHE)).put(LIST, new Response(JSON.stringify([...tabs].slice(-60)))).catch(() => {}); }
const versionOf = page => page.match(/<meta name="build" content="(\w+)">/)?.[1] || '';
// a browser doesn't run a script that comes as plain text, so such an answer must not be kept either
const KINDS = [[/\.js$/, /script/i], [/\.css$/, /css/i], [/^$/, /html/i]];
/** Loads a file and keeps it, but only when it is exactly the one that was built. A host can answer with a page that says "not found", or already have the next version. The page itself may be changed by a host, so there the number of the build counts. */
async function get(cache, file, ms) {
  const r = await fetch(new Request(scope + file, { cache: 'no-cache' }), ms ? { signal: AbortSignal.timeout?.(ms) } : {}); if (!r.ok || !KINDS.every(([name, kind]) => !name.test(file) || kind.test(r.headers.get('content-type')))) throw new Error(`${file}: ${r.status} ${r.headers.get('content-type')}`);
  if (!await right(r.clone(), file)) throw new Error(`${file} is not the one of this version, or not all of it`); await cache.put(scope + file, r);
}
async function right(r, file) {
  if (!mine[file]) { const page = await r.text(); return versionOf(page) === BUILD && page.includes('</html>'); }
  let bytes = new Uint8Array(await r.arrayBuffer()); if (/\.(js|css|svg|webmanifest)$/.test(file)) bytes = bytes.filter(b => b !== 13);          // git may change the ends of lines on the way to the host
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('') === mine[file];
}
/** Is everything there? A browser may clear its storage at any time. What is missing is loaded again. */
async function whole() {
  const cache = await caches.open(CACHE), there = new Set((await cache.keys()).map(r => r.url.slice(scope.length)));
  await Promise.all(Object.keys(FILES).filter(f => !there.has(f)).map(f => get(cache, f)));
  if (!self.navigator.connection?.saveData) await Promise.all(Object.keys(LATER).filter(f => !there.has(f)).map(f => get(cache, f).catch(() => {})));          // the icons, and the pages of real papers. One that is missing is loaded when it is opened
  await cache.put(scope + '?whole', new Response(''));
}
/** The real slides of the topics: a course can have 15 MB of them, so the site doesn't wait for them. The page asks again and again for some more, in its quiet moments, and hears how many are missing.
 *  A new version mostly has the same slides: those are taken over from the version before, without loading them again. */
async function more() {
  const cache = await caches.open(CACHE), there = new Set((await cache.keys()).map(r => r.url.slice(scope.length))), left = Object.keys(SLIDES).filter(f => !there.has(f)), until = Date.now() + 4000; let missed = 0, row = 0;
  // one that can't be loaded, or never comes, must not hold up the others. Three times nothing at all: there is no connection
  while (left.length && row < 3 && Date.now() < until) { const some = left.splice(0, 3), got = (await Promise.all(some.map(f => get(cache, f, 15_000).then(() => 1, () => 0)))).reduce((a, b) => a + b); missed += some.length - got; row = got ? 0 : row + 1; }
  return left.length + missed;
}
/** move: nobody needs the old version any more. Then each slide is taken out there before it is put in here, so a full storage has room for it. */
async function takeOver(move) {
  const cache = await caches.open(CACHE), there = new Set((await cache.keys()).map(r => r.url.slice(scope.length)));
  for (const n of (await caches.keys()).filter(n => n.startsWith(NAME) && n !== CACHE)) { const old = await caches.open(n); for (const f of Object.keys(SLIDES)) { if (there.has(f)) continue; const r = await old.match(scope + f); if (!r || !await right(r.clone(), f)) continue; const again = r.clone(); if (move) await old.delete(scope + f); try { await cache.put(scope + f, r); there.add(f); } catch (e) { if (move) await old.put(scope + f, again); throw e; } } }
}
/** The newest version that is complete here: this one, or one that still waits for an older tab to be closed. Nothing, when a browser cleared its storage. */
async function newest() {
  for (const n of (await caches.keys()).filter(n => n.startsWith(NAME)).reverse()) { const c = await caches.open(n), page = await c.match(scope); if (page && await c.match(scope + '?whole')) return { build: n.slice(NAME.length), page }; }
  return {};
}
/** Are all open tabs of this version? One that was opened before the change still needs the files of its own version. No answer counts as no. */
async function alone() {
  for (const tab of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) if (tab.url.startsWith(scope)) {
    const is = await new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = e => done(e.data); setTimeout(done, 1500, ''); tab.postMessage('which version?', [port2]); }); if (is !== BUILD) return false;
  }
  return true;
}

self.addEventListener('install', e => e.waitUntil(whole().then(() => takeOver().catch(() => {}))));                                        // something wrong: it is not installed, and the next visit tries again
self.addEventListener('activate', e => e.waitUntil((async () => {
  // of the version before only the slides are still needed: the rest goes first, which makes room. What can't move stays there, and is found there (kept)
  const olds = (await caches.keys()).filter(n => n.startsWith(NAME) && n !== CACHE);          // other sites can have the same address up to the first slash
  for (const n of olds) { const old = await caches.open(n); for (const r of await old.keys()) if (!Object.hasOwn(SLIDES, r.url.slice(scope.length))) await old.delete(r); }
  if (await takeOver(true).then(() => true, () => false)) for (const n of olds) await caches.delete(n);
  if (await alone()) await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data === BUILD) e.waitUntil((async () => { for (let i = 0; i < 5; i++) { if (await alone()) return self.skipWaiting(); await new Promise(done => setTimeout(done, 800)); } })());          // a page of this version is open: this worker takes over, unless there is still an older tab. One that is just being closed needs a moment
  if (e.data?.slides) e.waitUntil((e.data.slides === BUILD ? more() : Promise.resolve(-1)).catch(() => -1).then(n => e.ports[0].postMessage(n)));          // a page of the next version waits until its own worker is there
  if (e.data === 'whole?') e.waitUntil(whole().catch(() => {}).then(newest).then(it => e.ports[0].postMessage(it.build || '')));          // which version opens without internet
});

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url), at = url.origin + url.pathname; if (request.method !== 'GET' || !at.startsWith(scope)) return;
  const file = at.slice(scope.length);
  if (request.mode === 'navigate') { if (file === '' || file === 'index.html') e.respondWith(open(e)); return; }
  if (request.cache === 'reload' || !(Object.hasOwn(mine, file) || /^(app|course|ai)\//.test(file))) return;          // a tab of the next version can ask for a file that this one never had
  e.respondWith((async () => {
    await remembered(); const build = tabs.get(e.clientId) ?? tabs.get('*') ?? BUILD;          // its own version, also when there are three of them
    const kept = await caches.has(NAME + build) && await (await caches.open(NAME + build)).match(scope + file); if (kept) return kept;
    if (build === BUILD && Object.hasOwn(SLIDES, file)) for (const n of (await caches.keys()).filter(n => n.startsWith(NAME) && n !== CACHE)) { const r = await (await caches.open(n)).match(scope + file); if (r && await right(r.clone(), file)) return r; }
    const r = await fetch(build === BUILD ? request : new Request(request, { cache: 'no-cache' }));
    // the page of a paper that isn't kept: a host that has another version by now would send another page, and a student would write on the wrong one. A host that only made the picture smaller is fine
    if (r.ok && build === BUILD && (Object.hasOwn(LATER, file) || Object.hasOwn(SLIDES, file)) && !await right(r.clone(), file) && versionOf(await fetch(new Request(scope, { cache: 'no-cache' })).then(p => p.text(), () => '')) !== BUILD) return Response.error();
    if (r.ok && build === BUILD && Object.hasOwn(SLIDES, file)) { const copy = r.clone(); e.waitUntil(right(copy.clone(), file).then(yes => yes && caches.open(CACHE).then(c => c.put(scope + file, copy))).catch(() => {})); }          // one that was looked at is kept at once
    return r;
  })());
});
async function open(e) {
  const { page: kept, build: last } = await newest(), tab = e.resultingClientId || '*';
  const asked = fetch(e.request).then(async r => ({ r, page: await r.clone().text() })); asked.catch(() => {});
  let timer; const got = await Promise.race([asked.catch(() => null), ...(kept ? [new Promise(done => { timer = setTimeout(done, WAIT); })] : [])]); clearTimeout(timer);
  if (kept && (!got || got.r.status >= 500)) { await shows(tab, last); return kept; }
  if (!got) return Response.error();
  const build = versionOf(got.page); await shows(tab, build); if (build !== BUILD) e.waitUntil(self.registration.update().catch(() => {}));
  return got.r;
}
