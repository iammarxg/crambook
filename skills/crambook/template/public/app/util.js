// Small things that every file uses: building elements, icons, text and numbers, what is saved in this browser, the AI's Markdown.
import course from '../course/course.js';
import { esc, highlight, way, RTL } from './kit.js';
export { esc, way };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** h('button.btn', { onclick, 'aria-label': 'x' }, 'text', child) — strings are text; use html: '…' for markup. */
export function h(tag, props, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (name === 'button') el.type = 'button';
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { children.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' || k === 'class') el.setAttribute(k, k === 'class' ? `${el.className} ${v}`.trim() : v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...real(children));
  return el;
}
const real = list => list.flat(9).filter(c => c !== null && c !== undefined && c !== false);
/** Replaces what is inside el. Like h(), it skips empty children and opens up arrays. */
export const fill = (el, ...children) => el.replaceChildren(...real(children));

const PATHS = {
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', learn: 'M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.500 5.500-1.500 8-.5V18c-2.500-1-5.500-1-8 .5C9.500 17 6.500 17 4 18zM12 6v12.500',
  practice: 'M9 12l2.500 2.500L16 9.500M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', papers: 'M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4M9 12h6M9 16h6',
  filter: 'M4 5.500h16l-6.300 7.200v5.800l-3.400-1.800v-4z', sheet: 'M5 4h14v16H5zM5 9h14M11 9v11', spark: 'M12 3.500l1.900 5.100a2 2 0 0 0 1.200 1.200l5.100 1.900-5.100 1.900a2 2 0 0 0-1.200 1.200L12 20l-1.900-5.200a2 2 0 0 0-1.200-1.200l-5.100-1.900 5.100-1.900a2 2 0 0 0 1.200-1.200z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100', moon: 'M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z',
  key: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 12.200L19.500 3.700M16 7.200l2.800 2.800',
  hand: 'M8 13V5.500a1.500 1.500 0 0 1 3 0V11M11 10.500V4a1.500 1.500 0 0 1 3 0v6.500M14 10.500V5.500a1.500 1.500 0 0 1 3 0V13M17 9.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.500a6 6 0 0 1-4.600-2.200L3.500 14.500a1.600 1.600 0 0 1 2.300-2.200L8 14.500', pen: 'M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L8.500 19zM14.500 6l3.500 3.500', marker: 'M8 13l7-8.500a1.800 1.800 0 0 1 2.600-.2l2.100 2.100a1.800 1.800 0 0 1-.2 2.600L11 16M8 13l3 3-2 2H6l-1-1zM4 21h16',
  eraser: 'M9 20l-5-5a1.800 1.800 0 0 1 0-2.500L12.500 4a1.800 1.800 0 0 1 2.500 0l5 5a1.800 1.800 0 0 1 0 2.500L11.500 20M8.500 8l7.500 7.500M9 20h11', type: 'M5 7V5h14v2M12 5v14M9 19h6', undo: 'M9 14L4.500 9.500 9 5M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3', redo: 'M15 14l4.500-4.500L15 5M19.500 9.500H10a5.500 5.500 0 0 0 0 11h3', dots: 'M5 12a.6.6 0 1 0 1.200 0 .6.6 0 1 0-1.200 0M11.400 12a.6.6 0 1 0 1.200 0 .6.6 0 1 0-1.200 0M17.800 12a.6.6 0 1 0 1.200 0 .6.6 0 1 0-1.200 0', minus: 'M5 12h14', fit: 'M4 5v14M20 5v14M8 12h8M10.500 9.500L8 12l2.500 2.500M13.500 9.500L16 12l-2.500 2.500',
  devices: 'M4 5.500h13v3M4 5.500v9h8M2.500 18h10M15 11h6v9h-6z', slides: 'M3.5 5h17M5 5v10.500h14V5M12 15.500V19M8.500 20l3.500-2 3.500 2', larger: 'M14 4h6v6M20 4l-6.500 6.500M10 20H4v-6M4 20l6.500-6.500',
  chev: 'M6 9l6 6 6-6', check: 'M5 12.500l4.500 4.500L19 7.500', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', send: 'M12 19V5M6 11l6-6 6 6', stop: 'M8 8h8v8H8z', photo: 'M4 6h16v12H4zM4 15l4.500-4 4 4 2.500-2 5 4M15.500 10h.01',
  share: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-3.300 2.700-6 6-6s6 2.700 6 6M18 8v6M15 11h6', history: 'M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.700 0 2.800-1.100 3.700-2.600M13.300 9.600C14.200 8.100 15.300 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500', back: 'M14 6l-6 6 6 6', next: 'M10 6l6 6-6 6', menu: 'M4 7h16M4 12h16M4 17h10'
};
export const icon = (name, size = 20) => { const t = document.createElement('template'); t.innerHTML = `<svg class="i i-${name}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`; return t.content.firstChild; };

/* ---------- courses in Arabic, Hebrew and the like: what reads from right to left ---------- */
/** The direction of a small piece: 'rtl', or nothing, so that it follows what is around it. */
export const rtl = html => (way(html) === 'rtl' ? 'rtl' : null);
/** A block of its own, like a topic, a question or a list, reads the way these texts do. */
export const turn = (el, ...texts) => { el.dir = way(...texts); return latin(el); };
/** What has no such letters keeps its own order in there: "5 ms", "2 marks", an equation. Call it again after adding something. */
export function latin(el) {
  const facing = x => x.closest('[dir]')?.getAttribute('dir');
  if (facing(el) === 'rtl') for (const x of $$('*', el)) {
    if (x.closest('svg') || facing(x) !== 'rtl') continue;
    const equation = x.matches('.formula'), text = ((equation && x.firstElementChild) || x).textContent;
    if (RTL.test(text) || !/[\p{L}\d]/u.test(text)) continue;
    if (equation) $$('small', x).forEach(s => { s.dir = way(s.textContent); });
    if (equation || x.matches('.frac, .btn, .link, .chip')) x.dir = 'ltr'; else x.classList.add('latin');
  }
  return el;
}

/* ---------- saved in this browser, per course ---------- */
export const store = {
  spare: new Map(),          // the second copy had no room in localStorage
  /** What was saved, or the fallback when there is nothing, or something of another kind: a damaged entry must not keep the page from opening. */
  get(key, fallback) {
    try {
      const raw = this.spare.get(key)?.raw ?? localStorage.getItem(`${course.id}.${key}`), v = raw === null ? null : JSON.parse(raw), kind = x => (Array.isArray(x) ? 'list' : x === null ? 'nothing' : typeof x);
      return v === null || (fallback && typeof fallback === 'object' && kind(v) !== kind(fallback)) ? fallback : v;
    } catch { return fallback; }
  },
  /** false when there is no room. The second copy gets it all the same. */
  set(key, value) {
    const at = `${course.id}.${key}`, raw = JSON.stringify(value); let old = null, ok = true; try { old = localStorage.getItem(at); localStorage.setItem(at, raw); } catch { ok = false; }
    this.changed?.(key, old, ok ? null : raw); if (ok) this.spare.delete(key); return ok;
  },
  changed: null                                                                       // copy.js makes a second copy of what changed
};

/* ---------- random numbers for drills (build.mjs tests drills with the same source) ---------- */
export function random(seed = (Math.random() * 2 ** 31) | 0) {
  const next = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (a, b, step = 1) => a + step * Math.floor(next() * (Math.floor((b - a) / step) + 1)), pick: list => list[Math.floor(next() * list.length)] };
}
export function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Two decimals at most. A small number keeps the digits that say something: 0.0042, not 0. */
export const number = n => { const v = Number(n), size = Math.abs(v); return size < 1e-9 ? '0' : v.toLocaleString('en-US', size < 0.1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 }); };
export const plural = (n, one, many = one + 's') => `${number(n)} ${Math.abs(n) === 1 ? one : many}`;
export const plain = html => { const t = document.createElement('template'); t.innerHTML = String(html ?? '').replace(/<\/(?:li|p|t[dh]|div|h\d|small|figcaption)>|<br\s*\/?>/g, '$& '); t.content.querySelectorAll('svg').forEach(s => s.remove()); for (const s of t.content.querySelectorAll('sup')) s.replaceWith(/^\w$/.test(s.textContent) ? `^${s.textContent}` : `^(${s.textContent})`); for (const f of [...t.content.querySelectorAll('.frac')].reverse()) f.replaceWith(`(${f.children[0].textContent}) / (${f.children[1].textContent})`); return t.content.textContent.replace(/\s+/g, ' ').trim(); };

