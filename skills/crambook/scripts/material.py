"""Reads course files into text and page pictures.

    python material.py <folder> <output folder>

PDF, DOCX, PPTX, MD and TXT, in subfolders too. Writes
    text/<name>.txt         everything, with "## Page 4" or "## Slide 4" headings
    pages/<name>/           a picture of each PDF page, or the pictures inside the file
    highlights/<name>.txt   words the instructor put in another colour, page by page, when there are any. They show what matters to the person who writes the exam
    knowledge/<name>.md     a first draft of the source file for the AI: footers and page numbers gone, bullets joined, the printed slide numbers. Read it before you use it
Prints which pages have pictures worth opening, and what it could not read. PDFs need: pip install pymupdf
Old .ppt files, and pictures of slides, need slides.ps1. The source folder is never changed.
"""
import posixpath, re, sys, zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from xml.etree import ElementTree as ET

A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
M = '{http://schemas.openxmlformats.org/officeDocument/2006/math}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
number = lambda s: int(re.search(r'(\d+)\.\w+$', s).group(1))

def math(e):
    """An equation of Word or PowerPoint in one line: (a + b)/2, x^2, sqrt(n), sum_(i=1)^n."""
    kid = lambda name: next(iter(e.findall(M + name)), None); part = lambda name: '' if kid(name) is None else math(kid(name)).strip(); tag = e.tag.replace(M, '')
    wrap = lambda s: s if re.fullmatch(r'[\w.,]*|\(.*\)', s) else f'({s})'
    def said(name, usual):                                                                    # a setting of this piece, such as which brackets it has. Without a value it means: none
        x = e.find(f'{M}{tag}Pr/{M}{name}'); return usual if x is None else x.get(M + 'val', '')
    if tag == 't': return e.text or ''
    if tag == 'f' and said('type', '') == 'noBar': return f"{part('num')} choose {part('den')}"
    if tag == 'f': return f"{wrap(part('num'))}/{wrap(part('den'))}"
    if tag in ('sSup', 'sSub', 'sSubSup'): return wrap(part('e')) + (f"_{wrap(part('sub'))}" if kid('sub') is not None else '') + (f"^{wrap(part('sup'))}" if kid('sup') is not None else '')
    if tag == 'rad': return (f"root_{part('deg')}" if part('deg') else 'sqrt') + f"({part('e')})"
    if tag == 'nary': sign = said('chr', '∫'); return {'∑': 'sum', '∏': 'product', '∫': 'integral'}.get(sign, sign) + (f"_{wrap(part('sub'))}" if part('sub') else '') + (f"^{wrap(part('sup'))}" if part('sup') else '') + ' ' + part('e')
    if tag == 'd': return said('begChr', '(') + said('sepChr', '|').join(math(x).strip() for x in e.findall(M + 'e')) + said('endChr', ')')          # |x| and [0, 1] are not (x) and (0, 1)
    if tag == 'acc': return wrap(part('e')) + said('chr', '\u0302')                           # x with a hat, a bar or an arrow
    if tag == 'bar': return f"{'overline' if said('pos', 'bot') == 'top' else 'underline'}({part('e')})"
    if tag in ('limLow', 'limUpp'): return part('e') + ('_' if tag == 'limLow' else '^') + wrap(part('lim'))
    if tag == 'sPre': return f"_{wrap(part('sub'))}^{wrap(part('sup'))}{wrap(part('e'))}"
    if tag == 'eqArr': return '; '.join(math(x).strip() for x in e.findall(M + 'e'))
    if tag == 'func': return f"{part('fName')} {part('e')}"
    if tag == 'm': return '[' + '; '.join(' '.join(math(c).strip() for c in row.findall(M + 'e')) for row in e.findall(M + 'mr')) + ']'
    return ''.join(math(x) for x in e if not x.tag.endswith('Pr'))

def words(e, text, breaks='\n', picture=''):
    """The text in e, in order. text: the tag that holds words. Equations are written out, and what Office keeps twice for old versions is read once."""
    out = []
    for x in e:
        if x.tag in (M + 'oMath', M + 'oMathPara'): out.append(' ' + math(x).strip() + ' ')
        elif x.tag == text: out.append(x.text or '')
        elif x.tag == W + 'tab': out.append('\t')
        elif x.tag in (W + 'br', A + 'br'): out.append(breaks)
        elif x.tag.endswith('}Fallback'): continue
        else: out.append((picture if x.tag.endswith('}blip') else '') + words(x, text, breaks, picture))
    return ''.join(out)

