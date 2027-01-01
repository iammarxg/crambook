// Is the course well written? build.mjs runs this after its own checks. These are the things a hurried writer gets wrong.
//   fix    must be changed before the site is handed over (node build.mjs --strict and npm test stop on them)
//   note   look at it and decide
// The reasons, with good and bad examples, are in references/writing.md of the skill.
import { BLANK, answersOf, nearly, raised, identity } from './public/app/check.js';
import { way } from './public/app/kit.js';

const IN = '((?:(?!</?span)[\\s\\S])*)', FRAC = new RegExp(`<span class="frac"><span>${IN}</span><span>${IN}</span></span>`, 'g'), SLOT = new RegExp(`<span class="slot">${IN}</span>`, 'g');
/** Fractions and powers as text, also one fraction inside another: (a) ÷ (b), 10^3, 10^(−3). */
export function flat(s, sign) {
  for (let old; old !== s;) { old = s; s = s.replace(SLOT, '$1').replace(FRAC, `($1) ${sign} ($2)`); }
  return s.replace(/<sup>([\s\S]*?)<\/sup>/g, (_, x) => (/^\w$/.test(x) ? `^${x}` : `^(${x})`));
}
const bare = s => flat(String(s ?? '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<div class="code"[\s\S]*?<\/pre><\/div>/g, ' ').replace(/<code>[\s\S]*?<\/code>/g, ' code '), '÷')
  .replace(/<\/(td|th|li|p|div|h\d|small|tr)>|<br\s*\/?>/g, ' \n ').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const words = s => bare(s).split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
const same = s => bare(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/* ---------- does the arithmetic hold? "22 × 200 × 12 = $52,800" is worked out again ---------- */
const SIGNS = '\\d.,$€£%()^×÷+−–\\-*/\\s';
function value(text) {
  const s = text.replace(/[$€£\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/(\d+(?:\.\d+)?|\.\d+)%/g, '($1/100)').replace(/\)\(/g, ')*(').replace(/^\+/, '');
  if (!/\d/.test(s) || !/^[\d.+\-*/()^]+$/.test(s) || /^[+*/^]|[+\-*/.^]$|\*\*|\/\/|\d\(|\)\d/.test(s)) return null;
  try { const v = Function(`return (${s.replace(/\^/g, '**')})`)(); return Number.isFinite(v) ? v : null; } catch { return null; }
}
const operator = s => /[\d)%]\s*[×÷+*/−–-]\s*[($€£]*[−–-]?[$€£]?[\d.]/.test(s);
function closed(s) { let open = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') open++; if (s[i] === ')' && --open < 0) return s.slice(0, i); } if (open > 0) return closed(s.slice(0, s.lastIndexOf('('))); return s; }
export function wrongSums(html) {
  const found = [];
  for (const line of raised(bare(html)).split('\n')) {
    const bits = line.replace(/SAR|USD/g, ' ').split(/[=≈]/);
    for (let i = 0; i + 1 < bits.length; i++) {
      const at = bits[i].search(new RegExp(`[${SIGNS}]*$`)), before = bits[i][at - 1];
      if (before && /[\p{L}\p{N}_’'\]]/u.test(before) && !/^[\s,;:]/.test(bits[i].slice(at))) continue;                 // "P1 × 5": the 1 belongs to a name
      const left = bits[i].slice(at).split(/[.,;:]\s/).pop().trim(), right = closed(bits[i + 1].match(new RegExp(`^[${SIGNS}]*`))[0].split(/[.,;:](?:\s|$)/)[0]).trim();
      if (!operator(left) || /^[×÷+*/]/.test(left) || (before && /^[−–-]/.test(left))) continue;
      const a = value(left), b = value(right); if (a === null || b === null) continue;
      const power = right.match(/\d(?:\.(\d+))?\s*[×*]\s*10\^\(?([−–-]?\d+)/), decimals = power ? (power[1] || '').length - power[2].replace(/[−–]/, '-') : (right.match(/\.(\d+)[^\d]*$/) || ['', ''])[1].length;
      const rounded = /\.\d|…/.test(left), tol = Math.max(rounded ? Math.abs(a) * 0.006 : 0, 0.51 * 10 ** -decimals);   // a rounded number on the left may be a little off
      if (![1, 100, 0.01, 1000, 0.001].some(k => Math.abs(a - b * k) <= tol * Math.max(1, k))) found.push(`${left} is ${Number(a.toPrecision(6))}, not ${right}`);
    }
  }
  return found;
}
function numbersIn(html) {
  const s = raised(bare(html)).replace(/,(?=\d{3}(\D|$))/g, ''), powers = [...s.matchAll(/(\d+(?:\.\d+)?)\s*[×*]\s*10\^\(?([−–-]?\d+)/g)].map(m => m[1] * 10 ** m[2].replace(/[−–]/, '-'));
  return [...powers, ...[...s.matchAll(/([−–-]\s?[$€£]?\s?)?(\d+(?:\.\d+)?|\.\d+)/g)].map(m => (m[1] ? -1 : 1) * Number(m[2]))];
}

const FILLER = /\b(it is important to (note|remember|understand)|it'?s worth noting|in conclusion|in summary,|delve|dive into|let'?s (explore|look|dive|take)|plays an? (crucial|vital|key|important) role|in today'?s|as (mentioned|we discussed)|this topic (covers|explains|is about)|in this (topic|section|chapter)|needless to say|a wide range of|ever-evolving|seamless(ly)?|leverage the power|comprehensive (guide|overview))\b/i;
const PLACEHOLDER = /\b(lorem ipsum|insert (here|example)|your (text|answer) here)\b|\[\.\.\.\]|^\W*placeholder\W*$/i, TODO = /\b(TODO|TBD|FIXME)\b/;          // "a todo list" and "the placeholder attribute" are fine
const LAZY_HOOK = /^\s*(just |always |simply )?(remember (this|that|the|to|it)|memori[sz]e|practi[sc]e|review|study|keep in mind|don'?t forget|think of (this|it) as important)/i;
const LAZY_WHY = /^\s*(correct\b|this is (the )?(right|correct)|the (correct |right )?answer is|because it is|by definition\.?$|see (the )?slides?|as stated|it is (true|false|correct))/i;
/** What nobody can know about the coming exam or its marking. A study site only says what can be proven. */
const GUESS = /\b(often|usually|always|frequently|typically|commonly|sometimes)\s+(asked(?! questions)|half the marks|on the exam|in exams?|(worth|loses?|costs?|earns?) [^.]{0,24}\b(marks?|half)\b)|\b(is|are|costs?|loses?) (often|usually|probably) (half|asked|the (first|last|second) mark|on the exam)\b|\b(usually|normally|typically|probably) earns? (half|full|most|the)\b|\bfavou?rite (trick|question|topic)|\b(the )?(exams?|instructors?|professors?|markers?) (likes?|loves?|always|often|usually|will)\b|\bwill (probably |surely |certainly )?(be asked|come up|be on the exam)|\b(guaranteed|sure|certain|bound) to (appear|come up|be asked|be on (the|your|this) (exam|final|midterm|paper|test))\b|\blikely to (be asked|(appear|come up|be) (on|in) (the|your|this) (exam|final|midterm|paper|test))\b|\bearns? full marks\b|\bhalf a mark each\b/i;
/** The same in a sentence about an exam: "often tested" can also be said of an operating system. And in Arabic, French, Spanish and German. */
const EXAM = /\b(exams?|papers?|finals?|midterms?|quiz(zes)?|instructor|professor|marks?|questions?)\b/i, GUESS_THERE = /\b(often|usually|always|frequently|typically|commonly) tested\b/i;
const GUESS_ELSEWHERE = /(غالبا|عادة|دائما|كثيرا)[^.؟!]{0,40}(يسال|تسال|سؤال|الاختبار|الامتحان|اختبار|امتحان)|(يسال|ياتي|يتكرر)[^.؟!]{0,30}(غالبا|عادة|دائما|كثيرا)|(souvent|toujours|généralement) (demandée?s?|posée?s?)|(siempre|a menudo|normalmente) se pregunta|suele preguntarse|(oft|meistens|immer|häufig) (gefragt|geprüft|in der (Klausur|Prüfung))/i;
const GUESS_WITH_EXAM = /(revient|tombe) (souvent|toujours)|(siempre|a menudo|normalmente) (sale|cae)|suele (salir|caer)/i, EXAM_ELSEWHERE = /\b(examen|partiel|contrôle|parcial|prueba)\b/i;
/** "Nothing is guaranteed to come up" is the opposite of a claim. */
const DENIED = /\b(nothing|nobody|no one|none|not|never|cannot|no|isn['’]t|aren['’]t|won['’]t|can['’]t|don['’]t|doesn['’]t)\b/i;
/** The sentence says where it comes from: a certain paper, or something the instructor wrote or said. That is no guess, but worth a second look. */
const SOURCE = /\b(19|20)\d\d\b|\b(email|e-mail|message|syllabus|announced|confirmed|told|wrote|said|printed|slides? \d+)\b/i;
const unmarkedArabic = s => s.replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا');
/** What a text claims about the exam without proof: { words, source }. source: it names one, so it is only pointed out. */
export function claim(s) {
  let sourced = null;
  for (const sentence of s.split(/(?<=[.!?؟])\s+|\n/)) {
    const m = sentence.match(GUESS) || (EXAM.test(sentence) && sentence.match(GUESS_THERE)) || unmarkedArabic(sentence).match(GUESS_ELSEWHERE) || (EXAM_ELSEWHERE.test(sentence) && sentence.match(GUESS_WITH_EXAM));
    if (!m || DENIED.test(sentence.slice(0, m.index))) continue; const found = { words: m[0].trim(), source: SOURCE.test(sentence) }; if (!found.source) return found; sourced ||= found;          // one with a source doesn't excuse the next one
  }
  return sourced;
}
const CLASSES = new Set('frac formula steps note trap slot tablewrap fit code codehead copy t-k t-s t-c t-n first-steps'.split(' '));

/** Pictures that need one country, one job or an old habit. A student somewhere else has to learn the trick before it helps. */
const LOCAL = /\b(door ?mat|recep?tionist|butler|bouncer|doorman|mail ?man|post ?man|post office|staff uniform|relay race|baseball|cricket|touchdown|home run|thanksgiving|halloween|christmas|santa|pub|casino|poker|toll booth|food truck|speed dial|phone (box|book)|trolley|milkman|sunday|papa)s?\b/i;
/** Several things in one paragraph, where each should have its own line: "1. … 2. …", or two bold names with a colon. */
function crowded(model) {
  const lines = String(model || '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').split(/<\/?(?:li|p|div|td|th|tr|ul|ol|table)\b[^>]*>|<br\s*\/?>/);
  return lines.some(l => { const t = l.replace(/<[^>]+>/g, ''); return (/(^|\s)1[.)]\s/.test(t) && /\s2[.)]\s/.test(t)) || (l.match(/<b>[^<]{2,60}<\/b>(?: \([^)]*\))?\s*(?::|is\b|are\b|controls?\b)/g) || []).length > 1; });
}

/** How much of the hook's wording is already in the rest of the topic, from 0 to 1. Only for hooks without a picture, a letter pattern or a quote. */
const stem = s => [...new Set(bare(s).toLowerCase().match(/\p{L}{4,}/gu) || [])].map(w => w.replace(/(ing|ed|es|s)$/, '').slice(0, 7));
function retold(t) { const h = stem(t.hook), rest = new Set(stem([t.title, t.sum, ...(t.keys || []), ...(t.terms || []).flat()].join(' '))); return h.length < 4 || /[“"]|<b>\p{L}{1,3}<\/b>\p{L}/u.test(t.hook) ? 0 : h.filter(w => rest.has(w)).length / h.length; }

export function quality({ course, topics, questions, exams, drills, originals = [], lists = [], comparisons = [], knowledge = [], random }) {
  const fix = [], note = []; const must = (at, what) => fix.push(`${at}: ${what}`), look = (at, what) => note.push(`${at}: ${what}`);
  if (exams.length && !originals.length) look('originals.js', 'is empty. If the past papers came as PDF, scans or photos, students can also write on the real pages: see “originals.js: the real papers” in content-format.md. Ask the user first');
  /** Rules for every piece of text. original = copied from a past paper, so its wording stays as it is. */
  function text(at, s, { original = false } = {}) {
    if (!s) return; const t = bare(s), noSvg = String(s).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<div class="code"[\s\S]*?<\/pre><\/div>/g, ' ');
    if (/\*\*[^*\n]+\*\*|(^|\n)\s*#{1,4} |(^|\n)\s*[-*] \p{L}|`[^`\n]+`/u.test(t)) must(at, 'has Markdown (**bold**, # or - lists, backticks). These fields are HTML: <b>, <ul><li>, <code>');
    if (/\\(frac|times|sum|div|text|left|cdot)\b|\$\$|\\\(|\\\[/.test(t)) must(at, 'has LaTeX. Use frac(), formula() and the signs × ÷ − Σ');
    // only real tags: a web course shows &lt;p style="…"&gt;, class="box" and #ff0000 as text
    if (/<[a-z][^>]*\s(style|color|bgcolor|background)\s*=|<(font|center)\b/i.test(noSvg)) must(at, 'has its own style or colour. The look comes from the engine: use the helpers in kit.js');
    for (const m of noSvg.matchAll(/<[a-z][^>]*\sclass="([^"]+)"/gi)) for (const c of m[1].split(' ')) if (!CLASSES.has(c)) must(at, `uses the class "${c}", which is not one of the helpers in kit.js`);
    if (/<h[12][\s>]/.test(noSvg)) must(at, 'has an <h1> or <h2>. The page already has its headings; inside a topic use <h3> or a bold line');
    if (/(<br\s*\/?>\s*){2}/.test(s)) must(at, 'uses <br><br> for space. Use separate <p>');
    if (/\p{Extended_Pictographic}/u.test(t.replace(/[©®™↔↕↩↪▶◀]/g, ''))) must(at, 'has an emoji');
    if (PLACEHOLDER.test(t) || TODO.test(t)) must(at, 'still has placeholder text');
    if (/\d\s?\*\s?\d|\d\s+x\s+\d/.test(t)) must(at, 'writes × as * or x. If it is code, put it in <code>');
    const power = noSvg.replace(/<code>[\s\S]*?<\/code>/g, ' ').match(/[\p{L}\p{N}.)]*[\p{L}\p{N})]\^(?:\([^)<]{1,20}\)|[−–-]?[\p{L}\p{N}]+)/u); if (power) must(at, `writes a power with ^ ("${power[0]}"). Write 10<sup>8</sup>, or 10⁸ in plain text such as a unit or a choice. If it is code, put it in <code>`);
    // "10 ÷ 5" in a sentence in Arabic is shown as "5 ÷ 10", unless Latin letters stand before it
    for (const l of bare(noSvg.replace(/<bdi>[\s\S]*?<\/bdi>/g, ' ')).split('\n')) {
      const sum = way(l) === 'rtl' && [...l.matchAll(/[$€£]?\d[\d.,]*\s*(?:[×÷=+−*<>≤≥≈]|\s[/-]\s)\s*[^\s\u0590-\u08ff][^\u0590-\u08ff]*/g)].find(m => !/[a-z]/i.test(l.slice(0, m.index).match(/\p{L}(?!.*\p{L})/u)?.[0] || ''));
      if (sum) { const it = sum[0].trim().replace(/[.,:;]+$/, ''); must(at, `has "${it}" inside a sentence that reads from right to left, so it is shown turned round. Write <bdi>${it}</bdi>`); break; }
    }
    if (/\d\s-\s\d/.test(t)) must(at, 'writes minus as a hyphen between numbers. Use − (or an en dash without spaces for a range, 3–5). If it is code, put it in <code>');
    for (const w of wrongSums(s)) must(at, `the calculation is wrong: ${w}`);
    longTables(at, s);
    if (original) return;
    if (/—/.test(t)) must(at, 'has an em dash. Use a full stop, a comma or brackets');
    const guess = claim(t); if (guess) (guess.source ? look : must)(at, guess.source ? `says something about the exam: "${guess.words}". It names a source, so it may stay if that source really says it` : `claims something about the exam that nobody can prove: "${guess.words}". Say what a paper or the instructor really shows, such as "asked on the 2023 final", or leave it out`);
    const filler = t.match(FILLER); if (filler) must(at, `has filler: "${filler[0].trim()}". Say the thing itself`);
    for (const line of t.split('\n')) for (const sentence of line.split(/(?<=[.!?])\s+/)) if (words(sentence) > 34) look(at, `has a very long sentence (${words(sentence)} words): "${sentence.trim().slice(0, 60)}…"`);
  }

  /** Rows that become cards on a phone. Many of them are a long way to scroll, above all in a question, where the student looks things up. */
  function longTables(at, s) {
    for (const [tab] of String(s).matchAll(/<table>[\s\S]*?<\/table>/g)) { const cols = (tab.match(/<th>/g) || []).length, rows = (tab.match(/<tr>/g) || []).length - 1; if (cols > 2 && rows > 6 && !/\{\{\d+\}\}/.test(tab)) look(at, `has a table of ${rows} rows and ${cols} columns that turns into ${rows} cards on a phone. Shorter words let it stay a table, or join columns until two are left: ['<b>C</b>, after A', '12']`); }
  }
  for (const s of ['blurb', 'title']) for (const c of course.chapters) text(`chapter ${c.id} ${s}`, c[s]);
  (course.ask || []).forEach((s, i) => text(`course.ask ${i + 1}`, s)); for (const g of course.named || []) text(`course.named ${g.id} note`, g.note);        // not its lines: those are the instructor's own words
  for (const e of exams) { text(`exam ${e.id} note`, e.note); for (const s of e.sections || []) for (const k of ['title', 'intro']) text(`exam ${e.id}, ${s.title}`, s[k], { original: true }); }
  if (!knowledge.length || (knowledge.length === 1 && knowledge[0] === 'sample.md')) must('knowledge/', 'has no course material, so the AI knows nothing beyond the topics. Add one file per slide deck, handout and paper'); else if (knowledge.includes('sample.md')) must('knowledge/sample.md', 'is from the template. Delete it');
  if (course.papers?.length === 0 && course.similarity !== 'none') must('course.similarity', `is '${course.similarity}', but there is no past paper in course.papers. Write 'none', or the AI says that the papers are a guide to the exam`);
  if (knowledge.length && !knowledge.includes('exam-format.md') && !knowledge.includes('sample.md')) look('knowledge/exam-format.md', 'is missing: what this semester\'s exam looks like, from the questions to the user. Kinds of questions, time, marks, what is covered and allowed, and what is not known. There is an example in content-format.md');
  if (topics.length < 10) look('topics', `only ${topics.length}. Most courses need 25 to 45`); const most = Math.max(50, course.chapters.length * 8); if (topics.length > most) look('topics', `${topics.length} is too many for one to three days (${most} would be plenty for ${course.chapters.length} chapters). Merge or drop some`);
  if (!course.ask || course.ask.length < 3) must('course.ask', 'needs three or four starter questions about this course');
  for (const c of course.chapters) { const n = topics.filter(t => t.ch === c.id).length; if (n > 14) look(`chapter ${c.id}`, `has ${n} topics. Split it`); if (!c.blurb) must(`chapter ${c.id}`, 'has no blurb'); }

  const hooks = new Map();
  for (const t of topics) {
    const at = `topic ${t.id}`, body = String(t.body || ''), n = words(body), asked = questions.some(q => q.topic === t.id && q.paper), calcs = [...questions.filter(q => q.type === 'calc'), ...drills.map(d => { try { return { ...d.make(random(7)), topic: d.topic }; } catch { return {}; } })].some(q => q.topic === t.id && !q.equations && typeof q.first !== 'string'), shown = /<table|class="steps|<figure|class="formula|<ul|<ol|class="code"/.test(body);
    text(at, body); text(at + ' sum', t.sum); text(at + ' hook', t.hook); (t.keys || []).forEach((k, i) => text(`${at} key ${i + 1}`, k)); (t.terms || []).forEach(([a, b]) => { text(`${at} term`, a); text(`${at} term ${a}`, b); });
    (t.eqs || []).flat().forEach((s, i) => text(`${at} equation text ${i + 1}`, s)); for (const [k, v] of Object.entries(t.first || {})) [v].flat(2).forEach(s => text(`${at} first ${k}`, s));
    if (/[.:]$/.test(t.title)) must(at, 'the title ends with a full stop or colon'); if (t.title.length > 64) must(at, 'the title is too long for the list (64 characters)');
    const big = t.title.split(' ').slice(1).filter(w => /^[A-Za-z]{4,}$/.test(w)); if (big.length > 2 && big.every(w => /^[A-Z][a-z]/.test(w))) must(at, 'the title is in Title Case. Only the first word and names get a capital');
    if (words(t.sum) > 28) must(at, `sum has ${words(t.sum)} words. One sentence, at most 28`);
    if (t.level !== 'extra' && n < 55) must(at, `the explanation is only ${n} words. A student must be able to learn it from this page: the idea, an example, the detail`);
    if (t.level !== 'extra' && !shown) look(at, 'is only paragraphs. A table, steps(), a list or a figure() is easier to remember');
    if (t.level !== 'extra' && !/example|class="steps|<figure|<table|class="code"/i.test(body)) look(at, 'has no example');
    if ((t.keys || []).length < 2 || (t.keys || []).length > 5) must(at, 'needs 2 to 5 keys'); (t.keys || []).forEach((k, i) => { if (words(k) > 22) must(at, `key ${i + 1} has ${words(k)} words. A key is one line, at most 22`); });
    if (calcs && !t.eqs && !/class="formula/.test(body)) must(at, 'has calculations but no equation, so their "Equations" panel and the cram sheet are empty. Put the rule in formula() or eqs. If there truly is none, write equations: [] on the question');
    if (retold(t) > .75) look(at, 'the hook mostly repeats the sum, keys and terms. A trick adds something: a picture from daily life, or a pattern in the letters');
    const local = bare(t.hook).match(LOCAL); if (local) look(at, `the hook needs "${local[0]}", which not every student knows. Use the letters of the name, or something everybody has: a phone, a message, a school, a road`);
    if (words(t.hook) > 34) look(at, `the hook has ${words(t.hook)} words. A trick is short: at most about 25`);
    if (LAZY_HOOK.test(bare(t.hook)) || words(t.hook) < 4) must(at, 'the hook is not a memory trick. Give a picture, a contrast or a pattern in the letters');
    if (same(t.hook) === same(t.sum) || (t.keys || []).some(k => same(k) === same(t.hook))) must(at, 'the hook repeats the sum or a key');
    if (hooks.has(same(t.hook))) must(at, `has the same hook as ${hooks.get(same(t.hook))}`); hooks.set(same(t.hook), at);
    if (!t.src) must(at, 'has no src. Say which slides or paper it comes from'); if (t.level !== 'extra' && !(t.terms || []).length) look(at, 'has no terms, so no flashcards');
    if (/<mark>/.test(body + t.keys) && (course.similarity === 'none' || course.papers?.length === 0)) must(at, 'uses <mark>, but there are no past papers');
    for (const pre of body.match(/<pre>[\s\S]*?<\/pre>/g) || []) for (const l of pre.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').split('\n')) if (l.length > 33 && /\S\s+(\/\/|\/\*|# |-- )/.test(l)) look(at, `a phone cuts off the comment at the end of this line of code: "${l.trim().slice(0, 44)}…". Put it on the line above`);
    if (asked && !/<mark>/.test(body) && course.similarity !== 'none') look(at, 'was asked on a past paper, but nothing in its body is marked with <mark>');
    if (!t.drill && questions.filter(q => q.topic === t.id && q.type === 'calc').length && /class="formula/.test(body)) look(at, 'has a formula and calculation questions, but no drill');
    for (const tab of body.match(/<table[\s\S]*?<\/table>/g) || []) if ((tab.match(/<th>/g) || []).length > 2 && [...tab.matchAll(/<tr><td[^>]*>([\s\S]*?)<\/td>/g)].every(m => /^\d+\.?$/.test(bare(m[1]).trim()))) look(at, 'has a table whose first column is only step numbers. On a phone each row becomes a card with the title "1". Put the number and the step in one cell, so that two columns are left, or use steps()');
    for (const svg of body.match(/<svg[\s\S]*?<\/svg>/g) || []) { if (!/viewBox=/.test(svg) || !/aria-label=/.test(svg)) must(at, 'a figure needs viewBox and aria-label'); if (/(fill|stroke)="(?!none|var\(|url\(|currentColor|context-)[^"]+"/.test(svg) || /(fill|stroke):\s*(?!none|var\(|currentColor)[#a-z]/i.test(svg)) must(at, 'a figure has fixed colours, so it breaks in dark mode. Use var(--ink), var(--line), var(--pen)…'); }
  }
  if (topics.length >= 10 && !topics.some(t => /<figure/.test(t.body))) look('topics', 'no figure() in the whole course. Two to six diagrams help: look for steps, a cycle, kinds, levels, a schedule or a curve (flow, cycle, tree, stairs, timeline, graph, network in ../app/draw.js)');

  const seen = new Map();
  for (const q of questions) {
    const at = `question ${q.id}`, original = !!q.paper, key = same([q.q, q.text, ...(q.options || [])].join(' '));
    text(at, q.q, { original }); (q.options || []).forEach((o, i) => text(`${at} option ${i + 1}`, o, { original })); text(at + ' why', q.why); text(at + ' steps', q.steps); text(at + ' model', q.model, { original });
    for (const k of ['rows', 'choices', 'points']) (q[k] || []).forEach((s, i) => text(`${at} ${k.slice(0, -1)} ${i + 1}`, [s].flat()[0], { original }));
    (q.parts || []).forEach((p, i) => ['label', 'pre', 'unit'].forEach(k => text(`${at} ${k} ${i + 1}`, p[k], { original })));
    if (q.type === 'fill' && !q.code) blanks(at, String(q.text), original);
    if (q.type === 'fill' && !q.code && /\n\s*(?:\d+[.)]|\p{L}[.)]\s|[^\n:[]{1,40}:\s*\[\[)/u.test(q.text)) must(at, "has line breaks in text that nobody sees: the lines run into each other. Write <br> between them, or add code: 'text' when it is code");
    if (/<svg/.test(q.q) && !/<figcaption>/.test(q.q)) must(at, 'has a picture without a caption. The AI and a screen reader cannot see the picture: write its facts in the caption (names, numbers, addresses), but not the answer');
    const twin = seen.get(key), answer = JSON.stringify([q.answer, q.answers, q.parts?.map(p => p.answer)]), shows = identity(q); seen.set(key, { at, answer, shows, paper: q.paper });
    if (twin && !(q.paper && twin.paper && q.paper !== twin.paper)) must(at, `asks the same as ${twin.at}`); else if (twin && twin.shows === shows && twin.answer !== answer) must(at, `is the same question as ${twin.at}, but has another answer`);
    if (q.why && (LAZY_WHY.test(bare(q.why)) && words(q.why) < 12 || words(q.why) < 3)) must(at, 'the why only says that it is right. Give the reason, or why the tempting answer is wrong');
    if (words(q.why) > 45) look(at, `the why has ${words(q.why)} words. One or two sentences`);
    if (q.type === 'calc') calc(at, q);
    if (q.type === 'short') {
      const n = words(q.model), line = /<(li|p|tr|br)\b/.test(q.model);
      if (crowded(q.model)) must(at, "the model answer puts several things in one paragraph. Give each its own line: bullets(['<b>X</b>: …', '<b>Y</b>: …']), or steps([…]) when the order counts");
      else if (!line && n > 25 && (q.points || []).length > 1) look(at, "the model answer is one block of text for several marks. If it has parts, give each its own line with bullets([…]) or steps([…])");
      if (n > 75) look(at, `the model answer has ${n} words. Students must remember it: keep what earns the marks and cut the rest`);
    }
    if ((q.type === 'mcq' || q.type === 'multi') && !original) {
      if (q.options.some(o => /^(all|none|both) of (the )?(above|these)|^(all|none) of them/i.test(bare(o).trim()))) must(at, 'uses "all / none of the above". Write a real wrong option');
      if (q.options.length < 3) must(at, 'needs at least three options');
      if (q.type === 'mcq') { const len = q.options.map(words), others = Math.max(...len.filter((_, i) => i !== q.answer)); if (len[q.answer] > 5 && len[q.answer] > others * 1.7) must(at, 'the right option is much longer than the others, which gives it away'); }
    }
  }
  const asks = new Map();
  for (const l of lists) {
    const at = `list "${bare(l.q).slice(0, 50)}"`; text(at, l.q); text(at + ' hook', l.hook); (l.items || []).forEach((x, i) => { [].concat(x).forEach(s => text(`${at} item ${i + 1}`, s)); if (words([].concat(x).join(' ')) > 24) must(at, `item ${i + 1} is too long (${words([].concat(x).join(' '))} words). The name, then at most about 12 words`); });
    if (asks.has(same(l.q))) must(at, 'is there twice'); asks.set(same(l.q), 1); if ((l.items || []).length > 9) look(at, `has ${l.items.length} items. Nobody is asked for that many: split it, or say how many are enough with any`);
  }
  for (const c of comparisons) {
    const at = `comparison "${bare(c.q).slice(0, 50)}"`; text(at, c.q); text(at + ' the same', c.same); text(at + ' hook', c.hook); c.sides.forEach(s => text(at + ' side', s));
    c.rows.forEach((row, i) => { row.forEach(s => text(`${at} row ${i + 1}`, s)); const long = row.find(s => words(s) > 14); if (long) must(at, `row ${i + 1} has a cell of ${words(long)} words. At most 14: only the difference`); if (new Set(row.slice(1).map(s => String(s).replace(/<[^>]+>/g, '').trim().toLowerCase())).size === 1) must(at, `row ${i + 1} says the same for all. That is no difference: put it in same: '…'`); });
    if (c.rows.length < 2) must(at, 'has only one difference. An exam wants at least two'); if (c.rows.length > 6) look(at, `has ${c.rows.length} rows. Keep the four or five that earn marks`);
    if (asks.has(same(c.q))) must(at, 'is there twice, or also in lists.js'); asks.set(same(c.q), 1);
  }
  if (topics.length >= 10 && !comparisons.length) look('comparisons.js', 'is empty. Exams love “compare X and Y”: collect the pairs that get mixed up there, and the cram sheet gets a tab “Comparisons”. See “comparisons.js” in content-format.md');
  if (topics.length >= 10 && !lists.length) look('lists.js', 'is empty. Collect every “list the types of X” and “list the steps of Y” of the slides there, and the cram sheet gets a tab “List questions”. See “lists.js” in content-format.md');
  const mcq = questions.filter(q => q.type === 'mcq' && !q.paper), tf = questions.filter(q => q.type === 'tf' && !q.paper);
  if (mcq.length >= 12) {
    const places = {}; mcq.forEach(q => { places[q.answer] = (places[q.answer] || 0) + 1; });
    for (const [p, n] of Object.entries(places)) if (n / mcq.length > .45) must('questions', `the right answer is ${'ABCDEFGH'[p]} in ${n} of ${mcq.length} multiple choice questions. Move it around`);
    const longest = mcq.filter(q => q.options.every((o, i) => i === q.answer || words(o) < words(q.options[q.answer]))).length; if (longest / mcq.length > .5) must('questions', `the right option is the longest in ${longest} of ${mcq.length}. Students learn to pick the longest`);
  }
  if (tf.length >= 8) { const yes = tf.filter(q => q.answer).length / tf.length; if (yes < .25 || yes > .75) must('questions', `${Math.round(yes * 100)}% of your true or false questions are true. Aim for about half`); }

  /** The sentence as it reads with its blanks filled in. */
  function blanks(at, s, original) {
    const bits = s.split(BLANK), full = bits.map((b, i) => (i % 2 ? answersOf(b)[0].replace(/&/g, '&amp;').replace(/</g, '&lt;') : b)); text(at + ' text', full.join(''), { original });
    for (let i = 1; i < bits.length; i += 2) {
      const own = full[i].trim().toLowerCase().split(/\s+/), before = bare(bits[i - 1]).match(/(?:^|[\s(“"])([\p{L}\p{N}]{3,})\s+$/u)?.[1].toLowerCase(), after = bare(bits[i + 1]).match(/^\s+([\p{L}\p{N}]{3,})(?![\p{L}\p{N}-])/u)?.[1].toLowerCase();
      const twice = before === own[0] ? before : after === own.at(-1) ? after : ''; if (twice) must(at, `with the blank [[${full[i]}]] filled in, the sentence says "${twice} ${twice}". Put the form that fits the sentence first and the other one after a bar, such as [[transmission|transmission delay]] delay`);
    }
  }
  function calc(at, q) {
    const given = numbersIn(q.steps);
    q.parts.forEach((p, i) => { if (!given.some(x => nearly(Math.abs(x), { ...p, answer: Math.abs(p.answer) }))) must(at, `the answer of part ${i + 1} (${p.answer}) is nowhere in the steps`); });
    if (!/<b>/.test(q.steps)) must(at, 'no result in the steps is bold. Put each final answer in <b>');
  }
  for (const d of drills) for (let seed = 1; seed <= 40; seed++) {
    const before = fix.length; let q; try { q = d.make(random(seed * 104729)); } catch { break; }
    text(`drill ${d.id}`, q.q); text(`drill ${d.id} steps`, q.steps); calc(`drill ${d.id}`, q);
    if (fix.length > before) break;
  }
  return { fix, note };
}
