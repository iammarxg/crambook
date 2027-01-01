// Past papers: what keeps coming back, and sitting a paper with or without a clock.
import { onClose } from './copy.js';
import { h, fill, icon, store, number, plural, plain, turn, rtl, go, $ } from './util.js';
import { confirmBox, segmented, toast } from './ui.js';
import { course, exams, originals, ordered, questionOf, topicOf, askedIn, marksOf, exact, narrowed, within } from './data.js';
import { mount } from './question.js';
import { ai, askPlain } from './ai.js';
import { fromAIInto } from './practice.js';
import { desk, inked, picture } from './desk.js';
import { notes } from './kept.js';
import { enter, grow } from './motion.js';
import { filterNote } from './filter.js';

export function papers(root, [id, mode, extra]) {
  const e = exams.find(x => x.id === id), real = id === 'originals' && originals.find(o => o.id === mode);
  if (real) return desk(root, real);
  if (e && mode === 'timed' && (timed(e) || sat(e))) return sit(root, e);
  if (e && mode === 'like') return similar(root, e, +extra || 0);
  if (e) return study(root, e);
  if (!exams.length && !originals.length) { root.append(h('h1', 'Past papers'), h('div.empty', h('p', 'No past papers were available for this course. Use Practice instead.'), h('a.btn', { href: '#/practice' }, 'Practise questions'))); return; }
  // two lists: the papers as questions, and the real ones to write on. With only one of them there is nothing to choose
  const body = h('div.papers-body'), both = exams.length && originals.length, known = v => (originals.length && (v === 'originals' || !exams.length) ? 'originals' : 'questions'); let now = known(id);
  const tabs = both ? segmented({ label: 'Kind of paper', value: now, options: [{ value: 'questions', label: 'Questions' }, { value: 'originals', label: 'Real papers' }], onchange: v => go(v === 'originals' ? 'papers/originals' : 'papers') }) : null;
  let table = null; const paint = () => { body.replaceChildren(); table = (now === 'originals' ? realPapers : typedPapers)(body); };
  root.append(h('h1', 'Past papers'), tabs || '', body); paint();
  return { title: 'Past papers', narrow() { table?.(); }, update([to, deeper]) { if (deeper || (to && to !== 'originals')) return false; to = known(to); if (to === now) return true; now = to; tabs.set(to); paint(); for (const el of body.children) enter(el, { x: to === 'originals' ? 20 : -20 }); return true; } };
}

