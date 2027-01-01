#!/usr/bin/env node
// node site.mjs new <folder> --name <name> --host <cloudflare|server|static|file> --ai <off|shared|own> [--providers deepseek,gemini --model <name>]
//                                                   a new site from the template (with the small sample course)
// node site.mjs update <folder>                     newer engine for an existing site; its course, knowledge and settings stay. Also undoes changes to engine files
// node site.mjs seal                                only after improving the template itself: records the new fingerprints in template/engine.json
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const template = path.join(path.dirname(fileURLToPath(import.meta.url)), '../template');
const [action, folder, ...rest] = process.argv.slice(2), flag = name => { const i = rest.indexOf('--' + name), v = i < 0 ? '' : rest[i + 1] || ''; return v.startsWith('--') ? '' : v; };
const OWN = ['worker/knowledge.js', 'worker/settings.js'];                    // written by each site's own build
if (action === 'seal') {
  const files = (await readdir(template)).filter(f => f.endsWith('.mjs')), walk = async dir => { for (const e of await readdir(path.join(template, dir), { withFileTypes: true })) e.isDirectory() ? await walk(`${dir}/${e.name}`) : files.push(`${dir}/${e.name}`); };
  await walk('public/app'); await walk('worker'); const marks = {};
  for (const f of files.filter(f => !OWN.includes(f)).sort()) { const b = await readFile(path.join(template, f)); marks[f] = createHash('sha256').update(/\.woff2$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16); }
  await writeFile(path.join(template, 'engine.json'), JSON.stringify(marks, null, 1) + '\n'); console.log(`Sealed ${Object.keys(marks).length} engine files. Now update each site: node site.mjs update <folder>`); process.exit(0);
}
if (!['new', 'update'].includes(action) || !folder) { console.error('Use: node site.mjs new <folder> --name <name> --host <where> --ai <kind>   or   node site.mjs update <folder>'); process.exit(1); }
const to = path.resolve(folder), skip = src => !/(^|[\\/])(node_modules|\.wrangler|dist)([\\/]|$)|(^|[\\/])\.(dev\.vars|env)$/.test(path.relative(template, src));   // relative: the skill itself may lie in such a folder

