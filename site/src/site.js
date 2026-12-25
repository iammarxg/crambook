// The landing page. The questions are the example course's own, shown by the study sites' own code.
import { h, icon, $, $$ } from '/app/util.js';
import { segmented, disclosure, toast } from '/app/ui.js';
import { together, enter, grow } from '/app/motion.js';
import { questions } from '/app/data.js';
import { mount } from '/app/question.js';

/* light and dark */
const root = document.documentElement;
const theme = h('button.icon-btn.theme', { onclick: () => { const to = root.dataset.theme === 'dark' ? 'light' : 'dark'; together(() => { root.dataset.theme = to; paint(); }); try { localStorage.setItem('theme', to); } catch { /* private window */ } } }, icon('sun'), icon('moon'));
function paint() {
  const dark = root.dataset.theme === 'dark';
  theme.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); $('meta[name=theme-color]').content = dark ? '#14161c' : '#f6f7f4';
  for (const img of $$('[data-shot]')) img.src = `/img/${img.dataset.shot}-${dark ? 'dark' : 'light'}.webp`;
}
$('#theme').replaceWith(theme); paint();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { let saved; try { saved = localStorage.getItem('theme'); } catch { /* private window */ } if (!saved) { root.dataset.theme = e.matches ? 'dark' : 'light'; paint(); } });

/* copy buttons */
const done = new Map();
for (const b of $$('[data-copy-from]')) b.addEventListener('click', async () => {
  const from = document.getElementById(b.dataset.copyFrom);
  try { await navigator.clipboard.writeText(from.textContent); b.textContent = 'Copied'; clearTimeout(done.get(b)); done.set(b, setTimeout(() => { b.textContent = 'Copy'; }, 1800)); }
  catch { getSelection().selectAllChildren(from); toast('Press and hold, or Ctrl C, to copy the selected text.'); }
});

/* try it */
const kinds = [{ value: 'pri-fill', label: 'Fill in' }, { value: 's5a', label: 'Calculate' }, { value: 'dead-match', label: 'Match' }, { value: 'srtf-case', label: 'Choose' }];
const stage = h('div.try-stage'), place = v => kinds.findIndex(k => k.value === v); let now = kinds[0].value;
const question = id => mount({ ...questions.find(q => q.id === id) }, { showTopic: false }).el;
const tabs = segmented({ label: 'Kind of question', options: kinds, value: now, onchange: v => { const side = Math.sign(place(v) - place(now)), el = question(v); now = v; grow(stage, () => stage.replaceChildren(el)); enter(el, { x: side * 20 }); } });
stage.append(question(now));
$('#try').replaceChildren(tabs, stage, h('p.muted', 'Real questions from the example site. Try small letters, or a spelling mistake.'));

/* the questions open smoothly, like everything on a study site */
for (const d of $$('.faq > details')) d.replaceWith(disclosure(h('span', $('summary', d).textContent), [...d.children].filter(e => e.tagName !== 'SUMMARY')));
root.dataset.ready = '';