/* ---------- small, safe Markdown for AI text ---------- */
const SIGNS = { times: '×', cdot: '·', div: '÷', approx: '≈', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', sum: 'Σ', to: '→', rightarrow: '→', pm: '±' };     // when it writes LaTeX anyway
export function inline(s) {
  const kept = [];
  const keep = html => `\u0000${kept.push(html) - 1}\u0000`;
  return esc(s).replace(/`([^`]+)`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/\\[()[\]]/g, '').replace(/\\(?:text|boxed|mathrm|mathbf)\{([^{}]*)\}/g, '$1').replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1) / ($2)').replace(/\\(times|cdot|div|approx|leq?|geq?|neq?|sum|to|rightarrow|pm)(?![a-z])/g, (_, n) => SIGNS[n]).replace(/\\([%$#&_])/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[+n]);
}
export function md(source) {
  const out = document.createDocumentFragment();
  const block = (tag, html) => { const el = document.createElement(tag); if (rtl(html)) el.dir = 'rtl'; el.innerHTML = html; return el; };
  const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
  String(source || '').split(/```/).forEach((part, i) => {
    if (i % 2) {
      const cut = part.indexOf('\n'), lang = cut > -1 ? part.slice(0, cut).trim().toLowerCase() : '';
      const name = { javascript: 'js', py: 'python' }[lang] || lang || 'text';
      out.append(h('div.code', { dir: 'ltr', html: `<div class="codehead"><span>${esc(name)}</span><button type="button" class="copy" data-copy>Copy</button></div><pre><code>${highlight((cut > -1 ? part.slice(cut + 1) : part).replace(/\n$/, ''), name)}</code></pre>` }));
      return;
    }
    let list = null, body = null, head = [];
    for (const line of part.split('\n')) {
      if (/^\s*\|.*\|\s*$/.test(line)) {
        list = null;
        if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue;
        const row = cells(line);
        if (!body) {
          head = row; body = document.createElement('tbody');
          out.append(h('div.tablewrap', h('table', { dir: rtl(line) }, block('thead', `<tr>${row.map(c => `<th>${c}</th>`).join('')}</tr>`), body)));
        } else body.append(block('tr', row.map((c, k) => `<td data-label="${(head[k] || '').replace(/<[^>]+>/g, '').replace(/"/g, '&quot;')}">${c}</td>`).join('')));
        continue;
      }
      body = null;
      const li = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (li) {
        const tag = li[1] ? 'OL' : 'UL';
        if (list?.tagName !== tag) { list = document.createElement(tag); if (rtl(li[2])) list.dir = 'rtl'; if (li[1] > 1) list.start = li[1]; out.append(list); }
        list.append(block('li', inline(li[2])));
        continue;
      }
      if (!line.trim()) continue;
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) continue;
      list = null;
      const title = line.match(/^#{1,6}\s+(.*)$/), quote = line.match(/^\s*>\s?(.*)$/);
      out.append(quote ? block('blockquote', inline(quote[1])) : block('p', title ? `<b>${inline(title[1])}</b>` : inline(line)));
    }
  });
  return out;
}

