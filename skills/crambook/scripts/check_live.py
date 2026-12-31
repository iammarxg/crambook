"""Opens every page of a site that is online, the way a student does. Run it after each deploy: a site can work on your computer and break online.

    pip install playwright && playwright install chromium
    python check_live.py https://os101.example.com/

Checks that every topic and page opens without an error, that the newest version is the one online (run it in the site folder), that the course material
and the settings can't be downloaded, and that the AI is on when settings.json says so. Asks the AI nothing, so it costs nothing. Exits with 1 when something fails.
"""
import asyncio, json, re, sys
from pathlib import Path
from urllib.parse import urljoin
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

if len(sys.argv) < 2: sys.exit(__doc__)
BASE = sys.argv[1].split('#')[0].rstrip('/') + '/'; HERE = Path('.')
READY = "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai"
PRIVATE = ['knowledge/', 'worker/knowledge.js', 'worker/settings.js', 'settings.json', 'wrangler.jsonc', '.env', '.dev.vars', 'package.json', '.git/config']

async def main():
    bad, notes, seen = [], [], 0
    settings = json.loads((HERE / 'settings.json').read_text('utf8')) if (HERE / 'settings.json').exists() else {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); c = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844}); p = await c.new_page()
        for wait in (0, 5, 10, 20, 25):                                                      # a new address needs a moment before its certificate works
            await asyncio.sleep(wait)
            try: r = await p.goto(BASE, timeout=15000); break
            except Exception as e: r, why = None, str(e).split('\n')[0]
        if not r or r.status != 200: sys.exit(f'{BASE} does not open: {r.status if r else why}')
        for _ in range(200):
            if await p.evaluate(f'!!({READY})'): break
            await p.wait_for_timeout(50)
        topics = await p.evaluate("[...new Set([...document.querySelectorAll('.topics a')].map(a => a.getAttribute('href').slice(2)))]")
        papers = await p.evaluate("(async () => { const d = await import(document.querySelector('script[type=importmap]') ? 'app/data.js' : new URL('app/data.js', document.baseURI).href); return [...d.exams.map(e => 'papers/' + e.id), ...(d.originals?.length ? ['papers/originals', ...d.originals.map(o => 'papers/originals/' + o.id)] : [])]; })()") if await p.evaluate("!!document.querySelector('script[src*=\"app/\"], script[type=importmap], link[href*=\"app/\"]')") else []
        queue = [*topics, '', 'learn', 'practice', 'practice/drills', 'practice/cards', 'practice/mistakes', 'papers', *papers, 'sheet', 'sheet/lists', 'sheet/comparisons']; total = len(queue)
        async def student():
            nonlocal seen
            c = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844}); p = await c.new_page(); at = ['']
            p.on('pageerror', lambda e: bad.append(f'{at[0] or "home"}: {str(e)[:160]}')); p.on('response', lambda r: r.status >= 400 and r.url.startswith(BASE) and bad.append(f'{at[0] or "home"}: {r.status} for {r.url[len(BASE):]}'))
            while queue:
                at[0] = queue.pop(0); await p.goto(BASE + '#/' + at[0])
                for _ in range(200):
                    if await p.evaluate(f'!!({READY})'): break
                    await p.wait_for_timeout(50)
                await p.wait_for_timeout(200); seen += 1
                if not await p.evaluate("!!document.querySelector('#main h1')?.textContent.trim() && (document.querySelector('.desk .leaf') || document.querySelector('#main').innerText.length > 60)"): bad.append(f'{at[0] or "home"}: the page is empty')
                if '/originals/' in at[0]:                                                  # every page of the paper, asked for from outside the site, whose security policy may forbid it
                    files = await p.evaluate("(async () => (await import(document.querySelector('script[type=importmap]') ? 'app/data.js' : new URL('app/data.js', document.baseURI).href)).originals.find(o => location.hash.endsWith('/' + o.id)).pages.filter(p => !p.src).map(p => 'course/papers/' + p.file))()")
                    for f in files:
                        r = await c.request.head(urljoin(BASE, f))
                        if r.status != 200 or 'image' not in r.headers.get('content-type', ''): bad.append(f'{at[0]}: {f} is missing online')
            await c.close()
        if not topics: bad.append('home: no topics')
        await asyncio.gather(*[student() for _ in range(5)])
        get = c.request
        for f in PRIVATE:
            r = await get.get(urljoin(BASE, f)); kind = r.headers.get('content-type', '')
            if r.status == 200 and 'html' not in kind: bad.append(f'{f} can be downloaded by anyone')
        if settings and settings.get('host') != 'file':
            for f in ('public/course/topics.js', 'public/course/questions.js', 'public/app/practice.js', 'public/app/style.css'):
                here = HERE / f
                if here.exists():
                    r = await get.get(urljoin(BASE, f[7:]), headers={'cache-control': 'no-cache'}); same = lambda t: t.replace('\r\n', '\n').strip()
                    if r.status != 200 or same(await r.text()) != same(here.read_text('utf8')): bad.append(f'{f[7:]} online is not the one in this folder. Deploy again, or wait a minute')
        ai = settings.get('ai')
        if ai == 'shared':
            r = await get.get(urljoin(BASE, 'api/config')); on = await r.json() if r.status == 200 else {}
            if not on.get('ai'): bad.append('the AI is off: ' + (on.get('problem') or f'/api/config answers {r.status}'))
        elif ai: notes.append('no AI on this site' if ai == 'off' else 'each student uses their own AI key')
        await b.close()
    for x in dict.fromkeys(bad): print('  ' + x)
    print(f'{seen} of {total} pages opened online ({len(topics)} topics).' + (f' {"; ".join(notes)}.' if notes else '')); print('The site online is fine.' if not bad else f'{len(set(bad))} to fix.'); sys.exit(bool(bad))
asyncio.run(main())
