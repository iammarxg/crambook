#!/usr/bin/env node
// Does a change look like the rest of Crambook? Checks the rules of AGENTS.md that a machine can check.
//   node tools/standards.mjs                     what was changed since the last commit on main, committed or not
//   node tools/standards.mjs --base <commit>     what was changed since that commit
//   node tools/standards.mjs --json <file>       also writes the result down, for the bot of a pull request
// Only new and changed lines are looked at. "fix" has to be fixed, "look" is worth a second look.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { hide } from './keys.mjs';

const args = process.argv.slice(2), flag = n => (args.includes(n) ? args[args.indexOf(n) + 1] : ''), git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const root = git('rev-parse', '--show-toplevel').trim(); process.chdir(root);
const since = () => { for (const main of ['origin/main', 'main']) try { return execFileSync('git', ['merge-base', 'HEAD', main], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not here */ } return 'HEAD~1'; }, base = flag('--base') || since();
const APP = 'skills/crambook/template/public/app/', STYLES = [APP + 'style.css', 'site/src/site.css'], found = [];
const say = level => (rule, file, line, text, how) => found.push({ level, rule, file: hide(file), line, text: hide(text).trim().slice(0, 160), how: hide(how) }), fix = say('fix'), look = say('look');

/* ---------- the changed lines: { file: [[number, text], …] } ---------- */
const added = new Map(), isNew = new Set(), untracked = git('ls-files', '-o', '--exclude-standard', '-z').split('\0').filter(Boolean); let file = '', at = 0;
for (const l of git('diff', '--no-renames', '--unified=0', '--no-color', '--no-ext-diff', base).split('\n')) {
  if (l.startsWith('+++ ')) { file = l.slice(4).replace(/^b\//, ''); if (file !== '/dev/null') added.set(file, []); } else if (l.startsWith('new file')) isNew.add('next');
  else if (l.startsWith('@@')) { at = Number(l.match(/\+(\d+)/)[1]); if (isNew.delete('next')) isNew.add(file); } else if (l.startsWith('+') && file !== '/dev/null') added.get(file)?.push([at++, l.slice(1)]);
}
const TEXT = /\.(m?js|css|html|md|py|json|jsonc|ya?ml|txt|ps1)$/;
for (const f of untracked) { isNew.add(f); added.set(f, TEXT.test(f) ? readFileSync(f, 'utf8').split('\n').map((t, i) => [i + 1, t]) : []); }
// A removed file has no new lines, but its fingerprint has to go too.
const files = [...new Set([...git('diff', '--no-renames', '--name-only', '-z', base).split('\0').filter(Boolean), ...untracked])];
const lines = f => added.get(f) || [], changed = files.filter(f => existsSync(f)), each = (test, work) => { for (const f of changed) if (test(f)) for (const [n, t] of lines(f)) work(f, n, t); };
const bare = t => t.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/ .*$/, '');                                  // without comments

/* ---------- colours, sizes and movement: references/design.md, motion.md and phones.md ---------- */
const NAMED = /\b(red|blue|green|yellow|orange|purple|pink|brown|gr[ae]y|navy|teal|silver|gold|cyan|aqua|magenta|lime|maroon|olive|crimson|indigo|violet|tomato|coral|salmon|khaki|beige|ivory|lavender|turquoise)\b/gi;
for (const CSS of STYLES) if (lines(CSS).length) {
  const all = readFileSync(CSS, 'utf8').split('\n'), place = []; let deep = 0, free = 0;                       // free: how deep a block for printing or for high contrast began. Colours are written out there
  for (const t of all) { const b = t.replace(/\/\*.*?\*\//g, ''); if (!free && /@media[^{]*(print|forced-colors)/.test(b)) free = deep + 1; deep += (b.match(/{/g) || []).length - (b.match(/}/g) || []).length; place.push(!!free); if (free && deep < free) free = 0; }
  for (const [n, raw] of lines(CSS)) {
    const t = bare(raw), rules = t.replace(/--[\w-]+:\s*[^;]+;?/g, '').replace(/mask(-image)?:[^;]+/g, '');
    const values = [...rules.replace(/var\([^)]*\)/g, '').matchAll(/(?:^|[{;])\s*([a-z-]+):\s*([^;{}]+)(?=[;}]|$)/g)].filter(([, k]) => !/shadow$|^backdrop|^font|^animation|^grid|^content$/.test(k)).map(m => m[2]).join(' ; ');          // not the selectors: #fade is no colour
    if (!place[n - 1]) for (const c of [...values.match(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\([^)]*\)/gi) || [], ...values.match(NAMED) || []]) if (!/^(#fff|#000)$/i.test(c)) fix('colour', CSS, n, raw, `"${c}" is written out. Use a variable from the top of style.css, so that it also works in dark mode. Which one is for what: references/design.md, "Colours"`);
    if (/@media[^{]*\d(\.\d+)?px/.test(t)) fix('steps in width', CSS, n, raw, 'Widths in @media are in em, so larger letters get the layout for a narrower screen: 73.75em, 62.5em, 47.5em (design.md, "Sizes")');
    if (/any-pointer/.test(t)) fix('bars on a phone', CSS, n, raw, 'Ask for (pointer: fine). A phone with a pen has a fine pointer too (phones.md, "Scroll bars")');
    if (!place[n - 1] && /\dvh\b/.test(rules)) fix('height on an iPhone', CSS, n, raw, 'Use svh or dvh. On an iPhone 100vh is taller than what can be seen (phones.md)');
    if (/:hover/.test(t) && !/hover: hover/.test(t) && !/scrollbar/.test(t)) { let k = n - 1, inside = false, level = 0; while (--k >= 0 && n - k < 40) { level += (all[k].match(/}/g) || []).length - (all[k].match(/{/g) || []).length; if (level < 0) { inside = /hover: hover/.test(all[k]); if (inside) break; level = 0; } } if (!inside) fix('hover on a phone', CSS, n, raw, 'Put :hover inside @media (hover: hover). On a phone it stays on after a tap and looks like a chosen answer (phones.md)'); }
    for (const [, v, u] of rules.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) if ((u === 'px' ? v / 16 : +v) < .8125) fix('small letters', CSS, n, raw, 'Nothing is under .8125rem (design.md, "Type")'); else if (u === 'px') fix('letters in px', CSS, n, raw, 'Sizes of letters are in rem, so they grow with the letters the student chose. In a field: max(16px, 1rem), or an iPhone zooms in when it is tapped');
    if (/font-family:(?!\s*(var|inherit))/.test(rules)) fix('font', CSS, n, raw, 'The fonts are var(--font) and var(--mono)');
    if (/(linear|radial|conic)-gradient/.test(rules)) fix('gradient', CSS, n, raw, 'No gradients (design.md, "Never")');
    if (/transition:\s*all\b/.test(rules)) fix('transition', CSS, n, raw, 'Name what moves. "all" also moves what should not (motion.md)');
    if (/cubic-bezier\(/.test(rules)) fix('curve', CSS, n, raw, 'There are three curves: var(--ease), var(--follow) and var(--turn) (design.md, "Motion")');
  }
}

for (const CSS of STYLES) if (lines(CSS).length) { const count = s => (s.match(/!important/g) || []).length; let old = ''; try { old = git('show', `${base}:${CSS}`); } catch { /* new */ } const more = count(readFileSync(CSS, 'utf8')) - count(old); if (more > 0) look('!important', CSS, lines(CSS)[0][0], `${more} more than before`, 'Is there no simpler rule? It makes the next change harder'); }

/* ---------- code ---------- */
const isApp = f => f.startsWith(APP) && f.endsWith('.js'), isCode = f => /\.m?js$/.test(f);
each(isApp, (f, n, raw) => {
  const t = bare(raw);
  if (/\b(localStorage|sessionStorage)\.(get|set|remove)Item/.test(t) && !/\/(util|ai|main|copy)\.js$/.test(f)) fix('saving', f, n, raw, 'Use store from util.js, which survives a private window, a full storage and damaged entries. What can grow large belongs into kept.js');
  if (/\bindexedDB\b/.test(t) && !f.endsWith('kept.js')) fix('saving', f, n, raw, 'The database is in kept.js');
  if (/(^|[^.\w])(alert|confirm|prompt)\(/.test(t)) fix('window of the browser', f, n, raw, 'Use confirmBox(), dialog() or toast() from ui.js');
  if (/\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(t) && !f.endsWith('util.js')) fix('HTML from text', f, n, raw, 'Build elements with h() from util.js. Text from the AI or a student never becomes HTML');
  if (/\beval\(|new Function\(/.test(t)) fix('eval', f, n, raw, 'Never run text as code');
  if (/console\.(log|debug|info)/.test(t)) fix('left over', f, n, raw, 'Take it out before the pull request');
  if (/\binnerWidth\b/.test(t) && !/(left|right|- 8|\/ 2)/.test(t)) look('width', f, n, raw, 'For the layout ask roomy() or matchMedia with em. innerWidth is wrong when the letters are larger');
  if (/\.(animate)\(/.test(t) && !/\/(motion|practice|desk)\.js$/.test(f)) look('movement', f, n, raw, 'Is there no helper for it in motion.js? They all respect "less motion"');
  for (const m of t.matchAll(/(["`])((?:(?!\1)[^\\]|\\.)*?[a-z]'(?:s|t|re|ll|ve|d)\b(?:(?!\1)[^\\]|\\.)*)\1/g)) if (/ /.test(m[2])) fix('apostrophe', f, n, raw, 'Texts that a student reads have the curly one: don’t');
  if (/'(?:[^'\\]|\\.)*?[a-z]\\'(?:s|t|re|ll|ve|d)\b/.test(t)) fix('apostrophe', f, n, raw, 'Texts that a student reads have the curly one: don’t. It also needs no backslash');
  for (const m of t.matchAll(/(["'`])((?:(?!\1)[^\\]|\\.)*)\1/g)) if (/ /.test(m[2]) && /[a-z]!(?= [A-Za-z]|$)/.test(m[2])) fix('exclamation mark', f, n, raw, 'Texts on the site have none. A full stop is friendlier');
});
each(f => isCode(f), (f, n, raw) => {
  const t = bare(raw);
  if (/^\t/.test(raw)) fix('indent', f, n, raw, 'Two spaces, no tabs');
  if (/^\s*import .* from "/.test(raw)) fix('quotes', f, n, raw, "Single quotes: from './util.js'");
  if (/^\s*(import|export \{).* from '[^']+'\s*$/.test(raw)) fix('semicolon', f, n, raw, 'Statements end with a semicolon');
  const from = t.match(/^\s*import .*?from\s+['"]([^'"]+)['"]/)?.[1] || t.match(/\bimport\(['"]([^'"]+)['"]\)/)?.[1]; if (from && !/^(\.|node:|\/?app\/)/.test(from) && !/\/pack\.mjs$/.test(f)) fix('package', f, n, raw, `"${from}" is a package. Crambook has none, so that a site never has to be installed or repaired. Write the few lines that are needed`);
  if (/^\s*var /.test(t) && !f.endsWith('.html')) fix('var', f, n, raw, 'const, or let when it changes');
  if (raw.length > 420 && isNew.has(f)) look('long line', f, n, raw, 'Lines may be long here, but this one is hard to review');
});
/* ---------- Python: what is part of it, and the few packages that are named at the top of a script ---------- */
const isPy = f => f.endsWith('.py'); if (changed.some(isPy)) {
  const ask = cmd => { try { return execFileSync(cmd, ['-c', 'import sys; print(*sys.stdlib_module_names)'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).trim().split(/\s+/); } catch { return null; } };
  const own = ask(process.platform === 'win32' ? 'python' : 'python3'), may = new Set([...(own || []), 'playwright', 'pymupdf', 'PIL', 'numpy', 'stand_in']);          // no Python here: then only the rest is checked
  each(isPy, (f, n, raw) => {
    if (/^\t/.test(raw)) fix('indent', f, n, raw, 'Four spaces, no tabs');
    const names = raw.match(/^\s*from (\w+)/)?.[1] ?? raw.match(/^\s*import ([\w., ]+)/)?.[1]?.split(',').map(s => s.trim().split(/[ .]/)[0]); if (own) for (const p of [names || []].flat()) if (p && !may.has(p) && !existsSync(path.join(path.dirname(f), p + '.py'))) fix('package', f, n, raw, `"${p}" is not part of Python. The scripts only use playwright, pymupdf, Pillow and numpy, so that a student never has to install more`);
  });
}
for (const f of changed.filter(f => isApp(f) || (isNew.has(f) && /\.(mjs|py)$/.test(f)))) if (!/^(#!.*\r?\n)?\s*(\/\/|\/\*|#|"""|''')/.test(readFileSync(f, 'utf8'))) fix('first line', f, 1, '', 'Every file begins with a comment that says in one or two sentences what it is for');
each(f => TEXT.test(f) && !/^VERSION-10\.md$|standards\.mjs$|quality\.mjs$|tests\//.test(f), (f, n, raw) => {
  if (/—/.test(raw) && !/[‐‑–]—|—\]|\[[^\]]*—/.test(raw)) fix('em dash', f, n, raw, 'Use a full stop, a comma, a colon or brackets');
  if (!f.endsWith('.test.js') && /\p{Extended_Pictographic}/u.test(raw.replace(/[©®™↔↕↩↪▶◀✓✔✏]/g, ''))) fix('emoji', f, n, raw, 'No emoji. Icons are drawn lines: icon() in util.js');
  if (/[\w-]+\.workers\.dev/.test(raw) && !/\*\.workers\.dev|`/.test(raw)) fix('private', f, n, raw, 'This address shows the name of an account');
  if (hide(raw) !== raw) fix('key', f, n, 'a key', 'Delete this key at the provider now. What was pushed once can be read by everyone, also after it is deleted here');
  if (/https?:\/\/[^\s'")]*\b(cdn|googleapis\.com\/css|unpkg|jsdelivr|google-analytics|googletagmanager|plausible|hotjar)/.test(raw) && f.startsWith('skills/crambook/template/public')) fix('from elsewhere', f, n, raw, 'A site loads nothing from other servers: no CDN, no fonts from elsewhere, nothing that counts visitors');
});

/* ---------- the pull request as a whole ---------- */
for (const f of changed.filter(f => /(^|\/)package\.json$/.test(f))) { const p = JSON.parse(readFileSync(f, 'utf8')); for (const k of ['dependencies', 'devDependencies']) if (Object.keys(p[k] || {}).length) fix('package', f, 1, k, 'Crambook has no packages. Write the few lines that are needed'); }
for (const f of changed) { if (/^(demo|site\/public|node_modules)\/|(^|\/)(\.env|\.dev\.vars)$/.test(f)) fix('does not belong here', f, 1, '', 'This is made by the build or is private. Take it out of the pull request'); else if (statSync(f).size > 600_000 && !/pictures\//.test(f)) look('large file', f, 1, `${Math.round(statSync(f).size / 1000)} kB`, 'Everybody who installs the skill downloads this'); }
if (!process.env.CRAMBOOK_RELEASE) for (const [n, t] of lines('CHANGELOG.md')) if (/^## \d/.test(t)) fix('version', 'CHANGELOG.md', n, t, 'The number of a version is given at a release, because several changes go into one. Write what is new in the description of your pull request, in one plain sentence');
const app = changed.filter(f => f.startsWith(APP) && lines(f).length > 14), checks = changed.filter(f => /scripts\/check_\w+\.py$|\/tests\//.test(f));
if (app.length && !checks.length) look('no check', app[0], 1, app.map(f => path.basename(f)).join(', '), 'Which check would notice if this broke? Something new in the site gets a few lines in scripts/check_use.py, and in check_motion.py when it moves');
if (changed.some(f => f.startsWith(APP) && isNew.has(f)) && !changed.includes('skills/crambook/references/design.md')) look('not in the guide', 'skills/crambook/references/design.md', 1, '', 'There is a new part of the interface. Two lines about it in design.md help the next person');

const MARKS = ['skills/crambook/template/engine.json', 'skills/crambook/version.json'];
if (files.some(f => f.startsWith('skills/crambook/') || f === 'CHANGELOG.md') && existsSync('tools/build.mjs')) {
  const now = () => MARKS.map(f => existsSync(f) && readFileSync(f, 'utf8').replace(/\r/g, '')), was = now(); let ran = true; try { execFileSync(process.execPath, ['tools/build.mjs'], { stdio: 'ignore' }); } catch { ran = false; }          // the build says itself what is wrong with it
  if (ran && now().some((t, i) => t !== was[i])) fix('fingerprints', MARKS[1], 1, '', 'They were old: every file of the skill has one. "npm run build" makes them new. Commit engine.json and version.json with your change');
}

/* ---------- what came out ---------- */
const bad = found.filter(f => f.level === 'fix'), soft = found.filter(f => f.level === 'look'), shown = f => `  ${f.file}:${f.line}  ${f.rule}\n      ${f.text ? f.text + '\n      ' : ''}${f.how}`;
if (flag('--json')) writeFileSync(flag('--json'), JSON.stringify({ files: files.length, found: found.slice(0, 200) }, null, 1));
if (bad.length) console.log(`To fix (${bad.length}):\n${bad.map(shown).join('\n')}`); if (soft.length) console.log(`Worth a second look (${soft.length}):\n${soft.map(shown).join('\n')}`);
console.log(bad.length ? `\n${bad.length} to fix in ${files.length} changed files. The rules are in AGENTS.md.` : `${files.length} changed files keep the rules of AGENTS.md.`); process.exit(bad.length ? 1 : 0);
