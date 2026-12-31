"""Makes the pages of a real past paper ready for the site, where students write on them: from a PDF, a scan or photos.

    pip install pymupdf pillow numpy
    python papers.py look "<paper.pdf, photo or folder with photos>" <scratch>/look        # one numbered picture per page, with a grid to read positions from
    python papers.py make "<the same>" <site folder> <id> [--pages 3,1,2] [--corners corners.json] [--erase blue] [--grey] [--answers]

make writes public/course/papers/<id>/01.webp and so on, and prints what goes into public/course/originals.js.

--pages     which pages, in the order of the paper. Photos in a shared PDF are often mixed up or there twice.
            A page may be cut: 13:0-55 is page 13 from 0 to 55 percent of its height, without what stands below (a name, a greeting)
--corners   for photos: a JSON file with the four corners of the sheet for each page, top left, top right, bottom right, bottom left, in thousandths of the picture, as on the
            grid: {"1": [[60, 80], [940, 70], [960, 930], [40, 950]]}. The sheet is made straight and what lies around it (hands, a table, people) is gone.
            A bent sheet: {"1": {"top": [[60, 80], [500, 60], [940, 70]], "bottom": [[40, 950], [500, 970], [960, 930]]}}, three to five points from left to right
            "all" instead of a page number is for every page that has no corners of its own.
            "blank": [[0, 600, 90, 760]] beside them, or alone, makes parts of the finished page white, such as a thumb or a name: left, top, right, bottom in thousandths of that page,
            or [[x, y], [x, y], [x, y]] for a slanted part. "shape": 1.41 is the height for a width of 1, when a page comes out too tall or too flat
            "write": [[880, 30, "resolve conflicts"]] puts words that the photo cut off on the finished page, in blue: left edge, middle of the line, words, and if you like the size of the letters,
            all in thousandths. "room": 150 first makes the page wider on the right. Only words you are more than 90% sure of. For the others write nothing, no "[cut off]" either
--erase     blue, red, green or several: takes out what was written on the sheet with that pen, so the paper is empty again
--grey      for a paper that was printed in black: takes yellow light and coloured shadows out of a photo
--answers   keeps notes that were typed or drawn into the PDF afterwards. Without it they are left out, because students should find the answers themselves
Nothing about the camera, the place or the author is kept in the new files.
"""
import json, re, shutil, sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
except ImportError: sys.exit('First: pip install pymupdf pillow numpy')
sys.stdout.reconfigure(encoding='utf-8')
WIDE, PHOTOS = 1600, {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'}

def pages(source, answers=False):
    """Every page as a picture, one after the other: (number, picture)."""
    source = Path(source)
    if source.suffix.lower() == '.pdf':
        try: import pymupdf; doc = pymupdf.open(source)
        except ImportError: sys.exit('First: pip install pymupdf')
        except Exception as e: sys.exit(f'{source.name} could not be opened: {e}')
        if doc.needs_pass: sys.exit(f'{source.name} needs a password. Ask the user to save it without one.')
        for n, page in enumerate(doc, 1):
            pic = page.get_pixmap(dpi=min(400, round(72 * 2000 / page.rect.width)), annots=answers); yield n, Image.frombytes('RGB', (pic.width, pic.height), pic.samples)
        return
    in_order = lambda f: [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', f.name)]                    # page2 before page10
    files = sorted((f for f in source.iterdir() if f.suffix.lower() in PHOTOS), key=in_order) if source.is_dir() else [source]
    left = sorted(f.name for f in source.iterdir() if f.is_file() and f not in files) if source.is_dir() else []
    if files and left: print(f"NOT used: {', '.join(left)}." + (' An iPhone photo (.heic) has to be saved as .jpg first.' if any(f.lower().endswith(('.heic', '.heif')) for f in left) else ''))
    if not files: sys.exit(f'There is no PDF or photo in {source}. An iPhone photo (.heic) has to be saved as .jpg first.')
    for n, f in enumerate(files, 1):
        try: pic = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
        except (OSError, ValueError): sys.exit(f'{f.name} is not a picture that can be read.')
        yield n, pic

def flat(pic, spot):
    """The sheet cut out of a photo and made straight."""
    curves = spot if isinstance(spot, dict) else {'top': spot[:2], 'bottom': [spot[3], spot[2]]}
    size = np.array(pic.size) / 1000; top, bottom = (np.array(curves[k], float) * size for k in ('top', 'bottom'))
    tl, tr, br, bl = top[0], top[-1], bottom[-1], bottom[0]
    # the four corners give the view of the camera (a homography), the points between them how the sheet bends
    rows, right = [], []
    for (u, v), (x, y) in zip([(0, 0), (1, 0), (1, 1), (0, 1)], [tl, tr, br, bl]): rows += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]; right += [x, y]
    m = np.append(np.linalg.solve(np.array(rows), np.array(right)), 1).reshape(3, 3)
    wide = max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl)); shape = max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr)) / wide
    shape = 1.4142 if 1.15 < shape < 1.7 else .7071 if .6 < shape < .85 else shape    # nearly always A4, seen at an angle
    shape = curves.get('shape', shape)
    w = int(min(WIDE, max(1200, wide * 1.6))); high = int(w * shape); v, u = np.meshgrid((np.arange(high) + .5) / high, (np.arange(w) + .5) / w, indexing='ij')
    down = m[2, 0] * u + m[2, 1] * v + 1; at = [(m[k, 0] * u + m[k, 1] * v + m[k, 2]) / down for k in (0, 1)]
    for points, share in ((top, 1 - v), (bottom, v)):
        if len(points) < 3: continue
        line = points[-1] - points[0]; far = np.linalg.norm(line); line = line / far; side = np.array([-line[1], line[0]]); along, off = (points - points[0]) @ line / far, (points - points[0]) @ side
        bend = np.polynomial.Polynomial.fit(along, off, min(4, len(points) - 1), w=[9, *[1] * (len(points) - 2), 9])
        edge = m @ np.array([u[0], np.full(w, 0. if points is top else 1.), np.ones(w)]); edge = (edge[:2] / edge[2]).T; push = bend(np.clip((edge - points[0]) @ line / far, 0, 1))
        for k in (0, 1): at[k] = at[k] + push[None, :] * side[k] * share
    grow = 3 if pic.width < 1500 else 1; big = np.asarray(pic.resize((pic.width * grow, pic.height * grow), Image.LANCZOS), np.float32); H, W = big.shape[:2]
    x, y = np.clip(at[0] * grow, 0, W - 1.001), np.clip(at[1] * grow, 0, H - 1.001); a, b = x.astype(int), y.astype(int); p, q = (x - a)[..., None], (y - b)[..., None]
    out = (big[b, a] * (1 - p) + big[b, a + 1] * p) * (1 - q) + (big[b + 1, a] * (1 - p) + big[b + 1, a + 1] * p) * q
    out[(at[0] < 0) | (at[0] * grow > W) | (at[1] < 0) | (at[1] * grow > H)] = np.percentile(out, 80, (0, 1))            # the sheet goes on outside the photo
    return Image.fromarray(out.astype(np.uint8))

