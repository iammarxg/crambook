// Helpers for course files (see references/content-format.md). Pure functions: used in the browser and by the build.

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Arabic, Hebrew and the like. */
export const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
/** Which way a text reads: 'rtl' when most of its letters are from there. Tags, code and drawings do not count. */
export function way(...texts) {
  const s = texts.join(' ').replace(/<(svg|pre|code)\b[\s\S]*?<\/\1>|<[^>]*>|&#?\w+;/g, ' '), count = kind => (s.match(kind) || []).length;
  return count(new RegExp(RTL, 'g')) > count(/[a-z\u00c0-\u024f\u0370-\u052f]/gi) ? 'rtl' : 'ltr';
}

export const frac = (a, b) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;

export const formula = (html, caption) => `<div class="formula"><div>${html}</div>${caption ? `<small>${caption}</small>` : ''}</div>`;

const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/"/g, '&quot;');
/** On a phone a table with three or more columns turns into cards, one for each row. A table of short words and numbers is much better as a table there, so it is marked
 *  when it surely fits: the columns, with about half an em for a letter, are narrower than the smallest place it can stand in (style.css lets the letters shrink a little). */
const FIT = 20.5, LETTER = .54, GAP = .8;
function fits(head, rows) {
  if (head.length < 3 || rows.length < 2 || rows.flat().some(c => /\{\{\d+\}\}|<(ul|ol|svg|br)\b/.test(c))) return false;
  const text = s => plain(s).replace(/&\w+;/g, 'x').trim(), word = s => Math.max(0, ...text(s).split(/\s+/).map(w => w.length));
  const wide = head.map((h, i) => { const cells = rows.map(r => r[i] ?? ''); return Math.max(word(h), ...cells.map(c => (i ? text(c).length : Math.max(word(c), text(c).length / 3)))); });
  return wide.slice(1).every(w => w <= 14) && wide.reduce((sum, w) => sum + w * LETTER + GAP, -GAP) <= FIT;
}
export const table = (head, rows) => `<div class="tablewrap"><table${fits(head, rows) ? ' class="fit"' : ''}><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
  rows.map(r => `<tr>${r.map((c, i) => `<td${head[i] ? ` data-label="${plain(head[i])}"` : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export const steps = list => `<ol class="steps">${list.map(s => `<li>${s}</li>`).join('')}</ol>`;
/** The parts of an answer, one line each: bullets(['<b>Hub</b>: sends to all ports.', '<b>Switch</b>: sends to one port.']). With an order, use steps(). */
export const bullets = list => `<ul>${list.map(s => `<li>${s}</li>`).join('')}</ul>`;
export const note = html => `<div class="note">${html}</div>`;
export const trap = html => `<div class="trap"><b>Easy to lose marks.</b> ${html}</div>`;
/** The part of a formula that the question doesn't give: the same mark where it is worked out and where it goes. */
export const slot = s => `<span class="slot">${s}</span>`;
/** A topic's `first` as numbered steps that end in the formula. With numbers, each step shows the course's example. */
export const firstSteps = (first, numbers) => { const line = s => { const [how, eg] = [].concat(s); return `<span>${how}</span>${numbers && eg ? `<small>${eg}</small>` : ''}`; };
  return `<ol class="steps first-steps">${first.steps.map(s => `<li>${line(s)}</li>`).join('')}<li><bdi dir="ltr">Put it in the formula:</bdi> <div class="formula"><div>${[].concat(first.into)[0]}</div>${numbers && Array.isArray(first.into) && first.into[1] ? `<small>${first.into[1]}</small>` : ''}</div></li></ol>`; };
export const figure = (svg, caption) => `<figure>${svg}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;

const KEYWORDS = {
  js: 'const let var function return if else for while do of in new async await try catch finally throw class extends this true false null undefined typeof switch case default break continue import export from',
  php: 'echo function return if else elseif foreach for while as new class public private protected static true false null isset empty unset die exit require include global try catch throw switch case default break',
  sql: 'SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE NOT NULL PRIMARY KEY FOREIGN REFERENCES AND OR JOIN LEFT RIGHT INNER ON GROUP BY ORDER HAVING AS DISTINCT LIMIT DROP ALTER VIEW TRIGGER BEGIN END',
  python: 'def return if elif else for while in not and or import from as class try except finally raise with lambda None True False pass break continue yield print',
  java: 'public private protected static final void int double float char boolean String class interface extends implements new return if else for while do switch case default break continue try catch finally throw throws import package this super null true false',
  c: 'int char float double void long short unsigned struct return if else for while do switch case default break continue sizeof typedef const static include define NULL'
};
export function highlight(src, lang = 'text') {
  const kw = KEYWORDS[lang];
  const comments = { js: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', java: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', c: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', php: '\\/\\/[^\\n]*|#[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', css: '\\/\\*[\\s\\S]*?\\*\\/', sql: '--[^\\n]*', python: '#[^\\n]*', html: '<!--[\\s\\S]*?-->' }[lang];
  if (!comments) return esc(src);
  const re = new RegExp([`(${comments})`, `("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)`,
    lang === 'html' ? '(<\\/?[A-Za-z][\\w-]*|\\/?>)' : kw ? `\\b(${kw.split(' ').join('|')})\\b` : '((?!))', '\\b(\\d+(?:\\.\\d+)?)\\b'].join('|'), lang === 'sql' ? 'gi' : 'g');
  let out = '', at = 0;
  for (const m of String(src).matchAll(re)) {
    const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : 'n';
    out += esc(src.slice(at, m.index)) + `<i class="t-${cls}">${esc(m[0])}</i>`;
    at = m.index + m[0].length;
  }
  return out + esc(src.slice(at));
}
export function code(source, lang = 'text') {
  let lines = String(source).replace(/^\n+|\s+$/g, '').split('\n');
  const indent = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length));
  lines = lines.map(l => l.slice(indent));
  return `<div class="code" dir="ltr"><div class="codehead"><span>${esc(lang)}</span><button type="button" class="copy" data-copy>Copy</button></div><pre><code>${highlight(lines.join('\n'), lang)}</code></pre></div>`;
}
