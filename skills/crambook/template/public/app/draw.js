// Ready-made diagrams for topics (see "Diagrams" in references/writing.md). Each returns an SVG for figure(svg, caption).
// They measure their own text, so labels never leave their boxes, and use the theme's colours, so they work in dark mode.
import { esc } from './kit.js';

const W = 400, LINE = 16, CHAR = 6.9;                                  // drawn 400 wide: 13px text stays readable on a phone
let made = 0;
const wrap = (text, width) => { const out = ['']; for (const w of String(text).split(' ')) { const s = out.at(-1); if (s && (s.length + 1 + w.length) * CHAR > width) out.push(w); else out[out.length - 1] = s ? s + ' ' + w : w; } return out; };
const write = (x, y, s, { anchor = 'middle', colour = 'ink', size = 13, bold, halo } = {}) => `<text x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" text-anchor="${anchor}" font-size="${size}"${bold ? ' font-weight="700"' : ''} style="fill:var(--${colour})${halo ? ';paint-order:stroke;stroke:var(--bg);stroke-width:5px;stroke-linejoin:round' : ''}">${esc(s)}</text>`;
const middle = (x, y, lines, o) => lines.map((s, i) => write(x, y + (i - (lines.length - 1) / 2) * LINE + 4.5, s, o)).join('');
const tall = lines => lines.length * LINE + 20;
const rect = (x, y, w, h, strong) => `<rect x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" width="${+w.toFixed(1)}" height="${+h.toFixed(1)}" rx="8" stroke-width="1.5" style="fill:var(--${strong ? 'pen-soft' : 'sheet'});stroke:var(--${strong ? 'pen' : 'line-strong'})"/>`;
const path = (d, arrow, { colour = 'muted', wide = 1.5, dashed } = {}) => `<path d="${d}" fill="none" stroke-width="${wide}"${dashed ? ' stroke-dasharray="7 4"' : ''} style="stroke:var(--${colour})"${arrow ? ` marker-end="url(#${arrow})"` : ''}/>`;
function svg(height, label, inner) {
  const id = 'draw' + ++made, head = `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" style="fill:var(--muted)"/></marker></defs>`;
  return `<svg viewBox="0 0 ${W} ${Math.ceil(height)}" role="img" aria-label="${esc(label)}" font-size="13">${head}${inner(id)}</svg>`;
}
const need = (name, list, from, to) => { if (!Array.isArray(list) || list.length < from || list.length > to) throw new Error(`${name}() needs ${from} to ${to} items`); };

/** Things that happen one after the other. 2 to 8 short labels; [label, true] makes a box stand out. */
export function flow(label, items) {
  need('flow', items, 2, 8);
  const list = items.map(i => [].concat(i)), per = list.length <= 3 ? list.length : list.length === 4 ? 2 : 3, gap = 30, w = (W - 4 - gap * (per - 1)) / per;
  const lines = list.map(([s]) => wrap(s, w - 14)), h = Math.max(...lines.map(tall)), at = i => { const row = Math.floor(i / per), k = i % per; return [2 + (row % 2 ? per - 1 - k : k) * (w + gap), 2 + row * (h + gap), row]; };   // every second row runs back, so the arrow always has a short way
  return svg(at(list.length - 1)[1] + h + 2, label, id => list.map(([, strong], i) => {
    const [x, y, row] = at(i), next = i + 1 < list.length && at(i + 1), back = row % 2;
    return rect(x, y, w, h, strong) + middle(x + w / 2, y + h / 2, lines[i]) + (!next ? '' : next[2] === row ? path(back ? `M${x - 3} ${y + h / 2}H${next[0] + w + 3}` : `M${x + w + 3} ${y + h / 2}H${next[0] - 3}`, id) : path(`M${x + w / 2} ${y + h + 3}V${next[1] - 3}`, id));
  }).join(''));
}

