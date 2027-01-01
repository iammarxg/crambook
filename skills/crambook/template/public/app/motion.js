// Motion. Everything that changes on screen goes through one of these, so nothing jumps.
// The rule: keep an element and change it, rather than build it again. A rebuilt element has no old place to move from.
//   enter(el)          new content fades in, from the side it came from
//   grow(box, change)  runs change(), then the box moves smoothly to its new height
//   glide(els, change) runs change(), then each element slides over from where it was. One that is gone after it fades out there
//   stretch(el, change) runs change(), then a box that got narrower or wider goes there smoothly, and what is in it moves along
//   fly(el, place)     el comes out of another place and size, such as a small picture that gets large, or goes back into it
//   relabel(el, change) runs change(), which gives a button or link other words: it goes to its new width, and the words fade in
//   roll(el, value)    a number makes room for the next one
//   show(el, on)       opens or closes something that takes up space
//   sift(groups)       filters a list: what leaves closes, what comes opens, and the rest slides
//   tally(el, value)   a number beside a word makes its room smoothly when it comes, changes or goes
//   light(list, row)   one light for a whole list glides to the row under the pointer or the keys
//   follow(list, rows) the light of a list goes after the pointer by itself. rows: what can light up in it, such as 'li'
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

/** place: a rectangle on the screen. away: it goes there and stays, because it is about to be taken away. */
export function fly(el, place, { ms = 280, away = false } = {}) {
  const now = can(el) && el.getBoundingClientRect(); if (!now || !now.width || !place.width) return;
  const there = { transformOrigin: '0 0', transform: `translate(${place.left - now.left}px, ${place.top - now.top}px) scale(${place.width / now.width})` }, here = { transformOrigin: '0 0', transform: 'none' };
  el.animate(away ? [here, there] : [there, here], { duration: ms, easing: EASE, fill: away ? 'forwards' : 'none' });
}
/** A picture that has just been loaded. */
export const appear = el => { if (can(el)) el.animate([{ opacity: 0 }, { opacity: 1 }], 160); };

const shaping = new WeakMap(), rolled = new WeakMap(), rooms = new WeakMap();            // kept here, not on the element: a link has a "shape" of its own
export function relabel(el, change, ms = 240) {
  const a = el.textContent && can(el) && el.getBoundingClientRect(); change(); if (!a || !a.width) return;          // empty: it is drawn for the first time, and then nothing moves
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
  const open = { height: el.getBoundingClientRect().height + 'px', opacity: 1, overflow: 'clip' }, now = { height: height + 'px', opacity, overflow: 'clip' }, shut = { height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, borderTopWidth: 0, borderBottomWidth: 0, opacity: 0, overflow: 'clip' };
  const move = el.animate(on ? [height ? now : shut, open] : [now, shut], { duration: 200, easing: EASE });
  showing.set(el, { on, move });
  move.onfinish = () => { showing.delete(el); el.hidden = !on; };
}
/** groups: [{ el, rows: [[row, on], …] }], such as a chapter and its topics. A group without a row that is on goes as a whole. Only what can be seen moves, so it stays smooth with a hundred rows. */
export function sift(groups) {
  const is = el => showing.get(el)?.on ?? !el.hidden, busy = el => showing.has(el), seen = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; }, todo = [];
  for (const { el, rows } of groups) {
    const on = rows.some(r => r[1]); if (on !== is(el)) todo.push([el, on]);
    if (on && is(el)) todo.push(...rows.filter(([row, on]) => on !== is(row)));
    else if (on) for (const [row, on] of rows) { showing.get(row)?.move.cancel(); showing.delete(row); row.hidden = !on; }        // it opens as a whole, with the right rows in it
  }
  const old = todo.filter(([el, on]) => !busy(el) && !on && seen(el)), calm = todo.filter(([el]) => !busy(el)), rest = todo.filter(([el]) => busy(el));
  for (const [el, on] of calm) el.hidden = !on;                      // how it will be, to see what comes into view
  const come = calm.filter(([el, on]) => on && seen(el));
  for (const [el, on] of [...old, ...come]) el.hidden = on;          // and back, so that these can move there
  for (const [el, on] of [...rest, ...old, ...come]) show(el, on);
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

// Where the light is concerns only the light. Without this, Chrome and Edge style every row of the list again for each step, which a slow laptop can't do in time. Only there: in Safari the light would stand still.
if (navigator.userAgentData && globalThis.CSS?.registerProperty) for (const k of 'xywh') CSS.registerProperty({ name: '--lit-' + k, syntax: '<length>', inherits: false, initialValue: '0px' });
/** It comes on where the first row is, and only from the second one on it glides, always from where it is right now. row null: it goes out. anew: the list opens again. */
export function light(list, row, anew) {
  const { style, classList } = list; classList.add('lights'); if (anew) for (const k of 'xywh') style.removeProperty('--lit-' + k);
  const on = !!row && (classList.contains('lit') || (!!style.getPropertyValue('--lit-w') && getComputedStyle(list, '::after').opacity > .05));       // one that is still going out turns back
  classList.toggle('lit', on); if (!row) return;
  let x = 0, y = 0; for (let n = row; n && n !== list; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }          // a row can lie deeper, in a chapter
  for (const [k, v] of Object.entries({ x, y, w: row.offsetWidth, h: row.offsetHeight })) style.setProperty('--lit-' + k, v + 'px');
  if (!on) { void getComputedStyle(list, '::after').transform; classList.add('lit'); }
}
export function follow(list, rows) {
  let at = null; const to = row => light(list, at = row), over = e => { const row = e.pointerType !== 'touch' && e.target.closest(rows); if (row) to(row); };   // between two rows it stays on the last one
  for (const type of ['pointerover', 'pointermove']) list.addEventListener(type, over);                 // over: also when the list scrolls under a pointer that stays where it is
  list.addEventListener('pointerleave', () => to(null));
  list.addEventListener('transitionend', e => { if (at && e.propertyName === 'grid-template-rows') to(at.closest('[inert]') ? null : at); });         // a chapter opened or closed, so its row may be elsewhere now
  return list;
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
