// Motion. Everything that changes on screen goes through one of these, so nothing jumps.
// The rule: keep an element and change it, rather than build it again. A rebuilt element has no old place to move from.
//   enter(el)          new content fades in, from the side it came from
//   grow(box, change)  runs change(), then the box moves smoothly to its new height
//   glide(els, change) runs change(), then each element slides over from where it was. One that is gone after it fades out there
//   stretch(el, change) runs change(), then a box that got narrower or wider goes there smoothly, and what is in it moves along
//   relabel(el, change) runs change(), which gives a button or link other words: it goes to its new width, and the words fade in
//   roll(el, value)    a number makes room for the next one
//   show(el, on)       opens or closes something that takes up space
//   tally(el, value)   a number beside a word makes its room smoothly when it comes, changes or goes
//   light(list, row)   one light for a whole list glides to the row under the pointer or the keys
//   together(change)   the whole page fades to its new look at once (dark mode)
// All of them do nothing extra when the student has asked their device for less motion.
import { reduced, h } from './util.js';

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
  const old = els.filter(can).map(el => [el, el.getBoundingClientRect(), el.scrollTop]), result = change();
  for (const [el, a, scrolled] of old) {
    const b = el.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top;
    if (!b.width) { if (a.width) fadeCopy(el, a, scrolled); continue; }
    if (!a.width) { enter(el); continue; }
    if (Math.hypot(x, y) > 1) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: ms, easing: EASE });
  }
  return result;
}
/** What the layout hides at once is still seen going: a copy fades out where it was. */
function fadeCopy(el, at, scrolled) {
  const copy = el.cloneNode(true); for (const x of [copy, ...copy.querySelectorAll('[id]')]) x.removeAttribute('id');
  copy.inert = true; copy.setAttribute('aria-hidden', 'true'); Object.assign(copy.style, { position: 'fixed', left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', height: at.height + 'px', margin: 0, pointerEvents: 'none' }); copy.style.setProperty('display', 'block', 'important');
  el.after(copy); copy.scrollTop = scrolled; copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }).onfinish = () => copy.remove();
}

export function stretch(el, change, ms = 280) {
  const a = can(el) && el.getBoundingClientRect(), result = change(); if (!a || !a.width || !a.height) return result;
  const b = el.getBoundingClientRect(), edge = b.left - parseFloat(getComputedStyle(el).marginLeft), at = r => ({ width: r.width + 'px', marginLeft: r.left - edge + 'px', marginRight: 0 });
  if (Math.abs(a.width - b.width) > 2) el.animate([at(a), at(b)], { duration: ms, easing: EASE });
  return result;
}

const shaping = new WeakMap(), rolled = new WeakMap(), rooms = new WeakMap();            // kept here, not on the element: a link has a "shape" of its own
export function relabel(el, change, ms = 240) {
  const a = can(el) && el.getBoundingClientRect(); change(); if (!a || !a.width) return;
  shaping.get(el)?.cancel(); const b = el.getBoundingClientRect(), hold = { whiteSpace: 'nowrap', overflow: 'clip' };
  if (Math.abs(a.width - b.width) > 1 && Math.abs(a.height - b.height) < 1) shaping.set(el, el.animate([{ width: a.width + 'px', ...hold }, { width: b.width + 'px', ...hold }], { duration: ms, easing: EASE }));
  for (const words of el.children) enter(words, { y: 5 });
}

export function roll(el, value) {
  const text = String(value), old = rolled.get(el) ?? el.textContent; if (old === text) return; rolled.set(el, text);
  if (!can(el) || !old) { el.textContent = text; return; }
  const from = el.getBoundingClientRect().width, up = parseFloat(text) < parseFloat(old) ? -1 : 1, now = h('span', text), gone = h('span', { 'aria-hidden': 'true' }, old);
  el.classList.add('roll'); shaping.get(el)?.cancel(); el.replaceChildren(now, gone); const to = el.getBoundingClientRect().width, move = { duration: 220, easing: EASE };
  if (Math.abs(to - from) > .5) shaping.set(el, el.animate([{ width: from + 'px' }, { width: to + 'px' }], move));
  now.animate([{ opacity: 0, transform: `translateY(${8 * up}px)` }, { opacity: 1, transform: 'none' }], move); gone.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${-8 * up}px)` }], { ...move, duration: 160, fill: 'forwards' }).onfinish = () => gone.remove();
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
  const text = String(value); if ((rolled.get(el) ?? el.textContent) === text) return; rolled.set(el, text);
  const from = el.offsetWidth, before = from ? getComputedStyle(el).marginLeft : '0px', solid = from ? getComputedStyle(el).opacity : 0; rooms.get(el)?.cancel();
  if (text) el.textContent = text; if (!can(el.parentElement)) { el.textContent = text; return; }
  const to = text ? el.offsetWidth : 0, after = text ? getComputedStyle(el).marginLeft : '0px';
  const room = el.animate([{ width: from + 'px', marginLeft: before, opacity: solid }, { width: to + 'px', marginLeft: after, opacity: text ? 1 : 0 }], { duration: 240, easing: EASE });
  rooms.set(el, room); room.onfinish = () => { el.textContent = rolled.get(el); };
}

/** It comes on where the first row is, and only from the second one on it glides, always from where it is right now. row null: it goes out. anew: the list opens again. */
export function light(list, row, anew) {
  if (!row || anew) list.classList.remove('lit'); if (anew) for (const k of 'xywh') list.style.removeProperty('--lit-' + k); if (!row) return;
  for (const [k, v] of Object.entries({ x: row.offsetLeft, y: row.offsetTop, w: row.offsetWidth, h: row.offsetHeight })) list.style.setProperty('--lit-' + k, v + 'px');
  if (!list.classList.contains('lit')) { void getComputedStyle(list, '::after').transform; list.classList.add('lit'); }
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
