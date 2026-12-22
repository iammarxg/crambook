import { h, fill, icon, $, $$, plain, go, number } from './util.js';
import { course, chapters, topics, ordered, chapterOf, isLearned, marksOf, learnedMarks, totalMarks, round, LEVELS } from './data.js';
import { ai, setupAI, openAI, toggleAI, closeAI, setPage, askPlain, join } from './ai.js';
import { home } from './home.js';
import { enter, together } from './motion.js';
import { learn } from './learn.js';
import { practice } from './practice.js';
import { papers } from './papers.js';
import { sheet } from './sheet.js';

const VIEWS = { home: ['Home', home, 'home'], learn: ['Learn', learn, 'learn'], practice: ['Practice', practice, 'practice'], papers: ['Past papers', papers, 'papers'], sheet: ['Cram sheet', sheet, 'sheet'] };
const main = $('#main');
let current = null;                // { name, title, key(e), leave(), context() }

/* ---------- header ---------- */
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
  h('nav.nav', { 'aria-label': 'Pages' }, marker, links),
  h('button.search-btn', { onclick: () => finder() }, icon('search', 18), h('span', 'Search'), h('kbd', /Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K')),
  themeBtn));
// always at the bottom right: floating on a computer, the last button of the tab bar on a phone
if (ai.mode !== 'off') $('#tabbar').after(h('button.btn.ask-btn', { 'data-ai-toggle': '', 'aria-expanded': 'false', 'aria-controls': 'ai', onclick: toggleAI }, icon('spark', 20), h('span', 'Ask AI')));
// progress, under the menu on the home page: each chapter is as wide as its past-paper marks and fills up as you learn it
const count = list => totalMarks ? [learnedMarks(list), list.reduce((sum, t) => sum + marksOf.get(t.id), 0)] : [list.filter(t => isLearned(t.id)).length, list.length];
const unit = totalMarks ? 'marks' : 'topics', soFar = h('span.progress-n');
const bars = chapters.filter(c => count(c.topics)[1] > 0).map(c => ({ c, el: h('a', { style: `--share:${count(c.topics)[1]};--got:0` }, h('span', h('span'))) }));
function paintProgress() {
  for (const { c, el } of bars) { const [got, all] = count(c.topics), text = `${c.title}: ${number(round(got))} of ${number(round(all))} ${unit}`; el.href = '#/learn/' + (c.topics.find(t => !isLearned(t.id)) || c.topics[0]).id; el.style.setProperty('--got', got / all); el.title = text; el.setAttribute('aria-label', text); }
  const [got, all] = count(topics); fill(soFar, h('b', number(round(got))), ` of ${number(round(all))} ${unit}`);
}
$('#top').append(h('div.progress', { role: 'group', 'aria-label': 'What you have learned' }, h('div.progress-bars', bars.map(b => b.el)), soFar)); paintProgress();
$('#tabbar').append(tabMark, ...Object.entries(VIEWS).map(([k, [name, , ic]]) => h('a', { href: '#/' + k, 'data-view': k }, icon(ic, 22), h('span', k === 'papers' ? 'Papers' : k === 'sheet' ? 'Sheet' : name))));
if (ai.mode !== 'off') $('#tabbar').append(h('button', { 'data-ai-toggle': '', 'aria-expanded': 'false', onclick: toggleAI }, icon('spark', 22), h('span', 'Ask AI')));
const moveMark = () => { for (const mark of [marker, tabMark]) { const a = $('[aria-current]', mark.parentNode); if (a?.offsetWidth) { mark.style.width = a.offsetWidth + 'px'; mark.style.transform = `translateX(${a.offsetLeft}px)`; } } };
const resized = new ResizeObserver(moveMark); resized.observe($('.nav')); resized.observe($('#tabbar'));

