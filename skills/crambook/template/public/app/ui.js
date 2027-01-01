// Controls: dropdown, dropdown with tick boxes, menu, disclosure, segmented control, switch, dialog, toast.
import { h, icon, plural, rtl, way, reduced, backCloses, $, $$, moved } from './util.js';
import { grow, light } from './motion.js';
import { floor } from './keyboard.js';

let uid = 0;
/** Opens a menu where it fits. It is measured, not guessed: a guess that is a few pixels short gives a scroll bar for nothing. */
const place = (button, menu, most = 380) => {
  menu.style.display = 'block'; menu.style.maxHeight = 'none'; menu.style.left = '';
  const r = button.getBoundingClientRect(), all = menu.scrollHeight + 2, need = all <= most ? all : most - 60;
  const below = (button.closest('.ai') ? innerHeight : floor()) - r.bottom, above = r.top - 104, up = below < need && above > below;
  menu.classList.toggle('up', up);
  menu.style.maxHeight = Math.max(72, Math.min(need, up ? above : below)) + 'px';                    // never behind the tab bar, also on a page that is zoomed to 400%
  const wide = menu.offsetWidth, edge = (button.closest('main, .bar')?.getBoundingClientRect().right ?? innerWidth) - 8, over = r.left + wide > edge;
  menu.classList.toggle('end', (over || r.left > innerWidth / 2) && r.right - wide >= 8);
  if (over && r.right - wide < 8) menu.style.left = edge - wide - r.left + 'px';
  menu.offsetWidth; menu.style.display = '';   // seen once where it opens, so it moves from there
};
/** Closes something when the student presses beside it. calm: that press only closes it. A menu with tick boxes is always closed this way, and the press must not
 *  answer the question that lies behind it. The controls next to it and the bars work at once. */
const outside = (root, close, calm) => {
  const stop = e => { e.preventDefault(); e.stopPropagation(); }, forget = () => setTimeout(() => removeEventListener('click', stop, true), 60);
  const out = e => {
    if (root.contains(e.target)) return; close();
    if (e.target.closest?.('.desk-scroll')) { stop(e); addEventListener('click', stop, true); for (const end of ['pointerup', 'pointercancel']) addEventListener(end, forget, { once: true, capture: true }); return; }        // on a paper this press would write a dot
    if (!calm || !root.isConnected || !e.target.closest?.('main') || root.closest('.setup, .sheet-tools')?.contains(e.target)) return;
    addEventListener('click', stop, true); for (const end of ['pointerup', 'pointercancel']) addEventListener(end, forget, { once: true, capture: true });
  };
  const back = backCloses(), gone = () => close();
  return { on() { document.addEventListener('pointerdown', out, true); addEventListener('blur', close); addEventListener('hashchange', gone); back.on(close); }, off() { document.removeEventListener('pointerdown', out, true); removeEventListener('blur', close); removeEventListener('hashchange', gone); back.off(); } };
};

