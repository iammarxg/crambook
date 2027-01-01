// The real slides of a topic, one at a time: beside the text where there is room, else in it. Closed at first, and then as the student left it. A press makes them large (viewer.js).
// The words of each slide are always there, for a screen reader, and instead of a picture that can't be loaded.
import { h, icon, store, plural, rtl, reduced, $ } from './util.js';
import { slidesOf } from './data.js';
import { appear, enter, glide, show, roll } from './motion.js';
import { viewer } from './viewer.js';
import { floor } from './keyboard.js';

/** In a site that is one file the pictures are in the page itself (pack.mjs). */
const source = file => { const inside = document.getElementById('slide:' + file); return inside ? 'data:image/webp;base64,' + inside.textContent : 'course/slides/' + file; };
/** A picture that is only loaded when it is asked for. Without internet its words stand there, and it comes as soon as the connection does. */
export function picture(s) {
  const img = h('img', { width: s.size[0], height: s.size[1], alt: `${s.name}${s.words ? ': ' + s.words : ''}`, decoding: 'async', draggable: 'false' });
  const el = h('span.slide-pic', { style: `--r:${s.size[0] / s.size[1]}` }, img, h('span.slide-words', { 'aria-hidden': 'true' }, h('small', 'This picture needs the internet once. Its words:'), h('span', { dir: rtl(s.words) }, s.words || 'It has no words.')));
  let busy = null;                                                                // asked for twice, it is loaded once
  const load = () => busy ||= new Promise(done => {
    img.onload = () => { el.classList.remove('lost'); el.classList.add('seen'); appear(img); done(); };
    img.onerror = () => { el.classList.add('lost'); img.removeAttribute('src'); busy = null; done(); }; img.src = source(s.file);
  });
  return { el, img, load };
}
/** Pictures in a row that is moved with a finger, a touchpad, the arrows or the keys. tell(at) is called when another one is in the middle. */
export function track(row, items, tell) {
  let at = 0, until = 0, timer = 0, wide = 0;                                             // wide: as it was when a slide was put in its place
  const from = () => items.reduce((best, el, i) => (Math.abs(el.offsetLeft - row.scrollLeft) < Math.abs(items[best].offsetLeft - row.scrollLeft) ? i : best), 0);          // counted from the right in Arabic, where both are below 0
  const look = () => { if (performance.now() < until || !wide || row.clientWidth !== wide) return; const now = from(); if (now !== at) tell(at = now); };
  row.addEventListener('scroll', () => { look(); clearTimeout(timer); timer = setTimeout(() => { until = 0; look(); }, 140); }, { passive: true });
  const go = (to, calm) => { at = Math.max(0, Math.min(items.length - 1, to)); tell(at); until = performance.now() + (calm || reduced() ? 60 : 900); row.scrollTo({ left: items[at].offsetLeft, behavior: calm || reduced() ? 'instant' : 'smooth' }); };
  // the width changes, or it can be seen at last: the same slide stays. Firefox begins where another row was left that stood in the same place
  new ResizeObserver(() => { if (row.clientWidth === wide) return; wide = row.clientWidth; if (wide) row.scrollTo({ left: items[at].offsetLeft, behavior: 'instant' }); }).observe(row);
  return { get at() { return at; }, go };
}
/** Back, "2 of 3", and on. Nothing for a single slide. */
export function steps(n, go) {
  const now = h('b'), back = h('button.icon-btn', { 'aria-label': 'Previous slide', title: 'Previous slide', onclick: () => go(-1) }, icon('back')), on = h('button.icon-btn', { 'aria-label': 'Next slide', title: 'Next slide', onclick: () => go(1) }, icon('next'));
  const el = n > 1 ? h('div.slide-steps', back, h('span', now, ` of ${n}`), on) : null;
  return { el, paint(at) {
    const had = document.activeElement; roll(now, at + 1); back.disabled = at === 0; on.disabled = at === n - 1;
    if ((had === back || had === on) && had.disabled) (had === on ? back : on).focus({ preventScroll: true });
  } };
}