/** A clock and a score need the printed marks and a time. Without them the paper can only be gone through. */
const timed = e => e.minutes > 0 && !e.unmarked && !e.part;
/** A paper can be changed after a student sat it: fewer questions, no marks, no time. What was written then can still be read. */
const sat = e => !timed(e) && Object.values(kept(e)?.answers || {}).some(v => v !== null);
/** "1 of 25", with the marks that the paper had when it was sat. Nothing, when they are not known any more. */
const lastTry = (e, b) => { const all = b?.total ?? e.total; return b && !e.unmarked && all && b.score <= all ? `${number(b.score)} of ${number(all)}` : ''; };
const realOf = e => originals.find(o => o.paper === e.id), writeOn = o => h('a.btn.ghost', { href: `#/papers/originals/${o.id}` }, icon('pen', 18), 'Write on the real paper');
function typedPapers(root) {
  const best = store.get('papers', {});
  root.append(h('p.lead', course.similarity === 'high' ? 'Exams in this course repeat a lot. Sit each paper once with a clock, then go over what you missed.' : 'Use these for the style and level of the questions.'),
    h('div.paper-list', [...exams].reverse().map(e => h('section.paper', h('div', h('h2', h('bdi', e.title)), h('p.muted', [e.unmarked ? '' : plural(e.total, 'mark'), plural(e.sections.reduce((n, s) => n + s.items.length, 0), 'question'), e.minutes ? `${e.minutes} minutes` : ''].filter(Boolean).join(', ')), lastTry(e, best[e.id]) ? h('p', 'Your last try: ', h('b', lastTry(e, best[e.id]))) : null),
      h('div.row', timed(e) ? h('a.btn', { href: `#/papers/${e.id}/timed` }, timedLabel(e, 'Sit it with a clock')) : sat(e) ? h('a.btn.ghost', { href: `#/papers/${e.id}/timed` }, 'See your old answers') : null, h(timed(e) ? 'a.btn.ghost' : 'a.btn', { href: `#/papers/${e.id}` }, 'Go through it with answers'), realOf(e) ? writeOn(realOf(e)) : null)))));
  const rows = ordered.filter(t => askedIn.get(t.id).length).sort((a, b) => askedIn.get(b.id).length - askedIn.get(a.id).length || marksOf.get(b.id) - marksOf.get(a.id));
  // the papers stay whole, but this table follows the filter. Returns what redraws it
  const wrap = h('div.tablewrap'), about = h('p.muted'), said = `Marks for each topic on each paper. Topics that came up on more papers are first.${exams.some(e => e.unmarked) ? ' A ✓ means it was asked, but the marks are not known.' : ''}`;
  const paint = () => { const here = rows.filter(t => within(t.id)); about.textContent = narrowed() ? `${said} ${filterNote()}` : said;
    fill(wrap, !here.length ? h('p.muted', 'None of these topics was asked on the papers above.') : turn(h('table.heat', h('thead', h('tr', h('th', 'Topic'), course.papers.map(p => h('th.n', h('bdi', p.label))))), h('tbody', here.map(t => h('tr', h('td', h('a', { href: '#/learn/' + t.id }, t.title)), course.papers.map(p => { const a = askedIn.get(t.id).find(x => x.paper === p.id); return h('td.n', { 'data-label': p.label }, a ? h('mark', { title: a.where.join(', ') }, a.marks ? number(a.marks) : '✓') : h('span.muted', '0')); }))))), ...here.map(t => t.title))); };
  root.append(h('section', h('h2', 'What was asked'), about, wrap)); paint();
  return () => { grow(wrap, paint); enter(wrap, { y: 8 }); enter(about); };
}
/** The papers as they were printed. Each one opens on the desk (desk.js), where the student writes on it. */
function realPapers(root) {
  root.append(h('p.lead', 'The papers as they looked in the exam. Write on them with a pen, a finger, the mouse or the keyboard. Your writing stays in this browser.'),
    h('div.paper-list', originals.map(o => { const written = inked(o.id), open = `#/papers/originals/${o.id}`; return h('section.paper.real', h('a.cover-page', { href: open, tabindex: '-1', 'aria-hidden': 'true' }, h('img', { src: picture(o.pages[0]), width: o.pages[0].size[0], height: o.pages[0].size[1], alt: '', loading: 'lazy', decoding: 'async' })),
      h('div', h('h2', h('bdi', o.title)), h('p.muted', [plural(o.pages.length, 'page'), written ? `you wrote on ${written}` : ''].filter(Boolean).join(', ')), o.note ? h('p.real-note', { html: o.note, dir: rtl(o.note) }) : null, h('div.row', h('a.btn', { href: open }, icon('pen', 18), written ? 'Go on writing' : 'Write on it')))); })));
}

function sections(e, make, again = ai.on) {
  let n = 0;
  return e.sections.map((s, i) => turn(h('section.paper-part', h('div.section-head', h('h2', s.title), e.unmarked ? null : h('span.muted', plural(s.marks, 'mark'))), s.intro ? h('div.prose', { html: s.intro }) : null, s.items.map(id => make(questionOf.get(id), ++n)),
    again ? h('a.link.like', { href: `#/papers/${e.id}/like/${i + 1}` }, icon('spark', 16), 'Write me a new version of this section') : null), s.title, s.intro, ...s.items.map(id => questionOf.get(id).q)));
}
const back = () => h('a.link.back', { href: '#/papers' }, icon('back', 18), 'All past papers');

function study(root, e) {
  root.append(back(), h('h1', h('bdi', e.title)), e.note ? turn(h('div.note', { html: e.note }), e.note) : '', h('div.row', timed(e) ? h('a.btn.ghost', { href: `#/papers/${e.id}/timed` }, timedLabel(e, 'Sit it with a clock instead')) : sat(e) ? h('a.btn.ghost', { href: `#/papers/${e.id}/timed` }, 'See your old answers') : null, realOf(e) ? writeOn(realOf(e)) : null), ...sections(e, (q, n) => mount(q, { n }).el));
  return { title: e.title };
}