/* ---------- moving around ---------- */
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Did the mouse really move? A list that scrolls under a mouse that rests gets a "movement" too, above all in Safari, and the keys would lose the row they are on. Measured in the window: some browsers say that the place on the screen is always 0. */
let spot = '', went;
for (const type of ['pointermove', 'pointerover', 'pointerdown']) globalThis.addEventListener?.(type, e => {
  if (e.pointerType === 'touch') return;
  const now = `${e.clientX},${e.clientY}`; went = now !== spot; spot = now;
}, { capture: true, passive: true });
export const moved = e => e.pointerType !== 'touch' && went;
export const touch = () => matchMedia('(pointer: coarse)').matches;
/** Is there room for the AI panel beside the page? The same width as in style.css. */
export const roomy = () => matchMedia('(min-width: 73.75em)').matches;
/** On Android, Back closes what is open instead of leaving the page. on(close) when it opens, off() when it is closed in another way. Other browsers have no such thing, and there the page that comes closes it. */
export function backCloses() {
  let watch = null; const off = () => { const w = watch; watch = null; w?.destroy(); };
  return { on(close) { off(); if (!globalThis.CloseWatcher || !touch()) return; try { const w = watch = new CloseWatcher(); w.onclose = () => { if (watch === w) { watch = null; close(); } }; } catch { /* not allowed right now */ } }, off };
}
export const go = path => { location.hash = '#/' + path; };
export async function photoData(file) {          // shrink to what an AI can read, so uploads stay small
  const bitmap = await createImageBitmap(file), scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}
