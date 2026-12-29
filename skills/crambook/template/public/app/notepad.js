// The notes: a panel beside the page with one sheet to type and draw on. Each topic has its own note, every other page shares one.
// A note is saved in this browser and nowhere else.
import { h, icon, store, touch, rtl, $ } from './util.js';
import { segmented, toast } from './ui.js';
import { course } from './data.js';
import { sidePanel } from './side.js';
import { smooth, simplify, shape, touches, pack, unpack } from './ink.js';

// colours of the theme, so that a drawing stays readable when light changes to dark
const COLORS = { black: '--ink', blue: '--pen', red: '--bad', green: '--good' };
// in units of the sheet, which is 1000 wide however large it is on the screen
const THICK = 7, RUB = 26, ROOM = 80;                          // ROOM: pixels kept free under the lowest line, so a drawing can go on

let place = () => ({ key: 'general', title: 'All other pages' });       // main.js tells us which page the student is on
export const setNotePlace = fn => { place = fn; };

let key = null, lines = [], past = [], timer = 0, told = false;
let tool = 'type', color = 'black', now = null, penSeen = false, width = 0;

const area = h('textarea', { 'aria-label': 'Your note', placeholder: 'Type here, or take the pen and draw', dir: 'auto' });
const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ink.setAttribute('class', 'pad-ink'); ink.setAttribute('aria-hidden', 'true');
const paper = h('div.pad-paper', area, ink), body = h('div.pad-body', paper), about = h('p.pad-about');

/* ---------- saved in this browser: one entry per note ---------- */
function write() {
  clearTimeout(timer); timer = 0; if (key === null) return;
  const ok = store.set('pad.' + key, { text: area.value, lines: lines.map(l => ({ c: l.c, pts: pack(l.pts) })) });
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
  past = []; paintLines(); fit();
}
/** Shows the note of the page the student is on. */
export function turnNote() {
  if (!panel.open) return;
  const at = place(); about.textContent = at.title; about.dir = rtl(at.title) || 'ltr';
  if (at.key === key) return;
  finish(false); flush(); key = at.key; read(); body.scrollTop = 0;
}
addEventListener('storage', e => { if (key !== null && e.key === `${course.id}.pad.${key}` && !timer && !now) read(); });          // written in another tab
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ---------- the sheet: as tall as the panel, and longer when the text or the drawing needs it ---------- */
function paintLines() { ink.replaceChildren(...lines.map(l => l.el)); undoBtn.disabled = !past.length; }
function frame() { width = paper.clientWidth; if (width) ink.setAttribute('viewBox', `0 0 1000 ${paper.clientHeight * 1000 / width}`); }
function fit() {
  if (!paper.clientWidth) return;
  area.style.height = '0'; const text = area.scrollHeight; area.style.height = '';
  const low = lines.reduce((most, l) => l.pts.reduce((m, p) => Math.max(m, p[1]), most), 0);
  paper.style.minHeight = Math.ceil(Math.max(text, low ? low * paper.clientWidth / 1000 + ROOM : 0)) + 2 + 'px';
  area.scrollTop = 0; frame();
}
new ResizeObserver(() => { if (paper.clientWidth !== width) fit(); else frame(); }).observe(paper);
area.addEventListener('input', () => {
  fit(); save();
  if (area.selectionStart === area.value.length && area.scrollHeight >= paper.clientHeight - 2 && body.scrollHeight - body.clientHeight - body.scrollTop < 60) body.scrollTop = body.scrollHeight;
});

/* ---------- drawing ---------- */
const remember = step => { past.push(step); if (past.length > 100) past.shift(); };
function undo() {
  finish(false); const step = past.pop(); if (!step) return;
  lines = step.lines; if (step.text && !area.value) area.value = step.text;          // a cleared text comes back, unless something new was typed
  paintLines(); fit(); save();
}
function clear() {
  finish(false); if (!lines.length && !area.value) return toast('This note is empty.');
  remember({ lines, text: area.value }); lines = []; area.value = ''; paintLines(); fit(); save(); toast('Note cleared. Undo brings it back.');
}
const spot = e => { const r = ink.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.width * 1000, e.pointerType === 'pen' ? Math.max(0.08, Math.min(1, 0.85 * Math.sqrt(e.pressure || 0.05))) : 0.5]; };
function erase(to) {
  const left = lines.filter(l => !touches({ pts: l.pts, s: THICK }, now.at, to, RUB)); now.at = to;
  if (left.length !== lines.length) { lines = left; paintLines(); }
}
ink.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') penSeen = true;
  if (now || e.button > 0 || (penSeen && e.pointerType === 'touch')) return;                    // one line at a time, and a resting hand does nothing
  e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch { /* it has gone already */ }
  const at = spot(e);
  if (tool === 'eraser') { now = { id: e.pointerId, before: lines, at }; erase(at); }
  else { now = { id: e.pointerId, raw: [at], el: line(color, [at]).el }; ink.append(now.el); }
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
  if (s.before) { if (lines === s.before) return; remember({ lines: s.before }); }
  else if (keep) { remember({ lines }); lines = [...lines, line(color, simplify(smooth(s.raw)))]; }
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
const el = h('aside.pad', { id: 'pad', 'aria-label': 'Notes' },
  h('div.pad-head', h('h2', 'Notes'), h('button.icon-btn', { 'aria-label': 'Close the notes', onclick: () => closePad() }, icon('x'))),
  h('div.pad-tools', tools, dots, h('div.pad-steps', undoBtn, h('button.icon-btn', { 'aria-label': 'Clear the note', title: 'Clear the note', onclick: clear }, icon('trash')))),
  about, body);
document.body.insertBefore(el, $('#scrim'));
const panel = sidePanel(el, 'notes', () => { finish(false); flush(); });
el.addEventListener('keydown', e => { if (tool !== 'type' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });
paper.dataset.tool = tool; dots.classList.add('off');

export function openPad() {
  panel.show(); flush(); key = null; turnNote();                                              // read again: another tab may have written
  if (tool === 'type' && !touch()) setTimeout(() => { if (panel.open) area.focus({ preventScroll: true }); }, 60); else el.focus({ preventScroll: true });
}
export const closePad = () => panel.hide();
export const togglePad = () => (panel.open ? closePad() : openPad());
