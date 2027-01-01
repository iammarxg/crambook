// Every note on the pages of one PDF, to print or to keep: the words as they stand on the sheet, and what was drawn around them.
// The browser breaks the lines once more, unseen and as wide as on the sheet, so a circle is still around the same word. Then each page is drawn like a picture, with its words behind it, so that they can be searched and copied.
import { h } from './util.js';
import { course } from './data.js';
import { shape, rowsOf } from './ink.js';
import { bytes } from './offerpdf.js';

// A4 at 96 points to the inch. SMALL: on paper the letters may be a little smaller than on a screen
const W = 794, H = 1123, SIDE = 60, TOP = 56, END = H - 64, SMALL = .88, SHARP = 2, NARROW = 380, PAD = 14;                    // PAD: the room around the words on the sheet
const INK = { black: '#1c2130', blue: '#4338ca', red: '#b0342a', green: '#0f7450' }, MUTED = '#5b6270';          // the light colours, also from the dark mode

/** notes: [{ title, text, wrap, size, lines: [{ c, pts }] }]. unit: pixels for one unit of a drawing, thick: how thick a line is. Returns what comes on each page. */
function layOut(notes, unit, thick) {
  const box = h('div.pad-mirror.noted'), stage = h('div.noted-stage', { 'aria-hidden': 'true' }, box); document.body.append(stage);
  const pages = []; let page, y = 0; const fresh = () => { pages.push(page = []); y = TOP; }, look = getComputedStyle(box);
  fresh(); page.push({ say: `${course.code} ${course.exam}: my notes`, x: SIDE, y: y + 14, font: 'bold 24px', color: INK.black }); y += 52;
  for (const note of notes) {
    const wide = note.lines.length ? note.wrap || NARROW : (W - 2 * SIDE) / SMALL + 2 * PAD; box.style.width = wide + 'px'; box.style.setProperty('--letters', note.lines.length && note.size ? note.size + 'px' : ''); const font = `${look.fontSize} ${look.fontFamily}`; box.replaceChildren(...note.text.replace(/\s+$/, '').split('\n').map(line => h('div', { dir: 'auto' }, line || h('br'))));
    const zero = box.getBoundingClientRect(), rows = [...box.children].flatMap(el => rowsOf(el).map(([text, r]) => ({ text, dir: getComputedStyle(el).direction, x: r.left - zero.left, top: r.top - zero.top, end: r.bottom - zero.top })));
    const lines = note.lines.map(l => { const xs = l.pts.map(p => p[0]), ys = l.pts.map(p => p[1]), edge = thick / 2; return { d: shape({ k: 'pen', s: thick, pts: l.pts }).d, color: INK[l.c] || INK.black, right: (Math.max(...xs) + edge) * unit, top: Math.max(0, Math.min(...ys) - edge) * unit, end: (Math.max(...ys) + edge) * unit }; });
    const all = [...rows, ...lines], tall = Math.max(0, ...all.map(x => x.end)), fits = END - TOP - 44; let s = Math.min(SMALL, (W - 2 * SIDE) / Math.max(wide - 2 * PAD, ...lines.map(l => l.right - PAD)));
    if (lines.length && tall * s > fits && tall * s < fits * 1.25) s = fits / tall;          // a little smaller, and it is not cut
    /** Where the page ends that begins at from, when the piece stands at y: between two lines of text, and never in a drawing, unless that is taller than a page. from: nothing fits. */
    const cut = (from, y) => {
      const room = from + (END - y) / s; if (tall <= room) return tall;
      const gaps = all.map(x => x.top).filter(t => t > from + 1 && t <= room && !all.some(x => x.top < t - .5 && x.end > t + 3)); if (gaps.length) return Math.max(...gaps);
      // what stands in the way would fit on a page of its own: then there. A taller one begins here
      if (y > TOP + 60 && (Math.max(...all.filter(x => x.top < room && x.end > room).map(x => x.end), room) - from) * s < fits) return from;
      if (!rows.some(r => r.top < room - .5 && r.end > room + 3)) return room;
      const between = rows.map(r => r.top).filter(t => t > from + 1 && t <= room && !rows.some(r => r.top < t - .5 && r.end > t + 3)); return between.length ? Math.max(...between) : room;          // the drawing goes on over the next page, the words are never cut
    };
    if (y + 100 > END || cut(0, y + 38) === 0) fresh();
    page.push({ say: note.title, x: SIDE, y: y + 14, font: 'bold 19px', color: INK.black, line: y > TOP + 60 }); y += 38;
    for (let from = 0; from < tall;) {
      const to = cut(from, y); page.push({ rows: rows.filter(r => r.top >= from - 1 && r.top < to - 1), lines: lines.filter(l => l.end > from && l.top < to), from, to, y, s, unit, font });
      y += (to - from) * s; from = to; if (from < tall) fresh();
    }
    y += 34;
  }
  stage.remove(); return pages;
}

