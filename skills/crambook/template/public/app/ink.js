// What a pen leaves behind: the shape of a line, rubbing it out, and a PDF of the finished pages. Only numbers in here, no page.
// Everything on a paper is measured in units: the page is always 1000 wide, however large it is on the screen.
// A line is a list of points [x, y, pressure 0 to 1]. pack() and unpack() turn it into the short form that is saved.

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, t) => a + (b - a) * t, n1 = v => Math.round(v * 10) / 10;

/** Takes the wobble out of a line as it was drawn. The end stays right under the pen. steady: 1 changes nothing, 0.3 is very calm. */
export function smooth(raw, steady = 0.6) {
  const out = []; let p = null;
  for (const q of raw) { p = p ? [mix(p[0], q[0], steady), mix(p[1], q[1], steady), mix(p[2], q[2], 0.4)] : [...q]; if (!out.length || far(p, out.at(-1)) > 0.8) out.push(p); }
  const end = raw.at(-1); if (end && far(end, out.at(-1)) > 0.4) out.push([end[0], end[1], out.at(-1)[2]]);
  return out;
}
/** Fewer points for the same line, so that a paper full of writing stays quick and small. */
export function simplify(pts, close = 0.25) {
  if (pts.length < 3) return pts;
  const keep = new Set([0, pts.length - 1]), todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(); let most = close, at = 0;
    for (let i = a + 1; i < b; i++) { const t = (i - a) / (b - a), off = toLine(pts[i], pts[a], pts[b]) + Math.abs(pts[i][2] - mix(pts[a][2], pts[b][2], t)) * 2; if (off > most) { most = off; at = i; } }
    if (at) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep.has(i));
}
/* ---------- what is on a page, as a list of things with a name (i) of their own. A change says which ones went and which ones came, so two tabs can change the same page and nothing of either is lost. ---------- */
/** Pages from before the names: the place in the list is the name. */
export const withNames = list => list.map((it, n) => (it.i ? it : { ...it, i: 'o' + n }));
/** Doing the same changes a second time makes no difference, and neither does one that was changed again since (was). */
export const applied = (list, changes) => {
  for (const { gone, come } of changes) { const out = new Set(gone); list = list.filter(it => !out.has(it.i)); const there = new Set(list.map(it => it.i)); const past = new Set(list.flatMap(it => it.was || [])); list.push(...come.filter(it => !there.has(it.i) && !past.has(it.i))); }
  return list;
};
/** A conversation that went on in two tabs: what is saved, with this tab's own items (n is their name) in it. What is new stands right after the item it follows here, and a new question after the answer that is already there, so each answer stays with its question. */
export const joined = (saved, mine, gone = new Set()) => {
  const out = saved.filter(m => !gone.has(m.n)); let last = -1;
  for (const m of mine) { const at = out.findIndex(x => x.n === m.n); if (at >= 0) { out[at] = m; last = at; continue; } if (m.role === 'user') while (out[last + 1]?.role === 'assistant') last++; out.splice(++last, 0, m); }
  return out;
};
export const pack = pts => pts.flatMap(([x, y, p]) => [Math.round(x * 10), Math.round(y * 10), Math.round(p * 100)]);
export const unpack = list => Array.from({ length: Math.floor(list.length / 3) }, (_, i) => [list[i * 3] / 10, list[i * 3 + 1] / 10, list[i * 3 + 2] / 100]);

