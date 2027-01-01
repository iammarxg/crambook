// The progress on another device, without an account: everything a student did here in one file, and such a file put together with what is here. Nothing is overwritten, and an AI key is never in it.
// A file can come from anybody. So only what belongs there is taken out of it, and no text from it ever becomes HTML.
import { h, esc, plain, fill, icon, store, plural, touch, $ } from './util.js';
import { dialog } from './ui.js';
import { grow, enter } from './motion.js';
import { course, topicOf, questionOf, now, isSaved } from './data.js';
import { notes } from './kept.js';
import { settled, UNIT } from './notepad.js';
import { united, unitedList, merged } from './merge.js';
import { onePad } from './onepad.js';
import { withNames, applied } from './ink.js';
import { BLANK, answersOf } from './check.js';
import { ai, chatsNow } from './ai.js';

const LISTS = ['learned', 'answers', 'mistakes', 'cards', 'papers'], DAY = 864e5, MARK = 'progress of Crambook', TITLE = `${course.code} ${course.exam}`;
const padKeys = () => { try { const start = `${course.id}.pad.`; return Object.keys(localStorage).filter(k => k.startsWith(start)).map(k => k.slice(start.length)); } catch { return []; } };
/** The sheet of a note once more, unseen: how large its letters are on this device, how many rows each line of a text takes, and where the browser breaks a line. */
function sheetOf() {
  const box = h('div.pad-mirror.noted'), stage = h('div.noted-stage', { 'aria-hidden': 'true' }, box), look = getComputedStyle(box); document.body.append(stage);
  const show = (list, wide, size) => { box.style.width = wide + 'px'; box.style.setProperty('--letters', size + 'px'); box.replaceChildren(...list.map(t => h('div', { dir: 'auto' }, t || h('br')))); return [...box.children]; };
  return { size: parseFloat(look.fontSize), away: () => stage.remove(),
    rows(list, wide, size) { const all = show(list, wide, size), high = parseFloat(look.lineHeight); return { high, rows: all.map(el => Math.max(1, Math.round(el.getBoundingClientRect().height / high))), rtl: all.map(el => getComputedStyle(el).direction === 'rtl') }; },
    split(line, wide, size) {
      const [el] = show([line], wide, size), out = [''], range = document.createRange(); let at = 0, top = null;
      for (const c of line) { range.setStart(el.firstChild, at); range.setEnd(el.firstChild, at += c.length); const boxes = [...range.getClientRects()], r = boxes.findLast(b => b.width) || boxes.at(-1); if (r?.height && c.trim()) { if (top !== null && r.top > top + r.height / 2) out.push(''); top = r.top; } out[out.length - 1] += c; }
      return out;
    } };
}
const object = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), list = v => (Array.isArray(v) ? v : []);

/** All of it as it is on the screen now: also what the storage or the database had no room for, and what was written on a paper a moment before its tab was closed. */
async function gather() {
  const full = await settled(), pads = {}, drawn = new Map(await notes.drawn()), sheet = sheetOf(); sheet.away();
  for (const k of new Set([...padKeys(), ...[...store.spare.keys()].filter(k => k.startsWith('pad.')).map(k => k.slice(4)), ...Object.keys(full)])) { const e = object(store.get('pad.' + k, null)); pads[k] = { text: full[k] ?? e.text ?? '', wrap: e.wrap || 0, size: e.size || sheet.size }; }
  for (const c of store.get('desk-changes', [])) if (c?.key && Array.isArray(c.gone) && Array.isArray(c.come)) { const items = applied(withNames(drawn.get(c.key) || []), [c]); items.length ? drawn.set(c.key, items) : drawn.delete(c.key); }
  return { is: MARK, course: course.id, name: TITLE, at: Date.now(), saved: { ...now(), papers: store.get('papers', {}) }, chats: chatsNow().map(chat), pads, drawn: Object.fromEntries(drawn) };
}