/** Things that go round and start again. 3 to 6 short labels, with an optional word in the middle. */
export function cycle(label, items, centre = '') {
  need('cycle', items, 3, 6);
  const n = items.length, w = n > 4 ? 108 : 118, lines = items.map(s => wrap(s, w - 14)), hs = lines.map(tall), H = Math.max(n > 5 ? 300 : 230, 190 + Math.max(...hs)), rx = W / 2 - w / 2 - 4, ry = H / 2 - Math.max(...hs) / 2 - 4;
  const spot = items.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [W / 2 + rx * Math.cos(a), H / 2 + ry * Math.sin(a)]; });
  const edge = ([x, y], h, [tx, ty]) => { const dx = tx - x, dy = ty - y, k = Math.min((w / 2 + 5) / (Math.abs(dx) || 1e-6), (h / 2 + 5) / (Math.abs(dy) || 1e-6)); return `${(x + dx * k).toFixed(1)} ${(y + dy * k).toFixed(1)}`; };
  return svg(H, label, id => spot.map((p, i) => { const j = (i + 1) % n; return path(`M${edge(p, hs[i], spot[j])}L${edge(spot[j], hs[j], p)}`, id); }).join('') + spot.map(([x, y], i) => rect(x - w / 2, y - hs[i] / 2, w, hs[i]) + middle(x, y, lines[i])).join('') + (centre ? middle(W / 2, H / 2, wrap(centre, 100), { colour: 'pen', bold: true }) : ''));
}

/** One thing that splits into 2 to 4 kinds. A child is a label, or [label, ['what', 'is', 'in it']]. */
export function tree(label, root, children) {
  need('tree', children, 2, 4);
  const list = children.map(c => Array.isArray(c) ? c : [c, []]), n = list.length, gap = 10, w = (W - 4 - gap * (n - 1)) / n, lines = list.map(([s]) => wrap(s, w - 12)), h = Math.max(...lines.map(tall)), top = wrap(root, 210), rh = tall(top), rw = Math.min(230, Math.max(...top.map(s => s.length)) * CHAR + 30), y = rh + 38;
  const under = list.map(([, subs = []]) => subs.map(s => wrap(s, w - 4))), deep = Math.max(...under.map(u => u.reduce((sum, l) => sum + l.length * LINE + 5, 0)));
  return svg(y + h + (deep ? deep + 14 : 2), label, () => rect(W / 2 - rw / 2, 2, rw, rh, true) + middle(W / 2, 2 + rh / 2, top, { bold: true }) + list.map((_, i) => {
    const x = 2 + i * (w + gap), mid = x + w / 2; let ty = y + h + 20;
    return path(`M${W / 2} ${rh + 2}V${rh + 20}H${mid}V${y}`) + rect(x, y, w, h) + middle(mid, y + h / 2, lines[i]) + under[i].map(l => { const s = l.map((t, k) => write(mid, ty + k * LINE, t, { colour: 'muted', size: 12 })).join(''); ty += l.length * LINE + 5; return s; }).join('');
  }).join(''));
}

/** Levels, lowest first. 3 to 6 of [name, a few words]. The highest is drawn on top. */
export function stairs(label, levels) {
  need('stairs', levels, 3, 6);
  const n = levels.length, inset = 24, rows = levels.map((l, i) => { const [name, about = ''] = [].concat(l), x = i * inset; return { name, x, about: wrap(about, W - x - 62) }; }), hs = rows.map(r => 32 + (r.about[0] ? r.about.length * LINE + 2 : 0));
  let y = hs.reduce((a, b) => a + b + 4, 0);
  return svg(y + 2, label, () => rows.map((r, i) => { y -= hs[i] + 4; const top = y + 2;
    return rect(r.x + 2, top, W - r.x - 4, hs[i], i === n - 1) + write(r.x + 24, top + 21, String(i + 1), { colour: 'pen', bold: true, size: 15 }) + write(r.x + 46, top + 21, r.name, { anchor: 'start', bold: true }) + (r.about[0] ? r.about.map((s, k) => write(r.x + 46, top + 21 + (k + 1) * LINE, s, { anchor: 'start', colour: 'muted', size: 12 })).join('') : ''); }).join(''));
}

