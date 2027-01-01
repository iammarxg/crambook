// The desk: a real paper to scroll, zoom and write on, with a pen, a finger, a mouse, a touchpad or the keyboard.
//   pen (Apple Pencil, S Pen, any other)   always writes. Fingers then move the page, and a resting hand does nothing
//   finger                                 moves the page, or writes when a tool is chosen. Two fingers move and zoom, a tap with two takes back
//   mouse, touchpad                        write. The wheel or two fingers scroll, pinching or Ctrl and the wheel zooms, Space or the middle button drags
// The page itself never handles touches (touch-action: none in style.css), because browsers cannot tell a pen from a finger there.
// What is written is saved in this browser, page by page, and nowhere else.
import { onClose } from './copy.js';
import { h, fill, icon, store, plain, plural, touch, roomy, reduced, rtl, go, backCloses, $, $$ } from './util.js';
import { segmented, menuButton, disclosure, confirmBox, dialog, toast } from './ui.js';
import { course, originals, questionOf, topicOf, record } from './data.js';
import { ai, setupAI, askAbout, toggleAI, closeAI, gradeAnswer } from './ai.js';
import { solution } from './question.js';
import { closePad } from './notepad.js';
import { merged } from './merge.js';
import { notes } from './kept.js';
import { enter, grow } from './motion.js';
import { seenFrom } from './keyboard.js';
import { smooth, simplify, pack, unpack, shape, touches, rub, straight, pdf, withNames, applied } from './ink.js';

// sizes in units of the page (it is 1000 wide), the eraser in pixels of the screen: zoom in to rub out something small
const COLORS = { pen: { black: '#1c2130', blue: '#2344c8', red: '#c8281e', green: '#0b7a4b' }, marker: { yellow: '#ffe14d', green: '#a6efb0', pink: '#ffb6da', blue: '#a6daff' } }; COLORS.text = COLORS.pen;
const SIZES = { pen: [2, 3.2, 5.5], marker: [16, 26, 40], text: [17, 22, 30], eraser: [16, 30, 56] }, NAMES = ['Thin', 'Medium', 'Thick'];
const TOOLS = [['move', 'Move the page', 'hand', 'V'], ['pen', 'Pen', 'pen', 'P'], ['marker', 'Highlighter', 'marker', 'H'], ['eraser', 'Eraser', 'eraser', 'E'], ['text', 'Type', 'type', 'T']];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wait = ms => new Promise(done => setTimeout(done, ms));
/** The questions of the site on a page: { q, n }. items has ids, or [id, 'Q5'] when the paper gives it another number. */
const asked = page => (page.items || []).map(x => { const [id, own] = [].concat(x), q = questionOf.get(id); return { q, n: own ?? q.n ?? '' }; });
export const picture = page => page.src || 'course/papers/' + page.file;

/* ---------- saved in this browser: one entry per page ---------- */
const CTRL = /Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl';
/* What was changed a moment ago and is not in the database yet. It is written at once, also when the tab is being closed, and picked up when the paper is opened again. */
const journal = () => store.get('desk-changes', []), cross = done => { const names = new Set(done.map(c => c.n)); store.set('desk-changes', journal().filter(c => !names.has(c.n))); };
const newName = () => Math.random().toString(36).slice(2, 10);
let others = null; try { others = new BroadcastChannel(course.id + '.papers'); } catch { /* old browser: two open tabs do not see each other */ }
/** How many pages of each paper have something on them, for the list of papers. */
export const inked = id => Object.values(store.get('inked', {})[id] || {}).filter(Boolean).length;

const settings = () => ({ tool: 'pen', eraser: 'whole', color: {}, size: {}, ...store.get('desk', {}) });
const places = new Map();                                                          // where each paper was left: { y, zoom }

