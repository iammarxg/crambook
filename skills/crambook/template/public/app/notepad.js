// The notes: a panel beside the page with one sheet to type and draw on. Each topic has its own note, every other page shares one.
// The page moves over for the panel, which can be made wider, and the sheet in it zoomed. A note, the width and the zoom are saved in this browser and nowhere else.
import { onClose } from './copy.js';
import { h, icon, store, touch, rtl, $ } from './util.js';
import { segmented, toast } from './ui.js';
import { course, ordered, topicOf } from './data.js';
import { sidePanel } from './side.js';
import { notes } from './kept.js';
import { merged } from './merge.js';
import { smooth, simplify, shape, touches, pack, unpack } from './ink.js';
import { offerPdf } from './offerpdf.js';
import { notePages } from './allnotes.js';

// colours of the theme, so that a drawing stays readable when light changes to dark
const COLORS = { black: '--ink', blue: '--pen', red: '--bad', green: '--good' };
// A drawing is saved in units, UNIT pixels each at 100%, so it keeps its size however wide the panel is. ROOM: pixels kept free under the lowest line, so a drawing can go on
export const UNIT = 0.39;
const THICK = 7, RUB = 26, ROOM = 80;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3], NARROWEST = 320, USUAL = 420, PAGE = 440;          // PAGE: what stays for the page beside the panel
/** Is there room for the notes beside the page? The same sizes as in style.css. */
const beside = () => matchMedia('(min-width: 47.5625em) and (min-height: 30em)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let place = () => ({ key: 'general', title: 'General notes' });       // main.js tells us which page the student is on
export const setNotePlace = fn => { place = fn; };

let key = null, lines = [], past = [], timer = 0, told = false, loading = false;                       // loading: the drawing is still being read
let tool = 'type', color = 'black', now = null, penSeen = false;
// form: how wide the text was when the drawing was begun, and how large its letters. Both stay, also on another device, so the words stay where the lines were drawn around them
const FREE = { wrap: 0, size: 0 }, formOf = e => (Number(e.wrap) > 0 ? { wrap: Number(e.wrap), size: Number(e.size) || 0 } : FREE);
let form = FREE, textWide = 0, zoom = clamp(Number(store.get('pad-zoom', 1)) || 1, ZOOMS[0], ZOOMS.at(-1)), wide = Number(store.get('pad-width', 0)) || 0;
let shown = zoom;                                                                   // how large the sheet really is: the zoom, and a little smaller where a note with a drawing would be too wide for its box

const area = h('textarea', { 'aria-label': 'Your note', placeholder: 'Type here, or choose the pen and draw', dir: 'auto' });
const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ink.setAttribute('class', 'pad-ink'); ink.setAttribute('aria-hidden', 'true');
const mirror = h('div.pad-mirror', { 'aria-hidden': 'true', dir: 'auto' });                    // the same text again, unseen, to find where the cursor is
const paper = h('div.pad-paper', area, ink, mirror), sizer = h('div.pad-sizer', paper), body = h('div.pad-body', sizer), about = h('p.pad-about.clip');

/* ---------- saved in this browser ----------
   The words are in localStorage, one entry per note: { text, wrap, size, drawn: how many lines, at }. The drawing is in the database of kept.js: a page of handwriting takes 300 kB, and fifteen of them would
   leave no room for the student's progress. The same note may be open in two tabs, so nobody writes a whole note: a line has a name (n), and only what was added or rubbed out here is written. */
let base = '', sent = new Set(), onWay = [], late = false, closing = false;       // base: the words as they were saved last. sent: the names of the lines that are in the database. onWay: changes that are not there yet
const failed = ok => { if (!ok && !told && !closing) { told = true; toast('This browser can’t save your notes: its storage for this site is full or switched off. Copy what you wrote before you close the page.'); } };
const entry = k => { const e = store.get('pad.' + k, null); return e && typeof e === 'object' ? { ...e, text: typeof e.text === 'string' ? e.text : '' } : { text: '', wrap: 0, drawn: 0 }; };
const put = (k, e) => { const ok = store.set('pad.' + k, e.text || e.drawn ? { ...e, at: Date.now() } : null); failed(ok); return ok; };             // at: so that another tab always hears of it
/** Is there something in the note of this page? */
export const hasNote = k => { const e = entry(k); return !!(e.text || e.drawn); };

/** A dot on the button says that there is a note for this page. */
function mark() { const b = document.querySelector('.pad-btn'), has = hasNote(place().key); if (!b) return; b.classList.toggle('has-note', has); b.setAttribute('aria-label', has ? 'Notes, there is one for this page' : 'Notes'); }

function setText(to) {
  const from = area.value, at = [area.selectionStart, area.selectionEnd]; if (to === from) return; area.value = to;
  if (document.activeElement === area) area.setSelectionRange(...at.map(i => (to.slice(0, i) === from.slice(0, i) ? i : Math.max(0, i + to.length - from.length))));          // the cursor stays with its words
}
const unsaved = new Map();                                                          // the storage is full: these texts are only here, until there is room
function writeText() { clearTimeout(timer); timer = 0; if (key === null) return; const was = entry(key), text = merged(base, area.value, was.text); setText(text); if (put(key, { ...was, text })) { base = text; unsaved.delete(key); } else unsaved.set(key, { text, base }); }
const save = () => { clearTimeout(timer); timer = setTimeout(writeText, 250); }, flush = () => { if (timer) writeText(); };

/** Puts a change into the lines that are saved. Doing it twice does no harm. */
const apply = it => items => { const gone = new Set(it.gone), there = new Set(items.map(l => l.n)); return [...items.filter(l => !gone.has(l.n)), ...it.add.filter(l => !there.has(l.n))]; };
const store1 = it => notes.alter('note:' + it.key, apply(it)).then(({ ok, items }) => { const was = entry(it.key); put(it.key, { ...was, drawn: items.length, ...(!items.length ? FREE : was.wrap ? {} : formOf(it)) }); mark(); return { ok, items }; });
/** Writes what was drawn or rubbed out here, at once: the database can't be written any more when the page closes. */
function writeInk() {
  const names = new Set(lines.map(l => l.n)), it = { id: name(), key, ...form, add: lines.filter(l => !sent.has(l.n)).map(l => ({ n: l.n, c: l.c, pts: pack(l.pts) })), gone: [...sent].filter(n => !names.has(n)) };
  if (key === null || (!it.add.length && !it.gone.length)) return;
  sent = names; onWay.push(it); store1(it).then(({ ok, items }) => {
    failed(ok); if (!ok && closing) return; onWay = onWay.filter(x => x !== it); if (it.key !== key) return;
    if (ok) return adopt(items); for (const l of it.add) sent.delete(l.n); for (const n of it.gone) sent.add(n);          // full: these lines stay on the screen, and go along with the next change
  });
}
/** Shows the lines that are in the database: those of another tab come, and those that were rubbed out there go. */
function adopt(items) {
  if (now) { late = true; return; }                                                 // not in the middle of a line
  const mine = onWay.filter(x => x.key === key), going = new Set(mine.flatMap(x => x.gone)), coming = new Set(mine.flatMap(x => x.add.map(l => l.n))), have = new Map(lines.map(l => [l.n, l])), there = new Set(items.map(l => l.n));
  const next = [...items.filter(l => !going.has(l.n) && COLORS[l.c] && l.pts?.length >= 3).map(l => { const old = have.get(l.n); return old && String(pack(old.pts)) === String(l.pts) ? old : line(l.c, unpack(l.pts), l.n); }), ...lines.filter(l => !there.has(l.n) && (coming.has(l.n) || !sent.has(l.n)))];
  sent = new Set([...items.map(l => l.n).filter(n => !going.has(n)), ...coming]);
  const as = formOf(entry(key));                                                     // a note from another device can have moved the lines (move.js)
  if (next.length === lines.length && next.every(l => have.get(l.n) === l) && (!as.wrap || (as.wrap === form.wrap && as.size === form.size))) return; lines = next; form = !lines.length ? FREE : as.wrap ? as : form.wrap ? form : { wrap: 390, size: 0 }; paintLines(); fit();
}
const look = () => { const mine = key; saved.then(() => notes.get('note:' + mine)).then(items => { if (key !== mine) return; loading = false; adopt(items || []); }); };

/** The page closed before the database had the last change: it waited in localStorage, and the next page, or another tab, puts it there. */
function recover() { const list = store.get('pad-last', []).filter(it => it?.key && Array.isArray(it.add) && Array.isArray(it.gone)); return Promise.all(list.map(it => store1(it).then(({ ok }) => { if (ok) store.set('pad-last', store.get('pad-last', []).filter(x => x.id !== it.id)); }).catch(() => {}))); }
let saved = recover();
onClose(() => { closing = true; finish(true); flush(); if (onWay.length) store.set('pad-last', [...store.get('pad-last', []), ...onWay]); });
addEventListener('pageshow', e => { closing = false; if (e.persisted) { onWay = []; saved = recover(); if (key !== null) look(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('storage', e => {
  if (e.key?.startsWith(`${course.id}.pad.`)) mark();
  if (e.key === `${course.id}.pad-last` && e.newValue) saved = recover();
  if (key === null || e.key !== `${course.id}.pad.${key}`) return;
  const was = entry(key); if (!timer && !unsaved.has(key) && was.text !== base) { setText(was.text); base = was.text; fit(); }          // something typed here that is not saved yet is put together with it in writeText()
  look();
});

const name = () => Math.random().toString(36).slice(2, 10);
function line(c, pts, n = name()) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  el.style.fill = `var(${COLORS[c]})`; el.setAttribute('d', shape({ k: 'pen', s: THICK, pts }).d);
  return { n, c, pts, el };
}
function read() {
  const was = entry(key); base = was.text; area.value = was.text; lines = []; sent = new Set(); past = []; late = false; form = formOf(was); loading = true; if (unsaved.has(key)) { const mine = unsaved.get(key); base = mine.base; area.value = mine.text; writeText(); }          // written while the storage was full, and another tab may have written since
  paintLines(); fit(); look();
}
/** Shows the note of the page the student is on. */
export function turnNote() {
  mark(); if (!panel.open) return;
  const at = place(); about.textContent = at.title; about.dir = rtl(at.title) || 'ltr';
  if (at.key === key) return;
  finish(true); flush(); key = at.key; read(); body.scrollTop = body.scrollLeft = 0;          // not scrollTo(0, 0): Safari on an iPhone ignores it while the panel is only just appearing, and the sheet looked empty
}

/* ---------- the sheet: at least as large as the box, and larger when the text or the drawing needs it ---------- */
function paintLines() { ink.replaceChildren(...lines.map(l => l.el)); undoBtn.disabled = !past.length; }
/** Lays the sheet out in its own pixels, then shows it as large as the zoom says. Zoomed out there is more sheet to see; zooming never moves a word or a line. */
function fit() {
  const box = getComputedStyle(body), whole = (seen, side, line) => Math.min(seen, Math.floor(parseFloat(box[side]) - 2 * parseFloat(box[line])) || seen);          // clientHeight is rounded up on many phones, and a quarter of a pixel too much brings a scroll bar
  const see = whole(body.clientWidth, 'width', 'borderLeftWidth'), tall = whole(body.clientHeight, 'height', 'borderTopWidth'), kept = lines.length && form.wrap; if (!see) return;
  const needs = kept * Math.min(1, zoom); shown = zoom * (needs > see + 1 ? Math.max(.75, see / needs) : 1); const out = Math.min(1, shown), w0 = see / out; textWide = kept || w0; paper.style.setProperty('--letters', kept && form.size ? form.size + 'px' : '');
  area.style.width = textWide + 'px'; area.style.paddingRight = ''; area.style.height = '0'; const need = area.scrollHeight; area.style.height = '';
  let right = 0, low = 0; for (const l of lines) for (const [x, y] of l.pts) { right = Math.max(right, x * UNIT); low = Math.max(low, y * UNIT); }
  const w = Math.max(w0, textWide, right), t = Math.max(tall / out, need, low ? low + ROOM : 0);
  area.style.width = w + 'px'; area.style.paddingRight = w - textWide + 14 + 'px';          // it covers the whole sheet, and the words still end where they did
  paper.style.width = w + 'px'; paper.style.height = t + 'px'; paper.style.transform = `scale(${shown})`;
  sizer.style.width = Math.floor(w * shown) + 'px'; sizer.style.height = Math.floor(t * shown) + 'px';
  ink.setAttribute('viewBox', `0 0 ${w / UNIT} ${t / UNIT}`); area.scrollTop = area.scrollLeft = 0;
}
let fitting = 0, high = 0; new ResizeObserver(() => { fitting ||= requestAnimationFrame(() => { fitting = 0; fit(); if (body.clientHeight < high) follow(); high = body.clientHeight; }); }).observe(body);          // a frame later: fit() changes the box that is watched. Lower: the keyboard came up over the line that was pressed
/** Keeps what is being typed in sight, also when the sheet is zoomed in. */
function follow() {
  if (document.activeElement !== area) return;
  const mark = h('span', '|'); mirror.style.width = textWide + 'px'; mirror.textContent = area.value.slice(0, area.selectionEnd); mirror.append(mark);
  const x = mark.offsetLeft * shown, y = mark.offsetTop * shown, line = mark.offsetHeight * shown; mirror.textContent = '';
  if (x < body.scrollLeft + 12) body.scrollLeft = x - 24; else if (x > body.scrollLeft + body.clientWidth - 16) body.scrollLeft = x - body.clientWidth + 40;
  if (y < body.scrollTop) body.scrollTop = y - 12; else if (y + line > body.scrollTop + body.clientHeight) body.scrollTop = y + line - body.clientHeight + 12;
}
area.addEventListener('input', () => { fit(); save(); follow(); });
// the arrow keys, and an iPhone that puts the cursor in its place only after the text has come. Not while something is being selected: the end of it may be far away
document.addEventListener('selectionchange', () => { if (document.activeElement === area && area.selectionStart === area.selectionEnd) requestAnimationFrame(follow); });

/* ---------- zoom: the buttons, Ctrl and the wheel, two fingers ---------- */
/** The spot of the sheet under (x, y) of the box stays there. The buttons keep the top corner: a note is read from there. */
function setZoom(to, x = 0, y = 0, from = { x: (body.scrollLeft + x) / shown, y: (body.scrollTop + y) / shown }) {
  zoom = clamp(Math.round(to * 100) / 100, ZOOMS[0], ZOOMS.at(-1)); fit();
  body.scrollLeft = from.x * shown - x; body.scrollTop = from.y * shown - y; paintZoom(); store.set('pad-zoom', zoom);
}
const zoomStep = by => setZoom(by > 0 ? ZOOMS.find(z => z > zoom + 0.01) || ZOOMS.at(-1) : ZOOMS.findLast(z => z < zoom - 0.01) || ZOOMS[0]);
const within = (x, y) => { const r = body.getBoundingClientRect(); return [x - r.left, y - r.top]; };
body.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(zoom * Math.exp(-clamp(e.deltaY, -24, 24) * 0.011), ...within(e.clientX, e.clientY)); }, { passive: false });
let pinch = null, gesture = 1;                                     // pinch: how it was when the second finger came down
const two = e => { const [a, b] = e.touches, [x, y] = within((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x, y }; };
body.addEventListener('touchstart', e => {
  if (e.touches.length !== 2 || now?.pen) return; e.preventDefault(); finish(false);
  const t = two(e); pinch = { d: t.d, zoom, x: (body.scrollLeft + t.x) / shown, y: (body.scrollTop + t.y) / shown };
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
  finish(true); const step = past.pop(); if (!step) return;
  // only what this step did is undone: a line that came from another tab meanwhile stays
  lines = [...lines.filter(l => !step.drop.includes(l.n)), ...step.back.filter(l => !lines.includes(l))]; form = !lines.length ? FREE : form.wrap ? form : step.form; if (step.text && !area.value) { area.value = step.text; save(); }          // a cleared text comes back, unless something new was typed
  paintLines(); fit(); writeInk(); flush();
}
function clear() {
  finish(true); if (loading) return; if (!lines.length && !area.value) return toast('This note is empty.');
  remember({ back: lines, drop: [], form, text: area.value }); lines = []; form = FREE; area.value = ''; paintLines(); fit(); writeInk(); writeText(); toast('Note cleared. Undo brings it back.');
}
const spot = e => { const r = ink.getBoundingClientRect(), px = shown * UNIT; return [(e.clientX - r.left) / px, (e.clientY - r.top) / px, e.pointerType === 'pen' ? Math.max(0.08, Math.min(1, 0.85 * Math.sqrt(e.pressure || 0.05))) : 0.5]; };
function erase(to) {
  const left = lines.filter(l => !touches({ pts: l.pts, s: THICK }, now.at, to, RUB)); now.at = to;
  if (left.length !== lines.length) { lines = left; paintLines(); }
}
ink.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') penSeen = true;
  if (now || loading || e.button > 0 || (penSeen && e.pointerType === 'touch')) return;                    // one line at a time, and a resting hand does nothing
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
  if (s.before) { const back = s.before.filter(l => !lines.includes(l)); if (back.length) remember({ back, drop: [], form }); }
  else if (keep) { if (!lines.length) form = { wrap: textWide, size: parseFloat(getComputedStyle(area).fontSize) }; const l = line(color, simplify(smooth(s.raw))); lines = [...lines, l]; remember({ back: [], drop: [l.n], form }); }
  paintLines(); fit(); writeInk(); if (late) { late = false; look(); }
}
ink.addEventListener('pointerup', e => { if (now?.id === e.pointerId) finish(true); });
ink.addEventListener('pointercancel', e => { if (now?.id === e.pointerId) finish(false); });
for (const type of ['touchstart', 'touchmove']) ink.addEventListener(type, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });          // iPadOS would turn handwriting into text

/* ---------- all notes in one PDF ---------- */
/** Waits until everything written here is saved. Gives back the texts that had no room: { key: text }. */
export async function settled() { finish(true); flush(); await saved; for (let i = 0; onWay.length && i < 40; i++) await new Promise(done => setTimeout(done, 50)); return Object.fromEntries([...unsaved].map(([k, v]) => [k, v.text])); }
/** Every note there is, the general one first, then as the topics stand in the course. One whose topic is gone from the course comes last. */
async function everyNote() {
  finish(true); flush(); await saved; const drawings = new Map(await notes.drawn()), start = `${course.id}.pad.`; let here = []; try { here = Object.keys(localStorage).filter(k => k.startsWith(start)).map(k => k.slice(start.length)); } catch { /* private window */ }
  const keys = new Set(['general', ...ordered.map(t => 'topic.' + t.id), ...here, ...unsaved.keys(), ...[...drawings.keys()].filter(k => k.startsWith('note:')).map(k => k.slice(5))]), out = [];
  for (const k of keys) {
    const e = entry(k), text = k === key ? area.value : unsaved.get(k)?.text ?? e.text, late = onWay.filter(x => x.key === k); 
    const drawn = k === key && !loading ? lines : late.reduce((items, it) => apply(it)(items), drawings.get('note:' + k) || []).filter(l => l.pts?.length >= 3).map(l => ({ c: l.c, pts: unpack(l.pts) })); if (!text.trim() && !drawn.length) continue;
    out.push({ title: k === 'general' ? 'General notes' : topicOf.get(k.slice(6))?.title || 'A topic that is not on the site any more', text, ...(k === key ? form : formOf(e)), lines: drawn });
  }
  return out;
}
let making = false;                                                                 // the button was pressed twice
async function saveAll() { if (making) return; making = true; const all = await Promise.race([everyNote(), new Promise(done => setTimeout(done, 9000, null))]).finally(() => { making = false; }); if ($('dialog[open]')) return; if (!all) return toast('The drawings can’t be read right now. Load the page again, then try once more.'); if (!all.length) return toast('There is no note yet. Write one first.'); return offerPdf(`${course.code} ${course.exam}, my notes`, 1, tell => notePages(all, { unit: UNIT, thick: THICK }, tell)); }

/* ---------- the panel ---------- */
const dots = h('div.dots-row', { role: 'radiogroup', 'aria-label': 'Colour' }, Object.entries(COLORS).map(([name, token]) => {
  const label = name === 'black' ? 'Normal' : name[0].toUpperCase() + name.slice(1);          // it is light in the dark theme
  return h('button.dot', { role: 'radio', 'aria-checked': String(name === color), 'aria-label': label, title: label, 'data-color': name, onclick: () => { color = name; choose('pen'); } }, h('span.blob', { style: `background:var(${token});width:18px;height:18px` }));
}));
const tools = segmented({ label: 'Tool', value: tool, options: [['type', 'Type', 'type'], ['pen', 'Pen', 'pen'], ['eraser', 'Eraser', 'eraser']].map(([value, name, ic]) => ({ value, name, label: icon(ic, 21) })), onchange: v => choose(v) });
function choose(t) {
  finish(true); tool = t; tools.set(t); paper.dataset.tool = t;
  for (const b of dots.children) b.setAttribute('aria-checked', String(b.dataset.color === color));
  dots.classList.toggle('off', t !== 'pen');
  if (t === 'type') { if (!touch()) area.focus({ preventScroll: true }); } else area.blur();
}
const undoBtn = h('button.icon-btn', { 'aria-label': 'Undo', title: 'Undo', disabled: true, onclick: undo }, icon('undo'));
const level = h('button.pad-level', { onclick: () => setZoom(1) });
const out = h('button.icon-btn', { 'aria-label': 'Zoom out', title: 'Zoom out', onclick: () => zoomStep(-1) }, icon('minus', 18)), into = h('button.icon-btn', { 'aria-label': 'Zoom in', title: 'Zoom in', onclick: () => zoomStep(1) }, icon('plus', 18));
function paintZoom() {
  const percent = Math.round(zoom * 100) + '%'; level.textContent = percent; level.setAttribute('aria-label', `Zoom ${percent}. Back to 100%`); level.title = 'Back to 100%';
  out.disabled = zoom <= ZOOMS[0]; into.disabled = zoom >= ZOOMS.at(-1);
}
const el = h('aside.pad', { id: 'pad', 'aria-label': 'Notes' }, grip,
  h('div.pad-head', h('h2', 'Notes'), h('button.icon-btn', { 'aria-label': 'All notes as a PDF', title: 'All notes as a PDF, to print or to keep', onclick: saveAll }, icon('print')), h('button.icon-btn', { 'aria-label': 'Close the notes', onclick: () => closePad() }, icon('x'))),
  h('div.pad-tools', tools, dots, h('div.pad-steps', undoBtn, h('button.icon-btn', { 'aria-label': 'Clear the note', title: 'Clear the note', onclick: clear }, icon('trash')))),
  h('div.pad-row', about, h('div.pad-zoom', out, level, into)), body);
document.body.insertBefore(el, $('#scrim'));
const panel = sidePanel(el, 'notes', { fits: beside, closed: () => { finish(true); flush(); mark(); } });
el.addEventListener('keydown', e => { if ((tool !== 'type' || (!area.value && past.at(-1)?.text)) && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });
paper.dataset.tool = tool; dots.classList.add('off'); paintZoom(); paintWidth();

export function openPad() {
  paintWidth(); panel.show(); flush(); key = null; turnNote();                                              // read again: another tab may have written
  if (tool === 'type' && !touch()) setTimeout(() => { if (panel.open) area.focus({ preventScroll: true }); }, 60); else el.focus({ preventScroll: true });
}
export const closePad = () => panel.hide();
export const togglePad = () => (panel.open ? closePad() : openPad());
