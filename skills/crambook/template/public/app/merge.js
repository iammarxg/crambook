// Puts together a text that was changed in two tabs at the same time. The changes of both stay: a note that disappears is worse than one that has a word twice.
import { joined } from './ink.js';

const words = s => s.match(/\s+|\S+/g) || [], letters = s => [...s];

/** Where two lists differ: [from, to, what is there now], one entry for each place. */
function changes(was, to) {
  let i = 0, j = 0; const most = Math.min(was.length, to.length); while (i < most && was[i] === to[i]) i++; while (j < most - i && was[was.length - 1 - j] === to[to.length - 1 - j]) j++;
  const a = was.slice(i, was.length - j), b = to.slice(i, to.length - j), n = a.length, m = b.length; if (!n && !m) return []; if (!n || !m) return [[i, i + n, b]]; if (n * m > 4e6) return only(a, b) ? added(a, b).map(([x, y, now]) => [i + x, i + y, now]) : [[i, i + n, b]];
  const same = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let x = n - 1; x >= 0; x--) for (let y = m - 1; y >= 0; y--) same[x][y] = a[x] === b[y] ? same[x + 1][y + 1] + 1 : Math.max(same[x + 1][y], same[x][y + 1]);
  const out = [], equal = (x, y) => x < n && y < m && a[x] === b[y];
  for (let x = 0, y = 0; x < n || y < m;) {
    if (equal(x, y)) { x++; y++; continue; }
    const from = x, begin = y; while ((x < n || y < m) && !equal(x, y)) y >= m || (x < n && same[x + 1][y] >= same[x][y + 1]) ? x++ : y++;
    out.push([i + from, i + x, b.slice(begin, y)]);
  }
  return out;
}
/** Is everything of the short list still in the long one, in the same order? Then something was only added. */
const only = (short, long) => { let i = 0; for (const c of long) if (c === short[i]) i++; return i === short.length; };
/** The same as changes(), for a long text to which something was only added: one walk through it instead of a large table. */
function added(was, to) {
  const out = []; let i = 0, extra = []; for (const c of to) if (c === was[i]) { if (extra.length) out.push([i, i, extra]); extra = []; i++; } else extra.push(c);
  if (extra.length) out.push([i, i, extra]); return out;
}

/** was: the text both began with. Two changes in one place stand below each other, unless both only added letters to a word. */
export function merged(was, mine, theirs, split = words) {
  if (theirs === was || theirs === mine) return mine; if (mine === was) return theirs;
  const base = split(was), my = changes(base, split(mine)), other = changes(base, split(theirs)), text = (from, to) => base.slice(from, to).join(''); let at = 0, out = '';
  while (my.length || other.length) {
    const a = my[0], b = other[0];
    if (!a || !b || (a[0] !== b[0] && (a[1] <= b[0] || b[1] <= a[0]))) { const [from, to, now] = !b || (a && a[0] < b[0]) ? my.shift() : other.shift(); out += text(at, from) + now.join(''); at = to; continue; }
    // the same place: everything that touches it, as each of the two has it
    let from = Math.min(a[0], b[0]), to = Math.max(a[1], b[1]); const mines = [], others = [];
    for (let more = true; more;) { more = false; for (const [list, taken] of [[my, mines], [other, others]]) while (list.length && (list[0][0] < to || list[0][0] === from)) { const c = list.shift(); taken.push(c); to = Math.max(to, c[1]); more = true; } }
    const version = list => { let s = '', k = from; for (const [f, t, now] of list) { s += text(k, f) + now.join(''); k = t; } return s + text(k, to); }, old = text(from, to), x = version(mines), y = version(others);
    out += text(at, from) + (x === y ? x : split === words && only(letters(old), letters(x)) && only(letters(old), letters(y)) ? merged(old, x, y, letters) : [x, y].filter(Boolean).join('\n')); at = to;
  }
  return out + text(at, base.length);
}