def typed(path):
    """A text file, whatever program saved it. (text, note)"""
    raw = path.read_bytes()
    for mark, code in ((b'\xef\xbb\xbf', 'utf-8-sig'), (b'\xff\xfe', 'utf-16'), (b'\xfe\xff', 'utf-16')):
        if raw.startswith(mark): return raw.decode(code, 'replace'), 'text'
    try: return raw.decode('utf-8'), 'text'
    except UnicodeDecodeError: pass
    arabic = raw.decode('cp1256', 'replace'); letters = len(re.findall(r'[\u0621-\u064a]{2,}', arabic)); code = 'cp1256' if letters > len(re.findall(r'[A-Za-z]{2,}', arabic)) else 'cp1252'          # the old Windows code pages for Arabic and for Western Europe
    return raw.decode(code, 'replace'), f'text, not in UTF-8. Read as {code}: check that the words are right'

BULLET = '•●▪■◦‣⁃§❖➢➤✓✔'
def strong(colour):
    """Clearly a colour, not black, grey or a very dark tint."""
    return colour is not None and max(colour >> 16, colour >> 8 & 255, colour & 255) - min(colour >> 16, colour >> 8 & 255, colour & 255) > 110

def highlights(lines):
    """lines: (page, [(text, colour)]). A colour counts when it stands beside another colour in the same line, on several pages: a title or a link list in one colour does not."""
    pages = {p for p, _ in lines}; mixed = {}
    for p, spans in lines:
        found = {c for t, c in spans if t.strip()}
        for c in found: len(found) > 1 and strong(c) and mixed.setdefault(c, set()).add(p)
    chosen = {c for c, on in mixed.items() if len(on) >= max(3, len(pages) * .08)}; out = {}
    for p, spans in lines:
        run = ''.join(t if c in chosen or not t.strip() else '\0' for t, c in spans)              # what stands between two coloured pieces becomes a break
        text = ' | '.join(x for x in (re.sub(r'\s+', ' ', x).strip(f' {BULLET}') for x in run.split('\0')) if re.search(r'\w', x))
        if text: out.setdefault(p, []).append(text)
    names = ', '.join(f'#{c:06x}' for c in sorted(chosen))
    return f'Words in colour ({names}). They are a hint about what matters, not proof.\n' + '\n'.join(f'{p}: ' + ' / '.join(l) for p, l in out.items()) if out else ''

def printed(lines):
    """The number that is printed on a slide: a number alone in its first or last line. What the instructor said stands below it and does not count."""
    lines = [l for l in lines if '[notes]' not in l]
    return next((int(l) for l in (l.strip(f' {BULLET}') for l in lines[:1] + lines[-1:]) if l.isdigit() and int(l) < 2000), None)

def numbers(pages):
    """The number of each slide, as students see it: the one that is printed on it. [(number, sure)]. Not sure: nothing is printed there, and its place leaves more than one. Without printed numbers, or when they begin again in the middle, it is the place in the file, and not sure where another one is printed."""
    there_is = [printed(lines) for _, lines in pages]; known = [p for p in there_is if p is not None]
    if len(known) <= len(pages) * .6 or known != sorted(known): return [(n, p in (None, n)) for (n, _), p in zip(pages, there_is)]
    there = [i for i, p in enumerate(there_is) if p is not None]; out = []
    for i, p in enumerate(there_is):
        a, b = max((x for x in there if x < i), default=None), min((x for x in there if x > i), default=None)
        if p is not None: out.append((p, True))
        elif a is None: out.append((there_is[b] - (b - i), False))                            # before the first one
        else: out.append((there_is[a] + i - a, b is not None and there_is[b] - there_is[a] == b - a))          # between 14 and 16 there is only one that it can be
    return [(max(n, 0), sure) for n, sure in out]                                              # 0: before slide 1, such as two pages with a title

