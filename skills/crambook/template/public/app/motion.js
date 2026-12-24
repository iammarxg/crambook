// Motion. Everything that changes on screen goes through one of these, so nothing jumps.
// The rule: keep an element and change it, rather than build it again. A rebuilt element has no old place to move from.
//   enter(el)          new content fades in, from the side it came from
//   grow(box, change)  runs change(), then the box moves smoothly to its new height
//   glide(els, change) runs change(), then each element slides over from where it was
//   show(el, on)       opens or closes something that takes up space
//   tally(el, value)   a number beside a word makes its room smoothly when it comes, changes or goes
//   together(change)   the whole page fades to its new look at once (dark mode)
// All of them do nothing extra when the student has asked their device for less motion.
import { reduced } from './util.js';

const EASE = 'cubic-bezier(.2, .7, .2, 1)';
const can = el => !!el?.isConnected && !reduced() && !document.hidden;

export function enter(el, { x = 0, y = 0, ms = 220 } = {}) {
  if (can(el)) el.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, easing: EASE });
  return el;
}

const sizing = new WeakMap();
export function grow(box, change, ms = 240) {
  if (!can(box)) return change();
  const from = box.getBoundingClientRect().height, result = change();
  sizing.get(box)?.cancel();
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) > 2) sizing.set(box, box.animate([{ height: from + 'px', overflow: 'clip' }, { height: to + 'px', overflow: 'clip' }], { duration: ms, easing: EASE }));
  return result;
}

export function glide(els, change, ms = 280) {
  const old = els.filter(can).map(el => [el, el.getBoundingClientRect()]), result = change();
  for (const [el, a] of old) {
    const b = el.getBoundingClientRect();
    if (!b.width) continue;
    if (!a.width) { enter(el); continue; }
    if (Math.abs(a.left - b.left) > 1) el.animate([{ transform: `translateX(${a.left - b.left}px)` }, { transform: 'none' }], { duration: ms, easing: EASE });
  }
  return result;
}

const showing = new WeakMap();
export function show(el, on) {
  const running = showing.get(el);
  if (running ? running.on === on : !el.hidden === on) return;
  // start from how it looks now, even in the middle of opening
  const height = el.hidden ? 0 : el.getBoundingClientRect().height, opacity = el.hidden ? 0 : getComputedStyle(el).opacity;
  running?.move.cancel(); showing.delete(el); el.hidden = false;
  if (!can(el) || (!on && !height)) { el.hidden = !on; return; }
  const open = { height: el.offsetHeight + 'px', opacity: 1, overflow: 'clip' }, now = { height: height + 'px', opacity, overflow: 'clip' }, shut = { height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, opacity: 0, overflow: 'clip' };
  const move = el.animate(on ? [height ? now : shut, open] : [now, shut], { duration: 200, easing: EASE });
  showing.set(el, { on, move });
  move.onfinish = () => { showing.delete(el); el.hidden = !on; };
}

/** el: a .count. '' takes the number away. */
export function tally(el, value) {
  const text = String(value); if ((el.next ?? el.textContent) === text) return; el.next = text;
  const from = el.offsetWidth, before = from ? getComputedStyle(el).marginLeft : '0px', solid = from ? getComputedStyle(el).opacity : 0; el.room?.cancel();
  if (text) el.textContent = text; if (!can(el.parentElement)) { el.textContent = text; return; }
  const to = text ? el.offsetWidth : 0, after = text ? getComputedStyle(el).marginLeft : '0px';
  el.room = el.animate([{ width: from + 'px', marginLeft: before, opacity: solid }, { width: to + 'px', marginLeft: after, opacity: text ? 1 : 0 }], { duration: 240, easing: EASE });
  el.room.onfinish = () => { el.textContent = el.next; };
}

let fade = null;
export function together(change) {
  const root = document.documentElement;
  if (!document.startViewTransition || reduced()) return change();
  root.classList.add('at-once');                     // no separate colour fades underneath
  const now = fade = document.startViewTransition(change);
  now.ready.catch(() => {});                         // a second click skips the first fade, which is fine
  now.finished.finally(() => { if (fade === now) root.classList.remove('at-once'); });
}