/** A visit that had no second copy. Only what changed since the first edit wins over what was there, even when it was deleted. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function changesOf(base, mine, theirs, conflict) {
  const out = { ...theirs };
  for (const id of Object.keys({ ...base, ...mine })) {
    const was = base?.[id], a = mine?.[id], b = theirs?.[id];
    if (same(a, was)) continue;
    if (a === undefined) delete out[id];
    else out[id] = conflict && b !== undefined && !same(b, was) ? conflict(was, a, b) : a;
  }
  return out;
}
function sitting(was, a, b) {
  if (a.started !== b.started) return a.started > b.started ? a : b;
  const paper = { ...b, ...a };
  for (const k of ['answers', 'pics', 'marks']) if (a[k] || b[k]) paper[k] = changesOf(was?.started === a.started && was[k], a[k], b[k]);
  return paper;
}
const named = (list, key) => Object.fromEntries((list || []).map((x, i) => ['#' + (x[key] ?? i), x]));
function chat(was, a, b) {
  const items = changesOf(named(was?.items, 'n'), named(a.items, 'n'), named(b.items, 'n'));
  return { ...a, items: Object.values(items) };
}
export function combined(key, was, mine, theirs, gone) {
  if (key === 'chats-gone') return [...new Set([...mine, ...theirs])];
  if (key === 'chats') return Object.values(changesOf(named(was, 'id'), named(mine, 'id'), named(theirs, 'id'), chat)).filter(c => !gone.includes(c.id)).sort((a, b) => b.at - a.at);
  if (same(mine, was)) return theirs;
  if (same(theirs, was) || same(mine, theirs)) return mine;
  if (key.startsWith('pad.')) return { ...theirs, ...mine, text: merged(was?.text || '', mine?.text || '', theirs?.text || '') };
  if (key === 'sitting') return changesOf(was, mine, theirs, sitting);
  if (key === 'answers') return changesOf(was, mine, theirs, (_, a, b) => b.n > a.n ? b : a);
  if (['learned', 'mistakes', 'cards'].includes(key)) return changesOf(was, mine, theirs);
  return mine;
}

/* ---------- two devices that never met (move.js): there is nothing both began with, so nothing can be taken away, only put together. Notes are in onepad.js ---------- */
/** Messages from before the names: the place in the chat is the name, as in ai.js. */
const called = items => items.map((m, i) => (m.n ? m : { ...m, n: 'o' + i }));
/** key: an entry of store. gone: the chats that were deleted here. */
export function united(key, mine, theirs, gone = []) {
  // in the same moment: any of the two, but the same one on both devices
  const later = (_, a, b) => { const first = (a.at || 0) - (b.at || 0) || (JSON.stringify(a) > JSON.stringify(b) ? 1 : -1); return first > 0 ? a : b; };
  if (key === 'cards' || key === 'papers') return changesOf({}, mine, theirs, later);
  if (key === 'chats') return Object.values(changesOf({}, named(mine, 'id'), named(theirs, 'id'), (_, a, b) => ({ ...later(_, a, b), items: joined(called(b.items), called(a.items)) }))).filter(c => !gone.includes(c.id)).sort((a, b) => b.at - a.at);
  if (key === 'answers') return changesOf({}, mine, theirs, (_, a, b) => (b.n > a.n || (b.n === a.n && !b.ok) ? b : a));          // as often on both: nobody knows which was the later one, so it is asked again
  return changesOf({}, mine, theirs, (_, a, b) => (key === 'learned' ? Math.max(a, b) : a));
}
/** What is written on a page of a paper. The same thing under another name is there once, and two things with the same name are both there. Something that was changed on one device takes the place of what it was (was, from).
 *  also: the other names of a thing that both devices wrote in the same way. When one of them changes it later, it is still known which one that was. */
export function unitedList(mine, theirs) {
  const look = x => JSON.stringify(['k', 'c', 's', 'x', 'y', 'text', 'pts'].map(k => x[k])), sure = i => !/^o\d+$/.test(i), names = (x, ...of) => of.flatMap(k => x[k] || []).filter(sure);          // o3 is only a place in an old list
  const before = list => new Set(list.flatMap(x => names(x, 'from', 'was'))), replaced = (x, past, list) => [x.i, ...names(x, 'also')].some(i => past.has(i)) && !list.some(y => y.i === x.i);
  const gone = before(theirs), past = before(mine), out = mine.filter(x => !replaced(x, gone, theirs)), here = new Map(out.map((x, n) => [look(x), n])), taken = new Set(out.map(x => x.i));
  for (const x of theirs) {
    const n = here.get(look(x)), twin = out[n];
    if (twin) { const more = taken.has(x.i) ? [] : [x.i, ...names(x, 'also')].filter(i => sure(i) && i !== twin.i && !twin.also?.includes(i)); if (more.length) out[n] = { ...twin, also: [...(twin.also || []), ...more].slice(-30) }; continue; }
    if (replaced(x, past, mine)) continue;
    here.set(look(x), out.length); out.push(taken.has(x.i) ? { ...x, i: Math.random().toString(36).slice(2, 10) } : x); taken.add(x.i);
  }
  return out;
}
