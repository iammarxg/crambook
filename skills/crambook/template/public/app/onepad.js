// Two notes of the same page become one, for two devices that never met (move.js). Nothing of either is lost, and what was drawn stays around its words.
// Only lists and numbers in here. How a browser breaks a line is asked of the sheet, see onePad().

const SIDE = 14, ABOVE = 12;                                                       // the room around the words on a sheet (style.css)
const words = s => !!s?.trim(), name = () => Math.random().toString(36).slice(2, 10);
/** Is the line x still there in y? It may go on further there. */
const goesOn = (x, y) => x === y || (x.trim().length > 5 && y.startsWith(x));

/* ---------- a note as a list of lines: { t: the words, on: what is drawn on an empty line, new: is some of that only in this note, bare: it is no line of the text, only the room of a drawing below it } ---------- */
const listed = text => text.split('\n').map(t => ({ t, on: [], new: false, bare: false }));
/** How much two lines are the same: 0 not at all. An empty line counts little, one under a drawing of both counts like words. strict: what was drawn on one device never comes onto an empty line of the other one. */
function like(x, y, strict) {
  if (words(x.t) || words(y.t)) return x.t === y.t ? 1e4 : goesOn(x.t, y.t) || goesOn(y.t, x.t) ? 9999 : 0;
  if (x.on.some(n => y.on.includes(n))) return 1e4;
  return (x.on.length && y.on.length) || (strict && (x.new || y.new)) ? 0 : 1;
}
/** Is every line of the short list in the long one, in the same order, and is there room for its new drawings? */
function holds(long, short) { const need = short.filter(x => !x.bare || x.new); let i = 0; for (const y of long) { const x = need[i]; if (x && (words(x.t) ? goesOn(x.t, y.t) : !words(y.t) && !(x.new && y.on.length))) i++; } return i === need.length; }

/** Which line of a is which line of b: [[i, j]], in the order of both. */
function pairs(a, b, strict) {
  const out = [], end = [], alike = (x, y) => like(x, y, strict) === 1e4; let from = 0, n = a.length, m = b.length;
  while (from < n && from < m && alike(a[from], b[from])) { out.push([from, from]); from++; } while (n > from && m > from && alike(a[n - 1], b[m - 1])) end.push([--n, --m]);
  const N = n - from, M = m - from;
  if (N * M <= 4e6) {
    const best = Array.from({ length: N + 1 }, () => new Uint32Array(M + 1));
    for (let x = N - 1; x >= 0; x--) for (let y = M - 1; y >= 0; y--) { const v = like(a[from + x], b[from + y], strict); best[x][y] = Math.max(best[x + 1][y], best[x][y + 1], v && best[x + 1][y + 1] + v); }
    for (let x = 0, y = 0; x < N && y < M;) { const v = like(a[from + x], b[from + y], strict); if (v && best[x][y] === best[x + 1][y + 1] + v) out.push([from + x++, from + y++]); else if (best[x + 1][y] >= best[x][y + 1]) x++; else y++; }
  }
  return [...out, ...end.reverse()];
}
/** Both lists as one, and where each line of the two is in it. What both have is there once, and of a line that goes on further the longer one. */
function woven(a, b, strict) {
  const list = [], at = [[], []]; let i = 0, j = 0;
  for (const [n, m] of [...pairs(a, b, strict), [a.length, b.length]]) {
    while (i < n) { at[0][i] = list.length; list.push(a[i++]); } while (j < m) { at[1][j] = list.length; list.push(b[j++]); }
    if (n < a.length) { const x = a[i], y = b[j]; at[0][i++] = at[1][j++] = list.length; list.push({ ...x, t: x.t.length >= y.t.length ? x.t : y.t, bare: x.bare && y.bare }); }
  }
  return { list, at };
}
/** Two notes without drawings. */
export function unitedText(mine, theirs) {
  const a = listed(mine), b = listed(theirs); if (!words(theirs) || holds(a, b)) return mine; if (!words(mine) || holds(b, a)) return theirs;
  return woven(a, b).list.map(x => x.t).join('\n');
}

/* ---------- with drawings ----------
   lines: [{ n, c, pts }], pts as they are saved: x, y, pressure, times ten. A box says where such a line is, counted in rows of text. */
