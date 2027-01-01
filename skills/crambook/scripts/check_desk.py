"""Writes on a real paper the way students do: with a mouse, a touchpad, a finger, a pen with a hand resting on the glass, and the keyboard.
Checks that lines land under the pen, that nothing is lost after a reload or in a second tab, and that zooming never moves the spot under the fingers.

    pip install playwright pymupdf && playwright install chromium webkit
    npm run dev                                         # in the site folder, in another terminal
    python check_desk.py [http://127.0.0.1:8787/] [folder for pictures]

A site without real papers (public/course/originals.js is empty) has no desk, so there is nothing to check. Exits with 1 when something fails.
A computer has no pen and no glass, so their events are made up here. Try it once with a real pen too: see "The desk" in references/phones.md.
"""
import asyncio, sys, time
from pathlib import Path
from playwright.async_api import async_playwright
import stand_in

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/').rstrip('/') + '/'
SHOTS = Path(sys.argv[2]) if len(sys.argv) > 2 else None
# at(x, y): a spot on the first page in units (it is 1000 wide) as pixels of the screen. ptr(): one pointer event, like a browser sends it
HELP = """() => { window.leaf = (n = 0) => document.querySelectorAll('.leaf')[n].getBoundingClientRect(); window.at = (x, y, n = 0) => { const r = leaf(n); return [r.left + x * r.width / 1000, r.top + y * r.width / 1000]; };
  window.ptr = (type, id, kind, x, y, more = {}) => { const el = document.elementFromPoint(x, y)?.closest('.desk-scroll') ? document.elementFromPoint(x, y) : document.querySelector('.desk-scroll'); return el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: kind, isPrimary: true, clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, pressure: type === 'pointerup' ? 0 : 0.5, width: 1, height: 1, ...more })); };
  window.lines = () => [...document.querySelectorAll('.leaf path')].map(p => { const b = p.getBBox(); return { box: [b.x, b.y, b.x + b.width, b.y + b.height].map(Math.round), under: !!p.closest('.under'), color: p.getAttribute('fill') }; });
  window.view = () => { const s = document.querySelector('.desk-scroll'); return { y: s.scrollTop, x: s.scrollLeft, w: leaf().width, scale: visualViewport.scale, page: scrollY }; }; window.pause = ms => new Promise(r => setTimeout(r, ms)); window.frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }"""
# a line in small steps. more(i): what else the event says, such as the pressure
STROKE = """async ([id, kind, pts, more = {}]) => { const p = pts.map(([x, y]) => at(x, y)); ptr('pointerdown', id, kind, ...p[0], more); for (let i = 1; i < p.length; i++) for (let k = 1; k <= 6; k++) { ptr('pointermove', id, kind, p[i-1][0] + (p[i][0] - p[i-1][0]) * k / 6, p[i-1][1] + (p[i][1] - p[i-1][1]) * k / 6, more); if (k % 3 === 0) await frame(); } ptr('pointerup', id, kind, ...p.at(-1), { ...more, buttons: 0, pressure: 0 }); await frame(); }"""
FINGERS = """async ([from, to, big]) => { const s = document.querySelector('.desk-scroll').getBoundingClientRect(), p = (list, k) => [s.left + s.width * list[k][0], s.top + s.height * list[k][1]], more = big ? { width: 90, height: 80 } : { width: 24, height: 24 };
  for (const k of from.keys()) ptr('pointerdown', 50 + k, 'touch', ...p(from, k), more); for (let i = 1; i <= 12; i++) { for (const k of from.keys()) { const a = p(from, k), b = p(to, k); ptr('pointermove', 50 + k, 'touch', a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12, more); } await frame(); } for (const k of from.keys()) ptr('pointerup', 50 + k, 'touch', ...p(to, k), more); await frame(); }"""
near = lambda a, b, by: all(abs(x - y) <= by for x, y in zip(a, b))