def level(pic):
    """Printed lines that still climb or fall somewhere on the page are made level. How much is measured on the print itself, strip by strip."""
    small = pic.convert('L').resize((800, round(800 * pic.height / pic.width)), Image.BOX); ink = np.asarray(small.filter(ImageFilter.GaussianBlur(9)), np.float32) - np.asarray(small, np.float32)
    ink = np.clip(ink, 0, 60)[:, 64:744]; ink[ink < 12] = 0; H, W = ink.shape; tall = H // 18 * 2; slopes = np.linspace(-.08, .08, 65); found = []
    for mid in range(tall // 2, H - tall // 2, tall // 2):
        strip = ink[mid - tall // 2:mid + tall // 2]; score = []
        for s in slopes:
            sums = np.zeros(tall + 80)
            for c in range(0, W, 17): sums[40 - round(s * (c - W / 2)):][:tall] += strip[:, c:c + 17].sum(1)
            score.append((np.diff(sums) ** 2).sum())
        best = int(np.argmax(score))
        if 0 < best < 64 and score[best] > 1.25 * np.median(score) and strip.sum() > 9000: found.append((mid / H, slopes[best], min(4, score[best] / np.median(score))))
    if len(found) < 2: return pic
    at, slope, trust = (np.array(x) for x in zip(*found)); rows = (np.arange(pic.height) + .5) / pic.height; near = np.exp(-((rows[:, None] - at) / .07) ** 2) * trust + 1e-9 * trust * np.exp(-abs(rows[:, None] - at))
    tilt = (near * slope).sum(1) / near.sum(1); src = np.asarray(pic, np.float32); y, x = np.mgrid[0:pic.height, 0:pic.width]; y = np.clip(y + tilt[:, None] * (x - pic.width / 2), 0, pic.height - 1.001); a = y.astype(int); q = (y - a)[..., None]
    return Image.fromarray((src[a, x] * (1 - q) + src[a + 1, x] * q).astype(np.uint8))

def paper(pic, erase=(), grey=False):
    """Shadows out, paper white, print dark. Pictures on the sheet keep their greys."""
    def lit(look, wide, least):                                                       # how bright the empty paper is around each point: first the light in the room, then what is left of a shadow
        light = Image.fromarray(np.clip(look, 0, 255).astype(np.uint8)).resize((max(1, pic.width // 12), max(1, pic.height // 12)), Image.BOX).filter(ImageFilter.MedianFilter(3))
        for _ in range(wide): light = light.filter(ImageFilter.MaxFilter(5))
        return look / np.maximum(np.asarray(light.filter(ImageFilter.GaussianBlur(wide * 1.6)).resize(pic.size, Image.BICUBIC), np.float32), least)
    look = lit(lit(np.asarray(pic, np.float32), 3, 40) * 235, 2, 130)
    if erase:
        r, g, b = look[..., 0], look[..., 1], look[..., 2]; pen = np.zeros(r.shape, bool)
        if 'blue' in erase: pen |= (b - r > .055) & (b >= g)
        if 'red' in erase: pen |= (r - g > .12) & (r - b > .08)
        if 'green' in erase: pen |= (g - r > .055) & (g - b > .0)
        mask = Image.fromarray((pen * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(1.5)); keep = (np.asarray(mask, np.float32) / 255)[..., None]; look = look * (1 - keep) + keep
    out = np.clip((look - .30) / (.88 - .30), 0, 1) ** 1.6; plain = out.mean(-1, keepdims=True)
    out = np.where(out.max(-1, keepdims=True) - out.min(-1, keepdims=True) < (9 if grey else .14), plain, out)                         # paper and print without a tint, coloured things stay
    return Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(2, 60, 3))

def letters(size):
    """A font like the one of a printed paper, on Windows, a Mac or Linux."""
    for name in ('times.ttf', 'Times New Roman.ttf', 'LiberationSerif-Regular.ttf', 'DejaVuSerif.ttf'):
        try: return ImageFont.truetype(name, size)
        except OSError: pass
    return ImageFont.load_default(size)

RIGHT_TO_LEFT = re.compile(r'[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]')
def put(pic, x, y, words, size):
    """Words in blue, (x, y) is the left edge and the middle of the line. Arabic and Hebrew need joined letters and run from the right, which Pillow often can't do, so PyMuPDF draws them."""
    if not RIGHT_TO_LEFT.search(words): return ImageDraw.Draw(pic).text((x, y), words, font=letters(size), fill=(38, 62, 190), anchor='lm')
    import html, pymupdf
    wide, high = len(words) * size + 40, size * 3; doc = pymupdf.open(); page = doc.new_page(width=wide, height=high)
    page.insert_htmlbox(pymupdf.Rect(0, 0, wide, high), f'<p dir="rtl" style="margin:0;font-size:{size}px;color:rgb(38,62,190);text-align:right">{html.escape(words)}</p>')
    shot = page.get_pixmap(alpha=True); one = Image.frombytes('RGBA', (shot.width, shot.height), shot.samples); one = one.crop(one.getbbox())
    pic.paste(one, (round(x), round(y - one.height / 2)), one)

def look(source, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True); n = 0
    for n, pic in pages(source):
        pic.thumbnail((1000, 1400)); d = ImageDraw.Draw(pic)
        for k in range(1, 10):
            x, y = pic.width * k // 10, pic.height * k // 10; d.line([(x, 0), (x, pic.height)], '#e00', 1); d.line([(0, y), (pic.width, y)], '#e00', 1)
            d.rectangle([x + 1, 0, x + 25, 12], '#e00'); d.text((x + 3, 0), str(k * 100), '#fff'); d.rectangle([0, y + 1, 24, y + 13], '#e00'); d.text((2, y + 1), str(k * 100), '#fff')
        pic.save(out / f'{n:02}.jpg', quality=88)
    print(f'{n} pages in {out}. Open them all. Note: the right order, pages that are there twice or are no paper at all, handwriting, and names, people or hands that must not be on the site.')

def make(source, site, name, *rest):
    def flag(k):
        if k not in rest: return ''
        at = rest.index(k) + 1
        if at >= len(rest) or rest[at].startswith('--'): sys.exit(f'{k} needs something behind it. See: python papers.py')
        return rest[at]
    folder = Path(site) / 'public/course/papers' / name
    if not (Path(site) / 'public/course/course.js').exists(): sys.exit(f'{site} is not a study site.')
    corners = json.loads(Path(flag('--corners')).read_text('utf-8')) if flag('--corners') else {}; erase = {k for k in ('blue', 'red', 'green') if k in flag('--erase')}
    all_pages = dict(pages(source, '--answers' in rest)); wanted = flag('--pages').split(',') if flag('--pages') else [str(n) for n in all_pages]
    corners = {str(int(k)) if k.isdigit() else k: v for k, v in corners.items()}
    # everything that was asked for is there? Only then the pages from before go
    for want in wanted:
        n, _, part = want.strip().partition(':')
        if not n.isdigit() or int(n) not in all_pages: sys.exit(f'There is no page {n}. The paper has {len(all_pages)}. Nothing was changed.')
        if part and not (re.fullmatch(r'\d+(\.\d+)?-\d+(\.\d+)?', part) and 0 <= float(part.split('-')[0]) < float(part.split('-')[1]) <= 100): sys.exit(f'{want}: write a part of a page as 13:0-55, from the top down, in percent. Nothing was changed.')
    # the new pages are made beside the old ones, and take their place only when all of them are fine
    fresh = folder.with_name(folder.name + '.new'); shutil.rmtree(fresh, ignore_errors=True); fresh.mkdir(parents=True); lines, total = [], 0
    for i, want in enumerate(wanted, 1):
        n, _, part = want.strip().partition(':'); pic = all_pages[int(n)]; spot = corners.get(str(int(n)), corners.get('all'))
        if part: a, b = (float(x) / 100 for x in part.split('-')); pic = pic.crop((0, round(pic.height * a), pic.width, round(pic.height * b)))
        blank, write, room = (spot.get(k, d) if isinstance(spot, dict) else d for k, d in (('blank', []), ('write', []), ('room', 0))); spot = spot if spot and (isinstance(spot, list) or 'top' in spot) else None
        if spot: pic = flat(pic, spot)
        if spot or erase or '--grey' in rest: pic = level(paper(pic, erase, '--grey' in rest))
        for part in blank:
            corner = part if isinstance(part[0], list) else [part[:2], [part[2], part[1]], part[2:], [part[0], part[3]]]; ImageDraw.Draw(pic).polygon([(x * pic.width / 1000, y * pic.height / 1000) for x, y in corner], 'white')
        if room: wider = Image.new('RGB', (round(pic.width * (1 + room / 1000)), pic.height), 'white'); wider.paste(pic, (0, 0)); pic = wider
        for x, y, words, *size in write: put(pic, x * pic.width / 1000, y * pic.height / 1000, words, round((size[0] if size else 24) * pic.width / 1000))
        if pic.width > WIDE: pic = pic.resize((WIDE, round(pic.height * WIDE / pic.width)), Image.LANCZOS)
        file = fresh / f'{i:02}.webp'; Image.frombytes('RGB', pic.size, pic.tobytes()).save(file, quality=80, method=6); total += file.stat().st_size
        lines.append(f"    {{ file: '{name}/{file.name}', size: [{pic.width}, {pic.height}], items: [] }}")
    folder.mkdir(parents=True, exist_ok=True); [f.unlink() for f in folder.glob('*.webp')]; [f.rename(folder / f.name) for f in fresh.glob('*.webp')]; fresh.rmdir()
    print(f'{len(lines)} pages, {total / 1e6:.1f} MB, in {folder}. Open each one and read it.\n\nFor public/course/originals.js. items: the ids of the questions on that page, in their order:\n')
    print(f"  {{ id: '{name}', paper: '<its id in course.papers, or leave this out>', title: '…', note: '…', pages: [\n" + ',\n'.join(lines) + '\n  ] }')

if __name__ == '__main__':
    todo = {'look': (look, 2), 'make': (make, 3)}.get(sys.argv[1] if len(sys.argv) > 1 else '')
    if not todo or len(sys.argv) < 2 + todo[1]: sys.exit(__doc__)
    todo[0](*sys.argv[2:])
