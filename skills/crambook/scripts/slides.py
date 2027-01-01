"""Puts the real slides beside the topics they belong to: a picture of each slide for the site, and its words for the search and for people who can't see it.

    pip install pymupdf pillow
    python slides.py "<folder with the slides>" <site folder> <scratch>/slides-look [--deck "Ch 2=Final slides.pdf"] [--blank "0,940,300,1000"] [--skip]

Which slides: those that the topics name in `src`, such as "Ch 2, slides 4–5, 19". No other slide gets on the site. It writes public/course/slides.js and public/course/slides/, and
<scratch>/slides-look/01.jpg and so on: the slides under the title of their topic. Open all of them: only they show that it is the right slide. Run it again after every change of a `src`.

Reads .pdf everywhere. A .pptx or .ppt becomes a picture with PowerPoint on Windows, or with LibreOffice on Windows, a Mac or Linux. With neither of them: save the slides as PDF
(File, Save as or Export, PDF in PowerPoint and Keynote; File, Download, PDF in Google Slides) and put it beside the file, with the same name. It is then used instead.
The number of a slide is the one that is printed on it. Without printed numbers it is its place in the file.

--deck      which file a name in `src` means, when the script can't tell. Once for each name. It never guesses: it stops and says what it needs
--blank     paints a part of every slide over, in the colour around it, such as a name in the footer: left, top, right, bottom in thousandths. For one file only: "Ch 2:0,940,300,1000"
--skip      goes on without the slides that can't be found or are hidden
--wide      how many pixels wide. Without it 1600, and 1100 when the site is one HTML file, because there every picture is in that file
Nothing about the author or the program is kept in the pictures.
"""
import json, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

try:
    import pymupdf
    from PIL import Image, ImageDraw, ImageFont
except ImportError: sys.exit('First: pip install pymupdf pillow')
import material
sys.stdout.reconfigure(encoding='utf-8')
SAME = {'chapter': 'ch', 'chap': 'ch', 'lecture': 'lec', 'lect': 'lec', 'module': 'mod', 'week': 'wk', 'unit': 'unit', 'part': 'part', 'الفصل': 'ch', 'المحاضرة': 'lec', 'محاضرة': 'lec', 'الوحدة': 'unit'}

def tokens(name):
    """"Ch05 Crypto8e" is ch, 5, crypto, 8, e. Chapter and Ch are the same word."""
    return [int(x) if x.isdigit() else SAME.get(x, x) for x in re.findall(r'\d+|[^\W\d_]+', name.lower())]
def named(deck, file):
    """Does this file have every word of the name, and each number right behind its word? "Module 1" is not Module_10 and not "Module 2, part 1"."""
    want, have = tokens(deck), tokens(file); pairs = {(a, b) for a, b in zip(have, have[1:])}
    return bool(want) and all((want[i - 1], w) in pairs if isinstance(w, int) and i and isinstance(want[i - 1], str) else w in have for i, w in enumerate(want))
def other(deck, file):
    """Does the name of the file say that it is another chapter?"""
    want, have = tokens(deck), tokens(file); return any(a == c and isinstance(a, str) and isinstance(b, int) and isinstance(d, int) and b != d for a, b in zip(want, want[1:]) for c, d in zip(have, have[1:]))

def office():
    """LibreOffice, where it usually is."""
    return next((p for p in (shutil.which('soffice'), shutil.which('libreoffice'), '/Applications/LibreOffice.app/Contents/MacOS/soffice', r'C:\Program Files\LibreOffice\program\soffice.exe', r'C:\Program Files (x86)\LibreOffice\program\soffice.exe') if p and Path(p).exists()), None)

