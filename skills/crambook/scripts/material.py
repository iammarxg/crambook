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
import re, sys, zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from xml.etree import ElementTree as ET

A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
number = lambda s: int(re.search(r'(\d+)\.\w+$', s).group(1))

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

def draft(title, pages, kind):
    """pages: [(number, [lines])]. Joins what a PDF tears apart. A first draft: tables and pictures still need a human or an agent."""
    pages = [(n, [l.strip() for l in lines if l.strip()]) for n, lines in pages]; same = lambda l: re.sub(r'\d+', '#', l)
    often = Counter(l for _, lines in pages for l in {same(l) for l in lines}); limit = max(4, len(pages) * .35)
    printed = [next((int(l) for l in lines[:1] + lines[-1:] if l.isdigit() and int(l) < 2000), None) for _, lines in pages]; known = [p for p in printed if p is not None]
    use = len(known) > len(pages) * .6 and known == sorted(known)                       # the numbers on the slides themselves: those are what students see
    def drop(l, i, p): return (l.isdigit() and int(l) == p) or bool(re.search(r'©|\bcopyright\b|all rights reserved', l, re.I)) or (l not in BULLET and often[same(l)] >= (len(pages) * .8 if i < 4 else limit))      # near the top it is a title or a section, which may repeat
    clean = [(p if use and p is not None else n, [l for i, l in enumerate(lines) if not drop(l, i, p)]) for (n, lines), p in zip(pages, printed)]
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
        out.append(f'## {kind} {n}{": " + head if head else ""}\n' + '\n'.join(text))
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
            pages.mkdir(parents=True, exist_ok=True); page.get_pixmap(dpi=110).save(pages / f'{i:02}.png')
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
    names = [n for n in z.namelist() if n.startswith(prefix) and Path(n).suffix.lower() in ('.png', '.jpg', '.jpeg', '.gif', '.bmp')]
    for n in names: pages.mkdir(parents=True, exist_ok=True); (pages / Path(n).name).write_bytes(z.read(n))
    return len(names)

def docx(path, pages):
    line = lambda p: ''.join(t.text or '' if t.tag == W + 't' else '\t' if t.tag == W + 'tab' else '\n' if t.tag == W + 'br' else '[picture]' if t.tag.endswith('}blip') else '' for t in p.iter())
    out = []
    with zipfile.ZipFile(path) as z:
        for el in ET.fromstring(z.read('word/document.xml')).find(W + 'body'):
            if el.tag == W + 'tbl': out += [' | '.join(' '.join(line(p) for p in c.iter(W + 'p')).strip() for c in r.iter(W + 'tc')) for r in el.iter(W + 'tr')]
            else: out.append(line(el))
        n = media(z, 'word/media/', pages)
    return '\n'.join(out), f'{n} pictures'

def pptx(path, pages):
    out, lines, plain, shown = [], [], [], []
    def colour(run):
        c = run.find(f'{A}rPr/{A}solidFill/{A}srgbClr'); return int(c.get('val'), 16) if c is not None and re.fullmatch(r'[0-9A-Fa-f]{6}', c.get('val', '')) else None
    with zipfile.ZipFile(path) as z:
        for n in sorted((n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)), key=number):
            root = ET.fromstring(z.read(n)); at = number(n)
            text = [''.join(t.text or '' for t in p.iter(A + 't')) for p in root.iter(A + 'p')]; plain.append((at, [('• ' + t if i else t) for i, t in enumerate(t for t in text if t.strip())]))
            lines += [(at, [(''.join(t.text or '' for t in r.iter(A + 't')), colour(r)) for r in p.iter(A + 'r')]) for p in root.iter(A + 'p')]
            if any(e.tag.endswith('}blip') for e in root.iter()): text.append('[picture]'); shown.append(at)
            out.append(f'\n## Slide {at}\n' + '\n'.join(t for t in text if t.strip()))
        n = media(z, 'ppt/media/', pages)
    return '\n'.join(out), f'{len(out)} slides, {n} pictures' + (f' on slides {ranges(shown)}' if shown else ''), highlights(lines), draft(path.stem, plain, 'Slide')

def read(job):
    path, pages, kind = job
    try: found = {'.pdf': pdf, '.docx': docx, '.pptx': pptx}[kind](path, pages) if kind in ('.pdf', '.docx', '.pptx') else (path.read_text('utf-8', 'replace'), 'text')
    except Exception as e: return None, str(e), '', ''
    return (*found, '', '')[:4]

def main(source, output):
    (output / 'text').mkdir(parents=True, exist_ok=True); skipped, used, jobs, coloured = [], set(), [], []
    for path in sorted(p for p in source.rglob('*') if p.is_file() and not p.name.startswith('~$')):
        kind = path.suffix.lower()
        if kind not in ('.pdf', '.docx', '.pptx', '.md', '.txt'): skipped.append(str(path.relative_to(source))); continue
        name = re.sub(r'[^\w-]+', '_', path.stem)
        while name in used: name += '_2'
        used.add(name); jobs.append((path, output / 'pages' / name, kind))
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
