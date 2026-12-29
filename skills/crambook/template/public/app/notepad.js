// The notes: a panel beside the page with one sheet to type and draw on. Each topic has its own note, every other page shares one.
// The page moves over for the panel, which can be made wider, and the sheet in it zoomed. A note, the width and the zoom are saved in this browser and nowhere else.
import { h, icon, store, touch, rtl, $ } from './util.js';
import { segmented, toast } from './ui.js';
import { course } from './data.js';
import { sidePanel } from './side.js';
import { smooth, simplify, shape, touches, pack, unpack } from './ink.js';

// colours of the theme, so that a drawing stays readable when light changes to dark
const COLORS = { black: '--ink', blue: '--pen', red: '--bad', green: '--good' };
// A drawing is saved in units, UNIT pixels each at 100%, so it keeps its size however wide the panel is. ROOM: pixels kept free under the lowest line, so a drawing can go on
const UNIT = 0.39, THICK = 7, RUB = 26, ROOM = 80;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3], NARROWEST = 320, USUAL = 420, PAGE = 440;          // PAGE: what stays for the page beside the panel
/** Is there room for the notes beside the page? The same sizes as in style.css. */
const beside = () => matchMedia('(min-width: 47.5625em) and (min-height: 30em)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let place = () => ({ key: 'general', title: 'All other pages' });       // main.js tells us which page the student is on
export const setNotePlace = fn => { place = fn; };

let key = null, lines = [], past = [], timer = 0, told = false;
let tool = 'type', color = 'black', now = null, penSeen = false;
// wrap: how wide the text was when the drawing was begun. It stays that wide, so the words stay where the lines were drawn around them
let wrap = 0, textWide = 0, zoom = clamp(Number(store.get('pad-zoom', 1)) || 1, ZOOMS[0], ZOOMS.at(-1)), wide = Number(store.get('pad-width', 0)) || 0;

const area = h('textarea', { 'aria-label': 'Your note', placeholder: 'Type here, or take the pen and draw', dir: 'auto' });
const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ink.setAttribute('class', 'pad-ink'); ink.setAttribute('aria-hidden', 'true');
const mirror = h('div.pad-mirror', { 'aria-hidden': 'true', dir: 'auto' });                    // the same text again, unseen, to find where the cursor is
const paper = h('div.pad-paper', area, ink, mirror), sizer = h('div.pad-sizer', paper), body = h('div.pad-body', sizer), about = h('p.pad-about.clip');

/* ---------- saved in this browser: one entry per note ---------- */
function write() {
  clearTimeout(timer); timer = 0; if (key === null) return;
  const ok = store.set('pad.' + key, { text: area.value, wrap: lines.length ? wrap : 0, lines: lines.map(l => ({ c: l.c, pts: pack(l.pts) })) });
  if (!ok && !told) { told = true; toast('This browser can’t save your notes: its storage for this site is full or switched off.'); }
}
const save = () => { clearTimeout(timer); timer = setTimeout(write, 250); };
const flush = () => { if (timer) write(); };

function line(c, pts) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  el.style.fill = `var(${COLORS[c]})`; el.setAttribute('d', shape({ k: 'pen', s: THICK, pts }).d);
  return { c, pts, el };
}
function read() {
  const saved = store.get('pad.' + key, null);
  area.value = typeof saved?.text === 'string' ? saved.text : '';
  lines = (saved?.lines || []).filter(l => COLORS[l.c] && l.pts?.length >= 3).map(l => line(l.c, unpack(l.pts)));
  wrap = lines.length ? Number(saved.wrap) || 390 : 0;
  past = []; paintLines(); fit();
}
/** Shows the note of the page the student is on. */
export function turnNote() {
  if (!panel.open) return;
  const at = place(); about.textContent = at.title; about.dir = rtl(at.title) || 'ltr';
  if (at.key === key) return;
  finish(false); flush(); key = at.key; read(); body.scrollTo(0, 0);
}
addEventListener('storage', e => { if (key !== null && e.key === `${course.id}.pad.${key}` && !timer && !now) read(); });          // written in another tab
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ---------- the sheet: at least as large as the box, and larger when the text or the drawing needs it ---------- */
function paintLines() { ink.replaceChildren(...lines.map(l => l.el)); undoBtn.disabled = !past.length; }
/** Lays the sheet out in its own pixels, then shows it as large as the zoom says. Zoomed out there is more sheet to see; zooming never moves a word or a line. */
function fit() {
  const see = body.clientWidth, tall = body.clientHeight, out = Math.min(1, zoom); if (!see) return;
  const w0 = see / out; textWide = lines.length && wrap ? wrap : w0;
  area.style.width = textWide + 'px'; area.style.paddingRight = ''; area.style.height = '0'; const need = area.scrollHeight; area.style.height = '';
  let right = 0, low = 0; for (const l of lines) for (const [x, y] of l.pts) { right = Math.max(right, x * UNIT); low = Math.max(low, y * UNIT); }
  const w = Math.max(w0, textWide, right), t = Math.max(tall / out, need, low ? low + ROOM : 0);
  area.style.width = w + 'px'; area.style.paddingRight = w - textWide + 14 + 'px';          // it covers the whole sheet, and the words still end where they did
  paper.style.width = w + 'px'; paper.style.height = t + 'px'; paper.style.transform = `scale(${zoom})`;
  sizer.style.width = Math.floor(w * zoom) + 'px'; sizer.style.height = Math.floor(t * zoom) + 'px';
  ink.setAttribute('viewBox', `0 0 ${w / UNIT} ${t / UNIT}`); area.scrollTop = area.scrollLeft = 0;
}
new ResizeObserver(fit).observe(body);
/** Keeps what is being typed in sight, also when the sheet is zoomed in. */
function follow() {
  if (document.activeElement !== area) return;
  const mark = h('span', '|'); mirror.style.width = textWide + 'px'; mirror.textContent = area.value.slice(0, area.selectionEnd); mirror.append(mark);
  const x = mark.offsetLeft * zoom, y = mark.offsetTop * zoom, line = mark.offsetHeight * zoom; mirror.textContent = '';
  if (x < body.scrollLeft + 12) body.scrollLeft = x - 24; else if (x > body.scrollLeft + body.clientWidth - 16) body.scrollLeft = x - body.clientWidth + 40;
  if (y < body.scrollTop) body.scrollTop = y - 12; else if (y + line > body.scrollTop + body.clientHeight) body.scrollTop = y + line - body.clientHeight + 12;
}
area.addEventListener('input', () => { fit(); save(); follow(); });
area.addEventListener('keyup', e => { if (/^(Arrow|Home|End|Page)/.test(e.key)) follow(); });

