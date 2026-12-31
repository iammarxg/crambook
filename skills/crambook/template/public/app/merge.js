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
