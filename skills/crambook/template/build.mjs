// Checks the course files and writes what the Worker and the page need from them.
//   node build.mjs [folder]          check, then write worker/knowledge.js and the title in public/index.html
//   node build.mjs --check [folder]  only check
//   node build.mjs --strict          also stop when the writing needs fixing (quality.mjs). Must pass before a site is handed over
// `wrangler dev` and `wrangler deploy` run this first, so a broken course never goes live.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { quality } from './quality.mjs';

const args = process.argv.slice(2), checkOnly = args.includes('--check'), strict = args.includes('--strict');
const root = path.resolve(args.find(a => !a.startsWith('--')) || path.dirname(process.argv[1]));
const load = async f => (await import(pathToFileURL(path.join(root, 'public/course', f + '.js')))).default;
const problems = [], warnings = [];
const bad = (where, what) => problems.push(`${where}: ${what}`), warn = (where, what) => warnings.push(`${where}: ${what}`);

const [course, topics, questions, exams, drills] = await Promise.all(['course', 'topics', 'questions', 'exams', 'drills'].map(load));
const chapters = new Set(course.chapters.map(c => c.id)), papers = new Set(course.papers.map(p => p.id));
const topicIds = new Set(topics.map(t => t.id)), drillIds = new Set(drills.map(d => d.id)), questionById = new Map(questions.map(q => [q.id, q]));

const TYPES = ['tf', 'mcq', 'multi', 'fill', 'match', 'calc', 'short'];
const unique = (list, what) => { const seen = new Set(); for (const x of list) { if (!x.id) bad(what, 'something has no id'); if (seen.has(x.id)) bad(what, `the id "${x.id}" is used twice`); seen.add(x.id); } };
unique(topics, 'topics'); unique(questions, 'questions'); unique(drills, 'drills'); unique(exams, 'exams');