def read(path, wide, temp):
    """Every slide of a file, in order: ([lines of text], a function that draws it, [its paragraphs, each a list of lines, from the top down])."""
    def drawn(doc): return [lambda page=page: (lambda pic: Image.frombytes('RGB', (pic.width, pic.height), pic.samples))(page.get_pixmap(matrix=pymupdf.Matrix(wide / page.rect.width, wide / page.rect.width), alpha=False)) for page in doc]
    def text(doc): return [page.get_text().strip().split('\n') for page in doc]
    def parts(doc): return [[b[4].strip().split('\n') for b in page.get_text('blocks', sort=True) if b[6] == 0] for page in doc]                        # a PDF may have the title last
    alone = lambda lines: [[l] for l in lines]
    def opened(file):
        try: doc = pymupdf.open(file)
        except Exception as e: raise RuntimeError(f'{Path(file).name} could not be opened: {e}')
        if doc.needs_pass: raise RuntimeError(f'{Path(file).name} needs a password. Ask the user to save it without one.')
        return doc
    if path.suffix.lower() == '.pdf': doc = opened(path); return list(zip(text(doc), drawn(doc), parts(doc)))
    words = []
    if path.suffix.lower() == '.pptx': material.pptx(path, None, words); words = [lines for _, lines in words]
    beside = next((p for p in path.parent.iterdir() if p.stem.lower() == path.stem.lower() and p.suffix.lower() == '.pdf'), None)
    if beside: print(f'{path.name}: the pictures come from {beside.name} beside it.'); pictures = opened(beside)
    elif sys.platform == 'win32' and (done := powerpoint(path, wide, temp)):
        files, said = done; words = words or said
        if len(files) != len(words): raise RuntimeError(f'{path.name} has {len(words)} slides, but PowerPoint made {len(files)} pictures. Save it as PDF with the same name, beside it, and run this again.')
        return [(lines, lambda f=f: Image.open(f).convert('RGB'), alone(lines)) for lines, f in zip(words, files)]
    elif office():
        out = Path(temp) / ('pdf-' + path.stem); hidden = '{"ExportHiddenSlides":{"type":"boolean","value":"true"}}'
        for kind in ('pdf:impress_pdf_Export:' + hidden, 'pdf'):                                                   # an older LibreOffice doesn't know the first one
            subprocess.run([office(), f'-env:UserInstallation={(Path(temp) / "office").as_uri()}', '--headless', '--convert-to', kind, '--outdir', str(out), str(path)], capture_output=True, timeout=600)
            made = next(out.glob('*.pdf'), None) if out.exists() else None
            if made: break
        if not made: raise RuntimeError(f'LibreOffice could not turn {path.name} into a PDF. Save it as PDF with the same name, beside it, and run this again.')
        pictures = opened(made)
    else: raise RuntimeError(f'{path.name}: there is no PowerPoint (Windows) and no LibreOffice here to draw it. Ask the user to save it as PDF and to put that beside it, with the same name: File, Export or Save as, PDF in PowerPoint or Keynote, or File, Download, PDF in Google Slides. Then run this again.')
    if not words: return list(zip(text(pictures), drawn(pictures), parts(pictures)))
    shown = [i for i in range(len(words)) if i not in unseen(path)]                                            # a PDF is often without the hidden slides
    places = range(len(words)) if len(pictures) == len(words) else shown if len(pictures) == len(shown) else None
    if places is None: raise RuntimeError(f'{path.name} has {len(words)} slides, but its PDF has {len(pictures)} pages, so nobody can say which is which. Save it as PDF again, one slide on each page.')
    at = dict(zip(places, drawn(pictures))); return [(lines, at.get(i), alone(lines)) for i, lines in enumerate(words)]

def unseen(path):
    """Which slides of a .pptx are hidden. Their place, from 0."""
    import posixpath, zipfile
    from xml.etree import ElementTree as ET
    with zipfile.ZipFile(path) as z:
        rels = {r.get('Id'): posixpath.normpath(posixpath.join('ppt', r.get('Target', ''))) for r in ET.fromstring(z.read('ppt/_rels/presentation.xml.rels'))}
        order = [rels.get(s.get(material.R + 'id')) for s in ET.fromstring(z.read('ppt/presentation.xml')).iter() if s.tag.endswith('}sldId')]
        return {i for i, n in enumerate(order) if n in z.namelist() and ET.fromstring(z.read(n)).get('show') in ('0', 'false')}

def powerpoint(path, wide, temp):
    """Pictures and words from PowerPoint itself. Nothing when it isn't there."""
    out = Path(temp) / ('office-' + path.stem); shell = shutil.which('pwsh') or shutil.which('powershell')
    if not shell: return None
    r = subprocess.run([shell, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(Path(__file__).with_name('slides.ps1')), str(path), str(out), '-Wide', str(wide)], capture_output=True, timeout=900)
    files = sorted((out / 'pages').glob('*/*.png')) if out.exists() else []
    if not files: return None
    said = re.split(r'^## Slide \d+[^\n]*\n?', next((out / 'text').glob('*.txt')).read_text('utf-8'), flags=re.M)[1:]
    return files, [[l for l in s.strip().split('\n') if not l.startswith('[picture')] for s in said]

