// The frame around every page: the bars, the addresses (#/learn/topic), the search, and where a page begins.
import { h, fill, icon, $, $$, plain, go, number, turn, touch, moved } from './util.js';
import { course, chapters, topics, ordered, chapterOf, isLearned, marksOf, learnedMarks, totalMarks, narrowed, within, round, slidesOf, decks, LEVELS } from './data.js';
import { ai, setupAI, toggleAI, setPage, askPlain, joinLink } from './ai.js';
import { uncover } from './side.js';
import { togglePad, turnNote, setNotePlace } from './notepad.js';
import { toggleSlides, turnSlides } from './slides.js';
import { toast } from './ui.js';
import { home } from './home.js';
import { enter, grow, light, roll, together } from './motion.js';
import { learn } from './learn.js';
import { practice } from './practice.js';
import { papers } from './papers.js';
import { sheet } from './sheet.js';
import { filterMenu } from './filter.js';

const VIEWS = { home: ['Home', home, 'home'], learn: ['Learn', learn, 'learn'], practice: ['Practice', practice, 'practice'], papers: ['Past papers', papers, 'papers'], sheet: ['Cram sheet', sheet, 'sheet'] };
const main = $('#main'), mac = /Mac|iP/.test(navigator.platform);
let current = null;                // { name, title, key(e), leave(), context() }

/* ---------- header ---------- */
$('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });          // an address with # in it means another page here
const themeBtn = h('button.icon-btn.theme', { onclick: () => {
  const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  together(() => { document.documentElement.dataset.theme = to; paintTheme(); }); try { localStorage.setItem('theme', to); } catch { /* private window */ }
} }, icon('sun'), icon('moon'));
function paintTheme() { const dark = document.documentElement.dataset.theme === 'dark'; themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); $('meta[name=theme-color]').content = dark ? '#14161c' : '#f6f7f4'; }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { let saved; try { saved = localStorage.getItem('theme'); } catch { /* private */ } if (!saved) { document.documentElement.dataset.theme = e.matches ? 'dark' : 'light'; paintTheme(); } });
paintTheme();
const marker = h('span.nav-mark'), tabMark = h('span.nav-mark'), links = Object.entries(VIEWS).map(([k, [name]]) => h('a', { href: '#/' + k, 'data-view': k }, name));
$('#top').append(h('div.bar',
  h('a.brand', { href: '#/home' }, h('b', course.code), h('span', course.exam)),
  h('nav.nav', { 'aria-label': 'Pages' }, marker, links), filterMenu(),
  h('button.search-btn', { 'aria-label': 'Search', 'aria-keyshortcuts': mac ? 'Meta+K' : 'Control+K', onclick: () => finder() }, icon('search', 18), h('span', 'Search'), h('kbd', { 'aria-hidden': 'true', 'data-keys': mac ? '⌘K' : 'Ctrl K' })),
  themeBtn));
// always at the bottom right: floating on a computer, the last button of the tab bar on a phone
if (ai.mode !== 'off') $('#tabbar').after(h('button.btn.ask-btn', { 'data-ai-toggle': '', 'aria-label': 'Ask AI', title: 'Ask AI', 'aria-expanded': 'false', 'aria-controls': 'ai', onclick: toggleAI }, icon('spark', 20), h('span', 'Ask AI')));
// the notes are a tab at the edge, where their panel comes from, and so are the slides, on a topic that has some. The button is wider than what is seen of it, so a finger hits it
$('#tabbar').after(h('div.edge', h('button.pad-btn', { 'data-notes-toggle': '', 'aria-label': 'Notes', 'aria-expanded': 'false', 'aria-controls': 'pad', title: 'Notes', onclick: togglePad }, h('span.pad-tab', icon('pen', 18), h('span.pad-word', 'Notes'))),
  decks.length ? h('button.deck-btn', { hidden: true, 'data-slides-toggle': '', 'aria-label': 'Slides', 'aria-expanded': 'false', 'aria-controls': 'slides', title: 'The slides of this topic', onclick: toggleSlides }, h('span.pad-tab', icon('slides', 18), h('span.pad-word', 'Slides'))) : null));
