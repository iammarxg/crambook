"""Puts the real slides beside the topics they belong to: a picture of each slide for the site, and its words for the search and for people who can't see it.

    pip install pymupdf pillow
    python slides.py "<folder with the slides>" <site folder> <scratch>/slides-look [--deck "Ch 2=Final slides.pdf"] [--blank "0,940,300,1000"] [--skip]

Which slides: those that the topics name in `src`, such as "Ch 2, slides 4–5, 19". No other slide gets on the site. It writes public/course/slides.js and public/course/slides/, and
<scratch>/slides-look/01.jpg and so on: the slides under the title of their topic. Open all of them: only they show that it is the right slide. Run it again after every change of a `src`.

Reads .pdf everywhere. A .pptx or .ppt becomes a picture with PowerPoint on Windows, or with LibreOffice on Windows, a Mac or Linux. With neither of them: save the slides as PDF
(File, Save as or Export, PDF in PowerPoint and Keynote; File, Download, PDF in Google Slides) and put it beside the file, with the same name. It is then used instead.
The number of a slide is the one that is printed on it. Without printed numbers it is its place in the file.

--deck      which file a name in `src` means, when the script can't tell. Once for each name. It never guesses: it stops and says what it needs.
            All lectures in one PDF, and each begins again with slide 1? Then say its pages too: --deck "Lecture 2=All slides.pdf:31-58"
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
    from PIL import Image, ImageChops, ImageDraw, ImageFont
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
def part(file):
    """Is this file only one chapter or lecture? Its name says so: "Lecture 3", "07 Memory"."""
    have = tokens(file); return isinstance((have or [0])[0], int) or any(a in {*SAME.values(), 'topic', 'session', 'deck', 'set'} and isinstance(b, int) for a, b in zip(have, have[1:]))

def office():
    """LibreOffice, where it usually is."""
    return next((p for p in (shutil.which('soffice'), shutil.which('libreoffice'), '/Applications/LibreOffice.app/Contents/MacOS/soffice', r'C:\Program Files\LibreOffice\program\soffice.exe', r'C:\Program Files (x86)\LibreOffice\program\soffice.exe') if p and Path(p).exists()), None)

def read(path, wide, temp):
    """Every slide of a file, in order: ([lines of text], a function that draws it, its paragraphs from the top down: [(place, [lines])], the number that can be seen on it)."""
    def opened(file):
        try: doc = pymupdf.open(file)
        except Exception as e: raise RuntimeError(f'{Path(file).name} could not be opened: {e}')
        if doc.needs_pass: raise RuntimeError(f'{Path(file).name} needs a password. Ask the user to save it without one.')
        return doc
    def text(page): return page.get_text().strip().split('\n')
    def number(page): return material.printed([l.strip() for l in text(page) if l.strip()])
    def draw(page): pic = page.get_pixmap(matrix=pymupdf.Matrix(wide / page.rect.width, wide / page.rect.width), alpha=False); return Image.frombytes('RGB', (pic.width, pic.height), pic.samples)
    def parts(page):                                                                                           # a PDF may have the title last, and a page may be turned: its words are not
        w, h, out = page.rect.width / 1000, page.rect.height / 1000, []
        for b in page.get_text('blocks', sort=True):
            if b[6] == 0: at = (pymupdf.Rect(b[:4]) * page.rotation_matrix).normalize(); out.append(((at.x0 / w, at.y0 / h, at.x1 / w, at.y1 / h), b[4].strip().split('\n')))
        return sorted(out, key=lambda x: (round(x[0][1] / 12), x[0][0])) if page.rotation else out
    kind = path.suffix.lower()
    if kind == '.pdf': return [(text(page), lambda page=page: draw(page), parts(page), number(page)) for page in opened(path)]
    words = []
    if kind == '.pptx': material.pptx(path, None, words); words = [lines for _, lines in words]
    beside = next((p for p in path.parent.iterdir() if p.stem.lower() == path.stem.lower() and p.suffix.lower() == '.pdf'), None)
    if beside: print(f'{path.name}: the pictures come from {beside.name} beside it.'); pages = opened(beside)
    else:
        made = powerpoint(path, temp) if sys.platform == 'win32' else None
        if not made and office(): made = libre(path, temp); print(f'{path.name}: drawn with LibreOffice. Where a font is missing it can put boxes in place of signs, so look closely.')
        if not made: raise RuntimeError(f'{path.name}: there is no PowerPoint (Windows) and no LibreOffice here to draw it. Ask the user to save it as PDF and to put that beside it, with the same name: File, Export or Save as, PDF in PowerPoint or Keynote, or File, Download, PDF in Google Slides. Then run this again.')
        pages = opened(made)
    if not words: return [(text(page), lambda page=page: draw(page), parts(page), number(page)) for page in pages]
    shown = [i for i in range(len(words)) if i not in unseen(path)]                                            # a PDF is often without the hidden slides
    places = range(len(words)) if len(pages) == len(words) else shown if len(pages) == len(shown) else None
    if places is None: raise RuntimeError(f'{path.name} has {len(words)} slides, but its PDF has {len(pages)} pages, so nobody can say which is which. Save it as PDF again, one slide on each page, put that beside it with the same name, and run this again.')
    at = dict(zip(places, pages)); return [(lines, (lambda page=at[i]: draw(page)) if i in at else None, parts(at[i]) if i in at else [], number(at[i]) if i in at else None) for i, lines in enumerate(words)]

def libre(path, temp):
    """A PDF of the slides, made with LibreOffice."""
    out = Path(tempfile.mkdtemp(dir=temp)); hidden = '{"ExportHiddenSlides":{"type":"boolean","value":"true"}}'
    for kind in ('pdf:impress_pdf_Export:' + hidden, 'pdf'):                                                       # an older LibreOffice doesn't know the first one
        subprocess.run([office(), f'-env:UserInstallation={(Path(temp) / "office").as_uri()}', '--headless', '--convert-to', kind, '--outdir', str(out), str(path)], capture_output=True, timeout=900)
        made = next(out.glob('*.pdf'), None) if out.exists() else None
        if made: return made
    raise RuntimeError(f'LibreOffice could not turn {path.name} into a PDF. Save it as PDF with the same name, beside it, and run this again.')

def unseen(path):
    """Which slides of a .pptx are hidden. Their place, from 0."""
    import posixpath, zipfile
    from xml.etree import ElementTree as ET
    with zipfile.ZipFile(path) as z:
        rels = {r.get('Id'): posixpath.normpath(posixpath.join('/ppt', r.get('Target', ''))).lstrip('/') for r in ET.fromstring(z.read('ppt/_rels/presentation.xml.rels'))}
        order = [rels.get(s.get(material.R + 'id')) for s in ET.fromstring(z.read('ppt/presentation.xml')).iter() if s.tag.endswith('}sldId')]
        return {i for i, n in enumerate(order) if n in z.namelist() and ET.fromstring(z.read(n)).get('show') in ('0', 'false')}

def powerpoint(path, temp):
    """A PDF of all slides from PowerPoint itself. Nothing when it isn't there."""
    out = Path(tempfile.mkdtemp(dir=temp)); shell = shutil.which('pwsh') or shutil.which('powershell')
    if shell: subprocess.run([shell, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(Path(__file__).with_name('slides.ps1')), str(path), str(out), '-Pdf'], capture_output=True, timeout=900)
    return next((out / 'pdf').glob('*.pdf'), None) if (out / 'pdf').exists() else None

