"""Pictures of the example site before and after a change, side by side, on a computer and on a phone, light and dark. It shows what looks different, also where nobody meant to change anything.

    pip install playwright pillow && playwright install chromium
    python tools/compare.py <commit to compare with> <folder for the pictures>        # writes one picture for each page that changed, and changes.json

It never fails: a change of the look can be right. Somebody has to look at the pictures.
"""
import asyncio, io, json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent; BASE, OUT = sys.argv[1], Path(sys.argv[2]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
PAGES = [('home', ''), ('topic', 'learn/paging'), ('topic with a table', 'learn/criteria'), ('topic with its slide', 'learn/fcfs/lecture-2/02'), ('questions', 'practice'), ('calculations', 'practice/drills'), ('flashcards', 'practice/cards'), ('papers', 'papers'), ('real paper', 'papers/originals/sample-final'), ('cram sheet', 'sheet'), ('comparisons', 'sheet/comparisons')]
LAYOUTS = [('computer, light', 1280, 800, False), ('computer, dark', 1280, 800, True), ('phone, light', 390, 844, False), ('phone, dark', 390, 844, True)]
# the same questions and numbers each time, and no clock
SAME = "(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const now = 1750000000000; Date.now = () => now; })()"

def start(folder):
    subprocess.run(['node', 'tools/build.mjs'], cwd=folder, check=True, stdout=subprocess.DEVNULL)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    p = subprocess.Popen(['node', 'server.mjs'], cwd=folder / 'demo', env={**os.environ, 'PORT': str(port), 'HOST': '127.0.0.1'}, stdout=subprocess.DEVNULL)
    for _ in range(100):
        try: urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=2).close(); break
        except OSError: time.sleep(.1)
    return p, f'http://127.0.0.1:{port}/'

async def shots(browser, address):
    out = {}
    async def layout(name, w, h, dark):
        c = await browser.new_context(service_workers='block', viewport={'width': w, 'height': h}, color_scheme='dark' if dark else 'light', reduced_motion='reduce', is_mobile=w < 700, has_touch=w < 700); await c.add_init_script(SAME); p = await c.new_page()
        for page, route in PAGES:
            await p.goto('about:blank'); await p.goto(f'{address}#/{route}')
            try: await p.wait_for_function("document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai && document.fonts.status === 'loaded'", timeout=9000)
            except Exception: pass
            # a busy computer may still draw the first moment of the page
            await p.wait_for_timeout(250); await p.evaluate("(async () => { const end = performance.now() + 4000; while (document.getAnimations().length && performance.now() < end) await new Promise(r => setTimeout(r, 30)); })()"); out[(page, name)] = Image.open(io.BytesIO(await p.screenshot())).convert('RGB')
        await c.close()
    await asyncio.gather(*[layout(*l) for l in LAYOUTS]); return out

async def main():
    old = Path(tempfile.mkdtemp()) / 'before'; subprocess.run(['git', 'worktree', 'add', '--detach', '-f', str(old), BASE], cwd=ROOT, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); servers = []
    try:
        a, before = start(old); servers.append(a); b, after = start(ROOT); servers.append(b)
        async with async_playwright() as pw: browser = await pw.chromium.launch(); x, y = await shots(browser, before), await shots(browser, after); await browser.close()
    finally:
        for s in servers: s.terminate()
        time.sleep(.5); subprocess.run(['git', 'worktree', 'remove', '--force', str(old)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); shutil.rmtree(old.parent, ignore_errors=True)
    changes = []
    for key in x:
        p, q = x[key], y[key]; diff = ImageChops.difference(p, q).convert('L').point(lambda v: 255 if v > 24 else 0); share = sum(diff.histogram()[255:]) / (diff.width * diff.height) * 100
        if share < .02: continue
        name = f"{key[0]}, {key[1]}".replace(', ', '-').replace(' ', '-') + '.png'; both = Image.new('RGB', (p.width * 2 + 24, p.height + 28), '#8a8f99'); d = ImageDraw.Draw(both); d.text((6, 8), f'before: {key[0]}, {key[1]}', 'white'); d.text((p.width + 30, 8), 'after', 'white')
        both.paste(p, (0, 28)); both.paste(q, (p.width + 24, 28)); box = diff.getbbox(); d.rectangle([p.width + 24 + box[0] - 3, 28 + box[1] - 3, p.width + 24 + box[2] + 3, 28 + box[3] + 3], outline='#e00', width=2)
        both.save(OUT / name); changes.append({'page': key[0], 'layout': key[1], 'percent': round(share, 1), 'file': name})
    changes.sort(key=lambda c: -c['percent']); (OUT / 'changes.json').write_text(json.dumps(changes, indent=1), 'utf-8')
    print(f'{len(changes)} of {len(x)} pictures look different.' + ''.join(f"\n  {c['percent']:5} %  {c['page']}, {c['layout']}" for c in changes))
asyncio.run(main())
