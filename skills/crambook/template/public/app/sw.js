// Keeps the site on the device, so that it opens without internet. This is not loaded by the page: build.mjs puts BUILD, FILES and LATER in front of it and writes public/sw.js.
// A page asks the internet first. Is the site there the one that is kept here, every file comes from here, which is faster too. Is there a new one, every file comes from the internet, and the next worker keeps it.
// So a page is never put together from an old and a new version. No answer, or none for some seconds: the site that is kept here opens.
// No question to the AI and no answer goes through here (/api/ and other addresses), and nothing that a student writes is kept here.
const scope = self.registration.scope, NAME = `crambook ${scope} `, CACHE = NAME + BUILD, WAIT = 3500, mine = new Set([...FILES, ...LATER]);
const newer = new Set();                                             // the tabs that show another version than this one. '*': a browser that doesn't say which tab it is
const versionOf = page => page.match(/<meta name="build" content="(\w+)">/)?.[1] || '';
const get = async (cache, file) => { const r = await fetch(new Request(scope + file, { cache: 'no-cache' })); if (!r.ok) throw new Error(`${file}: ${r.status}`); await cache.put(scope + file, r); };

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE); await Promise.all(FILES.map(f => get(cache, f)));
  if (versionOf(await (await cache.match(scope)).text()) !== BUILD) throw new Error('The site was changed while it was loading. The next visit tries again');
  if (!self.navigator.connection?.saveData) await Promise.all(LATER.map(f => get(cache, f).catch(() => {})));          // the pages of real papers. One that is missing is loaded when it is opened
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith(NAME) && n !== CACHE) await caches.delete(n);          // other sites can have the same address up to the first slash
  await self.clients.claim();
})()));
// a page of this version is open: from now on this worker is the one
self.addEventListener('message', e => { if (e.data === BUILD) self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url), at = url.origin + url.pathname; if (request.method !== 'GET' || !at.startsWith(scope)) return;
  const file = at.slice(scope.length);
  if (request.mode === 'navigate') { if (file === '' || file === 'index.html') e.respondWith(open(e)); return; }
  if (!mine.has(file) || request.cache === 'reload') return;
  if (newer.has(e.clientId) || newer.has('*')) return e.respondWith(fetch(new Request(request, { cache: 'no-cache' })));
  e.respondWith(caches.open(CACHE).then(c => c.match(scope + file)).then(hit => hit || fetch(request)));
});
async function open(e) {
  const kept = await (await caches.open(CACHE)).match(scope), tab = e.resultingClientId || '*';
  const asked = fetch(e.request).then(async r => ({ r, page: await r.clone().text() })); asked.catch(() => {});
  let timer; const got = await Promise.race([asked.catch(() => null), ...(kept ? [new Promise(done => { timer = setTimeout(done, WAIT); })] : [])]); clearTimeout(timer);
  if (kept && (!got || got.r.status >= 500)) { newer.delete(tab); return kept; }
  if (!got) return Response.error();
  if (versionOf(got.page) === BUILD) newer.delete(tab); else { newer.add(tab); e.waitUntil(self.registration.update().catch(() => {})); }
  return got.r;
}