def flag(rest, name):
    """Every value behind --name."""
    out = []
    for i, x in enumerate(rest):
        if x == name:
            if i + 1 >= len(rest) or rest[i + 1].startswith('--'): sys.exit(f'{name} needs something behind it. See: python slides.py')
            out.append(rest[i + 1])
    return out

def short(name): return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', name.lower())).strip('-')

def unique(name, used):
    """The name, or the name with the next free number behind it."""
    return name if name not in used else next(f'{name}-{k}' for k in range(2, 999) if f'{name}-{k}' not in used)

def grows(a, b):
    """Is the second page the first one with something more on it, as when a slide is printed step by step? Then no word of the first is gone, and nothing that was drawn on it."""
    if not set(a['kept']) <= set(b['kept']) or not (a['draw'] and b['draw']): return False
    one, two = (p['draw']().convert('RGB') for p in (a, b))
    if one.size != two.size: return False
    small = (400, max(1, round(400 * one.height / one.width))); one, two = one.resize(small, Image.BOX), two.resize(small, Image.BOX)
    empty = max(one.getcolors(small[0] * small[1]))[1]; far = lambda x, y: ImageChops.difference(x, y).convert('L').point(lambda v: 255 if v > 20 else 0)
    gone = ImageChops.darker(far(one, Image.new('RGB', small, empty)), far(one, two))          # where something was drawn, and something else is now
    return gone.histogram()[255] <= small[0] * small[1] * .002

