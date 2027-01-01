// What is too large for localStorage: the writing on the real papers, photos of answers, and drawings in the notes. localStorage holds about 5 MB for everything,
// and when it is full the student's progress can't be saved any more, so nothing that can grow belongs there.
import course from '../course/course.js';

const COPY = 'copy:';
export const notes = (() => {
  let opened, db; const spare = new Map();                                             // a private window may have no storage: then it lasts until the page closes
  const once = () => opened ||= new Promise((done, fail) => { const r = indexedDB.open(course.id + '.papers', 1); r.onupgradeneeded = () => r.result.createObjectStore('pages'); r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { r.result.close(); db = opened = null; }; done(db = r.result); }; r.onerror = () => fail(r.error); }).catch(e => { opened = null; throw e; });
  // it can fail once and work a moment later. Where there is none at all, as in some private windows, nobody waits a second time
  let none = false; const open = async () => { for (let i = 0; ; i++) try { const now = await once(); none = false; return now; } catch (e) { if (none || i > 1) { none = true; throw e; } await new Promise(done => setTimeout(done, 90 * (i + 1))); } };
  const run = async (mode, work) => { const db = await open(); return new Promise((done, fail) => { const t = db.transaction('pages', mode), r = work(t.objectStore('pages')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => fail(t.error); }); };
  // Safari keeps a page that was left for the Back button, as it is. A transaction that is still open in it then blocks the next page for good
  return { kept: true, readOnly: false, shut() { db?.close(); db = opened = null; },
    async get(key) { if (this.readOnly && spare.has(key)) return spare.get(key); try { return await run('readonly', s => s.get(key)); } catch { this.kept = false; return spare.get(key); } },
    /** Reads and writes in one go, so that nothing another tab wrote in between is lost. */
    async alter(key, work) {
      if (!this.readOnly) try { const db = await open(); return await new Promise((done, fail) => { let items = []; const t = db.transaction('pages', 'readwrite'), s = t.objectStore('pages'), r = s.get(key); r.onsuccess = () => { try { items = work(r.result || []); items.length ? s.put(items, key) : s.delete(key); } catch (e) { fail(e); t.abort(); } }; t.oncomplete = () => { spare.set(key, items); done({ ok: true, items }); }; t.onerror = t.onabort = () => fail(t.error); }); }
      catch { /* full: what is there can still be read */ }
      this.kept = false; const items = work(spare.get(key) || await this.get(key) || []); spare.set(key, items); return { ok: false, items };
    },
    async set(key, items) { spare.set(key, items); if (this.readOnly) return false; try { await run('readwrite', s => (items.length ? s.put(items, key) : s.delete(key))); return true; } catch { this.kept = false; return false; } },
    /** The second copy of the progress, see copy.js: { key, raw, at }. */
    copies: () => run('readonly', s => s.getAll(IDBKeyRange.bound(COPY, COPY + '\uffff'))),
    drop: key => run('readwrite', s => s.delete(COPY + key)).catch(() => {}),
    /** Puts these into it. What is newer there, from another tab, stays. last: the page closes, so nothing may wait for an answer. */
    async copy(list, last) {
      const now = db || await open(); return new Promise((done, fail) => {
        const t = now.transaction('pages', 'readwrite'), s = t.objectStore('pages'); t.oncomplete = () => done(); t.onerror = t.onabort = () => fail(t.error);
        for (const c of list) if (last) s.put(c, COPY + c.key); else { const r = s.get(COPY + c.key); r.onsuccess = () => { try { if (!r.result || r.result.at < c.at) s.put(c, COPY + c.key); } catch (e) { fail(e); t.abort(); } }; } if (last) t.commit?.();
      });
    } };
})();
