// Reading files: a formula must keep its meaning, and a mistake in a command must not cost the pages that are there. Needs Python, and Pillow and numpy for the second one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), '../skills/crambook/scripts'), python = process.platform === 'win32' ? 'python' : 'python3', run = (...a) => spawnSync(python, a, { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
const has = code => run('-c', code).status === 0, folder = async t => { const dir = await mkdtemp(path.join(os.tmpdir(), 'read-')); t.after(() => rm(dir, { recursive: true, force: true })); return dir; };

test('brackets, bars and signs of a formula in Word stay what they are', { skip: !has('import zipfile') && 'no Python' }, async t => {
  const dir = await folder(t), m = s => `<w:p><m:oMath>${s}</m:oMath></w:p>`, r = s => `<m:r><m:t>${s}</m:t></m:r>`, d = (a, b, x) => `<m:d><m:dPr><m:begChr m:val="${a}"/><m:endChr m:val="${b}"/></m:dPr><m:e>${r(x)}</m:e></m:d>`;
  const doc = m(d('|', '|', '-3') + r('=3')) + m(d('[', ']', '0,1')) + m(`<m:d><m:e>${r('a+b')}</m:e></m:d>`) + m(`<m:f><m:fPr><m:type m:val="noBar"/></m:fPr><m:num>${r('n')}</m:num><m:den>${r('k')}</m:den></m:f>`) + m(`<m:nary><m:naryPr><m:chr m:val="⋃"/></m:naryPr><m:sub>${r('i')}</m:sub><m:sup/><m:e>${r('A')}</m:e></m:nary>`) + m(`<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${r('x')}</m:e></m:bar>`);
  await mkdir(path.join(dir, 'in')); await writeFile(path.join(dir, 'document.xml'), `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>${doc}</w:body></w:document>`);
  run('-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[2], "w").write(sys.argv[1], "word/document.xml")', path.join(dir, 'document.xml'), path.join(dir, 'in/math.docx'));
  const said = run(path.join(scripts, 'material.py'), path.join(dir, 'in'), path.join(dir, 'out')); const text = await readFile(path.join(dir, 'out/text/math.txt'), 'utf8').catch(() => said.stderr);
  for (const line of ['|-3|=3', '[0,1]', '(a+b)', 'n choose k', '⋃_i', 'overline(x)']) assert.ok(text.includes(line), `${line} in:\n${text}`);
});
test('a wrong part of a page leaves the pages from before alone', { skip: !has('import PIL, numpy') && 'no Pillow or numpy' }, async t => {
  const dir = await folder(t), at = path.join(dir, 'site/public/course/papers/sample'), picture = path.join(dir, 'page.png'); await mkdir(at, { recursive: true }); await writeFile(path.join(dir, 'site/public/course/course.js'), 'export default {}');
  run('-c', 'import sys; from PIL import Image; Image.new("RGB", (300, 400), "white").save(sys.argv[1])', picture); for (const n of ['01', '02']) await writeFile(path.join(at, n + '.webp'), 'old');
  const make = pages => run(path.join(scripts, 'papers.py'), 'make', picture, path.join(dir, 'site'), 'sample', '--pages', pages);
  for (const wrong of ['1:80-20', '1:50-50', '1:0-120', '7']) { assert.notEqual(make(wrong).status, 0, wrong); assert.deepEqual((await readdir(at)).sort(), ['01.webp', '02.webp'], wrong); }
  const fine = make('1:0-50'); assert.equal(fine.status, 0, fine.stderr); assert.deepEqual(await readdir(path.dirname(at)), ['sample']); assert.deepEqual(await readdir(at), ['01.webp']); assert.notEqual(await readFile(path.join(at, '01.webp'), 'utf8'), 'old');
});

test('even with a day left, all topics and requested photos come before handover', async () => {
  const guide = await readFile(path.join(scripts, '../SKILL.md'), 'utf8');
  const question = guide.split('\n').find(l => l.includes('How long is the exam'));
  assert.match(question, /all `must` topics first/);
  assert.doesNotMatch(question, /online before|deploy|hand over/);
  const papers = guide.split('## 5. Papers')[1].split('## 6. Check')[0];
  assert.doesNotMatch(papers, /hand over|online first/);
  assert.match(papers, /opened every page of every real paper/);
});

test('a jump past the end and a recording cut short both need real steps', { skip: !has('import sys') && 'no Python' }, () => {
  const r = run('-c', `
import sys
sys.path.insert(0, sys.argv[1])
from check_motion import judge
def glide(gap, *xs):
    frames = [{'box': dict(t=i * gap, x=x, y=0, w=10, h=10)} for i, x in enumerate(xs)]
    return judge('glide', frames, 'box', frames[0])[0]
assert not glide(16, 0, 125, 120, 115, 110, 105, 100, 100)
assert not glide(16, 0, 20, 100)
assert glide(16, 0, 20, 50, 80, 100)
for gap in (50, 83):
    assert glide(gap, 0, 50, 100, 100)
    assert not glide(gap, 0, 115, 100, 100)
`, scripts);
  assert.equal(r.status, 0, r.stderr);
});
