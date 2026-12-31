"""Pictures for the website and the skill, taken from the example site. Run after a change to the look or the example:

    npm run example                                     # in another terminal
    python tools/pictures.py
    node tools/build.mjs
"""
import io, shutil, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent.parent; BASE = 'http://127.0.0.1:8799/'; IMG = ROOT / 'site/src/img'; IMG.mkdir(exist_ok=True)
READY = "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai && document.fonts.status === 'loaded'"
def ready(p):                                                   # wait_for_function is stopped by the site's security policy
    while not p.evaluate(f'!!({READY})'): p.wait_for_timeout(30)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for theme in ('light', 'dark'):
        for name, size, route in (('desktop', (1280, 800), 'learn/round-robin'), ('phone', (390, 844), 'practice/drills')):
            c = b.new_context(service_workers='block', viewport={'width': size[0], 'height': size[1]}, color_scheme=theme, reduced_motion='reduce', device_scale_factor=2, has_touch=name == 'phone', is_mobile=name == 'phone'); p = c.new_page()
            p.goto(BASE); ready(p)                    # some progress, so it looks used
            p.evaluate("for (const t of ['criteria', 'preemptive', 'dispatcher', 'fcfs', 'sjf']) document.querySelector(`.topics a[href='#/learn/${t}']`).closest('li').querySelector('.tickbox').click()")
            p.goto(BASE + '#/' + route); p.wait_for_timeout(500)
            if name == 'phone': p.evaluate("[...document.querySelectorAll('.q-eqs > .dis-btn[aria-expanded=false]')].forEach(b => b.click())"); p.wait_for_timeout(400)
            Image.open(io.BytesIO(p.screenshot())).convert('RGB').save(IMG / f'{name}-{theme}.webp', quality=82, method=6); c.close()
    c = b.new_context(service_workers='block', viewport={'width': 1200, 'height': 630}, color_scheme='light', reduced_motion='reduce'); p = c.new_page(); p.goto(BASE + '#/learn/round-robin'); ready(p); p.wait_for_timeout(300)
    p.screenshot(path=IMG / 'share.jpg', type='jpeg', quality=82); b.close()
with tempfile.TemporaryDirectory() as t:
    r = subprocess.run([sys.executable, str(ROOT / 'skills/crambook/scripts/look.py'), BASE, t], capture_output=True, text=True, encoding='utf8', env={**__import__('os').environ, 'PYTHONUTF8': '1'}); print(r.stdout, r.stderr[-600:]); r.check_returncode()
    for f, to in (('desktop.jpg', 'desktop.jpg'), ('phone.jpg', 'phone.jpg'), ('topics-2.jpg', 'topics.jpg')): shutil.copy(Path(t) / f, ROOT / 'skills/crambook/references/pictures' / to)
print('Pictures ready.')