/* ---------- zoom: the buttons, Ctrl and the wheel, two fingers ---------- */
/** The spot of the sheet under (x, y) of the box stays there. The buttons keep the top corner: a note is read from there. */
function setZoom(to, x = 0, y = 0, from = { zoom, x: (body.scrollLeft + x) / zoom, y: (body.scrollTop + y) / zoom }) {
  zoom = clamp(Math.round(to * 100) / 100, ZOOMS[0], ZOOMS.at(-1)); fit();
  body.scrollLeft = from.x * zoom - x; body.scrollTop = from.y * zoom - y; paintZoom(); store.set('pad-zoom', zoom);
}
const zoomStep = by => setZoom(by > 0 ? ZOOMS.find(z => z > zoom + 0.01) || ZOOMS.at(-1) : ZOOMS.findLast(z => z < zoom - 0.01) || ZOOMS[0]);
const within = (x, y) => { const r = body.getBoundingClientRect(); return [x - r.left, y - r.top]; };
body.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(zoom * Math.exp(-clamp(e.deltaY, -24, 24) * 0.011), ...within(e.clientX, e.clientY)); }, { passive: false });
let pinch = null, gesture = 1;                                     // pinch: how it was when the second finger came down
const two = e => { const [a, b] = e.touches, [x, y] = within((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x, y }; };
body.addEventListener('touchstart', e => {
  if (e.touches.length !== 2 || now?.pen) return; e.preventDefault(); finish(false);
  const t = two(e); pinch = { d: t.d, zoom, x: (body.scrollLeft + t.x) / zoom, y: (body.scrollTop + t.y) / zoom };
}, { passive: false });
body.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const t = two(e); setZoom(pinch.zoom * t.d / pinch.d, t.x, t.y, pinch); }, { passive: false });          // the two also move the sheet
for (const type of ['touchend', 'touchcancel']) body.addEventListener(type, e => { if (e.touches.length < 2) pinch = null; });
for (const type of ['gesturestart', 'gesturechange']) body.addEventListener(type, e => { e.preventDefault(); if (pinch) return; if (type === 'gesturestart') gesture = zoom; else setZoom(gesture * e.scale, ...within(e.clientX, e.clientY)); });          // the touchpad of a Mac in Safari

