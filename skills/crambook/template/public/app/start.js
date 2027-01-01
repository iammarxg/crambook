// Bring back what the phone lost before anything reads the progress. A database that never answers must not keep the site from opening.
import course from '../course/course.js';
import { $, h } from './util.js';
import { notes } from './kept.js';
import { restore } from './copy.js';
import { enter } from './motion.js';

async function bring() {
  const line = setTimeout(() => { const p = h('p.muted', { role: 'status' }, 'Loading your progress'); $('#main').append(p); enter(p); }, 1000);
  let over = false, timer, tries = 0;
  const end = new Promise(done => { timer = setTimeout(() => { over = notes.readOnly = true; done(); }, 8000); });
  async function read() {
    while (!over) {
      let copies;
      try { copies = await Promise.race([notes.copies(), end]); } catch { if (++tries > 5) { notes.readOnly = true; return; } await new Promise(done => setTimeout(done, 200)); continue; }          // one that always says no must not cost eight seconds at each visit
      if (copies) restore(copies);
      return;
    }
  }
  try { await Promise.race([navigator.locks ? navigator.locks.request(course.id + '.copies', read) : read(), end]); }
  finally { clearTimeout(line); clearTimeout(timer); }
}

bring().catch(() => {}).then(() => import('./main.js')).catch(e => { $('#main [role=status]')?.remove(); console.error(e); dispatchEvent(new Event('error')); });