// progress, under the menu on the home page: each chapter is as wide as its past-paper marks and fills up as you learn it
const count = list => totalMarks ? [learnedMarks(list), list.reduce((sum, t) => sum + marksOf.get(t.id), 0)] : [list.filter(t => isLearned(t.id)).length, list.length];
const unit = totalMarks ? 'marks' : 'topics', soFarNumber = h('b'), soFarRest = h('span'), soFar = h('span.progress-n', soFarNumber, soFarRest);
const bars = chapters.filter(c => count(c.topics)[1] > 0).map(c => ({ c, el: h('a', { style: `--share:${count(c.topics)[1]};--got:0` }, h('span', h('span'))) }));
function paintProgress() {
  // a chapter leads to its next topic inside the filter. A chapter without one leads to its first topic
  const next = list => list.find(t => within(t.id) && !isLearned(t.id)) || list.find(t => within(t.id)) || list.find(t => !isLearned(t.id)) || list[0];
  for (const { c, el } of bars) { const [got, all] = count(c.topics), text = `${c.title}: ${number(round(got))} of ${number(round(all))} ${unit}`; el.href = '#/learn/' + next(c.topics).id; el.style.setProperty('--got', got / all); el.title = text; el.setAttribute('aria-label', text); }
  const [got, all] = count(topics); roll(soFarNumber, number(round(got))); soFarRest.textContent = ` of ${number(round(all))} ${unit}`;
}
$('#top').append(h('div.progress', { role: 'group', 'aria-label': 'What you have learned' }, h('div.progress-bars', bars.map(b => b.el)), soFar)); paintProgress();
$('#tabbar').append(tabMark, ...Object.entries(VIEWS).map(([k, [name, , ic]]) => h('a', { href: '#/' + k, 'data-view': k }, icon(ic, 22), h('span', k === 'papers' ? 'Papers' : k === 'sheet' ? 'Sheet' : name))));
if (ai.mode !== 'off') $('#tabbar').append(h('button', { 'data-ai-toggle': '', 'aria-expanded': 'false', onclick: toggleAI }, icon('spark', 22), h('span', 'Ask AI')));
const moveMark = () => { for (const mark of [marker, tabMark]) { const a = $('[aria-current]', mark.parentNode); if (a?.offsetWidth) { mark.style.width = a.offsetWidth + 'px'; mark.style.transform = `translateX(${a.offsetLeft}px)`; } } };
const resized = new ResizeObserver(moveMark); resized.observe($('.nav')); resized.observe($('#tabbar'));

/* ---------- Back and Forward lead to where the student was reading, any other link to the top ---------- */
let resting = 0, place = null;
const notePlace = () => { clearTimeout(resting); try { history.replaceState({ y: Math.round(scrollY) }, ''); } catch { /* some browsers do not allow it in a page opened from a file */ } };
history.scrollRestoration = 'manual';
addEventListener('scroll', () => { clearTimeout(resting); resting = setTimeout(notePlace, 150); }, { passive: true });
addEventListener('click', notePlace, true);
addEventListener('popstate', e => { clearTimeout(resting); place = e.state?.y ?? null; });