def flag(rest, name):
    """Every value behind --name."""
    out = []
    for i, x in enumerate(rest):
        if x == name:
            if i + 1 >= len(rest) or rest[i + 1].startswith('--'): sys.exit(f'{name} needs something behind it. See: python slides.py')
            out.append(rest[i + 1])
    return out

def short(name): return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', name.lower())).strip('-')

def main(source, site, look, *rest):
    source, site, look = Path(source).resolve(), Path(site).resolve(), Path(look).resolve()
    if not (site / 'public/course/topics.js').exists(): sys.exit(f'{site} is not a study site.')
    if not (site / 'slides.mjs').exists(): sys.exit(f'The site is from before version 11. First: node <skill>/scripts/site.mjs update "{site}"')
    if not source.exists(): sys.exit(f'There is no {source}.')
    asked = subprocess.run(['node', 'slides.mjs', '.'], cwd=site, capture_output=True, encoding='utf-8')
    if asked.returncode: sys.exit(f'The topics could not be read. Run node build.mjs --check first.\n{asked.stderr[-600:]}')
    course = json.loads(asked.stdout); wide = int((flag(rest, '--wide') or [1100 if course['host'] == 'file' else 1600])[0]); quality = 65 if wide < 1400 else 72

    # which file does each name mean?
    decks = {}
    for t in course['topics']:
        for s in t['slides']: decks.setdefault(s['deck'], {'page': s['page'], 'n': {}}); [decks[s['deck']]['n'].setdefault(n, []).append(t['id']) for n in s['n']]
    if not decks: sys.exit('No topic names a slide in `src`, so there is nothing to do. Write it like this: src: \'Ch 2, slides 4–5, 19; Final 2023 Q3\'')
    files = sorted(p for p in (source.rglob('*') if source.is_dir() else [source]) if p.suffix.lower() in ('.pdf', '.pptx', '.ppt') and not p.name.startswith('~$'))
    files = [p for p in files if not (p.suffix.lower() == '.pdf' and any(q.stem.lower() == p.stem.lower() and q.parent == p.parent and q.suffix.lower() == '.pptx' for q in files))]          # a PDF beside its PowerPoint file is only its pictures
    chosen = {}
    for x in flag(rest, '--deck'):
        name, _, file = x.partition('='); name, file = name.strip(), file.strip(); hits = [p for p in files if file.lower() in (p.name.lower(), p.stem.lower(), str(p.relative_to(source) if source.is_dir() else p.name).lower().replace('\\', '/'))]
        if name not in decks: sys.exit(f'--deck "{x}": no topic has the name "{name}" in its `src`. There are: {", ".join(decks)}')
        if file == '-': chosen[name] = None; continue                                                    # left out on purpose
        if len(hits) != 1: sys.exit(f'--deck "{x}": {"no file" if not hits else "more than one file"} with this name in {source}. There are:\n  ' + '\n  '.join(str(p.relative_to(source)) for p in files))
        chosen[name] = hits[0]
    for name in decks:
        if name in chosen: continue
        hits = [p for p in files if named(name, p.stem)]
        if not hits and len(files) == 1 and not other(name, files[0].stem): hits = files                     # the whole course in one file
        if len(hits) == 1: chosen[name] = hits[0]
    open_ = [n for n in decks if n not in chosen]
    if open_: sys.exit('Which file is it? Nothing was changed. Say it for each name, and "-" for one without slides:\n  ' + '\n  '.join(f'--deck "{n}=…"' for n in open_) + '\nThe files:\n  ' + '\n  '.join(str(p.relative_to(source)) if source.is_dir() else p.name for p in files))
    for name, file in chosen.items(): print(f'{name}: {file.name if file else "left out"}')
    blanks = [(name.strip() if sep else '', [float(v) for v in box.split(',')]) for name, sep, box in (x.rpartition(':') for x in flag(rest, '--blank'))]
    for name, box in blanks:
        if len(box) != 4 or not (0 <= box[0] < box[2] <= 1000 and 0 <= box[1] < box[3] <= 1000): sys.exit('--blank needs left, top, right, bottom in thousandths, such as "0,940,300,1000".')
        if name and name not in decks: sys.exit(f'--blank: no topic has the name "{name}" in its `src`. There are: {", ".join(decks)}')

    words_before = {(d['id'], s['n']): s.get('words', '') for d in course['had'] for s in d['slides']}; ids, out, missing, unsure, made, names, saving = {}, [], [], [], {}, [], []
    folder = site / 'public/course/slides'; fresh = folder.with_name('slides.new'); shutil.rmtree(fresh, ignore_errors=True); fresh.mkdir(parents=True); total = 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp, ThreadPoolExecutor(6) as pool:
        ready = {}
        for name, deck in decks.items():
            file = chosen[name]
            if not file: continue
            if file not in ready:
                try: slides = read(file, wide, temp)
                except RuntimeError as e: shutil.rmtree(fresh, ignore_errors=True); sys.exit(f'{e}\nNothing was changed.')
                count = material.numbers([(i, [l.strip() for l in lines if l.strip()]) for i, (lines, *_) in enumerate(slides, 1)]); clean = material.tidy([(i, lines) for i, (lines, *_) in enumerate(slides, 1)])
                ready[file] = {}
                for (n, sure), (_, kept), (_, draw, parts) in zip(count, clean, slides): ready[file].setdefault(n, []).append((sure, [' '.join(l.strip() for l in part if l.strip() in kept) for part in parts], draw))
            there = ready[file]; id = short(name); id = id if id and id not in ids.values() else f'{id or "deck"}-{len(ids) + 1}'; ids[name] = id; (fresh / id).mkdir(); listed = []
            for n in sorted(deck['n']):
                found = there.get(n, [])
                if len(found) != 1 or not found[0][2]: missing.append(f'{name}, {"page" if deck["page"] else "slide"} {n}: ' + (f'not in {file.name}, which has {min(there)} to {max(there)}' if not found else 'its number is there twice' if len(found) > 1 else 'it is hidden, so there is no picture of it') + f' (topic {", ".join(deck["n"][n])})'); continue
                sure, lines, draw = found[0]; pic = draw()
                for who, (a, b, c, d) in blanks:
                    if who in ('', name):
                        box = [round(a * pic.width / 1000), round(b * pic.height / 1000), round(c * pic.width / 1000), round(d * pic.height / 1000)]; edge = pic.crop((box[0], max(0, box[1] - 3), box[2], max(1, box[1] - 1))).resize((1, 1), Image.BOX).getpixel((0, 0)); ImageDraw.Draw(pic).rectangle(box, fill=edge)
                said = '\n'.join(l for l in (re.sub(r'\s+', ' ', l).strip(f' {material.BULLET}') for l in lines if '[notes]' not in l) if l); said = said or words_before.get((id, n), '')
                if not sure: unsure.append(f'{name}, slide {n}')
                if re.search(r'[\w.+-]+@[\w-]+\.\w|\b(Dr|Prof|Professor|Eng|Mr|Mrs|Ms)\b\.? [A-Z]|(?<!\w)(د|أ\.د|م)\. ?[\u0621-\u064a]', said): names.append(f'{name}, slide {n}')
                listed.append({'n': n, 'file': f'{id}/{n:02}.webp', 'size': [pic.width, pic.height], 'topics': deck['n'][n], 'words': said}); made[name, n] = pic.resize((560, round(560 * pic.height / pic.width)), Image.LANCZOS)
                saving.append(pool.submit(lambda pic=pic, to=fresh / id / f'{n:02}.webp': Image.frombytes('RGB', pic.size, pic.tobytes()).save(to, quality=quality, method=6)))
            if listed: out.append({'id': id, 'title': name, **({'page': True} if deck['page'] else {}), 'slides': listed})
        for x in saving: x.result()                                                                        # a full disk must not go unseen
    if missing and '--skip' not in rest: shutil.rmtree(fresh, ignore_errors=True); sys.exit('These are named in `src` but can\'t be found. Nothing was changed. Correct the number in `src` (it is the one that is printed on the slide), or the file with --deck:\n  ' + '\n  '.join(missing))
    size = sum(f.stat().st_size for f in fresh.rglob('*.webp')); shutil.rmtree(folder, ignore_errors=True); fresh.rename(folder)
    line = lambda s: '    { ' + ', '.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in s.items()) + ' }'
    (site / 'public/course/slides.js').write_text('// The real slides beside the topics. Written by scripts/slides.py from the `src` of each topic: change `src` and run it again. Only `words` is written by hand, for a slide without any.\nexport default [\n'
        + ',\n'.join(f'  {{ id: {json.dumps(d["id"])}, title: {json.dumps(d["title"], ensure_ascii=False)}, {"page: true, " if d.get("page") else ""}slides: [\n' + ',\n'.join(line(s) for s in d['slides']) + '\n  ] }' for d in out) + '\n];\n', 'utf-8', newline='\n')
    sheets(course, out, made, look)

    n = sum(len(d['slides']) for d in out); print(f'\n{n} slides for {len({t for d in out for s in d["slides"] for t in s["topics"]})} topics, {size / 1e6:.1f} MB, in {folder}.')
    def tell(what, list_): list_ and print(f'\n{what}\n  ' + '\n  '.join(list_[:40]) + (f'\n  and {len(list_) - 40} more' if len(list_) > 40 else ''))
    tell('No number is printed on these. Their place in the file says it, so look if it is the right slide:', unsure)
    tell('None of the words of the topic is on its slides. Look at these first, the number may be wrong:', far(course, out))
    tell('There are no words in these, only a picture. Write what it shows into `words` in public/course/slides.js. It stays there when you run this again:', [f'{d["title"]}, slide {s["n"]}' for d in out for s in d['slides'] if not s['words']])
    tell('There may be a name or an address of a person on these. Cover it with --blank, or ask the user:', names)
    print(f'\nNow open every picture in {look}: is each slide about its topic, and is there nobody\'s name on it?')

