// The place beside the page where a panel slides in, one at a time: Ask AI, the notes or the slides.
// Where there is room the page moves over for it. Else it lies on top, and nothing behind it can be reached.
// Ask AI needs a wide screen for that. The notes and the slides are used while reading, so they make room on a smaller one too.
import { roomy, reduced, backCloses, $, $$ } from './util.js';
import { glide, stretch } from './motion.js';

/** Is there room for the notes or the slides beside the page? The same sizes as in style.css. */
export const beside = () => matchMedia('(min-width: 47.5625em) and (min-height: 30em)').matches;
const scrim = $('#scrim');
let current = null, opener = null, covered = []; const back = backCloses();

function cover(on) {
  for (const el of covered) el.inert = false;
  covered = on ? [...document.body.children].filter(el => el !== current.el && el !== scrim && !el.inert && !el.matches('.selbar, .toast, dialog, [popover], script')) : [];
  for (const el of covered) el.inert = true;
  on ? back.on(() => closeSide()) : back.off();                      // where it lies over the page, Back on Android puts it away
}
/** What is being read stays where it is on the screen, also when the text above it gets narrower. */
function hold(change) {
  const top = $('#top').getBoundingClientRect().bottom, line = scrollY > 2 && $$('#main :is(h1, h2, h3, p, li, figure, tr, .q)').find(x => x.getBoundingClientRect().top >= top && !x.closest('.side, .toc-mobile')), was = line && line.getBoundingClientRect().top;
  const page = document.documentElement, back = () => { if (line?.isConnected && line.getClientRects().length) scrollBy({ top: line.getBoundingClientRect().top - was, behavior: 'instant' }); };
  page.style.overflowAnchor = 'none'; change(); back();                                  // the browser would hold another line
  // without movement (style.css) everything still takes a hundredth of a millisecond, so the page only has its new shape a few frames later
  let frames = 0; const after = () => { if (reduced()) back(); if (++frames < 4) requestAnimationFrame(after); else page.style.overflowAnchor = ''; }; requestAnimationFrame(after);
}
// the page makes room for a panel: its columns slide over instead of jumping. from, to: the names of the panel that goes and the one that comes
function dock(from, to, fits) {
  const list = document.body.classList, change = () => { if (from) list.remove(from + '-open'); if (to) list.add(to + '-open'); };
  if (!fits()) return change();
  stretch($('.progress'), () => glide([...$('.bar').children, ...$$('.ask-btn'),...($('.reader') ? $('.reader').children : $('#main').children)], () => hold(change)));
}
const expanded = (name, on) => $$(`[data-${name}-toggle]`).forEach(b => b.setAttribute('aria-expanded', String(on)));
/** Puts the panel away. Someone with a keyboard goes on from the button that opened it. */
function putAway(next) {
  const panel = current; if (!panel) return;
  const at = document.activeElement, inside = panel.el.contains(at) || at === document.body, can = b => b?.isConnected && !b.closest('[inert]') && b.getClientRects().length > 0;
  cover(false); current = null; panel.el.inert = true; expanded(panel.name, false); panel.closed?.(next);
  if (next) return panel.name;
  dock(panel.name, null, panel.fits);
  // back to what opened it: a button under a question, or the button of the panel
  if (inside) (can(opener) ? opener : $$(`[data-${panel.name}-toggle]`).find(can))?.focus({ preventScroll: true });
  opener = null;
}
export const closeSide = () => { putAway(); };
/** Puts the panel away if it lies over the page, so that a new page can be seen. */
export const uncover = () => { if (current && !current.fits()) putAway(); };

/** name: the body gets the class name-open, and every [data-name-toggle] button says whether the panel is open.
 *  fits: whether the page moves over for it, the same sizes as in style.css. closed: called each time it is put away, with true when another one takes its place. */
export function sidePanel(el, name, { fits = roomy, closed } = {}) {
  const panel = { el, name, fits, closed };
  el.tabIndex = -1; el.inert = true;
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeSide(); });
  return {
    get open() { return current === panel; },
    show() {
      const at = document.activeElement; if (current !== panel) { if (at && at !== document.body && !current?.el.contains(at)) opener = at; }
      const before = current, had = before === panel ? null : putAway(true);
      if (current !== panel) { current = panel; dock(had, name, () => fits() || !!(had && before.fits())); }          // it can lie on top where the one before made room
      el.inert = false; cover(!fits()); expanded(name, true);
    },
    hide() { if (current === panel) closeSide(); }
  };
}
scrim.addEventListener('click', closeSide);
for (const size of ['(min-width: 73.75em)', '(min-width: 47.5625em) and (min-height: 30em)']) matchMedia(size).addEventListener('change', () => { if (current) cover(!current.fits()); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && current && (covered.length || document.activeElement === document.body || document.activeElement === opener) && !$('dialog[open]')) closeSide(); });