if (existsSync(to) && !statSync(to).isDirectory()) { console.error(`${to} is a file, not a folder.`); process.exit(1); }
if (action === 'new') {
  if (existsSync(to) && (await readdir(to)).length) { console.error(`${to} is not empty. Choose a new folder, or use "update".`); process.exit(1); }
  // These are the user's choices, so there is no silent default
  const host = flag('host'), ai = flag('ai'), providers = [...new Set(flag('providers').split(',').map(p => p.trim().toLowerCase()).filter(Boolean))], stop = text => { console.error(text); process.exit(1); };
  if (!['cloudflare', 'server', 'static', 'file'].includes(host)) stop('Say where the site will live. Ask the user, don\'t guess:\n  --host cloudflare   Cloudflare\n  --host server       a server that runs Node.js or Docker (Render, Railway, Fly, a VPS)\n  --host static       any host for files (GitHub Pages, Netlify, Vercel, a university web space)\n  --host file         one HTML file to send around');
  if (!['off', 'shared', 'own'].includes(ai)) stop('Say if the site has an AI helper. Ask the user, don\'t guess:\n  --ai off      no AI\n  --ai shared   one API key for everyone, kept on the server and paid by its owner\n  --ai own      each student puts in their own API key');
  if (ai === 'shared' && ['static', 'file'].includes(host)) stop(`One shared key cannot be protected with --host ${host}: visitors can read everything there. Ask the user which they prefer: --ai own, --ai off, or --host cloudflare or server.`);
  if (ai !== 'off' && !providers.length) stop('Say which AI, such as --providers deepseek. Ask the user. With --ai own there can be several: --providers gemini,deepseek');
  if (ai === 'off') providers.length = 0;
  const { PRESETS } = await import('../template/worker/ai.js'), unknown = providers.filter(p => !Object.hasOwn(PRESETS, p));
  if (unknown.length) stop(`Unknown provider: ${unknown.join(', ')}. Use: ${Object.keys(PRESETS).join(', ')}. "custom" is any other API that works like OpenAI's (see DEPLOY.md).`);
  if (ai === 'shared' && providers.length > 1) stop('With one shared key there is one provider. Ask the user which. Several are for --ai own.');
  const closed = providers.filter(p => PRESETS[p].web === false).map(p => PRESETS[p].name);
  if (ai === 'own' && closed.length) stop(`${closed.join(' and ')} can't be used with --ai own: it refuses calls from a web page, and a student's key may never pass through somebody's server. Ask the user which they prefer: another AI, such as openrouter with the same models, or --ai shared.`);
  // which model: --model name for one provider, --model gemini=name,deepseek=name for several. A provider can have more than one, for students to choose from: openrouter=a/b|c/d
  const models = {}, wanted = flag('model');
  if (providers.length && !wanted) stop(`Say which model. Ask the user, don't guess, and show them real names and prices first:\n${providers.map(p => `  node ${path.relative(process.cwd(), path.join(path.dirname(fileURLToPath(import.meta.url)), 'models.mjs')) || 'models.mjs'} ${p}`).join('\n')}\nThen: --model <name>${providers.length > 1 ? `, for several AIs ${providers.map(p => p + '=<name>').join(',')}` : ''}. If the user says that you should choose: --model default${providers.some(p => !PRESETS[p].model) ? ` (not for ${providers.filter(p => !PRESETS[p].model).join(', ')}: there you name one)` : ''}`);
  for (const part of wanted === 'default' ? [] : wanted.split(',').map(s => s.trim()).filter(Boolean)) {
    const [, id, names] = part.match(/^([\w-]+)=(.+)$/) || ['', providers.length === 1 ? providers[0] : '', part];
    if (!providers.includes(id)) stop(`--model ${part}: say which AI it belongs to, such as ${providers.map(p => p + '=<name>').join(',')}`);
    const list = names.split('|').map(s => s.trim()).filter(s => s && s !== 'default'); if (list.length) models[id] = list.length > 1 ? list : list[0];
  }
  const without = providers.filter(p => !models[p] && !PRESETS[p].model); if (without.length) stop(`${without.join(', ')} ${without.length > 1 ? 'have' : 'has'} no usual model, so the user has to choose one: node models.mjs ${without[0]}`);
  const name = (flag('name') || path.basename(to)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 54).replace(/-+$/, '');            // Cloudflare allows 63 characters, and 54 when previews are on
  if (!name) stop('The name of the site becomes part of its address, so it needs letters from a to z or numbers: --name <course>-final, such as --name math-101-final');
  await mkdir(to, { recursive: true });
  await cp(template, to, { recursive: true, filter: skip });
  for (const f of ['wrangler.jsonc', 'package.json']) { const p = path.join(to, f); await writeFile(p, (await readFile(p, 'utf8')).replace('"name": "study-site"', `"name": "${name}"`)); }
  const set = path.join(to, 'settings.json'), settings = JSON.parse(await readFile(set, 'utf8')), notes = [];
  // the public list of models knows if a name exists today and if it reads photos. No connection: go on without it
  let photos = settings.photos; const known = providers.some(p => models[p]) ? await import('./models.mjs').then(m => Promise.all(providers.map(async p => [p, models[p] && await m.models(p, 6000).catch(() => null)]))) : [], sees = [];
  for (const [p, list] of known) for (const name of [models[p] || []].flat()) { const hit = list?.find(m => m.id === name); if (list?.length && !hit) notes.push(`"${name}" is not in the public list of ${PRESETS[p].name}'s models today. Check the name before you go on: node models.mjs ${p}`); sees.push([name, hit?.photos]); }
  const blind = sees.filter(([, can]) => can === false).map(([n]) => n), open = providers.some(p => PRESETS[p].vision === undefined);                 // for the others the engine knows it
  if (blind.length) { photos = 'off'; notes.push(`${blind.join(', ')} can't read photos, so students can't send any ("photos": "off" in settings.json). Tell the user, and which model of theirs could.`); }
  else if (open && sees.length && sees.every(([, can]) => can)) { photos = 'on'; notes.push('Every model you chose reads photos, so students can send some ("photos": "on" in settings.json).'); }
  if (providers.includes('custom')) notes.push('"custom" still needs its address: put "baseUrl": "https://…/v1" into settings.json. It is in the documentation of the service.');
  for (const p of providers) if (PRESETS[p].note) notes.push(`Tell the user now: ${PRESETS[p].note}`);
  await writeFile(set, JSON.stringify({ ...settings, host, ai, providers, models, photos }, null, 2) + '\n');
  console.log(`Created ${to} (name: ${name}, host: ${host}, AI: ${ai}${providers.length ? ' with ' + providers.map(p => `${p} ${[models[p] || PRESETS[p].model].flat().join(' or ')}`).join(', ') : ''}). These choices are in settings.json.\n${notes.map(n => n + '\n').join('')}Next: replace public/course/ and knowledge/, then run: node build.mjs`);
} else {
  if (!existsSync(path.join(to, 'public/course/course.js'))) { console.error(`${to} is not a study site.`); process.exit(1); }
  await cp(path.join(template, 'public/app'), path.join(to, 'public/app'), { recursive: true });
  await cp(path.join(template, 'tests'), path.join(to, 'tests'), { recursive: true });
  if (!existsSync(path.join(to, 'public/course/originals.js'))) await cp(path.join(template, 'public/course/originals.js'), path.join(to, 'public/course/originals.js'));       // new in version 5
  for (const f of ['lists.js', 'comparisons.js', 'slides.js']) if (!existsSync(path.join(to, 'public/course', f))) await cp(path.join(template, 'public/course', f), path.join(to, 'public/course', f));       // new in versions 8, 9 and 11
  for (const f of await readdir(path.join(template, 'worker'))) if (!OWN.includes('worker/' + f) || !existsSync(path.join(to, 'worker', f))) await cp(path.join(template, 'worker', f), path.join(to, 'worker', f));
  // a site from before settings.json: it was on Cloudflare with one shared key, and its AI was set in wrangler.jsonc
  if (!existsSync(path.join(to, 'settings.json'))) {
    const old = await readFile(path.join(to, 'wrangler.jsonc'), 'utf8').catch(() => ''), v = name => old.match(new RegExp(`"${name}":\\s*"([^"]*)"`))?.[1] || '', id = (v('AI_PROVIDER') || 'deepseek').toLowerCase();
    await writeFile(path.join(to, 'settings.json'), JSON.stringify({ host: 'cloudflare', ai: 'shared', providers: [id], models: v('AI_MODEL') ? { [id]: v('AI_MODEL') } : {}, baseUrl: v('AI_BASE_URL'), photos: { true: 'on', false: 'off' }[v('AI_VISION')] || 'auto', dailyLimit: Number(v('AI_DAILY_LIMIT')) || 3000 }, null, 2) + '\n');
    console.log('Made settings.json from the "vars" in wrangler.jsonc. Now delete "vars" there: they would win over settings.json.');
  }
  for (const f of [...(await readdir(template)).filter(f => f.endsWith('.mjs')), 'Dockerfile', '.dockerignore', 'engine.json', 'public/index.html', '.gitignore', '.env.example', 'DEPLOY.md']) await cp(path.join(template, f), path.join(to, f));
  if (!existsSync(path.join(to, 'public/_headers'))) await cp(path.join(template, 'public/_headers'), path.join(to, 'public/_headers'));          // the site's owner may have changed it
  else { const at = path.join(to, 'public/_headers'), was = await readFile(at, 'utf8'); if (!was.includes('/course/slides/')) await writeFile(at, was.replace(/\s*$/, '\n/course/slides/*\n  X-Robots-Tag: noindex\n')); }          // new in version 11
  const pkg = path.join(to, 'package.json'), own = JSON.parse(await readFile(pkg, 'utf8')); own.scripts = { ...own.scripts, ...JSON.parse(await readFile(path.join(template, 'package.json'), 'utf8')).scripts }; await writeFile(pkg, JSON.stringify(own, null, 2) + '\n');
  console.log(`Updated the engine in ${to}. Run: node build.mjs`);
}
