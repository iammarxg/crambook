// The progress on another device, without an account: everything a student did here in one file, and such a file put together with what is here. Nothing is overwritten, and an AI key is never in it.
// A file can come from anybody. So only what belongs there is taken out of it, and no text from it ever becomes HTML.
import { h, esc, plain, fill, icon, store, plural, touch, $ } from './util.js';
import { dialog } from './ui.js';
import { grow } from './motion.js';
import { course, topicOf, questionOf, TYPE_NAMES } from './data.js';
import { notes } from './kept.js';
import { settled, UNIT } from './notepad.js';
import { united, unitedText, unitedList, within } from './merge.js';
import { withNames } from './ink.js';
import { ai } from './ai.js';

const LISTS = ['learned', 'answers', 'mistakes', 'cards', 'papers'], MARK = 'progress of Crambook', TITLE = `${course.code} ${course.exam}`;
const padKeys = () => { try { const start = `${course.id}.pad.`; return Object.keys(localStorage).filter(k => k.startsWith(start)).map(k => k.slice(start.length)); } catch { return []; } };
const object = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), list = v => (Array.isArray(v) ? v : []);

async function gather() {
  const full = await settled(), saved = Object.fromEntries(LISTS.map(k => [k, store.get(k, {})])), pads = {};
  for (const k of new Set([...padKeys(), ...Object.keys(full)])) { const e = object(store.get('pad.' + k, null)); pads[k] = { text: full[k] ?? e.text ?? '', wrap: e.wrap || 0 }; }
  return { is: MARK, course: course.id, name: TITLE, at: Date.now(), saved, chats: store.get('chats', []), pads, drawn: Object.fromEntries(await notes.drawn()) };
}

/* ---------- a file that somebody opens ---------- */
/** A question that the AI wrote, without any tag in it. */
const tame = v => (typeof v === 'string' ? esc(plain(v)) : Array.isArray(v) ? v.map(tame) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tame(x)])) : v);
const only = (o, good) => Object.fromEntries(Object.entries(object(o)).filter(([k, v]) => k !== '__proto__' && good(v, k)));
const points = l => Array.isArray(l?.pts) && l.pts.length >= 3 && l.pts.every(Number.isFinite), named = (x, name) => typeof x?.[name] === 'string' && x[name].length < 40;
const said = m => typeof m?.content === 'string' && ['user', 'assistant'].includes(m.role), message = m => ({ ...Object.fromEntries(['n', 'role', 'content', 'selection', 'label'].filter(k => typeof m[k] === 'string').map(k => [k, m[k]])), ...(m.cut ? { cut: true } : {}) });
/** What can be used of it, or the sentence that says why not. */
function open(text) {
  let f; try { f = JSON.parse(text); } catch { /* something else */ } if (f?.is !== MARK || !f.saved) return 'This is not a file with progress, or not all of it arrived. Save a new one on the other device.';
  if (f.course !== course.id) return `This file belongs to another course: ${String(f.name || f.course).slice(0, 60)}.`;
  const time = v => Number.isFinite(v) && v > 0, s = f.saved, known = q => q && Object.hasOwn(TYPE_NAMES, q.type) && topicOf.has(q.topic) && typeof q.id === 'string';
  const ink = Object.entries(object(f.drawn)).map(([k, all]) => [k, k.startsWith('note:') ? list(all).filter(l => named(l, 'n') && points(l) && typeof l.c === 'string') : withNames(list(all).filter(it => (it?.k === 'text' ? typeof it.text === 'string' && Number.isFinite(it.x) && Number.isFinite(it.y) : points(it)) && typeof it.c === 'string' && Number.isFinite(it.s)))]);
  return { at: time(f.at) ? f.at : 0, drawn: new Map(ink.filter(([k, all]) => all.length && !/^(copy|sitting):/.test(k))),
    saved: { learned: only(s.learned, time), answers: only(s.answers, v => typeof v?.ok === 'boolean' && time(v.n)), cards: only(s.cards, v => [0, 1, 2, 3].includes(v?.box) && time(v.at)), papers: only(s.papers, v => time(v?.total) && Number.isFinite(v.score)),
      mistakes: Object.fromEntries(Object.entries(only(s.mistakes, (v, k) => questionOf.has(k) || known(v))).map(([k, v]) => [k, questionOf.has(k) ? 1 : { ...tame(v), id: v.id, type: v.type, topic: v.topic }])) },
    chats: list(f.chats).filter(c => typeof c?.id === 'string' && Array.isArray(c.items)).map(c => ({ id: c.id, title: String(c.title ?? ''), at: time(c.at) ? c.at : 1, items: c.items.filter(said).map(message) })),
    pads: only(f.pads, v => typeof v?.text === 'string') };
}
const size = (n, one, many) => (n ? [plural(n, one, many)] : []);
/** "12 topics learned, 45 questions answered and 3 notes" */
function inside({ saved, pads, drawn, chats }) {
  const noted = new Set([...Object.keys(pads).filter(k => pads[k].text.trim()), ...[...drawn.keys()].filter(k => k.startsWith('note:')).map(k => k.slice(5))]), pages = [...drawn.keys()].filter(k => !k.startsWith('note:')).length;
  const all = [...size(Object.keys(saved.learned).filter(id => topicOf.has(id)).length, 'topic learned', 'topics learned'), ...size(Object.keys(saved.answers).length, 'question answered', 'questions answered'), ...size(noted.size, 'note'), ...size(pages, 'page of a paper you wrote on', 'pages of papers you wrote on'), ...size(chats.length, 'AI chat')];
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] || 'nothing yet';
}

