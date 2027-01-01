#!/usr/bin/env node
// Gives an idea, a fix or a new feature back to Crambook, so that other students get it too. It is off until the user says yes, and it sends nothing by itself.
//   node share.mjs                                   is it on? What was changed in this copy, and which way is open: a pull request, or a tip without any account
//   node share.mjs yes  |  node share.mjs no         what the user answered. After a no, nobody asks again
//   node share.mjs look <tip.md> [changed files …]   shows exactly what would be sent, and stops at anything private
//   node share.mjs send <tip.md> [changed files …]   sends it. Only after a yes, and after the user saw it
// <tip.md>: the first line is a title, then what it is good for, how it works and how it was tested.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TO = (process.env.CRAMBOOK_FROM || 'https://crambook.com').replace(/\/+$/, ''), REPO = 'iammarxg/crambook', MOST = 200_000;
const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), home = path.join(process.env.CRAMBOOK_HOME || os.homedir(), '.crambook.json'), [action = 'status', ...rest] = process.argv.slice(2);
const own = await readFile(path.join(skill, 'version.json'), 'utf8').then(JSON.parse).catch(() => ({ version: 0, files: {} })), choice = await readFile(home, 'utf8').then(JSON.parse).catch(() => ({}));
const mark = (f, b) => createHash('sha256').update(/\.(woff2|jpg|png|webp)$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
const stop = text => { console.error(text); process.exit(1); };

/** Nothing about the user, the course or a key may leave this computer. What only shows a folder is made neutral. */
function clean(name, text) {
  const user = os.userInfo().username, out = text.replaceAll(os.homedir(), '~').replaceAll(os.homedir().replaceAll('\\', '/'), '~').replace(/\b[A-Z]:[\\/](?:[^\s'"`<>|]+[\\/])+/g, '…/');
  const found = [[/\b(sk-[\w-]{12,}|AIza[\w-]{20,}|gh[pousr]_\w{20,}|xox[bp]-[\w-]+|Bearer\s+[\w.-]{20,})/, 'a key'], [/[\w.+-]+@(?!example\.|2x|media)[\w-]+\.[a-z]{2,}/i, 'an email address'], [/\b(student|matric\w*|university|id|no|number)\b[^\n\d]{0,25}\d{6,12}\b|\b\d{6,12}\b[^\n\d]{0,25}\b(student|matric\w*|id)\b|(رقم|الرقم)[^\n\d]{0,25}\d{6,12}/i, 'a student number'], [/[\w-]+\.workers\.dev/, 'an address with an account name']].filter(([r]) => r.test(out)).map(([, what]) => what);
  if (user.length > 3 && new RegExp(`\\b${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(out)) found.push('your user name');
  if (found.length) stop(`Not sent. ${name} contains ${found.join(' and ')}. Take it out first.`);
  return out;
}
async function parcel() {
  const [tip, ...files] = rest.filter(a => !a.startsWith('--')); if (!tip || !existsSync(tip)) stop('Write the tip into a file first: a title in the first line, then what it is good for, how it works and how it was tested. Then: node share.mjs look tip.md');
  const text = clean(tip, (await readFile(tip, 'utf8')).trim()), title = text.split('\n')[0].replace(/^#+\s*/, '').trim(); if (title.length < 8 || text.length < 80) stop('Say a little more: a title, and two or three sentences about what it is good for and how it works.');
  const changed = []; for (const f of files) {
    const full = path.resolve(f), name = path.relative(skill, full).replaceAll('\\', '/'); if (name.startsWith('..') || path.isAbsolute(name)) stop(`${f} is not a file of the skill. Only those are sent: never a course, its slides or a site.`);
    if (/(^|\/)(knowledge|course|papers)\/(?!sample)|\.env|\.dev\.vars/.test(name) && !name.startsWith('references/example/')) stop(`${name} belongs to a course. Only files of the skill itself are sent.`); if (!existsSync(full)) stop(`${f} does not exist.`); changed.push({ name, text: clean(name, await readFile(full, 'utf8')) });
  }
  // the same limits as the server (site/worker/index.js), or a part of it would be lost on the way
  if (title.length > 120) stop('The title, the first line of the tip, has more than 120 letters. Make it shorter.'); if (text.length > 20_000) stop('The text of the tip has more than 20,000 letters. Make it shorter, or open a pull request.'); if (changed.length > 20) stop('More than 20 files are too many for a tip. Send only those that matter, or open a pull request.');
  const all = { title, text, files: changed, version: own.version, licence: 'MIT', agreed: true }; if (Buffer.byteLength(JSON.stringify(all)) > MOST) stop('This is too large for a tip. Send only the files that matter, or open a pull request.'); return all;
}

if (action === 'yes' || action === 'no') {
  await mkdir(path.dirname(home), { recursive: true }); await writeFile(home, JSON.stringify({ ...choice, share: action, since: new Date().toISOString().slice(0, 10), licence: 'MIT' }, null, 1) + '\n');
  console.log(action === 'yes' ? 'Thank you. Giving something back is on. Next: write the tip, show the user what "look" prints, and wait for their yes to it. Only then send it or open the pull request.' : 'Fine. Nothing is sent, and nobody asks again. The user can change their mind any time: node share.mjs yes');
} else if (action === 'status') {
  if (!process.env.CRAMBOOK_FROM && existsSync(path.join(skill, '../../tools/build.mjs'))) { console.log('This is a copy of the project itself: change it there, and open a pull request (AGENTS.md).'); process.exit(0); }
  const changed = []; for (const f of Object.keys(own.files)) { const p = path.join(skill, f); if (existsSync(p) && mark(f, await readFile(p)) !== own.files[f]) changed.push(f); }
  const has = (cmd, args) => { try { return spawnSync(cmd, args, { encoding: 'utf8', timeout: 8000 }).status === 0; } catch { return false; } }, hub = has('git', ['--version']) && has('gh', ['auth', 'status', '--hostname', 'github.com']);
  console.log(`Giving something back: ${{ yes: 'on', no: 'off. The user said no, so don\'t ask' }[choice.share] || 'off. The user was not asked yet'}.`); if (choice.share === 'no') process.exit(0);
  console.log(changed.length ? `Changed in this copy of the skill:\n${changed.map(f => '- ' + f).join('\n')}` : 'No file of the skill was changed. An idea can be a tip too.');
  console.log(hub ? `Way: a pull request. The user is logged in to GitHub here. It appears under their name, for everyone to see.\n  gh repo fork ${REPO} --clone=true      in a new folder, then a branch. Put the change in, follow AGENTS.md there, and run "npm run check" until it passes\n  Show the user the change and the description, and only after their yes: gh pr create --repo ${REPO} --body-file <the form .github/PULL_REQUEST_TEMPLATE.md, filled in>\nNot under their name? Then send it as a tip: node share.mjs look <tip.md> <files>` : 'Way: a tip. No account is needed and nothing has to be set up.\n  node share.mjs look <tip.md> [changed files]      show the user what it prints. After their yes: the same with "send"');
} else if (action === 'look' || action === 'send') {
  if (action === 'send' && choice.share !== 'yes') stop('Not sent. Giving something back is off until the user says yes. Ask first (SKILL.md, “Giving something back”), then: node share.mjs yes');
  const it = await parcel();
  if (action === 'look') { console.log(`This is everything that would be sent to ${TO}, under the MIT licence:\n\n${it.text}\n${it.files.map(f => `\n===== ${f.name}, ${f.text.split('\n').length} lines\n${f.text}\n===== end of ${f.name}`).join('\n')}\n\nCrambook version ${it.version}. No name, no address, nothing about the course or the site.`); process.exit(0); }
  const r = await fetch(`${TO}/tip`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(it), signal: AbortSignal.timeout(20_000) }).catch(e => ({ status: 0, why: e.cause?.code || e.message })), said = await r.json?.().catch(() => null);
  if (r.status !== 200 || !said?.id) stop(`It did not arrive (${said?.error || r.why || r.status}). Try once more later, or put it here: https://github.com/${REPO}/issues/new`);
  console.log(`It arrived. Thank you. Its number is ${said.id}.`);
} else stop('Use: node share.mjs [yes | no | look <tip.md> | send <tip.md>]');
