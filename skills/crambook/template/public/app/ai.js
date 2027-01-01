// Everything that talks to the AI, and the chat panel.
import { onClose } from './copy.js';
import { h, icon, md, inline, store, plain, number, touch, roomy, photoData, plural, turn, rtl, $ } from './util.js';
import { floor } from './keyboard.js';
import { joined } from './ink.js';
import { menuButton, dialog, toast, confirmBox, select, field, toggle } from './ui.js';
import { course, exams, mine } from './data.js';
import { enter, show } from './motion.js';
import { sidePanel } from './side.js';

// mode: 'off' no AI anywhere, 'shared' one key on the server, 'own' every student uses their own key (settings.json, through build.mjs)
export const ai = { mode: $('meta[name=ai]')?.content || 'shared', on: false, vision: false, rooms: false, problem: '' };
let asked = null, waiting = false, lost = false, invited = '';           // lost: the server could not be reached. invited: the code of a friend's link that waits for it
/** Finds out whether the AI is on. Call it as often as you like: it only asks again when the last time there was no connection. */
export const setupAI = () => asked ||= ask().finally(() => { document.documentElement.dataset.ai = ai.on ? 'on' : 'off'; if (lost) asked = null; else if (invited) joinLink(invited); });
addEventListener('online', () => setupAI());
async function ask() {
  if (ai.mode === 'off') return;
  waiting = true; lost = false; if ($('.ai-empty:not(.key-form)', log)) empty();
  if (ai.mode === 'own') {
    try { const [{ SETTINGS }, { PRESETS, provider, modelsOf }] = await Promise.all([import('../ai/settings.js'), import('../ai/ai.js')]); own = { list: SETTINGS.providers.map(id => ({ id, ...PRESETS[id], models: modelsOf(id), at: provider({ AI_PROVIDER: id }).url })), provider }; Object.assign(own, readKey()); ai.on = true; ai.vision = !!provider(ownEnv()).vision; }
    catch { ai.problem = 'The AI could not be loaded. Load the page again.'; }
  } else {
    try { const r = await fetch('api/config'); if (r.ok) { const c = await r.json(); Object.assign(ai, { on: !!c.ai, vision: !!c.vision, rooms: !!c.rooms, problem: c.problem }); } else { ai.problem = 'Ask AI doesn’t work here. Open the site at its web address to use it.'; lost = r.status >= 500; } }
    catch { ai.problem = 'The AI needs an internet connection.'; lost = true; }
  }
  waiting = false;
  share.hidden = !ai.rooms; keys.hidden = !own;
  if ($('.ai-empty:not(.key-form)', log)) empty();                                 // the panel was opened before this was known
}

/* ---------- the student's own key ----------
   It is kept in this browser only: until the tab closes, or on this device if the student asks for that. It goes straight to the
   AI provider, never to the site, a chat, a link or a log. The page's security policy (build.mjs) lets it connect to nobody else. */
