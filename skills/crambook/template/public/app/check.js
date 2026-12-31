// Is a typed answer right? No page code in here, so tests/ can run it.
const tidy = s => s.replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();
// "defect" and "defects", "optimising" and "optimizing": the same word. Abbreviations are left alone: BCWS is not a plural.
const base = w => (w.length < 4 ? w : w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh|z)es$/, '$1').replace(/([^siu])s$/, '$1').replace(/is(e|ed|ing|ation)$/, 'iz$1').replace(/our$/, 'or'));
const same = s => s.split(' ').map(base).join(' ');
/** The same word, once in the plural: "cache" and "caches" have another ending than "box" and "boxes". */
const kin = (a, b) => { if (base(a) === base(b)) return true; const [x, y] = a.length < b.length ? [a, b] : [b, a]; return x.length > 3 && (y === x + 's' || y === x + 'es'); };
const alike = (a, b) => { const x = a.split(' '), y = b.split(' '); return x.length === y.length && x.every((w, i) => kin(w, y[i])); };
// Arabic is typed in many ways. Vowel signs, the stretching line and ال never matter; hamza, ة and ى are spelling.
const unsigned = s => s.replace(/[\u0640\u064B-\u065F\u0670]/g, ''), noArticle = s => s.replace(/(^| )\u0627\u0644(?=[\u0621-\u064A]{2})/g, '$1');
const arabic = s => noArticle(s.replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0624/g, '\u0648').replace(/[\u0626\u0649]/g, '\u064A').replace(/\u0629/g, '\u0647'));
// 10.0.3.2 is an address, not a number. 1.234.567 is a number
const isAddress = s => /^\d+(\.\d+){3}$/.test(s) || (/^\d+(\.\d+){2,}$/.test(s) && !/^\d{1,3}(\.\d{3})+$/.test(s));
const plainNumber = s => (!isAddress(s) && /^[-−–]?[$€£]?[\d.,٠-٩۰-۹٫٬]+ ?(%|٪|percent)?$/i.test(s) ? readNumber(s) : NaN);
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
/** A short word is never a spelling mistake for another one: "router E" is not "router D", and "type 2 of" is not "type 3 of". */
const sameShort = (a, b) => { const x = a.split(' '), y = b.split(' '); return x.length !== y.length || x.every((w, i) => w === y[i] || (w.length > 3 && y[i].length > 3)); };
/** known: is this a word of the course? Then it is another term and never a spelling mistake: "interval" is not "internal".
 *  Compares a typed blank with its accepted answers. Capitals, plurals and one wrong letter in a long word never make it wrong, but the student is told about capitals and spelling. */
