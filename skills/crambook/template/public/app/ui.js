// Controls: dropdown, menu, disclosure, segmented control, switch, dialog, toast.
import { h, icon, rtl, way, $, $$ } from './util.js';
import { grow } from './motion.js';
import { floor } from './keyboard.js';

let uid = 0;
/** Opens a menu where it fits. It is measured, not guessed: a guess that is a few pixels short gives a scroll bar for nothing. */
const place = (button, menu) => {
  menu.style.display = 'block'; menu.style.maxHeight = 'none'; menu.style.left = '';
  const r = button.getBoundingClientRect(), all = menu.scrollHeight + 2, need = all <= 380 ? all : 320;
  const below = (button.closest('.ai') ? innerHeight : floor()) - r.bottom, above = r.top - 104, up = below < need && above > below;
  menu.classList.toggle('up', up);
  menu.style.maxHeight = Math.max(120, Math.min(need, up ? above : below)) + 'px';
  const wide = menu.offsetWidth, edge = (button.closest('main')?.getBoundingClientRect().right ?? innerWidth) - 8, over = r.left + wide > edge;
  menu.classList.toggle('end', (over || r.left > innerWidth / 2) && r.right - wide >= 8);
  if (over && r.right - wide < 8) menu.style.left = edge - wide - r.left + 'px';
  menu.offsetWidth; menu.style.display = '';   // seen once where it opens, so it moves from there
};
const outside = (root, close) => {
  const out = e => { if (!root.contains(e.target)) close(); };
  return { on() { document.addEventListener('pointerdown', out, true); addEventListener('blur', close); }, off() { document.removeEventListener('pointerdown', out, true); removeEventListener('blur', close); } };
};

/** A dropdown that picks one value. options: [{ value, label, group?, hint? }]. Returns the element, with .value. */
export function select({ label, options, value, placeholder = 'Choose', onchange, compact }) {
  const id = 'sel' + ++uid;
  let open = false, active = 0, typed = '', typedAt = 0;
  const text = h('span.clip');
  const button = h('button.select-btn', { role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => (open ? hide() : show()), onkeydown: key }, text, icon('chev', 16));
  const menu = h('ul.menu', { role: 'listbox', id, 'aria-label': label });
  const root = h('div.select', { class: compact ? 'compact' : '' }, button, menu);
  const away = outside(root, () => hide());
  const items = options.map((o, i) => h('li', { role: 'option', id: `${id}-${i}`, onpointermove: () => { if (active !== i) mark(i, false); }, onclick: () => { choose(i); } },
    h('span', { dir: rtl(o.label) }, o.label, o.hint ? h('small', o.hint) : null), icon('check', 16)));
  let group = null;
  options.forEach((o, i) => { if (o.group && o.group !== group) { group = o.group; menu.append(h('li.group', { role: 'presentation' }, h('bdi', group))); } menu.append(items[i]); });
  function paint() {
    const now = options.find(o => o.value === value);
    text.textContent = now ? now.label : placeholder; text.dir = way(text.textContent);
    button.classList.toggle('unset', !now);
    button.setAttribute('aria-label', `${label}: ${now ? now.label : placeholder}`);
    items.forEach((li, i) => li.setAttribute('aria-selected', String(options[i].value === value)));
  }
  function mark(i, scroll = true) {
    items[active]?.classList.remove('on'); active = i; items[i]?.classList.add('on');
    button.setAttribute('aria-activedescendant', `${id}-${i}`);
    if (scroll) items[i]?.scrollIntoView({ block: 'nearest' });
  }
  function show() {
    if (button.disabled) return;
    place(button, menu); open = true; root.classList.add('open'); button.setAttribute('aria-expanded', 'true');
    mark(Math.max(0, options.findIndex(o => o.value === value))); away.on();
  }
  function hide() { if (!open) return; open = false; root.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-activedescendant'); away.off(); }
  function choose(i) { hide(); button.focus({ preventScroll: true }); if (!options[i] || options[i].value === value) return; value = options[i].value; paint(); onchange?.(value); }
  function key(e) {
    if (e.key.length === 1 && (e.ctrlKey || e.metaKey || e.altKey)) return;             // Ctrl+R and the like are for the browser
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); show(); } return; }
    const last = options.length - 1;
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
      const from = typed.length === 1 ? active + 1 : active, order = [...options.keys()].slice(from).concat([...options.keys()].slice(0, from));
      const hit = order.find(i => options[i].label.toLowerCase().startsWith(typed)); if (hit !== undefined) mark(hit);
    } else return;
    e.preventDefault();
  }
  Object.defineProperty(root, 'value', { get: () => value, set: v => { value = v; paint(); } });
  root.disable = () => { hide(); button.disabled = true; };
  paint();
  return root;
}
export const field = (label, control) => h('div.field', h('span.field-label', label), control);

/** A button that opens a list of actions: items() returns [{ label, icon, run, hint, on, remove }]. */
export function menuButton(button, items, empty = 'Nothing here yet') {
  const menu = h('ul.menu.actions', { role: 'menu' }), root = h('div.select.menuwrap', button, menu);
  const away = outside(root, () => hide(false));
  const hide = focus => { if (!root.classList.contains('open')) return; root.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); away.off(); if (focus) button.focus(); };
  const show = () => {
    const list = items();
    menu.replaceChildren(...(list.length ? list.map((it, i) => h('li', { role: 'none', class: it.on ? 'now' : '' }, h('button.item', { role: 'menuitem', onclick: () => { hide(true); it.run(); } }, it.icon ? icon(it.icon, 18) : null, h('span', { dir: rtl(it.label) }, it.label, it.hint ? h('small', it.hint) : null)),
      it.remove ? h('button.remove', { 'aria-label': `Delete ${it.label}`, onclick: () => { it.remove(); grow(menu, show); const left = $$('.item', menu); (left[i] || left.at(-1) || button).focus(); } }, icon('trash', 16)) : null)) : [h('li.none', empty)]));
    place(button, menu); root.classList.add('open'); button.setAttribute('aria-expanded', 'true'); away.on();
  };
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
  const buttons = options.map(o => h('button', { role: 'radio', 'data-value': o.value, onclick: () => set(o.value, true) }, o.label, o.count !== undefined ? h('span.count', String(o.count)) : null));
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