function similar(root, e, i) {
  const s = e.sections[i - 1] || e.sections[0], stage = h('div'); let view = {};
  root.append(h('a.link.back', { href: '#/papers/' + e.id }, icon('back', 18), h('bdi', e.title)), h('h1', 'A new version'), h('p.lead', 'Same style as ', h('bdi', s.title), ', with new questions.'), stage);
  const run = () => fromAIInto(stage, { count: Math.min(8, Math.max(2, s.items.length)), topics: [...new Set(s.items.map(id => questionOf.get(id).topic))], like: s.items.map(id => { const q = questionOf.get(id); return `(${q.type}) ${plain(q.q)}`; }).join('\n') }, v => { view = v; }, run);
  if (ai.on) run(); else stage.append(h('p.empty', 'The AI helper is off on this site.'));
  return { title: 'New version', key: x => view.key?.(x), context: () => view.context?.() };
}

/* ---------- with a clock ----------
   A paper that was started is not lost. While the site is open, the page itself stays in memory, also after it is marked. The start and the
   answers are kept in this browser too, so a reload or a phone that closes the tab leads back to the same paper. Photos are too big for that
   place, so they lie where the writing on the real papers is. A paper that was handed in stays too, with its marks, until it is sat again. Two tabs with the same paper: each saves only what was changed in it. */
const sittings = new Map();
const since = started => Math.max(0, Date.now() - started);                          // never below 0, also when the clock of the computer was set back
const left = (e, started) => e.minutes * 60 - Math.floor(since(started) / 1000);
let warned = false;
const keep = (e, value) => { const { [e.id]: old, ...others } = store.get('sitting', {}); if (store.set('sitting', value ? { ...others, [e.id]: value } : others)) return true; if (warned) return false; warned = true; toast('This browser can’t save your answers: its storage for this site is full or switched off. Hand the paper in before you close or reload this page.'); return false; };
/** The paper as it was left, when there is something to go on with. */
const kept = e => { const s = store.get('sitting', {})[e.id]; return s?.started && s.answers && (s.over || left(e, s.started) > 0 || Object.values(s.answers).some(v => v !== null)) ? s : null; };
const photoKey = (e, q) => `sitting:${e.id}:${q.id}`;
const timedLabel = (e, first) => ({ open: 'Go on with your paper', over: 'See your marked paper' }[sittings.get(e.id)?.state() || (kept(e)?.over ? 'over' : kept(e) ? 'open' : '')] || first);

function sit(root, e) {
  if (!sittings.has(e.id)) sittings.set(e.id, sitting(e));
  const s = sittings.get(e.id);
  root.append(back(), h('h1', h('bdi', e.title)), s.stage); s.resume();
  return { title: e.title, leave: s.pause };
}