/** The button for the line under the title, and the slides themselves. Nothing when the topic has none. */
export function slideBox(t) {
  const all = slidesOf.get(t.id); if (!all) return null;
  let open = store.get('slides-open', false) === true, loading = false;
  const pics = all.map(picture), items = all.map((s, i) => h('button.slide', { 'aria-label': `${s.name}, make it large`, onclick: e => large(i, e.currentTarget) }, pics[i].el));
  const row = h('div.slide-row', { style: `--r:${Math.min(...all.map(s => s.size[0] / s.size[1]))}` }, items), name = h('span.slide-name', { 'aria-live': 'polite' }), count = steps(all.length, by => line.go(line.at + by));
  const line = track(row, items, at => { paint(at); pics[at].load(); });
  const paint = at => { if (name.textContent !== all[at].name) { name.textContent = all[at].name; enter(name, { y: 4 }); } count.paint(at); if (items.includes(document.activeElement) && document.activeElement !== items[at]) items[at].focus({ preventScroll: true }); items.forEach((el, i) => { el.tabIndex = i === at ? 0 : -1; i === at ? el.removeAttribute('aria-hidden') : el.setAttribute('aria-hidden', 'true'); }); };
  const el = h('section.slides', { id: 'slides', 'aria-label': 'Slides', hidden: !open }, row, h('div.slide-bar', name, count.el, h('button.icon-btn', { 'aria-label': 'Make it large', title: 'Make it large', onclick: e => large(line.at, e.currentTarget) }, icon('larger'))));
  const named = (t.src || '').split(/\s*[;؛]\s*/), ours = named.filter(x => all.some(s => x.startsWith(s.name.slice(0, s.name.lastIndexOf(','))))), src = ours.join('; ') || t.src || plural(all.length, 'slide'), rest = ours.length ? named.filter(x => !ours.includes(x)).join('; ') : '';
  const button = h('button.slides-btn', { 'aria-expanded': String(open), 'aria-controls': 'slides', onclick: () => set(!open) }, icon('slides', 18), h('span', { dir: rtl(src) }, src), icon('chev', 16));
  /** The one that is seen first, then the others, so that they are there when the student goes on, or prints. */
  async function load() { if (loading) return; loading = true; const first = line.at; await pics[first].load(); if (!navigator.connection?.saveData) for (const p of pics) if (open) await p.load(); loading = false; }
  const large = (i, by) => $('dialog.viewer[open]') || viewer(all, i, pics[i].img, now => { if (now !== line.at) line.go(now, true); return pics[now].img; }).addEventListener('close', () => (by.tabIndex < 0 ? items[line.at] : by).focus({ preventScroll: true }));          // Safari gives the focus to nobody
  /** On a small phone it would open below what can be seen. */
  const sight = ({ top, bottom }) => { const by = Math.min(bottom + 10 - floor(), top - $('#top').offsetHeight - 10); if (by > 0) scrollTo({ top: scrollY + by, behavior: reduced() ? 'instant' : 'smooth' }); };
  function set(to) {
    if (to === open) return; open = to; store.set('slides-open', open); dispatchEvent(new Event('slides')); button.setAttribute('aria-expanded', String(open));
    const reader = el.closest('.reader'), beside = () => getComputedStyle(el).position === 'sticky';
    // beside the text the columns make room, as for the notes. In the text it opens to its height
    if (open) { el.hidden = false; reader.classList.add('with-slides'); const side = beside(), end = el.getBoundingClientRect(); reader.classList.remove('with-slides'); el.hidden = true; if (side) { glide([...reader.children, ...el.parentNode.children], () => { el.hidden = false; reader.classList.add('with-slides'); }); } else { reader.classList.add('with-slides'); show(el, true); sight(end); } load(); }
    else if (beside()) glide([...reader.children, ...el.parentNode.children], () => { el.hidden = true; reader.classList.remove('with-slides'); });
    else { show(el, false); reader.classList.remove('with-slides'); }
  }
  el.addEventListener('keydown', e => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key] * (el.closest('[dir]')?.dir === 'rtl' ? -1 : 1); if (!by || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); line.go(line.at + by); items[line.at].focus({ preventScroll: true }); });
  addEventListener('online', function again() { if (!el.isConnected) return removeEventListener('online', again); if (open) load(); });
  paint(0);
  return {
    button: [button, rest ? h('span', { dir: rtl(rest) }, rest) : null], el, get open() { return open; }, load,
    /** For the AI: what the student is looking at. */
    words: () => (open ? `\nOpen beside it: ${all[line.at].name}. ${all[line.at].words}` : ''),
    /** file: as in an address, lecture-1/02. */
    find(file) { const i = all.findIndex(s => s.file.replace(/\.\w+$/, '') === file); if (i < 0) return false; line.go(i, true); set(true); load(); return true; }
  };
}