def tidy(pages):
    """pages: [(number, [lines])], all of them. Gives back the same list without headers, footers and page numbers, and with the numbers that are printed on the slides: those are what students see."""
    pages = [(n, [l.strip() for l in lines if l.strip()]) for n, lines in pages]; same = lambda l: re.sub(r'\d+', '#', l)
    # a footer or a header stands on many pages. The same words with another number are one only when that is the number of the page: "Question 3" stays
    exact = Counter(l for _, lines in pages for l in set(lines)); often = Counter(l for _, lines in pages for l in {same(l) for l in lines}); limit = max(4, len(pages) * .35)
    count = numbers(pages); shown = [printed(lines) for _, lines in pages]
    def drop(l, i, p, n, last):
        if (i in (0, last) and l.strip(f' {BULLET}').isdigit() and int(l.strip(f' {BULLET}')) == p) or re.search(r'©|\bcopyright\b|all rights reserved', l, re.I): return True
        if l in BULLET or '[notes]' in l or '. ' in l: return False                         # a footer is not a sentence, and what the instructor said is never one
        many = max(4, len(pages) * .8) if i < 4 else limit                                 # near the top it is a title or a section, which may repeat
        counted = {str(x) for x in (p, n) if x is not None} & set(re.findall(r'\d+', l)) and not re.search(r'\b(question|problem|exercise|task|example|topic|chapter|part|q)\b|سؤال|تمرين', l, re.I)
        return exact[l] >= many or bool(counted and often[same(l)] >= many)
    return [(here, [l for i, l in enumerate(lines) if not drop(l, i, p, n, sum('[notes]' not in l for l in lines) - 1)]) for (n, lines), p, (here, _) in zip(pages, shown, count)]

def draft(title, pages, kind):
    """Joins what a PDF tears apart. A first draft: tables and pictures still need a human or an agent."""
    clean = tidy(pages)
    out = [f'# {title}']
    for i, (n, lines) in enumerate(clean):
        if not lines: continue
        head, rest = '', lines
        if kind == 'Slide' and lines[0][:1] not in BULLET and len(lines[0]) < 80:
            near = [clean[j][1][0] for j in (i - 1, i + 1) if 0 <= j < len(clean) and clean[j][1]]
            two = len(lines) > 2 and lines[0] in near and lines[1][:1] not in BULLET and len(lines[1]) < 80            # "Access Control" on five slides is the section, the line below it the title
            head, rest = (f'{lines[0]}: {lines[1]}', lines[2:]) if two else (lines[0], lines[1:])
        text = []; dot = False
        for l in rest:
            if l in BULLET or l in ('-', '–', 'o'): dot = True; continue
            starts = dot or l[0] in BULLET; l = l.lstrip(BULLET + ' '); own = re.match(r'^(\d+[.)]|Step ?\d|[A-Za-z][.)] |Note\b|\S+(\([\w-]+\))?[#>$] ?\S)', l)
            if starts: text.append('- ' + l)
            elif own or not text or (re.search(r'[.:;?!]$', text[-1]) and not l[0].islower()) or (len(text[-1]) < 45 and l[0].isupper() and not text[-1].startswith('- ')): text.append(l)
            else: text[-1] += ' ' + l
            dot = False
        out.append(f'## {f"{kind} {n}" if n else f"Before {kind.lower()} 1"}{": " + head if head else ""}\n' + '\n'.join(text))
    return '\n\n'.join(out) + '\n'

def pdf(path, pages):
    try: import pymupdf
    except ImportError: raise RuntimeError('install pymupdf first: pip install pymupdf')
    out, scanned, lines, plain, shown = [], 0, [], [], []
    with pymupdf.open(path) as doc:
        wide = sum(p.rect.width > p.rect.height for p in doc) > len(doc) / 2; seen = Counter(i['xref'] for p in doc for i in p.get_image_info(xrefs=True))
        for i, page in enumerate(doc, 1):
            text = page.get_text().strip(); plain.append((i, text.split('\n')))
            if len(text) < 30: scanned += 1; text += '\n[little or no text: read the page picture]'
            pages.mkdir(parents=True, exist_ok=True); page.get_pixmap(dpi=110).save(pages / f'{i:0{max(2, len(str(len(doc))))}}.png')
            out.append(f'\n## Page {i}\n{text}'); size = abs(page.rect.width * page.rect.height)
            for block in page.get_text('dict')['blocks']: lines += [(i, [(s['text'], s['color']) for s in l['spans']]) for l in block.get('lines', [])]
            if any(seen[p['xref']] < max(3, len(doc) * .3) and abs((p['bbox'][2] - p['bbox'][0]) * (p['bbox'][3] - p['bbox'][1])) > size * .06 for p in page.get_image_info(xrefs=True)): shown.append(i)
    note = f'{len(out)} pages' + (f', {scanned} look scanned' if scanned else '') + (f'; pictures worth opening: {ranges(shown)}' if shown and len(shown) < len(out) else '; a picture on every page: open them' if shown else '')
    return '\n'.join(out), note, highlights(lines), draft(path.stem, plain, 'Slide' if wide else 'Page') if scanned < len(out) / 2 else ''