def far(course, out):
    """Topics whose own words are on none of their slides."""
    said, found = {}, []
    for d in out:
        for s in d['slides']:
            for t in s['topics']: said[t] = said.get(t, '') + ' ' + s['words'].lower()
    for t in course['topics']:
        mine = {w.lower()[:6] for w in re.findall(r'[^\W\d_]{5,}', t['title'])} or {w.lower()[:6] for w in re.findall(r'[^\W\d_]{5,}', t['about'])}
        if len(said.get(t['id'], '').split()) > 8 and not any(w in said[t['id']] for w in mine): found.append(f'{t["title"]}: {t["src"]}')
    return found

def sheets(course, out, made, look):
    """The slides under the title of their topic, some topics on each picture."""
    shutil.rmtree(look, ignore_errors=True); look.mkdir(parents=True); rows = []; W, GAP = 1740, 20
    def font(size):
        for name in ('arial.ttf', 'Arial.ttf', 'Arial Unicode.ttf', 'LiberationSans-Regular.ttf', 'DejaVuSans.ttf'):
            try: return ImageFont.truetype(name, size)
            except OSError: pass
        return ImageFont.load_default(size)
    big, small = font(26), font(18); title = {d['id']: d['title'] for d in out}
    for t in course['topics']:
        mine = [(d['title'], s['n'], made[d['title'], s['n']]) for d in out for s in d['slides'] if t['id'] in s['topics']]
        for at in range(0, len(mine), 3):
            part = mine[at:at + 3]; high = max(p.height for *_, p in part) + 30 + (44 if not at else 0); row = Image.new('RGB', (W, high + GAP), 'white'); d = ImageDraw.Draw(row); y = 0
            if not at: d.line([(0, 2), (W, 2)], '#4338ca', 3); d.text((4, 8), f'{t["title"]}   ({t["id"]})', '#1c2130', big); y = 44
            for i, (deck, n, pic) in enumerate(part): row.paste(pic, (i * 580, y)); d.rectangle([i * 580, y, i * 580 + 559, y + pic.height - 1], outline='#bfc3b9'); d.text((i * 580 + 2, y + pic.height + 4), f'{deck}, slide {n}', '#5b6270', small)
            rows.append(row)
    page, n = [], 0
    def save():
        nonlocal page, n
        if not page: return
        n += 1; sheet = Image.new('RGB', (W + 40, sum(r.height for r in page) + 40), 'white'); y = 20
        for r in page: sheet.paste(r, (20, y)); y += r.height
        sheet.save(look / f'{n:02}.jpg', quality=85); page = []
    for r in rows:
        if page and sum(x.height for x in page) + r.height > 2300: save()
        page.append(r)
    save()

if __name__ == '__main__':
    if len(sys.argv) < 4 or sys.argv[3].startswith('--'): sys.exit(__doc__)
    main(*sys.argv[1:])
