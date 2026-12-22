// Is a typed answer right? No page code in here, so tests/ can run it.
const tidy = s => s.replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();
// "defect" and "defects", "optimising" and "optimizing": the same word. Abbreviations are left alone: BCWS is not a plural.
const base = w => (w.length < 4 ? w : w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh|z)es$/, '$1').replace(/([^siu])s$/, '$1').replace(/is(e|ed|ing|ation)$/, 'iz$1').replace(/our$/, 'or'));
const same = s => s.split(' ').map(base).join(' ');
const plainNumber = s => (/^[-−–]?[\d.,٠-٩٫]+ ?(%|percent)?$/i.test(s) ? readNumber(s) : NaN);
/** One letter missing, extra, wrong or swapped with its neighbour. */
function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x === y[1] + y[0]);
}
/** Compares a typed blank with its accepted answers. Capitals, plurals and one wrong letter in a long word never make it wrong, but the student is told about capitals and spelling. */
export function checkBlank(typed, answer, isCode) {
  const accepted = answer.split('|').map(tidy);
  const loose = s => { s = tidy(s).toLowerCase(); return isCode ? s.replace(/\s*([(){}[\];,=<>+*/.:-])\s*/g, '$1').replace(/;$/, '') : s.replace(/[.,;:!]+$/, '').replace(/^(the|an?) /, '').replace(/-/g, ' '); };
  const hit = accepted.find(a => loose(a) === loose(typed));
  if (!hit && !isCode && loose(typed)) {
    const words = accepted.filter(a => /[a-z]{3}/.test(a)), form = words.find(a => same(loose(a)) === same(loose(typed)));
    if (form) return { ok: true, expected: form, caps: false };
    const number = accepted.find(a => plainNumber(a) === plainNumber(tidy(typed)));
    if (number) return { ok: true, expected: number, caps: false };
    // the first letter must be right, so "typical" is never "atypical"; short words are too easy to mix up
    const slip = words.find(a => [s => loose(s), s => same(loose(s))].some(f => { const x = f(a), y = f(typed); return x.length >= 6 && x[0] === y[0] && !/\d/.test(x + y) && oneSlip(x, y); }));
    if (slip) return { ok: true, expected: slip, caps: false, spelling: true };
  }
  if (!hit) return { ok: false, expected: accepted[0] };
  const strip = s => tidy(s).replace(isCode ? /[\s;]/g : /[.,;:!\s-]|^(the|an?) /gi, ''), a = strip(hit), b = strip(typed);
  // In a sentence, a capital first letter is normal ("Critical path"), so only code and names are strict about it.
  const lettersOff = a !== b && !(!isCode && a.slice(1) === b.slice(1) && a[0] === a[0].toLowerCase());
  return { ok: true, expected: hit, caps: lettersOff };
}
export function readNumber(s) {
  s = String(s).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[−–]/g, '-');
  const negative = /^\(.*\)$/.test(s) || /^[^\d.]*-/.test(s), k = /\d\s*k\b/i.test(s) ? 1000 : /\d\s*m\b/i.test(s) ? 1e6 : 1, m = s.replace(/[,٬\s]/g, '').match(/\d*\.?\d+/);
  return m ? (negative ? -1 : 1) * Number(m[0]) * k : NaN;
}
export const nearly = (value, part) => {
  const tol = part.tol ?? Math.max(Math.abs(part.answer) * 0.005, 0.0101);
  // "429" is fine when the box already says "k", and "0.8" is fine for 80 %
  return Math.abs(value - part.answer) <= tol + 1e-9 || (/^k/i.test(part.unit || '') && Math.abs(value / 1000 - part.answer) <= tol) || (part.unit === '%' && value !== 0 && Math.abs(value) <= 1 && Math.abs(value * 100 - part.answer) <= tol);
};
