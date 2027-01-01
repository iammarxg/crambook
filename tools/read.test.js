// Reading files: a formula must keep its meaning, and a mistake in a command must not cost the pages that are there. Needs Python, and Pillow and numpy for the second one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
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

test('only the slides that a topic names get on the site, by the number that is printed on them', { skip: !has('import PIL, pymupdf') && 'no Pillow or PyMuPDF' }, async t => {
  const dir = await folder(t), site = path.join(dir, 'site'), course = path.join(site, 'public/course'), template = path.join(scripts, '../template'); await mkdir(course, { recursive: true }); await mkdir(path.join(dir, 'decks')); await cp(path.join(template, 'slides.mjs'), path.join(site, 'slides.mjs')); await writeFile(path.join(site, 'settings.json'), '{"host":"static"}'); await writeFile(path.join(site, 'package.json'), '{"type":"module"}');
  // ten slides, with two hidden ones after the third: the fourth page prints 6. Page 7 has no number, and page 8 has only a picture. In chapter 4 the numbers begin again after the fifth
  const made = run('-c', `import sys, pymupdf
for name, more in (('Chapter 2 Hubs', 2), ('Chapter 12 Switches', 0), ('Chapter 4 Two parts', 0)):
    d = pymupdf.open()
    for i in range(1, 11):
        n = i if i < 4 else i + more; p = d.new_page(width=480, height=270); p.draw_rect(p.rect, fill=(1, 1, 1), color=(1, 1, 1)); p.draw_rect(pymupdf.Rect(0, 250, 120, 270), fill=(0, 0, 1))
        if i != 8: p.insert_text((40, 60), f'{name} thing{n}'); p.insert_text((10, 262), f'seen{chr(96 + i)}@x.org', fontsize=8, color=(1, 1, 1))
        if i != 7: p.insert_text((440, 250), str(i - 5 if more == 0 and 'Two' in name and i > 5 else n))
    d.save(sys.argv[1] + '/' + name + '.pdf')`, path.join(dir, 'decks')); assert.equal(made.status, 0, made.stderr);
  const topics = (...all) => writeFile(path.join(course, 'topics.js'), `export default ${JSON.stringify(all.map(([id, src]) => ({ id, title: 'Hubs', src })))};`), go = (...more) => run(path.join(scripts, 'slides.py'), path.join(dir, 'decks'), site, path.join(dir, 'look'), ...more);
  const there = async () => (await readdir(path.join(course, 'slides'), { recursive: true }).catch(() => [])).filter(f => /webp/.test(f)).map(f => f.replace(/\\/g, '/')).sort(), list = async () => (await import('data:text/javascript,' + encodeURIComponent(await readFile(path.join(course, 'slides.js'), 'utf8')))).default;
  await topics(['a', 'Ch 2, slides 3, 6; Final Q1'], ['b', 'Ch 2, slides 6, 9–10']); const r = go(); assert.equal(r.status, 0, r.stderr + r.stdout); assert.deepEqual(await there(), ['ch-2/03.webp', 'ch-2/06.webp', 'ch-2/09.webp', 'ch-2/10.webp']);
  const [deck] = await list(); assert.deepEqual(deck.slides.map(s => [s.n, s.topics.join(), s.words.match(/thing\d+/)?.[0] || '', s.size.join()]), [[3, 'a', 'thing3', '1600,900'], [6, 'a,b', 'thing6', '1600,900'], [9, 'b', 'thing9', '1600,900'], [10, 'b', '', '1600,900']]); assert.match(r.stdout, /no words[^]*Ch 2, slide 10/); assert.ok((await readdir(path.join(dir, 'look'))).length);
  // the words that somebody wrote stay, a part is painted over, and what is no longer named goes
  await writeFile(path.join(course, 'slides.js'), (await readFile(path.join(course, 'slides.js'), 'utf8')).replace('words: ""', 'words: "A drawing"')); assert.match((await list())[0].slides[0].words, /seenc@x.org/); await topics(['a', 'Ch 2, slides 3, 10']); const again = go('--blank', '0,900,300,1000'); assert.equal(again.status, 0, again.stderr); assert.deepEqual(await there(), ['ch-2/03.webp', 'ch-2/10.webp']); assert.equal((await list())[0].slides[1].words, 'A drawing'); assert.match((await list())[0].slides[0].words, /^Chapter 2 Hubs thing3$/, 'what is covered stands in the words');
  const colour = run('-c', 'import sys; from PIL import Image; print(Image.open(sys.argv[1]).convert("RGB").getpixel((60, 880)))', path.join(course, 'slides/ch-2/03.webp')).stdout; assert.ok(colour.match(/\d+/g).every(n => n > 240), colour); assert.equal(go('--blank', '0,0,1000,1000').status, 0); assert.equal((await list())[0].slides[0].words, '', 'all of it is covered, and the words are still there');
  // what it can't know it asks, and then nothing is changed
  for (const [src, what, ...more] of [['Ch 2, slide 4', /Ch 2, slide 4: not in Chapter 2/], ['Week 3, slide 1', /--deck "Week 3=…"/], ['Ch 1, slide 1', /--deck "Ch 1=…"/], ['Ch 2, slide 3', /no file with this name/, '--deck', 'Ch 2=Chapter 9']]) { await topics(['a', src]); const no = go(...more); assert.notEqual(no.status, 0, src); assert.match(no.stderr, what); assert.deepEqual(await there(), ['ch-2/03.webp', 'ch-2/10.webp'], src); }
  await topics(['a', 'Week 3, slide 1']); assert.equal(go('--deck', 'Week 3=Chapter 12 Switches.pdf').status, 0); assert.deepEqual(await there(), ['week-3/01.webp']);
  // one file alone is the whole course only when several chapters are wanted, and its name is not one of them
  const alone = path.join(dir, 'alone'); await mkdir(alone); await cp(path.join(dir, 'decks/Chapter 12 Switches.pdf'), path.join(alone, 'Lecture 3.pdf')); const one = () => run(path.join(scripts, 'slides.py'), alone, site, path.join(dir, 'look'));
  for (const all of [[['a', 'Ch 2, slide 1']], [['a', 'Ch 2, slide 1; Ch 3, slide 2']]]) { await topics(...all); assert.match(one().stderr, /--deck "Ch 2=…"/); } await cp(path.join(alone, 'Lecture 3.pdf'), path.join(alone, 'All slides.pdf')); await rm(path.join(alone, 'Lecture 3.pdf')); await topics(['a', 'Ch 2, slide 1; Ch 3, slide 2']); assert.equal(one().status, 0); await topics(['a', 'Ch 2, slides 5–4']); assert.match(one().stderr, /5–4/);
  // numbers that begin again: it stops, until it knows the pages of the lecture. And a page that prints another number is named
  await topics(['a', 'Ch 4, slide 4']); assert.match(go().stderr, /4 is printed on page 4 and on page 9[^]*--deck "Ch 4=Chapter 4 Two parts.pdf:<first page>-<last page>"/); assert.equal(go('--deck', 'Ch 4=Chapter 4 Two parts.pdf:6-10').status, 0); assert.match(go('--deck', 'Ch 4=Chapter 4 Two parts.pdf:0-5').stderr, /counted from 1/); assert.match(go('--deck', 'Ch 4=Chapter 4 Two parts.pdf:60-70').stderr, /has no pages 60 to 70/); assert.match((await list())[0].slides[0].words, /thing9/);
  await topics(['a', 'Ch 4, slide 9']); const other = go(); assert.equal(other.status, 0, other.stderr); assert.match(other.stdout, /Ch 4, slide 9: page 9 of the file, which prints 4/);
  // a page that is turned, a scan that takes the place of a text, two names without letters for an address, and no slide at all any more
  const special = run('-c', `import sys, pymupdf
d = pymupdf.open(); p = d.new_page(width=270, height=480); p.insert_text((40, 60), 'Turned hubs'); p.insert_text((255, 460), 'x@uni.org', fontsize=8, rotate=90); p.set_rotation(90); d.save(sys.argv[1] + '/Chapter 7.pdf')
d = pymupdf.open(); p = d.new_page(width=480, height=270); p.insert_text((40, 60), 'Hubs by y@uni.org'); d.save(sys.argv[1] + '/Chapter 8.pdf')`, path.join(dir, 'decks')); assert.equal(special.status, 0, special.stderr);
  await topics(['a', 'Ch 7, slide 1; Ch 8, slide 1']); assert.equal(go('--blank', 'Ch 7:0,900,1000,1000').status, 0); const words = (await list()).map(d => d.slides[0].words); assert.match(words[0], /Turned hubs/); assert.doesNotMatch(words[0], /uni/); assert.match(words[1], /uni/);
  run('-c', `import sys, pymupdf
d = pymupdf.open(sys.argv[1]); pic = d[0].get_pixmap(); e = pymupdf.open(); e.new_page(width=480, height=270).insert_image(pymupdf.Rect(0, 0, 480, 270), pixmap=pic); d.close(); e.save(sys.argv[1])`, path.join(dir, 'decks/Chapter 8.pdf')); assert.equal(go().status, 0); assert.equal((await list())[1].slides[0].words, '', 'the words of a page that is a picture now');
  await topics(['a', 'الأولى, slide 1; الثانية, slide 1; deck 2, slide 1']); const ids = go('--deck', 'الأولى=Chapter 7.pdf', '--deck', 'الثانية=Chapter 8.pdf', '--deck', 'deck 2=Chapter 2 Hubs.pdf'); assert.equal(ids.status, 0, ids.stderr); assert.equal(new Set((await list()).map(d => d.id)).size, 3);
  // the same number on two pages: one slide that was printed step by step, or two different ones. Then it asks
  const twice = run('-c', `import sys, pymupdf
for name, all in (('Chapter 5 Doubles', (('1', 'The title'), ('1', 'What comes today'), ('2', 'Hubs'), ('3', 'Ports'))), ('Chapter 6 Steps', (('1', 'Hubs'), ('2', 'A hub repeats'), ('2', 'A hub repeats|to every port'), ('3', 'Ports'))), ('Chapter 9 Drawings', (('1', 'Hubs'), ('2', 'A star', 1), ('2', 'A star', 2), ('3', 'A ring', 1), ('3', 'A ring', 1, 2))), ('Chapter 10 Dots', (('1', 'Hubs'), ('2', 'A dot', 1, 0), ('2', 'A dot', 1, 2), ('3', 'Ports')))):
    d = pymupdf.open()
    for n, said, *drawn in all:
        p = d.new_page(width=480, height=270); [p.draw_rect(pymupdf.Rect(100 * i, 120, 100 * i + 60, 200) if i else pymupdf.Rect(300, 60, 302, 62), fill=(.1, .4, .3)) for i in drawn]; [p.insert_text((40, 60 + 40 * i), l) for i, l in enumerate(said.split('|'))]; p.insert_text((440, 250), n)
    d.save(sys.argv[1] + '/' + name + '.pdf')`, path.join(dir, 'decks')); assert.equal(twice.status, 0, twice.stderr);
  await topics(['a', 'Ch 5, slide 1']); assert.match(go().stderr, /Ch 5, slide 1: it is there more than once, on the pages 1, 2[^]*--deck "Ch 5=/); assert.equal(go('--deck', 'Ch 5=Chapter 5 Doubles.pdf:2-4').status, 0); assert.match((await list())[0].slides[0].words, /What comes today/);
  await topics(['a', 'Ch 6, slide 2']); const step = go(); assert.equal(step.status, 0, step.stderr); assert.match((await list())[0].slides[0].words, /repeats[^]*every port/);
  // the same words with another drawing are another slide, also when only a dot is gone. With one more drawing it is the same one
  await topics(['a', 'Ch 10, slide 2']); assert.match(go().stderr, /Ch 10, slide 2: it is there more than once, on the pages 2, 3/);
  await topics(['a', 'Ch 9, slide 2']); assert.match(go().stderr, /Ch 9, slide 2: it is there more than once, on the pages 2, 3/); await topics(['a', 'Ch 9, slide 3']); const ring = go(); assert.equal(ring.status, 0, ring.stderr);
  await topics(['a', 'Final Q1']); assert.match(go().stderr, /are deleted/); assert.deepEqual(await there(), []); assert.deepEqual(await list(), []); assert.deepEqual((await readdir(site)).filter(f => /new/.test(f)), []);
});
test('the number of a slide is the printed one, also with a bullet before it, and a number in the text stays', { skip: !has('import sys') && 'no Python' }, () => {
  const r = run('-c', `import sys, json; sys.path.insert(0, sys.argv[1]); import material as m
print(json.dumps([[n for n, _ in m.numbers([(1, ['A', '• 11']), (2, ['B', '• 12']), (3, ['C']), (4, ['D', '• 14'])])], m.tidy([(1, ['Sample values', '1', 'is the first value'])])[0][1], m.tidy([(1, ['Example values', '• 1', 'Explanation', '1'])])[0][1], [x[1] for x in m.tidy([(1, ['A', '• 11']), (2, ['B', '• 12'])])], m.numbers([(1, ['A', '1']), (2, ['B', '2']), (3, ['C', '1']), (4, ['D', '2'])]), [n for n, _ in m.numbers([(1, ['Title']), (2, ['Outline']), (3, ['C', '1']), (4, ['D', '2']), (5, ['E', '3']), (6, ['F', '4'])])], [n for n, _ in m.numbers([(1, ['A', '11', '[notes] said aloud']), (2, ['B', '12', '[notes] 7'])])], m.tidy([(1, ['A', '11', '[notes] said aloud']), (2, ['B', '12'])])[0][1]]))`, scripts);
  assert.deepEqual(JSON.parse(r.stdout || `"${r.stderr}"`), [[11, 12, 13, 14], ['Sample values', '1', 'is the first value'], ['Example values', '• 1', 'Explanation'], [['A'], ['B']], [[1, true], [2, true], [3, false], [4, false]], [0, 0, 1, 2, 3, 4], [11, 12], ['A', '[notes] said aloud']]);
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
