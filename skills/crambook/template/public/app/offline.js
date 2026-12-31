// The site without internet, and on the home screen. The work is done by sw.js; this starts it, and tells the student at the end of the home page.
import { h, icon, touch } from './util.js';
import { dialog } from './ui.js';
import { grow } from './motion.js';

const build = document.querySelector('meta[name="build"]')?.content, can = !!build && 'serviceWorker' in navigator && isSecureContext;          // not in a site that is one file: that one is on the device already
const alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ready = false, ask = null; const line = h('div.offline');

if (can) {
  const start = async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js'), hand = w => w?.state === 'installed' && w.postMessage(build);          // a new version waits until a page of its own is open
      hand(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => hand(w)); });
      await navigator.serviceWorker.ready; ready = true; paint();
    } catch { /* switched off, or a private window: the site works as before, with internet */ }
  };
  document.readyState === 'complete' ? start() : addEventListener('load', start);          // first the page, then what is only for later
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });          // Chrome and Edge offer it themselves, at a moment that nobody asked for
addEventListener('appinstalled', () => { ask = null; paint(); });

const apple = 'standalone' in navigator && touch();                  // an iPhone or iPad has no button for it, so it says where to tap
function steps() {
  const box = dialog('Put it on your home screen', h('div.confirm', h('h2', 'Put it on your home screen'), h('ol', h('li', 'Tap Share in Safari. It can be behind the button with the three dots.'), h('li', 'Choose “Add to Home Screen”.')),
    h('p', 'Do this before you start learning. The iPhone and iPad keep what you do in the app apart from what you do in Safari.'), h('div.row.end', h('button.btn', { autofocus: true, onclick: () => box.close() }, 'Got it'))));
}
function paint() {
  const button = alone ? null : ask ? h('button.link', { onclick: async () => { const mine = ask; ask = null; await mine.prompt(); paint(); } }, 'Install it as an app') : apple ? h('button.link', { onclick: steps }, 'Put it on your home screen') : null;
  const change = () => line.replaceChildren(...(ready && !alone ? [icon('check', 16), h('span', 'This site also works without internet.'), ...(button ? [button] : [])] : []));
  line.isConnected ? grow(line, change) : change();
}
/** One quiet line for the end of the home page. */
export const offlineLine = () => { paint(); return line; };