/* ---------- routing: #/view/part/part ---------- */
const decode = part => { try { return decodeURIComponent(part); } catch { return part; } };
function route(first) {
  const [name = 'home', ...parts] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
  const view = Object.hasOwn(VIEWS, name) ? name : 'home';
  if (!first) $$('dialog[open]').forEach(d => d.close());                 // a box that was left open belongs to the page before
  // The same page with something else on it: the page changes itself, so what stays on screen can move. 'top' means it reads from the top again.
  const kept = !first && current?.name === view && current.update?.(parts);
  if (kept) { document.title = `${current.title}, ${course.code} ${course.exam}`; if (kept === 'top') land(); else if (place !== null) rise(place); place = null; turnNote(); turnSlides(current); return; }
  if (!first) uncover();                                                   // before the new page is built: a paper switches the rest of the site off itself
  current?.leave?.();
  $$('[data-view]').forEach(a => (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); moveMark();
  if (!current && main.firstChild) enter(main);          // the page takes the place of “Loading your progress”
  main.className = 'view-' + view; document.documentElement.dataset.page = view; main.replaceChildren();
  current = Object.assign(VIEWS[view][1](main, parts) || {}, { name: view }); current.title ||= VIEWS[view][0];
  document.title = `${current.title}, ${course.code} ${course.exam}`; turnNote();
  if (first) { if (place) scrollTo(0, place); place = null; requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = ''; })); } else { land(); enter(main, { y: 8 }); }
  turnSlides(current);
}
function land() { rise(place || 0); place = null; main.focus({ preventScroll: true }); uncover(); }
/** Goes to a place on the new page and stays there. A phone may still be coasting from the last flick and carry the page on, and on a page that was zoomed with two fingers, scrollTo() moves the page but not the part of it that is seen. So it looks again for a moment, until the student touches something. */
let rising = 0;
function rise(y) {
  const mine = ++rising, until = performance.now() + 600, stop = () => { rising++; }, seen = window.visualViewport, off = () => !y && seen && (seen.offsetTop > 1 || seen.offsetLeft > 1);
  const set = () => { scrollTo(0, y); if (off()) main.scrollIntoView({ block: 'start', inline: 'start', behavior: 'instant' }); };          // the second one moves what is seen, too
  set(); if (!touch()) return; const types = ['touchstart', 'wheel', 'keydown', 'mousedown'], how = { passive: true, capture: true }; for (const type of types) addEventListener(type, stop, how);
  const look = () => { if (mine !== rising || performance.now() > until) { for (const type of types) removeEventListener(type, stop, how); return; } if (Math.abs(scrollY - Math.min(y, document.documentElement.scrollHeight - innerHeight)) > 1 || off()) set(); requestAnimationFrame(look); }; requestAnimationFrame(look);
}
addEventListener('hashchange', () => route());
addEventListener('unsaved', () => toast('This browser can’t save your progress any more: its storage for this site is full or switched off. ' + (ai.mode === 'off' ? 'Make room in this browser, or close the private window and use a normal one.' : 'Delete some old AI chats, or close the private window and use a normal one.')));
addEventListener('progress', () => { paintProgress(); current?.progress?.(); });
addEventListener('narrow', () => { paintProgress(); current?.narrow?.(); });                    // the filter of filter.js

// On paper a text box can't scroll, so what was written in it is printed as text
addEventListener('beforeprint', () => $$('main textarea').forEach(t => { if (t.value.trim()) t.after(h('div.written', { dir: 'auto' }, t.value)); }));
addEventListener('afterprint', () => $$('main .written').forEach(el => el.remove()));

setNotePlace(() => current?.note || { key: 'general', title: 'General notes' });

setPage(() => {
  let text = current?.context?.();
  if (!text) text = $$('section, article, h1, h2, li, p', main).filter(el => { const r = el.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight && !$('section, article', el); }).map(el => el.innerText).join('\n');
  if (narrowed()) text = `Filter on the site: ${narrowed().label}. ${narrowed().note}\n\n${text || ''}`;
  return { page: current?.title || '', context: String(text || '').replace(/\n{3,}/g, '\n\n').slice(0, 12000) };
});

