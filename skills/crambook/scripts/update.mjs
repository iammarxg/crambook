#!/usr/bin/env node
// node update.mjs             is there a newer version of this skill? Reads one small file from the website, and sends nothing about the user or the course
// node update.mjs install     puts the newest version in this folder. Only after the user said yes
//      ... --overwrite        also replaces files that were changed in this copy. Only after the user said yes to that too
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const from = (process.env.CRAMBOOK_FROM || 'https://crambook.com').replace(/\/+$/, ''), me = fileURLToPath(import.meta.url), skill = path.join(path.dirname(me), '..'), at = f => path.join(skill, f);
const [action = 'check', ...rest] = process.argv.slice(2), command = `node "${me}" install`;
// the same fingerprint as in tools/build.mjs, which writes version.json. Line ends don't count
const mark = (f, b) => createHash('sha256').update(/\.(woff2|jpg|png|webp)$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
const get = async f => { const r = await fetch(`${from}/${f}`, { cache: 'no-store', signal: AbortSignal.timeout(f.endsWith('.zip') ? 60000 : 8000) }); if (!r.ok) throw Object.assign(new Error(`${f}: ${r.status}`), { status: r.status }); return Buffer.from(await r.arrayBuffer()); };

const unzip = zip => {                                                        // our own zip, so there is no comment after the list at its end
  const out = new Map(); let p = zip.readUInt32LE(zip.length - 6);
  for (let n = zip.readUInt16LE(zip.length - 12); n > 0; n--) {
    const name = zip.toString('utf8', p + 46, p + 46 + zip.readUInt16LE(p + 28)), head = zip.readUInt32LE(p + 42), start = head + 30 + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28);
    out.set(name.replace(/^crambook\//, ''), inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(p + 20))));
    p += 46 + zip.readUInt16LE(p + 28) + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return out;
};

// Files somebody changed in this copy, among those the new version replaces or removes. A missing file is no change, and neither is one that is already new
const changed = async (own, next) => {
  const list = [];
  for (const f of new Set([...Object.keys(own.files), ...Object.keys(next.files)])) {
    const m = existsSync(at(f)) && mark(f, await readFile(at(f)));
    if (m && m !== own.files[f] && m !== next.files[f]) list.push(f);
  }
  return list.sort();
};

const run = async () => {
  if (!['check', 'install'].includes(action)) { console.error('Use: node update.mjs   or   node update.mjs install'); return 1; }
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  let own = null; try { own = JSON.parse(await readFile(at('version.json'), 'utf8')); } catch { /* not there, or damaged */ }
  if (!plain(own) || !plain(own.files) || !Number.isInteger(own.version)) own = { version: 0, files: {} };
  let next, answer;
  try {
    answer = await get('version.json'); next = JSON.parse(answer.toString('utf8'));
    if (!Number.isInteger(next.version) || !plain(next.files) || !Object.keys(next.files).length || !Array.isArray(next.changes) || !next.changes.every(c => plain(c) && Number.isInteger(c.version) && Array.isArray(c.news))) throw new Error('version.json is not what was expected');
  } catch (e) {
    console.log(`Could not see if there is a newer version (${e.cause?.code || e.message}). This copy is version ${own.version}.\n${answer || e.status ? '' : 'If your commands run without internet access, ask once for access and run this again. Otherwise: '}Go on with this version.`);
    return action === 'install' ? 1 : 0;
  }
  if (next.version <= own.version) { console.log(`Crambook ${own.version} is the newest version. Go on.`); return 0; }
  if (existsSync(at('../../.git')) && existsSync(at('../../tools/build.mjs'))) { console.log(`Version ${next.version} is out. This copy is version ${own.version} and belongs to a git folder, so update it there with "git pull".`); return 0; }

  const mine = await changed(own, next);
  if (action === 'check') {
    const all = next.changes.filter(c => c.version > own.version).flatMap(c => c.news), first = line => String(line).startsWith('Important:');
    const news = [...all.filter(first), ...all.filter(line => !first(line))], more = news.length - 10;
    console.log(`A newer version of Crambook is out: version ${next.version}, from ${next.date}. This copy is version ${own.version}.\n\nWhat is new:\n${news.slice(0, 10).map(n => '- ' + n).join('\n')}${more > 0 ? `\n- and ${more} more` : ''}\n`);
    if (mine.length) console.log(`These files were changed in this copy, and an update replaces them:\n${mine.map(f => '- ' + f).join('\n')}\n`);
    console.log(`Tell the user what is new in a sentence or two${mine.length ? ', name the changed files,' : ''} and ask: update now, or go on with this version? Wait for the answer.\nYes: ${command}\nNo: go on with this version, and don't ask again in this session.`);
    return 0;
  }

  if (mine.length && !rest.includes('--overwrite')) {
    console.error(`Nothing was updated. These files were changed in this copy, and the update would replace them:\n${mine.map(f => '- ' + f).join('\n')}\nAsk the user. If they want to keep their changes, copy these files to another folder first. Then run: ${command} --overwrite`);
    return 1;
  }
  // Everything is downloaded and compared before the first file is written
  let files;
  try { files = unzip(await get('crambook.zip')); } catch (e) { console.error(`The download failed (${e.cause?.code || e.message}). Nothing was changed. Try once more, or go on with version ${own.version}.`); return 1; }
  const names = Object.keys(next.files), outside = f => { const r = path.relative(skill, at(f)); return !r || r.startsWith('..') || path.isAbsolute(r); };
  const wrong = names.filter(f => outside(f) || !files.has(f) || mark(f, files.get(f)) !== next.files[f]);
  if (wrong.length || !files.has('version.json')) { console.error(`The download is not complete (${wrong[0] || 'version.json'}). Nothing was changed. Try again in a minute, or go on with version ${own.version}.`); return 1; }
  try {
    // the old ones go first: Windows and macOS don't tell deploy.md from DEPLOY.md, so a file that only changed its capitals would be written and then deleted
    for (const f of Object.keys(own.files)) if (!Object.hasOwn(next.files, f) && !outside(f)) await rm(at(f), { force: true });
    for (const f of names) { await mkdir(path.dirname(at(f)), { recursive: true }); await writeFile(at(f), files.get(f)); }
    await writeFile(at('version.json'), files.get('version.json'));                // last: after an interruption the next check offers the update again
  } catch (e) { console.error(`The update stopped halfway: ${e.message}\nIf you are not allowed to write in ${path.resolve(skill)}, ask the user for permission and run it again: ${command}`); return 1; }
  console.log(`Crambook is now version ${next.version}. Read ${at('SKILL.md')} again from the start, because its steps may have changed.`);
  if (names.some(f => f.startsWith('template/') && next.files[f] !== own.files[f])) console.log(`Sites that were made before keep working. The new engine reaches a site only with: node "${at('scripts/site.mjs')}" update <site folder>. Ask the user before you do that.`);
  return 0;
};
process.exitCode = await run();
