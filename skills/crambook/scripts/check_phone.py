"""Checks the site the way a phone sees it, above all iOS 26 and 27 Safari with its floating address pill.

    pip install playwright && playwright install chromium webkit
    npm run dev                                         # in the site folder, in another terminal
    python check_phone.py [http://127.0.0.1:8787/] [folder for pictures]

No computer shows Safari's own pill or keyboard, so this recreates what they do to a page: safe areas, a small visible part
while typing (numbers measured on real iPhones, see references/phones.md) and the rules Safari colours its bars by.
WebKit is Safari's engine; it is skipped when it is not installed. Finish on a real iPhone. Exits with 1 when something fails.
"""
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright
import stand_in
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

COURSE = '--course' in sys.argv; sys.argv = [a for a in sys.argv if a != '--course']          # only what depends on the course: every topic, the tables, and the pages on two sizes
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/').rstrip('/') + '/'
SHOTS = Path(sys.argv[2]) if len(sys.argv) > 2 else None
SIZES = [(280, 653), (320, 568), (375, 667), (393, 714), (430, 790), (466, 552), (669, 800), (820, 1100), (852, 393)]   # 280 is the first folding phone when shut, 466 a folding iPhone when shut, 852 a phone on its side
REAL = []       # the real papers and the desk to write on, when the site has them
LARGE = [(393, 714), (820, 1100), (1280, 800)]   # with the text of the browser set to 24 instead of 16
# (name, layout height, visible height, how far Safari moved the visible part down)
KEYBOARDS = [('iOS 27, page keeps its height', 552, 270, 29), ('iOS 27.3, page shrinks', 272, 174, 0), ('Android', 714, 380, 0)]
FAKE = """(() => { const v = new EventTarget(); let s = null; for (const k of ['height', 'width', 'offsetTop', 'offsetLeft', 'scale', 'pageTop', 'pageLeft'])
  Object.defineProperty(v, k, { get: () => s?.[k] ?? { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, pageTop: scrollY + (s?.offsetTop ?? 0), pageLeft: 0 }[k] });
  Object.defineProperty(window, 'visualViewport', { value: v, configurable: true });
  window.__keyboard = x => { s = x; v.dispatchEvent(new Event('resize')); v.dispatchEvent(new Event('scroll')); }; })()"""
READY = "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai"
SMALL = """() => [...document.querySelectorAll('button, a[href], input, [role=option], [role=switch]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert], p, li > small, .progress, .skip, .topic-meta, .q-head, td') && e.type !== 'file' && (r.height < 32 || r.width < 32); })
  .map(e => e.tagName.toLowerCase() + '.' + (e.className.baseVal ?? e.className) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))"""
ZOOM = "[...document.querySelectorAll('input:not([type=file], [type=checkbox]), textarea')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length"
LONGEST = """async () => { try { const { default: topics } = await import(new URL('course/topics.js', document.baseURI));
  const b = document.querySelector('.flash-side b'); if (b) b.textContent = topics.flatMap(t => (t.terms || []).flat()).join(' ').replace(/<[^>]+>/g, ' ').split(/\\s+/).sort((x, y) => y.length - x.length)[0]; } catch { /* a single file: the card it shows is checked */ } }"""
# (width, letters of the browser): 262 is a phone of 393 with the page zoomed to 150%
TIGHT = [(262, 16), (320, 16), (360, 16), (393, 24)]
TABLES = r"""() => { const out = new Set(); for (const t of document.querySelectorAll('main .tablewrap > table')) { if (!t.offsetWidth) continue; const name = '"' + t.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) + '"', walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
    if (parseFloat(getComputedStyle(t).fontSize) < 13) out.add('letters under 13px in the table ' + name);
    for (let n; n = walk.nextNode();) for (const m of n.data.matchAll(/[\p{L}\p{N}]+/gu)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].filter(b => b.width > 0).map(b => Math.round(b.top / 8))).size > 1) out.add(`the word "${m[0]}" is broken in two in the table ` + name); } } return [...out]; }"""
OUTSIDE = """([l, r]) => [...document.querySelectorAll('.bar *, main *, .tabbar *, .ai-open .ai *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && !e.childElementCount && (e.textContent.trim() || e.matches('input, svg')) && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.formula, pre, .menu, svg *') && (b.left < l - 1 || b.right > innerWidth - r + 1); }).slice(0, 3).map(e => e.tagName + '.' + (e.className.baseVal ?? e.className) + ' ' + e.textContent.trim().slice(0, 20))"""