const moved = (l, x, y) => (x || y ? { ...l, pts: l.pts.map((v, i) => (i % 3 === 2 ? v : Math.round(v + (i % 3 ? y : x)))) } : l);
function boxOf(l, high, unit) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i + 1 < l.pts.length; i += 3) { const x = l.pts[i], y = l.pts[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const k = unit / 10 / high; return { x0: x0 * k, x1: x1 * k, y0: y0 * k - ABOVE / high, y1: y1 * k - ABOVE / high };
}
const near = (p, q, room = .3) => p.x0 - room < q.x1 && q.x0 - room < p.x1 && p.y0 - room < q.y1 && q.y0 - room < p.y1;
/** The rows that a line belongs to. A circle goes a little over its word, and a line under a word is often nearer to the next row. */
function rowsUnder({ y0, y1 }) { const mid = (y0 + y1) / 2 - .2, [from, to] = (y1 - y0 < .7 ? [mid, mid] : [y0 + .35, y1 - .35]).map(y => Math.max(0, Math.floor(y))); return Array.from({ length: to - from + 1 }, (_, i) => from + i); }

/** How wide the sheet of a note has to be with letters of this size. A little more than needed: a word that only just fitted must still fit. */
const widthAs = (note, size) => { const own = note.wrap || 390, k = size / (note.size || 17); return k === 1 ? own : Math.ceil((own - 2 * SIDE) * k) + 2 * SIDE + 1; };
/** The same note on a sheet that is wider or has letters of another size. Where a line would break at another word now, it is broken by hand where it was, so each word stays in its row and its place. */
function fitted(note, lines, wide, size, sheet, unit) {
  const list = note.text.split('\n'), own = note.wrap || 390, old = note.size || 17; if (!lines.length || (own === wide && old === size)) return { list, lines };
  const k = size / old, out = list.flatMap(t => { const was = words(t) ? sheet.split(t, own, old) : []; return was.length > 1 && was.join('\n') !== sheet.split(t, wide, size).join('\n') ? was.map(r => r.trimEnd()) : [t]; });
  const { high, rows, rtl } = sheet.rows(out, wide, size), turned = rows.flatMap((n, i) => Array(n).fill(rtl[i])), right = (wide - widthAs(note, size)) / unit * 10;          // Arabic stands at the right edge, which is somewhere else now
  const scaled = l => (k === 1 ? l : { ...l, pts: l.pts.map((v, i) => { const edge = (i % 3 ? ABOVE : SIDE) / unit * 10; return i % 3 === 2 ? v : Math.round((v - edge) * k + edge); }) });
  return { list: out, lines: lines.map(scaled).map(l => moved(l, rowsUnder(boxOf(l, high, unit)).some(r => turned[r]) ? right : 0, 0)) };
}
/** A note as its rows stand on the sheet. theirs: the names of the lines that the other note has too. An empty row under a drawing knows what is drawn there, also below the text. */
function laid({ list, lines }, theirs, sheet, wide, size, unit) {
  const { high, rows } = sheet.rows(list, wide, size), all = listed(list.join('\n')), top = [], row = []; rows.forEach((n, i) => { top.push(row.length); for (let k = 0; k < n; k++) row.push(i); });
  const drawn = lines.map(l => { const box = boxOf(l, high, unit); return { l, box, rows: rowsUnder(box) }; }), word = r => words(all[row[r]]?.t);
  // a circle around words or a line under them: one of its own, also when it touches the one of the next row
  for (const x of drawn) { const tall = x.box.y1 - x.box.y0, far = x.box.x1 - x.box.x0; x.mark = x.rows.some(word) && ((tall > .9 && far > .9) || (tall < .35 && far > 1.5)); }
  for (const { l, rows } of drawn) rows.forEach((r, k) => { while (row.length <= r) { top.push(row.length); row.push(all.length); all.push({ t: '', on: [], new: false, bare: true }); } if (!word(r)) { const x = all[row[r]]; x.on.push(`${l.n} ${k}`); x.new ||= !theirs.has(l.n); } });
  return { list: all, high, top, row, word, drawn };
}
/** The words of both in one list, and each line that was drawn goes along with its words. Null when one of them can't stay right, because it belongs to two lines that are apart now. */
function together(a, b, strict, sheet, wide, size, unit) {
  const inside = !strict && holds(a.list, b.list), one = inside ? { list: a.list, at: [a.list.map((_, i) => i), pairs(a.list, b.list).reduce((at, [i, j]) => { at[j] = i; return at; }, [])] } : woven(a.list, b.list, strict);
  const top = [], row = []; sheet.rows(one.list.map(x => x.t), wide, size).rows.forEach((n, i) => { top.push(row.length); for (let k = 0; k < n; k++) row.push(i); });
  const first = new Map(a.drawn.map(x => [x.l.n, x])), met = b.drawn.filter(x => first.has(x.l.n)), fresh = b.drawn.filter(x => !first.has(x.l.n));
  /** How many rows a line goes down with the words under it, or with the empty rows it was drawn on. */
  const way = (x, from, at) => { const on = x.rows.filter(from.word), ways = new Set((on.length ? on : x.rows).map(r => top[at[from.row[r]]] - from.top[from.row[r]])), [d] = ways; return ways.size === 1 && x.rows.every(r => from.word(r) || !words(one.list[row[r + d]]?.t)) ? d : NaN; };
  for (const x of a.drawn) x.by = inside ? 0 : way(x, a, one.at[0]); for (const x of met) { const to = first.get(x.l.n); x.by = to.box.y0 + to.by - x.box.y0; }
  // the other note stands there as a whole, a few rows lower: then it is not looked for line by line, because the same words can be there twice
  const lower = met.length ? Math.round(met[0].by) : 0, whole = met.length && inside && b.list.every((x, i) => { const to = a.row[b.top[i] + lower]; return !words(x.t) || (a.top[to] === b.top[i] + lower && goesOn(x.t, a.list[to].t)); });
  for (const x of fresh) { const beside = !x.rows.some(b.word) && met.find(y => !y.rows.some(b.word) && near(x.box, y.box)); x.by = beside ? beside.by : whole && x.rows.some(b.word) ? lower : way(x, b, one.at[1]); }          // what was added to a drawing of both stays with it
  for (const list of [a.drawn, fresh]) { if (list.some(x => Number.isNaN(x.by))) return null; if (list.some(x => Math.abs(x.by - list[0].by) > .3)) for (const [i, x] of list.entries()) for (let k = i + 1; k < list.length; k++) if (Math.abs(x.by - list[k].by) > .3 && !(x.mark && list[k].mark) && near(x.box, list[k].box)) return null; }
  let end = one.list.length; while (end > 1 && one.list[end - 1].bare) end--;
  return { text: one.list.slice(0, end).map(x => x.t).join('\n'), lines: [...a.drawn, ...fresh].map(x => moved(x.l, 0, x.by * a.high / unit * 10)) };
}
/** One note from two devices, its words and its lines. mine, theirs: { text, wrap, size }: how wide the sheet was when the drawing was begun, and how large its letters. unit: pixels for one unit of a drawing.
 *  sheet.rows(list, wide, size) says how high a row is, how many rows each line of text takes, and whether it is written from the right. sheet.split(line, wide, size) gives the rows of one line.
 *  Where both are the same note, the words are put together and every drawn line goes along. Otherwise, or when that can't be done right, one stands below the other: a word that is there twice is better than a circle around another word. */
export function onePad(mine, theirs, lines, others, sheet, unit) {
  if (!lines.length && !others.length) return { text: unitedText(mine.text, theirs.text), wrap: 0, size: 0, lines };
  if (!words(theirs.text) && !others.length) return { text: mine.text, wrap: mine.wrap, size: mine.size, lines }; if (!words(mine.text) && !lines.length) return { text: theirs.text, wrap: theirs.wrap, size: theirs.size, lines: others };
  const drawn = [lines.length && mine, others.length && theirs].filter(Boolean), sizes = drawn.map(p => p.size || 17), names = l => new Set(l.map(x => x.n));
  // the smaller letters, or a note of a phone would be wider than the phone afterwards. But not below 16: an iPhone zooms into a field with smaller ones
  const size = new Set(sizes).size > 1 ? Math.max(16, Math.min(...sizes)) : sizes[0], wrap = Math.max(...drawn.map(p => widthAs(p, size)));
  const A = fitted(mine, lines, wrap, size, sheet, unit), B = fitted(theirs, others, wrap, size, sheet, unit), a = laid(A, names(others), sheet, wrap, size, unit), b = laid(B, names(lines), sheet, wrap, size, unit), inA = holds(a.list, b.list), inB = holds(b.list, a.list);
  const both = b.drawn.find(y => a.drawn.some(x => x.l.n === y.l.n)), lower = !!both && both.box.y0 > a.drawn.find(x => x.l.n === both.l.n).box.y0;          // where the notes stand below each other already, a line of both is lower, so that one is right
  const begins = (short, long) => { const s = short.list.join('\n').replace(/\n+$/, ''); return words(s) && `${long.list.join('\n')}\n`.startsWith(`${s}\n`); }, turn = inA === inB ? lower : inB, pair = turn ? [b, a] : [a, b];
  if (both || begins(A, B) || begins(B, A) || (!others.length && inA) || (!lines.length && inB)) for (const strict of [false, true]) { const one = together(...pair, strict, sheet, wrap, size, unit); if (one) return { ...one, wrap, size }; }
  const [up, down] = both && turn ? [B, A] : [A, B], { high, rows } = sheet.rows(up.list, wrap, size), tall = rows.reduce((x, y) => x + y, 0), low = up.lines.reduce((y, l) => Math.max(y, boxOf(l, high, unit).y1), 0), above = Math.max(tall, Math.ceil(low)) + 1, there = names(up.lines);
  return { text: up.list.join('\n') + '\n'.repeat(above - tall + 1) + down.list.join('\n'), wrap, size, lines: [...up.lines, ...down.lines.map(l => moved(there.has(l.n) ? { ...l, n: name() } : l, 0, above * high / unit * 10))] };          // the lower one is there as a whole, also with the lines that both have
}
