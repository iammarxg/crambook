"""Reads course files into text and page pictures.

    python material.py <folder> <output folder>

PDF, DOCX, PPTX, MD and TXT, in subfolders too. Writes text/<name>.txt (with "## Page 4" or "## Slide 4"
headings) and pictures in pages/<name>/. Prints what it could not read. PDFs need: pip install pymupdf
Old .ppt files, and pictures of slides, need slides.ps1. The source folder is never changed.
"""
import re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
number = lambda s: int(re.search(r'(\d+)\.\w+$', s).group(1))

def pdf(path, pages):
    try: import pymupdf
    except ImportError: raise RuntimeError('install pymupdf first: pip install pymupdf')
    out, scanned = [], 0
    with pymupdf.open(path) as doc:
        for i, page in enumerate(doc, 1):
            text = page.get_text().strip()
            if len(text) < 30: scanned += 1; text += '\n[little or no text: read the page picture]'
            pages.mkdir(parents=True, exist_ok=True); page.get_pixmap(dpi=110).save(pages / f'{i:02}.png')
            out.append(f'\n## Page {i}\n{text}')
    return '\n'.join(out), f'{len(out)} pages' + (f', {scanned} look scanned' if scanned else '')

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
    out = []
    with zipfile.ZipFile(path) as z:
        for n in sorted((n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)), key=number):
            root = ET.fromstring(z.read(n))
            text = [''.join(t.text or '' for t in p.iter(A + 't')) for p in root.iter(A + 'p')]
            if any(e.tag.endswith('}blip') for e in root.iter()): text.append('[picture]')
            out.append(f'\n## Slide {number(n)}\n' + '\n'.join(t for t in text if t.strip()))
        n = media(z, 'ppt/media/', pages)
    return '\n'.join(out), f'{len(out)} slides, {n} pictures'

def main(source, output):
    read = {'.pdf': pdf, '.docx': docx, '.pptx': pptx, '.md': None, '.txt': None}
    (output / 'text').mkdir(parents=True, exist_ok=True); skipped, used = [], set()
    for path in sorted(p for p in source.rglob('*') if p.is_file() and not p.name.startswith('~$')):
        kind = path.suffix.lower(); shown = path.relative_to(source)
        if kind not in read: skipped.append(str(shown)); continue
        name = re.sub(r'[^\w-]+', '_', path.stem)
        while name in used: name += '_2'
        used.add(name)
        try: text, note = read[kind](path, output / 'pages' / name) if read[kind] else (path.read_text('utf-8', 'replace'), 'text')
        except Exception as e: skipped.append(f'{shown} ({e})'); continue
        (output / 'text' / f'{name}.txt').write_text(text, 'utf-8'); print(f'{shown}: {note}, {len(text.split())} words')
    if skipped: print('\nNOT read, open these another way:\n  ' + '\n  '.join(skipped))

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