/** The pages for pdf(). tell(at, of): which one is being drawn, false to stop. */
export async function notePages(notes, { unit, thick }, tell) {
  const family = getComputedStyle(document.body).fontFamily; await Promise.all(['', 'bold '].map(w => document.fonts?.load(`${w}17px ${family}`))).catch(() => {});
  const pages = layOut(notes, unit, thick), out = [], c = h('canvas', { width: W * SHARP, height: H * SHARP }), g = c.getContext('2d');
  for (const [i, parts] of pages.entries()) {
    if (!await tell(i + 1, pages.length)) return null; const words = [];
    g.setTransform(SHARP, 0, 0, SHARP, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    const wideAs = w => { g.font = `${w}20px ${family}`; return g.measureText('My notes').width; }, faint = wideAs('bold ') === wideAs('');          // Safari draws no bold letters here
    const say = (text, x, y, font, color, dir = 'ltr', k = 1) => { g.font = font; g.fillStyle = color; g.direction = dir; g.textAlign = 'left'; g.fillText(text, x, y); if (faint && /bold/.test(font)) { g.strokeStyle = color; g.lineWidth = .7; g.strokeText(text, x, y); } return g.measureText(text).width * k; };
    for (const p of parts) {
      if (p.say) {
        if (p.line) { g.fillStyle = '#dfe1da'; g.fillRect(SIDE, p.y - 30, W - 2 * SIDE, 1); }
        const turned = /^[^A-Za-z]*[\u0590-\u08ff]/.test(p.say), most = W - 2 * SIDE; let text = p.say; g.font = `${p.font} ${family}`; while (g.measureText(text).width > most) text = text.slice(0, -2).trimEnd() + '…';
        const x = turned ? W - SIDE - g.measureText(text).width : p.x; words.push({ text, x, y: p.y, size: parseFloat(p.font.match(/[\d.]+px/)), wide: say(text, x, p.y, g.font, p.color, turned ? 'rtl' : 'ltr'), turned }); continue;
      }
      g.save(); g.beginPath(); g.rect(0, p.y - 2, W, (p.to - p.from) * p.s + 4); g.clip(); g.translate(SIDE - PAD * p.s, p.y - p.from * p.s); g.scale(p.s, p.s);
      for (const r of p.rows) { const mid = (r.top + r.end) / 2, size = parseFloat(p.font.match(/([\d.]+)px/)); words.push({ text: r.text, x: SIDE + (r.x - PAD) * p.s, y: p.y + (mid - p.from) * p.s, size: size * p.s, wide: say(r.text, r.x, mid, p.font, INK.black, r.dir, p.s), turned: r.dir === 'rtl' }); }
      g.scale(p.unit, p.unit); for (const l of p.lines) { g.fillStyle = l.color; g.fill(new Path2D(l.d)); } g.restore();
    }
    const at = `${i + 1} of ${pages.length}`; g.font = `13px ${family}`; say(at, (W - g.measureText(at).width) / 2, H - 34, g.font, MUTED);
    out.push({ jpeg: bytes(c.toDataURL('image/jpeg', .82)), w: c.width, h: c.height, words: words.map(x => ({ ...x, x: x.x / W, y: x.y / W, size: x.size / W, wide: x.wide / W })) });
  }
  return out;
}