/** How far a point is from the line between two others. */
function toLine(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy, t = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
const turned = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** How close two short lines come to each other: 0 when they cross. */
function between(a, b, c, d) { return turned(a, b, c) * turned(a, b, d) < 0 && turned(c, d, a) * turned(c, d, b) < 0 ? 0 : Math.min(toLine(a, c, d), toLine(b, c, d), toLine(c, a, b), toLine(d, a, b)); }

/* ---------- how it looks: the d of an SVG path, also for a canvas (Path2D) ---------- */
const curve = (pts, shut) => {
  const mid = (a, b) => `${n1((a[0] + b[0]) / 2)} ${n1((a[1] + b[1]) / 2)}`, all = shut ? [...pts, pts[0], pts[1]] : pts; let d = shut ? `M${mid(pts[0], pts[1])}` : `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
  for (let i = 1; i < all.length - 1; i++) d += `Q${n1(all[i][0])} ${n1(all[i][1])} ${mid(all[i], all[i + 1])}`;
  return shut ? d + 'Z' : `${d}L${n1(pts.at(-1)[0])} ${n1(pts.at(-1)[1])}`;
};
/** Two more points near the ends of every long piece, so that a corner is only round right at the corner. */
const firm = (pts, near) => pts.flatMap((p, i) => { const q = pts[i - 1], l = q ? far(p, q) : 0; if (l < near * 3) return [p]; const at = t => p.map((v, j) => mix(q[j], v, t)); return [at(near / l), at(1 - near / l), p]; });
const dot = (p, r) => `M${n1(p[0] - r)} ${n1(p[1])}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0Z`;
/** A pen line: the outline around it, thicker where the pen was pressed harder, with round ends and corners. */
export function outline(pts, size) {
  const thick = p => size / 2 * (0.45 + 1.1 * p);
  pts = pts.filter((p, i) => !i || far(p, pts[i - 1]) > 0.05);
  if (pts.length < 2 || pts.reduce((sum, p, i) => sum + (i ? far(p, pts[i - 1]) : 0), 0) < 0.6) return pts.length ? dot(pts[0], thick(Math.max(0.5, pts[0][2])) * 1.15) : '';
  pts = firm(pts, Math.max(2, size * 0.7));
  const way = pts.map((p, i) => { const a = pts[Math.min(i, pts.length - 2)], b = pts[Math.min(i, pts.length - 2) + 1], l = far(a, b); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const left = [], right = [], round = (at, r, from, sweep, steps = 6) => Array.from({ length: steps + 1 }, (_, k) => { const t = from + sweep * k / steps; return [at[0] + r * Math.cos(t), at[1] + r * Math.sin(t)]; });
  const add = (list, p, dir) => { const last = list.at(-1); if (!last || ((p[0] - last[0]) * dir[0] + (p[1] - last[1]) * dir[1]) > 0.02) list.push(p); };       // on the inner side of a bend the edge must not run backwards
  pts.forEach((p, i) => {
    const r = thick(p[2]), a = way[Math.max(0, i - 1)], b = way[i], same = a[0] * b[0] + a[1] * b[1];
    if (i && i < pts.length - 1 && same < 0.25) {                                                       // a sharp corner: once around its outer side
      const side = a[0] * b[1] - a[1] * b[0] > 0 ? 1 : -1, from = Math.atan2(a[1], a[0]) - side * Math.PI / 2, sweep = side * Math.acos(Math.max(-1, Math.min(1, same)));
      (side > 0 ? left : right).push(...round(p, r, from, sweep)); (side > 0 ? right : left).push([p[0], p[1]]); return;
    }
    let x = a[0] + b[0], y = a[1] + b[1]; const l = Math.hypot(x, y) || 1; x /= l; y /= l;
    add(left, [p[0] + y * r, p[1] - x * r], [x, y]); add(right, [p[0] - y * r, p[1] + x * r], [x, y]);
  });
  const first = Math.atan2(way[0][1], way[0][0]), end = Math.atan2(way.at(-1)[1], way.at(-1)[0]);
  return curve([...left, ...round(pts.at(-1), thick(pts.at(-1)[2]), end - Math.PI / 2, Math.PI), ...right.reverse(), ...round(pts[0], thick(pts[0][2]), first + Math.PI / 2, Math.PI)], true);
}
/** { d, wide }: with wide it is a line to stroke (highlighter), without it a shape to fill (pen). */
export const shape = ({ k, s, pts }) => (k === 'marker' ? { d: pts.length > 1 ? curve(firm(pts, 4)) : `M${n1(pts[0][0])} ${n1(pts[0][1])}h.1`, wide: s } : { d: outline(pts, s) });

/* ---------- the eraser: it went from a to b and is r wide on each side ---------- */
export function touches({ pts, s }, a, b, r) { const reach = r + s / 2; return pts.length === 1 ? toLine(pts[0], a, b) < reach : pts.some((p, i) => i && between(pts[i - 1], p, a, b) < reach); }
/** Takes out only the part under the eraser. Returns what is left, as a list of lines. */
export function rub({ pts }, a, b, r) {
  const fine = []; pts.forEach((p, i) => { const q = pts[i - 1], steps = q ? Math.ceil(far(p, q) / 2) : 1; for (let k = 1; k <= steps; k++) fine.push(q ? p.map((v, j) => mix(q[j], v, k / steps)) : p); });
  const left = [[]]; for (const p of fine) if (toLine(p, a, b) < r) { if (left.at(-1).length) left.push([]); } else left.at(-1).push(p);
  return left.filter(l => l.length > 1).map(l => simplify(l));
}
/** Makes a hand-drawn line straight, and level or upright when it nearly is. */
export function straight(from, to) {
  let [x, y] = to; const dx = Math.abs(x - from[0]), dy = Math.abs(y - from[1]); if (dy < dx * 0.07) y = from[1]; else if (dx < dy * 0.07) x = from[0];
  return [[from[0], from[1], 0.5], [x, y, 0.5]];
}

/** The lines of a text exactly as the browser broke them. */
export function rowsOf(el) { const rows = [], range = document.createRange(), walk = document.createTreeWalker(el, 4); for (let t; (t = walk.nextNode());) for (let i = 0; i < t.length; i++) { range.setStart(t, i); range.setEnd(t, i + 1); const boxes = [...range.getClientRects()], r = boxes.findLast(b => b.width) || boxes.at(-1) || { height: 0 }, row = rows.at(-1);      /* Safari also counts the end of the line before */ if (t.data[i] === '\n' || !r.height) continue; if (row && Math.abs(row[1].top - r.top) < r.height / 2) { row[0] += t.data[i]; row[1] = { left: Math.min(row[1].left, r.left), top: row[1].top, bottom: row[1].bottom }; } else rows.push([t.data[i], { left: r.left, top: r.top, bottom: r.bottom }]); } return rows; }

/* ---------- a PDF of pictures, one on each page ---------- */
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };
/** The letters of a line from the left to the right, as they stand on the page: that is how a PDF has Arabic, and a reader turns it round again. turned: the whole line begins on the right.
 *  It follows the rules of Unicode as far as a note needs them: words and numbers in Latin letters keep their order, and what stands between two words of one direction goes along with them. */
export function asSeen(text, turned) {
  const signs = text.match(/\P{M}\p{M}*|\p{M}+/gu) || [], n = signs.length, base = turned ? 'R' : 'L';
  const kind = signs.map(c => (/^[\u0590-\u08ff\ufb1d-\ufefc]/.test(c) && /^\p{L}/u.test(c) ? 'R' : /^\p{N}/u.test(c) ? 'N' : /^\p{L}/u.test(c) ? 'L' : 'O'));
  for (let i = 1; i < n - 1; i++) if ('.,:/'.includes(signs[i]) && kind[i - 1] === 'N' && kind[i + 1] === 'N') kind[i] = 'N';
  let last = base; for (let i = 0; i < n; i++) if (kind[i] === 'N') kind[i] = last === 'R' ? 'E' : 'L'; else if (kind[i] !== 'O') last = kind[i];          // E: a number among Arabic words
  const side = k => (k < 0 || k >= n ? base : kind[k] === 'E' ? 'R' : kind[k]);
  for (let i = 0; i < n; i++) if (kind[i] === 'O') { let end = i; while (kind[end] === 'O') end++; const as = side(i - 1) === side(end) ? side(end) : base; for (; i < end; i++) kind[i] = as; }
  const level = kind.map(k => (k === 'R' ? 1 : turned || k === 'E' ? 2 : 0)); let order = signs.map((_, i) => i);
  for (const l of [2, 1]) for (let i = 0; i < n; i++) if (level[order[i]] >= l) { let end = i; while (end < n && level[order[end]] >= l) end++; order = [...order.slice(0, i), ...order.slice(i, end).reverse(), ...order.slice(end)]; i = end; }
  return order.map(i => (kind[i] === 'R' ? [...signs[i]].reverse().map(c => MIRROR[c] || c).join('') : signs[i])).join('');
}
/** pages: [{ jpeg: Uint8Array, w, h, words }]. words: what can be read on it, [{ text, x, y, size, wide }] in widths of the page. They lie behind the picture, unseen, so that the text can be searched and copied. Returns the parts of the file. */
export function pdf(pages) {
  const words = pages.some(p => p.words?.length);
  const text = new TextEncoder(), parts = [], at = []; let size = 0;
  const put = x => { const b = typeof x === 'string' ? text.encode(x) : x; parts.push(b); size += b.length; }, object = (n, ...body) => { at[n] = size; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
  // The letters of a text are its own numbers in UTF-16, and the map says so. Nothing is drawn with this font, so no letter shapes are needed, and every language can be searched
  const font = 3 + pages.length * 3, hex = s => [...s].map(c => (c.length > 1 ? 32 : c.charCodeAt(0)).toString(16).padStart(4, '0')).join(''), two = n => n.toString(16).padStart(2, '0');
  const blocks = [0, 86, 172].map(from => { const rows = Array.from({ length: Math.min(86, 256 - from) }, (_, k) => two(from + k)).filter(b => !/^d[89a-f]$/.test(b)); return `${rows.length} beginbfrange\n${rows.map(b => `<${b}00> <${b}ff> <${b}00>`).join('\n')}\nendbfrange`; }).join('\n');
  const map = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n${blocks}\nendcmap CMapName currentdict /CMap defineresource pop end end`;
  put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>'); object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach(({ jpeg, w, h }, i) => {
    const n = 3 + i * 3, tall = Math.round(5950 * h / w) / 10, n1 = v => Math.round(v * 5950) / 10;
    const place = x => `1 0 0 1 ${n1(x.x)} ${Math.round((tall - n1(x.y) - n1(x.size) * .35) * 10) / 10} Tm`, readable = (pages[i].words || []).filter(x => x.wide > 0 && x.text.trim());
    const show = `${readable.length ? `BT 3 Tr ${readable.map(x => `/F ${n1(x.size)} Tf ${Math.round(x.wide / (x.size * .5 * [...x.text].length) * 100)} Tz ${place(x)} <${hex(asSeen(x.text, x.turned))}> Tj`).join(' ')} ET ` : ''}q 595 0 0 ${tall} 0 0 cm /P Do Q`;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${tall}] /Resources << /XObject << /P ${n + 1} 0 R >>${words ? ` /Font << /F ${font} 0 R >>` : ''} >> /Contents ${n + 2} 0 R >>`);
    object(n + 1, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    object(n + 2, `<< /Length ${show.length} >>\nstream\n${show}\nendstream`);
  });
  if (words) {
    object(font, `<< /Type /Font /Subtype /Type0 /BaseFont /Helvetica /Encoding /Identity-H /DescendantFonts [${font + 1} 0 R] /ToUnicode ${font + 3} 0 R >>`);
    object(font + 1, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Helvetica /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 500 /FontDescriptor ${font + 2} 0 R >>`);
    object(font + 2, '<< /Type /FontDescriptor /FontName /Helvetica /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 80 >>');
    object(font + 3, `<< /Length ${map.length} >>\nstream\n${map}\nendstream`);
  }
  const start = size; put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return parts;
}