async def main():
    async with async_playwright() as pw:
        good, bad, notes = 0, {}, set(); engines = [('chromium', await pw.chromium.launch())]
        try: engines.append(('webkit', await pw.webkit.launch()))
        except Exception: notes.add('WebKit is not installed, so only Chromium was used: playwright install webkit')
        def test(ok, what, where):
            nonlocal good
            if ok: good += 1
            else: bad.setdefault(what, []).append(where)
        async def page(engine, w, h, init=None, inset=None):
            c = await engine.new_context(service_workers='block', viewport={'width': w, 'height': h}, has_touch=True, reduced_motion='reduce', device_scale_factor=2); c.set_default_timeout(6000); await stand_in.ai(c); p = await c.new_page()
            if init: await p.add_init_script(init)
            if inset: s = await c.new_cdp_session(p); await s.send('Emulation.setSafeAreaInsetsOverride', {'insets': inset})
            p.on('pageerror', lambda e: test(False, f'page error: {str(e)[:120]}', f'{w}x{h}')); return p
        async def go(p, r): await p.goto(BASE + '#/' + r); await stand_in.until(p, READY); await p.wait_for_timeout(150)
        async def shot(p, name):
            if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True); await p.screenshot(path=SHOTS / (name.replace(' ', '-') + '.png'))

        async def fits(name, engine, w, h):
            p = await page(engine, w, h)
            for r in ('', 'learn', 'practice', 'practice/drills', 'practice/cards', 'practice/mistakes', 'papers', *REAL, 'sheet', 'sheet/lists', 'sheet/comparisons'):
                at = f'{name} {w}x{h} /{r}'
                if r == 'practice/mistakes':                             # some wrong answers first, or the page is empty
                    try: await p.evaluate("(async () => { const d = await import(new URL('app/data.js', document.baseURI).href); d.questions.slice(0, 40).forEach(q => d.record(q, false)); })()")
                    except Exception: pass
                await go(p, r)
                if r == 'practice/cards': await p.evaluate(LONGEST)   # the cards are shuffled, so put the longest word of the course on this one
                test(await p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), 'the page scrolls sideways', at)
                test(await p.evaluate("(() => { const m = document.querySelector('.setup')?.getBoundingClientRect(); return !m || [...document.querySelectorAll('.setup > *')].every(e => e.getBoundingClientRect().right <= m.right + 1); })()"), 'a control above the questions sticks out of its row', at)
                if r == 'practice/drills' and await p.locator('.q-eqs').count(): await p.locator('.q-eqs .dis-btn').first.click(); await p.wait_for_timeout(400); test(await p.evaluate("[...document.querySelectorAll('.q-eqs *')].every(e => e.getBoundingClientRect().right <= innerWidth - 8)"), 'an equation in a question is too wide', at)
                if r == 'practice/drills' and await p.locator('.first-btn').count(): await p.locator('.first-btn').first.click(); await p.wait_for_timeout(400); test(await p.evaluate("[...document.querySelectorAll('.first-tip *')].every(e => e.getBoundingClientRect().right <= innerWidth - 8)"), 'the calculate-first tip is too wide', at)
                if r == 'sheet' and await p.locator('.switch').count() > 1: await p.locator('.switch').first.click(); await p.wait_for_timeout(120); test(await p.evaluate("[...document.querySelectorAll('.sheet li, .sheet li *')].every(e => e.getBoundingClientRect().right <= innerWidth - 8)"), 'an equation on the cram sheet is too wide', at)
                spare = await p.evaluate("Math.round(document.documentElement.scrollHeight - Math.max(innerHeight, document.body.getBoundingClientRect().bottom + scrollY))"); test(spare < 5, 'there is empty space after the end of the page', f'{at}: {spare}px')
                if r in ('practice', 'practice/drills', 'practice/cards', 'practice/mistakes', 'sheet') and await p.locator('main .select-btn:visible').count():
                    await p.evaluate('scrollTo(0, 0)'); await p.locator('main .select-btn:visible').first.click(); await p.wait_for_timeout(260)
                    test(await p.evaluate("(() => { const m = document.querySelector('.select.open .menu')?.getBoundingClientRect(), low = document.querySelector('.tabbar')?.getBoundingClientRect(); return !!m && m.left >= 0 && m.right <= innerWidth && m.height >= Math.min(100, 32 * document.querySelectorAll('.select.open [role=option]').length) && m.bottom <= (low?.height ? low.top : innerHeight) + 1 && [...document.querySelectorAll('.select.open [role=option]')].every(o => o.offsetHeight >= 32 && o.scrollWidth <= o.clientWidth); })()"), 'an open dropdown does not fit on the screen', at); await p.keyboard.press('Escape'); await p.wait_for_timeout(200)
                if w < 700: small = await p.evaluate(SMALL); test(not small, 'too small to tap: ' + ', '.join(sorted(set(small))[:4]), at)
                zoom = await p.evaluate(ZOOM); test(not (zoom and w < 1000), 'Safari zooms in on a text box under 16px', at)
            await p.context.close()

        async def topics(p): await go(p, ''); return await p.evaluate("[...document.querySelectorAll('.topics a')].map(a => a.getAttribute('href').slice(2))")

        async def every(engine, part, parts):
            # every topic, with all its questions shown: code, tables and question types the first topic may not have
            p = await page(engine, 393, 714)
            for r in (await topics(p))[part::parts]:
                await go(p, r); await p.evaluate("document.querySelectorAll('.topic > section > .btn.ghost, .topic .dis-btn[aria-expanded=false]').forEach(b => b.closest('.toc-mobile') || b.click())"); await p.wait_for_timeout(60)
                small = await p.evaluate(SMALL); test(not small, 'too small to tap: ' + ', '.join(sorted(set(small))[:4]), f'393x714 /{r}')
                test(not await p.evaluate(ZOOM), 'Safari zooms in on a text box under 16px', f'393x714 /{r}')
                if not await p.locator('main .tablewrap').count(): continue
                for w, letters in TIGHT:                # a zoomed page or large letters: the words of a table stay whole and can be read
                    await p.set_viewport_size({'width': w, 'height': 714}); await p.evaluate("n => { document.documentElement.style.fontSize = n + 'px'; }", letters); await p.wait_for_timeout(30); broken = await p.evaluate(TABLES); test(not broken, '; '.join(broken[:2]), f'{w}px wide, letters {letters} /{r}')
                await p.set_viewport_size({'width': 393, 'height': 714}); await p.evaluate("document.documentElement.style.fontSize = ''")
            await p.context.close()

        async def edges(name, engine):
            # Safari takes the colour behind its pill and clock from these
            p = await page(engine, 393, 714); await go(p, 'learn')
            clear = "s => { const c = getComputedStyle(document.querySelector(s)).backgroundColor; return c === 'transparent' || /, 0(\\.\\d+)?\\)$|\\/ 0?\\.\\d+\\)$/.test(c); }"
            for s in ('html', 'body', '.top', '.tabbar'): test(not await p.evaluate(clear, s), f'{s} is see-through, so Safari picks its own colour there', name)
            r = await p.evaluate("(() => { const r = document.querySelector('.tabbar').getBoundingClientRect(); return [r.left, innerWidth - r.right, innerHeight - r.bottom]; })()"); test(all(abs(x) < 1 for x in r), 'the tab bar does not touch the bottom edge and both sides', name)
            if await p.locator('.tabbar [data-ai-toggle]').count(): await p.evaluate("document.querySelector('.tabbar [data-ai-toggle]').click()"); await p.wait_for_timeout(450); await p.locator('.ai-head [aria-label=Close]').click(); await p.wait_for_timeout(500)
            left = await p.evaluate("[...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.position === 'fixed' && c.display !== 'none' && r.width > innerWidth * .7 && !e.matches('.tabbar, .top') && c.backgroundColor !== 'rgba(0, 0, 0, 0)' && (c.visibility === 'hidden' || c.opacity === '0') && r.height > 200; }).map(e => '.' + e.className)")
            test(not left, f'{", ".join(left)} still there after closing: iOS 27 keeps its colour behind the pill (needs display: none)', name); await p.context.close()

        async def insets(w, h, inset):
            at = f'{w}x{h}, safe area {inset}'; p = await page(engines[0][1], w, h, inset=inset)
            for r in ('', 'learn', 'practice'):
                await go(p, r); out = await p.evaluate(OUTSIDE, [inset['left'], inset['right']]); test(not out, f'under the notch or corner: {out}', f'{at} /{r}')
                if w < 700:
                    low = await p.evaluate("Math.max(...[...document.querySelectorAll('.tabbar span')].filter(e => e.offsetWidth && e.textContent).map(e => e.getBoundingClientRect().bottom))"); test(low <= h - inset['bottom'] - 6, 'the labels of the tab bar are where the small pill floats', at)
                    await p.wait_for_timeout(650); await p.evaluate('scrollTo(0, 1e6)'); await p.wait_for_timeout(60); end = await p.evaluate("[document.querySelector('#main').getBoundingClientRect().bottom, document.querySelector('.tabbar').getBoundingClientRect().top]"); test(end[0] <= end[1] + 50, 'the end of the page is behind the tab bar', at)
            await shot(p, f'inset {w}'); await p.context.close()

        async def on_paper(name, engine):
            # the desk covers the whole screen: its bars lie at the edges now, and a text that is typed has to stay above the keyboard
            p = await page(engine, 393, 714, FAKE); await go(p, REAL[1]); clear = "s => { const c = getComputedStyle(document.querySelector(s)).backgroundColor; return c === 'transparent' || /, 0(\\.\\d+)?\\)$|\\/ 0?\\.\\d+\\)$/.test(c); }"
            for s in ('.desk-left', '.desk-tools'): test(not await p.evaluate(clear, s), f'{s} is see-through, so Safari picks its own colour there', name)
            r = await p.evaluate("(() => { const r = document.querySelector('.desk-tools').getBoundingClientRect(); return [r.left, innerWidth - r.right, innerHeight - r.bottom]; })()"); test(all(abs(x) < 1 for x in r), 'the tools do not touch the bottom edge and both sides', name)
            await p.evaluate("document.querySelector('.desk-tools [data-value=text]').click()"); q = await p.evaluate("(() => { const r = document.querySelector('.desk-scroll').getBoundingClientRect(); return [r.left + 90, r.bottom - 60]; })()"); await p.touchscreen.tap(*q); await p.wait_for_timeout(120); await p.keyboard.type('one')
            await p.set_viewport_size({'width': 393, 'height': 552}); await p.evaluate('x => __keyboard(x)', {'height': 270, 'offsetTop': 29}); await p.wait_for_timeout(900); r = await p.evaluate("(() => { const r = document.querySelector('.typed-text.open')?.getBoundingClientRect(); return r && [r.top, r.bottom]; })()"); test(bool(r) and r[0] >= 29 and r[1] <= 299, 'a text on a real paper is covered while typing', f'{name}: {r and [round(x) for x in r]}'); await shot(p, f'desk typing {name}'); await p.context.close()

        async def typing(name, engine, kb):
            label, tall, seen, down = kb; at = f'{name}, {label}'; p = await page(engine, 393, 714, FAKE)
            async def up(): await p.set_viewport_size({'width': 393, 'height': tall}); await p.evaluate('x => __keyboard(x)', {'height': seen, 'offsetTop': down}); await p.wait_for_timeout(350)
            async def shut(): await p.evaluate("document.activeElement.blur()"); await p.set_viewport_size({'width': 393, 'height': 714}); await p.evaluate("__keyboard({ offsetTop: 24, height: innerHeight - 24 })"); await p.wait_for_timeout(300)   # iOS 26.0 leaves 24 behind
            where = "s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }"
            async def visible(sel, what, room=0):
                r = await p.evaluate(where, sel); test(bool(r) and r[0] >= down - 1 and r[1] <= down + seen - room + 1, f'{what} is covered while typing', f'{at}: {r and [round(x) for x in r]}, visible is {down} to {down + seen}')
            await go(p, 'practice')
            if await p.evaluate("document.documentElement.dataset.ai === 'on'"):
                await p.evaluate("document.querySelector('.tabbar [data-ai-toggle]').click()"); await p.wait_for_timeout(400)
                if await p.locator('.key-form').count(): await p.locator('.key-in').focus(); await up(); await visible('.key-in', 'the box for the AI key', 8); await shot(p, f'key {name} {label}'); await shut(); await stand_in.put_in_key(p)
                await p.locator('.ai textarea').focus(); await up()
                await visible('.ai textarea', 'the question box of the AI', 8); await visible('.send', 'the Send button of the AI', 8); await visible('.ai-head', 'the top of the AI panel'); await shot(p, f'typing {name} {label}'); await shut()
                r = await p.evaluate(where, '.ai'); test(abs(r[0]) < 1 and abs(r[1] - 714) < 1, 'the AI panel stays small after the keyboard closes', f'{at}: {r}'); await p.locator('.ai-head [aria-label=Close]').click(); await p.wait_for_timeout(350)
            else: notes.add('This site has no AI, so its question box was not checked')
            await p.locator('.search-btn').click(); await p.wait_for_timeout(200); await p.keyboard.type('e'); await up(); await visible('.finder input', 'the search box'); await visible('.finder', 'the end of the search results'); await shut(); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.wait_for_timeout(350)
            await go(p, 'practice/drills'); box = p.locator('main :is(input:not([type=file], [type=checkbox]), textarea):visible')
            if not await box.count():                                     # a course without drills: the first topic where something is typed
                for r in await topics(p):
                    await go(p, r)
                    if await box.count(): break
                else: notes.add('No question here is answered by typing, so that was not checked'); await p.context.close(); return
            await box.last.focus(); await up()
            r = await p.evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return [r.top, r.bottom]; })()"); test(r[0] >= down and r[1] <= down + seen, 'the answer box is covered while typing', f'{at}: {[round(x) for x in r]}')
            bar = await p.evaluate("(() => { const e = document.querySelector('.tabbar'), r = e.getBoundingClientRect(); return r.height ? r.top : 1e6; })()"); test(bar >= down + seen - 1, 'the tab bar takes up room above the keyboard', at)
            # a finger scrolls on to the end, and Safari changes its sizes a little more: the page must stay where the finger left it, or "Next" is gone before it can be tapped
            r = await p.evaluate("""async ([seen, down]) => { document.querySelector('main').dispatchEvent(new TouchEvent('touchmove', { bubbles: true })); const wait = ms => new Promise(r => setTimeout(r, ms)); scrollTo(0, 1e6); await wait(150);
                const was = scrollY, box = document.activeElement.getBoundingClientRect(); __keyboard({ height: seen - 14, offsetTop: down }); await wait(300); __keyboard({ height: seen, offsetTop: down }); await wait(300); return [was, scrollY, box.bottom < down]; }""", [seen, down]); test(r[1] >= r[0] - 20, 'the page is thrown back while a finger scrolls it with the keyboard open', f'{at}: from {r[0]} to {r[1]}'); await shut()
            test(await p.evaluate("document.querySelector('.tabbar').getBoundingClientRect().bottom === innerHeight && document.querySelector('.tabbar').offsetHeight > 0"), 'the tab bar is not at the bottom after the keyboard closes', at); await p.context.close()

        first = await engines[0][1].new_page(service_workers='block'); await first.goto(BASE); await stand_in.until(first, "document.querySelector('#main')?.childElementCount")
        try: REAL.extend(await first.evaluate("(async () => { const { default: all } = await import(document.querySelector('script[type=importmap]') ? 'course/originals.js' : new URL('course/originals.js', document.baseURI).href); return all.length ? ['papers/originals', 'papers/originals/' + all[0].id] : []; })()"))
        except Exception: pass                                            # a single file, or a site from before version 5
        await first.close(); big = await pw.chromium.launch(args=['--blink-settings=defaultFontSize=24'])
        jobs = [(f'{n} {w}x{h}', fits(n, e, w, h)) for n, e in engines for w, h in SIZES] + [(f'large text {w}x{h}', fits('large text', big, w, h)) for w, h in LARGE] + [(f'every topic, part {i + 1}', every(engines[0][1], i, 3)) for i in range(3)] + [(f'{n}, edges', edges(n, e)) for n, e in engines] + [(f'{n}, {k[0]}', typing(n, e, k)) for n, e in engines for k in KEYBOARDS]
        if REAL: jobs += [(f'{n}, a text on a real paper', on_paper(n, e)) for n, e in engines]
        jobs += [('notch at the top', insets(393, 852, {'top': 59, 'bottom': 34, 'left': 0, 'right': 0})), ('notch at the side', insets(852, 393, {'top': 0, 'bottom': 21, 'left': 59, 'right': 59}))]
        if COURSE:
            keep = lambda n: n.startswith('every topic') or n in ('Chrome 393x714', 'Chrome 280x653', 'chromium 393x714', 'chromium 280x653')
            for n, j in jobs: keep(n) or j.close()
            jobs = [j for j in jobs if keep(j[0])]
        gate = asyncio.Semaphore(6)
        async def run(name, job):
            async with gate:
                try: await job
                except Exception as e: test(False, 'the check itself stopped: ' + str(e)[:260].replace('\n', ' '), name)
        await asyncio.gather(*[run(*j) for j in jobs])
        for e in [big, *(e for _, e in engines)]: await e.close()
        for what, places in bad.items(): print(f'  {what}\n      {"; ".join(places[:3])}' + (f' and {len(places) - 3} more' if len(places) > 3 else ''))
        for n in sorted(notes): print('Note:', n)
        print(f'{good} of {good + sum(map(len, bad.values()))} phone checks passed.'); sys.exit(bool(bad))
asyncio.run(main())