/* ---------- putting both together ---------- */
/** How many lines a note has on the sheet, so that another one can go below it. */
function rows(text, wide) { const box = h('div.pad-mirror.noted', { dir: 'auto', style: `width:${wide}px` }, text + '\u200b'), stage = h('div.noted-stage', { 'aria-hidden': 'true' }, box); document.body.append(stage); const line = parseFloat(getComputedStyle(box).lineHeight), n = Math.round((box.offsetHeight - 24) / line); stage.remove(); return { n, line }; }
/** One note from two devices: its text, and its lines. Whose text stays, his lines stay where they are. Two different notes with drawings stand below each other, or a circle would be around another word. */
function onePad(mine, theirs, lines, others) {
  const a = mine.text, b = theirs.text; if (!b.trim() && !others.length) return { text: a, lines }; if (!a.trim() && !lines.length) return { text: b, lines: others, wrap: theirs.wrap };
  const both = (first, second) => { const has = new Set(first.map(l => l.n)); return [...first, ...second.filter(l => !has.has(l.n))]; };
  if (within(b, a)) return { text: a, lines: both(lines, others) }; if (within(a, b)) return { text: b, lines: both(others, lines), wrap: theirs.wrap }; if (!lines.length && !others.length) return { text: unitedText(a, b), lines };
  const wide = mine.wrap || theirs.wrap || 390, { n, line } = rows(a, wide), low = Math.max(0, ...lines.flatMap(l => l.pts.filter((_, i) => i % 3 === 1))) / 10 * UNIT, above = Math.max(n, Math.ceil((low - 12) / line)) + 1;
  return { text: a + '\n'.repeat(above - n + 1) + b, wrap: wide, lines: both(lines, others.map(l => ({ ...l, pts: l.pts.map((v, i) => (i % 3 === 1 ? Math.round(v + above * line / UNIT * 10) : v)) }))) };
}
/** Returns false when there was no room for all of it. */
async function put(f) {
  await settled(); let ok = true; const tell = k => dispatchEvent(new StorageEvent('storage', { key: `${course.id}.${k}`, newValue: '1' })), set = (k, v) => { if (!store.set(k, v)) ok = false; };
  for (const k of LISTS) { const now = united(k, store.get(k, {}), f.saved[k]); if (k === 'mistakes') { const answers = store.get('answers', {}); for (const id of Object.keys(now)) if (answers[id]?.ok) delete now[id]; } set(k, now); }          // what was answered right later, on either device, is no mistake any more
  if (f.chats.length) set('chats', united('chats', store.get('chats', []), f.chats, store.get('chats-gone', [])));
  for (const k of new Set([...Object.keys(f.pads), ...[...f.drawn.keys()].filter(k => k.startsWith('note:')).map(k => k.slice(5))])) {
    const was = { text: '', wrap: 0, ...object(store.get('pad.' + k, null)) }, theirs = { text: '', wrap: 0, ...f.pads[k] }, mine = await notes.get('note:' + k) || [], now = onePad(was, theirs, mine, f.drawn.get('note:' + k) || []);
    const r = now.lines.length || mine.length ? await notes.alter('note:' + k, () => now.lines) : { ok: true }; if (!r.ok) ok = false; if (now.text || now.lines.length) set('pad.' + k, { ...was, text: now.text, wrap: now.lines.length ? now.wrap || was.wrap || theirs.wrap || 390 : 0, drawn: now.lines.length, at: Date.now() });
  }
  let channel = null; try { channel = new BroadcastChannel(course.id + '.papers'); } catch { /* old browser */ }
  for (const [k, theirs] of f.drawn) if (!k.startsWith('note:')) {
    const at = k.indexOf('/'), paper = k.slice(0, at), file = k.slice(at + 1), r = await notes.alter(k, now => unitedList(withNames(now), theirs, 'i')); if (!r.ok) ok = false;
    const inked = store.get('inked', {}); set('inked', { ...inked, [paper]: { ...inked[paper], [file]: r.items.length } }); channel?.postMessage({ key: k });
  }
  channel?.close(); for (const k of [...LISTS, 'chats', ...Object.keys(f.pads).map(k => 'pad.' + k)]) tell(k);                                     // everything on this page hears of it in the same way as from another tab
  return ok;
}