/* ---------- search ---------- */
const simple = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[‐-–]/g, '-'); let index;          // typed quotes and dashes find the printed ones
function find(q) {
  index ||= ordered.map(t => ({ t, slides: (slidesOf.get(t.id) || []).map(s => ({ s, words: simple(s.words) })), title: simple(t.title), terms: simple((t.terms || []).map(x => plain(x[0])).join(' | ')), all: simple(plain(`${t.sum} ${t.keys.join(' ')} ${t.body}`)) }));
  const words = simple(q).split(/\s+/).filter(Boolean);
  const says = (x, w) => x.title.startsWith(w) ? 9 : x.title.includes(w) ? 7 : x.terms.includes(w) ? 5 : x.all.includes(w) ? 1 : 0;
  // a word that stands only on a real slide of the topic leads to that slide
  return index.map(x => { const scores = words.map(w => says(x, w)), rest = words.filter((_, i) => !scores[i]), at = rest.length ? x.slides.find(({ words }) => rest.every(w => words.includes(w))) : null; return { t: x.t, slide: at?.s, score: rest.length && !at ? -1 : scores.reduce((a, b) => a + b, rest.length ? .5 : 0) }; }).filter(x => x.score > 0).sort((a, b) => within(b.t.id) - within(a.t.id) || b.score - a.score).slice(0, 7);          // what the filter shows comes first, the rest says so
}
function finder() {
  if ($('dialog.finder[open]')) return;
  const list = h('ul', { role: 'listbox', id: 'found' }), input = h('input', { type: 'search', dir: 'auto', placeholder: 'Find a topic or a term', 'aria-label': 'Search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'found', autocomplete: 'off', spellcheck: 'false' });
  const box = h('dialog.box.finder', { 'aria-label': 'Search', onclick: e => { if (e.target === box) box.close(); }, onclose: () => setTimeout(() => box.remove(), 260) }, h('div.finder-top', icon('search'), input), list);
  let at = 0, rows = [];
  const paint = () => {
    const q = input.value.trim(), must = ordered.filter(t => (narrowed() ? within(t.id) : t.level === 'must')), hits = q ? find(q) : (must.length ? must : ordered).slice(0, 7).map(t => ({ t }));
    rows = hits.map(({ t, slide }) => ({ run: () => { const to = 'learn/' + t.id + (slide ? '/' + slide.file.replace(/\.\w+$/, '') : ''); location.hash === '#/' + to ? route() : go(to); }, el: turn(h('li', { role: 'option' }, h('span', t.title, h('small', slide ? slide.name : chapterOf(t).title)), h('em', within(t.id) ? LEVELS[t.level] : `Not in “${narrowed().label}”`)), t.title) }));
    if (q && ai.on) rows.push({ run: () => askPlain(q), el: h('li.ask', { role: 'option' }, icon('spark', 18), h('span', 'Ask AI: ', h('bdi', q))) });
    rows.forEach((r, i) => { r.el.id = `found-${i}`; r.el.addEventListener('click', () => pick(i)); for (const type of ['pointerover', 'pointermove']) r.el.addEventListener(type, e => { if (at !== i && moved(e)) mark(i); }); });
    list.replaceChildren(...(rows.length ? rows.map(r => r.el) : [h('li.none', 'Nothing matches. Try another word.')])); mark(0);
  };
  const mark = i => { at = i; rows.forEach((r, k) => r.el.setAttribute('aria-selected', String(k === i))); light(list, rows[i]?.el); rows[i]?.el.scrollIntoView({ block: 'nearest' }); rows[i] ? input.setAttribute('aria-activedescendant', `found-${i}`) : input.removeAttribute('aria-activedescendant'); };
  const pick = i => { box.close(); rows[i]?.run(); };
  input.addEventListener('input', () => grow(list, paint));
  input.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length); } if (e.key === 'Enter') { e.preventDefault(); pick(at); } });
  document.body.append(box); box.showModal(); paint();
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); finder(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, [role=listbox], dialog, .ai, .pad, .deck')) return;
  if (e.key === '/') { e.preventDefault(); finder(); return; }
  current?.key?.(e);
});

/* ---------- start ---------- */
const shared = new URLSearchParams(location.search).get('chat');
if (shared) history.replaceState(null, '', location.pathname + location.hash);
place = history.state?.y ?? null;                    // after a reload
let used = false; for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(type, () => { used = true; }, { once: true, passive: true, capture: true });
const known = setupAI().finally(() => { if (shared && ai.mode === 'shared') joinLink(shared); });
// The page asks the server whether the AI is on, and waits a moment for the answer. On a slow connection it opens without it,
// and is drawn once more when the answer comes, unless the student is already busy with it.
Promise.race([known, new Promise(done => setTimeout(done, 1200))]).then(() => {
  const late = !document.documentElement.dataset.ai; route(true);
  if (late) known.then(() => { if (ai.on && !used && !current.leave) { place = scrollY; route(true); } });          // leave: a paper is running
});
