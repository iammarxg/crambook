// One question on screen, for every type. Used by topics, practice, papers and AI quizzes.
import { h, icon, esc, number, plain, inline, shuffle, photoData, turn, latin, rtl, way, $, $$ } from './util.js';
import { select, tick, toast, disclosure } from './ui.js';
import { topicOf, paperOf, equationsFor, TYPE_NAMES, record, earned, isTerm } from './data.js';
import { ai, gradeAnswer, askAbout } from './ai.js';
import { enter, grow, glide } from './motion.js';
import { firstSteps } from './kit.js';
import { BLANK, answersOf, checkBlank, checkNumber } from './check.js';

const BLANKS = new RegExp(BLANK, 'g');
/** What is compared or shown as plain text: without the `marks` that an AI puts around code and names. */
const bare = s => String(s ?? '').replace(/`([^`]+)`/g, '$1').replace(/^\*\*(.+)\*\*$/, '$1').trim() || s;
/** An AI's model answer: lines that start with "-" or "1." become a list, like the answers of the course. */
function answerLines(s, t) {
  let out = '', open = '';
  for (const line of String(s).split(/\n+/).filter(l => l.trim())) { const m = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/), kind = m ? (m[1] ? 'ol' : 'ul') : '';
    if (kind !== open) { out += (open ? `</${open}>` : '') + (kind === 'ol' ? '<ol class="steps">' : kind ? '<ul>' : ''); open = kind; } out += m ? `<li>${t(m[2])}</li>` : `<p>${t(line)}</p>`; }
  return out + (open ? `</${open}>` : '');
}
/** Turns an AI-written question (plain text) into the same shape as a course question (safe HTML). */
export function fromAI(q) {
  const t = s => inline(s || ''), out = { ...q, id: 'ai-' + Math.random().toString(36).slice(2, 10), ai: true, q: t(q.q), why: t(q.why) };
  if (q.options) out.options = q.options.map(t);
  if (q.text) { const keys = []; out.text = t(q.text.replace(BLANKS, (_, k) => `\u0001${keys.push(answersOf(k).map(bare).join('|')) - 1}\u0001`)).replace(/\u0001(\d+)\u0001/g, (_, n) => `[[${keys[n]}]]`); }
  if (q.rows) { out.rows = q.rows.map(([a, b]) => [t(a), bare(b)]); out.choices = [...new Set(q.choices.map(bare))]; }
  if (q.model) { out.model = answerLines(q.model, t); out.points = (q.points || []).map(t); }
  if (q.parts) { out.parts = q.parts.map(p => ({ ...p, label: t(p.label) })); out.steps = `<ol class="steps">${q.parts.map(p => `<li>${t(p.label)} = ${t(p.expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ '))} = <b>${t(p.pre)}${number(p.answer)}${p.unit ? ' ' + t(p.unit) : ''}</b></li>`).join('')}</ol>`; }
  return out;
}

/** Boxes in tables: keeps room for a sign or a unit in the whole column, so that it never pushes one box out of line. The last columns of all tables count as one. */
function lineUp(layout, parts, spots) {
  const tables = $$('table', layout), longest = k => Math.max(0, ...parts.map(p => (p[k] || '').length)), keep = (cells, cls) => cells.forEach(c => c?.classList.add(cls));
  const last = tables.flatMap(t => [...t.rows].map(r => r.cells[r.cells.length - 1]));
  parts.forEach((p, i) => { const cell = spots[i].closest('td'); if (cell) for (const k of ['pre', 'unit']) if (p[k]) keep([...cell.closest('table').rows].map(r => r.cells[cell.cellIndex]), 'has-' + k); });
  if (longest('unit')) { layout.classList.add('units'); keep(last, 'has-unit'); }
  for (const k of ['pre', 'unit']) layout.style.setProperty('--' + k, longest(k));
}

const LETTERS = 'ABCDEFGH';

/** The answer to a question, only to read: beside a real paper that the student writes on. */
export function solution(q) {
  const list = items => h('ul', items.map(x => h('li', { html: x, dir: rtl(x) })));
  if (q.type === 'tf') return h('p.solution', h('b', q.answer ? 'True' : 'False'));
  if (q.type === 'mcq' || q.type === 'multi') return h('div.solution', [].concat(q.answer).map(i => h('p', h('b', `${LETTERS[i]}. `), h('span', { html: q.options[i], dir: rtl(q.options[i]) }))));
  if (q.type === 'fill') return h('div.solution', { class: q.code ? 'code-lines' : '', dir: q.code ? 'ltr' : rtl(q.text), html: q.text.replace(BLANKS, (_, k) => `<b>${esc(answersOf(k)[0])}</b>`) });
  if (q.type === 'match') return h('div.solution', list(q.rows.map(([a, b]) => `${a}: <b>${esc(b)}</b>`)));
  if (q.type === 'calc') return h('div.solution', list(q.parts.map(p => `${p.label}: <b>${esc(p.pre || '')}${number(p.answer)}${p.unit ? ' ' + esc(p.unit) : ''}</b>`)), h('div.working', { html: q.steps, dir: rtl(q.steps) }));
  return h('div.solution', h('div', { html: q.model, dir: rtl(q.model) }), q.points?.length ? [h('p.muted', 'What the answer needs'), list(q.points)] : null);
}

/**
 * mode 'practice': feedback straight away. mode 'exam': nothing is shown until finish().
 * Returns { el, q, marks, answered(), finish(), score (null until known), focusFirst(), key(e), save(), load(value) }.
 * save() gives what the student put in, or null; load() puts it back, so a paper survives a reload.
 */
const drafts = new Map();          // what was typed on a topic page and not checked yet, so going to another page and back loses nothing
export function mount(q, { mode = 'practice', n = null, showTopic = true, equations = false, draft = false, onequations, ondone } = {}) {
  // printed: only a question from a real paper has marks that a student sees. The marks of the others only weigh the answer
  const exam = mode === 'exam', marks = q.marks || 1, printed = !!(q.paper && q.marks), isCode = !!q.code;
  const api = { q, marks, score: null, done: false, answered: () => false, focusFirst() {}, key() {}, save: () => null, load() {} };
  const feedback = h('div.feedback', { 'aria-live': 'polite' });
  const answer = h('div.answer'), tip = h('div.first-tip', { tabindex: '-1' }), actions = h('div.row.q-actions');
  const topic = topicOf.get(q.topic);
  const where = q.paper ? h('span.asked', { dir: rtl(paperOf.get(q.paper).label) }, `${paperOf.get(q.paper).label}, ${q.n}`) : q.ai ? h('span.by-ai', icon('spark', 14), 'Written by AI') : null;
  api.el = h('article.q', { 'data-type': q.type, tabindex: '-1' },
    h('div.q-meta', n ? h('b.q-n', String(n)) : null, where, h('span', TYPE_NAMES[q.type]), q.paper && q.marks ? h('span', `${number(q.marks)} ${q.marks === 1 ? 'mark' : 'marks'}`) : null,
      showTopic && topic && !exam ? h('a', { href: '#/learn/' + topic.id, dir: rtl(topic.title) }, topic.title) : null),
    h('div.q-text', { html: q.q, dir: rtl(q.q) }), answer, tip, actions, feedback);

  let given = '';                    // what the student answered, in words, for the AI
  function close(ok, share, { bodies = [], keep } = {}) {
    if (api.done) return; api.done = true; api.score = share === null ? null : share * marks;
    api.el.classList.add('done', ok === null ? 'neutral' : ok ? 'right' : 'wrong');
    if (!exam) return grow(api.el, () => { finishUp(ok, share, bodies, keep); enter(feedback, { y: 6 }); });
    finishUp(ok, share, bodies, keep);
  }
  function finishUp(ok, share, bodies, keep) {
    if (!keep) actions.replaceChildren(); tip.replaceChildren();
    const verdict = ok === null ? null : h('b.verdict', icon(ok ? 'check' : 'x', 18), ok ? 'Correct' : share > 0 ? 'Partly right' : 'Not quite');
    feedback.replaceChildren(...[verdict, ...bodies, q.why ? h('p.why', { html: q.why, dir: rtl(q.why) }) : null, helpRow(ok)].filter(Boolean)); latin(api.el);
    if (share !== null && !api.quiet) { record(q, share >= 0.99); ondone?.(share, api); }
  }
  const context = () => `Question: ${plain(q.q)}${q.options ? '\nOptions: ' + q.options.map((o, i) => `${LETTERS[i]}) ${plain(o)}`).join('  ') : ''}${given ? '\nMy answer: ' + given : ''}\nCorrect answer: ${solution()}`;
  function solution() {
    if (q.type === 'tf') return q.answer ? 'True' : 'False';
    if (q.type === 'mcq') return plain(q.options[q.answer]);
    if (q.type === 'multi') return q.answer.map(i => plain(q.options[i])).join(' and ');
    if (q.type === 'fill') return plain(q.text.replace(BLANKS, (_, key) => esc(answersOf(key)[0])));
    if (q.type === 'match') return q.rows.map(([a, b]) => `${plain(a)} = ${b}`).join('; ');
    if (q.type === 'calc') return q.parts.map(p => `${plain(p.label)} = ${p.pre || ''}${number(p.answer)}${p.unit ? ' ' + p.unit : ''}`).join('; ') + '. Working: ' + plain(q.steps);
    return plain(q.model);
  }
  function helpRow(ok) {
    if (!ai.on) return null;
    return h('div.row.help', h('button.link', { onclick: () => askAbout(ok === false ? 'Why is my answer wrong? Explain it simply.' : 'Explain why this is the answer, simply.', context(), 'this question') }, icon('spark', 16), ok === false ? 'Explain my mistake' : 'Explain this'),
      h('button.link', { onclick: () => askAbout('Give me one more question like this one, then wait for my answer before you mark it.', context(), 'this question') }, 'Another like this'));
  }
  const checkButton = (run, label = 'Check answer') => { const b = h('button.btn', { onclick: run }, label); if (!exam) actions.append(b); return b; };

  /** For every type with something to type, choose or match: puts the right answer wherever the student left a gap, and marks what they did. Not counted as right. */
  const fillButton = (run, bodies = () => []) => { if (!exam) actions.append(h('button.btn.ghost.fill-btn', { onclick: () => grow(api.el, () => { given = '(I filled in the answers)'; run(); close(null, 0, { bodies: bodies() }); }) }, 'Fill in the answers')); };

  // an answer is kept as its words: after a change of the site the same option can stand in another place. Before version 10 it was its number
  const index = (options, v) => { if (typeof v === 'number') return v; const at = options.indexOf(v); if (at >= 0) return at; const like = options.map((o, i) => (plain(o) === plain(v) ? i : -1)).filter(i => i >= 0); return like.length === 1 ? like[0] : -1; };          // the same words, now in bold

  /* ---------- the answer area for each type ---------- */
  const kinds = {
    tf: () => choices(['True', 'False'], q.answer ? 0 : 1, 'pair'),
    mcq: () => choices(q.options, q.answer),
    multi() {
      const on = new Set(), boxes = q.options.map((o, i) => h('button.option', { role: 'checkbox', 'aria-checked': 'false', onclick: () => { if (!api.done) flip(i); } }, tick(), h('span', { html: o, dir: rtl(o) })));
      const flip = i => { on.has(i) ? on.delete(i) : on.add(i); boxes[i].setAttribute('aria-checked', String(on.has(i))); go.disabled = !on.size; };
      answer.append(h('div.options', { role: 'group' }, boxes));
      const go = checkButton(() => api.finish()); go.disabled = true;
      api.answered = () => on.size > 0; api.focusFirst = () => boxes[0].focus(); api.key = pressing(boxes);
      api.save = () => (on.size ? [...on].map(i => q.options[i]) : null); api.load = v => { const was = v.map(x => index(q.options, x)); boxes.forEach((_, i) => { if (on.has(i) !== was.includes(i)) flip(i); }); };
      const paint = () => boxes.forEach((b, i) => { b.setAttribute('aria-disabled', 'true'); if (q.answer.includes(i)) b.classList.add('correct'); else if (on.has(i)) b.classList.add('mistake'); });
      fillButton(() => { paint(); q.answer.forEach(i => boxes[i].setAttribute('aria-checked', 'true')); });
      api.finish = () => {
        given = [...on].map(i => plain(q.options[i])).join(' and ');
        const hit = [...on].filter(i => q.answer.includes(i)).length, share = Math.max(0, hit - (on.size - hit)) / q.answer.length;
        paint();
        close(share === 1, share);
      };
    },
    fill() {
      const pieces = q.text.split(BLANK), inputs = [];
      const box = h(isCode ? 'div.blanks.code' : 'div.blanks', { dir: isCode ? 'ltr' : rtl(q.text) });
      pieces.forEach((p, i) => {
        if (i % 2 === 0) { box.append(h('span', { html: p })); return; }
        const all = answersOf(p).map(a => a.length), size = Math.max(all[0], Math.min(12, Math.max(...all)));
        const input = h('input.blank', { dir: isCode ? null : 'auto', 'aria-label': `Blank ${inputs.length + 1}`, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', style: `--w:${Math.min(28, Math.max(6, size + 3.5))}ch`, onkeydown: e => { if (e.key !== 'Enter' || e.isComposing || exam || api.done) return; e.preventDefault(); e.stopPropagation(); const next = inputs[inputs.indexOf(input) + 1]; next && !next.value ? next.focus() : api.finish(); } });
        inputs.push(input); box.append(input);
      });
      const keys = pieces.filter((_, i) => i % 2);
      answer.append(box); checkButton(() => api.finish()); typed(inputs);
      const caps = [], slips = [];
      const mark = (input, i) => {
        const r = checkBlank(input.value, keys[i], isCode, isTerm); input.readOnly = true;
        if (q.capitals === false) r.caps = false;
        input.classList.add(r.ok ? (r.caps || r.spelling ? 'caps' : 'ok') : 'no');
        if (!r.ok) input.after(h('span.fix', r.expected));
        if (r.caps || r.spelling) (r.caps ? caps : slips).push(h('li', 'Write ', h('code', r.expected), ', not ', h('code', input.value.trim()), '.'));
        return r.ok;
      };
      const capsNote = () => [...(slips.length ? [h('div.capsnote', { dir: 'ltr' }, h('b', slips.length > 1 ? 'Right words, small spelling mistakes' : 'Right word, small spelling mistake'), h('ul', slips), h('p', 'It counts here. Spell it correctly in the exam.'))] : []), ...(caps.length ? [h('div.capsnote', { dir: 'ltr' }, h('b', caps.length > 1 ? 'Right words, wrong capitals' : 'Right word, wrong capitals'), h('ul', caps), h('p', isCode && q.code !== 'text' ? 'Code is case-sensitive, so this would fail when it runs.' : 'It counts here. Use the correct capitals in the exam.'))] : [])];
      fillButton(() => inputs.forEach((input, i) => { if (input.value.trim()) return mark(input, i); input.value = checkBlank('', keys[i], isCode).expected; input.readOnly = true; input.classList.add('given'); enter(input, { y: 6 }); }), capsNote);
      api.finish = () => {
        if (!exam && !api.answered()) { inputs[0].focus(); return toast('Type an answer first.'); }
        given = inputs.map(i => i.value.trim() || '(empty)').join(', ');
        const right = inputs.filter(mark).length;
        close(right === inputs.length, right / inputs.length, { bodies: capsNote() });
      };
    },
    match() {
      const list = shuffle(q.choices).map(c => ({ value: c, label: c }));
      const picks = q.rows.map(([prompt], i) => { const s = select({ label: `Answer ${i + 1}`, options: list, value: null, placeholder: 'Choose' }); return { s, row: h('div.match-row', h('div.match-prompt', { html: prompt, dir: rtl(prompt) }), s) }; });
      answer.append(h('div.match', picks.map(p => p.row))); checkButton(() => api.finish());
      api.answered = () => picks.some(p => p.s.value !== null); api.focusFirst = () => $('button', picks[0].s).focus();
      api.save = () => (api.answered() ? picks.map(p => p.s.value) : null); api.load = v => picks.forEach((p, i) => { if (q.choices.includes(v[i])) p.s.value = v[i]; });
      const mark = (p, i) => { const ok = p.s.value === q.rows[i][1]; p.s.disable(); p.row.classList.add(ok ? 'ok' : 'no'); if (!ok) p.row.append(h('span.fix', q.rows[i][1])); return ok; };
      fillButton(() => picks.forEach((p, i) => { if (p.s.value !== null) return mark(p, i); p.s.value = q.rows[i][1]; p.s.disable(); p.row.classList.add('given'); enter(p.s, { y: 6 }); }));
      api.finish = () => {
        if (!exam && picks.some(p => p.s.value === null)) return toast('Choose an answer for every row first.');
        given = picks.map((p, i) => `${plain(q.rows[i][0])} = ${p.s.value || '(empty)'}`).join('; ');
        const right = picks.filter(mark).length;
        close(right === picks.length, right / picks.length);
      };
    },
    calc() {
      const inputs = q.parts.map((p, i) => h('input.num', { inputmode: 'text', 'aria-label': plain(p.label), autocomplete: 'off', placeholder: '?', onkeydown: e => { if (e.key !== 'Enter' || e.isComposing || exam || api.done) return; e.preventDefault(); e.stopPropagation(); const next = inputs[i + 1]; next && !next.value ? next.focus() : api.finish(); } }));
      const needs = exam ? [] : equationsFor(q);        // open beside a drill on a topic page, one tap away everywhere else
      if (needs.length) answer.append(disclosure('Equations', h('ul', needs.map(([eq, caption]) => h('li', h('div', { html: eq }), caption ? h('small', { html: caption }) : null))), { open: equations, cls: 'q-eqs', ontoggle: onequations }));
      const wrap = (p, i) => h('span.num-box', { dir: 'ltr' }, p.pre ? h('span.pre', p.pre) : null, inputs[i], p.unit ? h('span.unit', p.unit) : null);
      const spots = q.parts.map((p, i) => wrap(p, i));
      if (q.layout) { const box = h('div.layout', { html: q.layout.replace(/\{\{(\d+)\}\}/g, '<span data-spot="$1"></span>') }); $$('[data-spot]', box).forEach(s => s.replaceWith(spots[+s.dataset.spot])); lineUp(box, q.parts, spots); answer.append(box); }
      else answer.append(h('div.parts', q.parts.map((p, i) => h('label.part', h('span', { html: p.label }), spots[i]))));
      const mark = (p, i) => { const ok = checkNumber(inputs[i].value, p); inputs[i].readOnly = true; spots[i].classList.add(ok ? 'ok' : 'no'); if (!ok) spots[i].after(h('span.fix', `${p.pre || ''}${number(p.answer)}${p.unit ? ' ' + p.unit : ''}`)); return ok; };
      const work = h('div.working', { html: q.steps, dir: rtl(q.steps) });
      checkButton(() => api.finish());
      if (!exam) actions.append(h('button.btn.ghost', { onclick: () => { inputs.forEach(i => { i.readOnly = true; }); given = '(I looked at the solution)'; close(null, 0, { bodies: [work] }); } }, 'Show the steps'));
      fillButton(() => q.parts.forEach((p, i) => { const typed = inputs[i].value.trim(); if (typed) mark(p, i); else { const v = number(Math.abs(p.answer) >= 1e4 ? Math.round(p.answer) : p.answer); inputs[i].value = v; if (v.length > 7) inputs.filter(b => Math.abs(b.getBoundingClientRect().left - inputs[i].getBoundingClientRect().left) < 2).forEach(b => { b.style.minWidth = Math.max(v.length + 3, parseFloat(b.style.minWidth) || 0) + 'ch'; }); inputs[i].readOnly = true; spots[i].classList.add('given'); enter(spots[i], { y: 6 }); } }), () => [work]);
      const first = q.first && topicOf.get(q.first === true ? q.topic : q.first)?.first;       // a hidden step: how to find it, without the numbers
      if (first && !exam) actions.append(h('button.btn.ghost.first-btn', { onclick: e => { const b = e.currentTarget; glide([actions], () => grow(api.el, () => { b.remove(); tip.append(h('p', { html: first.spot }), h('div', { html: firstSteps(first) })); latin(tip); enter(tip, { y: 6 }); }), 240); tip.focus({ preventScroll: true }); } }, 'What do I calculate first?'));
      typed(inputs);
      api.finish = () => {
        if (!exam && !api.answered()) { inputs[0].focus(); return toast('Type your result first.'); }
        given = q.parts.map((p, i) => `${plain(p.label)} = ${inputs[i].value || '(empty)'}`).join('; ');
        let right = 0;
        q.parts.forEach((p, i) => { if (mark(p, i)) right++; });
        close(right === q.parts.length, right / q.parts.length, { bodies: [work] });
      };
    },
    short() {
      const area = h('textarea', { rows: exam ? 5 : 4, 'aria-label': 'Your answer', placeholder: 'Write your answer as you would in the exam', dir: 'auto', oninput: () => fit() }), fit = () => { area.style.height = 'auto'; area.style.height = Math.min(420, area.scrollHeight + 2) + 'px'; };
      let photo = null;
      const showPhoto = async () => { const picture = [h('img', { src: photo, alt: 'Your answer' }), ...(api.done ? [] : [h('button.link', { onclick: () => { photo = null; grow(api.el, () => shot.replaceChildren()); } }, 'Remove photo')])]; await picture[0].decode?.().catch(() => {}); if (photo) grow(api.el, () => shot.replaceChildren(...picture)); };
      api.photo = { get: () => photo, set: data => { photo = data || null; return photo ? showPhoto() : grow(api.el, () => shot.replaceChildren()); } };                                   // a timed paper keeps it, see papers.js
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { if (!file.files[0]) return; try { photo = await photoData(file.files[0]); await showPhoto(); } catch { toast('That photo could not be opened. Try another one.'); } file.value = ''; } });
      const shot = h('div.shot');
      const model = () => h('div.model', h('b', 'Model answer'), h('div', { html: q.model, dir: rtl(q.model) }), q.points.length ? [h('b', 'What the answer needs'), h('ul', q.points.map(p => h('li', { html: p, dir: rtl(p) })))] : null);
      answer.append(area, shot, file);
      if (ai.on && ai.vision) answer.append(h('button.link.photo-btn', { onclick: () => file.click() }, icon('photo', 18), 'Add a photo of your paper answer'));
      api.answered = () => !!(area.value.trim() || photo); api.focusFirst = () => area.focus();
      api.save = () => (area.value.trim() ? area.value : null); api.load = v => { area.value = v; requestAnimationFrame(fit); };
      const selfMark = () => h('div.selfmark', h('span.latin', 'How did you do?'), ...[['Missed it', 0], ['Partly', 0.5], ['Got it', 1]].map(([label, share]) => h('button.btn.ghost.small', { onclick: e => { grow(api.el, () => e.target.parentNode.replaceWith(ownMark(share))); settle(share); } }, label)));
      const settle = (share, how) => { api.verdict = how || { share }; api.score = earned(share, marks); api.el.classList.remove('neutral'); api.el.classList.add(share >= 0.99 ? 'right' : 'wrong'); if (!api.quiet) { record(q, share >= 0.75); ondone?.(share, api); } };
      const graded = g => h('div.grade', h('b.grade-score.latin', printed ? `${number(g.score)} of ${number(g.max)}` : g.score / g.max >= 0.99 ? 'All there' : g.score > 0 ? 'Partly right' : 'Not yet'), g.got.length ? h('ul.got', g.got.map(x => h('li', { dir: way(x) }, icon('check', 16), x))) : null, g.missing.length ? h('ul.missing', g.missing.map(x => h('li', { dir: way(x) }, icon('plus', 16), x))) : null, g.tip ? h('p', { dir: way(g.tip) }, g.tip) : null);
      const ownMark = share => h('p.muted.latin', printed ? `You gave yourself ${number(earned(share, marks))} of ${number(marks)}.` : `You said: ${share >= 0.99 ? 'got it' : share > 0 ? 'partly right' : 'missed it'}.`);
      /** Puts back how it was marked, after a reload. */
      api.remark = v => { $('.selfmark', feedback)?.replaceWith(v.grade ? graded(v.grade) : ownMark(v.share)); settle(v.grade ? v.grade.score / v.grade.max : v.share, v); };
      const show = () => { area.readOnly = true; $('.link', shot)?.remove(); $('.photo-btn', answer)?.remove();          // handed in: the photo belongs to the answer
        given = area.value.trim() || (photo ? '(a photo)' : ''); close(null, null, { bodies: [model(), selfMark()] }); };
      api.finish = show;
      /** Marks with AI. Falls back to self-marking when that fails. Returns true when marked. */
      api.gradeWithAI = async patient => {
        if (!api.answered()) { toast('Write an answer first.'); area.focus(); return false; }
        const host = $('.selfmark', feedback) || h('div'), before = area.readOnly; api.wait = 0; area.readOnly = true; grow(api.el, () => { if (!host.isConnected) feedback.replaceChildren(host); host.replaceChildren(h('span.thinking', 'Marking your answer')); });
        try {
          const g = await gradeAnswer({ q: plain(q.q), model: plain(q.model), points: q.points.map(plain), marks, answer: area.value, images: photo ? [photo] : [] });
          if (api.score !== null) return true;             // the student marked it meanwhile
          grow(api.el, () => { if (!api.done) show();
          $('.selfmark', feedback)?.replaceWith(graded(g)); }); settle(g.score / g.max, { grade: g });
          return true;
        } catch (e) { grow(api.el, () => { if (api.done) $('.selfmark', feedback)?.replaceWith(selfMark()); else feedback.replaceChildren(); }); area.readOnly = before; api.wait = e.wait || 0; if (!patient || !e.wait) toast(e.message); return false; }
      };
      if (!exam) {
        if (ai.on) actions.append(h('button.btn', { onclick: async e => { const b = e.currentTarget; b.disabled = true; if (!await api.gradeWithAI()) b.disabled = false; } }, icon('spark', 18), 'Mark my answer'));
        actions.append(h(ai.on ? 'button.btn.ghost' : 'button.btn', { onclick: () => api.finish() }, 'Show model answer'));
      }
    }
  };
  /** Boxes to type in: what they all share. */
  function typed(inputs) { api.answered = () => inputs.some(i => i.value.trim()); api.focusFirst = () => inputs[0].focus(); api.save = () => (api.answered() ? inputs.map(i => i.value) : null); api.load = v => inputs.forEach((input, i) => { input.value = v[i] || ''; }); }
  function pressing(buttons) { return e => { const i = /^[1-9]$/.test(e.key) ? e.key - 1 : LETTERS.toLowerCase().indexOf(e.key.toLowerCase()); if (e.key.length === 1 && buttons[i]) { e.preventDefault(); buttons[i].click(); } }; }
  function choices(options, right, cls = '') {
    let picked = null;
    const buttons = options.map((o, i) => h('button.option', { 'aria-pressed': 'false', onclick: () => {
      if (api.done) return;
      pick(i); if (!exam) api.finish();
    } }, h('span.letter', cls ? options[i][0] : LETTERS[i]), h('span', { html: o, dir: rtl(o) })));
    const pick = i => { picked = i; buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
    answer.append(h('div.options', { class: cls }, buttons));
    api.answered = () => picked !== null; api.focusFirst = () => buttons[0].focus(); api.save = () => (picked === null ? null : options[picked]); api.load = v => { const i = index(options, v); if (buttons[i]) pick(i); };
    api.key = cls ? e => { const i = { t: 0, f: 1, 1: 0, 2: 1 }[e.key.toLowerCase()]; if (i !== undefined) buttons[i].click(); } : pressing(buttons);
    api.finish = () => {
      given = picked === null ? '' : plain(options[picked]);
      buttons.forEach((b, i) => { b.setAttribute('aria-disabled', 'true'); if (i === right) b.classList.add('correct'); else if (i === picked) b.classList.add('mistake'); });
      close(picked === right, picked === right ? 1 : 0);
    };
  }
  kinds[q.type](); turn(api.el, q.q, isCode ? '' : q.text, q.why || q.model);
  // corrections and explanations make the card taller: let it grow. Once only: Enter or a click may come twice
  const finish = api.finish; api.finish = () => { if (!api.done) exam ? finish() : grow(api.el, finish); if (api.done) drafts.delete(q.id); };
  if (draft) { if (drafts.has(q.id)) api.load(drafts.get(q.id)); api.el.addEventListener('input', () => { const v = api.save(); v === null ? drafts.delete(q.id) : drafts.set(q.id, v); }); }
  return api;
}
