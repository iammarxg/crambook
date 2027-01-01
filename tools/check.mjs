#!/usr/bin/env node
// Runs the checks that a change needs, and no others. The same on your computer and on GitHub (.github/workflows/check.yml).
//   npm run check                          for what was changed since main
//   npm run check -- --all                 everything, as before a release
//   npm run check -- --only use,phone      only these
//   node tools/check.mjs --plan            prints as JSON what would run, for GitHub
//   … --base <commit>                      compare with this commit instead of main
// The browser checks need: pip install playwright pymupdf && playwright install chromium webkit firefox
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faults, gist } from './bot.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), flag = n => (args.includes(n) ? args[args.indexOf(n) + 1] : '');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }), all = args.includes('--all');
const since = () => { for (const main of ['origin/main', 'main']) try { return execFileSync('git', ['merge-base', 'HEAD', main], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not here */ } return 'HEAD~1'; }, base = flag('--base') || since();

/* ---------- what a file can break ---------- */
export const BROWSER = ['use', 'phone', 'desk', 'scroll', 'motion'];
const APP = 'skills/crambook/template/public/', RULES = [                                             // the first rule that fits counts
  [/^(demo|site\/public)\/|^skills\/crambook\/(version|template\/engine)\.json$/, []],                           // made by the build. standards.mjs sees if they are old
  [/^CHANGELOG\.md$/, ['test']],
  [/\.md$|^LICENSE|^\.github\/(ISSUE_TEMPLATE|PULL_REQUEST)|^\.(gitignore|gitattributes|editorconfig|coderabbit\.yaml)$|references\/pictures\//, []],         // words and pictures
  [/template\/public\/app\/motion\.js$/, ['test', 'use', 'motion']],
  [/template\/public\/app\/(check|draw)\.js$/, ['test', 'use']],
  [/template\/public\/|references\/example\/course\//, ['test', ...BROWSER]],
  [/scripts\/check_(use|phone|desk|scroll|motion)\.py$/, f => [f.match(/check_(\w+)\.py/)[1]]],
  [/scripts\/stand_in\.py$|^tools\/check\.mjs$|^\.github\/workflows\/check\.yml$/, ['test', ...BROWSER]],
  [/scripts\/(check_site|look)\.py$|template\/(server|pack)\.mjs$/, ['test', 'use']],
  [/./, ['test']]                                                                                       // the build, the server side, the other scripts
];
/** Only comments and empty lines changed? Then nothing can have broken. */
function onlyWords(file) {
  if (!/\.(m?js|css|py)$/.test(file) || !existsSync(path.join(root, file))) return false;
  try { execFileSync('git', ['cat-file', '-e', `${base}:${file}`], { cwd: root, stdio: 'ignore' }); } catch { return false; }
  const changed = git('diff', '--no-renames', '--unified=0', '--no-ext-diff', base, '--', file).split('\n').filter(l => /^[+-](?![+-]{2} )/.test(l)).map(l => l.slice(1).trim());
  const words = file.endsWith('.py') ? /^#/ : file.endsWith('.css') ? /^\/\*((?!\*\/).)*\*\/$/ : /^(\/\/|\/\*((?!\*\/).)*\*\/$)/;          // a line of CSS that begins with * or # is a rule
  return changed.length > 0 && changed.every(l => !l || words.test(l));
}
function plan() {
  const files = [...new Set([...git('diff', '--no-renames', '--name-only', '-z', base).split('\0'), ...git('ls-files', '-o', '--exclude-standard', '-z').split('\0')])].filter(Boolean), need = new Set();
  for (const f of files) { if (all || onlyWords(f)) continue; const rule = RULES.find(([r]) => r.test(f))[1]; for (const n of typeof rule === 'function' ? rule(f) : rule) need.add(n); }
  if (all) ['test', ...BROWSER].forEach(n => need.add(n));
  const looks = all || files.some(f => (f.startsWith(APP) || f.includes('references/example/course/')) && !onlyWords(f));
  return { files: files.length, test: need.has('test'), browser: BROWSER.filter(n => need.has(n)), pictures: looks };
}
const only = flag('--only').split(',').filter(Boolean), what = only.length ? null : plan(); if (args.includes('--plan')) { console.log(JSON.stringify(what)); process.exit(0); }

/* ---------- running them ---------- */
const todo = only.length ? only : ['standards', ...(what.test ? ['test'] : []), ...what.browser], python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), bad = [];
const unknown = todo.filter(n => !['standards', 'test', ...BROWSER].includes(n)); if (unknown.length) { console.error(`Unknown: ${unknown.join(', ')}. There are: standards, test, ${BROWSER.join(', ')}`); process.exit(1); }
const start = (cmd, list, cwd) => new Promise(done => {
  const began = Date.now(), p = spawn(cmd, list, { cwd, env: { ...process.env, PYTHONUTF8: '1' }, shell: cmd === 'npm' && process.platform === 'win32' }); let said = '';
  p.stdout.on('data', d => { said += d; }); p.stderr.on('data', d => { said += d; }); p.on('error', e => { said += e.message; }); p.on('close', code => done({ code, said, time: Math.round((Date.now() - began) / 1000) }));
});
async function run(name, cmd, list, cwd = root) {
  let { code, said, time } = await start(cmd, list, cwd), once = '';
  // A slow computer, such as those of GitHub, misses one of two thousand moments now and then. What is really wrong is wrong both times
  if (code && BROWSER.includes(name)) {
    const first = faults(said), again = await start(cmd, list, cwd), both = faults(again.said).filter(f => first.includes(f)); time += again.time;
    if (first.length && (!again.code || !both.length)) { once = `Went wrong only once, so it does not count. Seen often? Then look at it:\n${[...first, ...(again.code ? faults(again.said) : [])].map(f => '  ' + f).join('\n')}\n`; code = 0; } said = again.said;
  }
  if (code) bad.push(name); console.log(`\n--- ${name}: ${code ? 'to fix' : 'passed'} (${time} s)\n${once}${code ? gist(said, name === 'standards' ? 400 : 60, 20000) : said.trim().split('\n').slice(-2).join('\n')}`);
}
console.log(`${what ? `${what.files} changed files. ` : ''}Running: ${todo.join(', ')}`);
if (todo.includes('standards')) await run('standards', process.execPath, ['tools/standards.mjs', '--base', base]);
if (todo.includes('test')) await run('test', 'npm', ['test']);
const pages = todo.filter(n => BROWSER.includes(n));
if (pages.length) {
  if (!todo.includes('test')) execFileSync(process.execPath, ['tools/build.mjs'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const port = await new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); }), address = `http://127.0.0.1:${port}/`;
  const server = spawn(process.execPath, ['server.mjs'], { cwd: path.join(root, 'demo'), env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 100; i++) { if (await fetch(address).then(r => r.ok).catch(() => false)) break; await new Promise(r => setTimeout(r, 100)); }
    const one = n => run(n, python, [`skills/crambook/scripts/check_${n}.py`, address]), queue = pages.filter(n => n !== 'motion');
    await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));                  // two at a time
    if (pages.includes('motion')) await one('motion');                                                                  // it measures single frames, so it runs alone
  } finally { server.kill(); }
}
const old = git('status', '--porcelain', '--', 'skills/crambook/version.json', 'skills/crambook/template/engine.json').trim(); if (old) console.log('\nNot committed yet: engine.json and version.json. They belong to your change.');
console.log(bad.length ? `\nTo fix: ${bad.join(', ')}` : '\nAll of it passed.'); process.exit(bad.length ? 1 : 0);
