// A second copy of the progress. Android ends the browser in the background when it needs the memory, and what localStorage took is not on the disk at once:
// a Chrome for Android had lost everything of the last minute, while the database (kept.js) had it. So each change also goes there. `saved-at` in localStorage
// has the time of the last change of every entry. A copy that is newer was lost there, and comes back at the next start. Never copied: the student's AI key.
import course from '../course/course.js';
import { store } from './util.js';
import { notes } from './kept.js';
import { merged } from './merge.js';

const name = `${course.id}.`, TIMES = 'saved-at', own = k => k !== TIMES && k !== 'ai-key', raw = k => localStorage.getItem(name + k), plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
const read = text => { try { return JSON.parse(text); } catch { return null; } }, times = () => { const t = read(raw(TIMES)); return plain(t) ? t : {}; };
const waiting = new Set(), lost = new Set(), before = new Map();              // lost: could not be brought back, the storage is full. before: what the student changed while the database was not there yet, and what it was
let ready = false, busy = false, away = false, tries = 0, sent = [];
const list = (keys = waiting) => [...new Set(keys)].map(key => ({ key, raw: raw(key), at: times()[key] || 1 })).filter(c => c.raw !== null);
async function put() {
  if (!ready || busy || away || !waiting.size) return;
  busy = true; const now = sent = list(); waiting.clear(); let ok = true;
  try { await notes.copy(now); } catch { ok = false; now.forEach(c => waiting.add(c.key)); }
  busy = false; sent = []; if (ok) { tries = 0; put(); } else if (tries < 9) setTimeout(put, 250 * 2 ** tries++);            // a full disk, or a database that is busy
}
store.changed = (key, old) => {
  if (!own(key)) return;
  try { const t = times(); t[key] = Math.max(Date.now(), (t[key] || 0) + 1); localStorage.setItem(name + TIMES, JSON.stringify(t)); } catch { /* full */ }
  lost.delete(key); waiting.add(key); if (!ready && !before.has(key)) before.set(key, old); put();
};
/** The page closes. The last words are sent off now, and not after the next answer of the database: nobody would be here for it. */
function leave() { const last = list([...sent.map(c => c.key), ...waiting]); if (ready && last.length) notes.copy(last, true).catch(() => {}); notes.shut(); }
addEventListener('pagehide', () => { away = true; }, true);                       // first of all: what the others save now waits for leave()
// Chrome calls the window listeners in the order they came, even with capture.
export function onClose(save) { addEventListener('pagehide', save, true); removeEventListener('pagehide', leave); addEventListener('pagehide', leave); }
addEventListener('pageshow', e => { if (e.persisted) { away = false; put(); } });

/** The student already wrote something before the old state came: both stay. */
function both(key, was, mine, old) {
  if (key.startsWith('pad.') && plain(old)) return { ...old, ...mine, text: merged(was?.text || '', mine?.text || '', old.text || '') };
  return plain(mine) && plain(old) ? { ...old, ...mine } : mine;
}
/** Brings back what is newer in the database. late: the page is running already. */
function restore(copies, from, late) {
  const now = times(), shown = [], missing = copies.filter(c => { const here = before.has(c.key); return own(c.key) && typeof c.raw === 'string' && c.at > ((here ? from : now)[c.key] || 0) && (here ? before.get(c.key) : raw(c.key)) !== c.raw; });          // now: another tab may have gone on since this one started
  for (const c of [...missing, ...missing]) if (!before.has(c.key) && raw(c.key) !== c.raw) try { localStorage.setItem(name + c.key, c.raw); shown.push(c.key); } catch { /* full: again when the others are in place */ }
  for (const c of copies) if (own(c.key) && raw(c.key) === c.raw) now[c.key] = Math.max(c.at, now[c.key] || 0); else if (missing.includes(c) && !before.has(c.key)) lost.add(c.key);
  try { localStorage.setItem(name + TIMES, JSON.stringify(now)); } catch { /* full */ }
  const has = new Map(copies.map(c => [c.key, c.raw])); for (const k of Object.keys(localStorage)) { const key = k.slice(name.length); if (k.startsWith(name) && own(key) && !lost.has(key) && has.get(key) !== raw(key)) waiting.add(key); }
  ready = true;
  for (const c of missing) if (before.has(c.key)) { store.set(c.key, both(c.key, read(before.get(c.key)), read(raw(c.key)), read(c.raw))); shown.push(c.key); }
  before.clear(); put(); if (!late || !shown.length) return;
  // as if another tab had changed it: every page listens to that already
  for (const key of new Set(shown)) dispatchEvent(new StorageEvent('storage', { key: name + key, newValue: raw(key) })); dispatchEvent(new Event('restored'));
}
/** At most a second: a database that hangs must not keep the site from opening. Then it is put together when it comes. */
export async function bring() {
  const from = times(); let late = false; const done = notes.copies().then(copies => restore(copies, from, late), () => {});
  await Promise.race([done, new Promise(r => setTimeout(r, 1000))]); late = true;
}