def ranges(n):
    """[1, 2, 3, 7] is "1–3, 7"."""
    parts = []
    for x in n:
        if parts and x == parts[-1][1] + 1: parts[-1][1] = x
        else: parts.append([x, x])
    return ', '.join(str(a) if a == b else f'{a}–{b}' for a, b in parts)

def media(z, prefix, pages):
    names = [n for n in z.namelist() if n.startswith(prefix) and Path(n).suffix.lower() in ('.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.tif', '.tiff')]
    for n in names: pages.mkdir(parents=True, exist_ok=True); (pages / Path(n).name).write_bytes(z.read(n))
    lost = [n for n in z.namelist() if n.startswith(prefix) and Path(n).suffix.lower() in ('.emf', '.wmf', '.wdp')]
    return f'{len(names)} pictures' + (f' ({len(lost)} more in an old Office format: open the file to see them)' if lost else '')

def docx(path, pages):
    line = lambda p: re.sub(r'(?<=\S) {2,}', ' ', words(p, W + 't', picture='[picture]'))
    out = []
    with zipfile.ZipFile(path) as z:
        for el in ET.fromstring(z.read('word/document.xml')).find(W + 'body'):
            if el.tag == W + 'tbl': out += [' | '.join(' '.join(line(p) for p in c.iter(W + 'p')).strip() for c in r.iter(W + 'tc')) for r in el.iter(W + 'tr')]
            else: out.append(line(el))
        for part, name in (('word/footnotes.xml', 'Footnotes'), ('word/endnotes.xml', 'Endnotes')):
            notes = [t for t in (line(x).strip() for x in ET.fromstring(z.read(part))) if t] if part in z.namelist() else []
            if notes: out += [f'\n[{name}]', *notes]
        n = media(z, 'word/media/', pages)
    return '\n'.join(out), n

