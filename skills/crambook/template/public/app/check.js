// Is a typed answer right? No page code in here, so tests/ can run it.
const tidy = s => s.replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();
// "defect" and "defects", "optimising" and "optimizing": the same word. Abbreviations are left alone: BCWS is not a plural.
const base = w => (w.length < 4 ? w : w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh|z)es$/, '$1').replace(/([^siu])s$/, '$1').replace(/is(e|ed|ing|ation)$/, 'iz$1').replace(/our$/, 'or'));
const same = s => s.split(' ').map(base).join(' ');
// Arabic is typed in many ways. Vowel signs, the stretching line and ال never matter; hamza, ة and ى are spelling.
const unsigned = s => s.replace(/[\u0640\u064B-\u065F\u0670]/g, ''), noArticle = s => s.replace(/(^| )\u0627\u0644(?=[\u0621-\u064A]{2})/g, '$1');
const arabic = s => noArticle(s.replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0624/g, '\u0648').replace(/[\u0626\u0649]/g, '\u064A').replace(/\u0629/g, '\u0647'));
const plainNumber = s => (/^[-−–]?[$€£]?[\d.,٠-٩٫]+ ?(%|percent)?$/i.test(s) ? readNumber(s) : NaN);
/** A blank in a text: [[answer]] or [[answer|also right]]. The answer may have brackets of its own, like [[arr[0]]]. */
export const BLANK = /\[\[((?:[^[\]]|\[[^[\]]*\])+)\]\]/;
/** What is right for a blank. A single | separates answers; || is the operator in code. */
export const answersOf = key => key.replace(/\|\|/g, '\u0002').split('|').map(a => a.replace(/\u0002/g, '||').trim());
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
  const accepted = answersOf(answer).map(tidy);
  if (!tidy(typed)) return { ok: false, expected: accepted[0] };
  // when nothing is left, the sign itself was the answer: ";" or ":"
  const loose = s => { s = unsigned(tidy(s).toLowerCase()); return (isCode ? s.replace(/\s*([(){}[\];,=<>+*/.:|&!?%-])\s*/g, '$1').replace(/;$/, '') : noArticle(s.replace(/[.,;:!\u060C\u061B\u061F]+$/, '').replace(/^(the|an?) /, '').replace(/-/g, ' '))) || s; };
  const hit = accepted.find(a => loose(a) === loose(typed));
  if (!hit && !isCode && loose(typed)) {
    const words = accepted.filter(a => /[a-z]{3}/.test(a)), form = words.find(a => same(loose(a)) === same(loose(typed)));
    if (form) return { ok: true, expected: form, caps: false };
    const written = accepted.find(a => arabic(loose(a)) === arabic(loose(typed)));
    if (written) return { ok: true, expected: written, caps: false, spelling: true };
    const number = accepted.find(a => plainNumber(a) === plainNumber(tidy(typed)));
    if (number) return { ok: true, expected: number, caps: false };
    // the first letter must be right, so "typical" is never "atypical"; short words are too easy to mix up
    const slip = words.find(a => [s => loose(s), s => same(loose(s))].some(f => { const x = f(a), y = f(typed); return x.length >= 6 && x[0] === y[0] && !/\d/.test(x + y) && oneSlip(x, y); }));
    if (slip) return { ok: true, expected: slip, caps: false, spelling: true };
  }
  if (!hit) return { ok: false, expected: accepted[0] };
  const strip = s => (isCode ? tidy(s).replace(/[\s;]/g, '') : noArticle(unsigned(tidy(s))).replace(/[.,;:!\u060C\u061B\u061F\s-]|^(the|an?) /gi, '')), a = strip(hit), b = strip(typed);
  // In a sentence, a capital first letter is normal ("Critical path"), so only code and names are strict about it.
  const lettersOff = a !== b && !(!isCode && a.slice(1) === b.slice(1) && a[0] === a[0].toLowerCase());
  return { ok: true, expected: hit, caps: lettersOff };
}
/* ---------- numbers ---------- */
const POWERS = '⁰¹²³⁴⁵⁶⁷⁸⁹', NUMBER = "\\d[\\d.,'’\\s]*|\\.\\d+";
/** What the box counts in: its unit, or the last brackets of its label, "Cost (SAR k)". */
const unitOf = part => String(part.unit || String(part.label || '').replace(/<[^>]+>/g, '').match(/\(([^()]+)\)\s*$/)?.[1] || '').trim();
const says = (unit, words) => new RegExp(`(^|[^a-z])(${words})([^a-z]|$)`, 'i').test(unit);
/** 10⁻³ and 10**-3 become 10^-3. */
export const raised = s => s.replace(/\*\*/g, '^').replace(/⁻?[⁰¹²³⁴-⁹]+/g, x => '^' + x.replace(/⁻/, '-').replace(/[⁰¹²³⁴-⁹]/g, d => POWERS.indexOf(d)));
/** 1,250.5 and 1250,5 and 1.250,5 are the same number. 1,250 is always one thousand two hundred and fifty. */
function digits(t) {
  t = t.replace(/[\s'’]/g, '').replace(/[.,]+$/, '');
  if (/^\d*,\d{1,2}$|^0,\d+$|^\d{1,3}(\.\d{3})+,\d+$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t.replace(/,/g, '').match(/\d*\.?\d+/)[0]);
}
/** The numbers that something typed can mean, the likeliest first. part is the box it was typed in. */
function readings(typed, part = {}) {
  const unit = unitOf(part);
  let s = String(typed).trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0).replace(/٫/g, '.').replace(/[٬،]/g, ',').replace(/[−–]/g, '-');
  const result = s.slice(s.lastIndexOf('=') + 1); if (/\d/.test(result)) s = result;       // "40 / 50 = 0.8"
  if (unit) s = s.replace(new RegExp(`(^|[^a-z])${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`, 'i'), '$1 ');
  s = raised(s).trim();
  const sign = /^\(.*\)$/.test(s) || /^[^\d.]*-/.test(s) ? -1 : 1, share = s.match(new RegExp(`^[^\\d.]*(${NUMBER})[/÷]\\s*(${NUMBER})[^\\d]*$`));
  if (share) return [sign * digits(share[1]) / digits(share[2])];
  const m = s.match(new RegExp(`(${NUMBER})(?:(?:[×x*·]\\s*10\\s*\\^|(e))\\s*\\(?([-+]?\\d+)|(\\^)\\s*\\(?([-+]?\\d+))?\\)?\\s*([a-z]*)`, 'i'));
  if (!m) return [];
  const [, n, , ten, , power, word] = m, v = sign * (power ? digits(n) ** Number(power) : digits(n) * 10 ** Number(ten || 0));
  const times = /^(k|thousands?)$/i.test(word) ? 1e3 : /^(m|mn|mil|millions?)$/i.test(word) ? 1e6 : /^(bn|billions?)$/i.test(word) ? 1e9 : 1;
  if (/%|٪|percent/i.test(s) && unit !== '%' && Math.abs(part.answer) <= 1.5) return [v / 100];       // "80 %" where 0.8 is asked
  return times === 1 ? [v] : [v * times, v];                                                          // "5 m" can be five metres
}
export const readNumber = typed => readings(typed)[0] ?? NaN;
export const nearly = (value, part) => {
  const { answer } = part, size = Math.abs(answer), unit = unitOf(part), small = size >= 1e-9 && size < 0.05, ten = raised(unit).match(/^[×x*·]\s*10\s*\^\s*\(?([-+]?\d+)/)?.[1];
  const tol = part.tol ?? (small ? size * 0.05 : Math.max(size * 0.005, 0.0101)), near = v => Math.abs(v - answer) <= tol + 1e-9;
  return near(value) || (small && part.tol === undefined && value !== 0 && Math.abs(value - Math.round(answer * 100) / 100) < 1e-9)       // 0.04 for 0.0375
    // "429,000" is fine when the box already says "k", "1.6 × 10^-19" when it says "× 10⁻¹⁹", and "0.8" is fine for 80 %
    || (ten && near(value / 10 ** ten)) || (says(unit, 'k|thousands?') && near(value / 1e3)) || (says(unit, 'm|mn|mil|millions?') && near(value / 1e6)) || (unit === '%' && value !== 0 && Math.abs(value) <= 1 && near(value * 100));
};
/** Is what was typed in this box right? */
export const checkNumber = (typed, part) => readings(typed, part).some(v => nearly(v, part));
