// Everything that talks to the AI, and the chat panel.
import { h, icon, md, inline, store, plain, touch, photoData, plural, $, $$ } from './util.js';
import { floor } from './keyboard.js';
import { menuButton, dialog, toast, confirmBox } from './ui.js';
import { course, mine } from './data.js';
import { enter, glide, show } from './motion.js';

export const ai = { on: false, vision: false, problem: '' };
export async function setupAI() {
  try { const r = await fetch('/api/config'); if (r.ok) { const c = await r.json(); Object.assign(ai, { on: !!c.ai, vision: !!c.vision, problem: c.problem }); } else ai.problem = 'The AI needs the Cloudflare Worker. This page is running without it.'; }
  catch { ai.problem = 'The AI needs an internet connection.'; }
}
async function post(path, body, signal) {
  let res;
  try { res = await fetch('/api/' + path, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { if (signal?.aborted) throw e; throw new Error('No connection. Check your internet and try again.'); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered with an error (${res.status}). Try again.`);
  return res;
}
export const gradeAnswer = async body => (await post('grade', body)).json();
export const writeQuestions = async body => (await (await post('quiz', body)).json()).questions;

/* ---------- the panel ---------- */
let page = () => ({ page: '', context: '' });       // main.js tells us what the student is looking at
export const setPage = fn => { page = fn; };
const panel = $('#ai'), scrim = $('#scrim');
const log = h('div.ai-log', { role: 'log' });
const input = h('textarea', { rows: 1, 'aria-label': 'Your question', placeholder: 'Ask about the course', dir: 'auto' });
const sendBtn = h('button.send', { type: 'submit', 'aria-label': 'Send' }, icon('send'), icon('stop'));
const quote = h('div.ai-quote', { hidden: true }), thumbs = h('div.thumbs'), roomBar = h('div.room', { hidden: true });
const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
const attach = h('button.icon-btn', { 'aria-label': 'Add a photo', onclick: () => file.click() }, icon('photo'));
let chats = store.get('chats', []), chat = null, items = [], picked = null, photos = [], busy = null, room = null;

const history = menuButton(h('button.icon-btn', { 'aria-label': 'Your chats' }, icon('history')), () => [
  ...chats.map(c => ({ label: c.title, hint: new Date(c.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), on: c === chat, run: () => openChat(c), remove: () => { chats = chats.filter(x => x !== c); store.set('chats', chats); if (c === chat) newChat(); } }))
], 'Your chats will be listed here.');
const share = menuButton(h('button.icon-btn', { 'aria-label': 'Study together' }, icon('share')), () => room
  ? [{ label: 'Copy the link', hint: `Code ${room.code}`, icon: 'share', run: copyLink }, room.owner ? { label: 'End for everyone', hint: 'Deletes the shared chat', icon: 'x', run: endRoom } : { label: 'Leave this chat', icon: 'x', run: () => newChat() }]
  : [{ label: 'Share this chat', hint: 'Friends see it live and can ask too', icon: 'share', run: startRoom }, { label: 'Join with a code', icon: 'next', run: askCode }]);

panel.append(h('div.ai-head', h('h2', 'Ask AI'), h('button.icon-btn', { 'aria-label': 'New chat', onclick: () => { newChat(); input.focus(); } }, icon('plus')), history, share, h('button.icon-btn', { 'aria-label': 'Close', onclick: () => closeAI() }, icon('x'))),
  roomBar, log, h('form.ai-form', { onsubmit: e => { e.preventDefault(); submit(); } }, quote, thumbs, h('div.ai-row', attach, input, sendBtn), h('p.fine', 'It can be wrong. Check it against the slides.'), file));

export function openAI(focus = true) {
  attach.hidden = !ai.vision || !!room;
  if (!log.childElementCount) empty();
  dock(true); panel.inert = false;
  $$('[data-ai-toggle]').forEach(b => b.setAttribute('aria-expanded', 'true'));
  if (focus && ai.on && !touch()) setTimeout(() => input.focus({ preventScroll: true }), 60);
}
// the page makes room for the panel: its columns slide over instead of jumping
const dock = on => { if (document.body.classList.contains('ai-open') === on) return; const change = () => document.body.classList.toggle('ai-open', on); innerWidth < 1180 ? change() : glide([...$('.bar').children, $('.progress'), ...($('.reader') ? $('.reader').children : $('#main').children)], change); };
export function closeAI() { dock(false); panel.inert = true; $$('[data-ai-toggle]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
export const toggleAI = () => (document.body.classList.contains('ai-open') ? closeAI() : openAI());
scrim.addEventListener('click', closeAI);
panel.addEventListener('keydown', e => { if (e.key === 'Escape') closeAI(); });

function empty() {
  if (!ai.on) { log.replaceChildren(h('div.ai-empty', h('p', h('b', 'The AI helper is off.')), h('p', ai.problem || 'It is not set up on this site yet.'), h('p.muted', 'Everything else on the site works without it.'))); sendBtn.disabled = input.disabled = true; return; }
  sendBtn.disabled = input.disabled = false;
  log.replaceChildren(h('div.ai-empty', h('p', `It has read the ${course.code} slides, handouts and past papers, and it can see the page you are on.`), course.ask.map(q => h('button.suggest', { onclick: () => submit(q) }, q)), ai.vision ? h('p.muted', 'You can also select any text on the page, or send a photo of a question or your working.') : h('p.muted', 'You can also select any text on the page and ask about it.')));
}
function setPicked(p) { picked = p; show(quote, !!p); if (p) quote.replaceChildren(h('span.clip2', p.label), h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => setPicked(null) }, icon('x', 16))); }
function paintPhotos() { thumbs.replaceChildren(...photos.map((u, i) => h('div.thumb', h('img', { src: u, alt: '' }), h('button', { type: 'button', 'aria-label': 'Remove photo', onclick: () => { photos.splice(i, 1); paintPhotos(); } }, icon('x', 14))))); }
async function addPhotos(files) { for (const f of files) { if (photos.length >= 4) { toast('Four photos at most.'); break; } if (f.type.startsWith('image/')) try { photos.push(await photoData(f)); } catch { toast('That photo could not be opened.'); } } paintPhotos(); }
file.addEventListener('change', () => { addPhotos([...file.files]); file.value = ''; });
input.addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length && ai.vision && !room) { e.preventDefault(); addPhotos(f); } });
const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight + 2) + 'px'; };
input.addEventListener('input', grow);
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch()) { e.preventDefault(); if (!busy) submit(); } });

const nearEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
const toEnd = () => { log.scrollTop = log.scrollHeight; };
// The panel leaves the page when closed and gets shorter for the keyboard: the chat stays where it was read
let readAt = 0, atEnd = true;
log.addEventListener('scroll', () => { if (log.clientHeight) { readAt = log.scrollTop; atEnd = nearEnd(); } }, { passive: true });
new ResizeObserver(() => { if (!log.clientHeight || $('.ai-empty', log)) return; if (atEnd) toEnd(); else log.scrollTop = readAt; }).observe(log);
function bubble(m, still) {
  const mine = m.role === 'user', other = mine && m.by && room && m.by !== room.you;
  const body = h('div.msg-body', { dir: 'auto' });
  const el = h('div.msg', { class: `${m.role}${other ? ' other' : ''}` }, other ? h('small', 'A friend') : null, m.selection ? h('small.msg-about', m.label || `About: ${m.selection}`) : null, m.images?.length ? h('div.msg-photos', m.images.map(u => h('img', { src: u, alt: 'Photo you sent' }))) : null, body);
  if (mine) body.textContent = m.content; else body.replaceChildren(md(m.content));
  if (mine && !m.content) body.hidden = true;
  $('.ai-empty', log)?.remove(); log.append(el); m.el = el; m.body = body; toEnd(); if (still !== true) enter(el, { y: 8 });
  return m;
}
function setBusy(b) { busy = b; panel.classList.toggle('busy', !!b); sendBtn.setAttribute('aria-label', b ? 'Stop' : 'Send'); }

/** Writes an answer into a bubble as it streams, at most once a frame. */
function writer() {
  const m = bubble({ role: 'assistant', content: '' }); m.el.classList.add('typing'); let frame = 0;
  const draw = () => { frame = 0; const stick = nearEnd(); m.body.replaceChildren(md(m.content)); if (stick) toEnd(); };
  return { m, add(t) { m.content += t; frame ||= requestAnimationFrame(draw); }, end(error) { cancelAnimationFrame(frame); draw(); m.el.classList.remove('typing'); if (error) { m.el.append(h('p.msg-error', error)); toEnd(); } } };
}
async function submit(textArg) {
  if (typeof textArg !== 'string' && busy) return busy.stop();
  if (busy) return toast('Wait for the answer to finish.');
  const content = (typeof textArg === 'string' ? textArg : input.value).trim();
  if (!ai.on || (!content && !photos.length)) return;
  const at = page(), sel = picked;
  const body = { page: at.page, context: at.context, ...(sel ? { selection: sel.text, around: sel.around } : {}) };
  if (typeof textArg !== 'string') { input.value = ''; grow(); }
  setPicked(null);
  if (room) { room.ws.send(JSON.stringify({ t: 'ask', content, ...body })); return; }
  const mine = bubble({ role: 'user', content, images: photos, selection: sel?.text, label: sel?.label }); photos = []; paintPhotos(); items.push(mine);
  const control = new AbortController(); setBusy({ stop: () => control.abort() });
  const w = writer(); let error = '';
  try {
    // an earlier highlight stays with its question, so follow-ups still make sense
    const messages = items.map(m => ({ role: m.role, content: m.selection && m !== mine ? `[About: """${m.selection}"""]\n${m.content}` : m.content, images: m.images }));
    const res = await post('chat', { messages, ...body }, control.signal);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buffer = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buffer += value; const events = buffer.split('\n\n'); buffer = events.pop();
      for (const e of events) { const d = JSON.parse(e.slice(6)); if (d.t) w.add(d.t); if (d.error) error = d.error; }
    }
  } catch (e) { if (!control.signal.aborted) error = e.message; }
  w.end(error || (control.signal.aborted && !w.m.content ? 'Stopped.' : '')); setBusy(null);
  if (w.m.content) items.push(w.m); else items.pop();
  save();
}
/** Asks a ready-made question about something on the page. */
export function askAbout(question, text, label) { if (busy) { openAI(false); return toast('Wait for the answer to finish.'); } openAI(false); setPicked({ text, label: 'About ' + label }); submit(question); }
export function startAsk(text, around) { openAI(); setPicked({ text, around, label: text }); }
export function askPlain(question) { openAI(false); submit(question); }

/* ---------- saved chats (in this browser) ---------- */
function save() {
  if (room || !items.length) return;
  if (!chat) { chat = { id: Date.now(), title: '', at: 0, items: [] }; chats.unshift(chat); }
  chat.at = Date.now(); chat.title ||= (items[0].content || 'A photo').slice(0, 60);
  chat.items = items.map(({ role, content, selection, label }) => ({ role, content, selection, label }));       // photos are not kept: they would fill the browser's storage
  chats = [chat, ...chats.filter(c => c !== chat)].slice(0, 25);
  while (!store.set('chats', chats) && chats.length > 1) chats.pop();
}
function newChat() { busy?.stop(); leave(); chat = null; items = []; photos = []; paintPhotos(); setPicked(null); empty(); enter(log); }
function openChat(c) { newChat(); chat = c; log.replaceChildren(); items = c.items.map(m => bubble({ ...m }, true)); enter(log); }

/* ---------- studying together: a code opens the same chat, live ---------- */
const link = () => `${location.origin}/?chat=${room.code}`;
async function copyLink() { try { await navigator.clipboard.writeText(link()); toast('Link copied. Send it to your friends.'); } catch { dialog('Shared chat', h('div.confirm', h('h2', 'Send this link'), h('p', link()))); } }
async function startRoom() {
  if (busy) return toast('Wait for the answer to finish.');
  try { const { code } = await (await post('room', { items: items.map(({ role, content }) => ({ role, content })) })).json(); connect(code, true); } catch (e) { toast(e.message); }
}
function askCode() {
  const field = h('input.code-in', { maxlength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Code', placeholder: 'K7Q4P' });
  const box = dialog('Join a shared chat', h('form.confirm', { onsubmit: async e => { e.preventDefault(); if (await join(field.value)) box.close(); } }, h('h2', 'Join a shared chat'), h('p', 'Type the 5-character code your friend sent you.'), field, h('div.row.end', h('button.btn.ghost', { onclick: () => box.close() }, 'Cancel'), h('button.btn', { type: 'submit' }, 'Join'))));
  field.focus();
}
export async function join(raw) {
  const code = String(raw).trim().toUpperCase();
  try { await post('room/' + code, {}); } catch (e) { toast(e.message); return false; }
  connect(code); openAI(false); return true;
}
async function endRoom() { if (await confirmBox('End this shared chat?', 'It closes for everyone and is deleted from the server.', 'End it')) room?.ws.send('{"t":"end"}'); }
function leave() { if (!room) return; const r = room; room = null; r.over = true; clearInterval(r.beat); r.ws.close(); show(roomBar, false); panel.classList.remove('shared'); attach.hidden = !ai.vision; setBusy(null); }
function connect(code, fresh) {
  busy?.stop(); leave(); chat = null; items = []; photos = []; paintPhotos();
  const r = room = { code, tries: 0, over: false }; attach.hidden = true; panel.classList.add('shared');
  const status = h('span', 'Connecting');
  roomBar.replaceChildren(h('b', code), status, h('button.link', { onclick: copyLink }, 'Copy link')); show(roomBar, true);
  let w = null;
  const open = () => {
    const ws = r.ws = new WebSocket(`${location.origin.replace('http', 'ws')}/api/room/${code}`);
    ws.onmessage = e => {
      if (e.data === 'pong' || r !== room) return;
      const m = JSON.parse(e.data);
      if (m.t === 'init') { r.you = m.you; r.owner = m.owner; r.tries = 0; log.replaceChildren(); m.items.forEach(x => bubble(x, true)); enter(log); if (!m.items.length) empty(); w = null; setBusy(null); if (m.live) { w = writer(); w.add(m.live.text); setBusy({ stop }); } if (fresh) { fresh = false; copyLink(); } }
      if (m.t === 'online') status.textContent = m.n > 1 ? `${plural(m.n, 'person', 'people')} here` : 'Only you are here';
      if (m.t === 'add') bubble(m.item);
      if (m.t === 'live') { w = writer(); setBusy({ stop }); }
      if (m.t === 'piece') w?.add(m.d);
      if (m.t === 'done') { w?.end(m.error); w = null; setBusy(null); }
      if (m.t === 'no') toast(m.error);
      if (m.t === 'gone') { leave(); status.textContent = ''; toast('This shared chat has ended.'); }
    };
    ws.onclose = () => { if (r.over || r !== room) return; status.textContent = 'Reconnecting'; if (++r.tries > 6) { leave(); toast('Lost the connection to the shared chat.'); } else setTimeout(() => { if (r === room) open(); }, 600 * r.tries); };
  };
  const stop = () => r.ws.send('{"t":"stop"}');
  open(); r.beat = setInterval(() => { if (r.ws.readyState === 1) r.ws.send('ping'); }, 25000);
}

/* ---------- select any text to ask about it ---------- */
const bar = h('div.selbar');
let sel = null;
const acts = [['Explain', 'Explain this in its place, simply.'], ['Example', 'Give me a short, concrete example of this.'], ...(mine ? [mine.here] : [])];
bar.append(...acts.map(([label, q]) => h('button', { onpointerdown: e => e.preventDefault(), onclick: () => { const s = sel; hideBar(); getSelection().removeAllRanges(); openAI(false); if (busy) return toast('Wait for the answer to finish.'); setPicked({ ...s, label: s.text }); submit(q); } }, label)),
  h('button', { onpointerdown: e => e.preventDefault(), onclick: () => { const s = sel; hideBar(); getSelection().removeAllRanges(); startAsk(s.text, s.around); } }, icon('spark', 16), 'Ask'));
document.body.append(bar);
const hideBar = () => { bar.classList.remove('on'); };
function showBar() {
  const s = getSelection(), text = s.toString().trim();
  if (!ai.on || s.isCollapsed || text.length < 2 || text.length > 3000 || !s.rangeCount) return hideBar();
  const node = s.getRangeAt(0).commonAncestorContainer, el = node.nodeType === 1 ? node : node.parentElement;
  if (!el?.closest('#main, .ai-log') || el.closest('input, textarea')) return hideBar();
  sel = { text, around: (el.closest('p, li, tr, .code, .formula, .q-text, section') || el).innerText?.slice(0, 1500) || '' };
  bar.classList.add('on');
  const r = s.getRangeAt(0).getBoundingClientRect(), b = bar.getBoundingClientRect(), below = touch() || r.top < b.height + 70;
  bar.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + 'px';
  bar.style.top = (below ? Math.min(floor() - b.height, r.bottom + (touch() ? 26 : 10)) : r.top - b.height - 10) + 'px';
}
let wait; document.addEventListener('selectionchange', () => { clearTimeout(wait); if (getSelection().isCollapsed) hideBar(); else wait = setTimeout(showBar, touch() ? 350 : 160); });
addEventListener('scroll', hideBar, { passive: true, capture: true });
