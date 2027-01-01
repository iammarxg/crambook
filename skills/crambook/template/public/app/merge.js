// Puts together a text that was changed in two tabs at the same time. The changes of both stay: a note that disappears is worse than one that has a word twice.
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

/* ---------- two devices that never met (move.js): there is nothing both began with, so nothing can be taken away, only put together ---------- */
/** Is every line of the short text in the long one, in the same order? */
export const within = (short, long) => only(short.split('\n'), long.split('\n'));
/** Two notes without drawings. What both have stands there once, and a line that goes on further on one device stands there once too, as the longer one. */
export function unitedText(mine, theirs) {
  const grown = (lines, others) => lines.map(x => (x.trim().length < 6 || others.includes(x) ? x : others.find(y => y.startsWith(x) && !lines.includes(y)) ?? x));
  const a = grown(mine.split('\n'), theirs.split('\n')), b = grown(theirs.split('\n'), mine.split('\n')), one = a.join('\n'), two = b.join('\n');
  if (!two.trim() || within(two, one)) return one; if (!one.trim() || within(one, two)) return two;
  const out = []; let at = 0; for (const [from, to, now] of changes(a, b)) { out.push(...a.slice(at, to), ...now); at = to; }
  return [...out, ...a.slice(at)].join('\n');
}
/** One note from two devices, its text and its lines. lines: [{ n, c, pts }], pts as they are saved: x, y, pressure, times ten. size(text, wide) says how many rows a text has, and how high one is.
 *  A line has to stay around its words. So where both have drawn, the words of one of them keep their place, and the other note goes below it. */
export function onePad(mine, theirs, lines, others, size, unit) {
  const a = mine.text, b = theirs.text, lower = (l, by) => (by ? { ...l, pts: l.pts.map((v, i) => (i % 3 === 1 ? Math.round(v + by) : v)) } : l);
  if (!b.trim() && !others.length) return { text: a, wrap: mine.wrap, lines }; if (!a.trim() && !lines.length) return { text: b, wrap: theirs.wrap, lines: others };
  if (!lines.length && !others.length) return { text: unitedText(a, b), wrap: 0, lines };
  // the first ones stay where they are. New ones of the other device go along with a line that both have
  const keep = (text, wrap, first, second) => { const at = new Map(first.map(l => [l.n, l])), both = second.find(l => at.has(l.n)), by = both ? at.get(both.n).pts[1] - both.pts[1] : 0; return { text, wrap, lines: [...first, ...second.filter(l => !at.has(l.n)).map(l => lower(l, by))] }; };
  const met = others.some(l => lines.some(x => x.n === l.n)), begins = (short, long) => !!short.trim() && `${long}\n`.startsWith(`${short.replace(/\n+$/, '')}\n`);
  if (within(b, a) && (met || !others.length || begins(b, a))) return keep(a, mine.wrap || theirs.wrap, lines, others);
  if (within(a, b) && (met || !lines.length || begins(a, b))) return keep(b, theirs.wrap || mine.wrap, others, lines);
  // both went on after they met. A line that both have stands lower where the notes stand below each other already, so that one is right
  if (met) { const one = lines.find(l => others.some(x => x.n === l.n)), lowest = others.find(x => x.n === one.n).pts[1] > one.pts[1]; return lowest ? keep(unitedText(a, b), theirs.wrap || mine.wrap, others, lines) : keep(unitedText(a, b), mine.wrap || theirs.wrap, lines, others); }
  const wide = mine.wrap || theirs.wrap || 390, { rows, high } = size(a, wide), low = Math.max(0, ...lines.flatMap(l => l.pts.filter((_, i) => i % 3 === 1))) / 10 * unit, above = Math.max(rows, Math.ceil((low - 12) / high)) + 1;
  return { text: a + '\n'.repeat(above - rows + 1) + b, wrap: wide, lines: [...lines, ...others.map(l => lower(l, above * high / unit * 10))] };
}
/** key: an entry of store. gone: the chats that were deleted here. */
export function united(key, mine, theirs, gone = []) {
  const later = (_, a, b) => ((b.at || 0) > (a.at || 0) ? b : a);
  if (key === 'cards' || key === 'papers') return changesOf({}, mine, theirs, later);
  if (key === 'chats') return combined(key, [], mine, theirs, gone);
  if (key === 'answers') return changesOf({}, mine, theirs, (_, a, b) => (b.n > a.n || (b.n === a.n && !b.ok) ? b : a));          // as often on both: nobody knows which was the later one, so it is asked again
  return changesOf({}, mine, theirs, (_, a) => a);                                       // learned, mistakes
}
/** What is written on a page of a paper. The same thing under another name is there once, and two things with the same name are both there. Something that was changed on one device takes the place of what it was (was, from). */
export function unitedList(mine, theirs) {
  const look = x => JSON.stringify({ ...x, i: 0, from: 0, was: 0 }), sure = i => !/^o\d+$/.test(i), before = list => new Set(list.flatMap(x => [x.from, ...(Array.isArray(x.was) ? x.was : [])]).filter(i => i && sure(i)));          // o3 is only a place in an old list
  const gone = before(theirs), past = before(mine), out = mine.filter(x => !(gone.has(x.i) && !theirs.some(y => y.i === x.i))), here = new Set(out.map(look)), names = new Set(out.map(x => x.i));
  for (const x of theirs) { if (here.has(look(x)) || (past.has(x.i) && !mine.some(y => y.i === x.i))) continue; here.add(look(x)); out.push(names.has(x.i) ? { ...x, i: Math.random().toString(36).slice(2, 10) } : x); }
  return out;
}