export function checkBlank(typed, answer, isCode, known = () => false) {
  const accepted = answersOf(answer).map(tidy);
  if (!tidy(typed)) return { ok: false, expected: accepted[0] };
  // when nothing is left, the sign itself was the answer: ";" or ":"
  const loose = s => { s = unsigned(tidy(s).toLowerCase()).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0); return (isCode ? s.replace(/([+\-&|=<>])\s+(?=\1)/g, '$1\u0003').replace(/\s*([(){}[\];,=<>+*/.:|&!?%-])\s*/g, '$1').replace(/;$/, '') : noArticle(s.replace(/[.,;:!\u060C\u061B\u061F]+$/, '').replace(/^(the|an?) /, '').replace(/-/g, ' '))) || s; };
  const hit = accepted.find(a => loose(a) === loose(typed));
  if (!hit && !isCode && loose(typed)) {
    const words = accepted.filter(a => /[a-z]{3}/.test(a)), form = words.find(a => alike(loose(a), loose(typed)));
    if (form) return { ok: true, expected: form, caps: false };
    const written = accepted.find(a => arabic(loose(a)) === arabic(loose(typed)));
    if (written) return { ok: true, expected: written, caps: false, spelling: true };
    const number = accepted.find(a => plainNumber(a) === plainNumber(tidy(typed)));
    if (number) return { ok: true, expected: number, caps: false };
    // the first letter must be right, so "typical" is never "atypical"; short words are too easy to mix up
    const slip = words.find(a => [s => loose(s), s => same(loose(s))].some(f => { const x = f(a), y = f(typed); return x.length >= 6 && x[0] === y[0] && !/\d/.test(x + y) && oneSlip(x, y) && sameShort(x, y) && !loose(typed).split(' ').some(w => !loose(a).split(' ').some(v => kin(v, w)) && [w, w + 's', w.replace(/s$/, ''), base(w)].some(known)); }));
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
  if ((t.match(/\./g) || []).length > 1) return NaN;                                        // 8.0.1 is no number
  return Number(t.replace(/,/g, '').match(/\d*\.?\d+/)[0]);
}
/* Units that can be turned into each other. The box asks for ms and the student typed "0.008 s": that is 8. null: how many hours a day has depends on the question */
const UNITS = [
  { ns: 1e-9, us: 1e-6, ms: 1e-3, s: 1, min: 60, h: 3600, day: null, week: null, month: null, year: null }, { bps: 1, kbps: 1e3, mbps: 1e6, gbps: 1e9, tbps: 1e12, byteps: 8, kbyteps: 8e3, mbyteps: 8e6, gbyteps: 8e9, tbyteps: 8e12 },
  { hz: 1, khz: 1e3, mhz: 1e6, ghz: 1e9 }, { mm: 1e-3, cm: 1e-2, m: 1, km: 1e3 }, { mg: 1e-3, g: 1, kg: 1e3 }, { byte: null, bit: null, kb: null, mb: null, gb: null, tb: null },
  { volt: 1, kv: 1e3 }, { amp: 1 }, { watt: 1, kw: 1e3 }, { ohm: 1 }, { joule: 1, kj: 1e3 }, { newton: 1, kn: 1e3 }, { pascal: 1, kpa: 1e3 }        // no single letters: W can be weeks, and A or N anything
];
const LONG = { nanosecond: 'ns', microsecond: 'us', '\u00b5s': 'us', '\u03bcs': 'us', millisecond: 'ms', msec: 'ms', second: 's', sec: 's', minute: 'min', hour: 'h', hr: 'h', 'kb/s': 'kbps', 'mb/s': 'mbps', 'gb/s': 'gbps', 'bit/s': 'bps', 'kbit/s': 'kbps', 'mbit/s': 'mbps', 'gbit/s': 'gbps', hertz: 'hz', meter: 'm', metre: 'm', kilometer: 'km', kilometre: 'km', centimeter: 'cm', centimetre: 'cm', gram: 'g', kilogram: 'kg', ampere: 'amp', kilowatt: 'kw', kilovolt: 'kv', kilojoule: 'kj', v: 'volt', pa: 'pascal' };
/** "$2m + $1m" and "3 million": m and k are only money beside a currency, else metres and kelvin. */
const TIMES = { thousand: 1e3, thousands: 1e3, million: 1e6, millions: 1e6, mn: 1e6, mil: 1e6, billion: 1e9, billions: 1e9, bn: 1e9 }, CASH = { k: 1e3, m: 1e6 };
/** "bits per second", "MB/s" and "Mb/s" as one word each. A capital B is a byte, eight times as much. */
const rates = s => s.replace(/\s*\bper\s+(second|sec|s)\b/gi, '/s').replace(/(^|[^a-z])(k|m|g|t|kilo|mega|giga|tera)?(b|bits?|B|bytes?|Bytes?)(ps|\/s(?:ec|econd)?)\b/gi, (all, before, size = '', what) => before + (size[0] || '') + (/^B$|^byte/i.test(what) && what !== 'b' ? 'byte' : 'b') + 'ps');
const family = u => UNITS.find(f => Object.hasOwn(f, u));
const short = w => { w = w.toLowerCase(); const one = w.replace(/s$/, ''); return LONG[w] || (w.length > 2 && (LONG[one] || (one.length > 1 && family(one) && !family(w) ? one : ''))) || w; };
/** What a box counts in, when that is one of these units: "working days" are days, "person-hours/day" are nothing we know. */
const counts = unit => { unit = rates(latin(unit)); const u = /[/-]|\bper\b/.test(unit.replace(/\w+\/s\b/, '')) ? '' : short(unit.split(/\s+/).pop() || ''); return family(u) ? u : ''; };
/** Arabic names of units, as the ones the site knows. Whatever isn't here stays a word that nobody reads. */
const ARABIC = [['(?:مل+ي|ميلي)[ -]?ثاني[ةه]|(?:مل+ي|ميلي)[ -]?ثواني?|م\\.?ث', 'ms'], ['ثاني[ةه]|ثواني?|ثانيتين', 's'], ['دقيق[ةه]|دقائق|دقيقتين', 'min'], ['ساع[ةه]|ساعات|ساعتين', 'h'], ['يوما?ً?|أيام|ايام|يومين', 'days'], ['أسبوعا?ً?|اسبوع|أسابيع|اسابيع|أسبوعين', 'weeks'], ['شهرا?ً?|أشهر|اشهر|شهور|شهرين', 'months'], ['سن[ةه]|سنوات|سنتين|عاما?ً?|أعوام', 'years'],
  ['مل+يغرام|مل+غرام|ملغم?|مجم', 'mg'], ['كيلوغرام|كيلوجرام|كيلو|كغم?|كجم', 'kg'], ['غرام|جرام|غم?|جم', 'g'], ['كيلومتر|كم', 'km'], ['سنتيمتر|سم', 'cm'], ['مل+يمتر|مم', 'mm'], ['مترا?ً?|أمتار', 'm'], ['بايت', 'bytes'], ['بت', 'bits']].map(([names, unit]) => [new RegExp(`(?<!\\p{L})(?:${names})(?!\\p{L})`, 'gu'), ` ${unit} `]);
