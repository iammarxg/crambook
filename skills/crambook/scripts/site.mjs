#!/usr/bin/env node
// node site.mjs new <folder> --name <name> --host <cloudflare|server|static|file> --ai <off|shared|own> [--providers deepseek,gemini]
//                                                   a new site from the template (with the small sample course)
// node site.mjs update <folder>                     newer engine for an existing site; its course, knowledge and settings stay. Also undoes changes to engine files
// node site.mjs seal                                only after improving the template itself: records the new fingerprints in template/engine.json
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const template = path.join(path.dirname(fileURLToPath(import.meta.url)), '../template');
const [action, folder, ...rest] = process.argv.slice(2), flag = name => { const i = rest.indexOf('--' + name); return i < 0 ? '' : rest[i + 1] || ''; };
const OWN = ['worker/knowledge.js', 'worker/settings.js'];                    // written by each site's own build
if (action === 'seal') {
  const files = ['build.mjs', 'quality.mjs', 'pack.mjs', 'server.mjs'], walk = async dir => { for (const e of await readdir(path.join(template, dir), { withFileTypes: true })) e.isDirectory() ? await walk(`${dir}/${e.name}`) : files.push(`${dir}/${e.name}`); };
  await walk('public/app'); await walk('worker'); const marks = {};
  for (const f of files.filter(f => !OWN.includes(f)).sort()) { const b = await readFile(path.join(template, f)); marks[f] = createHash('sha256').update(/\.woff2$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16); }
  await writeFile(path.join(template, 'engine.json'), JSON.stringify(marks, null, 1) + '\n'); console.log(`Sealed ${Object.keys(marks).length} engine files. Now update each site: node site.mjs update <folder>`); process.exit(0);
}
if (!['new', 'update'].includes(action) || !folder) { console.error('Use: node site.mjs new <folder> --name <name> --host <where> --ai <kind>   or   node site.mjs update <folder>'); process.exit(1); }
const to = path.resolve(folder), skip = src => !/(^|[\\/])(node_modules|\.wrangler|dist)([\\/]|$)|(^|[\\/])\.(dev\.vars|env)$/.test(path.relative(template, src));   // relative: the skill itself may lie in such a folder