/** What select() and multi() share: the button, the menu and the keyboard. rows: [{ el, label, group }]. With many, the menu stays open while choosing. */
function listbox({ label, rows, many, compact, start, pick }) {
  const id = 'sel' + ++uid;
  let open = false, active = 0, typed = '', typedAt = 0;
  const text = h('span.clip');
  const button = h('button.select-btn', { role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => (open ? hide() : show()), onkeydown: key }, text, icon('chev', 16));
  const menu = h('ul.menu', { role: 'listbox', id, 'aria-label': label, 'aria-multiselectable': many ? 'true' : null, class: many ? 'many' : '' });
  const root = h('div.select', { class: compact ? 'compact' : '' }, button, menu);
  const away = outside(root, () => hide(), many);
  let group = null;
  rows.forEach(({ el, group: g }, i) => {
    el.id = `${id}-${i}`; for (const type of ['pointerover', 'pointermove']) el.addEventListener(type, e => { if (active !== i && moved(e)) mark(i, false); }); el.addEventListener('click', () => choose(i));
    if (g && g !== group) { group = g; menu.append(h('li.group', { role: 'presentation' }, h('bdi', g))); } menu.append(el);
  });
  function mark(i, scroll = true) {
    rows[active]?.el.classList.remove('on'); active = i; rows[i]?.el.classList.add('on'); light(menu, rows[i]?.el);
    button.setAttribute('aria-activedescendant', `${id}-${i}`);
    if (scroll) rows[i]?.el.scrollIntoView({ block: 'nearest' });
  }
  function show() {
    if (button.disabled) return;
    light(menu, null, true); place(button, menu, many ? 460 : 380); open = true; root.classList.add('open'); button.setAttribute('aria-expanded', 'true');
    if (document.activeElement !== button) button.focus({ preventScroll: true });          // Safari does not focus a button that is clicked, and then the arrow keys do nothing
    mark(Math.max(0, start())); away.on();
  }
  function hide() { if (!open) return; open = false; root.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-activedescendant'); away.off(); }
  function choose(i) { if (!many) hide(); else mark(i, false); button.focus({ preventScroll: true }); if (rows[i]) pick(i); }
  function key(e) {
    if (e.key.length === 1 && (e.ctrlKey || e.metaKey || e.altKey)) return;             // Ctrl+R and the like are for the browser
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); show(); } return; }
    const last = rows.length - 1;
    if (e.key === 'Tab') return hide();
    e.stopPropagation();
    if (e.key === 'ArrowDown') mark(Math.min(last, active + 1));
    else if (e.key === 'ArrowUp') mark(Math.max(0, active - 1));
    else if (e.key === 'Home') mark(0);
    else if (e.key === 'End') mark(last);
    else if (e.key === 'Enter' || (e.key === ' ' && !typed)) choose(active);
    else if (e.key === 'Escape') hide();
    else if (e.key.length === 1) {
      typed = Date.now() - typedAt < 700 ? typed + e.key.toLowerCase() : e.key.toLowerCase(); typedAt = Date.now(); setTimeout(() => { if (Date.now() - typedAt >= 700) typed = ''; }, 720);
      const from = typed.length === 1 ? active + 1 : active, order = [...rows.keys()].slice(from).concat([...rows.keys()].slice(0, from));
      const hit = order.find(i => rows[i].label.toLowerCase().startsWith(typed)); if (hit !== undefined) mark(hit);
    } else return;
    e.preventDefault();
  }
  /** What the closed button says. full: the same without shortening, for a screen reader and as a tooltip. */
  const say = (now, unset, full = now) => { text.textContent = now; text.dir = way(now); button.classList.toggle('unset', !!unset); button.setAttribute('aria-label', `${label}: ${full}`); if (many) button.title = full === now ? '' : full; };
  root.disable = () => { hide(); button.disabled = true; };
  return { root, say };
}

/** A dropdown that picks one value. options: [{ value, label, group?, hint? }]. Returns the element, with .value. */
export function select({ label, options, value, placeholder = 'Choose', onchange, compact }) {
  const rows = options.map(o => ({ label: o.label, group: o.group, el: h('li', { role: 'option' }, h('span', { dir: rtl(o.label) }, o.label, o.hint ? h('small', o.hint) : null), icon('check', 16)) }));
  const at = () => options.findIndex(o => o.value === value);
  const { root, say } = listbox({ label, rows, compact, start: at, pick: i => { if (options[i].value === value) return; value = options[i].value; paint(); onchange?.(value); } });
  function paint() { const now = options[at()]; say(now ? now.label : placeholder, !now); rows.forEach((r, i) => r.el.setAttribute('aria-selected', String(options[i].value === value))); }
  Object.defineProperty(root, 'value', { get: () => value, set: v => { value = v; paint(); } });
  paint();
  return root;
}

/** A dropdown with tick boxes: any number of values. The menu stays open while ticking. Nothing ticked means no filter, and that is what the first row, all, says.
 *  options: [{ value, label, group? }]. A row with values: [...] instead of value ticks all of them at once, such as a whole chapter.
 *  noun: what the button counts, 'topic' ("3 topics"); wholes: the same for rows with values, 'chapter' ("2 chapters"). Returns the element, with .value: a list, [] for all. */