const latin = s => (/[\u0600-\u06ff]/.test(s) ? ARABIC.reduce((all, [names, unit]) => all.replace(names, unit), s).trim() : s);
const PERCENT = /%|٪|\bper ?cent/i;
/** How many times as much something in MB is, when the box asks for Mb. Written small, "mb", it means what the box asks for. Between KB and MB nothing is said: some count with 1000 and some with 1024. */
const eight = (unit, word) => { const asked = unit.match(/^([KkMGT])(B|b)$/), given = word.match(/^([KMGT])(B|b)$/); return asked && given && asked[1].toUpperCase() === given[1] && asked[2] !== given[2] ? (given[2] === 'B' ? 8 : 1 / 8) : 1; };
/** Works out "7 + 1", "(3 + 4) / 2", "0.016 s / 2", "90% × 100 ns" and "1 min 20 s", in the unit of the box: { v, share }, where share says that the whole is a percentage. undefined: there is nothing to work out, v is NaN: it can't be right. */
function worked(s, unit, cash) {
  s = rates(raised(s)).replace(new RegExp(PERCENT.source, 'gi'), '%').replace(/\([^()\d]*\)/g, ' ').replace(/(\d[^\d+*/×÷-]*)\b(plus|minus|times|divided by|over)\b(?=\s*[\d(])/gi, (all, a, word) => a + ({ plus: '+', minus: '-', times: '*' }[word.toLowerCase()] || '/')).replace(/(\d)\s*e\s*([-+]?\d+)/gi, '$1*10^($2)');
  const own = counts(unit), all = own && family(own), size = /^[kmgt](b|bps|byteps|hz)$/.test(own) ? own[0] : '';
  // "10M" and "10 Mb" are 10 Mbps, and "8 m" are minutes where minutes are asked
  const name = w => (all === UNITS[0] && /^m$/i.test(w) ? 'min' : size && (w.toLowerCase() === size || (own === size + 'bps' && w.slice(1) === 'b' && w[0].toLowerCase() === size)) ? own : short(w)), tokens = s.replace(/[$€£]/g, ' ').match(new RegExp(`${NUMBER}|[a-z\u00b5\u03bc]+(?:/s\\b)?|[-+*/()×÷·^]|[^\\s]`, 'gi')) || [];
  const isNumber = t => /^[\d.]/.test(t || '') && /\d/.test(t), isWord = t => /^[a-z\u00b5\u03bc]/i.test(t || ''), times = k => /^[×*·]$/.test(tokens[k] || '') || (/^x$/i.test(tokens[k] || '') && isNumber(tokens[k + 1]));
  const words = [...new Set(tokens.filter((t, k) => isWord(t) && (isNumber(tokens[k - 1]) || tokens[k - 1] === ')') && !times(k)).map(name))], units = words.filter(family);
  if (all && units.some(u => u !== own && (!Object.hasOwn(all, u) || all[u] === null || all[own] === null))) return { v: NaN };                 // "8 kg" for milliseconds, "12 weeks" for days
  const change = all ? units.filter(u => u !== own) : [], sums = tokens.some((t, k) => k && (/^[-+/÷^]$/.test(t) || times(k) || (t === '(' && isNumber(tokens[k - 1]) && /^[\d.-]/.test(tokens[k + 1] || ''))));
  if (!change.length && !sums && !(size && units.includes(own))) return;
  // one unit for everything, "0.004 + 0.004 s", counts for the whole line. With two of them, each number has its own
  const whole = change.length === 1 && units.length === 1 ? all[change[0]] / all[own] : 1; let i = 0, deep = 0, factor = 1, named = false; const shares = [];          // factor, named: the unit of the last number
  const power = v => { if (tokens[i] !== '^') return v; i++; return v ** atom(); };
  const atom = () => {
    const t = tokens[i++]; if (t === '-') return -atom(); if (t === '+') return atom();
    if (isWord(t) && i < tokens.length) return atom();                                             // "about 7", "SAR 20"
    let v, f = 1, has = false; if (t === '(') { const from = i; deep++; v = sum(); deep--; if (tokens[i++] !== ')') throw 0; has = tokens.slice(from, i).some(x => isWord(x) && family(name(x))); v = power(v); } else if (!isNumber(t)) throw 0; else v = power(digits(t));
    while (isWord(tokens[i]) && !times(i) && tokens[i + 1] !== '^') {
      const typed = tokens[i++], word = typed.toLowerCase(), u = name(typed); if (family(u)) has = true;
      f *= TIMES[word] || (!all && cash && CASH[word]) || 1; f *= eight(unit, typed); if (whole === 1 && all && Object.hasOwn(all, u) && u !== own) f *= all[u] / all[own];
    }
    factor = f; named = has; return v * f;
  };
  // "1/2 s" is half a second, and not one for every two of them. A percent sign counts for everything that is multiplied before it
  const product = () => {
    let v = atom(), has = named, share = false;
    for (;;) {
      if (tokens[i] === '%') { i++; v /= 100; share = true; }
      else if (times(i)) { i++; v *= atom(); has ||= named; share = false; }
      else if (/^[/÷]$/.test(tokens[i] || '')) { i++; const d = atom(); v = named && !has ? v / (d / factor) * factor : v / d; has ||= named; share = false; }
      else if (tokens[i] === '(') { v *= atom(); share = false; }          // 0.8(10)
      else { if (!deep) shares.push(share && !has); return v; }
    }
  };
  function sum() { let v = product(); for (;;) if (tokens[i] === '+') { i++; v += product(); } else if (tokens[i] === '-') { i++; v -= product(); } else if (isNumber(tokens[i]) && isWord(tokens[i - 1])) v += product(); else return v; }      // "1 min 20 s"
  // nothing but numbers, signs and units, and still no result: "8 + (" is not finished, and its first number is not an answer
  const lost = () => (tokens.every((t, k) => isNumber(t) || (/^[-+*/×÷·^()%x]$/i.test(t) && !isWord(tokens[k + 1]) && !(t === '^' && isWord(tokens[k - 1]))) || family(name(t))) ? { v: NaN } : undefined);          // "m/s" and "m^2" are units
  try { const v = sum(); return i === tokens.length ? { v: v * whole, share: shares.every(Boolean) } : lost(); } catch { return lost(); }
}
const MONEY = /[$€£¥]|\b(SAR|SR|USD|EUR|GBP|AED|EGP|KWD|QAR|riyals?|dollars?|euros?|pounds?)\b/i;
/** The numbers that something typed can mean, the likeliest first. part is the box it was typed in. */
function readings(typed, part = {}) {
  const unit = unitOf(part);
  let s = String(typed).trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0).replace(/٫/g, '.').replace(/[٬،]/g, ',').replace(/[−–]/g, '-');
  s = latin(s).replace(/[\s.;,!=]+$/, '').replace(/^[\s≈~=:]+/, ''); const result = s.slice(s.lastIndexOf('=') + 1); if (/\d/.test(result)) s = result;       // "40 / 50 = 0.8", "8 ms.", "12 ="
  // "1 1/2" is one and a half. "20 160/2" is a large number
  s = s.replace(/[½¼¾]/g, c => ' ' + { '½': '1/2', '¼': '1/4', '¾': '3/4' }[c]).trim().replace(/(^|[^\d.,/])(\d+)\s+(\d{1,2})\s*\/\s*(\d+)(?![\d.,])/g, (all, a, n, x, y) => (Number(x) < Number(y) ? `${a}(${n}+${x}/${y})` : all));
  if (/\d\s*\p{L}*\s*(\bor\b|\bto\b|\band\b|\?)\s*\d/iu.test(s)) return [];                                                  // "7 or 8" is not an answer
  // MB is eight times Mb. Written small, "mb", it means what the box asks for
  const asked = unit.match(/^([KkMGT])(B|b)$/), given = s.match(/^([\d.,\s]+)([KMGT])(B|b)$/); if (asked && given && asked[1].toUpperCase() === given[2] && asked[2] !== given[3]) return [digits(given[1]) * (given[3] === 'B' ? 8 : 1 / 8)];
  if (/[-+*/×÷·^]\s*$|\d\s*e$/i.test(s) || s.includes('±')) return [];                        // "8 +" and "8e" are not finished, "8 ± 2" is three numbers
  if (unit === '%' && /^[^%٪]*\d[^%٪]*[-+][^%٪]*[%٪]$/.test(s)) s = s.slice(0, -1).trim();          // "50 + 30 %": one sign for the whole sum
  const sum = worked(s, unit, MONEY.test(`${s} ${part.pre || ''} ${unit} ${part.label || ''}`));
  if (sum) return !Number.isFinite(sum.v) || (sum.share && counts(unit)) ? [] : !sum.share ? [sum.v] : unit === '%' ? [sum.v * 100] : Math.abs(part.answer) > 1.5 ? [sum.v * 100, sum.v] : [sum.v];          // "50% + 30%"
  if (PERCENT.test(s) && counts(unit)) return [];
  // the sign at the end counts for everything before it: "1/2 × 100 %". One in the middle is a hundredth: "50% × 200"
  const ends = s.match(/\s*(%|٪|\bper ?cent)\s*$/i), percent = ends && unit !== '%' && Math.abs(part.answer) <= 1.5 ? 100 : 1; if (ends) s = s.slice(0, ends.index); s = s.replace(/(\d[\d.,]*)\s*(%|٪|per ?cent\b)/gi, '($1/100)');
  if (unit) s = s.replace(new RegExp(`(^|[^a-z])${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`, 'i'), '$1 ');
  s = raised(s).trim();
  const sign = /^\(.*\)$/.test(s) || /^[^\d.]*-/.test(s) ? -1 : 1, share = s.match(new RegExp(`^[^\\d.]*(${NUMBER})[/÷]\\s*(${NUMBER})[^\\d]*$`));
  if (share) return [sign * digits(share[1]) / digits(share[2]) / percent];
  const m = s.match(new RegExp(`(${NUMBER})(?:(?:[×x*·]\\s*10\\s*\\^|(e))\\s*\\(?([-+]?\\d+)|(\\^)\\s*\\(?([-+]?\\d+))?\\)?\\s*([a-z]*)`, 'i'));
  if (!m) return [];
  const [, n, , ten, , power, word] = m, v = sign * (power ? digits(n) ** Number(power) : digits(n) * 10 ** Number(ten || 0));
  const times = /^(k|thousands?)$/i.test(word) ? 1e3 : /^(m|mn|mil|millions?)$/i.test(word) ? 1e6 : /^(bn|billions?)$/i.test(word) ? 1e9 : 1;
  if (percent > 1) return [v / percent];
  return times === 1 ? [v] : /^m$/i.test(word) && !MONEY.test(`${part.pre || ''} ${unit} ${part.label || ''}`) ? [v * times, v] : [v * times];          // "5 m" can be five metres
}
export const readNumber = typed => readings(typed)[0] ?? NaN;
/** bare: typed without a % sign. Only then 0.8 can mean 80 %. */
export const nearly = (value, part, bare = true) => {
  if (!Number.isFinite(value)) return false;                                                     // 8 / 0
  const { answer } = part, size = Math.abs(answer), unit = unitOf(part), small = size >= 1e-9 && size < 0.05, ten = raised(unit).match(/^[×x*·]\s*10\s*\^\s*\(?([-+]?\d+)/)?.[1];
  // what the box counts in: "SAR k" and "k" are thousands and "$ m" millions, but "m" alone is metres and "K" kelvin
  const cash = MONEY.test(`${part.pre || ''} ${unit} ${part.label || ''}`), alone = letter => new RegExp(`(^|[^A-Za-z])${letter}([^A-Za-z]|$)`).test(unit), thousands = says(unit, 'thousands?') || alone('k') || (cash && says(unit, 'k')), millions = says(unit, 'mn|mil|millions?') || (cash && says(unit, 'm'));
  // smaller than 1e-9 and not 0 is what a computer leaves over from a calculation that gives 0
  // an address, a number of bytes or of hosts is right or wrong. Half a one is left for an answer that was rounded
  const whole = Number.isInteger(answer) && /\b(address(es)?|bytes?|bits?|offset|frames?|pages?|blocks?|hosts?|ports?|packets?|segments?|subnets?|nodes?|number of|how many)\b/i.test(`${unit} ${part.label || ''}`) && !/\/|\bper\b/.test(unit);
  const tol = part.tol ?? (whole ? 0.51 : small ? size * 0.05 : size && size < 1e-9 ? size * 0.05 : Math.max(size * 0.005, 0.0101)), near = v => Math.abs(v - answer) <= tol + 1e-9 * Math.max(size, Math.abs(v)) || (v === 0 && size < 1e-9);
  return near(value) || (small && part.tol === undefined && value !== 0 && Math.abs(value - Math.round(answer * 100) / 100) < 1e-9)       // 0.04 for 0.0375
    // "429,000" is fine when the box already says "k", "1.6 × 10^-19" when it says "× 10⁻¹⁹", and "0.8" is fine for 80 %
    || (ten && near(value / 10 ** ten)) || (thousands && near(value / 1e3)) || (millions && near(value / 1e6)) || (bare && unit === '%' && value !== 0 && Math.abs(value) <= 1 && near(value * 100));
};
/** Is what was typed in this box right? */
export const checkNumber = (typed, part) => readings(typed, part).filter(Number.isFinite).some(v => nearly(v, part, !PERCENT.test(typed)));