/* ---------- a file that somebody opens ---------- */
/** A question that the AI wrote, without any tag in it. */
const tame = v => (typeof v === 'string' ? esc(plain(v)) : Array.isArray(v) ? v.map(tame) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tame(x)])) : v);
const only = (o, good) => Object.fromEntries(Object.entries(object(o)).filter(([k, v]) => k !== '__proto__' && good(v, k)));
const points = l => Array.isArray(l?.pts) && l.pts.length >= 3 && l.pts.every(v => Number.isFinite(v) && Math.abs(v) < 1e7), named = (x, name) => typeof x?.[name] === 'string' && x[name].length < 40;
const id = v => (typeof v === 'string' && v.length < 60) || (Number.isSafeInteger(v) && v > 0), said = m => typeof m?.content === 'string' && ['user', 'assistant'].includes(m.role);
/** One thing on a paper, with nothing in it that does not belong there. */
const known = v => list(v).filter(i => typeof i === 'string' && i.length < 40), thing = it => ({ ...Object.fromEntries(['k', 'c', 's', ...(it.k === 'text' ? ['x', 'y', 'text'] : ['pts'])].map(k => [k, it[k]])), ...(named(it, 'i') ? { i: it.i } : {}), ...(named(it, 'from') ? { from: it.from } : {}), ...Object.fromEntries(['was', 'also'].map(k => [k, known(it[k])]).filter(([, v]) => v.length)) });
const message = m => ({ ...Object.fromEntries(['role', 'content', 'selection', 'label'].filter(k => typeof m[k] === 'string').map(k => [k, m[k]])), ...(id(m.n) ? { n: m.n } : {}), ...(m.cut ? { cut: true } : {}) });
const chat = c => ({ id: c.id, title: String(c.title ?? ''), at: Number(c.at) || 1, items: c.items.filter(said).map(message) });
/* A question that the AI wrote stands whole in the list of mistakes. It is only taken when everything is there that this kind needs, or the page could not show it. */
const text = v => typeof v === 'string' && v.trim(), texts = (v, least) => Array.isArray(v) && v.length >= least && v.every(text), place = (v, list) => Number.isInteger(v) && v >= 0 && v < list.length;
const KINDS = {
  tf: q => typeof q.answer === 'boolean', mcq: q => texts(q.options, 2) && place(q.answer, q.options), multi: q => texts(q.options, 2) && Array.isArray(q.answer) && q.answer.length > 0 && q.answer.every(a => place(a, q.options)),
  fill: q => text(q.text) && q.text.split(BLANK).length > 1 && q.text.split(BLANK).every((x, i) => i % 2 === 0 || answersOf(x).every(text)), match: q => texts(q.choices, 1) && Array.isArray(q.rows) && q.rows.length > 0 && q.rows.every(r => texts(r, 2) && q.choices.includes(r[1])),
  calc: q => text(q.steps) && Array.isArray(q.parts) && q.parts.length > 0 && q.parts.every(p => text(p?.label) && Number.isFinite(p.answer)), short: q => text(q.model) && texts(q.points, 1)
};
const FIELDS = ['q', 'why', 'options', 'answer', 'text', 'code', 'capitals', 'rows', 'choices', 'parts', 'steps', 'model', 'points', 'marks'];
const whole = q => typeof q.type === 'string' && Object.hasOwn(KINDS, q.type) && text(q.id) && topicOf.has(q.topic) && text(q.q) && KINDS[q.type](q), question = q => ({ id: q.id, type: q.type, topic: q.topic, ...tame(Object.fromEntries(FIELDS.filter(k => q[k] !== undefined).map(k => [k, q[k]]))) });
/** What can be used of it, or the sentence that says why not. */
function open(text) {
  let f; try { f = JSON.parse(text); } catch { /* something else */ } if (f?.is !== MARK || !f.saved) return 'This is not a file with progress, or not all of it arrived. Save a new one on the other device.';
  if (f.course !== course.id) return `This file belongs to another course: ${String(f.name || f.course).slice(0, 60)}.`;
  const time = v => Number.isFinite(v) && v > 0 && v < Date.now() + DAY, count = v => Number.isSafeInteger(v) && v > 0 && v < 1e6, s = f.saved;
  const from = (v, least, most) => (Number.isFinite(v) && v >= least && v <= most ? v : 0);
  const written = it => (it?.k === 'text' ? typeof it.text === 'string' && Number.isFinite(it.x) && Number.isFinite(it.y) : ['pen', 'marker'].includes(it?.k) && points(it)) && typeof it.c === 'string' && Number.isFinite(it.s) && it.s > 0 && it.s < 1e3;
  const ink = Object.entries(object(f.drawn)).map(([k, all]) => [k, k.startsWith('note:') ? list(all).filter(l => named(l, 'n') && points(l) && typeof l.c === 'string') : withNames(list(all).filter(written).map(thing))]);
  return { at: time(f.at) ? f.at : 0, drawn: new Map(ink.filter(([k, all]) => all.length && !/^(copy|sitting):/.test(k))),
    saved: { learned: only(s.learned, time), answers: only(s.answers, v => typeof v?.ok === 'boolean' && count(v.n)), cards: only(s.cards, v => [0, 1, 2, 3].includes(v?.box) && time(v.at)), papers: only(s.papers, v => Number.isFinite(v?.total) && v.total > 0 && Number.isFinite(v.score) && time(v.at)),
      mistakes: only(Object.fromEntries(Object.entries(only(s.mistakes, (v, k) => questionOf.has(k) || object(v) === v)).map(([k, v]) => [k, questionOf.has(k) ? 1 : question(v)])), v => v === 1 || whole(v)) },
    chats: list(f.chats).filter(c => id(c?.id) && Array.isArray(c.items)).map(c => ({ ...chat(c), at: time(c.at) ? c.at : 1 })),
    pads: Object.fromEntries(Object.entries(only(f.pads, v => typeof v?.text === 'string')).map(([k, v]) => [k, { text: v.text, wrap: from(v.wrap, 100, 1e4), size: from(v.size, 12, 80) }])) };
}
const size = (n, one, many) => (n ? [plural(n, one, many)] : []);
/** "12 topics learned, 45 questions answered and 3 notes" */
function inside({ saved, pads, drawn, chats }) {
  const noted = new Set([...Object.keys(pads).filter(k => pads[k].text.trim()), ...[...drawn.keys()].filter(k => k.startsWith('note:')).map(k => k.slice(5))]), pages = [...drawn.keys()].filter(k => !k.startsWith('note:')).length;
  const all = [...size(Object.keys(saved.learned).filter(id => topicOf.has(id)).length, 'topic learned', 'topics learned'), ...size(Object.keys(saved.answers).length, 'question answered', 'questions answered'), ...size(noted.size, 'note'), ...size(pages, 'page of a paper you wrote on', 'pages of papers you wrote on'), ...size(chats.length, 'AI chat')];
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] || 'nothing yet';
}