export function multi({ label, all, options, value = [], noun, wholes, onchange }) {
  const single = options.filter(o => !o.values), whole = options.filter(o => o.values), known = v => single.filter(o => v.includes(o.value)).map(o => o.value);
  let on = new Set(known(value));
  const has = o => o.values.filter(v => on.has(v)).length, state = o => (!o ? !on.size || on.size === single.length : o.values ? (has(o) === o.values.length ? true : has(o) ? 'mixed' : false) : on.has(o.value));
  const rows = [null, ...options].map(o => ({ label: o ? o.label : all, group: o?.group, el: h('li', { role: 'option' }, tick(), h('span', { dir: rtl(o ? o.label : all) }, o ? o.label : all)) }));
  const { root, say } = listbox({ label, rows, many: true, start: () => rows.findIndex((_, i) => state(options[i - 1]) === true), pick(i) {
    const o = options[i - 1], was = state(o);
    if (!o) { if (!on.size) return; on.clear(); } else for (const v of o.values || [o.value]) was === true ? on.delete(v) : on.add(v);
    paint(); onchange?.(root.value);
  } });
  function paint() {
    rows.forEach((r, i) => r.el.setAttribute('aria-checked', String(state(options[i - 1]))));
    const n = on.size, names = single.filter(o => on.has(o.value)).map(o => o.label), full = whole.filter(o => state(o) === true), only = full.length && full.reduce((sum, o) => sum + o.values.length, 0) === n;
    say(!n || n === single.length ? all : n === 1 ? names[0] : only ? (full.length === 1 ? full[0].label : plural(full.length, wholes)) : plural(n, noun), false, !n || n === single.length ? all : (only ? full.map(o => o.label) : names).join(', '));
  }
  // everything ticked is the same as nothing ticked: no filter
  Object.defineProperty(root, 'value', { get: () => (on.size === single.length ? [] : known([...on])), set: v => { on = new Set(known(v)); paint(); } });
  paint();
  return root;
}
export const field = (label, control) => h('div.field', h('span.field-label', label), control);

/** A button that opens a list of actions: items() returns [{ label, icon, run, hint, on, remove }]. */
export function menuButton(button, items, empty = 'Nothing here yet', most) {
  const menu = h('ul.menu.actions', { role: 'menu' }), root = h('div.select.menuwrap', button, menu);
  const away = outside(root, () => hide(false));
  const hide = focus => { if (!root.classList.contains('open')) return; root.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); away.off(); if (focus) button.focus(); };
  const show = () => {
    const list = items(); light(menu, null, true);
    menu.replaceChildren(...(list.length ? list.map((it, i) => h('li', { role: 'none', class: it.on ? 'now' : '' }, h('button.item', { role: 'menuitem', onclick: () => { hide(true); it.run(); } }, it.icon ? icon(it.icon, 18) : null, h('span', { dir: rtl(it.label) }, it.label, it.hint ? h('small', it.hint) : null)),
      it.remove ? h('button.remove', { 'aria-label': `Delete ${it.label}`, onclick: () => { it.remove(); grow(menu, show); const left = $$('.item', menu); (left[i] || left.at(-1) || button).focus(); } }, icon('trash', 16)) : null)) : [h('li.none', empty)]));
    place(button, menu, most); root.classList.add('open'); button.setAttribute('aria-expanded', 'true'); away.on(); if (!root.contains(document.activeElement)) button.focus({ preventScroll: true });          // Safari doesn't focus a button that is clicked, and the keys are heard here
  };
  const rowOf = target => target?.closest?.('.menu > li:not(.none)');                        // the light follows the pointer, and rests on what has the focus
  menu.addEventListener('pointermove', e => { const row = e.pointerType !== 'touch' && rowOf(e.target); if (row) light(menu, row); }); menu.addEventListener('pointerleave', () => light(menu, menu.contains(document.activeElement) ? rowOf(document.activeElement) : null)); menu.addEventListener('focusin', e => light(menu, rowOf(e.target)));
  button.setAttribute('aria-haspopup', 'menu'); button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (root.classList.contains('open') ? hide() : show()));
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && root.classList.contains('open')) { e.stopPropagation(); hide(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!root.classList.contains('open')) show(); const all = $$('.item', menu), at = all.indexOf(document.activeElement); (e.key === 'ArrowDown' ? all[at + 1] || all[0] : all[at - 1] || all.at(-1))?.focus(); }
  });
  root.addEventListener('focusout', e => { if (e.relatedTarget && !root.contains(e.relatedTarget)) hide(false); });          // Tab, past the last one
  return root;
}