def pptx(path, pages, plain=None):
    """plain: an empty list, which then gets the lines of each slide. pages None: without the pictures in the file."""
    out, lines, shown, noted = [], [], [], 0; plain = [] if plain is None else plain
    theme = {}
    def colour(run):
        fill = run.find(f'{A}rPr/{A}solidFill'); c = fill.find(A + 'srgbClr') if fill is not None else None; named = fill.find(A + 'schemeClr') if fill is not None else None
        value = c.get('val', '') if c is not None else theme.get({'tx1': 'dk1', 'bg1': 'lt1', 'tx2': 'dk2', 'bg2': 'lt2'}.get(named.get('val'), named.get('val')), '') if named is not None else ''          # the colours of the ribbon are names: accent2
        return int(value, 16) if re.fullmatch(r'[0-9A-Fa-f]{6}', value) else None
    def links(z, part):
        rels = re.sub(r'([^/]+)$', r'_rels/\1.rels', part)
        return {r.get('Id'): (r.get('Type', '').rsplit('/', 1)[-1], posixpath.normpath(posixpath.join(posixpath.dirname(part), r.get('Target', ''))) if not r.get('Target', '').startswith('/') else r.get('Target')[1:]) for r in ET.fromstring(z.read(rels))} if rels in z.namelist() else {}
    def inside(e):
        """The lines of a slide: a row of a table is one line, as in Word."""
        for x in e:
            if x.tag.endswith('}Fallback'): continue
            if x.tag == A + 'tr': yield ' | '.join(' '.join(words(p, A + 't', ' ') for p in c.iter(A + 'p')).strip() for c in x.findall(A + 'tc'))
            elif x.tag == A + 'p': yield re.sub(r'(?<=\S) {2,}', ' ', words(x, A + 't', ' '))
            else: yield from inside(x)
    with zipfile.ZipFile(path) as z:
        files = sorted((n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)), key=number)
        try:                                                                                  # the order in which they are shown. The numbers in the names of the files are the order in which they were made
            where = links(z, 'ppt/presentation.xml'); shown_order = [where[s.get(R + 'id')][1] for s in ET.fromstring(z.read('ppt/presentation.xml')).iter() if s.tag.endswith('}sldId')]
            if set(shown_order) <= set(files) and shown_order: files = shown_order
        except (KeyError, ET.ParseError, TypeError, AttributeError): pass
        try:                                                                                  # what the names of colours mean in this file
            look = next((n for n in z.namelist() if re.fullmatch(r'ppt/theme/theme1\.xml', n)), None)
            if look: theme.update({c.tag.replace(A, ''): next((x.get('val') or x.get('lastClr') if x.tag == A + 'srgbClr' else x.get('lastClr', '') for x in c), '') for c in ET.fromstring(z.read(look)).find(f'{A}themeElements/{A}clrScheme')})
        except (KeyError, ET.ParseError, TypeError, AttributeError): pass
        for at, n in enumerate(files, 1):
            root = ET.fromstring(z.read(n)); text = list(inside(root))
            beside = links(z, n) or {'': ('notesSlide', f'ppt/notesSlides/notesSlide{number(n)}.xml')}
            for kind, target in beside.values():
                if kind == 'notesSlide' and target in z.namelist():
                    said = ' '.join(t.strip() for sp in ET.fromstring(z.read(target)).iter() if sp.tag.endswith('}sp') and not any(p.tag.endswith('}ph') and p.get('type') in ('sldNum', 'sldImg', 'hdr', 'ftr', 'dt') for p in sp.iter()) for t in inside(sp) if t.strip())
                    if said: text.append('[notes] ' + said); noted += 1
            plain.append((at, [('• ' + t if i else t) for i, t in enumerate(t for t in text if t.strip())]))
            lines += [(at, [(''.join(t.text or '' for t in r.iter(A + 't')), colour(r)) for r in p.iter(A + 'r')]) for p in root.iter(A + 'p')]
            if any(e.tag.endswith('}blip') for e in root.iter()): text.append('[picture]'); shown.append(at)
            out.append(f'\n## Slide {at}\n' + '\n'.join(t for t in text if t.strip()))
        n = media(z, 'ppt/media/', pages) if pages else ''
    return '\n'.join(out), f'{len(out)} slides, {n}' + (f' on slides {ranges(shown)}' if shown else '') + (f', speaker notes on {noted}' if noted else ''), highlights(lines), draft(path.stem, plain, 'Slide')

def read(job):
    path, pages, kind = job
    try: found = {'.pdf': pdf, '.docx': docx, '.pptx': pptx}[kind](path, pages) if kind in ('.pdf', '.docx', '.pptx') else typed(path)
    except Exception as e: return None, str(e), '', ''
    return (*found, '', '')[:4]

def main(source, output):
    (output / 'text').mkdir(parents=True, exist_ok=True); skipped, used, jobs, coloured = [], set(), [], []
    for path in sorted(p for p in source.rglob('*') if p.is_file() and not p.name.startswith('~$')):
        kind = path.suffix.lower()
        if kind not in ('.pdf', '.docx', '.pptx', '.md', '.txt'): skipped.append(str(path.relative_to(source))); continue
        name = re.sub(r'[^\w-]+', '_', path.stem)
        while name.lower() in used: name += '_2'                                              # Windows and macOS don't tell Lecture1 from lecture1
        used.add(name.lower()); jobs.append((path, output / 'pages' / name, kind))
    def save(folder, name, text): (output / folder).mkdir(exist_ok=True); (output / folder / name).write_text(text, 'utf-8')
    with ProcessPoolExecutor(min(4, len(jobs) or 1)) as pool:                              # several files at once: drawing the pages is what takes time
        for (path, pages, _), (text, note, bright, source_file) in zip(jobs, pool.map(read, jobs)):
            shown = path.relative_to(source)
            if text is None: skipped.append(f'{shown} ({note})'); continue
            save('text', f'{pages.name}.txt', text); print(f'{shown}: {note}, {len(text.split())} words')
            if bright: save('highlights', f'{pages.name}.txt', bright); coloured.append(str(shown))
            if source_file: save('knowledge', f'{pages.name}.md', source_file)
    if coloured: print('\nThe instructor put words in colour here. Read highlights/ before you decide what matters:\n  ' + '\n  '.join(coloured))
    if skipped: print('\nNOT read, open these another way:\n  ' + '\n  '.join(skipped))

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
