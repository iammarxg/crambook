// The rules a machine can check: an honest change passes, and one that breaks a rule is named. Each line below was once judged wrongly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tool = path.join(path.dirname(fileURLToPath(import.meta.url)), 'standards.mjs'), APP = 'skills/crambook/template/public/app/', CSS = APP + 'style.css', HOME = APP + 'home.js', SITE = 'site/src/site.js', LOOK = 'site/src/site.css', PY = 'skills/crambook/scripts/new.py';
const RIGHT = [
  [CSS, '#fade { opacity: .5; }'], [CSS, '@media (hover: hover) {\n  .box {\n    &:hover { opacity: .9; }\n  }\n}'], [CSS, '.in { font-size: max(16px, 1rem); }'], [CSS, '.c { background: var(--sheet); box-shadow: 0 1px 2px #00000022; white-space: nowrap; }'],
  [SITE, "import { go } from '/app/util.js';"], [HOME, "const said = 'Start with topic one'; if (!said) go();"], [HOME, "const t = 'Don’t miss it';"], [PY, "'''Reads one file.'''\nimport json, sys\nfrom pathlib import Path\nimport pymupdf"]
], WRONG = [
  [CSS, '.c { background: #ff00ff; box-shadow: var(--shadow); }', 'colour'], [CSS, '.c { color: red; }', 'colour'], [CSS, '.c { font-size: 16px; }', 'letters in px'], [CSS, '.c:hover { opacity: 1; }', 'hover on a phone'], [CSS, '@media (any-pointer: fine) { .c { width: 1em; } }', 'bars on a phone'],
  [LOOK, '.c { color: #ff00ff; height: 100vh; }', 'colour'], [LOOK, '.c { height: 100vh; }', 'height on an iPhone'], [HOME, "const t = 'Don\\'t miss the sheet';", 'apostrophe'], [HOME, "const t = 'Open the cram sheet!';", 'exclamation mark'], [SITE, "import { go } from 'lodash';", 'package'],
  [PY, "'''Reads one file.'''\nimport requests", 'package'], [PY, 'import sys', 'first line'], [PY, "'''Reads one file.'''\nif True:\n\tpass", 'indent']
];
test('what is right passes, and what is wrong is named', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'rules-')); t.after(() => rm(root, { recursive: true, force: true })); const git = (...a) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'core.autocrlf=false', ...a], { cwd: root, stdio: 'ignore' });
  for (const dir of [APP, 'site/src', 'skills/crambook/scripts']) await mkdir(path.join(root, dir), { recursive: true }); for (const f of [CSS, LOOK]) await writeFile(path.join(root, f), '/* the look */\n'); for (const f of [HOME, SITE]) await writeFile(path.join(root, f), '// What it is for.\n');
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'first');
  const python = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', '1']).status === 0;
  const says = async (file, text) => { const old = file === PY ? '' : [CSS, LOOK].includes(file) ? '/* the look */\n' : '// What it is for.\n'; await writeFile(path.join(root, file), old + text + '\n'); const r = spawnSync(process.execPath, [tool, '--base', 'HEAD'], { cwd: root, encoding: 'utf8' }); if (file === PY) await rm(path.join(root, file)); else await writeFile(path.join(root, file), old); return r; };
  for (const [file, text] of RIGHT) { const r = await says(file, text); assert.equal(r.status, 0, `${text}\n${r.stdout}${r.stderr}`); }
  for (const [file, text, rule] of WRONG) { if (rule === 'package' && file === PY && !python) continue; const r = await says(file, text); assert.equal(r.status, 1, `${text}\n${r.stdout}${r.stderr}`); assert.ok(r.stdout.includes(`  ${rule}\n`), `${text}: ${rule}\n${r.stdout}`); }
  const key = 'sk-' + 'example'.repeat(5);
  await writeFile(path.join(root, HOME), `// Home\nconsole.log('${key}', '${key}');\n`);
  const r = spawnSync(process.execPath, [tool, '--base', 'HEAD', '--json', 'rules.json'], { cwd: root, encoding: 'utf8' });
  const report = await readFile(path.join(root, 'rules.json'), 'utf8');
  assert.match(r.stdout, /left over/); assert.match(r.stdout, /  key\n/);
  assert.ok(!r.stdout.includes(key) && !report.includes(key));
});
