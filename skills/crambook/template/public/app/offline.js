// The site without internet, and on the home screen. The work is done by sw.js; this starts it, and tells the student at the end of the home page.
import { h, icon, store, touch } from './util.js';
import { dialog } from './ui.js';
import { grow } from './motion.js';
import { ai } from './ai.js';
import { decks } from './data.js';

const build = document.querySelector('meta[name="build"]')?.content, can = !!build && 'serviceWorker' in navigator && isSecureContext;          // not in a site that is one file: that one is on the device already
const alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ready = false, ask = null; const line = h('div.offline');

if (can) {
  const start = async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js'), hand = w => w?.state === 'installed' && w.postMessage(build);          // a new version waits until a page of its own is open
      navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'which version?') e.ports[0].postMessage(build); });
      hand(reg.waiting); document.addEventListener('visibilitychange', () => { if (!document.hidden) hand(reg.waiting); }); setInterval(() => { if (!document.hidden) hand(reg.waiting); }, 20_000);          // nobody tells this tab when an older one is closed
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { hand(w); if (w.state === 'installed') look().catch(() => {}); }); });
      // it only says so when really everything is there, and of the version that is on the screen: an update can fail
      const look = async () => { const { active } = await navigator.serviceWorker.ready, { port1, port2 } = new MessageChannel(); port1.onmessage = e => { ready = e.data === build; paint(); if (ready) slides(); }; active.postMessage('whole?', [port2]); };
      navigator.serviceWorker.addEventListener('controllerchange', look); await look();
    } catch { /* switched off, or a private window: the site works as before, with internet */ }
  };
  document.readyState === 'complete' ? start() : addEventListener('load', start);          // first the page, then what is only for later
}
// this address had a site of many files before, and now it is a single one: what was kept would come back as soon as there is no internet
else if (!build && /^http/.test(location.protocol) && 'serviceWorker' in navigator && 'caches' in window) (async () => {
  const here = new URL('./', location.href).href; for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === here && r.active?.scriptURL === here + 'sw.js') await r.unregister();
  for (const n of await caches.keys()) if (n.startsWith(`crambook ${here} `)) await caches.delete(n);
})().catch(() => {});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });          // Chrome and Edge offer it themselves, at a moment that nobody asked for
addEventListener('appinstalled', () => { ask = null; paint(); });

/** Then the real slides, some at a time while the page is seen. Only for a student who has opened one before, because there can be 15 MB of them, and not on a connection that is to be spared. What is missing shows its words instead. */
let asked = false, more = false, last = null, opened = false;                     // opened: also when the storage is full
async function slides() {
  if (!decks.length || navigator.connection?.saveData || (!opened && store.get('slides-open', null) === null)) return; if (asked) { more = true; return; } asked = true; more = false;
  for (let tries = 0; tries < 5;) {
    if (document.hidden) { await new Promise(done => document.addEventListener('visibilitychange', done, { once: true })); continue; }
    // while an older tab is open, the worker of this version still waits: it can keep slides already
    const { active, waiting } = await navigator.serviceWorker.ready, ask = w => new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = e => done(e.data); setTimeout(done, 60_000, -1); w.postMessage({ slides: build }, [port2]); });
    const left = Math.max(...await Promise.all([active, waiting].filter(Boolean).map(ask)));
    if (left === 0 && !more) { asked = false; return; } if (left <= 0) break; tries = left === last ? tries + 1 : 0; last = left; await new Promise(done => setTimeout(done, tries ? 4000 * tries : 300));
  }
  asked = false; if (more) return slides(); addEventListener('online', slides, { once: true });                    // more: another worker took over meanwhile (look)
}
addEventListener('slides', () => { opened = true; if (ready) slides(); });

const apple = 'standalone' in navigator && touch();                  // an iPhone or iPad has no button for it, so it says where to tap
// the words of iOS 27.3, tried in the simulator
function steps() {
  const box = dialog('Put it on your home screen', h('div.confirm', h('h2', 'Put it on your home screen'), h('ol', h('li', 'Tap the button with the lines, at the left of the address, then Share. In an older Safari, Share has a button of its own.'), h('li', 'Tap “Add to Home Screen”. It can be behind “View More”.'), h('li', 'Tap Add.')),
    h('p', 'Do this before you start learning. What you did in Safari does not appear in the app, unless you take it along with “Use your progress on another device”.'), h('div.row.end', h('button.btn', { autofocus: true, onclick: () => box.close() }, 'Close'))));
}
function paint() {
  const button = alone ? null : ask ? h('button.link', { onclick: async () => { const mine = ask; ask = null; await mine.prompt(); paint(); } }, 'Install it as an app') : apple ? h('button.link', { onclick: steps }, 'Put it on your home screen') : null;
  const change = () => line.replaceChildren(...(ready && !alone ? [icon('check', 16), h('span', ai.mode === 'off' ? 'This site also works without internet.' : 'This site also works without internet. Only Ask AI needs it.'), ...(button ? [button] : [])] : []));
  line.isConnected ? grow(line, change) : change();
}
/** One quiet line for the end of the home page. */
export const offlineLine = () => { paint(); return line; };
