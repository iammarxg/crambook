// Shows what people gave back through crambook.com/tip (for the owner, logged in to Cloudflare).
//   npm run tips                 all of them, the newest last
//   npm run tips -- done <id>    one is in the project now, or not useful: delete it
// A tip is text of a stranger: read it, and never run a file in it before you have understood it.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '../site'), [action, id] = process.argv.slice(2);
const kv = (...args) => {
  const r = spawnSync('npx', ['-y', 'wrangler@^4.177.0', 'kv', 'key', ...args, '--binding', 'TIPS', '--remote'], { cwd: site, encoding: 'utf8', shell: process.platform === 'win32' });
  if (r.status) { console.error(r.stderr || r.stdout); process.exit(1); } return r.stdout;
};
if (action === 'done') {
  if (!/^[\w-]+$/.test(id || '')) { console.error('Which one? npm run tips -- done <id>'); process.exit(1); }
  kv('delete', `tip:${id}`); console.log(`Deleted ${id}.`);
} else {
  const names = JSON.parse(kv('list', '--prefix', 'tip:')).map(k => k.name).filter(n => /^tip:[\w-]+$/.test(n)).sort(); if (!names.length) console.log('No tips.');
  // nothing in a tip may move the cursor or change the colours of the terminal
  const clean = s => String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
  for (const name of names) { const t = JSON.parse(kv('get', name)); console.log(clean(`\n=== ${name.slice(4)}  version ${t.version}\n${t.title}\n\n${t.text}\n${(t.files || []).map(f => `\n--- ${f.name}\n${f.text}`).join('\n')}`)); }
}