/* ---------- how wide the panel is ---------- */
const root = document.documentElement;
/** Where the page stands beside the panel, it keeps room for itself. Where the panel lies over it, a strip stays free to press. */
const most = () => Math.max(NARROWEST, root.clientWidth - (beside() ? PAGE : 56));
function paintWidth() {
  const w = clamp(wide || USUAL, NARROWEST, most());
  if (w !== USUAL) root.style.setProperty('--pad-w', w + 'px'); else root.style.removeProperty('--pad-w');
  document.body.classList.toggle('pad-crowds', root.clientWidth - w < 1100);          // too little room left for the list of topics
  grip.setAttribute('aria-valuenow', String(Math.round(w))); grip.setAttribute('aria-valuemax', String(most()));
}
const widen = to => { wide = to && Math.round(clamp(to, NARROWEST, most())); paintWidth(); };
const keepWidth = () => store.set('pad-width', wide);
let held = null;                                                   // the pointer that drags the edge, and where it took hold of it
const grip = h('div.pad-grip', { role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Width of the notes', 'aria-valuemin': String(NARROWEST), title: 'Drag to make the notes wider' });
grip.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); held = { id: e.pointerId, off: e.clientX - el.getBoundingClientRect().left }; try { grip.setPointerCapture(e.pointerId); } catch { /* gone already */ } grip.classList.add('held'); });
grip.addEventListener('pointermove', e => { if (held?.id === e.pointerId) widen(el.getBoundingClientRect().right - e.clientX + held.off); });
for (const type of ['pointerup', 'pointercancel']) grip.addEventListener(type, e => { if (held?.id !== e.pointerId) return; held = null; grip.classList.remove('held'); keepWidth(); });
grip.addEventListener('dblclick', () => { widen(0); keepWidth(); });
grip.addEventListener('keydown', e => {
  const is = Number(grip.getAttribute('aria-valuenow')), to = { ArrowLeft: is + 40, ArrowRight: is - 40, Home: most(), End: NARROWEST }[e.key];
  if (to) { e.preventDefault(); widen(to); keepWidth(); }
});
addEventListener('resize', paintWidth);

/* ---------- drawing ---------- */
const remember = step => { past.push(step); if (past.length > 100) past.shift(); };
function undo() {
  finish(false); const step = past.pop(); if (!step) return;
  lines = step.lines; wrap = step.wrap; if (step.text && !area.value) area.value = step.text;          // a cleared text comes back, unless something new was typed
  paintLines(); fit(); save();
}
function clear() {
  finish(false); if (!lines.length && !area.value) return toast('This note is empty.');
  remember({ lines, wrap, text: area.value }); lines = []; area.value = ''; paintLines(); fit(); save(); toast('Note cleared. Undo brings it back.');
}
const spot = e => { const r = ink.getBoundingClientRect(), px = zoom * UNIT; return [(e.clientX - r.left) / px, (e.clientY - r.top) / px, e.pointerType === 'pen' ? Math.max(0.08, Math.min(1, 0.85 * Math.sqrt(e.pressure || 0.05))) : 0.5]; };
function erase(to) {
  const left = lines.filter(l => !touches({ pts: l.pts, s: THICK }, now.at, to, RUB)); now.at = to;
  if (left.length !== lines.length) { lines = left; paintLines(); }
}
ink.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') penSeen = true;
  if (now || e.button > 0 || (penSeen && e.pointerType === 'touch')) return;                    // one line at a time, and a resting hand does nothing
  e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch { /* it has gone already */ }
  const at = spot(e);
  const by = { id: e.pointerId, pen: e.pointerType === 'pen' };
  if (tool === 'eraser') { now = { ...by, before: lines, at }; erase(at); }
  else { now = { ...by, raw: [at], el: line(color, [at]).el }; ink.append(now.el); }
});
ink.addEventListener('pointermove', e => {
  if (now?.id !== e.pointerId) return;
  const all = e.getCoalescedEvents?.() || [], list = all.length ? all : [e];
  if (now.before) return list.forEach(x => erase(spot(x)));
  now.raw.push(...list.map(spot)); now.el.setAttribute('d', shape({ k: 'pen', s: THICK, pts: smooth(now.raw) }).d);
});
/** Ends the line or the rubbing that is going on. keep: false throws away a line that is not finished. */
function finish(keep) {
  const s = now; now = null; if (!s) return;
  if (s.before) { if (lines === s.before) return; remember({ lines: s.before, wrap }); }
  else if (keep) { remember({ lines, wrap }); if (!lines.length) wrap = textWide; lines = [...lines, line(color, simplify(smooth(s.raw)))]; }
  paintLines(); fit(); save();
}
ink.addEventListener('pointerup', e => { if (now?.id === e.pointerId) finish(true); });
ink.addEventListener('pointercancel', e => { if (now?.id === e.pointerId) finish(false); });
for (const type of ['touchstart', 'touchmove']) ink.addEventListener(type, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });          // iPadOS would turn handwriting into text