let own = null;                                    // { list, provider, id, key, model }: model is empty for the usual one
const KEY = course.id + '.ai-key', places = () => [sessionStorage, localStorage];
/** A key only goes to the service it was made for: the address of "custom" can change with a new version of the site. */
function readKey() {
  const known = own.list.map(p => p.id), fits = k => k?.key && known.includes(k.id) && (k.id !== 'custom' || k.at === own.list.find(p => p.id === 'custom').at);
  for (const place of [0, 1]) try { const k = JSON.parse(places()[place].getItem(KEY)); if (fits(k)) return { id: k.id, key: k.key, model: k.model || '', kept: !!place }; } catch { /* storage is off */ }
  return { id: known[0], key: '', model: '' };
}
function forgetKey() { for (const place of [0, 1]) try { places()[place].removeItem(KEY); } catch { /* storage is off */ } own.key = ''; }
function saveKey(id, key, keep, model) { forgetKey(); Object.assign(own, { id, key, model, kept: !!keep }); ai.vision = !!own.provider(ownEnv()).vision; try { places()[keep ? 1 : 0].setItem(KEY, JSON.stringify({ id, key, model, at: own.list.find(p => p.id === id).at })); } catch { /* it still works until the page closes */ } }
const ownEnv = () => ({ AI_PROVIDER: own.id, AI_API_KEY: own.key, AI_MODEL: own.model || '', OWN_KEY: true });
const OFFLINE = 'No connection. Check your internet and try again.';
async function ownTask(name, ...args) {
  if (!own.key) { openAI(); throw new Error('Put in your AI key first, in the Ask AI panel.'); }
  try { const tasks = await import('../ai/tasks.js'); return await tasks[name](ownEnv(), ...args); } catch (e) { if (e.status === 401) forgetKey(); throw navigator.onLine || e.name === 'AbortError' ? e : new Error(OFFLINE); }
}
/** Asks for the key where the chat is. then() runs once it is saved. */
function keyForm(then) {
  let id = own.id, keep = !!own.kept, model = own.model || '', free = false; const at = () => own.list.find(p => p.id === id);
  const box = h('input.blank.key-in', { type: 'password', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Your API key', placeholder: 'Paste your key' });
  const about = h('p'), get = h('a.link', { target: '_blank', rel: 'noopener noreferrer' }), problem = h('p.msg-error', { role: 'alert', hidden: true });
  const paint = () => { about.textContent = `The AI runs on your own ${at().name} account. Your key goes straight from this browser to ${at().name}. This site never receives it.`; get.textContent = `Get a key from ${at().name}`; get.hidden = !at().keys; if (at().keys) get.href = at().keys; box.placeholder = own.key && id === own.id ? 'Leave empty to keep your key' : 'Paste your key'; };
  // which model: the ones the site offers, and any other name where one key opens many
  const which = h('div.key-model'), typed = h('input.blank.key-in', { autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Name of the model', placeholder: 'maker/model', oninput: () => { model = typed.value.trim(); } });
  const pickModel = () => {
    const { models, many } = at(), other = !!model && !models.includes(model); free = other; if (model === models[0]) model = ''; typed.value = other ? model : '';
    const line = field('Name of the model', typed); line.hidden = !other;
    which.replaceChildren(...(models.length > 1 || many ? [field('Model', select({ label: 'Model', value: other ? '*' : model || models[0], options: [...models.map((m, i) => ({ value: m, label: m, hint: i ? '' : 'The usual one' })), ...(many ? [{ value: '*', label: 'Another one', hint: `Any model of ${at().name}` }] : [])], onchange: v => { free = v === '*'; model = free ? typed.value.trim() : v; show(line, free); } })), line] : []));
  };
  const back = () => { log.replaceChildren(); if (talk.items.length) talk.items.forEach(m => bubble(m, true)); else empty(); awake(); enter(log); if (!touch()) input.focus({ preventScroll: true }); };
  paint(); pickModel(); input.disabled = sendBtn.disabled = attach.disabled = true;
  log.replaceChildren(h('form.ai-empty.key-form', { onsubmit: e => {
    e.preventDefault(); const key = box.value.trim() || (id === own.id ? own.key : '');          // only another model: the key stays
    if (!/^[\x21-\x7e]{12,400}$/.test(key)) { problem.textContent = 'That does not look like a key. Copy the whole key and paste it again.'; show(problem, true); return; }
    if (free && !model) { problem.textContent = `Type the name of the model as ${at().name} writes it, or choose one from the list.`; show(problem, true); typed.focus(); return; }
    box.value = ''; saveKey(id, key, keep, model); back(); then?.();
  } }, h('p', h('b', 'Use your own AI key')), about, own.list.length > 1 ? field('AI', select({ label: 'AI', options: own.list.map(p => ({ value: p.id, label: p.name })), value: id, onchange: v => { id = v; model = ''; box.value = ''; paint(); pickModel(); } })) : null,
    which, field('API key', box), problem, get, location.protocol === 'file:' ? null : toggle('Remember it on this device', keep, v => { keep = v; }),
    h('div.row', h('button.btn', { type: 'submit' }, 'Save key'), own.key ? h('button.btn.ghost', { onclick: back }, 'Cancel') : null), h('p.muted', `Make a key just for this, with a low spending limit if you can. On a shared computer, ${location.protocol === 'file:' ? 'close the tab when you finish' : 'leave “Remember it on this device” off'}.`)));
}
const awake = () => { input.disabled = sendBtn.disabled = attach.disabled = false; attach.hidden = !ai.vision || !!room; };

async function post(path, body, signal) {
  let res;
  try { res = await fetch('api/' + path, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { if (signal?.aborted) throw e; throw new Error(OFFLINE); }
  if (!res.ok) { const said = await res.json().catch(() => ({})); throw Object.assign(new Error(said.error || `The server answered with an error (${res.status}). Try again.`), { wait: said.wait || 0 }); }
  return res;
}
export const gradeAnswer = async body => (own ? ownTask('grade', body) : (await post('grade', body)).json());
export const writeQuestions = async body => (own ? await ownTask('quiz', body) : await (await post('quiz', body)).json()).questions;

/* ---------- the panel ---------- */
let page = () => ({ page: '', context: '' });       // main.js tells us what the student is looking at
export const setPage = fn => { page = fn; };
const panel = $('#ai'), side = sidePanel(panel, 'ai');
const log = h('div.ai-log', { role: 'log' });
const input = h('textarea', { rows: 1, 'aria-label': 'Your question', placeholder: 'Ask about the course', dir: 'auto' });
const sendBtn = h('button.send', { type: 'submit', 'aria-label': 'Send' }, icon('send'), icon('stop'));
const quote = h('div.ai-quote', { hidden: true }), thumbs = h('div.thumbs'), roomBar = h('div.room', { hidden: true });
const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
const attach = h('button.icon-btn', { 'aria-label': 'Add a photo', onclick: () => file.click() }, icon('photo'));
let picked = null, photos = [], busy = null, room = null;
let talk = { items: [] };                          // the conversation on screen: { id, title, items }. It gets its id when it is saved
let chats = store.get('chats', []), roomless = [];                // roomless: chats that localStorage had no room for
const saved = () => { const all = store.get('chats', chats); return chats = [...roomless.filter(c => !all.some(x => x.id === c.id && x.at >= c.at)), ...all.filter(c => !roomless.some(x => x.id === c.id && x.at > c.at))]; };         // read again each time: another tab saves chats too

const history = menuButton(h('button.icon-btn', { 'aria-label': 'Your chats' }, icon('history')), () => [...rooms().map(r => ({ label: `Shared chat ${r.code}`, hint: r.owner ? 'You started it' : 'You joined it', on: room?.code === r.code, icon: 'share', run: () => backTo(r.code), remove: () => { forgetRoom(r.code); if (room?.code === r.code) newChat(); } })), ...saved().map(c => ({
  label: c.title, hint: new Date(c.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), on: c.id === talk.id, run: () => openChat(c),
  remove: () => { chats = saved().filter(x => x.id !== c.id); roomless = roomless.filter(x => x.id !== c.id); store.set('chats', chats); store.set('chats-gone', [c.id, ...store.get('chats-gone', [])].slice(0, 60)); if (c.id === talk.id) { talk.gone = true; newChat(); } }
}))], 'Your chats will be listed here.');
const backTo = async code => { if (room?.code === code) return; const error = await join(code); if (error) { toast(error); if (/No chat has that code/.test(error)) forgetRoom(code); } };
// the shared chats of this browser, so that nobody needs the code again after a reload
/** All chats, also those that had no room in the storage (move.js). */
export const chatsNow = () => saved();
const rooms = () => store.get('rooms', []), forgetRoom = code => store.set('rooms', rooms().filter(r => r.code !== code)), keepRoom = r => store.set('rooms', [{ code: r.code, owner: !!r.owner }, ...rooms().filter(x => x.code !== r.code)].slice(0, 8));
const share = menuButton(h('button.icon-btn', { 'aria-label': 'Study together' }, icon('share')), () => room
  ? [{ label: 'Copy the link', hint: `Code ${room.code}`, icon: 'share', run: copyLink }, room.owner ? { label: 'End for everyone', hint: 'Deletes the shared chat', icon: 'x', run: endRoom } : { label: 'Leave this chat', icon: 'x', run: () => newChat() }]
  : [...rooms().slice(0, 3).map(x => ({ label: `Back to ${x.code}`, hint: x.owner ? 'The shared chat you started' : 'A shared chat you joined', icon: 'back', run: () => backTo(x.code) })), { label: 'Share this chat', hint: 'Friends see it live and can ask too', icon: 'share', run: startRoom }, { label: 'Join with a code', icon: 'next', run: askCode }]);

const newKey = () => { busy?.stop(); keyForm(); enter(log); };
const keys = menuButton(h('button.icon-btn', { 'aria-label': 'Your AI key' }, icon('key')), () => own.key
  ? [{ label: own.list.some(p => p.many || p.models.length > 1) ? 'Change key or model' : 'Change the key', hint: `${own.list.find(p => p.id === own.id).name}, ends in ${own.key.slice(-4)}`, icon: 'key', run: newKey }, { label: 'Remove the key', hint: 'Deletes it from this browser', icon: 'trash', run: () => { forgetKey(); newKey(); toast('Your key was removed.'); } }]
  : [], 'You have not put in a key yet.');
panel.append(h('div.ai-head', h('h2', 'Ask AI'), h('button.icon-btn', { 'aria-label': 'New chat', onclick: () => { newChat(); input.focus(); } }, icon('plus')), history, share, keys, h('button.icon-btn', { 'aria-label': 'Close', onclick: () => closeAI() }, icon('x'))),
  roomBar, log, h('form.ai-form', { onsubmit: e => { e.preventDefault(); submit(); } }, quote, thumbs, h('div.ai-row', attach, input, sendBtn), h('p.fine', 'It can be wrong. Check it against the slides.'), file));

export function openAI(focus = true) {
  attach.hidden = !ai.vision || !!room;
  if (own && !own.key) { if (!$('.key-form', log)) keyForm(); } else if (!log.childElementCount) empty();
  side.show();
  const ready = setupAI();                                                           // asks again after a bad connection
  if (focus || !roomy()) panel.focus({ preventScroll: true });                        // at once: the button that opened it goes, and the focus must not get lost with it
  if (focus && !touch()) setTimeout(() => ready.then(() => { if (!panel.inert) (input.disabled ? $('.key-form .key-in', log) || panel : input).focus({ preventScroll: true }); }), 60);
}
export const closeAI = () => side.hide();
export const toggleAI = () => (side.open ? closeAI() : openAI());

function empty() {
  if (own && !own.key) return keyForm();
  attach.disabled = false;
  if (!ai.on) {
    const retry = h('button.btn.ghost', { onclick: async () => { await setupAI(); if (ai.on ? !touch() : true) (ai.on ? input : $('.ai-empty .btn', log))?.focus({ preventScroll: true }); } }, 'Try again');
    log.replaceChildren(h('div.ai-empty', waiting ? h('p', 'Connecting to the AI helper.') : [h('p', h('b', 'The AI helper is off.')), h('p', ai.problem || 'It is not set up on this site yet.'), lost ? retry : null, h('p.muted', 'Everything else on the site works without it.')]));
    sendBtn.disabled = input.disabled = true; return;
  }
  sendBtn.disabled = input.disabled = false;
  log.replaceChildren(h('div.ai-empty', h('p', `It has read the ${course.code} ${exams.length ? 'slides, handouts and past papers' : 'slides and handouts'}, and it can see the page you are on.`), course.ask.map(q => h('button.suggest', { dir: rtl(q), onclick: () => submit(q) }, q)), ai.vision ? h('p.muted', 'You can also select any text on the page, or send a photo of a question or your working.') : h('p.muted', 'You can also select any text on the page and ask about it.')));
}
function setPicked(p) { picked = p; show(quote, !!p); if (p) quote.replaceChildren(h('span.clip2', { dir: rtl(p.label) }, p.label), h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => setPicked(null) }, icon('x', 16))); }
function paintPhotos() { thumbs.replaceChildren(...photos.map((u, i) => h('div.thumb', h('img', { src: u, alt: '' }), h('button', { type: 'button', 'aria-label': 'Remove photo', onclick: () => { photos.splice(i, 1); paintPhotos(); } }, icon('x', 14))))); }
let adding = null;                                 // a photo that is still being made smaller: sending waits for it
const addPhotos = files => { const last = adding, now = adding = (async () => { await last; await takePhotos(files); if (adding === now) adding = null; })(); return now; };
async function takePhotos(files) { for (const f of files) { if (photos.length >= 4) { toast('Four photos at most.'); break; } if (f.type.startsWith('image/')) try { const data = await photoData(f); photos.push(data); } catch { toast('That photo could not be opened. Try another one.'); } } paintPhotos(); }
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
new ResizeObserver(() => { if (document.activeElement?.matches('.key-in')) document.activeElement.scrollIntoView({ block: 'center' }); if (!log.clientHeight || $('.ai-empty', log)) return; if (atEnd) toEnd(); else log.scrollTop = readAt; }).observe(log);
/** Shows a message, and lets it read the way most of it is written, also when a line starts with a word in English. Code does not count. */
const write = (body, text) => turn((body.replaceChildren(md(text)), body), text.replace(/```[\s\S]*?(```|$)|`[^`]*`/g, ''));
function bubble(m, still) {
  const mine = m.role === 'user', other = mine && m.by && room && m.by !== room.you;
  const body = h('div.msg-body');
  const el = h('div.msg', { class: `${m.role}${other ? ' other' : ''}` }, other ? h('small', 'A friend') : null, m.selection ? h('small.msg-about', { dir: rtl(m.label || m.selection) }, m.label || `About: ${m.selection}`) : null, m.images?.length ? h('div.msg-photos', m.images.map(u => h('img', { src: u, alt: 'Photo you sent' }))) : null, body);
  if (mine) { body.textContent = m.content; turn(body, m.content); } else write(body, m.content);
  if (mine && !m.content) body.hidden = true; if (m.cut) el.append(h('p.msg-error', CUT));
  const start = $('.ai-empty', log); if (start?.contains(document.activeElement)) (touch() || input.disabled ? panel : input).focus({ preventScroll: true }); start?.remove(); log.append(el); m.el = el; m.body = body; toEnd(); if (still !== true) enter(el, { y: 8 });
  return m;
}
function setBusy(b) { busy = b; panel.classList.toggle('busy', !!b); sendBtn.setAttribute('aria-label', b ? 'Stop' : 'Send'); }

/* Safari on a phone makes no click of a tap when the page changes under it, so Stop and Close did nothing while an answer came in. It waits while a finger is on the panel, and a moment longer. */
let quiet = 0;
panel.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') quiet = performance.now() + 2500; }, true); for (const end of ['pointerup', 'pointercancel']) addEventListener(end, e => { if (e.pointerType === 'touch' && quiet > performance.now()) quiet = performance.now() + 350; }, true);
/** Writes an answer into a bubble as it streams, at most once a frame. */
function writer() {
  const m = bubble({ role: 'assistant', content: '' }); m.el.classList.add('typing'); let frame = 0, later = 0;
  const draw = done => { frame = 0; const rest = quiet - performance.now(); if (rest > 0 && done !== true) { later ||= setTimeout(() => { later = 0; frame ||= requestAnimationFrame(draw); }, Math.min(rest, 120)); return; } const stick = nearEnd(); write(m.body, m.content); if (stick) toEnd(); };
  return { m, add(t) { m.content += t; frame ||= requestAnimationFrame(draw); }, end(error) { cancelAnimationFrame(frame); clearTimeout(later); later = 0; draw(true); m.el.classList.remove('typing'); if (error) { m.el.append(h('p.msg-error', error)); toEnd(); } } };
}
async function submit(textArg) {
  const typed = typeof textArg !== 'string';
  if (adding) await adding;
  // a second click right after sending is not meant for Stop, which is now in the same place. In a shared chat a question that is ready waits for a friend's answer
  if (busy) return !typed || (room && input.value.trim()) ? toast('Wait for the answer to finish.') : Date.now() - busy.at < 700 ? null : busy.stop();
  const content = (typed ? input.value : textArg).trim();
  if (!ai.on || (!content && !photos.length)) return;
  if (content.length > LONGEST) return toast(`That is ${number(content.length)} characters. The AI reads ${number(LONGEST)} at most, so send it in parts.`);
  if (own && !own.key) { openAI(false); return keyForm(() => submit(textArg)); }
  if (removed(talk)) talk.id = talk.title = undefined;             // it goes on, so it is a new chat
  const at = page(), sel = picked;
  const body = { page: at.page, context: at.context, ...(sel ? { selection: sel.text, around: sel.around } : {}) };
  if (room) { if (!say({ t: 'ask', content, ...body })) return; room.sent = content; room.same = timesAsked(room, talk.items); room.check(); }
  if (typed) { input.value = ''; grow(); }
  setPicked(null);
  if (room) return;
  // The student may open another chat while this answer is written: it stops, and what is there is saved with its own chat
  const t = talk, mine = bubble({ role: 'user', content, images: photos, selection: sel?.text, label: sel?.label }); photos = []; paintPhotos(); t.items.push(mine); save(t);
  const control = new AbortController(), now = { stop: () => control.abort(), at: Date.now() }; setBusy(now);
  const w = writer(); let error = '';
  const answered = () => (i => [...t.items.slice(0, i), w.m, ...t.items.slice(i)])(t.items.indexOf(mine) + 1);                                             // right after its question
  const leaving = () => { if (w.m.content.trim()) { w.m.cut = true; save({ ...t, items: answered() }); } }; onClose(leaving);          // the page closes while it writes
  try {
    // an earlier highlight stays with its question, so follow-ups still make sense
    // up to this question, and without one that another tab is still waiting for
    const until = t.items.slice(0, t.items.indexOf(mine) + 1), messages = until.filter((m, i) => m === mine || m.role !== 'user' || until[i + 1]?.role === 'assistant').map(m => ({ role: m.role, content: (m.selection && m !== mine ? `[About: """${m.selection}"""]\n${m.content}` : m.content) + (m.cut ? '\n[This answer was cut off.]' : ''), images: m.images }));
    if (own) await ownTask('chat', { messages, talk: 'c' + t.id, ...body }, piece => w.add(piece), control.signal); else {
    const res = await post('chat', { messages, talk: 'c' + t.id, ...body }, control.signal);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buffer = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buffer += value; const events = buffer.split('\n\n'); buffer = events.pop();
      for (const e of events) { const d = JSON.parse(e.slice(6)); if (d.t) w.add(d.t); if (d.error) error = d.error; }
    } }
  } catch (e) { if (!control.signal.aborted) error = e.message; }
  w.m.cut = !!w.m.content.trim() && (!!error || control.signal.aborted) || undefined;                                  // it says so again after a reload, and the AI knows that it was not finished
  w.end(error || (w.m.content.trim() ? '' : control.signal.aborted ? 'Stopped.' : NOTHING)); if (busy === now) setBusy(null);
  removeEventListener('pagehide', leaving, true);
  if (w.m.content.trim()) t.items = answered(); else {
    t.items = t.items.filter(m => m !== mine); (t.out ||= new Set()).add(mine.n);
    if (t === talk && !input.value && !photos.length) { input.value = content; grow(); photos = mine.images || []; paintPhotos(); if (sel) setPicked(sel); }        // back in the box, to send again
  }
  save(t);
}
/** How often this student already asked what was just sent. */
const timesAsked = (r, items) => items.filter(x => x.by === r.you && x.content === r.sent).length;
const LONGEST = 6000;                              // what worker/chat.js lets through
const NOTHING = 'No answer came back. Try again.', CUT = 'This answer was cut off. Ask it to go on.';
/** Asks a ready-made question about something on the page. */
export function askAbout(question, text, label) { if (busy) { openAI(false); return toast('Wait for the answer to finish.'); } openAI(false); setPicked({ text, label: 'About ' + label }); submit(question); }
export function startAsk(text, around) { openAI(); setPicked({ text, around, label: text }); }
export function askPlain(question) { openAI(false); submit(question); }

/* ---------- saved chats (in this browser) ---------- */
/** Deleted, perhaps in another tab, while an answer was still coming. */
const removed = t => !!t.id && store.get('chats-gone', []).includes(t.id);
/** Chats from before the names: the place is the name. */
const numbered = items => items.map((m, i) => (m.n ? m : { ...m, n: 'o' + i }));
function save(t) {
  if (t.gone || removed(t)) return;
  // the same chat may go on in another tab: what was added there stays
  for (const m of t.items) m.n ||= Math.random().toString(36).slice(2, 9);
  const there = t.id && saved().find(c => c.id === t.id); if (there) t.items = joined(numbered(there.items), t.items, t.out);
  if (!t.items.length) { if (t.id) { chats = saved().filter(c => c.id !== t.id); store.set('chats', chats); t.id = t.title = undefined; } return; }
  t.id ||= Date.now(); t.title ||= (t.items[0].content || 'A photo').slice(0, 60);
  const chat = { id: t.id, title: t.title, at: Date.now(), items: t.items.map(({ n, role, content, selection, label, cut }) => ({ n, role, content, selection, label, cut })) };       // photos are not kept: they would fill the browser's storage
  chats = [chat, ...saved().filter(c => c.id !== t.id)].slice(0, 25);
  const fit = [...chats]; let ok; while (!(ok = store.set('chats', fit)) && fit.length > 1) fit.pop(); roomless = ok ? [] : chats; if (!ok) store.set('chats', chats);          // not even one has room: the second copy has them all
}
/** Puts another conversation on screen. An answer that is being written stops, but not in a shared chat: the others are still reading it. */
function change(next = { items: [] }) { if (!room) busy?.stop(); leave(); setBusy(null); talk = next; photos = []; paintPhotos(); setPicked(null); }
function newChat() { change(); empty(); enter(log); }
function openChat(c) { change({ id: c.id, title: c.title, items: numbered(c.items).map(m => ({ ...m })) }); if (ai.on) awake(); log.replaceChildren(); talk.items.forEach(m => bubble(m, true)); enter(log); }

/* ---------- studying together: a code opens the same chat, live ---------- */
const link = () => `${location.origin}${location.pathname}?chat=${room.code}`;
async function copyLink() { try { await navigator.clipboard.writeText(link()); toast('Link copied. Send it to your friends.'); } catch { dialog('Shared chat', h('div.confirm', h('h2', 'Send this link'), h('p', link()))); } }
async function startRoom() {
  if (busy) return toast('Wait for the answer to finish.');
  try { const { code } = await (await post('room', { items: talk.items.map(({ role, content }) => ({ role, content })) })).json(); connect(code, true); } catch (e) { toast(e.message); }
}
function askCode() {
  const code = h('input.code-in', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Code', placeholder: 'K7Q4P' });
  const problem = h('p.msg-error', { role: 'alert', hidden: true }), go = h('button.btn', { type: 'submit' }, 'Join');
  const box = dialog('Join a shared chat', h('form.confirm', { onsubmit: async e => {
    e.preventDefault(); if (go.disabled) return;
    go.disabled = true; const error = await join(code.value); go.disabled = false;
    if (!error) return box.close();
    problem.textContent = error; show(problem, true); code.select();
  } }, h('h2', 'Join a shared chat'), h('p', 'Type the 5-character code your friend sent you.'), code, problem, h('div.row.end', h('button.btn.ghost', { onclick: () => box.close() }, 'Cancel'), go)));
  code.focus();
}
/** Joins with a code, or with the whole link. Returns what went wrong, or nothing. */
async function join(raw) {
  const code = (String(raw).match(/[?&]chat=(\w+)/)?.[1] || String(raw)).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 5) return 'A code has 5 letters and numbers, like K7Q4P.';
  try { await post('room/' + code, {}); } catch (e) { return e.message; }
  connect(code); openAI(false);
}
/** Someone opened a friend's link. */
export async function joinLink(code) { invited = lost ? code : ''; if (!ai.rooms) return openAI(); const error = await join(code); if (error) toast(error); }
/** Sends something to the shared chat. While it connects again, the question stays in the box. */
const say = m => { if (room?.ws.readyState === 1) { room.ws.send(JSON.stringify(m)); return true; } toast('Connecting again. Try once more in a moment.'); return false; };
async function endRoom() { if (await confirmBox('End this shared chat?', 'It closes for everyone and is deleted from the server.', 'End it')) say({ t: 'end' }); }
function leave() { if (!room) return; const r = room; room = null; r.over = true; clearInterval(r.beat); r.ws.close(); r.done(); show(roomBar, false); panel.classList.remove('shared'); attach.hidden = !ai.vision; }
function connect(code, fresh) {
  change();
  const r = room = { code, tries: 0, over: false, sent: '' }; attach.hidden = true; panel.classList.add('shared');
  const status = h('span', 'Connecting'), stop = () => say({ t: 'stop' });
  roomBar.replaceChildren(h('b', code), status, h('button.link', { onclick: copyLink }, 'Copy link')); show(roomBar, true);
  let w = null;                                    // the answer that is being written
  const live = (text = '') => { w = writer(); w.add(text); setBusy({ stop, at: Date.now() }); };
  // Wi-Fi that looks connected and is not: a question that got no answer in time, or a ping without a pong, means connecting again
  let heard = true; const again = () => { const old = r.ws; old.onclose = old.onmessage = null; try { old.close(); } catch { /* closed */ } lostIt(); };
  r.check = () => { const ws = r.ws, asked = r.sent; setTimeout(() => { if (r === room && r.ws === ws && r.sent === asked && asked) again(); }, 8000); };
  const lostIt = () => { if (r.over || r !== room) return; status.textContent = 'Reconnecting'; if (++r.tries > 6) { leave(); toast('Lost the connection to the shared chat. Open “Study together” to join again.'); } else setTimeout(() => { if (r === room) open(); }, 600 * r.tries); };
  const back = () => { if (r.sent && !input.value) { input.value = r.sent; grow(); } r.sent = ''; };
  r.done = error => { if (w) { w.end(error || (w.m.content.trim() ? '' : NOTHING)); if (w.m.content.trim()) talk.items.push(w.m); } w = null; setBusy(null); };
  const open = () => {
    heard = true; const ws = r.ws = new WebSocket(new URL('api/room/' + code, location.href.split(/[?#]/)[0]).href.replace(/^http/, 'ws'));
    ws.onmessage = e => {
      heard = true; if (e.data === 'pong' || r !== room) return;
      const m = JSON.parse(e.data);
      if (m.t === 'init') { r.you = m.you; r.owner = m.owner; r.tries = 0; log.replaceChildren(); talk.items = m.items; m.items.forEach(x => bubble(x, true)); enter(log); if (!m.items.length) empty(); w = null; setBusy(null); if (m.live) live(m.live.text); keepRoom(r); if (r.sent) { if (timesAsked(r, m.items) > (r.same || 0)) r.sent = ''; else { back(); toast('Your question did not arrive. Send it again.'); } } if (fresh) { fresh = false; copyLink(); } }
      if (m.t === 'online') status.textContent = m.n > 1 ? `${plural(m.n, 'person', 'people')} here` : 'Only you are here';
      if (m.t === 'add') { talk.items.push(bubble(m.item)); if (m.item.by === r.you) r.sent = ''; }
      if (m.t === 'live') live();
      if (m.t === 'piece') w?.add(m.d);
      if (m.t === 'done') r.done(m.error);
      if (m.t === 'no') { toast(m.error); back(); }              // it was not asked, so it goes back in the box
      if (m.t === 'gone') { forgetRoom(code); leave(); status.textContent = ''; toast('This shared chat has ended.'); }
    };
    ws.onclose = lostIt;
  };
  open(); r.beat = setInterval(() => { if (r.ws.readyState !== 1) return; if (!heard) return again(); heard = false; r.ws.send('ping'); }, 25000);
}

/* ---------- select any text to ask about it ---------- */
const bar = h('div.selbar');
let sel = null;
const acts = [['Explain', 'Explain this in its place, simply.'], ['Example', 'Give me a short, concrete example of this.'], ...(mine ? [mine.here] : [])];
bar.append(...acts.map(([label, q]) => h('button', { dir: rtl(label), onpointerdown: e => e.preventDefault(), onclick: () => { const s = sel; hideBar(); getSelection().removeAllRanges(); openAI(false); if (busy) return toast('Wait for the answer to finish.'); setPicked({ ...s, label: s.text }); submit(q); } }, label)),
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
