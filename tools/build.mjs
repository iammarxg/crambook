#!/usr/bin/env node
// node tools/build.mjs          puts together site/public (the website, with crambook.zip) and demo/ (the example site)
// Both folders are made from skills/crambook and site/src, so they are not in git.
import { cp, mkdir, rename, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, crc32 } from 'node:zlib';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), skill = at('skills/crambook'), example = path.join(skill, 'references/example');
const node = (...args) => execFileSync(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
node(path.join(skill, 'scripts/site.mjs'), 'seal');

/* ---------- the example site ---------- */
// Visitors can try its AI with their own key, so it costs nobody else anything
const demo = { host: 'cloudflare', ai: 'own', providers: ['deepseek', 'openai', 'anthropic', 'gemini'] };
if (!existsSync(at('demo/public/course/course.js'))) node(path.join(skill, 'scripts/site.mjs'), 'new', at('demo'), '--name', 'crambook-demo', '--host', demo.host, '--ai', demo.ai, '--providers', demo.providers.join(','));
else node(path.join(skill, 'scripts/site.mjs'), 'update', at('demo'));
for (const dir of ['public/course', 'knowledge']) { for (const f of await readdir(at('demo', dir))) await rm(at('demo', dir, f)); await cp(path.join(example, path.basename(dir)), at('demo', dir), { recursive: true }); }
await writeFile(at('demo/settings.json'), JSON.stringify({ ...JSON.parse(await readFile(path.join(skill, 'template/settings.json'), 'utf8')), ...demo }, null, 2) + '\n');
const conf = JSON.parse((await readFile(path.join(skill, 'template/wrangler.jsonc'), 'utf8')).replace(/^\s*\/\/.*$/gm, '')); 
await writeFile(at('demo/wrangler.jsonc'), JSON.stringify({ ...conf, name: 'crambook-demo', routes: [{ pattern: 'crambook-demo.jeddah.dev', custom_domain: true }], workers_dev: false, preview_urls: false }, null, 2) + '\n');
console.log(execFileSync(process.execPath, ['build.mjs', '--strict'], { cwd: at('demo') }).toString().trim());

/* ---------- the zip ---------- */
const skip = new Set(['node_modules', '.wrangler', '__pycache__', '.dev.vars', '.env', 'dist', '.DS_Store']), files = [];
const walk = async dir => { for (const e of (await readdir(path.join(skill, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip.has(e.name)) continue; const p = dir ? `${dir}/${e.name}` : e.name; e.isDirectory() ? await walk(p) : files.push(p); } };
await walk('');
const parts = [], index = []; let offset = 0;
for (const f of [...files, null]) {                                     // the license goes in too
  const name = Buffer.from('crambook/' + (f ?? 'LICENSE')), data = await readFile(f ? path.join(skill, f) : at('LICENSE')), packed = deflateRawSync(data, { level: 9 }), head = Buffer.alloc(26);
  head.writeUInt16LE(20, 0); head.writeUInt16LE(0x0800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(0x5a21, 8); head.writeUInt32LE(crc32(data), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 22);
  parts.push(Buffer.from('504b0304', 'hex'), head, name, packed);
  const more = Buffer.alloc(14); more.writeUInt32LE(offset, 10); index.push(Buffer.from('504b01021400', 'hex'), head, more, name); offset += 30 + name.length + packed.length;
}
const list = Buffer.concat(index), end = Buffer.alloc(22); end.write('504b0506', 0, 'hex'); end.writeUInt16LE(files.length + 1, 8); end.writeUInt16LE(files.length + 1, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(offset, 16);

/* ---------- the website ---------- */
await mkdir(at('site/public'), { recursive: true });                                                      // emptied, not deleted: wrangler dev is watching it
for (const f of await readdir(at('site/public'))) await rm(at('site/public', f), { recursive: true, force: true });
await cp(at('site/src'), at('site/public'), { recursive: true });
await cp(path.join(skill, 'template/public/app'), at('site/public/app'), { recursive: true });
await rename(at('site/public/no-ai.js'), at('site/public/app/ai.js'));                                    // no chat panel on this page
await cp(path.join(example, 'course'), at('site/public/course'), { recursive: true });
await writeFile(at('site/public/crambook.zip'), Buffer.concat([...parts, list, end]));
console.log(`Website ready in site/public. crambook.zip has ${files.length + 1} files, ${Math.round((offset + list.length) / 1024)} KB.`);