export function desk(root, paper) {
  const set = settings(), save = () => store.set('desk', set), n = paper.pages.length;
  let closed = false;                                                               // the page is going away: from here on only the journal is written
  let tool = touch() && !set.pens ? 'move' : 'pen', last = tool === 'move' ? 'pen' : tool, w = 0, fit = 0, shown = 0, over = false;
  const color = (t = tool) => (COLORS[t] ? (COLORS[t][set.color[t]] ? set.color[t] : Object.keys(COLORS[t])[0]) : ''), size = (t = tool) => SIZES[t]?.[set.size[t] ?? 1] || 0;

  /* ---------- the pages ---------- */
  const svg = (cls, tall) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 1000 ${tall}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; };
  const sheets = paper.pages.map((page, i) => {
    const tall = 1000 * page.size[1] / page.size[0], under = svg('under', tall), lines = svg('lines', tall), typed = h('div.typed');
    const el = h('div.leaf', { style: `aspect-ratio:${page.size[0]}/${page.size[1]}`, 'data-page': String(i + 1) }, h('img', { src: picture(page), width: page.size[0], height: page.size[1], alt: `Page ${i + 1} of ${n}`, loading: i < 2 ? null : 'lazy', decoding: 'async', draggable: 'false' }), under, lines, typed);
    return { page, i, tall, el, under, lines, typed, items: [], els: new Map(), key: `${paper.id}/${page.file}`, timer: 0 };
  });
  const box = h('div.leaves', sheets.map(s => s.el)), scroll = h('div.desk-scroll', { tabindex: '0', role: 'group', 'aria-label': `${paper.title}, ${plural(n, 'page')}` }, box), wet = h('canvas.wet', { 'aria-hidden': 'true' }), pen = wet.getContext('2d');

  /* ---------- lines and texts on a page: { k: 'pen' | 'marker' | 'text', c: colour, s: size, pts } or { …, x, y, text } ---------- */
  function put(sheet, it) {
    let el;
    if (it.k === 'text') { el = h('div.typed-text', { dir: 'auto', style: `--x:${it.x};--y:${it.y / sheet.tall * 100}%;--s:${it.s};color:${COLORS.text[it.c]}` }, it.text); el.item = it; sheet.typed.append(el); }
    else { const { d, wide } = shape(it), c = COLORS[it.k][it.c]; el = document.createElementNS('http://www.w3.org/2000/svg', 'path'); el.setAttribute('d', d); el.setAttribute('fill', wide ? 'none' : c); if (wide) { el.setAttribute('stroke', c); el.setAttribute('stroke-width', wide); } (wide ? sheet.under : sheet.lines).append(el); }
    sheet.els.set(it, el);
  }
  const drop = (sheet, it) => { sheet.items = sheet.items.filter(x => x !== it); sheet.els.get(it)?.remove(); sheet.els.delete(it); };
  const done = [], undone = [];
  /** Every change goes through here, so that all of it can be taken back and is saved. */
  function change(sheet, gone, come, step = true) {
    for (const it of come) if (!it.i || gone.some(x => x.i === it.i)) it.i = newName();
    if (gone.length === 1 && come.length === 1 && step) come[0].from = gone[0].i;
    gone.forEach(it => drop(sheet, it)); come.forEach(it => { if (sheet.items.includes(it)) return; sheet.items.push(it); put(sheet, it); });
    if (step) { done.push({ sheet, gone, come }); if (done.length > 300) done.shift(); undone.length = 0; }
    note(sheet, gone, come); paintSteps();
  }
  const step = (from, to, back) => {
    endTyping(); const s = from.pop(); if (!s) return false;
    const there = new Set(s.sheet.items.map(it => it.i)); if ((back ? s.come : s.gone).some(it => !there.has(it.i))) { paintSteps(); toast('That was changed in another tab, so it stays as it is.'); return true; }
    change(s.sheet, back ? s.come : s.gone, back ? s.gone : s.come, false); to.push(s); paintSteps(); const r = s.sheet.el.getBoundingClientRect(), a = scroll.getBoundingClientRect(); if (r.bottom < a.top + 40 || r.top > a.bottom - 40) toPage(s.sheet.i); return true; };
  const undo = () => step(done, undone, true), redo = () => step(undone, done, false);
  const thin = it => (it.pts ? { ...it, pts: pack(it.pts) } : it), thick = it => (it.pts ? { ...it, pts: unpack(it.pts) } : it);
  function note(sheet, gone, come) {
    const c = { n: newName(), key: sheet.key, gone: gone.map(it => it.i), come: come.map(thin) }; (sheet.changes ||= []).push(c); const noted = store.set('desk-changes', [...journal(), c]);
    clearTimeout(sheet.timer); if (!closed) sheet.timer = setTimeout(() => write(sheet), noted ? 250 : 0);
  }
  async function write(sheet) {
    clearTimeout(sheet.timer); sheet.timer = 0; await sheet.ready;                     // never over something that was not read yet
    const changes = sheet.changes || []; if (!changes.length) return; sheet.changes = []; sheet.saving = [...(sheet.saving || []), ...changes];        // what is on its way is not in the database yet
    const { ok, items } = await notes.alter(sheet.key, list => applied(withNames(list), changes)); sheet.saving = sheet.saving.filter(c => !changes.includes(c));
    if (!ok) {                                                                        // nothing is given up: it stays in the journal and is tried again, with the next change or in a moment
      sheet.changes = [...changes, ...sheet.changes]; if (!sheet.timer && !closed && (write.tries = (write.tries || 0) + 1) < 20) sheet.timer = setTimeout(() => write(sheet), 3000);
      warn(); return;
    }
    cross(changes); write.tries = 0; others?.postMessage({ key: sheet.key });
    const all = store.get('inked', {}); store.set('inked', { ...all, [paper.id]: { ...all[paper.id], [sheet.page.file]: items.length } }); merge(sheet, items);
    if (!write.asked) { write.asked = true; navigator.storage?.persist?.().catch(() => {}); }
  }
  const warn = () => { if (!write.told) { write.told = true; toast('This browser does not keep your writing. Save it as a PDF before you close the page.'); } };
  const flush = () => sheets.forEach(s => { if (s.timer) write(s); });
  /** What the student wrote in the meantime stays. */
  async function read(sheet, changes = []) {
    const left = changes.filter(c => c.key === sheet.key); let items;                  // the tab was closed before these were saved
    if (left.length) { const saved = await notes.alter(sheet.key, list => applied(withNames(list), left)); items = saved.items; if (saved.ok) cross(left); else { sheet.changes = [...left, ...(sheet.changes || [])]; warn(); } const all = store.get('inked', {}); store.set('inked', { ...all, [paper.id]: { ...all[paper.id], [sheet.page.file]: items.length } }); } else items = withNames(await notes.get(sheet.key) || []);
    merge(sheet, items);
  }
  /** Brings a page to what is saved, with what is not saved yet on top. What stays is not touched, so it can still be edited or taken back. */
  function merge(sheet, saved) {
    if (now?.sheet === sheet) { sheet.stale = true; return; }                       // after this line
    const items = applied([...saved], [...(sheet.saving || []), ...(sheet.changes || [])]), names = new Set(items.map(it => it.i)), have = new Set(sheet.items.map(it => it.i));
    for (const it of [...sheet.items]) if (!names.has(it.i)) drop(sheet, it);
    for (const it of items) if (!have.has(it.i)) try { const x = thick(it); put(sheet, x); sheet.items.push(x); } catch { /* from a newer version */ }
    if (typing?.sheet === sheet && typing.old && !names.has(typing.old.i)) {                  // the text that is open here was moved there: go on with that one
      const next = sheet.items.find(it => it.from === typing.old.i); if (next) { if (next.text !== typing.start && written(typing.el) === typing.start) { typing.el.textContent = next.text; typing.start = next.text; }          // nothing was typed here yet: show the new words
        typing.old = next; typing.item = { ...typing.item, x: next.x, y: next.y }; sheet.els.get(next).hidden = true; typing.el.style.setProperty('--x', next.x); typing.el.style.setProperty('--y', next.y / sheet.tall * 100 + '%'); }
    }
  }
  const heard = e => { const s = sheets.find(s => s.key === e.data?.key); if (s) read(s); };
  others?.addEventListener('message', heard);
  // Safari lets no messages through between two tabs of a single file. Both still hear what leaves the journal.
  const list = text => { try { const a = JSON.parse(text); return Array.isArray(a) ? a : []; } catch { return []; } };
  function passed(e) {
    if (e.key !== `${course.id}.desk-changes`) return;
    const old = list(e.oldValue), now = list(e.newValue), added = new Set(now.filter(c => !old.some(o => o.n === c.n)).map(c => c.n));
    if (!others || location.protocol === 'file:') for (const key of new Set(old.filter(c => !now.some(o => o.n === c.n)).map(c => c.key))) heard({ data: { key } });
    // Still there after four seconds: the tab that wrote it may have closed.
    if (added.size) setTimeout(() => {
      if (over || closed) return;
      const left = journal().filter(c => added.has(c.n));
      for (const s of sheets) if (left.some(c => c.key === s.key)) read(s, left);
    }, 4000);
  }
  addEventListener('storage', passed);

  /* ---------- where the paper is: w is the width of a page on the screen ---------- */
  let moving = null, settling = 0, run = 0;                                         // moving: { w, x, y } while zooming. It is only shown then, and laid out once it rests
  const across = () => scroll.clientWidth, down = () => scroll.clientHeight, side = w => Math.max(0, (across() - w) / 2), see = () => moving || { w, x: scroll.scrollLeft, y: scroll.scrollTop };
  const narrow = () => Math.min(fit, fit * down() / (sheets[0].tall / 1000 * fit + 40)), most = () => Math.max(fit * 6, 2400);
  let long = 1; const width = to => { w = to; box.style.setProperty('--w', w + 'px'); box.style.setProperty('--k', w); long = box.offsetHeight / w; };
  function zoom(v) {
    const to = clamp(v.w, narrow(), most()); moving = { w: to, x: clamp(v.x, 0, Math.max(0, to - across())), y: clamp(v.y, 0, Math.max(0, long * to - down())) };
    box.style.transform = `translate(${side(to) - moving.x - side(w) + scroll.scrollLeft}px, ${scroll.scrollTop - moving.y}px) scale(${to / w})`;
  }
  function settle() { clearTimeout(settling); if (!moving) return; const v = moving; moving = null; box.style.transform = ''; width(v.w); scroll.scrollLeft = v.x; scroll.scrollTop = v.y; cursor(); left(); }
  /** The same spot of the paper stays under (x, y) while the page gets w wide. from: how it was, with that spot under (x0, y0). */
  const about = (x, y, to, from = see(), x0 = x, y0 = y) => { to = clamp(to, narrow(), most()); return { w: to, x: (from.x + x0 - side(from.w)) / from.w * to + side(to) - x, y: (from.y + y0) / from.w * to - y }; };
  function zoomTo(x, y, to, ms = 260) {
    stop(); const from = see(), start = performance.now(), end = clamp(to, narrow(), most()); if (reduced()) { zoom(about(x, y, end, from)); return settle(); }
    const go = t => { const p = Math.min(1, (t - start) / ms), e = 1 - (1 - p) ** 3; zoom(about(x, y, from.w * (end / from.w) ** e, from)); if (p < 1) run = requestAnimationFrame(go); else settle(); }; run = requestAnimationFrame(go);
  }
  const middle = to => zoomTo(across() / 2, down() / 2, to), stop = () => { cancelAnimationFrame(run); run = 0; };
  const toPage = i => { stop(); settle(); scroll.scrollTo({ top: sheets[i].el.offsetTop + box.offsetTop - 12, behavior: reduced() ? 'auto' : 'smooth' }); };
  function left() { places.set(paper.id, { y: scroll.scrollTop / w, zoom: w / fit }); }
  let room = 0;                                                                     // how wide it was the last time
  function refit() {
    const was = fit, at = see().y / (see().w || 1), ratio = was ? see().w / was : places.get(paper.id)?.zoom || 1, mid = was ? (see().x + room / 2 - Math.max(0, (room - see().w) / 2)) / see().w : 0.5; stop(); moving = null; box.style.transform = '';
    fit = Math.max(120, Math.min(across() - (across() > 620 ? 48 : 0), 940)); width(clamp(fit * ratio, narrow(), most())); scroll.scrollTop = (was ? at : places.get(paper.id)?.y || 0) * w; scroll.scrollLeft = mid * w + side(w) - across() / 2; room = across(); fitWet(); cursor(); current(); if (now) { now.rect = now.sheet.el.getBoundingClientRect(); soon(); }
    if (typing) { const readable = 15000 / typing.item.s; if (touch() && w < readable) width(readable); mind(800); inSight(); }           // the keyboard came up or the tablet was turned
  }
  /** Brings the text that is being typed between the bar and the keyboard. */
  let minding = 0;                                                                  // until when. Safari on a phone scrolls the paper by itself, after the keyboard came and after each letter, and often too far
  const mind = ms => { minding = Math.max(minding, performance.now() + ms); };
  function inSight(smooth) {
    if (!typing) return; const b = typing.el.getBoundingClientRect(), a = scroll.getBoundingClientRect(), view = window.visualViewport, low = Math.min(a.bottom, view ? seenFrom() + view.height : innerHeight), room = low - a.top, edge = Math.min(24, Math.max(4, (room - b.height) / 2));
    const y = b.bottom > low - edge ? Math.min(b.bottom - low + Math.min(90, Math.max(edge, room - b.height - edge)), b.top - a.top - edge) : b.top < a.top + 4 ? b.top - a.top - edge : 0, x = b.left < a.left + 4 ? b.left - a.left - 16 : b.left > a.right - 60 ? b.left - a.right + 140 : 0;
    // never scrollBy(): Safari on a phone does that twice, and the text jumps up and down
    if (y || x) { const to = { top: scroll.scrollTop + y, left: scroll.scrollLeft + x }; if (smooth && !reduced()) scroll.scrollTo({ ...to, behavior: 'smooth' }); else { scroll.scrollTop = to.top; if (x) scroll.scrollLeft = to.left; } }
  }
  function current() { const mid = scroll.scrollTop + down() * 0.4, i = Math.max(0, sheets.findLastIndex(s => s.el.offsetTop + box.offsetTop <= mid)); if (i === shown && pageNo.textContent) return; shown = i; pageNo.textContent = `${i + 1} / ${n}`; pageBtn.setAttribute('aria-label', `Page ${i + 1} of ${n}. Go to a page`); if (answersOpen()) paintAnswers(true); }

  /* ---------- the line that is being drawn lies on a canvas over the paper, so it follows the pen at once ---------- */
  let ratio = 1, now = null, frame = 0, hover = null;
  function fitWet() { ratio = Math.min(3, devicePixelRatio || 1); wet.width = Math.round(across() * ratio); wet.height = Math.round(down() * ratio); wet.style.width = across() + 'px'; wet.style.height = down() + 'px'; }
  const soon = () => { frame ||= requestAnimationFrame(paint); };
  function paint() {
    frame = 0; pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, wet.width, wet.height); const a = scroll.getBoundingClientRect(), ring = (x, y, r) => { pen.setTransform(ratio, 0, 0, ratio, 0, 0); pen.beginPath(); pen.arc(x - a.left, y - a.top, r, 0, 7); };
    if (now?.kind === 'draw' && now.raw.length) {
      const { sheet, rect, k, c, s } = now, pts = now.line ? now.raw : smooth([...now.raw, ...now.ahead], now.steady), { d, wide } = shape({ k, s, pts }), z = rect.width / 1000 * ratio;
      pen.setTransform(z, 0, 0, z, (rect.left - a.left) * ratio, (rect.top - a.top) * ratio); pen.save(); pen.beginPath(); pen.rect(0, 0, 1000, sheet.tall); pen.clip();
      if (wide) { pen.lineWidth = wide; pen.lineCap = pen.lineJoin = 'round'; pen.strokeStyle = COLORS[k][c]; pen.stroke(new Path2D(d)); } else { pen.fillStyle = COLORS[k][c]; pen.fill(new Path2D(d)); } pen.restore();
    } else if (now?.kind === 'erase') { ring(now.x, now.y, now.r * now.rect.width / 1000); pen.fillStyle = 'rgb(255 255 255 / .55)'; pen.fill(); pen.lineWidth = 1.5; pen.strokeStyle = '#5b6270'; pen.stroke(); }
    else if (hover) { const t = tool === 'move' ? last : tool; if (!SIZES[t] || t === 'text') return; ring(hover.x, hover.y, t === 'eraser' ? size(t) / 2 : Math.max(1.5, size(t) * w / 2000)); if (t === 'eraser') { pen.lineWidth = 1.5; pen.strokeStyle = '#5b6270'; pen.stroke(); } else { pen.globalAlpha = 0.55; pen.fillStyle = COLORS[t][color(t)]; pen.fill(); pen.globalAlpha = 1; } }
  }
  const press = e => (e.pointerType !== 'pen' ? 0.5 : clamp(0.85 * Math.sqrt(e.pressure || 0.05), 0.08, 1));
  const spot = (e, r) => [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.width * 1000, press(e)];
  const under = e => sheets.find(s => { const r = s.el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });

  function start(e, t) {
    const sheet = under(e); if (!sheet) return false;
    settle(); const rect = sheet.el.getBoundingClientRect(), base = { id: e.pointerId, by: e.pointerType, sheet, rect, since: performance.now(), x: e.clientX, y: e.clientY }; hover = null;
    if (t === 'eraser') { now = { ...base, kind: 'erase', r: size('eraser') / 2 / rect.width * 1000, before: new Set(sheet.items), at: spot(e, rect) }; erase(now.at); }
    else { now = { ...base, kind: 'draw', k: t, c: color(t), s: size(t), raw: [spot(e, rect)], ahead: [], steady: e.pointerType === 'pen' ? 0.7 : 0.5, line: false, still: [e.clientX, e.clientY] }; hold(); if (e.shiftKey) now.shift = true; }
    soon(); return true;
  }
  /** Resting at the end of a line for a moment makes it straight, and a hand is never quite still. It can still be moved then. A device that was stuck hands the movements over late, so wait for them: two pictures more. */
  function hold() { clearTimeout(now.timer); const mine = now.timer = setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(rested)), 600), rested = () => { const s = now; if (s?.timer !== mine || s.kind !== 'draw' || s.line || s.raw.length < 5) return; const a = s.raw[0], b = s.raw.at(-1); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 25) return; s.line = true; s.raw = straight(a, b); soon(); }; }
  function follow(e) {
    const s = now, list = e.getCoalescedEvents?.() || [];
    if (s.kind === 'erase') { for (const x of list.length ? list : [e]) erase(spot(x, s.rect)); s.x = e.clientX; s.y = e.clientY; return soon(); }
    const at = spot(e, s.rect);
    if (s.line || s.shift || e.shiftKey) { s.line = true; s.raw = straight(s.raw[0], at); }
    else { for (const x of list.length ? list : [e]) s.raw.push(spot(x, s.rect)); s.ahead = s.by === 'pen' ? (e.getPredictedEvents?.() || []).slice(0, 2).map(x => spot(x, s.rect)) : []; }
    if (Math.hypot(e.clientX - s.still[0], e.clientY - s.still[1]) > (s.by === 'mouse' ? 4 : 6)) { s.still = [e.clientX, e.clientY]; if (!s.line) hold(); }
    soon();
  }
  function erase(at) {
    const { sheet, r } = now, from = now.at; now.at = at;
    for (const it of [...sheet.items]) {
      if (it.k === 'text') {
        const b = sheet.els.get(it).getBoundingClientRect(), z = 1000 / now.rect.width, box = [b.left - now.rect.left, b.top - now.rect.top, b.right - now.rect.left, b.bottom - now.rect.top].map(v => v * z), steps = Math.ceil(Math.hypot(at[0] - from[0], at[1] - from[1]) / r * 2) || 1;
        for (let k = 0; k <= steps; k++) { const x = from[0] + (at[0] - from[0]) * k / steps, y = from[1] + (at[1] - from[1]) * k / steps; if (Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3])) < r) { drop(sheet, it); break; } }
        continue;
      }
      if (!touches(it, from, at, r)) continue;
      drop(sheet, it); if (set.eraser === 'part') rub(it, from, at, r + it.s / 2).forEach(pts => { const piece = { ...it, pts, i: newName() }; sheet.items.push(piece); put(sheet, piece); });
    }
  }
  function finish(keepIt = true) {
    const s = now; now = null; if (!s) return; clearTimeout(s.timer);
    if (s.kind === 'erase') {
      const after = new Set(s.sheet.items), gone = [...s.before].filter(x => !after.has(x)), come = s.sheet.items.filter(x => !s.before.has(x));
      if (!keepIt) { come.forEach(it => drop(s.sheet, it)); gone.forEach(it => put(s.sheet, it)); s.sheet.items = [...s.before]; }          // a second finger came: they wanted to zoom, not to rub out
      else if (gone.length) { done.push({ sheet: s.sheet, gone, come }); undone.length = 0; note(s.sheet, gone, come); paintSteps(); }
    } else if (keepIt && s.raw.length) change(s.sheet, [], [{ k: s.k, c: s.c, s: s.s, pts: s.line ? s.raw : simplify(smooth(s.raw, s.steady)) }]);
    if (s.sheet.stale) { s.sheet.stale = false; read(s.sheet); }
    soon();
  }

  /* ---------- pointers ---------- */
  const fingers = new Map(); let grab = null, penAt = -1e9, held = false, tap = null, lastTap = null;       // fingers: those that move the page. grab: how it was when the last of them came or went
  const centre = () => { const p = [...fingers.values()], a = scroll.getBoundingClientRect(); return { x: p.reduce((s, q) => s + q.x, 0) / p.length - a.left, y: p.reduce((s, q) => s + q.y, 0) / p.length - a.top, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  function regrip() { if (fingers.size) { stop(); grab = { from: { ...see() }, at: centre(), track: [] }; } else grab = null; }
  function letGo(id, swipe) { if (!fingers.delete(id)) return; const g = grab; if (moving) settle(); regrip(); if (swipe && !fingers.size && g?.track.length > 1) coast(g.track); scroll.classList.remove('grabbed'); }
  /** The page runs on for a moment after a swipe. */
  function coast(track) {
    const b = track.at(-1), a = track.find(p => b.t - p.t < 90) || b, ms = b.t - a.t; if (ms < 8 || performance.now() - b.t > 60 || reduced()) return;
    let vx = (a.x - b.x) / ms, vy = (a.y - b.y) / ms, t0 = performance.now(), x = scroll.scrollLeft, y = scroll.scrollTop; if (Math.hypot(vx, vy) < 0.15) return;
    const go = t => { if (Math.abs(scroll.scrollTop - y) + Math.abs(scroll.scrollLeft - x) > 3) return; const dt = Math.min(40, t - t0); t0 = t; x += vx * dt; y += vy * dt; scroll.scrollLeft = x; scroll.scrollTop = y; const slow = 0.9975 ** dt; vx *= slow; vy *= slow; if (Math.hypot(vx, vy) > 0.02) run = requestAnimationFrame(go); }; run = requestAnimationFrame(go);
  }
  const penHere = () => { if (!set.pens) { set.pens = true; set.finger = false; save(); toast('Your pen writes. Your fingers move and zoom the page.'); } penAt = performance.now(); };
  const writes = () => tool !== 'move' && tool !== 'text' && !held;

  function press1(e) {
    if (typing && typing.el.contains(e.target)) return;                                                     // moving the cursor in a text
    const kind = e.pointerType; stop();
    if (kind === 'pen') {
      penHere(); fingers.clear(); if (moving) settle(); grab = null; tap = null; if (now) finish(now.by === 'pen');
      if (tool === 'move') choose(last);
      if (tool !== 'text') { e.preventDefault(); catchIt(e); endTyping(); start(e, e.buttons & 34 || e.button === 5 ? 'eraser' : tool); return; }
    } else if (kind === 'touch') {
      if (now?.by === 'pen' || performance.now() - penAt < 500 || (set.pens && Math.max(e.width, e.height) > 60)) return;       // a hand that rests on the glass
      if (now?.by === 'touch') { if (performance.now() - now.since > 350 && (now.kind === 'erase' || now.raw.length > 12)) return; const first = now; finish(false); fingers.set(first.id, { x: first.x, y: first.y, x0: first.x, y0: first.y }); }       // a second finger: they want to zoom
      else if (!fingers.size && writes() && (!set.pens || set.finger)) { catchIt(e); endTyping(); if (start(e, tool)) { tap = { n: 1, at: e.timeStamp, x: e.clientX, y: e.clientY, far: false }; return; } }
      if (tap && e.timeStamp - tap.at < 250) tap.n = Math.max(tap.n, fingers.size + 1); else tap = { n: 1, at: e.timeStamp, x: e.clientX, y: e.clientY, far: false };
    } else {
      if (e.button === 2) return;
      if (e.button === 0 && writes()) { e.preventDefault(); endTyping(); scroll.focus({ preventScroll: true }); catchIt(e); if (start(e, tool)) return; }
      if (e.button === 0 && tool === 'text' && !held) return lift(e);
      if (e.button === 1) e.preventDefault(); scroll.classList.add('grabbed');
    }
    if (tool === 'text' && lift(e)) return;
    if (tool !== 'text') catchIt(e); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); regrip();
  }
  const catchIt = e => { try { scroll.setPointerCapture(e.pointerId); } catch { /* it has gone already */ } };
  function move1(e) {
    if (now?.id === e.pointerId) { if (now.by === 'pen') penAt = performance.now(); else if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap.far = true; now.kind === 'draw' && (now.x = e.clientX, now.y = e.clientY); return follow(e); }
    if (carry?.id === e.pointerId) return drag(e);
    if (e.pointerType === 'pen' && !e.buttons) { penAt = performance.now(); hover = { x: e.clientX, y: e.clientY }; return soon(); }
    const f = fingers.get(e.pointerId); if (!f || !grab) return; f.x = e.clientX; f.y = e.clientY;
    if (tap && Math.hypot(f.x - f.x0, f.y - f.y0) > 9 && fingers.size === 1) tap.far = true;                     // from where this finger came down: of two, one always lifts first
    const c = centre(); if (fingers.size > 1) { if (tap && (Math.abs(c.d - grab.at.d) > 12 || Math.hypot(c.x - grab.at.x, c.y - grab.at.y) > 12)) tap.far = true; return zoom(about(c.x, c.y, grab.from.w * c.d / (grab.at.d || 1), grab.from, grab.at.x, grab.at.y)); }
    if (tap && !tap.far && e.pointerType === 'touch') return;                                                  // a finger is never quite still
    scroll.scrollLeft = grab.from.x - (c.x - grab.at.x); scroll.scrollTop = grab.from.y - (c.y - grab.at.y); grab.track.push({ x: c.x, y: c.y, t: performance.now() }); if (grab.track.length > 12) grab.track.shift();
  }
  function up1(e) {
    if (carry?.id === e.pointerId) return land(e);
    if (now?.id === e.pointerId) { if (now.by === 'pen') penAt = performance.now(); if (e.type === 'pointercancel') finish(now.by === 'pen'); else { if (now.kind === 'draw' && !now.line) now.raw.push([...spot(e, now.rect).slice(0, 2), now.raw.at(-1)[2]]); finish(); } tap = null; return; }
    const quick = tap && !tap.far && e.timeStamp - tap.at < 280, before = fingers.size; letGo(e.pointerId, e.pointerType === 'touch');
    if (e.type === 'pointercancel' || !before || fingers.size) return; const t = tap; tap = null; if (!quick || e.pointerType !== 'touch') return;
    if (t.n === 2) { if (undo()) toast('Undone. Tap with three fingers to redo.'); lastTap = null; return; } if (t.n === 3) { redo(); return; }
    if (tool !== 'move') return;
    if (lastTap && e.timeStamp - lastTap.at < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap = null; const a = scroll.getBoundingClientRect(); zoomTo(e.clientX - a.left, e.clientY - a.top, w > fit * 1.3 ? fit : fit * 2.2); } else lastTap = { at: e.timeStamp, x: e.clientX, y: e.clientY };
  }
  scroll.addEventListener('pointerdown', press1); scroll.addEventListener('pointermove', move1); for (const end of ['pointerup', 'pointercancel']) scroll.addEventListener(end, up1);
  scroll.addEventListener('pointerleave', () => { if (hover) { hover = null; soon(); } });
  // iPadOS turns handwriting into text and shows a magnifier unless its touch events are taken. While typing it may do so
  for (const type of ['touchstart', 'touchmove']) scroll.addEventListener(type, e => { if (e.cancelable && tool !== 'text' && !typing) e.preventDefault(); }, { passive: false });
  for (const type of ['contextmenu', 'dragstart', 'selectstart']) scroll.addEventListener(type, e => { if (!typing) e.preventDefault(); });
  scroll.addEventListener('dblclick', e => { if (tool !== 'move' || touch()) return; const a = scroll.getBoundingClientRect(); zoomTo(e.clientX - a.left, e.clientY - a.top, w > fit * 1.3 ? fit : fit * 2.2); });
  scroll.addEventListener('wheel', e => { if (now) return e.preventDefault(); stop(); if (!e.ctrlKey && !e.metaKey) return void settle(); e.preventDefault(); const a = scroll.getBoundingClientRect(); zoom(about(e.clientX - a.left, e.clientY - a.top, see().w * Math.exp(-clamp(e.deltaY, -24, 24) * 0.011))); clearTimeout(settling); settling = setTimeout(settle, 160); }, { passive: false });
  let pinch = null; for (const type of ['gesturestart', 'gesturechange', 'gestureend']) scroll.addEventListener(type, e => { e.preventDefault(); if (fingers.size || now) return; const a = scroll.getBoundingClientRect(); if (type === 'gesturestart') pinch = { from: { ...see() }, x: e.clientX - a.left, y: e.clientY - a.top }; else if (pinch) { zoom(about(pinch.x, pinch.y, pinch.from.w * e.scale, pinch.from)); if (type === 'gestureend') { pinch = null; settle(); } } });       // the touchpad of a Mac in Safari
  scroll.addEventListener('scroll', () => { if (typing && !fingers.size && performance.now() < minding) requestAnimationFrame(() => { if (typing && !fingers.size) inSight(); }); if (now) { now.rect = now.sheet.el.getBoundingClientRect(); soon(); } current(); if (!moving) left(); }, { passive: true });

  /* ---------- typing ---------- */
  let typing = null, carry = null;                                                   // typing: { sheet, item, el } the text with the cursor in it. carry: a text that is being moved
  function lift(e) { const el = e.target.closest?.('.typed-text'); if (!el || el === typing?.el) return false; const sheet = sheets.find(s => s.typed.contains(el)); carry = { id: e.pointerId, el, sheet, item: el.item, x: e.clientX, y: e.clientY, far: false }; return true; }
  function drag(e) { const c = carry, dx = e.clientX - c.x, dy = e.clientY - c.y; if (!c.far && Math.hypot(dx, dy) < 6) return; if (!c.far) { c.far = true; catchIt(e); } c.el.style.translate = `${dx}px ${dy}px`; }
  function land(e) { const c = carry; carry = null; if (!c.far || e.type === 'pointercancel') { c.el.style.translate = ''; return; } const z = 1000 / w; change(c.sheet, [c.item], [{ ...c.item, x: Math.round(clamp(c.item.x + (e.clientX - c.x) * z, 0, 970)), y: Math.round(clamp(c.item.y + (e.clientY - c.y) * z, 0, c.sheet.tall - 20)) }]); land.at = performance.now(); }
  let ended = false, from = null; scroll.addEventListener('pointerdown', e => { ended = !!typing && !typing.el.contains(e.target); from = [e.clientX, e.clientY]; }, true); scroll.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 9) from = null; }, true);          // the text loses the focus before the click comes
  scroll.addEventListener('click', e => {
    if (!from) { ended = false; return; }                                             // the paper was moved. Safari still calls that a click when it was short
    if (ended) { ended = false; return endTyping(); }
    if (tool !== 'text' || held || performance.now() - (land.at || -1e9) < 80 || typing?.el.contains(e.target)) return;
    if (typing) return endTyping(); const old = e.target.closest('.typed-text'); if (old) return type(sheets.find(s => s.typed.contains(old)), old.item);
    const sheet = under(e); if (!sheet) return; const [x, y] = spot(e, sheet.el.getBoundingClientRect()), s = size('text'); type(sheet, null, { k: 'text', c: color('text'), s, x: Math.round(Math.min(x, 940)), y: Math.round(Math.max(0, y - s * 0.8)), text: '' });
  });
  function type(sheet, old, item = { ...old }) {
    stop(); settle(); if (old) sheet.els.get(old).hidden = true;
    const el = h('div.typed-text.open', { contenteditable: 'plaintext-only', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your text', dir: 'auto', spellcheck: 'false', style: `--x:${item.x};--y:${item.y / sheet.tall * 100}%;--s:${item.s};color:${COLORS.text[item.c]}` }, item.text);
    if (el.contentEditable !== 'plaintext-only') { el.contentEditable = 'true'; el.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }); }
    sheet.typed.append(el); typing = { sheet, old, item, el, start: item.text };          // start: the words when it was opened. Another tab may change them meanwhile
    el.focus({ preventScroll: true }); getSelection().selectAllChildren(el); getSelection().collapseToEnd();
    el.addEventListener('blur', () => endTyping()); el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); endTyping(); scroll.focus({ preventScroll: true }); } });
    const small = 15 / (item.s * w / 1000); if (touch() && small > 1.05) { const a = scroll.getBoundingClientRect(), b = el.getBoundingClientRect(); zoomTo(b.left - a.left, b.top - a.top, w * small); }       // large enough to read while the keyboard is up
    mind(1600); for (const ms of [420, 800, 1300]) setTimeout(() => { if (typing?.el === el) inSight(ms === 420 && !touch()); }, ms); el.addEventListener('input', () => { mind(500); inSight(); });
  }
  const written = el => el.innerText.replace(/\u00a0/g, ' ').replace(/\s+$/, '');
  function endTyping() {
    const t = typing; if (!t) return; typing = null; let text = written(t.el); if (t.old && t.old.text !== t.start) text = text === t.start ? t.old.text : merged(t.start, text, t.old.text); t.el.remove(); const was = t.old && t.sheet.els.get(t.old); if (was) was.hidden = false;          // it may have been taken away in another tab
    if (t.old ? text === t.old.text : !text) return; change(t.sheet, t.old ? [t.old] : [], text ? [{ ...t.item, text }] : []);
  }

  /* ---------- the bar ---------- */
  const named = (cls, label, ic, onclick, props = {}) => h('button.icon-btn' + cls, { 'aria-label': label, title: label, onclick, ...props }, icon(ic));
  const tools = segmented({ label: 'Tool', value: tool, options: TOOLS.map(([value, name, ic, key]) => ({ value, name: `${name} (${key})`, label: icon(ic, 21) })), onchange: v => choose(v) });
  tools.addEventListener('click', e => { const b = e.target.closest('button'); if (b && tools.was === b.dataset.value) options(!opts.classList.contains('open')); }); tools.addEventListener('pointerdown', () => { tools.was = tool; }, true);
  const opts = h('div.desk-opts'), dotBtn = named('.dot-btn', 'Colour and thickness', 'x', () => options(!opts.classList.contains('open')), { 'aria-expanded': 'false' }), undoBtn = named('', `Undo (${CTRL} Z)`, 'undo', () => undo()), redoBtn = named('', `Redo (${CTRL} ${CTRL === 'Ctrl' ? 'Y' : '⇧ Z'})`, 'redo', () => redo());
  const paintSteps = () => { undoBtn.disabled = !done.length; redoBtn.disabled = !undone.length; };
  const optsBack = backCloses(), answersBack = backCloses();             // Back on Android closes what is open, not the whole paper
  function options(on) { on ? optsBack.on(() => options(false)) : optsBack.off(); if (!on && opts.classList.contains('open') && opts.contains(document.activeElement)) dotBtn.focus({ preventScroll: true }); if (on) $('#toast').classList.remove('on'); opts.classList.toggle('open', on); dotBtn.setAttribute('aria-expanded', String(on)); }
  function choose(t) { if (t === tool) return; endTyping(); tool = t; if (t !== 'move') last = t; tools.set(t); paintOpts(); cursor(); }
  const radio = (label, list, value, pick, draw) => h('div.dots-row', { role: 'radiogroup', 'aria-label': label }, list.map(([v, name]) => h('button.dot', { role: 'radio', 'aria-checked': String(v === value), 'aria-label': name, title: name, onclick: e => { $$('.dot', e.currentTarget.parentNode).forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); pick(v); save(); cursor(); paintDot(); } }, draw(v))));
  const blob = (c, d) => h('span.blob', { style: `background:${c};width:${d}px;height:${d}px` }), paintDot = () => { const t = tool === 'move' ? last : tool; dotBtn.replaceChildren(t === 'eraser' ? h('span.blob.ring', { style: `width:${10 + (set.size.eraser ?? 1) * 5}px;height:${10 + (set.size.eraser ?? 1) * 5}px` }) : blob(COLORS[t][color(t)], 12 + (set.size[t] ?? 1) * 4)); };
  function paintOpts() {
    const t = tool; scroll.dataset.tool = t; wet.classList.toggle('marker', t === 'marker'); dotBtn.disabled = t === 'move'; opts.inert = t === 'move'; paintDot(); if (t === 'move') { options(false); if (opts.childElementCount) return; } const k = t === 'move' ? last : t;
    fill(opts, COLORS[k] ? radio('Colour', Object.keys(COLORS[k]).map(c => [c, c[0].toUpperCase() + c.slice(1)]), color(k), v => { set.color[k] = v; restyle(); }, c => blob(COLORS[k][c], 20)) : segmented({ label: 'The eraser takes', value: set.eraser, options: [{ value: 'whole', label: 'Whole lines' }, { value: 'part', label: 'A part' }], onchange: v => { set.eraser = v; save(); } }),
      radio(k === 'text' ? 'Size' : 'Thickness', SIZES[k].map((_, i) => [i, k === 'text' ? ['Small', 'Medium', 'Large'][i] : NAMES[i]]), set.size[k] ?? 1, v => { set.size[k] = v; restyle(); }, i => (k === 'text' ? h('b', { style: `font-size:${13 + i * 4}px` }, 'A') : k === 'eraser' ? h('span.blob.ring', { style: `width:${10 + i * 5}px;height:${10 + i * 5}px` }) : h('span.blob.ink', { style: k === 'marker' ? `width:22px;height:${5 + i * 5}px;border-radius:3px` : `width:${4 + i * 4}px;height:${4 + i * 4}px` }))));
    if (opts.isConnected) enter(opts.firstChild, { x: 6 }), enter(opts.lastChild, { x: 6 });
  }
  /** A text that is open takes the new colour and size at once. */
  const restyle = () => { if (!typing) return; Object.assign(typing.item, { c: color('text'), s: size('text') }); typing.el.style.setProperty('--s', typing.item.s); typing.el.style.color = COLORS.text[typing.item.c]; if (typing.old && (typing.old.c !== typing.item.c || typing.old.s !== typing.item.s)) { const t = typing, item = { ...t.item, text: t.old.text }, was = t.sheet.els.get(t.old); if (!was) return; was.hidden = false; change(t.sheet, [t.old], [item]); t.old = item; t.sheet.els.get(item).hidden = true; } };
  function cursor() {
    if (tool === 'move' || held) return void (scroll.style.cursor = ''); if (tool === 'text') return void (scroll.style.cursor = 'text'); const eraser = tool === 'eraser', d = eraser ? size() : clamp(size() * w / 1000, 5, 60), r = d / 2, a = Math.ceil(d) + 4;
    scroll.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${a}" height="${a}"><circle cx="${a / 2}" cy="${a / 2}" r="${r}" fill="${eraser ? '#fff' : COLORS[tool][color()]}" fill-opacity="${eraser ? 0.6 : 0.85}" stroke="${eraser ? '#5b6270' : '#fff'}" stroke-width="1"/></svg>`)}") ${a / 2} ${a / 2}, crosshair`;
  }

  /* ---------- the answers to the page on the screen, beside the paper ---------- */
  const answers = h('aside.desk-answers', { 'aria-label': 'Answers', inert: true }), any = paper.pages.some(p => p.items?.length), answersOpen = () => inner.classList.contains('answers-open');
  const answersBtn = h('button.btn.ghost.small.answers-btn', { 'aria-expanded': 'false', onclick: () => showAnswers(!answersOpen()) }, icon('check', 18), h('span', 'Answers'));
  function showAnswers(on) { on ? answersBack.on(() => showAnswers(false)) : answersBack.off(); if (on) { if (!roomy()) closeAI(); paintAnswers(); } inner.classList.toggle('answers-open', on); answers.inert = !on; answersBtn.setAttribute('aria-expanded', String(on)); if (!on && answers.contains(document.activeElement)) answersBtn.focus({ preventScroll: true }); }
  function paintAnswers(again) {
    const list = asked(paper.pages[shown]), body = h('div.answers-body', list.length ? [h('p.muted', 'Write your own answer first. Then open one to compare.'), list.map(card)] : h('p.muted', 'No question belongs to this page. Look at the page before or after it.'));
    fill(answers, h('div.answers-head', h('h2', `Page ${shown + 1}`), h('button.icon-btn', { 'aria-label': 'Close the answers', onclick: () => showAnswers(false) }, icon('x'))), body); if (again) enter(body, { y: 8 });
  }
  function card({ q, n }) {
    const topic = topicOf.get(q.topic), self = h('div.row.selfmark', h('span', 'How did you do?'), [['Missed it', 0], ['Got it', 1]].map(([label, ok]) => h('button.btn.ghost.small', { onclick: () => { record(q, !!ok); grow(el, () => self.replaceChildren(h('span.muted', ok ? 'Counted as right.' : 'Added to your mistakes. Find them under Practice.'))); } }, label)));
    const mark = ai.on && ai.vision && q.type === 'short' ? h('button.link', { onclick: async e => { const b = e.currentTarget; b.disabled = true; try { const g = await gradeAnswer({ q: plain(q.q), model: plain(q.model), points: q.points.map(plain), marks: q.marks, answer: `My handwritten answer is on this page of the paper, at this question${n ? `, ${n}` : ''}.`, images: [await flat(sheets[shown], 1400, 0.8)] }); grow(el, () => self.replaceChildren(h('div.grade', h('b.grade-score', `${g.score} of ${g.max}`), g.tip ? h('p', g.tip) : null))); record(q, g.score / g.max >= 0.75); } catch (x) { b.disabled = false; toast(x.message); } } }, icon('spark', 16), 'Mark my writing') : null;
    const el = disclosure(h('span.answer-q', n ? h('b', n) : null, h('span.clip2', { dir: rtl(q.q) }, plain(q.q))), h('div.answer-in', solution(q), q.why ? h('p.muted', { html: q.why, dir: rtl(q.why) }) : null, self,
      h('div.row.help', topic ? h('a.link', { href: '#/learn/' + topic.id }, icon('learn', 16), topic.title) : null, ai.on ? h('button.link', { onclick: () => askAbout('Explain why this is the answer, simply.', `Question: ${plain(q.q)}\nCorrect answer: ${solution(q).innerText || solution(q).textContent}`, 'this question') }, icon('spark', 16), 'Explain this') : null, mark)), { cls: 'answer-card' });
    return el;
  }

  /* ---------- a picture and a PDF of what is written ---------- */
  async function flat(sheet, wide, quality, clean) {
    const img = new Image(); img.src = picture(sheet.page); await img.decode(); const [pw, ph] = sheet.page.size, c = h('canvas'), g = c.getContext('2d'); c.width = Math.min(wide, Math.max(pw, 1200)); c.height = Math.round(c.width * ph / pw);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); g.scale(c.width / 1000, c.width / 1000);
    if (!clean) {
      g.globalCompositeOperation = 'multiply'; g.lineCap = g.lineJoin = 'round'; for (const it of sheet.items) if (it.k === 'marker') { const { d, wide } = shape(it); g.lineWidth = wide; g.strokeStyle = COLORS.marker[it.c]; g.stroke(new Path2D(d)); }
      g.globalCompositeOperation = 'source-over'; for (const it of sheet.items) if (it.k === 'pen') { g.fillStyle = COLORS.pen[it.c]; g.fill(new Path2D(shape(it).d)); }
      for (const it of sheet.items) if (it.k === 'text') { const el = sheet.els.get(it), page = sheet.el.getBoundingClientRect(), z = 1000 / page.width; g.fillStyle = COLORS.text[it.c]; g.font = `${it.s}px ${getComputedStyle(el).fontFamily}`; g.textBaseline = 'middle'; g.direction = getComputedStyle(el).direction; g.textAlign = 'left'; for (const [text, r] of rowsOf(el)) g.fillText(text, (r.left - page.left) * z, ((r.top + r.bottom) / 2 - page.top) * z); }
    }
    return c.toDataURL('image/jpeg', quality);
  }
  /** The lines of a text exactly as the browser broke them. */
  function rowsOf(el) { const rows = [], range = document.createRange(), walk = document.createTreeWalker(el, 4); for (let t; (t = walk.nextNode());) for (let i = 0; i < t.length; i++) { range.setStart(t, i); range.setEnd(t, i + 1); const boxes = [...range.getClientRects()], r = boxes.findLast(b => b.width) || boxes.at(-1) || { height: 0 }, row = rows.at(-1);      /* Safari also counts the end of the line before */ if (t.data[i] === '\n' || !r.height) continue; if (row && Math.abs(row[1].top - r.top) < r.height / 2) { row[0] += t.data[i]; row[1] = { left: Math.min(row[1].left, r.left), top: row[1].top, bottom: row[1].bottom }; } else rows.push([t.data[i], { left: r.left, top: r.top, bottom: r.bottom }]); } return rows; }
  async function savePdf(clean) {
    endTyping(); settle(); const state = h('p', { role: 'status' }, 'Page 1'), buttons = h('div.row.end', h('button.btn.ghost', { onclick: () => made.close() }, 'Cancel')), made = dialog('Save as PDF', h('div.confirm', h('h2', 'Making your PDF'), state, buttons)); let stopped = false; made.addEventListener('close', () => { stopped = true; });
    try {
      const pages = []; for (const s of sheets) { if (stopped) return; state.textContent = `Page ${s.i + 1} of ${n}`; const url = await flat(s, 1600, 0.86, clean), raw = atob(url.slice(url.indexOf(',') + 1)), jpeg = Uint8Array.from(raw, c => c.charCodeAt(0)), wide = Math.min(1600, Math.max(s.page.size[0], 1200)); pages.push({ jpeg, w: wide, h: Math.round(wide * s.page.size[1] / s.page.size[0]) }); await wait(0); }
      const name = `${course.code} ${paper.title}${clean ? '' : ' with my writing'}.pdf`.replace(/[\\/:*?"<>|]+/g, '-'), file = new File(pdf(pages), name, { type: 'application/pdf' }), url = URL.createObjectURL(file); setTimeout(() => URL.revokeObjectURL(url), 600e3);
      const shares = touch() && navigator.canShare?.({ files: [file] });
      grow($('.confirm', made), () => { $('h2', made).textContent = 'Your PDF is ready'; state.textContent = `${plural(n, 'page')}, ${(file.size / 1e6).toFixed(1)} MB.`; fill(buttons, h('button.btn.ghost', { onclick: () => made.close() }, 'Close'), shares ? h('button.btn', { onclick: () => navigator.share({ files: [file] }).then(() => made.close()).catch(() => {}) }, 'Save or send') : h('a.btn', { href: url, download: name, onclick: () => setTimeout(() => made.close(), 300) }, 'Save')); }); $('.btn:not(.ghost)', buttons).focus();
    } catch { made.close(); toast('The PDF could not be made. Check your connection and try again.'); }
  }

  /* ---------- put together ---------- */
  const pageNo = h('span'), pageBtn = h('button.page-btn', pageNo, icon('chev', 15)), pages = menuButton(pageBtn, () => sheets.map((s, i) => { const list = asked(s.page).map(x => x.n).filter(Boolean); return { label: `Page ${i + 1}`, hint: [list.length ? (list.length > 1 ? `${list[0]} to ${list.at(-1)}` : list[0]) : '', s.items.length ? 'you wrote here' : ''].filter(Boolean).join(', '), on: i === shown, run: () => toPage(i) }; }), '', 560);
  const more = menuButton(named('', 'More', 'dots'), () => [...(ai.mode !== 'off' && !aiBtn.offsetWidth ? [{ label: 'Ask AI', hint: 'It knows which page you are on', icon: 'spark', run: () => aiBtn.click() }] : []), { label: 'Zoom in', hint: touch() ? 'Or with two fingers' : `Or ${CTRL} and the wheel`, icon: 'plus', run: () => middle(w * 1.4) }, { label: 'Zoom out', icon: 'minus', run: () => middle(w / 1.4) }, { label: 'Fit the width', icon: 'fit', run: () => middle(fit) },
    ...(navigator.maxTouchPoints ? [{ label: set.pens && !set.finger ? 'Write with a finger too' : set.pens ? 'Fingers only move the page' : 'I have a pen', hint: set.pens ? 'Your pen always writes' : 'Fingers then only move the page', icon: 'hand', run: () => { if (set.pens) set.finger = !set.finger; else { set.pens = true; choose(last); } save(); } }] : []),
    { label: 'Save as PDF', hint: 'The paper with your writing', icon: 'print', run: () => savePdf() }, { label: 'Save the empty paper', hint: 'A PDF to print', icon: 'papers', run: () => savePdf(true) },
    { label: 'Clear this page', icon: 'trash', run: () => { const s = sheets[shown]; if (!s.items.length) return toast('Nothing is written on this page.'); change(s, [...s.items], []); toast('Page cleared. Undo brings it back.'); } }, { label: 'Clear the whole paper', icon: 'trash', run: async () => { if (!await confirmBox('Clear the whole paper?', `Everything you wrote on its ${plural(n, 'page')} is deleted from this browser.`, 'Clear it')) return; sheets.forEach(s => { if (s.items.length) change(s, [...s.items], []); }); toast('The paper is empty again.'); } }], '', 640);
  const aiBtn = h('button.icon-btn.desk-ai', { 'data-ai-toggle': '', 'aria-expanded': 'false', 'aria-controls': 'ai', 'aria-label': 'Ask AI', title: 'Ask AI', hidden: ai.mode === 'off', onclick: () => { if (!roomy() || answersOpen()) showAnswers(false); toggleAI(); } }, icon('spark'));
  const aiFlip = () => { aiBtn.hidden = ai.mode === 'off'; };
  const inner = h('div.desk-in', h('div.desk-left', h('a.icon-btn', { href: '#/papers/originals', 'aria-label': 'All papers', title: 'All papers' }, icon('back')), h('b.clip', { dir: rtl(paper.title) }, paper.title), pages), h('div.desk-tools', tools, h('div.opts-spot', dotBtn, opts), h('div.steps-btns', undoBtn, redoBtn)), h('div.desk-right', any ? answersBtn : null, more, aiBtn), h('div.desk-paper', scroll, wet), answers);
  const el = h('section.desk', { 'aria-label': paper.title }, inner), behind = [$('#top'), $('#main'), $('#tabbar'), $('.ask-btn'), $('.pad-btn')].filter(Boolean);
  $('.desk-tools', inner).addEventListener('mousedown', e => { if (typing) e.preventDefault(); });           // the cursor stays in the text while its colour changes
  inner.addEventListener('pointerdown', e => { if (opts.classList.contains('open') && !e.target.closest('.opts-spot, .desk-tools .segmented')) options(false); }, true);

  const down1 = e => {
    if (over || $('dialog[open]') || e.target.closest?.('.ai, input, textarea, [contenteditable]')) return; const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (key === 'y') { e.preventDefault(); redo(); } return; }
    if (e.altKey || e.target.closest?.('.menu, [role=menu]')) return; const t = TOOLS.find(t => t[3].toLowerCase() === key);
    if (t) { e.preventDefault(); choose(t[0]); } else if (key === '+' || key === '=') middle(w * 1.25); else if (key === '-') middle(w / 1.25); else if (key === '0') middle(fit); else if (key === 'escape') { if (opts.classList.contains('open')) options(false); else if (answersOpen()) showAnswers(false); }
    else if (key === ' ' && !e.target.closest?.('button, a')) { e.preventDefault(); if (!held) { held = true; scroll.classList.add('held'); cursor(); } }
  };
  const up2 = e => { if (e.key === ' ' && held) { held = false; scroll.classList.remove('held'); cursor(); } }, away = () => { if (document.hidden) { endTyping(); if (now) finish(); if (!closed) flush(); } };
  document.addEventListener('keydown', down1); document.addEventListener('keyup', up2); document.addEventListener('visibilitychange', away); const closing = () => { endTyping(); if (now) finish(); closed = true; for (const s of sheets) { clearTimeout(s.timer); s.timer = 0; } }, again = () => { if (!closed) return; closed = false; for (const s of sheets) if (s.changes?.length) write(s); else read(s, journal()); };        // again: Back brought the same page back
  onClose(closing); addEventListener('pageshow', again);
  let sizing = 0, outer = ''; const sized = new ResizeObserver(() => { sizing ||= requestAnimationFrame(() => { sizing = 0; if (!across()) return; const size = scroll.offsetWidth + ' ' + scroll.offsetHeight; if (size === outer) return fitWet(); outer = size; refit(); }); });        // the same size with less room in it: only a scroll bar came or went

  closePad();                                                     // the paper itself is what is written on here
  root.append(h('h1', paper.title)); document.body.append(el); behind.forEach(x => { x.inert = true; }); paintOpts(); paintSteps(); options(false); refit(); sized.observe(scroll); enter(inner, { y: 8 });
  sheets.forEach(s => { s.ready = read(s, journal()); }); setupAI().then(aiFlip); requestAnimationFrame(() => { if (!over) scroll.focus({ preventScroll: true }); });
  if (!store.get('desk-seen')) { store.set('desk-seen', 1); setTimeout(() => { if (!over) toast(!touch() ? 'Write with the mouse or a pen. Press T to type.' : set.pens ? 'Your pen writes. Your fingers move and zoom the page.' : 'Choose the pen to write with a finger. Two fingers zoom.'); }, 500); }
  return { title: paper.title,
    context() { const list = asked(paper.pages[shown]); return `The student writes on the real paper "${paper.title}", page ${shown + 1} of ${n}.${list.length ? ` On this page:\n${list.map(({ q, n }) => `${n} ${plain(q.q)}\nCorrect answer: ${solution(q).textContent}`).join('\n\n')}` : ''}`; },
    leave() { over = true; optsBack.off(); answersBack.off(); endTyping(); if (now) finish(); stop(); settle(); left(); flush(); sized.disconnect(); others?.removeEventListener('message', heard); removeEventListener('storage', passed); document.removeEventListener('keydown', down1); document.removeEventListener('keyup', up2); document.removeEventListener('visibilitychange', away); removeEventListener('pagehide', closing, true); removeEventListener('pageshow', again); behind.forEach(x => { x.inert = false; }); el.remove(); } };
}