if (action === 'new') {
  if (existsSync(to) && (await readdir(to)).length) { console.error(`${to} is not empty. Choose a new folder, or use "update".`); process.exit(1); }
  // These are the user's choices, so there is no silent default
  const host = flag('host'), ai = flag('ai'), providers = flag('providers').split(',').map(p => p.trim()).filter(Boolean), stop = text => { console.error(text); process.exit(1); };
  if (!['cloudflare', 'server', 'static', 'file'].includes(host)) stop('Say where the site will live. Ask the user, don\'t guess:\n  --host cloudflare   Cloudflare\n  --host server       a server that runs Node.js or Docker (Render, Railway, Fly, a VPS)\n  --host static       any host for files (GitHub Pages, Netlify, Vercel, a university web space)\n  --host file         one HTML file to send around');
  if (!['off', 'shared', 'own'].includes(ai)) stop('Say if the site has an AI helper. Ask the user, don\'t guess:\n  --ai off      no AI\n  --ai shared   one API key for everyone, kept on the server and paid by its owner\n  --ai own      each student puts in their own API key');
  if (ai === 'shared' && ['static', 'file'].includes(host)) stop(`One shared key cannot be protected with --host ${host}: visitors can read everything there. Ask the user which they prefer: --ai own, --ai off, or --host cloudflare or server.`);
  if (ai !== 'off' && !providers.length) stop('Say which AI, such as --providers deepseek. Ask the user. With --ai own there can be several: --providers gemini,deepseek');
  if (ai === 'off') providers.length = 0;
  const { PRESETS } = await import(new URL('../template/worker/ai.js', import.meta.url)), unknown = providers.filter(p => !Object.hasOwn(PRESETS, p));
  if (unknown.length) stop(`Unknown provider: ${unknown.join(', ')}. Use: ${Object.keys(PRESETS).join(', ')}. "custom" is any other API that works like OpenAI's (see DEPLOY.md).`);
  if (ai === 'shared' && providers.length > 1) stop('With one shared key there is one provider. Ask the user which. Several are for --ai own.');
  const name = (flag('name') || path.basename(to)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  await mkdir(to, { recursive: true });
  await cp(template, to, { recursive: true, filter: skip });
  for (const f of ['wrangler.jsonc', 'package.json']) { const p = path.join(to, f); await writeFile(p, (await readFile(p, 'utf8')).replace('"name": "study-site"', `"name": "${name}"`)); }
  const set = path.join(to, 'settings.json'), settings = JSON.parse(await readFile(set, 'utf8')); await writeFile(set, JSON.stringify({ ...settings, host, ai, providers }, null, 2) + '\n');
  console.log(`Created ${to} (name: ${name}, host: ${host}, AI: ${ai}${providers.length ? ' with ' + providers.join(', ') : ''}). These choices are in settings.json.\nNext: replace public/course/ and knowledge/, then run: node build.mjs`);
} else {
  if (!existsSync(path.join(to, 'public/course/course.js'))) { console.error(`${to} is not a study site.`); process.exit(1); }
  await cp(path.join(template, 'public/app'), path.join(to, 'public/app'), { recursive: true });
  await cp(path.join(template, 'tests'), path.join(to, 'tests'), { recursive: true });
  if (!existsSync(path.join(to, 'public/course/originals.js'))) await cp(path.join(template, 'public/course/originals.js'), path.join(to, 'public/course/originals.js'));       // new in version 5
  for (const f of ['lists.js', 'comparisons.js']) if (!existsSync(path.join(to, 'public/course', f))) await cp(path.join(template, 'public/course', f), path.join(to, 'public/course', f));       // new in versions 8 and 9
  for (const f of await readdir(path.join(template, 'worker'))) if (!OWN.includes('worker/' + f) || !existsSync(path.join(to, 'worker', f))) await cp(path.join(template, 'worker', f), path.join(to, 'worker', f));
  // a site from before settings.json: it was on Cloudflare with one shared key, and its AI was set in wrangler.jsonc
  if (!existsSync(path.join(to, 'settings.json'))) {
    const old = await readFile(path.join(to, 'wrangler.jsonc'), 'utf8').catch(() => ''), v = name => old.match(new RegExp(`"${name}":\\s*"([^"]*)"`))?.[1] || '', id = (v('AI_PROVIDER') || 'deepseek').toLowerCase();
    await writeFile(path.join(to, 'settings.json'), JSON.stringify({ host: 'cloudflare', ai: 'shared', providers: [id], models: v('AI_MODEL') ? { [id]: v('AI_MODEL') } : {}, baseUrl: v('AI_BASE_URL'), photos: { true: 'on', false: 'off' }[v('AI_VISION')] || 'auto', dailyLimit: Number(v('AI_DAILY_LIMIT')) || 3000 }, null, 2) + '\n');
    console.log('Made settings.json from the "vars" in wrangler.jsonc. Now delete "vars" there: they would win over settings.json.');
  }
  for (const f of ['build.mjs', 'quality.mjs', 'pack.mjs', 'server.mjs', 'Dockerfile', '.dockerignore', 'engine.json', 'public/index.html', '.gitignore', '.env.example', 'DEPLOY.md']) await cp(path.join(template, f), path.join(to, f));
  if (!existsSync(path.join(to, 'public/_headers'))) await cp(path.join(template, 'public/_headers'), path.join(to, 'public/_headers'));          // the site's owner may have changed it
  const pkg = path.join(to, 'package.json'), own = JSON.parse(await readFile(pkg, 'utf8')); own.scripts = { ...own.scripts, ...JSON.parse(await readFile(path.join(template, 'package.json'), 'utf8')).scripts }; await writeFile(pkg, JSON.stringify(own, null, 2) + '\n');
  console.log(`Updated the engine in ${to}. Run: node build.mjs`);
}