/** What runs when. bars: [name, from, to] in the order they start. One row when nothing overlaps (a CPU schedule), else a row for each (a project plan). today: a dotted upright line. */
export function timeline(label, bars, { unit = '', today } = {}) {
  need('timeline', bars, 2, 12);
  const start = Math.min(...bars.map(b => b[1])), end = Math.max(...bars.map(b => b[2])), one = bars.every((b, i) => !i || b[1] >= bars[i - 1][2]), names = one ? 0 : Math.min(130, Math.max(...bars.map(b => String(b[0]).length)) * CHAR + 14);
  const L = 12 + names, R = W - 14, at = v => L + (v - start) / (end - start) * (R - L), row = one ? 40 : 30, H = one ? row : bars.length * row; let last = -99;
  const ticks = [...new Set(bars.flatMap(b => [b[1], b[2]]))].sort((a, b) => a - b).filter(v => { const s = String(v).length * 7 + 6, x = at(v), ok = x - last >= s; if (ok) last = x; return ok; });
  return svg(H + (unit ? 42 : 26), label, () => bars.map(([name, a, b, strong], i) => { const x = at(a), w = at(b) - x, y = one ? 2 : i * row + 3, fits = String(name).length * CHAR < w - 4;
    if (!(b > a)) throw new Error(`timeline(): "${name}" must end after it starts`); if (one && !fits) throw new Error(`timeline(): "${name}" is too long for its bar. Use a shorter name`);
    return rect(x, y, w, one ? row : row - 6, one ? strong ?? i % 2 === 0 : strong ?? true) + (one ? write(x + w / 2, y + row / 2 + 4.5, name, { bold: true }) : write(2, y + 17, name, { anchor: 'start' })); }).join('') +
    (one ? '' : path(`M${L} 0V${H + 2}H${R}`)) + ticks.map(v => write(at(v), H + 18, String(v), { colour: 'muted', size: 12 })).join('') + (unit ? write((L + R) / 2, H + 36, unit, { colour: 'muted', size: 12 }) : '') + (today === undefined ? '' : path(`M${at(today)} 0V${H + 4}`, '', { dashed: true, colour: 'ink' })));
}

/** Lines on two axes. lines: [{ name, points: [[x, y], …], main?, dashed? }], x and y from 0 to 1. today: a dotted upright line at that x. */
export function graph(label, { x = 'time', y = '', lines, today }) {
  need('graph', lines, 1, 4);
  const L = 34, R = 300, T = 28, B = 210, px = v => +(L + v * (R - L)).toFixed(1), py = v => +(B - v * (B - T)).toFixed(1);
  const height = (l, x) => { const p = l.points, k = p.findIndex(q => q[0] >= x); return k < 1 ? p[k < 0 ? p.length - 1 : 0][1] : p[k - 1][1] + (p[k][1] - p[k - 1][1]) * (x - p[k - 1][0]) / (p[k][0] - p[k - 1][0]); };
  const top = (l, a, b) => lines.every(o => o === l || height(o, a) < b);                                       // the highest line's name goes to its left, clear of the others
  const ends = lines.map((l, i) => { const [a, b] = l.points.at(-1); return a < 0.8 && top(l, a, b) ? { i, x: px(a) - 9, y: py(b) - 8, side: 'end' } : { i, x: px(a) + 9, y: py(b), side: 'start' }; }).sort((a, b) => a.y - b.y); ends.forEach((e, k) => { for (const o of ends.slice(0, k)) if (Math.abs(o.x - e.x) < 100) e.y = Math.max(e.y, o.y + 17); });
  const smooth = p => { const s = p.slice(1).map((b, i) => (b[1] - p[i][1]) / (b[0] - p[i][0])), m = p.map((_, i) => (!i ? s[0] : i === s.length ? s[i - 1] : s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2));   // a curve that never goes past its points
    return p.map(([a, b], i) => { if (!i) return `M${px(a)} ${py(b)}`; const [c, d] = p[i - 1], t = (a - c) / 3; return `C${px(c + t)} ${py(d + m[i - 1] * t)} ${px(a - t)} ${py(b - m[i] * t)} ${px(a)} ${py(b)}`; }).join(''); };
  const colour = l => (l.main ? 'pen' : l.dashed ? 'muted' : 'ink');
  return svg(232, label, () => path(`M${L} ${T - 8}V${B}H${R + 8}`) + (today === undefined ? '' : path(`M${px(today)} ${T - 6}V${B}`, '', { colour: 'line-strong', dashed: true }) + write(px(today), B + 16, 'today', { size: 12 })) + write(R + 8, B + 16, x, { anchor: 'end', colour: 'muted', size: 12 }) + (y ? write(4, 12, y, { anchor: 'start', colour: 'muted', size: 12 }) : '') +
    lines.map(l => path(smooth(l.points), '', { colour: colour(l), wide: l.main ? 3 : 2.25, dashed: l.dashed })).join('') + ends.map(e => write(e.x, e.y + 4, lines[e.i].name, { anchor: e.side, halo: true, colour: colour(lines[e.i]), bold: lines[e.i].main })).join(''));
}
