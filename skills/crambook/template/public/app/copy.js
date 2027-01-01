// Android can lose the last minute of localStorage when it ends the browser. Keep a second copy, and bring it back before anything reads the progress.
import course from '../course/course.js';
import { store } from './util.js';
import { notes } from './kept.js';
import { combined } from './merge.js';

const name = course.id + '.', TIMES = 'saved-at', own = k => k !== TIMES && !k.endsWith('ai-key') && (/^[\w-]+$/.test(k) || k.startsWith('pad.'));
const raw = k => localStorage.getItem(name + k), read = text => { try { if (typeof text === 'string') return JSON.parse(text); } catch { /* damaged */ } };
const time = t => Number.isFinite(t) ? t : 0;
// What had no room in localStorage, with its time. The times when they had none. And what each entry was before this tab changed it, until the copy has it
const full = new Map(), held = new Map(), bases = new Map();
const times = () => { const t = store.get(TIMES, {}); for (const [k, v] of held) if (time(v?.at ?? v) > time(t[k]?.at ?? t[k])) t[k] = v; return t; };
const remember = t => { if (store.set(TIMES, t)) return held.clear(); const now = store.get(TIMES, {}); for (const k in t) if (JSON.stringify(t[k]) !== JSON.stringify(now[k])) held.set(k, t[k]); };
const waiting = new Set(); let ready = false, busy = false, away = false, mending = false, tries = 0, sent = [];
const list = keys => {
  const t = times(), out = [];
  for (const key of new Set(keys)) {
    const c = full.get(key) || { raw: raw(key), at: t[key] }, mine = read(c.raw), base = bases.get(key); if (c.at?.base !== undefined || mine === undefined) continue;
    const join = text => { const theirs = read(text); return theirs === undefined ? c.raw : JSON.stringify(combined(key, read(base), mine, theirs, key === 'chats' && store.get('chats-gone', []))); };
    out.push({ key, raw: c.raw, at: time(c.at) || 1, full: full.has(key), base, join: bases.has(key) && join });
  }
  return out;
};
async function put() {
  if (busy || away || !waiting.size) return;
  busy = true; const now = sent = list(waiting); waiting.clear(); now.forEach(c => bases.delete(c.key)); let ok = true;
  try { await notes.copy(now); } catch { ok = false; now.forEach(c => { waiting.add(c.key); if (c.join) bases.set(c.key, c.base); }); }
  busy = false; sent = []; if (ok) { tries = 0; put(); } else if (tries < 9) setTimeout(put, 250 * 2 ** tries++);
}
/** old: what was in localStorage. text: the new value when it had no room. Then localStorage keeps the old one and its time. */
store.changed = (key, old, text) => {
  if (!own(key)) return;
  if (!bases.has(key)) bases.set(key, full.get(key)?.raw ?? store.spare.get(key)?.raw ?? old);
  const t = times(), was = full.get(key)?.at ?? store.spare.get(key)?.at ?? t[key], at = Math.max(Date.now(), time(was?.at ?? was) + 1);
  const unsure = !ready || was?.base !== undefined, now = unsure ? { at, base: was?.base !== undefined ? was.base : old } : at;
  if (text === null) { full.delete(key); t[key] = now; remember(t); } else full.set(key, { raw: text, at: now });
  if (!unsure) { waiting.add(key); put(); }
  else if (ready && !mending) { mending = true; notes.copies().then(restore).catch(() => {}).finally(() => { mending = false; }); }          // a tab without the database left this. Here it works
};
function leave() { const last = list([...sent.map(c => c.key), ...waiting]); if (last.length) notes.copy(last, true).catch(() => {}); notes.shut(); }
addEventListener('pagehide', () => { away = true; }, true);
addEventListener('pageshow', e => { if (e.persisted) { away = false; put(); } });
// Chrome calls the window listeners in the order they came, even with capture.
export function onClose(save) { addEventListener('pagehide', save, true); removeEventListener('pagehide', leave); addEventListener('pagehide', leave); }

/** Another tab may have written while we waited. Read what is here only now. */
export function restore(copies) {
  const t = times(), saved = new Map(copies.map(c => [c.key, c])), keys = Object.keys(localStorage).filter(k => k.startsWith(name)).map(k => k.slice(name.length));
  for (const key of new Set(['chats-gone', ...saved.keys(), ...keys])) {
    let c = saved.get(key), less = false;
    if (!own(key)) { if (c) notes.drop(key); continue; }
    if (full.has(key) || store.spare.has(key)) continue;
    if (key === 'chats' && c) {          // the copy of a chat can be older than its deletion
      const gone = store.get('chats-gone', []), all = read(c.raw), rest = Array.isArray(all) ? all.filter(x => !gone.includes(x?.id)) : all;
      if (rest?.length !== all?.length) { less = true; c = { ...c, raw: JSON.stringify(rest) }; }
    }
    const here = raw(key), mine = read(here), theirs = read(c?.raw), was = t[key], at = time(was?.at ?? was) || Number(mine !== undefined), there = time(c?.at);
    let text = here;
    if (was?.base !== undefined && mine !== undefined) {
      if (theirs !== undefined) text = JSON.stringify(combined(key, read(was.base), mine, theirs, key === 'chats' && store.get('chats-gone', [])));
      t[key] = Math.max(at, there) + 1;
    } else if (theirs !== undefined && (mine === undefined || there > at)) { text = c.raw; t[key] = Math.max(at, there); }
    else if (mine === undefined) continue;
    if (text !== here) try { localStorage.setItem(name + key, text); } catch { store.spare.set(key, { raw: text, at: t[key] }); t[key] = was; continue; }
    // A tab with an engine from before the copies saves without a time. What it saved is the newer one
    if (less || (c && text === here && (theirs === undefined || (at === there && here !== c.raw)))) t[key] = Math.max(at, there) + 1;
    if (!c || time(t[key]) > there) waiting.add(key);
  }
  remember(t); ready = true; put();
}