/** A heading that opens and closes its content. The arrow turns with it. */
export function disclosure(head, content, { open = false, cls = '', ontoggle } = {}) {
  const id = 'dis' + ++uid;
  const button = h('button.dis-btn', { 'aria-expanded': String(open), 'aria-controls': id, onclick: () => root.toggle() }, ...[head].flat(), icon('chev', 18));
  const body = h('div.dis-body', { id }, h('div.dis-in', content));
  const root = h('div.dis', { class: cls + (open ? ' open' : '') }, button, body);
  body.inert = !open;
  root.toggle = (to = !root.classList.contains('open')) => { root.classList.toggle('open', to); button.setAttribute('aria-expanded', String(to)); body.inert = !to; ontoggle?.(to); };
  return root;
}

/** Two to five choices side by side; the pill slides to the chosen one. */
export function segmented({ label, options, value, onchange }) {
  const pill = h('span.pill');
  const buttons = options.map(o => h('button', { role: 'radio', 'data-value': o.value, 'aria-label': o.name, title: o.name, onclick: () => set(o.value, true) }, o.label, o.count !== undefined ? h('span.count', String(o.count)) : null));
  const root = h('div.segmented', { role: 'radiogroup', 'aria-label': label }, pill, buttons);
  const move = () => { const on = buttons.find(b => b.getAttribute('aria-checked') === 'true'); if (!on || !on.offsetWidth) return; pill.style.width = on.offsetWidth + 'px'; pill.style.height = on.offsetHeight + 'px'; pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`; };
  function set(v, tell) { const changed = v !== value; value = v; buttons.forEach(b => { const on = b.dataset.value === String(v); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); move(); if (tell && changed) onchange?.(v); }
  root.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const at = options.findIndex(o => o.value === value), to = (at + d + options.length) % options.length; set(options[to].value, true); buttons[to].focus();
  });
  set(value);
  new ResizeObserver(() => { pill.style.transition = 'none'; move(); requestAnimationFrame(() => { pill.style.transition = ''; }); }).observe(root);
  root.set = set;
  return root;
}

/** An on/off setting. */
export function toggle(label, on, onchange) {
  const b = h('button.switch', { role: 'switch', 'aria-checked': String(!!on), onclick: () => { on = !on; b.setAttribute('aria-checked', String(on)); onchange(on); } }, h('span.track', h('span.thumb')), label);
  return b;
}

/** A tick that draws itself. */
export const tick = () => { const t = h('span.tick', { 'aria-hidden': 'true' }); t.append(icon('check', 14)); return t; };

export function dialog(title, content, { cls = '' } = {}) {
  const box = h('dialog.box', { class: cls, 'aria-label': title, onclick: e => { if (e.target === box) box.close(); }, onclose: () => setTimeout(() => box.remove(), 260) }, content);
  document.body.append(box); box.showModal();
  return box;
}
export function confirmBox(title, text, yes) {
  return new Promise(done => {
    const box = dialog(title, h('div.confirm', h('h2', title), h('p', text), h('div.row.end', h('button.btn.ghost', { onclick: () => box.close() }, 'Cancel'), h('button.btn', { autofocus: true, onclick: () => { done(true); box.close(); } }, yes))));
    box.addEventListener('close', () => done(false));
  });
}
/* Safari and Firefox take a closing dialog, and the dim page behind it, off the screen at once. There it is held until it has moved out. After that it is display: none, as phones.md asks. */
if (!CSS.supports('overlay', 'auto')) document.addEventListener('beforetoggle', e => {
  const box = e.target; if (!box.matches?.('dialog.box')) return;
  box.out?.cancel(); box.style.display = ''; if (e.newState !== 'closed' || reduced()) return;
  const now = getComputedStyle(box), boxShadow = `${now.boxShadow}, 0 0 0 200vmax rgb(12 14 20 / .45)`; box.style.display = 'block';
  box.out = box.animate([{ opacity: now.opacity, transform: now.transform, boxShadow }, { opacity: 0, transform: 'translateY(10px) scale(.985)', boxShadow }], { duration: 200, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'forwards' });
  box.out.onfinish = () => { if (!box.open) box.style.display = ''; box.out.cancel(); };
}, true);
let timer;
export function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3200); }

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const pre = $('pre', b.closest('.code'));
  try { await navigator.clipboard.writeText(pre.textContent); b.textContent = 'Copied'; }
  catch {                                              // a site on plain http has no clipboard
    getSelection().selectAllChildren(pre); const done = document.execCommand('copy');
    b.textContent = done ? 'Copied' : 'Press Ctrl+C'; if (done) getSelection().removeAllRanges();
  }
  setTimeout(() => { b.textContent = 'Copy'; }, 1600);
});