async def main():
    results = []
    async with async_playwright() as pw:
        engines = [('Chrome', await pw.chromium.launch())]
        try: engines.append(('Safari', await pw.webkit.launch()))
        except Exception: print('Safari\'s engine is not installed (playwright install webkit), so only Chrome is checked.')
        first = await engines[0][1].new_page(service_workers='block'); await first.goto(BASE); await stand_in.until(first, "document.querySelector('#main')?.childElementCount")
        papers = await first.evaluate("import(document.querySelector('script[type=importmap]') ? 'course/originals.js' : './course/originals.js').then(m => m.default.map(o => ({ id: o.id, pages: o.pages.length, items: o.pages.map(p => (p.items || []).length) })))"); await first.close()
        if not papers: print('No real papers on this site, so there is no desk to check.'); return
        paper = max(papers, key=lambda p: (min(p['pages'], 3), sum(p['items'])))

        def check(where): return lambda name, ok, why='': results.append((bool(ok), f'{where}: {name}', why))
        async def open_desk(context, where, id=None):
            await stand_in.ai(context); p = await context.new_page(); p.on('pageerror', lambda e: results.append((False, f'{where}: no error on the page', str(e)[:200])))
            await p.goto(f'{BASE}#/papers/originals/{id or paper["id"]}'); await stand_in.until(p, "document.querySelector('.desk .leaf img')?.complete && document.documentElement.dataset.ai"); await p.evaluate(HELP); await p.wait_for_timeout(350); await p.evaluate("(async () => { await document.fonts.ready; for (let same = 0, was = ''; same < 8;) { await new Promise(requestAnimationFrame); const r = document.querySelector('.leaf')?.getBoundingClientRect(), now = r ? [r.x, r.y, r.width].join() : ''; same = now && now === was ? same + 1 : 0; was = now; } })()")          # a slow computer is still laying it out
            return p
        tool = lambda p, name: p.evaluate("n => document.querySelector(`.desk-tools [data-value=${n}]`).click()", name)
        stroke = lambda p, *a: p.evaluate(STROKE, list(a)); lines = lambda p: p.evaluate('lines()'); view = lambda p: p.evaluate('view()')

        async def mouse(name, browser):
            where = f'{name}, mouse'; ok = check(where); c = await browser.new_context(service_workers='block', viewport={'width': 1280, 'height': 800}, accept_downloads=True); p = await open_desk(c, where); m = p.mouse
            async def draw(pts, hold=0):
                q = [await p.evaluate('a => at(...a)', list(x)) for x in pts]; await m.move(*q[0]); await m.down(); [await m.move(*x, steps=8) for x in q[1:]]
                if hold: await p.wait_for_timeout(hold)
                await m.up(); await p.wait_for_timeout(60)
            await draw([(300, 300), (500, 340), (700, 300)]); l = await lines(p); ok('a line lands where the mouse was', len(l) == 1 and near(l[0]['box'], [298, 298, 702, 340], 6), l)
            before = await view(p); await m.wheel(0, 300); await p.wait_for_timeout(300); ok('the wheel scrolls', (await view(p))['y'] > before['y'] + 200)
            await m.wheel(0, -400); await p.wait_for_timeout(300)
            await p.keyboard.press('Control+z'); ok('Ctrl Z takes it back', not await lines(p)); await p.keyboard.press('Control+Shift+z'); ok('Ctrl Shift Z brings it again', len(await lines(p)) == 1)
            await draw([(200, 420), (400, 432), (640, 426)], hold=750); l = (await lines(p))[-1]['box']; ok('holding still makes the line straight and level', l[3] - l[1] < 9 and l[2] > 630, l)
            await tool(p, 'marker'); await draw([(300, 520), (600, 520)]); l = await lines(p); ok('the highlighter lies under the ink', l[0]['under'] and len(l) == 3, l)
            await p.keyboard.press('e'); await draw([(500, 480), (500, 560)]); ok('the eraser takes a whole line', len(await lines(p)) == 2, await lines(p)); await p.keyboard.press('Control+z'); ok('and undo brings it back', len(await lines(p)) == 3)
            await p.evaluate("document.querySelector('.desk-opts [data-value=part]').click()"); await draw([(450, 280), (450, 390)]); l = [x['box'] for x in await lines(p) if not x['under']]; ok('or only the part it touches', len(l) == 3 and any(b[2] < 450 for b in l) and any(b[0] > 445 for b in l), l); await p.keyboard.press('Control+z'); ok('and undo makes one line of it again', len(await lines(p)) == 3)
            await p.keyboard.press('t'); q = await p.evaluate('at(250, 640)'); await m.click(*q); await p.keyboard.type('Port security'); await p.keyboard.press('Enter'); await p.keyboard.type('second line'); await p.keyboard.press('Escape')
            text = "[...document.querySelectorAll('.typed-text')].map(t => t.innerText)"; ok('typing puts text on the page', await p.evaluate(text) == ['Port security\nsecond line'], await p.evaluate(text))
            r = await p.evaluate("(() => { const r = document.querySelector('.typed-text').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })()"); await m.move(*r); await m.down(); await m.move(r[0] + 120, r[1] + 50, steps=6); await m.up(); await p.wait_for_timeout(120); s = await p.evaluate("(() => { const r = document.querySelector('.typed-text').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })()"); ok('a text can be moved', near(s, [r[0] + 120, r[1] + 50], 3), [r, s])
            await m.click(*s); await p.keyboard.type('!'); await p.keyboard.press('Escape'); ok('and written on', '!' in (await p.evaluate(text))[0], await p.evaluate(text))
            await p.keyboard.press('v'); a = await view(p); await m.move(600, 500); await m.down(); await m.move(600, 380, steps=8); await m.up(); ok('the hand moves the page', abs((await view(p))['y'] - a['y'] - 120) < 4 and len(await lines(p)) == 3, [a, await view(p)]); await p.wait_for_timeout(100)
            await p.keyboard.press('p'); a = await view(p); await m.move(600, 400); await p.keyboard.down(' '); await m.down(); await m.move(600, 340, steps=5); await m.up(); await p.keyboard.up(' '); ok('Space and the mouse do the same', abs((await view(p))['y'] - a['y'] - 60) < 4 and len(await lines(p)) == 3, [a, await view(p)])
            spot = "(([x, y]) => { const r = leaf(); return [(x - r.left) / r.width * 1000, (y - r.top) / r.width * 1000]; })([500, 420])"; w = (await view(p))['w']; await m.move(500, 420); await p.keyboard.down('Control'); [await m.wheel(0, -60) for _ in range(4)]; await p.wait_for_timeout(300); a = await p.evaluate(spot); [await m.wheel(0, -60) for _ in range(3)]; await p.wait_for_timeout(40); b = await p.evaluate(spot); await p.wait_for_timeout(400); await p.keyboard.up('Control'); d = await p.evaluate(spot); v = await view(p)
            ok('Ctrl and the wheel zoom', v['w'] > w * 1.2 and v['scale'] == 1, [w, v]); ok('the spot under the mouse stays while zooming', near(a, b, 3) and near(a, d, 3), [a, b, d]); await p.keyboard.press('0'); await p.wait_for_timeout(450); ok('0 fits the width again', abs((await view(p))['w'] - w) < 2, await view(p))
            if any(paper['items']):
                n = next(i for i, k in enumerate(paper['items']) if k); await p.evaluate("n => { const s = document.querySelector('.desk-scroll'); s.scrollTop = document.querySelectorAll('.leaf')[n].offsetTop; }", n); await p.click('.answers-btn'); await p.wait_for_timeout(450); ok('the answers of the page are beside it', await p.locator('.answer-card').count() == paper['items'][n], paper['items'])
                await p.click('.answer-card .dis-btn'); await p.wait_for_timeout(350); ok('an answer opens', await p.evaluate("document.querySelector('.answer-card .solution').getBoundingClientRect().height > 10")); await p.click('.answer-card .selfmark .btn'); ok('a miss goes to the mistakes', await p.evaluate("Object.keys(JSON.parse(localStorage[Object.keys(localStorage).find(k => k.endsWith('.mistakes'))])).length === 1")); await p.click('.answers-btn'); await p.wait_for_timeout(350)
            # a second tab, a reload, Back
            await p.wait_for_timeout(350); other = await c.new_page(); await other.goto(f'{BASE}#/papers/originals/{paper["id"]}'); await stand_in.until(other, "document.querySelectorAll('.leaf path').length === 3 && document.querySelector('.typed-text')"); ok('a second tab shows it too', True); await other.evaluate(HELP); await other.wait_for_timeout(300); await other.evaluate("document.querySelector('.desk-scroll').scrollTop = 0"); await stroke(other, 1, 'mouse', [[150, 760], [260, 780]]); await stand_in.until(p, "document.querySelectorAll('.leaf path').length === 4", 4000); ok('and what is written there comes over', True); await other.close()
            await p.reload(); await stand_in.until(p, "document.querySelectorAll('.leaf path').length === 4", 6000); await p.evaluate(HELP); ok('all of it is there after a reload', await p.evaluate(text) != [])
            # gone at once: a line, and words that are still being typed
            top = "document.querySelector('.desk-scroll').scrollTo(0, 0)"; await p.evaluate(top); await p.wait_for_timeout(250); await p.keyboard.press('p'); await draw([(200, 60), (420, 60)]); await p.keyboard.press('t'); await m.click(*await p.evaluate('at(560, 50)')); await p.keyboard.type('not finished'); await p.reload(); await stand_in.until(p, "document.querySelector('.typed-text')", 6000); await p.wait_for_timeout(400); await p.evaluate(HELP); await p.evaluate(top)
            ok('a reload right after writing loses nothing', len(await lines(p)) == 5 and 'not finished' in await p.evaluate(text), [len(await lines(p)), await p.evaluate(text)])
            # two tabs that write at the same moment, and one that is edited while the other one saves
            two = await c.new_page(); await two.goto(f'{BASE}#/papers/originals/{paper["id"]}'); await stand_in.until(two, "document.querySelectorAll('.leaf path').length === 5"); await two.evaluate(HELP); [await x.evaluate("document.querySelector('.desk-tools [data-value=pen]').click()") for x in (p, two)]; end = await p.evaluate('Date.now() + 700')
            both = "([x, end]) => { ptr('pointerdown', 1, 'mouse', ...at(x, 110)); ptr('pointermove', 1, 'mouse', ...at(x + 90, 112)); return new Promise(done => { const go = () => { if (Date.now() < end) return setTimeout(go, 1); ptr('pointerup', 1, 'mouse', ...at(x + 180, 110), { buttons: 0 }); done(); }; go(); }); }"
            await asyncio.gather(p.evaluate(both, [120, end]), two.evaluate(both, [500, end])); await p.wait_for_timeout(900)          # both lines end in the same millisecond
            ok('two tabs that write at once keep both lines', len(await lines(p)) == 7 and len(await lines(two)) == 7, [len(await lines(p)), len(await lines(two))])
            await p.bring_to_front(); await p.keyboard.press('t'); await m.click(*await p.evaluate("(() => { const r = [...document.querySelectorAll('.typed-text')].find(t => t.innerText === 'not finished').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })()")); await p.keyboard.type(' yet'); await two.evaluate(STROKE, [1, 'mouse', [[500, 150], [700, 150]]]); await p.wait_for_timeout(500); await p.keyboard.press('Escape'); await p.wait_for_timeout(400)
            ok('typing goes on while another tab saves', 'not finished yet' in await p.evaluate(text) and 'not finished yet' in await two.evaluate(text), await two.evaluate(text)); await two.close()
            # the database fails twice, then works again
            n = len(await lines(p)); await p.evaluate("() => { const put = IDBObjectStore.prototype.put; let k = 0; IDBObjectStore.prototype.put = function (...a) { if (k++ < 2) throw new Error('full'); return put.apply(this, a); }; }")
            await p.keyboard.press('p'); await draw([(760, 60), (860, 60)]); await p.wait_for_timeout(400); await draw([(760, 90), (860, 90)]); await p.wait_for_timeout(400); await draw([(760, 120), (860, 120)]); await p.wait_for_timeout(700); ok('a save that fails takes nothing away', len(await lines(p)) == n + 3, [n, len(await lines(p))])
            # the eraser over typed words in one quick move
            r = await p.evaluate("(() => { const r = [...document.querySelectorAll('.typed-text')].find(t => t.innerText === 'not finished yet').getBoundingClientRect(); return [r.left, r.right, (r.top + r.bottom) / 2]; })()"); await p.keyboard.press('e'); await m.move(r[0] - 30, r[2]); await m.down(); await m.move(r[1] + 30, r[2]); await m.up(); ok('a quick eraser takes typed words', 'not finished yet' not in await p.evaluate(text), await p.evaluate(text))
            # the window gets another size in the middle of a line
            await p.keyboard.press('p'); await m.move(*await p.evaluate('at(200, 200)')); await m.down(); await m.move(*await p.evaluate('at(300, 200)'), steps=4); await p.set_viewport_size({'width': 900, 'height': 760}); await p.wait_for_timeout(300); await m.move(*await p.evaluate('at(620, 200)'), steps=6); await m.up(); await p.wait_for_timeout(80); l = (await lines(p))[-1]['box']; ok('a line stays under the pen while the window changes', abs(l[2] - 620) < 8, l); await p.set_viewport_size({'width': 1280, 'height': 800}); await p.wait_for_timeout(400)
            left = len(await lines(p))
            await p.add_init_script(f"({HELP})(); " + "new MutationObserver((_, o) => { if (!document.querySelector('.desk .leaf')) return; o.disconnect(); ptr('pointerdown', 1, 'mouse', ...at(300, 200)); ptr('pointermove', 1, 'mouse', ...at(400, 210)); ptr('pointerup', 1, 'mouse', ...at(400, 210)); }).observe(document, { childList: true, subtree: true });")
            await p.reload(); await stand_in.until(p, f"document.querySelectorAll('.leaf path').length === {left + 1}", 6000); await p.wait_for_timeout(500); await p.reload(); await stand_in.until(p, f"document.querySelectorAll('.leaf path').length === {left + 2}", 6000); ok('writing before the old lines are loaded loses nothing', True)
            await p.evaluate("document.querySelector('.desk-scroll').scrollTop = 500"); await p.wait_for_timeout(150); a = await view(p); await p.click('.desk-left a'); await stand_in.until(p, "document.querySelector('.paper.real')"); ok('the list says that something is written', await p.evaluate("document.querySelector('.papers-body').innerText.includes('wrote on 1')")); ok('the rest of the site works again', await p.evaluate("!document.querySelector('.desk') && ![...document.querySelectorAll('#top, #main, #tabbar')].some(x => x.inert)")); await p.go_back(); await stand_in.until(p, "document.querySelector('.desk .leaf')"); await p.evaluate(HELP); await p.wait_for_timeout(300); ok('Back leads to the same place on the paper', abs((await view(p))['y'] - a['y']) < 4, [a, await view(p)])
            # the PDF
            await p.click('.desk-right [aria-label=More]'); await p.click('text=Save as PDF'); await stand_in.until(p, "document.querySelector('.confirm a.btn[download]')", 30000)
            async with p.expect_download() as got: await p.click('.confirm a.btn[download]')
            pdf = Path(await (await got.value).path()).read_bytes(); ok('it is saved under a clear name', (await got.value).suggested_filename.endswith('with my writing.pdf'), (await got.value).suggested_filename)
            try:
                import pymupdf
                d = pymupdf.open(stream=pdf, filetype='pdf'); s = d[0].get_pixmap(dpi=144); z = s.width / 1000; ink = [s.pixel(round(x * z), round(y * z)) for x, y in ((300, 300), (450, 520))]; ok('the PDF has every page and the writing', d.page_count == paper['pages'] and sum(min(s.pixel(round(x * z) + i, round(300 * z) + j)) < 110 for x in (302,) for i in range(-5, 6) for j in range(-5, 6)) > 2 and min(ink[1][:2]) > 180 > ink[1][2], [d.page_count, ink])
            except ImportError: ok('the PDF is made', pdf[:5] == b'%PDF-' and len(pdf) > 20000, len(pdf))
            if SHOTS: await p.screenshot(path=SHOTS / f'desk-{name}-mouse.png')
            await c.close()

        async def tablet(name, browser, size):
            where = f'{name}, {size[0]} wide, touch and pen'; ok = check(where); c = await browser.new_context(service_workers='block', viewport={'width': size[0], 'height': size[1]}, has_touch=True, is_mobile=True, device_scale_factor=2); p = await open_desk(c, where); fingers = lambda a, b, big=False: p.evaluate(FINGERS, [a, b, big])
            r = await p.evaluate("[...document.querySelectorAll('.desk-tools > .segmented button')].map(b => b.getBoundingClientRect()).map(r => [Math.round(r.width), Math.round(r.height)])"); ok('the tools are large enough for a finger', all(w >= 32 and h >= 36 for w, h in r), r)
            a = await view(p); await fingers([(.5, .7)], [(.5, .4)]); await p.wait_for_timeout(700); b = await view(p); flat = await p.evaluate("(() => { const s = document.querySelector('.desk-scroll'); return s.scrollHeight - s.clientHeight < 260; })()"); ok('a finger scrolls at first', (flat or b['y'] > a['y'] + 60) and not await lines(p), [a, b]); await p.evaluate("document.querySelector('.desk-scroll').scrollTop = 0")
            await tool(p, 'pen'); a = await view(p); await stroke(p, 1, 'touch', [[300, 300], [600, 320]]); l = await lines(p); ok('with the pen chosen, a finger writes', len(l) == 1 and near(l[0]['box'], [298, 298, 602, 322], 7) and (await view(p))['y'] == a['y'], l)
            mid = "(() => { const s = document.querySelector('.desk-scroll').getBoundingClientRect(), r = leaf(); return [(s.left + s.width / 2 - r.left) / r.width * 1000, (s.top + s.height * .4 - r.top) / r.width * 1000]; })()"; m = await p.evaluate(mid); w = (await view(p))['w']; await fingers([(.4, .4), (.6, .4)], [(.25, .4), (.75, .4)]); n, v = await p.evaluate(mid), await view(p); ok('two fingers zoom, without leaving a line', v['w'] > w * 2 and len(await lines(p)) == 1 and v['scale'] == 1, [w, v, len(await lines(p))]); ok('the spot between the fingers stays', near(m, n, 4), [m, n])
            await fingers([(.3, .4), (.7, .4)], [(.47, .4), (.53, .4)]); await fingers([(.3, .4), (.7, .4)], [(.45, .4), (.55, .4)]); ok('and back until the page fits', (await view(p))['w'] <= w + 1, await view(p)); await p.evaluate("document.querySelector('.desk-scroll').scrollTop = 0")
            await p.evaluate("async () => { const s = document.querySelector('.desk-scroll').getBoundingClientRect(); for (const [t, b] of [['pointerdown', 1], ['pointerup', 0]]) for (const k of [0, 1]) ptr(t, 60 + k, 'touch', s.left + s.width * (.4 + k * .2), s.top + s.height * .5, { width: 20, height: 20, buttons: b }); await frame(); }"); ok('a tap with two fingers takes the last thing back', not await lines(p), await lines(p))
            # a real pen: it writes whatever tool is chosen, and from then on fingers only move the page
            await tool(p, 'move'); await stroke(p, 2, 'pen', [[200, 400], [500, 420], [700, 400]], {'pressure': .25}); await stroke(p, 2, 'pen', [[200, 480], [700, 480]], {'pressure': .9}); l = await lines(p); ok('a pen writes at once', len(l) == 2 and near(l[0]['box'], [198, 398, 702, 420], 7), l); ok('a harder press makes a thicker line', (l[1]['box'][3] - l[1]['box'][1] if len(l) > 1 else 0) >= 4, l)
            await p.evaluate("""async () => { const go = (type, x, y) => ptr(type, 2, 'pen', ...at(x, y)); go('pointerdown', 200, 560); for (let x = 250; x <= 500; x += 50) go('pointermove', x, 560 + (x - 200) / 6); await frame();
              const end = performance.now() + 700; while (performance.now() < end); await pause(0); for (let x = 550; x <= 700; x += 50) go('pointermove', x, 610 - (x - 500) / 4); go('pointerup', 700, 560); await frame(); }""")
            l = await lines(p); ok('a page that was stuck does not take it for a rest', len(l) == 3 and l[2]['box'][3] > 600, l); await p.keyboard.press('Control+z')
            await p.evaluate("""async () => { const go = (type, x, y) => ptr(type, 2, 'pen', x, y), [x, y] = at(600, 560); go('pointerdown', ...at(200, 560)); for (let n = 250; n < 600; n += 50) go('pointermove', ...at(n, 575)); go('pointermove', x + 2.2, y + 1.1);
              const end = performance.now() + 1100; for (let i = 0; performance.now() < end; i++) { go('pointermove', x + (i % 2 ? 2.2 : -2.2), y + (i % 3 - 1) * 1.1); await frame(); } go('pointerup', x, y); await frame(); }""")
            l = await lines(p); ok('a pen that rests makes the line straight, also in a hand that trembles', len(l) == 3 and l[2]['box'][3] - l[2]['box'][1] < 9, l[2:]); await p.keyboard.press('Control+z')
            await p.wait_for_timeout(600); a = await view(p); await fingers([(.5, .7)], [(.5, .4)]); await p.wait_for_timeout(500); ok('fingers move the page now, also with the pen chosen', len(await lines(p)) == 2 and (flat or (await view(p))['y'] > a['y'] + 60), [a, await view(p)]); await p.evaluate("document.querySelector('.desk-scroll').scrollTop = 0")
            await p.evaluate("""async () => { const a = at(300, 600), b = at(600, 620), hand = at(700, 700); ptr('pointerdown', 70, 'touch', ...hand, { width: 70, height: 60 }); ptr('pointermove', 70, 'touch', hand[0] + 3, hand[1] + 2, { width: 70, height: 60 }); ptr('pointerdown', 3, 'pen', ...a); for (let i = 1; i <= 10; i++) { ptr('pointermove', 3, 'pen', a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); ptr('pointermove', 70, 'touch', hand[0] + i * 4, hand[1] + i * 5, { width: 70, height: 60 }); await frame(); } ptr('pointerdown', 71, 'touch', hand[0] - 80, hand[1], { width: 70, height: 60 }); ptr('pointerup', 3, 'pen', ...b); ptr('pointerup', 70, 'touch', hand[0] + 40, hand[1] + 50); ptr('pointerup', 71, 'touch', hand[0] - 80, hand[1]); await frame(); }""")
            l = await lines(p); ok('a hand resting on the glass changes nothing', len(l) == 3 and near(l[-1]['box'], [298, 598, 602, 622], 7) and (await view(p))['y'] < 2, [l, await view(p)])
            await stroke(p, 4, 'pen', [[400, 560], [420, 650]], {'buttons': 32, 'button': 5}); ok('the other end of the pen erases', len(await lines(p)) == 2, await lines(p)); await stroke(p, 4, 'pen', [[300, 478], [310, 500]], {'buttons': 2, 'button': 2}); ok('and so does its side button', len(await lines(p)) == 1, await lines(p))
            await p.wait_for_timeout(600); await tool(p, 'text'); q = await p.evaluate('at(250, 300)'); await p.touchscreen.tap(*q); await p.wait_for_timeout(600); await p.keyboard.type('Hello'); size = await p.evaluate("(() => { const t = document.querySelector('.typed-text.open'); return t && [parseFloat(getComputedStyle(t).fontSize), t.getBoundingClientRect().height]; })()"); ok('text to type is large enough on the glass', size and size[0] >= 16 and size[1] >= 17, size); await tool(p, 'move'); ok('and stays', await p.evaluate("document.querySelector('.typed-text')?.innerText") == 'Hello')
            small = await p.evaluate("[...document.querySelectorAll('.desk button, .desk a')].filter(b => b.offsetWidth && (b.offsetHeight < 32 || b.offsetWidth < 32)).map(b => b.ariaLabel || b.innerText)"); ok('everything can be hit with a finger', not small, small)
            out = await p.evaluate("[...document.querySelectorAll('.desk-in > div:not(.desk-paper) button, .desk-in > div a')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map(b => b.ariaLabel || b.innerText)"); ok('no button is outside the screen', not out, out)
            over = await p.evaluate("(() => { const b = [...document.querySelectorAll('.desk-in > div:not(.desk-paper) :is(button, a)')].filter(b => b.offsetWidth && !b.closest('.desk-opts, .menu')).map(b => [b.ariaLabel || b.innerText, b.getBoundingClientRect()]); return b.flatMap(([n, r], i) => b.slice(i + 1).filter(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1).map(([k]) => n + ' and ' + k)); })()"); ok('no button lies on another', not over, over)
            if SHOTS: await p.screenshot(path=SHOTS / f'desk-{name}-{size and ""}{c.pages[0].viewport_size["width"]}.png')
            await c.close()

        async def glass():
            """Chrome's own touch input, from the very bottom: the browser must not scroll or zoom the page itself."""
            where = 'Chrome, real touch events'; ok = check(where); c = await engines[0][1].new_context(service_workers='block', viewport={'width': 412, 'height': 800}, has_touch=True, is_mobile=True, device_scale_factor=2); p = await open_desk(c, where); s = await c.new_cdp_session(p)
            touch = lambda t, *pts: s.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i, 'radiusX': 9, 'radiusY': 9} for i, (x, y) in enumerate(pts)]})
            a = await view(p); await touch('touchStart', (200, 560))
            for i in range(1, 13): await touch('touchMove', (200, 560 - i * 16)); await p.wait_for_timeout(12)
            await touch('touchEnd'); b = await view(p); await p.wait_for_timeout(500); d = await view(p); flat = await p.evaluate("(() => { const s = document.querySelector('.desk-scroll'); return s.scrollHeight - s.clientHeight < 260; })()"); ok('a swipe moves the page', flat or abs(b['y'] - a['y'] - 192) < 25, [a, b]); ok('and it runs on a little', flat or d['y'] > b['y'] + 15, [b, d]); await p.evaluate("document.querySelector('.desk-scroll').scrollTop = 0")
            await touch('touchStart', (170, 300), (240, 300))
            for i in range(1, 13): await touch('touchMove', (170 - i * 8, 300), (240 + i * 8, 300)); await p.wait_for_timeout(12)
            await touch('touchEnd'); v = await view(p); ok('two fingers zoom the paper, not the browser', v['w'] > a['w'] * 2 and v['scale'] == 1 and v['page'] == 0, v)
            await p.evaluate("document.querySelector('.desk-scroll').scrollTo(0, 0)"); await tool(p, 'pen'); await touch('touchStart', (100, 240)); [await touch('touchMove', (100 + k * 9, 240)) for k in range(1, 12)]; await touch('touchEnd'); await p.wait_for_timeout(200); n = len(await lines(p))
            # The times are given: this computer may be slow, and then so is the finger. The second time the page is stuck in the middle of it
            one, two = {'x': 120, 'y': 330, 'id': 0}, {'x': 230, 'y': 340, 'id': 1}
            async def tapped():
                began = time.time()
                for after, kind, points in [(0, 'touchStart', [one]), (.02, 'touchStart', [one, two]), (.07, 'touchEnd', [two]), (.08, 'touchMove', [{**two, 'x': 231, 'y': 341}]), (.1, 'touchEnd', [])]: await s.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points, 'timestamp': began + after}); await p.wait_for_timeout(15)
                await p.wait_for_timeout(250); return len(await lines(p))
            left = await tapped(); ok('a tap with two fingers takes back, also when one lifts first', left == n - 1, [n, left])
            await p.keyboard.press('Control+Shift+z'); await p.evaluate("addEventListener('pointerup', () => { const end = performance.now() + 450; while (performance.now() < end); }, { once: true, capture: true })"); left = await tapped(); ok('and when the page was stuck for a moment', left == n - 1, [n, left])
            if n - 1 < len(await lines(p)): await p.keyboard.press('Control+z')
            await p.evaluate("document.querySelector('.desk-scroll').scrollTo(0, 0)"); await tool(p, 'pen'); await touch('touchStart', (120, 200)); [await touch('touchMove', (120 + i * 9, 200 + i * 2)) for i in range(1, 16)]; await touch('touchEnd'); await p.wait_for_timeout(80); ok('a finger writes', len(await lines(p)) == 1 and (await view(p))['y'] == 0, await lines(p))
            # two fingers while the eraser is chosen: the first one may land on a line
            async def drag(y, n=15): await touch('touchStart', (120, y)); [await touch('touchMove', (120 + i * 9, y)) for i in range(1, n)]; await touch('touchEnd'); await p.wait_for_timeout(120)
            for _ in range(len(await lines(p))): await p.keyboard.press('Control+z')
            await p.evaluate("document.querySelector('.desk-scroll').scrollTo(0, 0)"); await drag(200); await drag(300); two = await lines(p); await tool(p, 'eraser')
            await touch('touchStart', (160, 300)); await touch('touchStart', (160, 300), (230, 360)); [await touch('touchMove', (160 - i * 2, 300 - i), (230 + i * 2, 360 + i)) for i in range(1, 9)]; await touch('touchEnd'); await p.wait_for_timeout(300)
            left = await lines(p); ok('zooming with the eraser rubs nothing out', len(two) == 2 and len(left) == 2, [two, left]); await p.evaluate("document.querySelector('.desk-scroll').scrollTo(0, 0)")
            r = await p.evaluate("(() => { const r = [...document.querySelectorAll('.leaf path')].at(-1).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()"); await touch('touchStart', r); await touch('touchEnd'); await p.wait_for_timeout(200); ok('one finger still rubs a line out', len(await lines(p)) == 1, [r, await lines(p)]); await tool(p, 'pen')
            await s.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': 120, 'y': 320, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .4, 'clickCount': 1}); [await s.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 120 + i * 9, 'y': 320, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .2 + i * .05}) for i in range(1, 16)]; await s.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': 255, 'y': 320, 'button': 'left', 'pointerType': 'pen'}); await p.wait_for_timeout(80); ok('a pen writes', len(await lines(p)) == 2, await lines(p))
            await c.close()

        jobs = [mouse(n, b) for n, b in engines] + [tablet(n, b, s) for n, b in engines for s in ((390, 760), (820, 1100))] + [tablet('Chrome', engines[0][1], x) for x in ((280, 653), (768, 1000))] + [glass()]
        for r in await asyncio.gather(*jobs, return_exceptions=True):
            if isinstance(r, Exception): results.append((False, 'the check ran to its end', f'{type(r).__name__}: {str(r)[:300]}'))
        for _, b in engines: await b.close()
    bad = [r for r in results if not r[0]]
    for _, name, why in bad: print(f'  FAIL  {name}' + (f'   {str(why)[:420]}' if why != '' else ''))
    print(f'{len(results) - len(bad)} of {len(results)} checks of the desk passed.'); sys.exit(bool(bad))
if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8'); asyncio.run(main())