/* ---------- the box ---------- */
export function moveBox() {
  const body = h('div.confirm'), box = dialog('Your progress on another device', body), close = (word = 'Close') => h('button.btn.ghost', { onclick: () => box.close() }, word);
  const show = (title, text, ...buttons) => grow(body, () => { fill(body, h('h2', title), [text].flat().map(t => h('p', { role: 'status' }, t)), h('div.row.end', buttons)); $('.btn:not(.ghost)', body)?.focus(); });
  const pick = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true, onchange: async () => { const file = pick.files[0]; pick.value = ''; if (!file) return; const f = open(await file.text().catch(() => '')); if (typeof f === 'string') return show('This file can’t be used', f, close(), h('button.btn', { onclick: () => pick.click() }, 'Open another file')); offer(f); } }); box.append(pick);
  const offer = f => show('Put both together?', [`In this file${f.at ? `, from ${new Date(f.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : ''}: ${inside(f)}.`, 'What you did on this device stays. Nothing is overwritten.'], close('Cancel'), h('button.btn', { onclick: async e => {
    e.currentTarget.disabled = true; let ok = false; try { ok = await put(f); } catch (x) { console.warn(x); } const now = open(JSON.stringify(await gather()));
    show(ok ? 'Done' : 'Not all of it had room', [`On this device now: ${inside(now)}.`, ...(ok ? [] : ['The storage of this browser is full or switched off. Make room, or leave the private window, and open the file once more.'])], close());
  } }, 'Put together'));
  fill(body, h('h2', 'Your progress on another device'), 
    h('p', 'Save a file here, and open it on your other device in this same place. It holds your topics, answers, flashcards and notes, and what you wrote on the papers' + (ai.mode === 'off' ? '.' : ' and asked the AI.')),
    h('p', 'Both devices are put together. Nothing is overwritten.' + (ai.mode === 'own' ? ' Your AI key is not in the file.' : '')));
  const row = h('div.row.end', close(), h('button.btn.ghost', { onclick: () => pick.click() }, 'Open a file')); body.append(row);
  gather().then(all => {
    const name = `${TITLE}, my progress.txt`.replace(/[\\/:*?"<>|]+/g, '-'), file = new File([JSON.stringify(all)], name, { type: 'text/plain' }), url = URL.createObjectURL(file); box.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 60e3));
    row.append(touch() && navigator.canShare?.({ files: [file] }) ? h('button.btn', { onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, 'Save or send') : h('a.btn.save', { href: url, download: name }, 'Save a file')); $('.btn:not(.ghost)', row).focus();
  });
}
/** One quiet line for the end of the home page. */
export const moveLine = () => h('div.offline.move', icon('devices', 18), h('button.link', { onclick: moveBox }, 'Use your progress on another device'));