/* ---------- routing: #/view/part/part ---------- */
function route(first) {
  const [name = 'home', ...parts] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const view = VIEWS[name] ? name : 'home';
  // The same page with something else on it: the page changes itself, so what stays on screen can move. 'top' means it reads from the top again.
  const kept = current?.name === view && current.update?.(parts);
  if (kept) { document.title = `${current.title}, ${course.code} ${course.exam}`; if (kept === 'top') toTop(); return; }
  current?.leave?.();
  $$('[data-view]').forEach(a => (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); moveMark();
  main.className = 'view-' + view; document.documentElement.dataset.page = view; main.replaceChildren();
  current = Object.assign(VIEWS[view][1](main, parts) || {}, { name: view }); current.title ||= VIEWS[view][0];
  document.title = `${current.title}, ${course.code} ${course.exam}`;
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = ''; })); else { toTop(); enter(main, { y: 8 }); }
}
function toTop() { scrollTo(0, 0); main.focus({ preventScroll: true }); if (innerWidth < 1180) closeAI(); }
addEventListener('hashchange', () => route());
addEventListener('progress', () => { paintProgress(); current?.progress?.(); });

setPage(() => {
  let text = current?.context?.();
  if (!text) text = $$('section, article, h1, h2, li, p', main).filter(el => { const r = el.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight && !$('section, article', el); }).map(el => el.innerText).join('\n');
  return { page: current?.title || '', context: String(text || '').replace(/\n{3,}/g, '\n\n').slice(0, 12000) };
});

/* ---------- search ---------- */
const index = ordered.map(t => ({ t, title: t.title.toLowerCase(), terms: (t.terms || []).map(x => plain(x[0]).toLowerCase()).join(' | '), all: plain(`${t.sum} ${t.keys.join(' ')} ${t.body}`).toLowerCase() }));
function find(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return index.map(x => ({ t: x.t, score: words.reduce((s, w) => { const v = x.title.startsWith(w) ? 9 : x.title.includes(w) ? 7 : x.terms.includes(w) ? 5 : x.all.includes(w) ? 1 : -99; return s + v; }, 0) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 7).map(x => x.t);
}
function finder() {
  if ($('dialog.finder[open]')) return;
  const list = h('ul', { role: 'listbox', id: 'found' }), input = h('input', { type: 'search', placeholder: 'Find a topic or a term', 'aria-label': 'Search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'found', autocomplete: 'off', spellcheck: 'false' });
  const box = h('dialog.box.finder', { 'aria-label': 'Search', onclick: e => { if (e.target === box) box.close(); }, onclose: () => setTimeout(() => box.remove(), 260) }, h('div.finder-top', icon('search'), input), list);
  let at = 0, rows = [];
  const paint = () => {
    const q = input.value.trim(), hits = q ? find(q) : ordered.filter(t => t.level === 'must').slice(0, 7);
    rows = hits.map(t => ({ run: () => go('learn/' + t.id), el: h('li', { role: 'option' }, h('span', t.title, h('small', chapterOf(t).title)), h('em', LEVELS[t.level])) }));
    if (q && ai.on) rows.push({ run: () => askPlain(q), el: h('li.ask', { role: 'option' }, icon('spark', 18), h('span', `Ask AI: ${q}`)) });
    rows.forEach((r, i) => { r.el.addEventListener('click', () => pick(i)); r.el.addEventListener('pointermove', () => mark(i)); });
    list.replaceChildren(...(rows.length ? rows.map(r => r.el) : [h('li.none', 'Nothing matches. Try another word.')])); mark(0);
  };
  const mark = i => { at = i; rows.forEach((r, k) => r.el.setAttribute('aria-selected', String(k === i))); rows[i]?.el.scrollIntoView({ block: 'nearest' }); };
  const pick = i => { box.close(); rows[i]?.run(); };
  input.addEventListener('input', paint);
  input.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length); } if (e.key === 'Enter') { e.preventDefault(); pick(at); } });
  document.body.append(box); box.showModal(); paint();
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); finder(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, [role=listbox], dialog, .ai')) return;
  if (e.key === '/') { e.preventDefault(); finder(); return; }
  current?.key?.(e);
});

/* ---------- start ---------- */
const shared = new URLSearchParams(location.search).get('chat');
if (shared) history.replaceState(null, '', location.pathname + location.hash);
setupAI().finally(() => { document.documentElement.dataset.ai = ai.on ? 'on' : 'off'; route(true); if (shared && ai.mode === 'shared') ai.rooms ? join(shared) : openAI(); });