function sitting(e) {
  const clock = h('b.clock', { role: 'timer' }), count = h('span'), stage = h('div'), head = h('div.result', { tabindex: '-1' });
  let started = 0, timer = 0, runs = [], paper = [], known = {}, shots = {}, pics = {}, coming = [], over = false, used = 0, written = [], marking = '', told = '';          // pics: which photo each answer has, by a name of its own, so that other tabs hear of a new one. coming: photos of another tab that are being loaded
  const unload = ev => ev.preventDefault();

  function tick() {
    const s = left(e, started), size = Math.abs(s);
    clock.textContent = `${s < 0 ? '+' : ''}${Math.floor(size / 60)}:${String(size % 60).padStart(2, '0')}`; clock.classList.toggle('late', s < 0);
    count.textContent = `${runs.filter(r => r.answered()).length} of ${runs.length} answered`;
    const now = {}, mine = []; for (const r of runs) { const v = r.save() ?? (r.photo?.get() ? '' : null); now[r.q.id] = v; if (JSON.stringify(v) !== known[r.q.id]) mine.push(r); }
    if (mine.length) {
      const was = there(); if (was?.started > started) return newer(was);
      const same = was?.started === started && !was.over, answers = same ? { ...was.answers } : now;
      if (same) for (const { q } of mine) answers[q.id] = now[q.id];
      if (!same) for (const id of Object.keys(answers)) if (answers[id] === null) delete answers[id];          // else null stays: it tells the other tabs that the answer was cleared, and not that it never arrived
      if (keep(e, { started, answers, ...(same && was.pics ? { pics: was.pics } : {}) })) for (const { q } of mine) known[q.id] = JSON.stringify(now[q.id]);          // only what is really saved: else the old answer would come back over the new one
    }
    for (const r of runs) {
      const id = r.q.id, p = r.photo?.get() || ''; if (!r.photo || p === (shots[id] || '')) continue; const rev = p ? Math.random().toString(36).slice(2, 10) : ''; shots[id] = p; pics[id] = rev;
      notes.set(photoKey(e, r.q), p && `${started}|${p}`).then(ok => {
        if (p && !ok) return toast('This browser can’t keep the photo. Don’t reload the page before you hand the paper in.');
        const was = there(); if (was?.started === started && !was.over) keep(e, { ...was, pics: { ...was.pics, [id]: rev } });          // only now, when the other tabs can read it
      });
    }
  }
  const there = () => store.get('sitting', {})[e.id];
  const photoOf = r => notes.get(photoKey(e, r.q)).then(p => { if (r.photo.get() || !p?.startsWith?.(started + '|')) return; const data = p.slice(p.indexOf('|') + 1); shots[r.q.id] = data; r.photo.set(data); if (r.save() === null) known[r.q.id] = '""'; if (!over) tick(); });
  /** Another photo was put to this answer in another tab, or it was taken away there. */
  function swap(r, rev) {
    const id = r.q.id; pics[id] = rev; if ((r.photo.get() || '') !== (shots[id] || '')) return;                        // changed here too, and not saved yet: mine is newer
    const show = data => { shots[id] = data; if (r.save() === null) known[id] = data ? '""' : 'null'; return r.photo.set(data); };
    if (!rev) return show(''); coming.push(notes.get(photoKey(e, r.q)).then(p => (p?.startsWith?.(started + '|') && pics[id] === rev ? show(p.slice(p.indexOf('|') + 1)) : null)).catch(() => {}));
  }
  /** Takes over what was marked in another tab. */
  function catchUp() {
    const s = there(); let any = false; if (s?.started !== started) return false;
    for (const r of runs) if (!r.verdict && r.remark && s.marks?.[r.q.id]) { r.quiet = true; try { r.remark(s.marks[r.q.id]); any = true; } finally { r.quiet = false; } }
    return any;
  }
  /** A marked paper that is open in two tabs: what was marked in the other one is marked here too. */
  function marked(ev) {
    if (ev.key !== `${course.id}.sitting`) return; const s = there(); if (!over || s?.started !== started) return;
    if (catchUp()) total(true);
    if (runs.some(r => r.verdict && !s.marks?.[r.q.id])) { told = ''; total(); }                    // a mark of this tab was overwritten: once more, together with theirs
  }
  /** The same paper in another tab: its answers appear here too, except where something else was typed meanwhile. */
  function fromOther(ev) { if (ev.key !== `${course.id}.sitting`) return; const at = started; merge(); if (!over && started === at) tick(); }
  /** sure: also the question with the cursor in it, before the paper is counted and handed in. */
  function merge(sure) {
    const other = there(); if (!over && other?.started > started) return newer(other); if (other?.started !== started || over) return;
    if (other.over) { toast('This paper was handed in, in another tab.'); return finished(other); }
    for (const r of runs) if (r.photo) { const rev = other.pics?.[r.q.id]; if (rev !== undefined && rev !== (pics[r.q.id] ?? '')) swap(r, rev); }
    const empty = { short: '', fill: [], calc: [], multi: [] };                         // an answer that was cleared in the other tab
    for (const r of runs) { const theirs = other.answers[r.q.id], v = theirs === null ? empty[r.q.type] : theirs, at = document.activeElement;
      if (theirs === undefined && known[r.q.id] !== undefined && known[r.q.id] !== 'null') known[r.q.id] = undefined;               // two tabs wrote in the same moment and mine got lost: it is written once more
      if (theirs === null && r.photo?.get() && JSON.stringify(r.save() ?? '') === known[r.q.id]) { shots[r.q.id] = ''; r.photo.set(''); known[r.q.id] = JSON.stringify(r.save()); continue; }          // the photo was taken away there
      if (v === undefined || JSON.stringify(r.save()) !== known[r.q.id] || JSON.stringify(v) === known[r.q.id] || (v === '' && r.photo?.get()) || (!sure && document.hasFocus() && r.el.contains(at))) continue; if (v === '' && r.photo) photoOf(r); try { r.load(v); known[r.q.id] = JSON.stringify(r.save()); } catch { /* not the same question */ } }
  }
  /** The paper was started again in another tab: this one goes on with that. */
  function newer(other) { stop(); runs = []; started = 0; toast('You started this paper again in another tab.'); other.over ? finished(other) : begin(other); }
  function run() { const at = started; merge(); if (over || timer || started !== at) return; tick(); if (over || timer) return; timer = setInterval(tick, 1000); addEventListener('beforeunload', unload); document.addEventListener('visibilitychange', tick); onClose(tick); addEventListener('storage', fromOther); }
  function stop() { clearInterval(timer); timer = 0; removeEventListener('storage', fromOther); removeEventListener('beforeunload', unload); document.removeEventListener('visibilitychange', tick); removeEventListener('pagehide', tick, true); }

  /** Before the clock starts. When the time ran out while the student was away, they choose what to do. */
  function intro(old) {
    fill(stage, e.note ? turn(h('div.note', { html: e.note }), e.note) : null, h('p.lead', `${plural(e.total, 'mark')} in ${e.minutes} minutes. Nothing is marked until you hand it in. The clock keeps counting if you run over.`),
      old ? h('div.result', h('p', 'The time for this paper ran out while you were away. Your answers are still here.'), h('div.row', h('button.btn', { onclick: () => begin(old) }, 'Go on with it'), h('button.btn.ghost', { onclick: () => begin() }, 'Start again')))
        : h('button.btn.big', { onclick: () => { const other = kept(e); if (other?.over) return finished(other); other && left(e, other.started) <= 0 ? intro(other) : begin(other); } }, 'Start the clock'));
  }
  function begin(old) {
    if (!old || !runs.length) {
      if (!old) for (const q of e.sections.flatMap(s => s.items).map(id => questionOf.get(id))) if (q.type === 'short') notes.set(photoKey(e, q), '');
      started = old?.started || Date.now(); build(old); if (!old) keep(e, { started, answers: {} });
    }
    stage.replaceChildren(...paper); for (const el of paper) enter(el, { y: 8 });
    run();
  }
  function build(old) {
      known = {}; shots = {}; pics = { ...old?.pics }; coming = []; runs = [];
      const parts = sections(e, (q, n) => {
        const r = mount(q, { n, mode: 'exam' }), answer = old?.answers[q.id] ?? undefined; runs.push(r);
        if (answer !== undefined) try { r.load(answer); } catch { /* the question has changed since */ }
        known[q.id] = JSON.stringify(r.save()); if (old && r.photo) photoOf(r);
        return r.el;
      }, false);
      paper = [h('div.exam-bar', clock, count, h('button.btn', { onclick: hand }, 'Hand it in')), ...parts, h('button.btn.big', { onclick: hand }, 'Hand it in')];
  }

  async function hand() {
    merge(true); await Promise.all(coming); if (over || !runs.length) return;                                      // what was typed or cleared in another tab counts, too, and so do its photos
    const at = started, empty = runs.filter(r => !r.answered()).length;
    if (empty && !await confirmBox('Hand it in now?', `${plural(empty, 'question is', 'questions are')} still empty.`, 'Hand it in')) return;
    merge(true); await Promise.all(coming); if (over || started !== at) return; tick(); if (over || started !== at) return;               // while the question was open, another tab may have handed it in
    used = Math.round(since(started) / 60000);
    const answers = {}; for (const r of runs) { const v = r.save() ?? (r.photo?.get() ? '' : null); if (v !== null) answers[r.q.id] = v; }
    keep(e, { started, answers, pics: { ...pics } }); close();                                             // what this tab shows is what was handed in
  }
  /** Shows the paper marked. old: it was handed in before a reload, or in another tab, and nothing is counted a second time. */
  function finished(old) { stop(); started = old.started; build(old); used = old.used || 0; close(old); }
  function close(old) {
    const empty = r => (old ? (old.answers[r.q.id] ?? undefined) === undefined : !r.answered()), blank = runs.filter(empty); stop(); over = true;
    for (const r of runs) { r.quiet = !!old; r.finish(); const v = old?.marks?.[r.q.id]; if (v && r.remark) r.remark(v); r.quiet = false; }
    written = runs.filter(r => r.q.type === 'short' && !blank.includes(r));
    for (const r of blank) if (r.q.type === 'short') { r.score = 0; $('.selfmark', r.el)?.replaceWith(h('p.muted.latin', 'Left empty: 0 marks.')); }
    stage.replaceChildren(head, ...paper.slice(1, -1));
    addEventListener('progress', total); addEventListener('storage', marked); total(!!old); scrollTo(0, 0); enter(stage, { y: 8 }); head.focus({ preventScroll: true });
  }
  // One request for each answer. The site lets a student ask only so often, so it waits when it has to and then goes on
  async function mark() {
    marking = 'Marking'; total();
    let gone = 0; for (const r of written) if (!r.answered()) gone++; else while (r.score === null && over && !await r.gradeWithAI(true)) {
      if (!r.wait || r.wait > 90) { if (r.wait) toast('You have reached the limit for now. Mark the rest later.'); marking = ''; return total(); }
      marking = 'Marking goes on in a minute'; total(); await new Promise(done => setTimeout(done, r.wait * 1000 + 300)); marking = 'Marking'; total();
    }
    marking = ''; total(); if (gone) toast(gone > 1 ? 'Some photos are not in this browser any more. Mark those answers yourself.' : 'A photo is not in this browser any more. Mark that answer yourself.');
  }
  function total(same) {
    // only what was marked in this tab is written. Another tab may have written in the same moment, and that can't be seen here yet
    const own = {}; for (const r of runs) if (r.verdict) own[r.q.id] = r.verdict;
    const text = JSON.stringify(own), mine = same === false || (same !== true && text !== told); told = text;
    const was = there(), marks = { ...was?.marks, ...own }, newest = !was || was.started === started;
    if (mine && was?.started === started) keep(e, { ...was, over: true, used, marks });              // else it was started again in another tab
    const open = runs.filter(r => r.score === null), sum = exact(runs.reduce((s, r) => s + (r.score || 0), 0));
    if (mine && newest && timed(e)) store.set('papers', { ...store.get('papers', {}), [e.id]: { score: sum, total: e.total, at: Date.now() } });
    const lost = {}; runs.forEach(r => { if (r.score !== null && r.score < r.marks) lost[r.q.topic] = (lost[r.q.topic] || 0) + r.marks - r.score; });
    const worst = Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 6);
    grow(head, () => fill(head, h('h2', timed(e) ? `${number(sum)} of ${number(e.total)}` : 'Your old answers'), timed(e) ? null : h('p', 'This paper has changed since you sat it, so there is no score.'), !timed(e) ? null : h('p', `You used ${plural(used, 'minute')}.`, open.length ? ` ${plural(open.length, 'written answer')} still ${open.length === 1 ? 'needs' : 'need'} marking${ai.on ? '.' : ': compare with the model answers below.'}` : ''),
      open.length && ai.on ? h('button.btn', { onclick: mark, disabled: !!marking }, icon('spark', 18), marking || 'Mark my written answers') : null,
      worst.length ? [h('h3', 'Where the marks went'), h('ul.links', worst.map(([t, m]) => turn(h('li', h('span.links-icon', icon('learn', 18)), h('a', { href: '#/learn/' + t }, topicOf.get(t).title), h('span.lost', `-${number(m)}`)), topicOf.get(t).title)))] : null,
      h('div.row', ai.on && worst.length && !open.length ? h('button.btn.ghost', { onclick: () => askPlain(`I scored ${number(sum)} of ${e.total} on the ${e.title} paper. I lost marks on: ${worst.map(([t, m]) => `${topicOf.get(t).title} (-${number(m)})`).join(', ')}. Give me a short revision plan in order, with what to do for each.`) }, icon('spark', 18), 'Plan my revision from this') : null,
        marking || !timed(e) ? null : h('button.btn.ghost', { onclick: again }, 'Sit it again'))));
  }
  function again() {
    const was = there(), newer = was && was.started !== started; if (!newer) { keep(e, null); for (const r of runs) if (r.photo) notes.set(photoKey(e, r.q), ''); }
    removeEventListener('progress', total); removeEventListener('storage', marked); started = 0; over = false; runs = []; if (newer) { toast('You started this paper again in another tab.'); return api.resume(); } intro(); scrollTo(0, 0); enter(stage, { y: 8 }); }

  const api = {
    stage, state: () => (over ? 'over' : started ? 'open' : ''),
    resume() {
      if (over) {
        const other = there(); if (other?.started > started) { over = false; return newer(other); }                // it was sat again in another tab while this one was elsewhere
        catchUp(); addEventListener('progress', total); addEventListener('storage', marked); return total(true);
      }
      if (started && left(e, started) > 0) return run();                    // everything is still on the stage
      const old = started ? { started } : kept(e);
      if (old?.over || (old && !timed(e))) return finished({ ...old, over: true });
      if (old && left(e, old.started) > 0) { begin(old); toast('Here is your paper again. The clock kept running.'); } else intro(old);
    },
    pause() { const on = !!timer; if (on) tick(); stop(); removeEventListener('progress', total); removeEventListener('storage', marked); if (on) toast('Your paper is kept and its clock keeps running. Go back to it under Past papers.'); }
  };
  return api;
}
