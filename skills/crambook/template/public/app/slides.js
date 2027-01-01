// The real slides of a topic, in a panel that comes in from a tab at the edge, like the notes, and is put away again after a look. A press makes one large (viewer.js).
// The words of each slide are always there, for a screen reader, and instead of a picture that can't be loaded.
import { h, icon, store, plural, rtl, turn, reduced, $ } from './util.js';
import { slidesOf } from './data.js';
import { appear, roll } from './motion.js';
import { viewer } from './viewer.js';
import { sidePanel, beside } from './side.js';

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

/* ---------- the panel: a tab at the edge brings it, like the notes. All slides of the topic stand in it, one below the other, so one look is enough ----------
   It is for a short look: closed at first, closed again at the next topic and after a reload, and nothing is loaded before it is opened. */
let topic = null, laid = null, all = [], pics = [], items = [], last = null;          // topic: of the page. laid: the one whose slides are in the panel. last: what was looked at when Ask AI took the place
const list = h('div.deck-list', { tabindex: '-1' }), el = h('aside.deck', { id: 'slides', 'aria-label': 'Slides' }, h('div.deck-head', h('h2', 'Slides'), h('button.icon-btn', { 'aria-label': 'Close the slides', title: 'Close', onclick: () => panel.hide() }, icon('x'))), list);
document.body.insertBefore(el, $('#scrim'));
const here = () => { const { top, height } = list.getBoundingClientRect(); return all[Math.max(0, items.findIndex(x => x.getBoundingClientRect().bottom > top + height / 4))]; };
const panel = sidePanel(el, 'slides', { fits: beside, closed: next => { last = next ? here() : null; } });
const near = new IntersectionObserver(seen => { for (const { isIntersecting, target } of seen) if (isIntersecting) pics[items.indexOf(target)]?.load(); }, { root: list, rootMargin: '200px' });

function lay() {
  laid = topic; all = slidesOf.get(topic.id); pics = all.map(picture); near.disconnect();
  items = all.map((s, i) => h('button.slide', { 'aria-label': `${s.name}, make it large`, onclick: e => large(i, e.detail > 0) }, pics[i].el, h('span.slide-name', { dir: rtl(s.name) }, s.name)));
  list.replaceChildren(...items); turn(list, topic.title, topic.sum); list.scrollTop = 0; for (const x of items) near.observe(x);
}
/** Those that can be seen come first (near), then the others, so that they are there when the student goes on, or prints. */
async function load() { const mine = laid; if (!navigator.connection?.saveData) for (const p of pics) { if (laid !== mine || !panel.open) return; await p.load(); } }
/** touched: with a finger or the mouse. Then no slide gets the ring of the keyboard afterwards. */
function large(i, touched) {
  if ($('dialog.viewer[open]')) return; let now = i;
  viewer(all, i, pics[i].img, to => { now = to; items[to].scrollIntoView({ block: 'nearest', behavior: 'instant' }); return pics[to].img; }).addEventListener('close', () => (touched ? list : items[now])?.focus({ preventScroll: true }));          // Safari gives the focus to nobody
}
/** file: as in an address, lecture-1/02. */
function openSlides(file) {
  if (!slidesOf.has(topic?.id)) return; if (laid !== topic) lay(); const at = file ? all.findIndex(s => s.file.replace(/\.\w+$/, '') === file) : -1; if (file && at < 0) return;
  panel.show(); store.set('slides-used', true); dispatchEvent(new Event('slides')); if (at >= 0) list.scrollTop = items[at].offsetTop - 12; (items[at] || list).focus({ preventScroll: true }); load();
}
export const toggleSlides = () => (panel.open ? panel.hide() : openSlides());
/** Another page is on the screen: main.js tells which topic it is, if any, and whether its address names a slide. */
export function turnSlides({ topic: to = null, slide } = {}) {
  if (to !== topic) { if (panel.open) panel.hide(); topic = to; last = null; }
  const tab = $('.deck-btn'); if (tab) tab.hidden = !slidesOf.has(to?.id); if (slide) openSlides(slide);
}
addEventListener('online', () => { if (panel.open) { for (const p of pics) if (p.el.classList.contains('lost')) p.load(); } });
/** For the AI: what the student is looking at, or looked at a moment ago. */
export const slideWords = t => { const s = t === topic && (panel.open ? here() : last); return s ? `\n${panel.open ? 'Open beside it' : 'The slide looked at last'}: ${s.name}. ${s.words}` : ''; };

/** The line under the title that says where the topic comes from. It opens the panel, too. Nothing when the topic has no slides. */
export function slideLine(t) {
  const mine = slidesOf.get(t.id); if (!mine) return null;
  const named = (t.src || '').split(/\s*[;؛]\s*/), ours = named.filter(x => mine.some(s => x.startsWith(s.name.slice(0, s.name.lastIndexOf(','))))), src = ours.join('; ') || t.src || plural(mine.length, 'slide'), rest = ours.length ? named.filter(x => !ours.includes(x)).join('; ') : '';
  return [h('button.slides-btn', { 'data-slides-toggle': '', 'aria-expanded': 'false', 'aria-controls': 'slides', onclick: toggleSlides }, icon('slides', 18), h('span', { dir: rtl(src) }, src)), rest ? h('span', { dir: rtl(rest) }, rest) : null];
}