def main(source, site, look, *rest):
    source, site, look = Path(source).resolve(), Path(site).resolve(), Path(look).resolve()
    if not (site / 'public/course/topics.js').exists(): sys.exit(f'{site} is not a study site.')
    if not (site / 'slides.mjs').exists(): sys.exit(f'The site is from before version 11. First: node <skill>/scripts/site.mjs update "{site}"')
    if not source.exists(): sys.exit(f'There is no {source}.')
    asked = subprocess.run(['node', 'slides.mjs', '.'], cwd=site, capture_output=True, encoding='utf-8')
    if asked.returncode: sys.exit(f'The topics could not be read. Run node build.mjs --check first.\n{asked.stderr[-600:]}')
    course = json.loads(asked.stdout); wide = int((flag(rest, '--wide') or [1100 if course['host'] == 'file' else 1600])[0]); quality = 65 if wide < 1400 else 72

    wrong = [f'{t["title"]}: {t["src"]} ({", ".join(s["wrong"])})' for t in course['topics'] for s in t['slides'] if s.get('wrong')]
    if wrong: sys.exit('These numbers in `src` can\'t be right. Nothing was changed:\n  ' + '\n  '.join(wrong))
    # which file does each name mean?
    decks = {}
    for t in course['topics']:
        for s in t['slides']: decks.setdefault(s['deck'], {'page': s['page'], 'n': {}}); [decks[s['deck']]['n'].setdefault(n, []).append(t['id']) for n in s['n']]
    if not decks and course['had']:
        (site / 'public/course/slides.js').write_text('// The real slides beside the topics, as pictures. Made with scripts/slides.py. See "The real slides" in content-format.md.\nexport default [];\n', 'utf-8', newline='\n'); shutil.rmtree(site / 'public/course/slides', ignore_errors=True); sys.exit('No topic names a slide in `src` any more, so the pictures from before are deleted, and the site shows none.')
    if not decks: sys.exit('No topic names a slide in `src`, so there is nothing to do. Write it like this: src: \'Ch 2, slides 4–5, 19; Final 2023 Q3\'')
    files = sorted(p for p in (source.rglob('*') if source.is_dir() else [source]) if p.suffix.lower() in ('.pdf', '.pptx', '.ppt') and not p.name.startswith('~$'))
    files = [p for p in files if not (p.suffix.lower() == '.pdf' and any(q.stem.lower() == p.stem.lower() and q.parent == p.parent and q.suffix.lower() == '.pptx' for q in files))]          # a PDF beside its PowerPoint file is only its pictures
    chosen, pages = {}, {}
    for x in flag(rest, '--deck'):
        name, _, file = x.partition('='); name, file = name.strip(), file.strip(); cut = re.match(r'(.+\.\w+):(\d+)-(\d+)$', file); file, pages[name] = (cut[1], (int(cut[2]), int(cut[3]))) if cut else (file, None)
        if pages[name] and not 1 <= pages[name][0] <= pages[name][1]: sys.exit(f'--deck "{x}": the pages go from the first to the last one, counted from 1, such as :31-58')
        hits = [p for p in files if file.lower() in (p.name.lower(), p.stem.lower(), str(p.relative_to(source) if source.is_dir() else p.name).lower().replace('\\', '/'))]
        if name not in decks: sys.exit(f'--deck "{x}": no topic has the name "{name}" in its `src`. There are: {", ".join(decks)}')
        if file == '-': chosen[name] = None; continue                                                    # left out on purpose
        if len(hits) != 1: sys.exit(f'--deck "{x}": {"no file" if not hits else "more than one file"} with this name in {source}. There are:\n  ' + '\n  '.join(str(p.relative_to(source)) for p in files))
        chosen[name] = hits[0]
    for name in decks:
        if name in chosen: continue
        hits = [p for p in files if named(name, p.stem)]
        if not hits and len(files) == 1 and len(decks) > 1 and not part(files[0].stem): hits = files                     # several chapters and one file: it is the whole course
        if len(hits) == 1: chosen[name] = hits[0]
    open_ = [n for n in decks if n not in chosen]
    if open_: sys.exit('Which file is it? Nothing was changed. Say it for each name, and "-" for one without slides:\n  ' + '\n  '.join(f'--deck "{n}=…"' for n in open_) + '\nThe files:\n  ' + '\n  '.join(str(p.relative_to(source)) if source.is_dir() else p.name for p in files))
    for name, file in chosen.items(): print(f'{name}: {file.name if file else "left out"}')
    blanks = [(name.strip() if sep else '', [float(v) for v in box.split(',')]) for name, sep, box in (x.rpartition(':') for x in flag(rest, '--blank'))]
    for name, box in blanks:
        if len(box) != 4 or not (0 <= box[0] < box[2] <= 1000 and 0 <= box[1] < box[3] <= 1000): sys.exit('--blank needs left, top, right, bottom in thousandths, such as "0,940,300,1000".')
        if name and name not in decks: sys.exit(f'--blank: no topic has the name "{name}" in its `src`. There are: {", ".join(decks)}')

    words_before = {(d['title'], s['n']): s.get('words', '') for d in course['had'] for s in d['slides'] if s.get('byHand')}; ids, out, missing, unsure, made, names, saving = {}, [], [], [], {}, [], []
    folder = site / 'public/course/slides'; fresh = site / 'slides.new';                 # beside public/, so that nothing half done can go online
    shutil.rmtree(fresh, ignore_errors=True); fresh.mkdir(parents=True); total = 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp, ThreadPoolExecutor(6) as pool:
        ready, opened = {}, {}
        for name, deck in decks.items():
            file = chosen[name]
            if not file: continue
            piece = (file, pages.get(name))
            if piece not in ready:
                try: slides = opened[file] = opened.get(file) or read(file, wide, temp)
                except RuntimeError as e: shutil.rmtree(fresh, ignore_errors=True); sys.exit(f'{e}\nNothing was changed.')
                if pages.get(name): slides = slides[pages[name][0] - 1:pages[name][1]]
                if not slides: shutil.rmtree(fresh, ignore_errors=True); sys.exit(f'{file.name} has no pages {pages[name][0]} to {pages[name][1]}. Nothing was changed.')
                seen_all = [s[3] for s in slides]; counted = sum(x is not None for x in seen_all) > len(slides) * .6                       # most of them print a number, so it is one that counts
                count = material.numbers([(i, [l.strip() for l in lines if l.strip()]) for i, (lines, *_) in enumerate(slides, 1)]); clean = material.tidy([(i, lines) for i, (lines, *_) in enumerate(slides, 1)])
                ready[piece] = {}
                for place, ((n, sure), (_, kept), (lines, draw, parts, seen)) in enumerate(zip(count, clean, slides), pages[name][0] if pages.get(name) else 1):
                    own = {re.sub(r'\s+', ' ', l).strip() for l in kept}; drop = {re.sub(r'\s+', ' ', l).strip() for l in lines} - own                                      # headers, footers and numbers
                    ready[piece].setdefault(n, []).append({'sure': sure and seen in (None, n), 'place': place, 'prints': seen, 'counted': counted, 'draw': draw, 'kept': kept, 'parts': [(box, ' '.join(l for l in (re.sub(r'\s+', ' ', l).strip() for l in part) if l not in drop)) for box, part in parts]})
            there = ready[piece]; id = unique(short(name) or 'deck', ids.values()); ids[name] = id; (fresh / id).mkdir(); listed = []
            for n in sorted(deck['n']):
                found = there.get(n, []); steps = len(found) > 1 and [s['place'] for s in found] == list(range(found[0]['place'], found[0]['place'] + len(found))) and (bool(pages.get(name)) or all(grows(a, b) for a, b in zip(found, found[1:])))          # one slide that was printed step by step: the last one has everything. Or somebody said already which pages count
                if steps: found = [{**found[-1], 'sure': False}]
                again = [s['place'] for all in there.values() for s in all if s['counted'] and s['prints'] == n and found and s['place'] != found[0]['place']] if len(found) == 1 and not steps else []
                if again: missing.append(f'{name}, slide {n}: {n} is printed on page {found[0]["place"]} and on page {", ".join(map(str, again))} of {file.name}, because the numbers begin again. Say which pages belong to {name}: --deck "{name}={file.name}:<first page>-<last page>"' if found[0]['prints'] == n else f'{name}, slide {n}: page {n} of {file.name} prints {found[0]["prints"]}, and {n} is printed on page {", ".join(map(str, again))}. Say which pages belong to {name}: --deck "{name}={file.name}:<first page>-<last page>"'); continue
                if len(found) != 1 or not found[0]['draw']: missing.append(f'{name}, {"page" if deck["page"] else "slide"} {n}: ' + (f'not in {file.name}, which has {min(there)} to {max(there)}' if not found else f'it is there more than once, on the pages {", ".join(str(s["place"]) for s in found)}. Say which pages belong to {name}: --deck "{name}={file.name}:<first page>-<last page>"' if len(found) > 1 else 'it is hidden, so there is no picture of it') + f' (topic {", ".join(deck["n"][n])})'); continue
                slide = found[0]; pic = slide['draw'](); lines = slide['kept'] if file.suffix.lower() == '.pptx' else [l for _, l in slide['parts']]          # PowerPoint's own text has the formulas
                covered = [box for who, box in blanks if who in ('', name)]
                if covered: lines = [l for at, l in slide['parts'] if all(at[2] <= a or at[0] >= c or at[3] <= b or at[1] >= d for a, b, c, d in covered)]                     # what is covered must not stand in the words either
                for a, b, c, d in covered:
                    box = [round(a * pic.width / 1000), round(b * pic.height / 1000), round(c * pic.width / 1000), round(d * pic.height / 1000)]; edge = pic.crop((box[0], max(0, box[1] - 3), box[2], max(1, box[1] - 1))).resize((1, 1), Image.BOX).getpixel((0, 0)); ImageDraw.Draw(pic).rectangle(box, fill=edge)
                said = '\n'.join(l for l in (re.sub(r'\s+', ' ', l).strip(f' {material.BULLET}') for l in lines if '[notes]' not in l) if l); empty = not any(l.strip() for l in slide['kept'] if '[notes]' not in l); said = said or (words_before.get((name, n), '') if empty else '')          # a slide without any words of its own: they are written by hand, and stay
                if not slide['sure']: unsure.append(f'{name}, slide {n}: page {slide["place"]} of the file' + (f', which prints {slide["prints"]}' if slide['prints'] is not None else ''))
                if re.search(r'[\w.+-]+@[\w-]+\.\w|\b(Dr|Prof|Professor|Eng|Mr|Mrs|Ms)\b\.? [A-Z]|(?<!\w)(د|أ\.د|م)\. ?[\u0621-\u064a]', said): names.append(f'{name}, slide {n}')
                listed.append({'n': n, 'file': f'{id}/{n:02}.webp', 'size': [pic.width, pic.height], 'topics': deck['n'][n], **({'byHand': True} if empty else {}), 'words': said}); made[name, n] = pic.resize((560, round(560 * pic.height / pic.width)), Image.LANCZOS)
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
    tell('The number on these is not the one in `src`, or there is none. They were taken by their place in the file, so look if it is the right slide. The file has more than one "slide 5"? Split it with one file for each chapter:', unsure)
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
    try: main(*sys.argv[1:])
    finally: shutil.rmtree(Path(sys.argv[2]) / 'slides.new', ignore_errors=True)
