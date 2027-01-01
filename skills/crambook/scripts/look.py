"""Takes pictures of the site to compare with references/pictures, and finds faults a picture shows: text outside its box,
a diagram label that is cut off, answer boxes that are not in line, the wrong font, an error in the browser.

    npm run dev                                         # in the site folder, in another terminal
    python look.py [http://127.0.0.1:8787/] [folder for pictures]

Makes desktop.jpg and phone.jpg (the main pages, light and dark) and topics-1.jpg, topics-2.jpg… (every topic as on a phone).
Open them all and go through the list printed at the end. Can't open pictures? The printed faults still count: fix them all.
Exits with 1 when something is found.
"""
import asyncio, base64, sys, tempfile
from pathlib import Path
from playwright.async_api import async_playwright
import stand_in
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/').rstrip('/') + '/'
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(tempfile.gettempdir()) / 'crambook-look'; OUT.mkdir(parents=True, exist_ok=True)
READY = "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai && document.fonts.status === 'loaded'"
FAULTS = r"""() => {
  const out = [], main = document.querySelector('#main'), box = main.getBoundingClientRect(), say = (what, e) => out.push(what + ': "' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 50) + '"');
  if (![...document.fonts].some(f => /Atkinson Next/.test(f.family) && f.status === 'loaded') || !/Atkinson Next/.test(getComputedStyle(document.body).fontFamily)) out.push('the font Atkinson Next is not used');
  for (const e of main.querySelectorAll('p, li, td, th, h1, h2, h3, .btn, .note, .trap, .formula > div, .option, .q-text')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('.formula, pre, .visually-hidden') && !e.matches('.formula > div')) continue;
    if (r.right > box.right + 1 || r.left < box.left - 1) say('goes past the edge', e);
    if (e.scrollWidth > e.clientWidth + 6 && e.clientWidth && !e.closest('.clip, .clip2') && getComputedStyle(e).display !== 'inline') say('text wider than its box', e);
  }
  // boxes under each other have the same left and right edge: in a list, in a table column, and in the last columns of two tables
  for (const e of main.querySelectorAll('.parts, .match, .layout')) { const groups = {}, tables = [...e.querySelectorAll('table')];
    for (const i of e.querySelectorAll('input.num, .select-btn')) { const td = i.closest('td'), r = i.getBoundingClientRect(); if (!r.width || !td && e.matches('.layout')) continue; (groups[!td || !td.nextElementSibling || getComputedStyle(td).display === 'grid' ? 'last' : tables.indexOf(td.closest('table')) + '.' + td.cellIndex] ??= []).push(r); }
    if (Object.values(groups).some(g => g.some(r => Math.abs(r.left - g[0].left) > 1 || Math.abs(r.right - g[0].right) > 1))) say('answer boxes not in line', e); }
  for (const s of main.querySelectorAll('figure svg')) { const v = s.viewBox.baseVal; for (const t of s.querySelectorAll('text')) { const b = t.getBBox(); if (b.x < -1 || b.y < -1 || b.x + b.width > v.width + 1 || b.y + b.height > v.height + 1) say('diagram label cut off', t); } }
  // "undefined" alone, or beside a number. In code, or in a sentence about it, it is a word like any other
  for (const e of main.querySelectorAll('p, li, td, .formula > div, label')) { const c = e.cloneNode(true); c.querySelectorAll('code, pre').forEach(x => x.replaceWith(' ')); const t = c.textContent.trim(); if (/^(undefined|NaN)$|[\d=×÷+−$%]\s*(undefined|NaN)\b|\b(undefined|NaN)\s*[\d=×÷+−%]|\[object /.test(t)) say('a missing value', e); }
  return [...new Set(out)]; }"""
