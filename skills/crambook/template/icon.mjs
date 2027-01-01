// Draws the icon for the home screen: the short name of the course on a yellow marker, like the small icon in the tab. An iPhone wants a real picture, so this makes a PNG without any package.
import { deflateSync } from 'node:zlib';

// Letters as lines, 10 high. M: go to, L: line, C: curve
const ROUND = 'M3.5 0C5.8 0 7 1.9 7 5C7 8.1 5.8 10 3.5 10C1.2 10 0 8.1 0 5C0 1.9 1.2 0 3.5 0', P = 'M0 10L0 0L3.2 0C5 0 6 1.1 6 2.9C6 4.7 5 5.8 3.2 5.8L0 5.8', LETTERS = {
  0: 'M3 0C5 0 6 1.6 6 5C6 8.4 5 10 3 10C1 10 0 8.4 0 5C0 1.6 1 0 3 0', 1: 'M0 2L2.2 0L2.2 10', 2: 'M.2 2.6C.2 .9 1.4 0 3 0C4.7 0 5.8 1 5.8 2.7C5.8 5 .2 8 .2 10L6 10', 3: 'M.4 1.6C.9 .6 1.8 0 3 0C4.6 0 5.6 1 5.6 2.5C5.6 4 4.5 4.8 2.6 4.8C4.8 4.8 6 5.8 6 7.4C6 9 4.7 10 3 10C1.6 10 .6 9.3 .1 8.2',
  4: 'M4.6 10L4.6 0L0 7L6 7', 5: 'M5.4 0L1 0L.6 4.6C1.3 4 2.1 3.8 3 3.8C4.8 3.8 6 5 6 6.8C6 8.7 4.8 10 2.9 10C1.6 10 .6 9.4 0 8.4', 6: 'M5.2 .8C4.6 .2 3.9 0 3.2 0C1 0 0 2.2 0 5.6C0 8.4 1.1 10 3 10C4.8 10 6 8.7 6 6.9C6 5.1 4.8 3.9 3.1 3.9C1.6 3.9 .5 4.7 0 6',
  7: 'M0 0L6 0L2 10', 8: 'M3 4.7C1.4 4.7 .5 3.7 .5 2.4C.5 1 1.4 0 3 0C4.6 0 5.5 1 5.5 2.4C5.5 3.7 4.6 4.7 3 4.7C1.2 4.7 0 5.8 0 7.3C0 9 1.2 10 3 10C4.8 10 6 9 6 7.3C6 5.8 4.8 4.7 3 4.7', 9: 'M.8 9.2C1.4 9.8 2.1 10 2.8 10C5 10 6 7.8 6 4.4C6 1.6 4.9 0 3 0C1.2 0 0 1.3 0 3.1C0 4.9 1.2 6.1 2.9 6.1C4.4 6.1 5.5 5.3 6 4',
  A: 'M0 10L3 0L6 10M1.1 6.6L4.9 6.6', B: 'M0 0L0 10L3.3 10C5 10 6 9 6 7.3C6 5.7 5 4.8 3.3 4.8L0 4.8M3.2 4.8C4.7 4.8 5.5 3.8 5.5 2.4C5.5 .9 4.7 0 3.2 0L0 0', C: 'M6 1.8C5.3 .6 4.3 0 3.2 0C1.2 0 0 1.9 0 5C0 8.1 1.2 10 3.2 10C4.3 10 5.3 9.4 6 8.2', D: 'M0 0L0 10L2.4 10C4.7 10 6 8.2 6 5C6 1.8 4.7 0 2.4 0L0 0',
  E: 'M5.2 0L0 0L0 10L5.2 10M0 4.8L4.6 4.8', F: 'M5.2 0L0 0L0 10M0 4.8L4.6 4.8', G: 'M5.9 1.8C5.2 .6 4.3 0 3.2 0C1.2 0 0 1.9 0 5C0 8.1 1.2 10 3.2 10C4.9 10 6 8.9 6 7L6 5.4L3.5 5.4', H: 'M0 0L0 10M6 0L6 10M0 4.8L6 4.8', I: 'M0 0L0 10', J: 'M4.5 0L4.5 7.4C4.5 9.1 3.7 10 2.3 10C1.1 10 .3 9.3 0 8.2',
  K: 'M0 0L0 10M5.6 0L0 6M1.9 4.2L6 10', L: 'M0 0L0 10L5 10', M: 'M0 10L0 0L3.5 6.4L7 0L7 10', N: 'M0 10L0 0L6 10L6 0', O: ROUND, P, Q: ROUND + 'M4.4 7.4L6.8 10.2', R: P + 'M3.2 5.8L6 10', S: 'M5.6 1.7C5 .6 4.1 0 2.9 0C1.3 0 .3 1 .3 2.4C.3 3.9 1.4 4.4 3 4.8C4.7 5.2 6 5.8 6 7.5C6 9 4.8 10 3 10C1.6 10 .5 9.4 0 8.2',
  T: 'M0 0L6 0M3 0L3 10', U: 'M0 0L0 6.6C0 8.8 1.1 10 3 10C4.9 10 6 8.8 6 6.6L6 0', V: 'M0 0L3 10L6 0', W: 'M0 0L2 10L4 2L6 10L8 0', X: 'M0 0L6 10M6 0L0 10', Y: 'M0 0L3 5L6 0M3 5L3 10', Z: 'M0 0L6 0L0 10L6 10', '-': 'M0 5.2L3 5.2' };