/* ---------- the panel ---------- */
const dots = h('div.dots-row', { role: 'radiogroup', 'aria-label': 'Colour' }, Object.entries(COLORS).map(([name, token]) => {
  const label = name[0].toUpperCase() + name.slice(1);
  return h('button.dot', { role: 'radio', 'aria-checked': String(name === color), 'aria-label': label, title: label, 'data-color': name, onclick: () => { color = name; choose('pen'); } }, h('span.blob', { style: `background:var(${token});width:18px;height:18px` }));
}));
const tools = segmented({ label: 'Tool', value: tool, options: [['type', 'Type', 'type'], ['pen', 'Pen', 'pen'], ['eraser', 'Eraser', 'eraser']].map(([value, name, ic]) => ({ value, name, label: icon(ic, 21) })), onchange: v => choose(v) });
function choose(t) {
  finish(false); tool = t; tools.set(t); paper.dataset.tool = t;
  for (const b of dots.children) b.setAttribute('aria-checked', String(b.dataset.color === color));
  dots.classList.toggle('off', t !== 'pen');
  if (t === 'type') { if (!touch()) area.focus({ preventScroll: true }); } else area.blur();
}
const undoBtn = h('button.icon-btn', { 'aria-label': 'Undo the drawing', title: 'Undo the drawing', disabled: true, onclick: undo }, icon('undo'));
const level = h('button.pad-level', { onclick: () => setZoom(1) });
const out = h('button.icon-btn', { 'aria-label': 'Zoom out', title: 'Zoom out', onclick: () => zoomStep(-1) }, icon('minus', 18)), into = h('button.icon-btn', { 'aria-label': 'Zoom in', title: 'Zoom in', onclick: () => zoomStep(1) }, icon('plus', 18));
function paintZoom() {
  const percent = Math.round(zoom * 100) + '%'; level.textContent = percent; level.setAttribute('aria-label', `Zoom ${percent}. Back to 100%`); level.title = 'Back to 100%';
  out.disabled = zoom <= ZOOMS[0]; into.disabled = zoom >= ZOOMS.at(-1);
}
const el = h('aside.pad', { id: 'pad', 'aria-label': 'Notes' }, grip,
  h('div.pad-head', h('h2', 'Notes'), h('button.icon-btn', { 'aria-label': 'Close the notes', onclick: () => closePad() }, icon('x'))),
  h('div.pad-tools', tools, dots, h('div.pad-steps', undoBtn, h('button.icon-btn', { 'aria-label': 'Clear the note', title: 'Clear the note', onclick: clear }, icon('trash')))),
  h('div.pad-row', about, h('div.pad-zoom', out, level, into)), body);
document.body.insertBefore(el, $('#scrim'));
const panel = sidePanel(el, 'notes', { fits: beside, closed: () => { finish(false); flush(); } });
el.addEventListener('keydown', e => { if (tool !== 'type' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });
paper.dataset.tool = tool; dots.classList.add('off'); paintZoom(); paintWidth();

export function openPad() {
  paintWidth(); panel.show(); flush(); key = null; turnNote();                                              // read again: another tab may have written
  if (tool === 'type' && !touch()) setTimeout(() => { if (panel.open) area.focus({ preventScroll: true }); }, 60); else el.focus({ preventScroll: true });
}
export const closePad = () => panel.hide();
export const togglePad = () => (panel.open ? closePad() : openPad());