WRONG = """() => document.querySelectorAll('#main .q:has(input.num)').forEach(q => { q.querySelectorAll('input.num').forEach(i => { i.value = '1'; }); [...q.querySelectorAll('button')].find(b => b.textContent === 'Check answer')?.click(); })"""

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(); faults, main_shots, topic_shots = {}, {}, {}
        async def page_for(width, height, dark, scale=1):
            c = await browser.new_context(service_workers='block', viewport={'width': width, 'height': height}, color_scheme='dark' if dark else 'light', reduced_motion='reduce', device_scale_factor=scale); c.set_default_timeout(8000); await stand_in.ai(c); p = await c.new_page()
            p.on('pageerror', lambda e: faults.setdefault(f'error in the browser: {e}', p.url.split('#')[-1])); return p
        async def visit(p, route, where):
            await p.goto(BASE + '#/' + route); await stand_in.until(p, READY); await p.wait_for_timeout(120)
            for f in await p.evaluate(FAULTS): faults.setdefault(f, where)
        first = await page_for(1280, 800, False); await visit(first, '', 'home')
        topics = await first.evaluate("[...new Set([...document.querySelectorAll('.topics a')].map(a => a.getAttribute('href').slice(2)))]"); await visit(first, 'learn', 'learn')
        # the busiest topic shows the most kinds of content
        plain = await first.context.new_page(); await plain.goto(BASE + 'course/topics.js')       # beside the site, where no security policy stops the import
        best = await plain.evaluate("""async () => { const t = (await import(new URL('topics.js', location.href))).default, n = b => ['class="formula', 'class="steps', '<table', '<figure', '<mark', 'class="trap'].filter(x => b.includes(x)).length; return 'learn/' + [...t].sort((a, b) => n(b.body) + !!b.drill - n(a.body) - !!a.drill)[0].id; }""")
        pages = [('home', ''), ('topic', best), ('questions', 'practice'), ('calculations', 'practice/drills'), ('flashcards', 'practice/cards'), ('papers', 'papers'), ('cram sheet', 'sheet'), ('list questions', 'sheet/lists'), ('comparisons', 'sheet/comparisons')]
        real = await plain.evaluate("async () => ((await import(new URL('originals.js', location.href)).catch(() => ({}))).default || []).map(o => 'papers/originals/' + o.id)")
        if real: pages[6:6] = [('real papers', 'papers/originals'), ('the desk', real[0])]
        shown = await plain.evaluate("async () => ((await import(new URL('slides.js', location.href)).catch(() => ({}))).default || []).flatMap(d => d.slides.map(s => `learn/${s.topics[0]}/${s.file.replace(/\\.\\w+$/, '')}`))[0]")
        if shown: pages[2:2] = [('topic with its slide', shown)]
        async def mains(width, height, dark, kind):
            p = await page_for(width, height, dark)
            for name, route in pages:
                await visit(p, route, f'{name}, {kind}')
                if name in ('real papers', 'the desk'): await stand_in.until(p, "[...document.querySelectorAll('.cover-page img, .leaf img')].slice(0, 1).every(i => i.complete)"); await p.wait_for_timeout(200)
                if name == 'topic with its slide': await stand_in.until(p, "document.querySelector('.slide:not([aria-hidden]) img')?.complete")
                main_shots[(kind, name)] = await p.screenshot(type='jpeg', quality=82)
                if name == 'topic' and width > 700: await p.mouse.wheel(0, 700); await p.wait_for_timeout(200); main_shots[(kind, 'topic, lower')] = await p.screenshot(type='jpeg', quality=82)
            await p.context.close()
        async def all_topics(part):
            p = await page_for(390, 800, False)
            for r in part:
                await visit(p, r, r); await p.add_style_tag(content='.tabbar, .top { visibility: hidden }'); el = p.locator('#main'); topic_shots[r] = await el.screenshot(type='jpeg', quality=72)
                await p.set_viewport_size({'width': 1280, 'height': 800}); await p.wait_for_timeout(60)
                for f in await p.evaluate(FAULTS): faults.setdefault(f, r + ', desktop')
                await p.evaluate(WRONG)                                                     # then the right answers stand beside or under the boxes
                for width, name in ((1280, 'desktop'), (390, 'phone')):
                    await p.set_viewport_size({'width': width, 'height': 800}); await p.wait_for_timeout(60)
                    for f in await p.evaluate(FAULTS): faults.setdefault(f, f'{r}, {name}, after a wrong answer')
            await p.context.close()
        cut = (len(topics) + 3) // 4 or 1
        await asyncio.gather(mains(1280, 800, False, 'desktop, light'), mains(1280, 800, True, 'desktop, dark'), mains(390, 800, False, 'phone, light'), mains(390, 800, True, 'phone, dark'), *[all_topics(topics[i:i + cut]) for i in range(0, len(topics), cut)])
        async def sheet(name, shots, width):
            p = await browser.new_page(service_workers='block', viewport={'width': 1640, 'height': 900})
            await p.set_content('<body style="margin:16px;background:#8a8f99;font:600 15px sans-serif;display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">' + ''.join(f'<div style="width:{width(k)}px">{k if isinstance(k, str) else ", ".join(k[::-1])}<img style="display:block;width:100%;margin-top:4px" src="data:image/jpeg;base64,{base64.b64encode(s).decode()}"></div>' for k, s in shots)); await p.wait_for_timeout(200)
            await p.screenshot(path=OUT / name, full_page=True, type='jpeg', quality=80); await p.close()
        order = {k: i for i, k in enumerate(['desktop, light', 'desktop, dark', 'phone, light', 'phone, dark'])}
        for kind, width in (('desktop', 525), ('phone', 215)): await sheet(kind + '.jpg', sorted((k for k in main_shots.items() if kind in k[0][0]), key=lambda s: order[s[0][0]]), lambda k: width)
        rows = [(r, topic_shots[r]) for r in topics if r in topic_shots]
        for i in range(0, len(rows), 7): await sheet(f'topics-{i // 7 + 1}.jpg', rows[i:i + 7], lambda k: 215)
        await browser.close()
        for f, where in faults.items(): print(f'  {f} ({where})')
        print(f'{len(faults)} to fix.' if faults else f'Nothing is cut off or outside its box on {len(topics)} topics and {len(pages)} pages.')
        print(f"""Pictures: {OUT}
Open each one and compare it with references/pictures of the skill:
  1. Same font, colours, corners and spacing. If not, the engine was changed: node site.mjs update <folder>
  2. Topics look alike in length and shape. One that is a wall of text, or nearly empty, needs work
  3. Yellow only on what a past paper asked. A topic that is mostly yellow marks nothing
  4. Tables, formulas and diagrams read well at phone width. Two-line cells are fine, ten-line cells are not
  5. Dark mode: every line and label in the diagrams can be seen""")
        sys.exit(bool(faults))
asyncio.run(main())