/* ---------- putting both together ---------- */
/** A note: its words are in the storage and its lines in the database, and another tab may write in between. So the lines are only changed when they are still those that were read, and when one of the two has no room, the other one is not changed either. */
async function putNote(k, theirs, others, sheet) {
  const pad = () => { const e = object(store.get('pad.' + k, null)); return { text: '', wrap: 0, drawn: 0, ...e, size: e.size || sheet.size }; }, names = l => l.map(x => x.n).join(), shape = (p, l) => JSON.stringify(l.length ? [p.wrap, p.size, l.map(x => [x.n, x.pts])] : []);
  for (let tries = 0; tries < 6; tries++) {
    const mine = await notes.get('note:' + k) || [], was = pad(), one = onePad(was, theirs, mine, others, sheet, UNIT), same = shape(one, one.lines) === shape(was, mine);
    if (same && one.text === was.text) return true;
    const back = () => { const here = pad(); store.set('pad.' + k, here.text || was.text || was.drawn ? { ...was, text: merged(one.text, here.text, was.text), at: Date.now() } : null); };
    if (!store.set('pad.' + k, { ...was, text: one.text, wrap: one.lines.length ? one.wrap || 390 : 0, size: one.lines.length ? one.size : 0, drawn: one.lines.length, at: Date.now() })) { store.set('pad.' + k, was.text || was.drawn ? was : null); return false; }
    if (same) return true;
    let still = true; const r = await notes.alter('note:' + k, (now, waiting) => ((still = names(waiting || now) === names(mine)) ? one.lines : waiting || now));
    if (r.ok && still) return true; back();
    // only what came with the file goes again: another tab may have drawn something meanwhile
    if (!r.ok) { const own = new Map(mine.map(l => [l.n, l])), new1 = new Set(one.lines.map(l => l.n).filter(n => !own.has(n))); await notes.alter('note:' + k, (now, waiting) => (waiting || now).filter(l => !new1.has(l.n)).map(l => own.get(l.n) || l)); return false; }
  }
  return false;
}
/** Returns false when there was no room for all of it. */
async function put(f) {
  await settled(); let ok = true; const tell = k => dispatchEvent(new StorageEvent('storage', { key: `${course.id}.${k}`, newValue: '1' })), set = (k, v) => { if (!store.set(k, v)) ok = false; }, here = { ...now(), papers: store.get('papers', {}) };
  const sum = Object.fromEntries(LISTS.map(k => [k, united(k, here[k], f.saved[k])])); for (const k of Object.keys(sum.mistakes)) if (sum.answers[k]?.ok) delete sum.mistakes[k];          // what was answered right later, on either device, is no mistake any more
  for (const k of LISTS) if (store.set(k, sum[k])) isSaved(k); else ok = false;
  if (f.chats.length) set('chats', united('chats', chatsNow(), f.chats, store.get('chats-gone', [])));
  const pads = new Set([...Object.keys(f.pads), ...[...f.drawn.keys()].filter(k => k.startsWith('note:')).map(k => k.slice(5))]);
  const sheet = sheetOf(); try { for (const k of pads) if (!await putNote(k, { text: '', wrap: 0, size: 0, ...f.pads[k] }, f.drawn.get('note:' + k) || [], sheet)) ok = false; } finally { sheet.away(); }
  let channel = null; try { channel = new BroadcastChannel(course.id + '.papers'); } catch { /* old browser */ }
  for (const [k, theirs] of f.drawn) if (!k.startsWith('note:')) {
    const at = k.indexOf('/'), paper = k.slice(0, at), file = k.slice(at + 1), late = store.get('desk-changes', []).filter(c => c?.key === k), before = notes.owed.get(k) || [];
    const { ok: kept, items } = await notes.alter(k, now => unitedList(applied(unitedList(withNames(now), before), late), theirs));
    if (!kept) { ok = false; notes.owed.set(k, unitedList(before, theirs)); } else notes.owed.delete(k);
    if (kept && late.length) { const done = new Set(late.map(c => c.n)); store.set('desk-changes', store.get('desk-changes', []).filter(c => !done.has(c?.n))); }          // they are in the database now, and must not come a second time
    const inked = store.get('inked', {}); set('inked', { ...inked, [paper]: { ...inked[paper], [file]: items.length } }); channel?.postMessage({ key: k });
  }
  channel?.close(); for (const k of [...LISTS, 'chats', ...[...pads].map(k => 'pad.' + k)]) tell(k);                                     // everything on this page hears of it in the same way as from another tab
  return ok;
}

