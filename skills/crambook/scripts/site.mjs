#!/usr/bin/env node
// node site.mjs new <folder> [--name worker-name]   a new site from the template (with the small sample course)
// node site.mjs update <folder>                     newer engine for an existing site; its course, knowledge and settings stay. Also undoes changes to engine files
// node site.mjs seal                                only after improving the template itself: records the new fingerprints in template/engine.json
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const template = path.join(path.dirname(fileURLToPath(import.meta.url)), '../template');
const [action, folder, flag, given] = process.argv.slice(2);
if (action === 'seal') {
  const files = ['build.mjs', 'quality.mjs'], walk = async dir => { for (const e of await readdir(path.join(template, dir), { withFileTypes: true })) e.isDirectory() ? await walk(`${dir}/${e.name}`) : files.push(`${dir}/${e.name}`); };
  await walk('public/app'); await walk('worker'); const marks = {};
  for (const f of files.filter(f => f !== 'worker/knowledge.js').sort()) { const b = await readFile(path.join(template, f)); marks[f] = createHash('sha256').update(/\.woff2$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16); }
  await writeFile(path.join(template, 'engine.json'), JSON.stringify(marks, null, 1) + '\n'); console.log(`Sealed ${Object.keys(marks).length} engine files. Now update each site: node site.mjs update <folder>`); process.exit(0);
}
if (!['new', 'update'].includes(action) || !folder) { console.error('Use: node site.mjs new <folder> [--name worker-name]   or   node site.mjs update <folder>'); process.exit(1); }
const to = path.resolve(folder), skip = src => !/[\\/](node_modules|\.wrangler)([\\/]|$)|[\\/]\.dev\.vars$/.test(src);

if (action === 'new') {
  if (existsSync(to) && (await readdir(to)).length) { console.error(`${to} is not empty. Choose a new folder, or use "update".`); process.exit(1); }
  const name = (flag === '--name' && given ? given : path.basename(to)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  await mkdir(to, { recursive: true });
  await cp(template, to, { recursive: true, filter: skip });
  for (const f of ['wrangler.jsonc', 'package.json']) { const p = path.join(to, f); await writeFile(p, (await readFile(p, 'utf8')).replace('"name": "study-site"', `"name": "${name}"`)); }
  console.log(`Created ${to} (Worker name: ${name}).\nNext: replace public/course/ and knowledge/, then run: node build.mjs`);
} else {
  if (!existsSync(path.join(to, 'public/course/course.js'))) { console.error(`${to} is not a study site.`); process.exit(1); }
  await cp(path.join(template, 'public/app'), path.join(to, 'public/app'), { recursive: true });
  await cp(path.join(template, 'tests'), path.join(to, 'tests'), { recursive: true });
  for (const f of ['ai.js', 'chat.js', 'index.js', 'limits.js', 'prompts.js', 'room.js']) await cp(path.join(template, 'worker', f), path.join(to, 'worker', f));
  for (const f of ['build.mjs', 'quality.mjs', 'engine.json', 'public/index.html', '.gitignore', '.dev.vars.example', 'DEPLOY.md']) await cp(path.join(template, f), path.join(to, f));
  const pkg = path.join(to, 'package.json'), own = JSON.parse(await readFile(pkg, 'utf8')); own.scripts = { ...own.scripts, test: JSON.parse(await readFile(path.join(template, 'package.json'), 'utf8')).scripts.test }; await writeFile(pkg, JSON.stringify(own, null, 2) + '\n');
  console.log(`Updated the engine in ${to}. Run: node build.mjs`);
}
