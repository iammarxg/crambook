// The on-screen keyboard. A phone keeps fixed things at full height, so the keyboard covers their lower part, and on iOS so do
// Safari's floating address pill and its up/down/done bar. This measures what can still be seen and style.css fits things into it.
import { $ } from './util.js';

const root = document.documentElement, view = window.visualViewport;
const isBox = el => !!el?.matches?.('textarea, input:not([type=file], [type=checkbox], [type=radio]), [contenteditable]');
let full = innerHeight, wide = innerWidth, frame = 0, last = '';

function fit() {
  frame = 0;
  const box = document.activeElement, typing = isBox(box);
  if (!typing || innerWidth !== wide || innerHeight > full) { full = innerHeight; wide = innerWidth; }   // the height without a keyboard
  // Only while a text box is in use: iOS leaves wrong numbers behind after the keyboard closes, and zooming or bouncing changes them too
  const open = typing && view.scale < 1.05 && full - view.height > 120, top = open ? Math.max(0, Math.round(view.offsetTop)) : 0, seen = Math.round(view.height);
  root.classList.toggle('keyboard', open);
  for (const [name, value] of [['--seen', seen], ['--seen-top', top], ['--covered', Math.max(0, Math.round(innerHeight - top - seen))]]) open ? root.style.setProperty(name, value + 'px') : root.style.removeProperty(name);
  const now = open ? innerHeight + ' ' + seen : '';
  if (open && (now !== last || box !== fit.box)) requestAnimationFrame(() => reveal(box, top, seen));   // a frame later, when the page has made room to scroll
  last = now; fit.box = box;
}
/** Brings the box in use between the top bar and the keyboard. Once per box, so the student can still scroll away. */
function reveal(box, top, seen) {
  if (!box.closest('main')) return;
  const r = box.getBoundingClientRect(), high = Math.max(top, $('#top').getBoundingClientRect().bottom) + 12, low = top + seen - 20;
  if (r.bottom > low) scrollBy(0, Math.min(r.bottom - low, r.top - high)); else if (r.top < high) scrollBy(0, r.top - high);
}
const soon = () => { frame ||= requestAnimationFrame(fit); };
if (view) { view.addEventListener('resize', soon); view.addEventListener('scroll', soon); addEventListener('resize', soon); document.addEventListener('focusin', soon); document.addEventListener('focusout', soon); }

/** The lowest point a pop-up can use: above the tab bar on a phone. */
export const floor = () => { const tabs = $('#tabbar'); return (tabs?.offsetHeight ? tabs.getBoundingClientRect().top : innerHeight) - 10; };