/* ---------- the box ---------- */
export function moveBox() {
  const body = h('div.confirm'), box = dialog('Your progress on another device', body), close = (word = 'Close') => h('button.btn.ghost', { onclick: () => box.close() }, word);
  const show = (title, text, ...buttons) => { grow(body, () => { fill(body, h('h2', title), [text].flat().map(t => h('p', { role: 'status' }, t)), h('div.row.end', buttons)); ($('.btn:not(.ghost)', body) || $('.btn', body))?.focus(); }); for (const el of body.children) enter(el, { y: 5 }); };
  const pick = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true, onchange: async () => { const file = pick.files[0]; pick.value = ''; if (!file) return; const f = open(await file.text().catch(() => '')); if (typeof f === 'string') return show('This file can’t be used', f, close(), h('button.btn', { onclick: () => pick.click() }, 'Open another file')); offer(f); } }); box.append(pick);
  const offer = f => show('Put both together?', [`In this file${f.at ? `, from ${new Date(f.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : ''}: ${inside(f)}.`, 'What you did on this device stays. Nothing is overwritten.'], close('Cancel'), h('button.btn', { onclick: async e => {
    e.currentTarget.disabled = true; let ok = false; try { ok = await put(f); } catch (x) { console.warn(x); } const now = open(JSON.stringify(await gather()));
    show(ok ? 'Done' : 'Not all of it had room', [`On this device now: ${inside(now)}.`, ...(ok ? [] : ['The storage of this browser is full or switched off. Make room, or leave the private window, and open the file once more.'])], close());
  } }, 'Put together'));
  fill(body, h('h2', 'Your progress on another device'), 
    h('p', 'Save a file here, and open it on your other device in this same place. It holds your topics, answers, flashcards and notes, and what you wrote on the papers' + (ai.mode === 'off' ? '.' : ' and asked the AI.')),
    h('p', 'Both devices are put together. Nothing is overwritten.' + (ai.mode === 'own' ? ' Your AI key is not in the file.' : '')));
  // the button is there from the start, or it would push the others aside a moment later. Until the file is ready it does nothing
  const name = `${TITLE}, my progress.txt`.replace(/[\\/:*?"<>|]+/g, '-'), made = text => new File([text], name, { type: 'text/plain' }), send = touch() && navigator.canShare?.({ files: [made('x')] }); let file = null;
  const save = send ? h('button.btn', { 'aria-disabled': 'true', onclick: () => file && navigator.share({ files: [file] }).catch(() => {}) }, 'Save or send') : h('a.btn.save', { role: 'button', 'aria-disabled': 'true', download: name }, 'Save a file');
  body.append(h('div.row.end', close(), h('button.btn.ghost', { onclick: () => pick.click() }, 'Open a file'), save));
  gather().then(all => {
    file = made(JSON.stringify(all)); if (!send) { save.href = URL.createObjectURL(file); box.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(save.href), 60e3)); }
    save.removeAttribute('aria-disabled'); if (save.isConnected) save.focus();
  }).catch(e => { console.warn(e); if (box.open) show('The file could not be made', 'Close this box and open it once more. Nothing on this device was changed.', close()); });
}
/** One quiet line for the end of the home page. */
export const moveLine = () => h('div.offline.move', icon('devices', 18), h('button.link', { onclick: moveBox }, 'Use your progress on another device'));
