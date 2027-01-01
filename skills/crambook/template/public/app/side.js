// The place beside the page where a panel slides in, one at a time: Ask AI or the notes.
// Where there is room the page moves over for it. Else it lies on top, and nothing behind it can be reached.
// Ask AI needs a wide screen for that. The notes are for writing while reading, so they make room on a smaller one too.
import { roomy, backCloses, $, $$ } from './util.js';
import { glide, stretch } from './motion.js';

const scrim = $('#scrim');
let current = null, opener = null, covered = []; const back = backCloses();

function cover(on) {
  for (const el of covered) el.inert = false;
  covered = on ? [...document.body.children].filter(el => el !== current.el && el !== scrim && !el.inert && !el.matches('.selbar, .toast, dialog, [popover], script')) : [];
  for (const el of covered) el.inert = true;
  on ? back.on(() => closeSide()) : back.off();                      // where it lies over the page, Back on Android puts it away
}
// the page makes room for a panel: its columns slide over instead of jumping. from, to: the names of the panel that goes and the one that comes
function dock(from, to, fits) {
  const list = document.body.classList, change = () => { if (from) list.remove(from + '-open'); if (to) list.add(to + '-open'); };
  if (!fits() || (from && to)) return change();
  stretch($('.progress'), () => glide([...$('.bar').children, ...($('.reader') ? $('.reader').children : $('#main').children)], change));
}
const expanded = (name, on) => $$(`[data-${name}-toggle]`).forEach(b => b.setAttribute('aria-expanded', String(on)));
/** Puts the panel away. Someone with a keyboard goes on from the button that opened it. */
function putAway(next) {
  const panel = current; if (!panel) return;
  const at = document.activeElement, inside = panel.el.contains(at) || at === document.body, can = b => b?.isConnected && !b.closest('[inert]') && b.getClientRects().length > 0;
  cover(false); current = null; panel.el.inert = true; expanded(panel.name, false); panel.closed?.();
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
 *  fits: whether the page moves over for it, the same sizes as in style.css. closed: called each time it is put away. */
export function sidePanel(el, name, { fits = roomy, closed } = {}) {
  const panel = { el, name, fits, closed };
  el.tabIndex = -1; el.inert = true;
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeSide(); });
  return {
    get open() { return current === panel; },
    show() {
      const at = document.activeElement; if (current !== panel) { if (at && at !== document.body && !current?.el.contains(at)) opener = at; }
      const had = current === panel ? null : putAway(true);
      if (current !== panel) { current = panel; dock(had, name, fits); }
      el.inert = false; cover(!fits()); expanded(name, true);
    },
    hide() { if (current === panel) closeSide(); }
  };
}
scrim.addEventListener('click', closeSide);
for (const size of ['(min-width: 73.75em)', '(min-width: 47.5625em) and (min-height: 30em)']) matchMedia(size).addEventListener('change', () => { if (current) cover(!current.fits()); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && current && (covered.length || document.activeElement === document.body || document.activeElement === opener) && !$('dialog[open]')) closeSide(); });
