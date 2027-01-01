#!/usr/bin/env node
// node tools/build.mjs          puts together site/public (the website, with crambook.zip) and demo/ (the example site)
// Both folders are made from skills/crambook and site/src, so they are not in git.
// node tools/build.mjs --notes     prints the newest part of CHANGELOG.md, and how to install it, for the release on GitHub (.github/workflows/release.yml)
// node tools/build.mjs --release   the same before a deploy. Stops when the skill is not the one that is online but has the same version number
import { cp, mkdir, rename, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync, crc32 } from 'node:zlib';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), skill = at('skills/crambook'), example = path.join(skill, 'references/example');
const node = (...args) => execFileSync(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

// CHANGELOG.md has the number and what is new. version.json in the skill also has a fingerprint of every file, so that scripts/update.mjs can see what was changed in a copy
const changes = (await readFile(at('CHANGELOG.md'), 'utf8')).split(/^## /m).slice(1).map(part => { const [, version, date] = part.match(/^(\d+) \((\d{4}-\d\d-\d\d)\)/) || []; return { version: Number(version), date, news: news(part), part }; });
// what an agent tells the user: plain text, without links and bold words. What matters most, such as a new licence, comes first, because only ten lines are shown
function news(part) { const all = [...part.matchAll(/^- (.+)$/gm)].map(m => m[1]), first = l => l.startsWith('**Important:**'); return [...all.filter(first), ...all.filter(l => !first(l))].map(l => l.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '')); }
// since version 10 the lines stand under the same few headings, in this order
const KINDS = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
for (const c of changes.filter(c => c.version > 9)) {
  if (/^[ \t]*[*+]/m.test(c.part)) throw new Error('CHANGELOG.md, version ' + c.version + ': each line starts with "- ".');
  const heads = [...c.part.matchAll(/^### (.+)$/gm)].map(m => m[1].trim()), loose = c.part.split(/^### /m)[0].match(/^- /m); if (loose || !heads.length || heads.some((h, i) => KINDS.indexOf(h) <= (i ? KINDS.indexOf(heads[i - 1]) : -1))) throw new Error(`CHANGELOG.md, version ${c.version}: each line stands under ${KINDS.map(k => '### ' + k).join(', ')}, in this order.`);
}
if (!changes.length || changes.some((c, i) => !c.version || !c.news.length || (i && c.version !== changes[i - 1].version - 1))) throw new Error('CHANGELOG.md: each version needs "## <number> (<date>)" and lines that start with "- ", newest first, with no number left out.');
const INSTALL = '\n\n### Install or update\n\nPaste this into your agent: `Install the skill from https://crambook.com/install.txt`\n\nOr download `crambook.zip` below, the whole skill, and unpack it into the skills folder of your agent: `~/.claude/skills` for Claude Code, `~/.agents/skills` for Codex, Antigravity, Copilot and OpenCode.';
if (process.argv.includes('--notes')) { console.log(changes[0].part.split('\n').slice(1).join('\n').replace(/\[(@[\w-]+|#\d+)\]\([^)]+\)/g, '$1').trim() + INSTALL); process.exit(0); }          // for the release on GitHub, where @name and #1 become links by themselves

node(path.join(skill, 'scripts/site.mjs'), 'seal');

/* ---------- the example site ---------- */
// Visitors can try its AI with their own key, so it costs nobody else anything
const demo = { host: 'cloudflare', ai: 'own', providers: ['deepseek', 'openai', 'anthropic', 'gemini'] };
if (!existsSync(at('demo/public/course/course.js'))) node(path.join(skill, 'scripts/site.mjs'), 'new', at('demo'), '--name', 'crambook-demo', '--host', demo.host, '--ai', demo.ai, '--providers', demo.providers.join(','), '--model', 'default');
else node(path.join(skill, 'scripts/site.mjs'), 'update', at('demo'));
for (const dir of ['public/course', 'knowledge']) { for (const f of await readdir(at('demo', dir))) await rm(at('demo', dir, f), { recursive: true }); await cp(path.join(example, path.basename(dir)), at('demo', dir), { recursive: true }); }
await writeFile(at('demo/settings.json'), JSON.stringify({ ...JSON.parse(await readFile(path.join(skill, 'template/settings.json'), 'utf8')), ...demo }, null, 2) + '\n');
const conf = JSON.parse((await readFile(path.join(skill, 'template/wrangler.jsonc'), 'utf8')).replace(/^\s*\/\/.*$/gm, '')); 
await writeFile(at('demo/wrangler.jsonc'), JSON.stringify({ ...conf, name: 'crambook-demo', routes: [{ pattern: 'demo.crambook.com', custom_domain: true }], workers_dev: false, preview_urls: false }, null, 2) + '\n');
console.log(execFileSync(process.execPath, ['build.mjs', '--strict'], { cwd: at('demo') }).toString().trim());

/* ---------- the files of the skill ---------- */
const skip = new Set(['node_modules', '.wrangler', '__pycache__', '.dev.vars', '.env', 'dist', '.DS_Store']), files = [];
const walk = async dir => { for (const e of (await readdir(path.join(skill, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip.has(e.name)) continue; const p = dir ? `${dir}/${e.name}` : e.name; e.isDirectory() ? await walk(p) : files.push(p); } };
await walk('');

/* ---------- the version ---------- */
const { version, date } = changes[0], marks = {}, OURS = ['LICENSE', 'LICENSE-CONTRIBUTIONS'], source = f => (OURS.includes(f) ? at(f) : path.join(skill, f));
if (files.includes('version.json')) files.splice(files.indexOf('version.json'), 1);
files.push(...OURS);
for (const f of files) { const b = await readFile(source(f)); marks[f] = createHash('sha256').update(/\.(woff2|jpg|png|webp)$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16); }
await writeFile(path.join(skill, 'version.json'), JSON.stringify({ version, files: marks }, null, 1) + '\n');
files.push('version.json');
if (process.argv.includes('--release')) {
  let r, live = null; for (const host of ['crambook.com', 'crambook.jeddah.dev']) { r = await fetch(`https://${host}/version.json`, { cache: 'no-store' }).catch(e => ({ status: e.cause?.code || e.message })); if (r.ok) { live = await r.json(); break; } }            // also after a 404: for some seconds after a deploy, parts of Cloudflare don't have the file yet
  const other = live && [...new Set([...Object.keys(marks), ...Object.keys(live.files || {})])].filter(f => marks[f] !== live.files?.[f]);
  const stop = !live ? `The website answered ${r.status}, so the version online is not known. Try again in a minute.` : live.version > version ? `Version ${live.version} is online, and this is version ${version}. Pull first.` : live.version === version && other.length ? `The skill changed since version ${version} went online (${other.slice(0, 5).join(', ')}${other.length > 5 ? ' …' : ''}). Add "## ${version + 1} (<date>)" to CHANGELOG.md: without a new number nobody gets the change.` : '';
  if (stop) { console.error('Not released. ' + stop); process.exit(1); }
}

/* ---------- the zip ---------- */
const parts = [], index = []; let offset = 0;
for (const f of files) {
  const name = Buffer.from('crambook/' + f), data = await readFile(source(f)), packed = deflateRawSync(data, { level: 9 }), head = Buffer.alloc(26);
  head.writeUInt16LE(20, 0); head.writeUInt16LE(0x0800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(0x5a21, 8); head.writeUInt32LE(crc32(data), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 22);
  parts.push(Buffer.from('504b0304', 'hex'), head, name, packed);
  const more = Buffer.alloc(14); more.writeUInt32LE(offset, 10); index.push(Buffer.from('504b01021400', 'hex'), head, more, name); offset += 30 + name.length + packed.length;
}
const list = Buffer.concat(index), end = Buffer.alloc(22); end.write('504b0506', 0, 'hex'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(offset, 16);

/* ---------- the website ---------- */
await mkdir(at('site/public'), { recursive: true });                                                      // emptied, not deleted: wrangler dev is watching it
for (const f of await readdir(at('site/public'))) await rm(at('site/public', f), { recursive: true, force: true });
await cp(at('site/src'), at('site/public'), { recursive: true });
await cp(path.join(skill, 'template/public/app'), at('site/public/app'), { recursive: true });
await rename(at('site/public/no-ai.js'), at('site/public/app/ai.js'));                                    // no chat panel on this page
await cp(path.join(example, 'course'), at('site/public/course'), { recursive: true, filter: f => path.basename(f) !== 'papers' });          // the real paper is only on the example site
await writeFile(at('site/public/crambook.zip'), Buffer.concat([...parts, list, end]));
await writeFile(at('site/public/version.json'), JSON.stringify({ version, date, changes: changes.map(({ part, ...c }) => c), files: marks }) + '\n');   // what scripts/update.mjs asks for
console.log(`Website ready in site/public. crambook.zip is version ${version} and has ${files.length} files, ${Math.round((offset + list.length) / 1024)} KB.`);
