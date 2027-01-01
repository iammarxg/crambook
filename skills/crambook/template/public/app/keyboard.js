// The on-screen keyboard. A phone keeps fixed things at full height, so the keyboard covers their lower part, and on iOS so do
// Safari's floating address pill and its up/down/done bar. This measures what can still be seen and style.css fits things into it.
import { $, touch } from './util.js';

const root = document.documentElement, view = window.visualViewport;
// as tall as something fixed to both edges. innerHeight changes while the keyboard is coming up, and this doesn't
const whole = document.body.appendChild(Object.assign(document.createElement('div'), { ariaHidden: 'true' })); whole.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1';
/** Where the visible part begins, in the numbers of getBoundingClientRect(). On an iPhone that is not offsetTop: there these numbers already begin at what can be seen. */
export const seenFrom = () => (view ? Math.max(0, view.pageTop - scrollY) : 0);
const isBox = el => !!el?.matches?.('textarea, input:not([type=file], [type=checkbox], [type=radio]), [contenteditable]');
let full = innerHeight, wide = innerWidth, frame = 0, last = '', moved = false;
// a finger moved the page since the box was entered: from then on it is left alone. Safari changes its sizes again at the end of a page, and the page was thrown back just before “Next” could be tapped
addEventListener('touchmove', () => { moved = true; }, { passive: true, capture: true });

function fit() {
  frame = 0;
  const box = document.activeElement, typing = isBox(box);
  if (!typing || box !== fit.box || innerWidth !== wide) moved = false;
  if (!typing || innerWidth !== wide || innerHeight > full) { full = innerHeight; wide = innerWidth; }   // the height without a keyboard
  // Only while a text box is in use: iOS leaves wrong numbers behind after the keyboard closes, and zooming or bouncing changes them too
  // A computer has no such keyboard: there it is a window that was made lower. Where the page itself gets lower, only a touch screen can mean a keyboard
  const open = typing && view.scale < 1.05 && (touch() ? full : innerHeight) - view.height > 120, top = open ? Math.max(0, Math.round(view.offsetTop)) : 0, seen = Math.round(view.height);
  root.classList.toggle('keyboard', open); root.classList.toggle('squeezed', open && seen < 150);        // a phone on its side: often less than 100 pixels are left
  for (const [name, value] of [['--seen', seen], ['--seen-top', top], ['--covered', Math.max(0, Math.round(whole.offsetHeight - top - seen))]]) open ? root.style.setProperty(name, value + 'px') : root.style.removeProperty(name);
  const now = open ? innerHeight + ' ' + seen : '';
  if (open && !moved && (now !== last || box !== fit.box)) requestAnimationFrame(() => reveal(box, seenFrom(), seen));   // a frame later, when the page has made room to scroll
  last = now; fit.box = box;
}
/** Brings the box in use between the top bar and the keyboard. Once per box, so the student can still scroll away. */
function reveal(box, top, seen) {
  if (!box.closest('main')) return;
  const r = box.getBoundingClientRect(), high = Math.max(top, $('#top').getBoundingClientRect().bottom) + 12, low = top + seen - 20;
  const by = r.bottom > low ? Math.min(r.bottom - low, r.top - high) : r.top < high ? r.top - high : 0; if (by) scrollTo(0, scrollY + by);
}
const soon = () => { frame ||= requestAnimationFrame(fit); };
if (view) { new ResizeObserver(soon).observe(whole);          // Safari on a phone makes the page taller once more after its last event
  view.addEventListener('resize', soon); view.addEventListener('scroll', soon); addEventListener('resize', soon); document.addEventListener('focusin', soon); document.addEventListener('focusout', soon); }

/** The lowest point a pop-up can use: above the tab bar on a phone. */
export const floor = () => { const tabs = $('#tabbar'); return (tabs?.offsetHeight ? tabs.getBoundingClientRect().top : innerHeight) - 10; };