/** The straight pieces of a letter: [x, y, x, y]. */
function pieces(path) {
  const out = []; let at = [0, 0];
  for (const [, what, rest] of path.matchAll(/([MLC])([^MLC]+)/g)) {
    const n = rest.trim().split(/[\s,]+/).map(Number);
    if (what === 'C') for (let i = 1, from = at; i <= 10; i++) { const t = i / 10, u = 1 - t, p = k => u ** 3 * from[k] + 3 * u * u * t * n[k] + 3 * u * t * t * n[2 + k] + t ** 3 * n[4 + k], to = [p(0), p(1)]; out.push([...at, ...to]); at = to; }
    else { if (what === 'L') out.push([...at, ...n]); at = n; }
  }
  return out;
}
/** The whole word, in letters of height 1, around (0, 0). A name with other letters gets three lines of writing instead. */
function word(text) {
  const signs = [...text.toUpperCase()].filter(c => LETTERS[c]); if (!signs.length) return { wide: 1.6, lines: [[-.8, -.4, .8, -.4], [-.8, 0, .5, 0], [-.8, .4, .7, .4]] };
  let x = 0; const lines = []; for (const c of signs) { const p = pieces(LETTERS[c]); for (const [a, b, d, e] of p) lines.push([x + a / 10, b / 10 - .5, x + d / 10, e / 10 - .5]); x += Math.max(...p.map(s => Math.max(s[0], s[2]))) / 10 + .3; }
  const wide = x - .3; return { wide, lines: lines.map(([a, b, c, d]) => [a - wide / 2, b, c - wide / 2, d]) };
}
const far = (x, y, [a, b, c, d]) => { const u = c - a, v = d - b, t = u || v ? Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v))) : 0; return Math.hypot(x - a - t * u, y - b - t * v); };

/** A square PNG with this many pixels on a side. Phones round its corners themselves. `scale` below 1 leaves more room around the word: Android shows only the middle two thirds of a "maskable" icon. */
export function icon(text, size, scale = 1) {
  const { wide, lines } = word(text), high = Math.min(.29, .62 / wide), thick = high * .095, px = 1 / size / scale, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
  const back = [67, 56, 202], marker = [255, 216, 77], white = [255, 255, 255], rows = Buffer.alloc((size * 3 + 1) * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5 - size / 2) * px, y = (j + .5 - size / 2) * px, bar = Math.max(Math.abs(x) - .34, Math.abs(y - .085) - .085) - .012; let c = mix(back, marker, .5 - bar / px);
    if (Math.abs(y) < high * .5 + .06 && Math.abs(x) < wide * high / 2 + .06) { let d = 1; for (const l of lines) d = Math.min(d, far(x / high, y / high, l)); d = d * high - thick; c = mix(mix(c, back, .5 - (d - .028) / px), white, .5 - d / px); }
    rows.set(c.map(Math.round), j * (size * 3 + 1) + 1 + i * 3);
  }
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), sum = b => { let v = 0xffffffff; for (const x of b) v = table[(v ^ x) & 255] ^ (v >>> 8); return (v ^ 0xffffffff) >>> 0; };
  const part = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(sum(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size); head.writeUInt32BE(size, 4); head.set([8, 2], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
