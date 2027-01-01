// What is left out of the diff can leave a broken site with green checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const box = async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'checks-')), at = f => path.join(cwd, f);
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(at('tools'));
  for (const name of ['check', 'standards', 'bot', 'build', 'keys']) await cp(new URL(`./${name}.mjs`, import.meta.url), at(`tools/${name}.mjs`));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', ...args], { cwd, stdio: 'ignore' });
  const run = (...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  return { at, git, run, save: () => { git('add', '.'); git('commit', '-qm', 'first'); }, plan: () => JSON.parse(run('tools/check.mjs', '--base', 'HEAD', '--plan').stdout) };
};

test('a file moved out of the app still needs the browsers', async t => {
  const { at, git, save, plan } = await box(t), app = 'skills/crambook/template/public/app';
  await mkdir(at(app), { recursive: true }); await writeFile(at(app + '/home.js'), '// Home\n');
  save(); git('mv', app + '/home.js', 'old.md');
  const p = plan(); assert.equal(p.files, 2); assert.ok(p.test && p.browser.includes('use') && p.pictures);
});
test('a missing file changes the fingerprints too', async t => {
  const { at, git, run, save } = await box(t), skill = 'skills/crambook/';
  await mkdir(at(skill + 'template'), { recursive: true });
  for (const f of ['SKILL.md', 'template/engine.json', 'version.json']) await writeFile(at(skill + f), 'old');
  await writeFile(at('tools/build.mjs'), "import { writeFileSync } from 'node:fs'; writeFileSync('skills/crambook/version.json', 'new');");
  save(); git('rm', skill + 'SKILL.md');
  const r = run('tools/standards.mjs', '--base', 'HEAD'); assert.equal(r.status, 1); assert.match(r.stdout, /fingerprints/);
});
test('the checks build a changed list of releases', async t => {
  const { at, save, plan } = await box(t);
  save(); await writeFile(at('CHANGELOG.md'), '## 10\n'); assert.ok(plan().test);
});
test('the release notes and the build reject the same headings and bullets since version 10', async t => {
  const { at, run } = await box(t);
  for (const line of ['### Changes', '### Changed\n* **Important:** Read this.', '### Changed\n+ Read this.']) {
    await writeFile(at('CHANGELOG.md'), `## 10 (2027-01-01)\n${line}\n- Something else.\n`);
    for (const args of [['--notes'], []]) {
      const r = run('tools/build.mjs', ...args); assert.notEqual(r.status, 0); assert.match(r.stderr, /Error: CHANGELOG.md, version 10/);
    }
  }
  await writeFile(at('CHANGELOG.md'), '## 10 (2027-01-01)\n### Added\n- See [#2](https://example.com).\n## 9 (2026-12-25)\n- Old.\n');
  const notes = run('tools/build.mjs', '--notes');
  assert.equal(notes.status, 0, notes.stderr); assert.match(notes.stdout, /^### Added\n- See #2\.\n\n### Install or update\n/);
});
