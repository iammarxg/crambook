// What is too large for localStorage: the writing on the real papers, photos of answers, and drawings in the notes. localStorage holds about 5 MB for everything,
// and when it is full the student's progress can't be saved any more, so nothing that can grow belongs there.
import { course } from './data.js';
import { store } from './util.js';

const COPY = 'copy:';
export const notes = (() => {
  let opened, db; const spare = new Map();                                             // a private window may have no storage: then it lasts until the page closes
  const open = () => opened ||= new Promise((done, fail) => { const r = indexedDB.open(course.id + '.papers', 1); r.onupgradeneeded = () => r.result.createObjectStore('pages'); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; done(db = r.result); }; r.onerror = () => fail(r.error); });
  const run = async (mode, work) => { const db = await open(); return new Promise((done, fail) => { const t = db.transaction('pages', mode), r = work(t.objectStore('pages')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => fail(t.error); }); };
  // Safari keeps a page that was left for the Back button, as it is. A transaction that is still open in it then blocks the next page for good
  addEventListener('pagehide', () => { db?.close(); db = opened = null; });
  return { kept: true,
    async get(key) { try { return await run('readonly', s => s.get(key)); } catch { this.kept = false; return spare.get(key); } },
    /** Reads and writes in one go, so that nothing another tab wrote in between is lost. */
    async alter(key, work) {
      try { const db = await open(); return await new Promise((done, fail) => { let items = []; const t = db.transaction('pages', 'readwrite'), s = t.objectStore('pages'), r = s.get(key); r.onsuccess = () => { try { items = work(r.result || []); items.length ? s.put(items, key) : s.delete(key); } catch (e) { fail(e); t.abort(); } }; t.oncomplete = () => { spare.set(key, items); done({ ok: true, items }); }; t.onerror = t.onabort = () => fail(t.error); }); }
      catch { this.kept = false; const items = work(spare.get(key) || await run('readonly', s => s.get(key)).catch(() => null) || []);          // full: what is there can still be read
        spare.set(key, items); return { ok: false, items }; }
    },
    async set(key, items) { spare.set(key, items); try { await run('readwrite', s => (items.length ? s.put(items, key) : s.delete(key))); return true; } catch { this.kept = false; return false; } },
    /** The second copy of the progress, see below: all of it, or this list of [key, copy] put into it. */
    copies: list => (list ? run('readwrite', s => list.map(([key, copy]) => s.put(copy, COPY + key)).at(-1)) : run('readonly', s => s.getAll(IDBKeyRange.bound(COPY, COPY + '\uffff')))) };
})();

/* ---------- a second copy of the progress ----------
   Android ends the browser in the background when it needs the memory. What localStorage took is not on the disk at once: a Chrome for Android had lost everything of the last minute,
   while the database had it. So each change also goes there, with a time that only goes up, and `saved-at` in localStorage says how far that one got. Copies that are newer were lost
   there: they come back at the next start, before anything is written. Never copied: the student's AI key. */
{
  const name = `${course.id}.`, AT = 'saved-at', own = k => k !== AT && k !== 'ai-key', raw = k => localStorage.getItem(name + k), at = () => Number(raw(AT)) || 0, waiting = new Set(); let ready = false, busy = false, away = false;
  const put = async () => {
    if (!ready || busy || away || !waiting.size) return; busy = true; const keys = [...waiting]; waiting.clear();
    try { const now = Math.max(Date.now(), at() + 1); localStorage.setItem(name + AT, now); await notes.copies(keys.map(key => [key, { key, raw: raw(key), at: now }])); } catch { keys.forEach(k => waiting.add(k)); busy = false; return; }          // full, or the page closes: with the next change
    busy = false; put();
  };
  store.changed = key => { if (own(key)) { waiting.add(key); put(); } };
  addEventListener('pagehide', () => { away = true; }); addEventListener('pageshow', e => { if (e.persisted) { away = false; put(); } });
  notes.copies().then(copies => {
    const from = at(), lost = copies.filter(c => c.at > from && raw(c.key) !== c.raw), last = Math.max(0, ...copies.map(c => c.at));
    if (lost.length) {
      for (const c of [...lost, ...lost]) try { if (c.raw === null) localStorage.removeItem(name + c.key); else localStorage.setItem(name + c.key, c.raw); } catch { /* full: again when the others are in place */ }
    }
    if (last > from) try { localStorage.setItem(name + AT, last); } catch { /* full */ }          // also when only the time was lost, or the next change would look older than its copy
    if (lost.length && at() === last) return location.reload();
    const had = new Map(copies.map(c => [c.key, c.raw])); for (const k of new Set([...had.keys(), ...Object.keys(localStorage).filter(k => k.startsWith(name)).map(k => k.slice(name.length))])) if (own(k) && had.get(k) !== raw(k)) waiting.add(k);
    ready = true; put();
  }).catch(() => { /* no database here: then there is only the one copy */ });
}
