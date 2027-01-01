// A slide as large as the screen. Two fingers, a double tap, the wheel with Ctrl, the buttons or the keys make it larger; a swipe or the arrows go to the next one.
import { h, icon, rtl } from './util.js';
import { dialog } from './ui.js';
import { fly } from './motion.js';
import { picture, track, steps } from './slides.js';

const ZOOMS = [1, 1.5, 2, 3, 4], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** from: the picture it grows out of. back(at): the picture it goes back into, when another slide is open by then. */
export function viewer(all, first, from, back) {
  const pics = all.map(picture), pages = pics.map(p => h('div.viewer-page', p.el)), row = h('div.viewer-row', { tabindex: '-1', autofocus: true, dir: from.closest('[dir]')?.dir }, pages), turned = () => row.dir === 'rtl';
  const name = h('b.clip', { 'aria-live': 'polite' }), count = steps(all.length, by => line.go(line.at + by)), level = h('button.pad-level', { onclick: () => step(0) });
  const out = h('button.icon-btn', { 'aria-label': 'Zoom out', title: 'Zoom out', onclick: () => step(-1) }, icon('minus', 18)), into = h('button.icon-btn', { 'aria-label': 'Zoom in', title: 'Zoom in', onclick: () => step(1) }, icon('plus', 18));
  let zoom = 1, closing = false;
  const line = track(row, pages, at => { if (zoom > 1) pages.forEach((p, i) => { if (i !== at) set(1, p); }); zoom = Number(pages[at].style.getPropertyValue('--z')) || 1; paint(at); for (const i of [at, at + 1, at - 1]) pics[i]?.load(); });
  function paint(at) {
    name.textContent = all[at].name; name.dir = rtl(all[at].name) || 'ltr'; count.paint(at);
    const percent = Math.round(zoom * 100) + '%'; level.textContent = percent; level.setAttribute('aria-label', `Zoom ${percent}. Back to 100%`); out.disabled = zoom <= 1; into.disabled = zoom >= ZOOMS.at(-1);
    pages.forEach((p, i) => { i === at ? p.removeAttribute('aria-hidden') : p.setAttribute('aria-hidden', 'true'); p.classList.toggle('near', i === at && zoom > 1); });
  }
  function set(z, page = pages[line.at]) { page.style.setProperty('--z', z); if (page === pages[line.at]) { zoom = z; paint(line.at); } }
  /** The spot under (x, y) stays where it is. Without a spot: the middle. */
  function zoomTo(to, x, y, glides) {
    const page = pages[line.at], box = page.getBoundingClientRect(), el = pics[line.at].el, a = el.getBoundingClientRect(); x ??= box.left + box.width / 2; y ??= box.top + box.height / 2;
    const u = clamp((x - a.left) / a.width, 0, 1), v = clamp((y - a.top) / a.height, 0, 1), z = clamp(Math.round(to * 100) / 100, 1, ZOOMS.at(-1)); if (z === zoom) return; set(z);
    const b = el.getBoundingClientRect(); page.scrollLeft += b.left + u * b.width - x; page.scrollTop += b.top + v * b.height - y; if (glides) fly(el, a, { ms: 260 });
  }
  const step = by => zoomTo(!by ? 1 : by > 0 ? ZOOMS.find(z => z > zoom + 0.01) || ZOOMS.at(-1) : ZOOMS.findLast(z => z < zoom - 0.01) || 1, undefined, undefined, true), nearer = e => zoomTo(zoom > 1 ? 1 : 2.5, e.clientX, e.clientY, true);

  const box = dialog('Slides', h('div.viewer-in', h('header.viewer-top', name, h('button.icon-btn', { 'aria-label': 'Close', title: 'Close', onclick: () => box.close() }, icon('x'))), row, h('footer.viewer-foot', count.el || h('span'), h('div.pad-zoom', out, level, into))), { cls: 'viewer' });

  /* two fingers: the same as on the notes */
  let pinch = null, gesture = 1, tap = null, drag = null, mouse = true; const two = e => { const [a, b] = e.touches; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  row.addEventListener('touchstart', e => { if (e.touches.length !== 2) return; e.preventDefault(); tap = null; pinch = { ...two(e), zoom }; }, { passive: false });
  row.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const t = two(e), page = pages[line.at]; page.scrollLeft -= t.x - pinch.x; page.scrollTop -= t.y - pinch.y; zoomTo(pinch.zoom * t.d / pinch.d, t.x, t.y); pinch.x = t.x; pinch.y = t.y; }, { passive: false });
  for (const type of ['touchend', 'touchcancel']) row.addEventListener(type, e => { if (e.touches.length < 2) pinch = null; });
  for (const type of ['gesturestart', 'gesturechange']) row.addEventListener(type, e => { e.preventDefault(); if (pinch) return; if (type === 'gesturestart') gesture = zoom; else zoomTo(gesture * e.scale, e.clientX, e.clientY); });          // the touchpad of a Mac in Safari
  row.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomTo(zoom * Math.exp(-clamp(e.deltaY, -24, 24) * 0.011), e.clientX, e.clientY); }, { passive: false });
  /* a double tap, a double click, and the mouse that drags a slide which is larger than the screen */
  row.addEventListener('pointerdown', e => { mouse = e.pointerType === 'mouse'; if (e.pointerType === 'mouse' && e.button === 0 && zoom > 1) { e.preventDefault(); drag = { x: e.clientX, y: e.clientY }; row.setPointerCapture(e.pointerId); row.classList.add('held'); } });
  row.addEventListener('pointermove', e => { if (!drag) return; const page = pages[line.at]; page.scrollLeft -= e.clientX - drag.x; page.scrollTop -= e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; });
  for (const type of ['pointerup', 'pointercancel']) row.addEventListener(type, e => { drag = null; row.classList.remove('held'); if (type === 'pointerup' && e.pointerType !== 'mouse' && !pinch) { const last = tap; tap = { t: e.timeStamp, x: e.clientX, y: e.clientY }; if (last && tap.t - last.t < 320 && Math.hypot(tap.x - last.x, tap.y - last.y) < 30) { tap = null; nearer(e); } } });
  row.addEventListener('dblclick', e => { if (mouse) nearer(e); });                                       // two taps are counted above, and some phones send this as well
  box.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const page = pages[line.at], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key], down = { ArrowDown: 1, ArrowUp: -1 }[e.key], z = { '+': 1, '=': 1, '-': -1, 0: 0 }[e.key];
    if (z !== undefined) step(z); else if (side && zoom === 1) line.go(line.at + side * (turned() ? -1 : 1)); else if (side) page.scrollLeft += side * 90; else if (down) page.scrollTop += down * 90; else return; e.preventDefault();
  });

  /* it grows out of the small picture, and goes back into it, unless that one is out of sight */
  const place = small => { const r = small.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : {}; };
  const again = () => pics[line.at].load(); addEventListener('online', again); box.addEventListener('close', () => removeEventListener('online', again));
  line.go(first, true); fly(pics[first].el, place(from));
  box.addEventListener('beforetoggle', e => { if (e.newState === 'closed' && !closing) { closing = true; fly(pics[line.at].el, place(back(line.at)), { ms: 220, away: true }); } });
  return box;
}