const VOID = new Set('area base br col hr img input link meta source track wbr path circle rect line polyline polygon ellipse use stop'.split(' '));
function html(where, s) {
  if (typeof s !== 'string' || !s.trim()) return bad(where, 'is empty');
  if (/undefined|\[object|NaN/.test(s)) bad(where, 'contains "undefined", "NaN" or "[object"');
  if (/<script/i.test(s)) bad(where, 'contains a <script>');
  const stack = [];
  for (const m of s.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const tag = m[2].toLowerCase();
    if (VOID.has(tag) || m[4]) continue;
    if (!m[1]) stack.push(tag); else if (stack.pop() !== tag) return bad(where, `the tag </${tag}> does not match`);
  }
  if (stack.length) bad(where, `<${stack.pop()}> is never closed`);
}
function parts(where, q) {
  if (q.equations) q.equations.forEach((e, i) => { const eq = [].concat(e)[0]; if (!topicIds.has(eq) && !String(eq).includes(' = ')) bad(where, `equations ${i + 1} is not a topic id or an equation`); });
  if (q.first && !topics.find(t => t.id === (q.first === true ? q.topic : q.first))?.first) bad(where, `first points at a topic without first`);
  if (!Array.isArray(q.parts) || !q.parts.length) return bad(where, 'needs parts');
  q.parts.forEach((p, i) => { if (!p.label) bad(where, `part ${i + 1} has no label`); if (!Number.isFinite(p.answer)) bad(where, `the answer of part ${i + 1} is not a number`); if (p.tol !== undefined && !(p.tol >= 0)) bad(where, `the tol of part ${i + 1} is not a number`); });
  html(where + ' steps', q.steps);
  if (q.layout) { html(where + ' layout', q.layout); q.parts.forEach((_, i) => { if (q.layout.split(`{{${i}}}`).length !== 2) bad(where, `the layout must contain {{${i}}} once`); }); }
}

for (const c of course.chapters) if (!topics.some(t => t.ch === c.id)) bad(`chapter ${c.id}`, 'has no topics');
if (!['high', 'some', 'none'].includes(course.similarity)) bad('course', 'similarity must be high, some or none');
for (const t of topics) {
  const at = `topic ${t.id}`;
  if (!/^[a-z0-9-]+$/.test(t.id)) bad(at, 'the id may only have a-z, 0-9 and -');
  if (!chapters.has(t.ch)) bad(at, `unknown chapter "${t.ch}"`);
  if (!['must', 'likely', 'extra'].includes(t.level)) bad(at, 'level must be must, likely or extra');
  if (!t.title) bad(at, 'has no title');
  html(at + ' sum', t.sum); html(at + ' body', t.body); html(at + ' hook', t.hook);
  if (!Array.isArray(t.keys) || !t.keys.length) bad(at, 'needs keys'); else t.keys.forEach((k, i) => html(`${at} key ${i + 1}`, k));
  if (t.eqs !== undefined && (!Array.isArray(t.eqs) || !t.eqs.length)) bad(at, 'eqs must be a list of equations');
  else for (const [i, e] of (t.eqs || []).entries()) { const [eq, caption] = [].concat(e); html(`${at} equation ${i + 1}`, eq); if (caption) html(`${at} equation ${i + 1} caption`, caption); if (!String(eq).includes(' = ')) bad(at, `equation ${i + 1} has no = with a space on both sides`); }
  if (!t.eqs && !/class="(formula|slot)"/.test(t.body) && [...(t.keys || []), t.body].some(k => /(^|>)[^<=.]{1,40} = [^<=.]*[A-Za-z][^<=.]* [÷×−/*] [^<=.]*[A-Za-z]/.test(k))) warn(at, 'looks like it has an equation, but the cram sheet will not list it: use formula() or eqs');
  if (t.first) {
    const f = t.first, into = [].concat(f.into || '');
    if (!f.missing) bad(at, 'first needs missing: the part the question does not give, such as "C"'); else html(at + ' first missing', f.missing);
    html(at + ' first spot', f.spot); if (f.from) html(at + ' first from', f.from); into.forEach(x => html(at + ' first into', x));
    if (!into[0].includes('class="slot"')) bad(at, 'first into must mark the calculated part with slot()');
    if (!Array.isArray(f.steps) || !f.steps.length) bad(at, 'first needs steps'); else { f.steps.flat().forEach((s, i) => html(`${at} first step text ${i + 1}`, s)); if (!f.steps.some(s => [].concat(s)[0].includes('class="slot"'))) bad(at, 'a step in first must mark its result with slot()'); }
  }
  if (t.drill && !drillIds.has(t.drill)) bad(at, `unknown drill "${t.drill}"`);
  const n = questions.filter(q => q.topic === t.id).length;
  if (t.level !== 'extra' && n < 2) warn(at, `only ${n} question${n === 1 ? '' : 's'}; must and likely topics want at least 2`);
  const words = t.body.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).length;
  if (words > 420) warn(at, `the explanation is long (${words} words)`);
}
for (const q of questions) {
  const at = `question ${q.id}`;
  if (!TYPES.includes(q.type)) { bad(at, `unknown type "${q.type}"`); continue; }
  if (!topicIds.has(q.topic)) bad(at, `unknown topic "${q.topic}"`);
  html(at + ' q', q.q);
  if (q.why) html(at + ' why', q.why); else if (!['calc', 'short'].includes(q.type)) bad(at, 'has no why');
  if (q.paper) { if (!papers.has(q.paper)) bad(at, `unknown paper "${q.paper}"`); if (!(q.marks > 0)) bad(at, 'a past-paper question needs marks'); if (!q.n) bad(at, 'a past-paper question needs n, such as "Q1.3"'); }
  if (q.type === 'tf' && typeof q.answer !== 'boolean') bad(at, 'answer must be true or false');
  if (q.type === 'mcq' || q.type === 'multi') {
    if (!Array.isArray(q.options) || q.options.length < 2) { bad(at, 'needs options'); continue; }
    if (new Set(q.options).size !== q.options.length) bad(at, 'two options are the same');
    const answers = q.type === 'mcq' ? [q.answer] : q.answer;
    if (!Array.isArray(answers) || (q.type === 'multi' && answers.length < 2) || !answers.every(a => Number.isInteger(a) && a >= 0 && a < q.options.length)) bad(at, 'answer does not point at an option');
  }
  if (q.type === 'fill' && !/\[\[[^\]]+\]\]/.test(q.text || '')) bad(at, 'text has no [[blank]]');
  if (q.type === 'match') { if (!q.rows?.length || !q.choices?.length) bad(at, 'needs rows and choices'); else for (const [, a] of q.rows) if (!q.choices.includes(a)) bad(at, `"${a}" is not in choices`); }
  if (q.type === 'calc') parts(at, q);
  if (q.type === 'short') { html(at + ' model', q.model); if (!q.points?.length) bad(at, 'needs points'); if (!(q.marks > 0)) bad(at, 'needs marks'); }
}
const close = (a, b) => Math.abs(a - b) < 1e-6, used = new Set();
for (const e of exams) {
  if (!papers.has(e.id)) bad(`exam ${e.id}`, 'is not in course.papers');
  let total = 0;
  for (const s of e.sections) {
    const at = `exam ${e.id}, ${s.title}`;
    let sum = 0;
    for (const id of s.items) { const q = questionById.get(id); used.add(id); if (!q) bad(at, `unknown question "${id}"`); else { sum += q.marks || 0; if (q.paper !== e.id) bad(at, `"${id}" is not tagged paper: '${e.id}'`); } }
    if (!close(sum, s.marks)) bad(at, `the questions add up to ${sum} marks, not ${s.marks}`);
    total += s.marks;
  }
  if (!close(total, e.total)) bad(`exam ${e.id}`, `the sections add up to ${total} marks, not ${e.total}`);
}
for (const q of questions) if (q.paper && !used.has(q.id)) bad(`question ${q.id}`, 'has a paper but is not in exams.js');

// the same number source as the site (app/util.js), so drills are tested the way students get them
const random = seed => { const next = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (a, b, step = 1) => a + step * Math.floor(next() * (Math.floor((b - a) / step) + 1)), pick: list => list[Math.floor(next() * list.length)] }; };
for (const d of drills) {
  if (!topicIds.has(d.topic)) bad(`drill ${d.id}`, `unknown topic "${d.topic}"`);
  for (let seed = 1; seed <= 200; seed++) {
    const before = problems.length;
    try { const q = d.make(random(seed * 7919)); html(`drill ${d.id} q`, q.q); parts(`drill ${d.id}`, { topic: d.topic, ...q }); } catch (e) { bad(`drill ${d.id}`, `crashed: ${e.message}`); }
    if (problems.length > before) { problems[problems.length - 1] += ` (seed ${seed * 7919})`; break; }
  }
}

/* ---------- is the engine still the tested one? engine.json has a fingerprint of every file (site.mjs seal) ---------- */
const sealed = await readFile(path.join(root, 'engine.json'), 'utf8').then(JSON.parse).catch(() => null);
if (sealed) for (const [file, mark] of Object.entries(sealed)) {
  const now = await readFile(path.join(root, file)).then(b => createHash('sha256').update(/\.woff2$/.test(file) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16)).catch(() => null);
  if (now !== mark) bad(file, `this engine file was ${now ? 'changed' : 'deleted'}. Put it back with: node <skill>/scripts/site.mjs update <site folder>. A course only changes public/course/, knowledge/ and wrangler.jsonc`);
} else bad('engine.json', 'is missing. Put it back with: node <skill>/scripts/site.mjs update <site folder>');

/* ---------- is it well written? ---------- */
const sources0 = (await readdir(path.join(root, 'knowledge')).catch(() => [])).filter(f => /\.(md|txt)$/.test(f));
const written = course.id === 'sample' || problems.length ? { fix: [], note: [] } : quality({ course, topics, questions, exams, drills, knowledge: sources0, random });
warnings.push(...written.note);

for (const w of warnings) console.log('  note   ' + w);
for (const w of written.fix) console.log('  FIX    ' + w);
if (problems.length) { for (const p of problems) console.error('  ERROR  ' + p); console.error(`\n${problems.length} problem${problems.length > 1 ? 's' : ''} in the course files.`); process.exit(1); }
console.log(`${course.code}: ${topics.length} topics, ${questions.length} questions, ${exams.length} ${exams.length === 1 ? "paper" : "papers"}, ${drills.length} drills. All good.`);
if (course.id === 'sample') console.log('This is still the sample course from the template.');
if (written.fix.length) { console.log(`${written.fix.length} thing${written.fix.length > 1 ? 's' : ''} to FIX in the writing before this is finished.`); if (strict) process.exit(1); } else if (course.id !== 'sample') console.log('The writing passes every quality check.');
if (checkOnly) process.exit(0);

/* ---------- what the AI knows ---------- */
const plain = s => String(s || '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<span class="frac"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/span>/g, '($1) / ($2)')
  .replace(/<\/(td|th)>/g, ' | ').replace(/<(li)[^>]*>/g, '\n- ').replace(/<\/?(p|div|tr|table|ul|ol|h\d|br|figcaption|pre)[^>]*>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
function answer(q) {
  if (q.type === 'tf') return q.answer ? 'True' : 'False';
  if (q.type === 'mcq') return plain(q.options[q.answer]);
  if (q.type === 'multi') return q.answer.map(i => plain(q.options[i])).join('; ');
  if (q.type === 'fill') return plain(q.text).replace(/\[\[([^\]|]+)[^\]]*\]\]/g, '_$1_');
  if (q.type === 'match') return q.rows.map(([a, b]) => `${plain(a)} = ${b}`).join('; ');
  if (q.type === 'calc') return q.parts.map(p => `${plain(p.label)}: ${p.pre || ''}${p.answer}${p.unit ? ' ' + p.unit : ''}`).join('; ') + '. Working: ' + plain(q.steps);
  return plain(q.model);
}
const ask = q => plain(q.q) + (q.options ? ' Options: ' + q.options.map((o, i) => `${'ABCDEF'[i]}) ${plain(o)}`).join('  ') : '') + (q.layout ? '\n' + plain(q.layout).replace(/\{\{\d+\}\}/g, '__') : '');
const files = (await readdir(path.join(root, 'knowledge')).catch(() => [])).filter(f => /\.(md|txt)$/.test(f)).sort();
const sources = await Promise.all(files.map(f => readFile(path.join(root, 'knowledge', f), 'utf8')));
const knowledge = [
  ...exams.map(e => `# PAST PAPER ${e.title} (id ${e.id})\n${plain(e.note)}\n` + e.sections.map(s => `## ${plain(s.title)} (${s.marks} marks)\n${plain(s.intro)}\n` + s.items.map(id => { const q = questionById.get(id); return `${q.n} (${q.marks}) ${ask(q)}\nANSWER: ${answer(q)}${q.why ? '\nWHY: ' + plain(q.why) : ''}`; }).join('\n')).join('\n')),
  '# THE STUDY SITE\nWhat the site teaches, topic by topic.\n' + topics.map(t => `## ${t.title} (id ${t.id}; ${t.src || ''})\n${plain(t.sum)}\n${plain(t.body)}\nKey points: ${t.keys.map(plain).join(' ')}${t.eqs ? '\nEquations: ' + t.eqs.map(e => plain([].concat(e).join(' : '))).join('; ') : ''}${t.first ? `\nWhen ${plain(t.first.missing)} is not given: ${plain(t.first.spot)} Calculate first: ${t.first.steps.map(s => plain([].concat(s).join(' : '))).join('; ')}. Then: ${plain([].concat(t.first.into).join(' : '))}` : ''}\nMemory trick: ${plain(t.hook)}`).join('\n\n'),
  ...sources.map((s, i) => `# SOURCE FILE ${files[i]}\n${s.trim()}`)
].join('\n\n');
await writeFile(path.join(root, 'worker/knowledge.js'), `// Written by build.mjs. Do not edit: change public/course/ or knowledge/ and run the build.\nexport const COURSE = ${JSON.stringify({ code: course.code, name: course.name, exam: course.exam, similarity: course.similarity, topics: topics.map(t => ({ id: t.id, title: plain(t.title) })) })};\nexport const KNOWLEDGE = ${JSON.stringify(knowledge)};\n`);

/* ---------- title, description and icon in index.html ---------- */
const page = path.join(root, 'public/index.html'), old = await readFile(page, 'utf8');
const e = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const icon = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#4338ca"/><rect x="8" y="35" width="48" height="13" rx="2" fill="#ffd84d"/><text x="32" y="43" font-size="26" text-anchor="middle" fill="#fff" stroke="#4338ca" stroke-width="5" paint-order="stroke" font-family="Arial" font-weight="700">${e(course.short)}</text></svg>`);
const title = `${course.code} ${course.exam}`, about = `Study guide for the ${course.code} ${course.name} ${course.exam.toLowerCase()} exam: short topics, past papers and practice.`;
const head = `<!-- course -->\n<title>${e(title)}</title>\n<meta name="description" content="${e(about)}">\n<meta property="og:title" content="${e(title)}">\n<meta property="og:description" content="${e(about)}">\n<link rel="icon" href="data:image/svg+xml,${icon}">\n<!-- /course -->`;
const fresh = old.replace(/<!-- course -->[\s\S]*?<!-- \/course -->/, () => head);
if (fresh !== old) await writeFile(page, fresh);
console.log(`The AI knows ${Math.round(knowledge.length / 1000)} thousand characters of course material (about ${Math.round(knowledge.length / 4000)}k tokens).`);
