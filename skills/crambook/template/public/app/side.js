// The place beside the page where a panel slides in, one at a time: Ask AI or the notes.
// Where there is room the page moves over for it. Else it lies on top, and nothing behind it can be reached.
import { roomy, $, $$ } from './util.js';
import { glide, stretch } from './motion.js';

const scrim = $('#scrim');
let current = null, covered = [];

function cover(on) {
  for (const el of covered) el.inert = false;
  covered = on ? [...document.body.children].filter(el => el !== current.el && el !== scrim && !el.inert && !el.matches('.selbar, .toast, dialog, [popover], script')) : [];
  for (const el of covered) el.inert = true;
}
// the page makes room for a panel: its columns slide over instead of jumping. from, to: the names of the panel that goes and the one that comes
function dock(from, to) {
  const list = document.body.classList, change = () => { if (from) list.remove(from + '-open'); if (to) list.add(to + '-open'); };
  if (!roomy() || (from && to)) return change();
  stretch($('.progress'), () => glide([...$('.bar').children, ...($('.reader') ? $('.reader').children : $('#main').children)], change));
}
const expanded = (name, on) => $$(`[data-${name}-toggle]`).forEach(b => b.setAttribute('aria-expanded', String(on)));
/** Puts the panel away. Someone with a keyboard goes on from the button that opened it. */
function putAway(next) {
  const panel = current; if (!panel) return;
  const inside = panel.el.contains(document.activeElement);
  cover(false); current = null; panel.el.inert = true; expanded(panel.name, false); panel.closed?.();
  if (next) return panel.name;
  dock(panel.name, null);
  if (inside) $$(`[data-${panel.name}-toggle]`).find(b => b.getClientRects().length)?.focus({ preventScroll: true });
}
export const closeSide = () => { putAway(); };

/** name: the body gets the class name-open, and every [data-name-toggle] button says whether the panel is open. closed: called each time it is put away. */
export function sidePanel(el, name, closed) {
  const panel = { el, name, closed };
  el.tabIndex = -1; el.inert = true;
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeSide(); });
  return {
    get open() { return current === panel; },
    show() {
      const had = current === panel ? null : putAway(true);
      if (current !== panel) { current = panel; dock(had, name); }
      el.inert = false; cover(!roomy()); expanded(name, true);
    },
    hide() { if (current === panel) closeSide(); }
  };
}
scrim.addEventListener('click', closeSide);
matchMedia('(min-width: 73.75em)').addEventListener('change', () => { if (current) cover(!roomy()); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && current && (covered.length || document.activeElement === document.body) && !$('dialog[open]')) closeSide(); });
