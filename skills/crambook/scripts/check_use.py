"""Uses the site like a student who is not careful, and checks that nothing is lost and nothing breaks: a paper that is left and
opened again, a reload, Back, two tabs, a slow connection, the keyboard, Enter pressed twice, a new chat while an answer arrives, a note that is
typed and drawn on.
It also fills in every answer the site shows and types it back: each one must be accepted. And text in Arabic or Hebrew must run from the right.

    pip install playwright && playwright install chromium webkit
    npm run dev                                         # in the site folder, in another terminal
    python check_use.py [http://127.0.0.1:8787/]        # or the path of a site that is one HTML file: dist/course.html

Works with any course and any settings.json. The AI is a stand-in. Exits with 1 when something fails.
--course: only what depends on the course: the answers, the marks and the direction of the text. The rest is about the engine, which is tested before each release.
"""
import asyncio, base64, hashlib, json, re, sys
from pathlib import Path
from playwright.async_api import async_playwright
import stand_in
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ASK_BESIDE = "side => { const b = document.querySelector('.ask-btn').getBoundingClientRect(), s = document.querySelector(side).getBoundingClientRect(); return b.width >= 44 && b.width <= 54 && b.right <= s.left && !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.ask-btn'); }"
COURSE = '--course' in sys.argv; sys.argv = [a for a in sys.argv if a != '--course']
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/'
BASE = Path(BASE).resolve().as_uri() if BASE.endswith('.html') and '://' not in BASE else BASE.rstrip('/') + '/'
READY = "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai"
SAVED = "end => localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('.' + end)) || '')"
FILL = """() => [...document.querySelectorAll('.q')].filter(q => !q.closest('.drill')).map(q => { q.querySelector('.fill-btn')?.click(); return /fill|calc/.test(q.dataset.type) ? [...q.querySelectorAll('input.blank, input.num')].map(i => i.value) : null; })"""
TYPE = """all => [...document.querySelectorAll('.q')].filter(q => !q.closest('.drill')).map((q, n) => { if (!all[n]) return null; [...q.querySelectorAll('input.blank, input.num')].forEach((e, i) => { e.value = all[n][i]; }); [...q.querySelectorAll('.q-actions .btn')].find(b => b.textContent === 'Check answer').click(); return q.classList.contains('right') ? null : q.querySelector('.q-text').textContent.slice(0, 50) + ': ' + all[n].join(', '); }).filter(Boolean)"""

# Arabic, Hebrew: such text must run from the right, and a line in Latin letters inside it must keep its full stop and its numbers in place
SIDES = r"""() => { const R = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/g, n = (s, r) => (s.match(r) || []).length, out = [];
  for (const e of document.querySelectorAll('main *, dialog[open] *, .ai-log *')) { const own = [...e.childNodes].filter(c => c.nodeType === 3).map(c => c.data).join(' ').trim(); if (!own || !e.offsetWidth || e.closest('svg, pre, .code')) continue;
    const s = getComputedStyle(e), all = e.textContent.trim(); if (n(own, R) > 1.5 * n(own, /[a-z\u00c0-\u024f]/gi) && s.direction !== 'rtl') out.push('from the left: ' + all.slice(0, 40));
    if (s.direction === 'rtl' && s.unicodeBidi !== 'plaintext' && !n(all, R) && /[a-z]/i.test(all) && /[.?!:)]$|^[\d($]/.test(all)) out.push('from the right: ' + all.slice(0, 40)); } return [...new Set(out)]; }"""

async def main():
    async with async_playwright() as pw:
        good, bad, notes = 0, {}, set(); engines = [('chromium', await pw.chromium.launch())]
        try: engines.append(('webkit', await pw.webkit.launch()))
        except Exception: notes.add('WebKit is not installed, so only Chromium was used: playwright install webkit')
        def test(ok, what, where):
            nonlocal good
            if ok: good += 1
            else: bad.setdefault(what, []).append(str(where))
        async def context(engine, name, w=1280, h=800):
            c = await engine.new_context(service_workers='block', viewport={'width': w, 'height': h}, reduced_motion='reduce'); c.set_default_timeout(7000); await stand_in.ai(c)
            c.on('weberror', lambda e: test(False, f'error in the browser: {str(e.error)[:140]}', name)); return c
        async def go(p, r, wait=250): await p.goto(BASE + '#/' + r); await stand_in.until(p, READY); await p.wait_for_timeout(wait)
        async def nap(p, ms=250): await p.wait_for_timeout(ms)
        async def soon(p, what, ms=4000):
            """A slow computer needs more time. What is asked afterwards stays the same."""
            try: await stand_in.until(p, what, ms)
            except TimeoutError: pass
        focus = "s => !!document.activeElement?.matches(s)"

        # what is on this site
        c = await context(engines[0][1], 'start'); p = await c.new_page(); await go(p, ''); has_ai = await p.evaluate("document.documentElement.dataset.ai === 'on'")
        topics = await p.evaluate("[...new Set([...document.querySelectorAll('.topics a')].map(a => a.getAttribute('href').slice(2)))]"); await go(p, topics[-1]); title = await p.inner_text('h1')
        await go(p, 'practice'); tabs = await p.evaluate("[...document.querySelectorAll('main > .segmented [data-value]')].map(b => b.dataset.value)"); await go(p, 'papers'); papers = await p.evaluate("[...new Set([...document.querySelectorAll('.paper a[href$=timed]')].map(a => a.getAttribute('href').slice(2)))]"); await c.close()
        if not has_ai: notes.add('This site has no AI, so it was not checked')

        async def moving(name, engine):
            c = await context(engine, name, h=520); p = await c.new_page(); await go(p, 'learn'); here = await p.evaluate('location.hash')
            await p.keyboard.press('Control+k'); await nap(p)
            if await p.locator('#found-1').count():
                await p.hover('#found-1'); test(await p.locator('.finder input').get_attribute('aria-activedescendant') == 'found-1', 'the first movement of the mouse misses a search result', name)
            await p.keyboard.press('Escape'); await nap(p, 350)
            await p.evaluate("document.querySelector('.skip').focus()"); await p.keyboard.press('Enter'); await nap(p); test(await p.evaluate("document.documentElement.dataset.page") == 'learn' and await p.evaluate(focus, '#main'), '"Skip to content" leaves the page', name)
            await p.keyboard.press('Shift+ArrowRight'); await nap(p); test(await p.evaluate('location.hash') == here, 'Shift and an arrow key, for selecting text, opens another topic', name)
            if len(topics) > 1:
                await go(p, topics[0]); await p.keyboard.press(await p.evaluate("document.querySelector('.topic').dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'")); await nap(p); test(await p.evaluate('location.hash') == '#/' + topics[1], 'the arrow key does not open the next topic', name)
                # reading in the middle of a page, away and Back
                await go(p, topics[0]); await p.evaluate('scrollTo(0, 420)'); await nap(p, 300); y = await p.evaluate('scrollY'); await p.evaluate("document.querySelector('.prevnext .next').click()"); await nap(p, 350); test(await p.evaluate('scrollY') < 5, 'a new topic does not start at the top', name)
                await p.go_back(); await nap(p, 400); back = await p.evaluate('scrollY'); test(abs(back - y) < 60, 'Back does not lead to where the student was reading', f'{name}: {y} became {back}')
                await p.reload(); await stand_in.until(p, READY); await nap(p, 300); back = await p.evaluate('scrollY'); test(abs(back - y) < 60, 'a reload does not lead to where the student was reading', f'{name}: {y} became {back}')
            for odd in ('%E0%A4%A', 'constructor', 'learn/nothing', 'learn/%', 'papers/nothing/timed', 'papers/originals/nothing', 'practice/nothing'):
                await p.evaluate("x => { location.hash = '#/' + x; }", odd); await nap(p, 150); test(await p.evaluate("document.querySelector('#main').childElementCount > 0"), 'an address that does not exist shows an empty page', f'{name}: #/{odd}')
                await p.reload(); await nap(p, 100); await stand_in.until(p, READY)
            await go(p, 'learn'); dark = await p.evaluate("document.documentElement.dataset.theme"); await p.evaluate("{ const b = document.querySelector('.theme'); b.click(); setTimeout(() => b.click(), 40); }"); await nap(p, 500); await soon(p, f"document.documentElement.dataset.theme === '{dark}'"); test(await p.evaluate("document.documentElement.dataset.theme") == dark, 'two quick clicks on the light and dark button', name)
            await p.keyboard.press('Control+k'); await p.keyboard.type(title); await nap(p, 100); await p.keyboard.press('Enter'); await nap(p, 350); test(await p.evaluate('location.hash') == '#/' + topics[-1], 'search does not find a topic by its title', f'{name}: {title}')
            await p.keyboard.press('Control+k'); await p.keyboard.type('zzzqqq'); await nap(p, 100); test(await p.locator('.finder li').count() == 1, 'a search without results shows nothing', name); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await nap(p, 350)
            await go(p, 'practice'); await p.locator('.setup .select-btn').first.click(); test(not await p.evaluate("(() => { const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; })()"), 'an open dropdown swallows Ctrl and R', name); await c.close()

        async def answers(name, engine, part):
            """Every answer the site fills in must be right when a student types it."""
            c = await context(engine, name); p = await c.new_page()
            for r in part:
                await go(p, r, 60); more = "document.querySelector('.topic > section > .btn.ghost:not([hidden])')"
                for _ in range(9):
                    if not await p.evaluate(f"(() => {{ const b = {more}; b?.click(); return !!b; }})()"): break
                given = await p.evaluate(FILL); test(await p.evaluate("![...document.querySelectorAll('.q .fix')].some(e => !e.closest('.drill'))"), 'an answer that was filled in is marked wrong', f'{name} {r}')
                wrong = await p.evaluate(SIDES); test(not wrong, 'text reads from the wrong side', f"{r}: {'; '.join(wrong[:3])}")
                await p.reload(); await stand_in.until(p, READY); await nap(p, 60)
                for _ in range(9):
                    if not await p.evaluate(f"(() => {{ const b = {more}; b?.click(); return !!b; }})()"): break
                for w in await p.evaluate(TYPE, given): test(False, 'an answer the site shows is not accepted when it is typed', f'{r}: {w}')
                test(True, '', '')
            await c.close()

        async def sides(name, engine):
            c = await context(engine, name); p = await c.new_page()
            for r in ['home', 'sheet', 'sheet/lists', 'sheet/comparisons', 'papers', *[x.replace('/timed', '') for x in papers], *['practice/' + t for t in tabs], 'search']:
                if r == 'search': await p.keyboard.press('Control+k'); await nap(p, 100)
                else: await go(p, r, 100)
                wrong = await p.evaluate(SIDES); test(not wrong, 'text reads from the wrong side', f"{r}: {'; '.join(wrong[:3])}")
            await c.close()

        async def twice(name, engine):
            c = await context(engine, name); p = await c.new_page()
            if 'drills' in tabs:
                await go(p, 'practice/drills'); boxes = p.locator('.drill input.num'); n = await boxes.count()
                for i in range(n): await boxes.nth(i).fill('123456789')
                await boxes.nth(n - 1).focus(); await p.keyboard.press('Enter'); await nap(p); one = await p.locator('.drill .fix').count(); await boxes.nth(n - 1).focus(); await p.keyboard.press('Enter'); await nap(p); test(one > 0 and one == await p.locator('.drill .fix').count(), 'Enter pressed twice marks a calculation twice', name)
            if 'cards' in tabs:
                await go(p, 'practice/cards'); t = "document.querySelector('.flash b').textContent"; first = await p.evaluate(t); await p.focus('.flash'); await p.keyboard.press('Space'); await nap(p, 350); test(await p.locator('.flash.open').count() == 1, 'the space bar does not turn a flashcard', name)
                await p.locator('.rate .btn').last.focus(); await p.keyboard.press('Space'); await nap(p, 350); test(await p.evaluate(t) != first and not await p.locator('.flash.open').count(), 'the space bar on "I knew it" does not go to the next card', name)
            await c.close()

        async def ticking(name, engine):
            """Dropdowns with tick boxes: several at once, kept after a reload, and a press beside the menu only closes it."""
            c = await context(engine, name); p = await c.new_page(); await go(p, 'practice'); field = p.locator('.setup .field').first; button = field.locator('.select-btn'); rows = field.locator('[role=option]'); is_open = "() => !!document.querySelector('.select.open')"
            total = lambda: p.evaluate("Number(document.querySelector('.setup-go .muted').textContent.replace(/,/g, '').match(/\\d+/)?.[0] ?? -1)"); ticked = "() => [...document.querySelector('.setup .field').querySelectorAll('[role=option]')].map(r => r.getAttribute('aria-checked')).join()"
            async def turns(what, into):                                   # a slow computer needs a moment. What is wrong never gets there
                for _ in range(25):
                    if await what() == into: return True
                    await nap(p, 100)
                return False
            whole = await total(); n = await rows.count()
            if n > 2:
                await button.focus(); await p.keyboard.press('Enter'); await nap(p)
                await rows.nth(1).hover()
                test(await button.get_attribute('aria-activedescendant') == await rows.nth(1).get_attribute('id'), 'the first movement of the mouse leaves the mark on the first row', name)
                await rows.nth(2).hover(); await nap(p, 60); test(await button.get_attribute('aria-activedescendant') == await rows.nth(2).get_attribute('id'), 'the mark does not follow the mouse from row to row', name)
                await p.keyboard.press('Home'); await rows.nth(1).dispatch_event('pointermove', {'pointerType': 'touch', 'clientX': 17, 'clientY': 19})
                test(await button.get_attribute('aria-activedescendant') == await rows.first.get_attribute('id'), 'a finger scrolling a list changes what Enter will choose', name); await p.keyboard.press('Escape')
                await button.click(); await rows.nth(n - 1).click(); one = await total(); await rows.nth(n - 2).click(); two = await total()
                test(await p.evaluate(is_open), 'a dropdown with tick boxes closes after the first tick', name); test(0 < one < two <= whole, 'two ticked topics do not add up', f'{name}: {one}, then {two} of {whole}'); marks = await p.evaluate(ticked)
                await p.reload(); await stand_in.until(p, READY); await nap(p); test(marks == await p.evaluate(ticked) and await total() == two, 'ticked topics are gone after a reload', name)
                # Use the real position. Chrome also sends pointerover when Home scrolls another row under the mouse.
                await p.evaluate("addEventListener('pointerdown', e => { window.spot = { clientX: e.clientX, clientY: e.clientY }; }, true)")
                await button.click(); await rows.nth(n - 1).click(); await rows.nth(n - 2).click(); test(await rows.first.get_attribute('aria-checked') == 'true' and await total() == whole, 'when the last box is unticked, "All" is not ticked', name)
                await p.keyboard.press('End'); await p.keyboard.press('Space'); test(await turns(lambda: rows.nth(n - 1).get_attribute('aria-checked'), 'true') and await p.evaluate(is_open), 'the space bar does not tick a box', name); rests = "[...document.querySelectorAll('.select.open [role=option]')].at(-2).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', ...window.spot }))"; await p.evaluate(rests); await p.evaluate(rests)          # the list scrolls under a mouse that rests: Safari reports that as a movement
                await p.keyboard.press('Home'); await p.evaluate(rests); await p.keyboard.press('Enter'); test(await turns(total, whole), 'Enter on "All" does not clear the boxes', name)
                # a press on what lies behind the open menu: it closes, and nothing else happens
                before = await p.evaluate(SAVED, 'answers'); spot = await p.evaluate("() => { const m = document.querySelector('.select.open .menu').getBoundingClientRect(); for (const e of document.querySelectorAll('.stage .option, .stage-foot button')) { const r = e.getBoundingClientRect(), x = r.right - 12, y = r.top + r.height / 2; if (r.width && y > 90 && y < innerHeight - 90 && document.elementFromPoint(x, y)?.closest('button') === e && !(x > m.left && x < m.right && y > m.top && y < m.bottom)) return [x, y]; } return null; }")
                if spot: at = await p.evaluate("document.querySelector('.dots [aria-current]')?.textContent"); await p.mouse.click(*spot); await nap(p); test(not await p.evaluate(is_open) and not await p.locator('.stage .q.done').count() and before == await p.evaluate(SAVED, 'answers') and at == await p.evaluate("document.querySelector('.dots [aria-current]')?.textContent"), 'closing a dropdown by pressing beside it answers the question behind it', name); await p.mouse.click(*spot); await nap(p); test(await p.locator('.stage .q.done').count() == 1 or at != await p.evaluate("document.querySelector('.dots [aria-current]')?.textContent") or await p.locator('.stage .option[aria-checked=true], .stage .option[aria-pressed=true]').count() > 0, 'after a dropdown was closed, the next press does nothing', name)
                # left with Back while a menu is open
                await go(p, 'sheet'); await go(p, 'practice'); await p.locator('.setup .select-btn').first.click(); await p.go_back(); await nap(p, 350)
                if await p.locator('.sheet-tools .select-btn').count(): await p.locator('.sheet-tools .select-btn').click(); test(await p.evaluate(is_open), 'after Back with an open menu, the first press is lost', name)
            # what an older version of the site saved: one word for each choice
            await go(p, 'practice'); first = await p.evaluate("[...document.querySelectorAll('.setup .field')][2].querySelectorAll('[role=option]')[1]?.textContent"); kind = {'True or false': 'tf', 'Multiple choice': 'mcq', 'Choose several': 'multi', 'Fill in the blank': 'fill', 'Matching': 'match', 'Calculation': 'calc', 'Written answer': 'short'}.get(first)
            await p.evaluate("k => { const s = document.title && Object.keys(localStorage).find(x => x.endsWith('.quiz')); if (s) localStorage.setItem(s, JSON.stringify({ topic: 'all', source: 'new', type: k, count: '5' })); }", kind)
            if await p.evaluate("Object.keys(localStorage).some(x => x.endsWith('.quiz'))"): await p.reload(); await stand_in.until(p, READY); await nap(p); test(await p.evaluate("[...document.querySelectorAll('.setup .clip')].map(e => e.textContent)") == ['All topics', 'Not answered yet', first, '5'], 'choices that an older version saved are lost', name)
            await c.close()

        async def practice(name, engine):
            c = await context(engine, name); p = await c.new_page(); await go(p, 'practice'); kinds = p.locator('.setup .field').nth(2); await kinds.locator('.select-btn').click(); quick = kinds.locator('[role=option]').filter(has_text=re.compile('^(True or false|Multiple choice)$')).first
            if not await quick.count(): notes.add('No true or false and no multiple choice questions, so a practice set was not checked'); await c.close(); return
            await quick.click(); await p.keyboard.press('Escape'); await p.click('.setup-go .btn'); await nap(p, 350); n = await p.locator('.dots button').count()
            for i in range(n):                                                                     # always the first option, so some are wrong
                await p.keyboard.press('1'); await nap(p, 120)
                if i == 0 and await p.locator('.stage .q-meta a').count():
                    await p.locator('.stage .q-meta a').click(); await nap(p, 300); await p.go_back(); await nap(p, 350); test(await p.locator('.dots button').count() == n and await p.locator('.stage .q.done').count() == 1, 'opening the topic of a question and going back loses the practice set', name)
                await p.locator('.stage-foot .btn').click(); await nap(p, 120)
            test(await p.evaluate(focus, '.result'), 'the result of a practice set does not get the focus', name); before = await p.evaluate(SAVED, 'answers'); await p.keyboard.press('1'); await p.keyboard.press('t'); await nap(p, 100); test(before == await p.evaluate(SAVED, 'answers'), 'a key on the result page answers a question that is gone', name)
            redo = p.locator('.result .btn:has-text("Redo")')
            if await redo.count(): await redo.click(); await nap(p, 300); await p.keyboard.press('1'); await nap(p, 200); test(await p.locator('.stage .q.done').count() == 1, 'the keyboard does not work after "Redo the wrong ones"', name)
            await c.close()

        async def paper(name, engine, r):
            c = await context(engine, name); p = await c.new_page(); p.on('dialog', lambda d: asyncio.ensure_future(d.accept())); await go(p, r); await p.click('.btn.big'); await nap(p)
            first = p.locator('.q .option, .q input, .q textarea').first
            if await first.evaluate("e => e.matches('.option')"): await first.click()
            else: await first.fill('my answer')
            await nap(p, 1200); count = "document.querySelector('.exam-bar span')?.textContent || ''"; was = await p.evaluate(count); test(was.startswith('1 '), 'an answer on a timed paper is not counted', f'{name} {r}: {was}')
            await p.click('.nav a[data-view=learn]'); await nap(p, 300); await p.go_back(); await nap(p, 350); test(await p.evaluate(count) == was, 'leaving a timed paper loses the answers', f'{name} {r}')
            await p.reload(); await stand_in.until(p, READY); await nap(p, 350); test(await p.evaluate(count) == was, 'a reload loses the answers of a timed paper', f'{name} {r}')
            written = p.locator('.q textarea'); n = await written.count()
            for i in range(n): await written.nth(i).fill('my answer')
            await p.click('.exam-bar .btn'); await nap(p, 300)
            if await p.locator('dialog[open] .btn:not(.ghost)').count(): await p.click('dialog[open] .btn:not(.ghost)')
            await nap(p, 400); test(await p.evaluate(focus, '.result'), 'the result of a paper does not get the focus', f'{name} {r}')
            if has_ai and n:
                if await p.locator('.result .btn:has-text("Mark my")').count(): await p.click('.result .btn:has-text("Mark my")')
                if await p.locator('.key-form').count(): await stand_in.put_in_key(p); await p.evaluate("document.querySelector('.ai-head [aria-label=Close]').click()"); await nap(p, 300); await p.click('.result .btn:has-text("Mark my")')
                try: await stand_in.until(p, f"document.querySelectorAll('.q .grade').length === {n}"); test(True, '', '')
                except TimeoutError: test(False, 'the AI does not mark every written answer of a paper', f"{name} {r}: {await p.locator('.q .grade').count()} of {n}")
            score = await p.inner_text('.result h2'); await p.click('.nav a[data-view=learn]'); await nap(p, 300); await p.go_back(); await nap(p, 350); test(await p.locator('.result h2').count() and await p.inner_text('.result h2') == score, 'going back to a marked paper loses its result', f'{name} {r}')
            await p.reload(); await stand_in.until(p, READY); await nap(p, 500); again = await p.inner_text('.result h2') if await p.locator('.result h2').count() else 'nothing'; test(again == score, 'a reload loses a paper that was handed in', f'{name} {r}: {score}, then {again}')
            if n: test(await written.first.input_value() == 'my answer', 'a reload loses the written answers of a paper that was handed in', f'{name} {r}')
            await c.close()

        async def two_tabs(name, engine):
            c = await context(engine, name); a, b = await c.new_page(), await c.new_page()
            for p in (a, b): await go(p, '')
            await a.locator('.topics .tickbox').nth(0).click(); await b.locator('.topics .tickbox').nth(1).click(); await nap(b); await b.reload(); await stand_in.until(b, READY); n = await b.locator('.topics .tickbox[aria-checked=true]').count(); test(n == 2, 'progress made in two open tabs is lost', f'{name}: {n} of 2 kept')
            if papers:
                for p in (a, b): p.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
                await a.bring_to_front(); await go(a, papers[0]); await a.click('.btn.big'); await nap(a, 300); await go(b, papers[0], 500); box = '.q .option, .q input, .q textarea'
                async def put(p, i):
                    await p.bring_to_front(); el = p.locator('.q').nth(i).locator('.option, input, textarea').first; await (el.click() if await el.evaluate("e => e.matches('.option')") else el.fill('my answer')); await nap(p, 1300)
                many = await a.locator('.q').count(); await put(a, 0); await put(b, many - 1); await a.bring_to_front(); await a.reload(); await stand_in.until(a, READY); await nap(a, 400); count = await a.evaluate("document.querySelector('.exam-bar span')?.textContent || ''"); test(count.startswith('2 '), 'the same timed paper in two tabs loses answers', f'{name}: {count}')
            await c.close()

        async def helper(name, engine):
            c = await context(engine, name); p = await c.new_page(); slow = [0]
            async def late(route): await asyncio.sleep(slow[0]); await route.fallback()
            for u in ('**/api/chat', '**/chat/completions', '**/v1/messages'): await c.route(u, late)
            await go(p, 'learn'); await p.focus('.ask-btn'); await p.keyboard.press('Enter'); await nap(p, 350); await stand_in.put_in_key(p); await p.keyboard.press('Escape'); await nap(p, 350); test(await p.evaluate(focus, '[data-ai-toggle]'), 'closing the AI panel loses the focus', name)
            await p.click('.ask-btn'); await nap(p, 300); box, sent, typing = p.locator('.ai textarea'), "document.querySelectorAll('.ai-log .msg').length", "document.querySelector('.msg.assistant') && !document.querySelector('.msg.typing')"
            slow[0] = 1; await box.fill('First question'); await p.click('.send'); await nap(p, 250); await p.click('.ai-head [aria-label="New chat"]'); await nap(p, 1300); test(await p.evaluate(sent) == 0, 'an answer arrives in another chat than its question', name)
            slow[0] = 0; await box.fill('Second question'); await p.click('.send'); await stand_in.until(p, typing); await nap(p, 100); chats = await p.evaluate(f"JSON.parse(({SAVED})('chats') || '[]')"); test(len(chats) == 1 and [m['role'] for m in chats[0]['items']] == ['user', 'assistant'], 'a chat is not saved as it was', f'{name}: {[[m["role"] for m in x["items"]] for x in chats]}')
            await c.route('**/api/chat', lambda r: r.abort()); await c.route('**/chat/completions', lambda r: r.abort()); await c.route('**/v1/messages', lambda r: r.abort()); await box.fill('Third question'); await p.click('.send'); await nap(p, 900); test(await p.locator('.msg-error').count() == 1 and not await p.locator('.msg.typing').count(), 'no message when the connection to the AI fails', name); test(await box.input_value() == 'Third question', 'a question that the AI could not answer is gone', f'{name}: {await box.input_value()!r}')
            await c.unroute('**/api/chat'); await c.unroute('**/chat/completions'); await c.unroute('**/v1/messages'); await stand_in.ai(c); before = await p.locator('.msg.assistant').count(); await p.locator('.send').dblclick(); await nap(p, 900); last = await p.locator('.msg.assistant').last.inner_text(); test(await p.locator('.msg.assistant').count() == before + 1 and 'write the formula' in last, 'a double click on Send stops the answer', f'{name}: {last[:60]!r}')
            await p.set_viewport_size({'width': 480, 'height': 760}); await nap(p, 300); out = []
            await p.evaluate("() => { const t = document.createTreeWalker(document.querySelector('.msg.assistant .msg-body'), 4).nextNode(), r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); }"); await nap(p, 600); await soon(p, "document.querySelector('.selbar').classList.contains('on') && !document.querySelector('.selbar').inert"); test(await p.evaluate("document.querySelector('.selbar').classList.contains('on') && !document.querySelector('.selbar').inert"), 'the buttons for a selected text can not be pressed in the AI panel', name); await p.evaluate('getSelection().removeAllRanges()'); await nap(p, 200)
            for _ in range(14): await p.keyboard.press('Tab'); out.append(await p.evaluate("!!document.activeElement.closest('#main, #top, #tabbar')"))
            test(not any(out), 'with the AI panel over the page, Tab reaches what is behind it', name); await p.evaluate('document.activeElement.blur()'); await p.keyboard.press('Escape'); await nap(p, 350); test(not await p.evaluate("document.body.classList.contains('ai-open')"), 'Escape does not close the AI panel', name)
            await p.set_viewport_size({'width': 1280, 'height': 800}); await nap(p, 200); await p.click('.ask-btn'); await nap(p, 300)
            if 'questions' in tabs:
                await p.click('.ai-head [aria-label=Close]'); await go(p, 'practice'); await p.click('.setup .switch')
                await p.click('.setup-go .btn'); await stand_in.until(p, "document.querySelector('.stage .by-ai')"); n = await p.locator('.dots button').count(); test(n == len(stand_in.QUESTIONS['questions']), 'questions from the AI are missing', f'{name}: {n}')
                for i in range(n):
                    await p.locator('.dots button').nth(i).click(); await nap(p, 100); test(not await p.evaluate("!!document.querySelector('.stage .q img') || window.taken === 1"), 'HTML in a question from the AI is run', name)
                    await p.evaluate("(document.querySelector('.stage .fill-btn') || document.querySelector('.stage .option') || [...document.querySelectorAll('.stage .q-actions .btn')].at(-1)).click()"); await nap(p, 100); test(await p.locator('.stage .q.done').count() == 1, 'a question from the AI cannot be answered', f'{name}: {i + 1}')
            await c.close()

        async def filtering(name, engine):
            """The filter for what the instructor named: one switch in the bar holds on every page, after a reload and in another tab."""
            c = await context(engine, name); p, other = await c.new_page(), await c.new_page(); await go(p, ''); await go(other, ''); at = "[...document.querySelectorAll('%s')].map(a => a.getAttribute('href').split('/').pop())"
            HOME, SIDE, SHEET, TABLE = (at % s for s in ('.chapter:not([hidden]) li:not([hidden]) a', '.side .toc-ch:not([hidden]) li:not([hidden]) a', '.sheet h3 a', '.heat td a'))
            everything = await p.evaluate(HOME); groups = await p.evaluate("[...document.querySelectorAll('.filter [role=option] > span')].map(o => o.firstChild.data)")
            async def show(i): await p.click('.filter .select-btn'); await p.locator('.filter [role=option]').nth(i).click(); await nap(p, 100)
            for i, g in enumerate(groups[1:], 1):
                w = f'{name}, {g}'; await go(p, 'home'); await show(i); ids = await p.evaluate(HOME); inside = set(ids)
                test(0 < len(ids) < len(everything) and f'{len(ids)} topic' in await p.inner_text('.home-topics > p'), 'the filter does not say how many topics it shows', f'{w}: {len(ids)}'); await nap(other, 150); test(await other.evaluate(HOME) == ids, 'the filter is not the same in another tab', w)
                await p.reload(); await stand_in.until(p, READY); await nap(p); test(await p.evaluate(HOME) == ids, 'the filter is gone after a reload', w)
                for r in ('learn', 'practice', 'papers', 'sheet'): await go(p, r, 100); test(await p.locator('.filter.on .select-btn').is_visible() and await p.inner_text('.filter .clip') == g, 'the bar does not say which filter is on', f'{w}, {r}')
                await go(p, 'learn/' + ids[0]); test(await p.evaluate(SIDE) == ids, 'the list of topics beside a topic does not follow the filter', w); way = [ids[0]]
                while len(way) <= len(ids) and await p.evaluate("(async () => { const n = document.querySelector('.prevnext .next'); if (!n) return false; n.click(); for (let i = 0; i < 150 && n.isConnected; i++) await new Promise(r => setTimeout(r, 20)); return true; })()"): way.append((await p.evaluate('location.hash')).split('/').pop())
                test(way == ids, '"Next" leaves the filter', f'{w}: {way[:4]}'); out = next(t for t in everything if t not in inside); await go(p, 'learn/' + out); seen = await p.evaluate(SIDE); test(out in seen and set(seen) == inside | {out}, 'a topic that is open but not in the filter is missing in the list', f'{w}: {out}')
                await go(p, 'sheet'); test(await p.evaluate(SHEET) == ids, 'the cram sheet does not show exactly the topics of the filter', w); await go(p, 'papers'); test(set(await p.evaluate(TABLE)) <= inside, 'the table of what was asked does not follow the filter', w)
                for tab in ('lists', 'comparisons'): await go(p, 'sheet/' + tab); test(set(await p.evaluate(SHEET)) <= inside, 'the cram sheet shows other topics than the filter', f'{w}, {tab}')
                if 'questions' in tabs:
                    await go(p, 'practice'); asked = set()
                    for i in range(await p.locator('.dots button').count()): await p.locator('.dots button').nth(i).click(); asked |= set(await p.evaluate(at % '.stage .q-meta a'))
                    test(bool(asked) and asked <= inside, 'practice asks about topics outside the filter', f'{w}: {sorted(asked - inside)[:3]}')
                if 'cards' in tabs: await go(p, 'practice/cards'); here = set(await p.evaluate(at % '.card-stage .help a')); test(here <= inside, 'a flashcard is from outside the filter', w)
            if groups and await p.locator('.ask-btn').is_visible():
                await p.click('.ask-btn'); await nap(p, 300); await p.click('.filter .select-btn'); await nap(p); test(await p.evaluate("document.querySelector('.filter .menu').getBoundingClientRect().right <= document.querySelector('.ai').getBoundingClientRect().left"), 'the menu of the filter lies under the AI panel', name); await p.keyboard.press('Escape')
            if groups: await go(p, 'home'); await show(0); await nap(other, 150); test(await p.evaluate(HOME) == everything == await other.evaluate(HOME), '"All" does not bring every topic back', name)
            else: notes.add('The instructor named nothing in this course (named in course.js), so there is no filter to check')
            await c.close()
        async def noting(name, engine):
            """The notes: typed and drawn, kept after a reload, one for each topic."""
            c = await context(engine, name); p = await c.new_page(); await go(p, topics[0])
            area, drawn = p.locator('.pad textarea'), lambda: p.locator('.pad-ink path').count()
            async def open_notes(): await p.click('.pad-btn'); await nap(p, 350)
            async def drag(y):
                b = await p.locator('.pad-paper').bounding_box(); await p.mouse.move(b['x'] + 40, b['y'] + y); await p.mouse.down(); await p.mouse.move(b['x'] + b['width'] - 40, b['y'] + y, steps=8); await p.mouse.up(); await nap(p, 100)
            await open_notes(); await area.fill('a note to keep'); await p.click('.pad-tools [data-value=pen]'); await drag(160); await drag(240); test(await drawn() == 2, 'the pen does not draw on the note', f'{name}: {await drawn()} lines')
            await p.click('.pad-tools [data-value=eraser]'); b = await p.locator('.pad-paper').bounding_box(); await p.mouse.click(b['x'] + b['width'] / 2, b['y'] + 240); await nap(p, 100); test(await drawn() == 1, 'the eraser does not take a line of the note away', name)
            await p.click('.pad [aria-label="Undo"]'); test(await drawn() == 2, 'undo does not bring a rubbed out line back', name)
            await p.click('.pad [aria-label="Clear the note"]'); test(await drawn() == 0 and await area.input_value() == '', 'a note is not cleared', name); await p.click('.pad [aria-label="Undo"]'); test(await drawn() == 2 and await area.input_value() == 'a note to keep', 'undo does not bring a cleared note back', name)
            await p.reload(); await stand_in.until(p, READY); await open_notes(); test(await drawn() == 2 and await area.input_value() == 'a note to keep', 'a reload loses a note', name)
            if len(topics) > 1:
                await p.evaluate("x => { location.hash = '#/' + x; }", topics[1]); await nap(p, 350); test(await drawn() == 0 and await area.input_value() == '', 'another topic shows the note of the one before', name)
                await p.go_back(); await nap(p, 350); test(await drawn() == 2 and await area.input_value() == 'a note to keep', 'a topic does not get its note back', name)
            await area.focus() if await p.locator('.pad-paper[data-tool=type]').count() else await p.focus('.pad [aria-label="Close the notes"]'); await p.keyboard.press('Escape'); await nap(p, 350)
            test(not await p.evaluate("document.body.classList.contains('notes-open')") and await p.evaluate(focus, '[data-notes-toggle]'), 'Escape does not close the notes, or the focus is lost', name)
            await open_notes()
            box = lambda s: p.locator(s).bounding_box()
            WORDS = "(() => { const t = document.querySelector('.pad textarea'), s = getComputedStyle(t); return t.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); })()"          # how wide a line of the text may be
            line = lambda: box('.pad-ink path >> nth=0')
            await p.click('.pad-tools [data-value=type]'); panel, sheet, first = await box('.pad'), await p.evaluate(WORDS), await line()
            await p.focus('.pad-grip'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await nap(p, 300); wider = await box('.pad'); test(wider['width'] > panel['width'] + 60, 'the arrow keys do not make the notes wider', f"{name}: {panel['width']} became {wider['width']}")
            g = await box('.pad-grip'); await p.mouse.move(g['x'] + 4, g['y'] + 300); await p.mouse.down(); await p.mouse.move(g['x'] - 96, g['y'] + 300, steps=6); await p.mouse.up(); await nap(p, 300); dragged = await box('.pad'); want = min(wider['width'] + 100, float(await p.get_attribute('.pad-grip', 'aria-valuemax'))); test(want > wider['width'] + 20 and abs(dragged['width'] - want) < 4, 'dragging the edge does not make the notes wider', f"{name}: {wider['width']} became {dragged['width']}")
            now, page = await line(), await box('#main'); test(abs(now['width'] - first['width']) < 2 and abs(await p.evaluate(WORDS) - sheet) < 2, 'a wider panel moves the drawing or the text around it', name); test(page['x'] + page['width'] <= dragged['x'] + 1, 'the wider notes lie on the page', name)
            await p.reload(); await stand_in.until(p, READY); await open_notes(); kept = await box('.pad'); test(abs(kept['width'] - dragged['width']) < 2, 'a reload forgets how wide the notes were', name)
            first = await line(); await p.click('.pad [aria-label="Zoom in"]'); await p.click('.pad [aria-label="Zoom in"]'); await nap(p); big = await line(); test(abs(big['width'] / first['width'] - 1.5) < 0.05, 'zoom in does not make the drawing larger', f"{name}: {first['width']} became {big['width']}")
            await p.click('.pad-tools [data-value=pen]'); n = await drawn(); v = await box('.pad-body'); x, y = v['x'] + 60, v['y'] + 90; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 90, y + 30, steps=6); await p.mouse.up(); await nap(p, 100); new = await box(f'.pad-ink path >> nth={n}'); test(abs(new['x'] - x) < 6 and abs(new['y'] - y) < 6, 'on a zoomed sheet the pen does not draw where the pointer is', f"{name}: {round(new['x'] - x)}, {round(new['y'] - y)}")
            await p.click('.pad-level'); await nap(p); test(abs((await line())['width'] - first['width']) < 2 and await p.inner_text('.pad-level') == '100%', 'the zoom does not go back to 100%', name)
            await p.mouse.move(v['x'] + 100, v['y'] + 100); await p.keyboard.down('Control'); await p.mouse.wheel(0, -100); await p.keyboard.up('Control'); await nap(p); test(await p.inner_text('.pad-level') != '100%', 'Ctrl and the wheel do not zoom the note', name); await p.click('.pad-level')
            await p.focus('.pad-grip'); await p.keyboard.press('Home'); await nap(p, 300); widest, top, page = await box('.pad'), await box('.top'), await box('#main'); test(widest['y'] >= top['y'] + top['height'] - 1 and page['x'] + page['width'] <= widest['x'] + 1, 'the widest notes cover the page or the top bar', f"{name}: {page} beside {widest}")
            await p.keyboard.press('Tab'); await p.focus('.pad-grip'); await p.keyboard.press('End'); await p.click('.pad [aria-label="Close the notes"]'); await nap(p, 300)
            # the keyboard of a phone comes up over the line that was pressed: the box gets lower, and the cursor must stay in sight
            c2 = await context(engine, name, 390, 800); q = await c2.new_page(); await go(q, topics[0]); await q.locator('[data-notes-toggle]:visible').first.click(); await nap(q, 400)
            await q.fill('.pad textarea', '\n'.join(f'line {i}' for i in range(1, 25))); await q.evaluate("(() => { const t = document.querySelector('.pad textarea'); t.blur(); document.querySelector('.pad-body').scrollTop = 60; t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); })()"); await nap(q, 200); await q.set_viewport_size({'width': 390, 'height': 440}); await nap(q, 400)
            low = await q.evaluate("(() => { const b = document.querySelector('.pad-body'), t = document.querySelector('.pad textarea'); return 12 + 24 * parseFloat(getComputedStyle(t).lineHeight) - b.scrollTop - b.clientHeight; })()"); test(low < 4, 'the keyboard hides the line of the note that is being written', f'{name}: {low} px below the box'); await c2.close()
            # the tab at the edge: a dot when there is a note, and it stays beside the text at every width
            c3 = await context(engine, name); q = await c3.new_page(); await go(q, topics[0]); dot = "document.querySelector('.pad-btn').classList.contains('has-note')"; test(not await q.evaluate(dot), 'the notes button shows a note where there is none', name)
            await q.click('.pad-btn'); await nap(q, 350); await q.fill('.pad textarea', 'x'); await q.click('.pad [aria-label="Close the notes"]'); await nap(q, 350); test(await q.evaluate(dot), 'the notes button does not show that there is a note', name)
            for w in (1440, 1280, 1000, 768, 390, 320):
                await q.set_viewport_size({'width': w, 'height': 800}); await nap(q, 150); over = await q.evaluate("""() => { const tabs = [...document.querySelectorAll('.pad-tab')].map(t => t.getBoundingClientRect()).filter(r => r.width), tab = { left: Math.min(...tabs.map(r => r.left)), right: Math.max(...tabs.map(r => r.right)) }; let most = 0; for (const e of document.querySelectorAll('main p, main h1, main li')) { const r = document.createRange(); r.selectNodeContents(e); for (const b of r.getClientRects()) most = Math.max(most, b.right); } return [Math.round(most - tab.left), Math.round(innerWidth - tab.right)]; }""")
                test(over[0] <= 0 and over[1] >= 0, 'a tab at the edge lies on the text', f'{name}, {w} wide: {over[0]} px')
            await c3.close()
            if has_ai:
                await p.click('.ask-btn'); await nap(p, 300)
                for _ in range(40):                                              # a slow computer needs a moment
                    if not await p.locator('.pad-btn').is_visible(): break
                    await nap(p, 100)
                test(not await p.locator('.pad-btn').is_visible(), 'the notes button lies on the AI panel', name)
                await p.click('.ai-head [aria-label=Close]'); await nap(p, 300)
            await p.set_viewport_size({'width': 1000, 'height': 760}); await nap(p, 300); await open_notes(); panel, page = await box('.pad'), await box('#main')
            test(page['x'] + page['width'] <= panel['x'] + 1 and not await p.evaluate("document.querySelector('#main').inert") and not await p.locator('.scrim').is_visible(), 'on a narrower window the notes cover the page', f"{name}: the page ends at {page['x'] + page['width']}, the notes begin at {panel['x']}")
            if has_ai:                                                           # someone who reads and writes can still ask: the button stands beside the notes
                for w in (1440, 1000, 800): await p.set_viewport_size({'width': w, 'height': 760}); await nap(p, 300); test(await p.evaluate(ASK_BESIDE, '.pad'), 'Ask AI is hidden, covered or not only an icon while the notes are open', f'{name}, {w} wide')
                await p.set_viewport_size({'width': 1000, 'height': 760}); await nap(p, 300); await p.click('.ask-btn'); await nap(p, 400); test(await p.evaluate("document.body.matches('.ai-open:not(.notes-open)')"), 'Ask AI does not take the place of the notes', name)
                await p.click('.ai-head [aria-label=Close]'); await nap(p, 400); test(await p.evaluate("(b => b.offsetWidth > 90 && b.getAttribute('aria-label') === 'Ask AI')(document.querySelector('.ask-btn'))"), 'Ask AI does not get its words back', name); await open_notes()
            if len(topics) > 1: await p.evaluate("x => { location.hash = '#/' + x; }", topics[1]); await nap(p, 350); test(await p.locator('.pad').is_visible() and await p.evaluate("document.body.classList.contains('notes-open')"), 'the notes beside the page close when another topic is opened', name)
            await p.click('.pad [aria-label="Close the notes"]'); await nap(p, 300)
            await p.set_viewport_size({'width': 390, 'height': 760}); await nap(p, 300); await open_notes(); out = []
            over = await p.evaluate("(() => { const e = document.querySelector('.pad'); return [...e.querySelectorAll('*')].filter(x => !x.closest('.pad-sizer') && x.getBoundingClientRect().right > innerWidth + 1).length; })()"); test(not over, 'on a phone a part of the notes is off the screen', name)
            for _ in range(14): await p.keyboard.press('Tab'); out.append(await p.evaluate("!!document.activeElement.closest('#main, #top, #tabbar')"))
            test(not any(out), 'with the notes over the page, Tab reaches what is behind them', name); await c.close()

        async def damaged(name, engine):
            """Entries in the browser's storage that are of the wrong kind: every page must still open."""
            c = await context(engine, name); p = await c.new_page(); await go(p, ''); own = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.course.id)")
            for value in ('null', '123', '[1]', '{"x":{"topic":"y"}}'):
                await p.evaluate("([id, v]) => { for (const k of ['learned', 'answers', 'mistakes', 'cards', 'card-topics', 'sitting', 'papers', 'quiz', 'chats', 'rooms', 'sheet-topics', 'inked', 'desk', 'drill', 'named', 'sheet', 'pad-last', 'pad-zoom']) localStorage.setItem(id + '.' + k, v); }", [own, value])
                for r in ('', 'learn', 'practice', 'practice/drills', 'practice/cards', 'practice/mistakes', 'papers', *(['papers/originals'] if 'papers' in tabs else []), 'sheet'):
                    await p.goto('about:blank'); await p.goto(BASE + '#/' + r); ok = True
                    try: await stand_in.until(p, READY, 4000)
                    except TimeoutError: ok = False
                    test(ok, 'a damaged entry in the storage keeps a page from opening', f'{name}: {value} on /{r}')
            await c.close()

        async def focused(name, engine):
            """After Ask AI closes, someone with a keyboard goes on from what opened it."""
            if not has_ai: return
            c = await context(engine, name); p = await c.new_page()
            for w in (1440, 900):
                await p.set_viewport_size({'width': w, 'height': 800}); await go(p, topics[0])
                for wait in (0, 300): await p.focus('.ask-btn'); await p.keyboard.press('Enter'); await nap(p, wait); await p.keyboard.press('Escape'); await nap(p, 350); test(await p.evaluate(focus, '.ask-btn') and not await p.evaluate("document.body.classList.contains('ai-open')"), 'after Ask AI closes, the focus is lost', f'{name} {w}, closed after {wait} ms')
                await p.focus('.ask-btn'); await p.keyboard.press('Enter'); await nap(p, 300); await stand_in.put_in_key(p)
                if await p.locator('.suggest').count(): await p.locator('.suggest').first.focus(); await p.keyboard.press('Enter'); await nap(p, 500); await p.keyboard.press('Escape'); await nap(p, 350); test(await p.evaluate(focus, '.ask-btn'), 'after a starter question, Escape loses the focus', f'{name} {w}')
                else: await p.keyboard.press('Escape'); await nap(p, 350)
                if await p.locator('.quick .chip').count(): await p.locator('.quick .chip').first.focus(); await p.keyboard.press('Enter'); await nap(p, 700); await p.keyboard.press('Escape'); await nap(p, 350); test(await p.evaluate(focus, '.quick .chip'), 'Escape does not lead back to the button on the page that asked the AI', f'{name} {w}')
            await c.close()

        async def together(name, engine, r):
            """The same paper in three tabs, answered in the same moment: nothing may get lost, and all tabs agree."""
            c = await context(engine, name); tab = [await c.new_page() for _ in range(3)]
            await go(tab[0], r); start = tab[0].locator('.btn.big')
            if not await start.count(): return await c.close()
            await start.first.click(); await nap(tab[0], 300)
            for p in tab[1:]: await go(p, r, 400)
            count = await tab[0].locator('.q .option').count()
            if count >= 6:
                pick = "n => { const q = [...document.querySelectorAll('.q')].filter(q => q.querySelector('.option')); q[n]?.querySelector('.option').click(); }"
                await asyncio.gather(*[p.evaluate(pick, i) for i, p in enumerate(tab)]); await nap(tab[0], 4500)
                said = [await p.inner_text('.exam-bar span') for p in tab]; saved = await tab[0].evaluate("Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('.sitting'))))).map(s => Object.values(s.answers).filter(a => a !== null).length)[0]")
                test(saved == 3 and len(set(said)) == 1, 'answers given in three tabs at once get lost', f'{name}: {saved} saved, the tabs say {said}')
            await c.close()

        async def changing(name, engine):
            """The filter is changed, here or in another tab, while something was typed: it stays."""
            c = await context(engine, name); p, other = await c.new_page(), await c.new_page(); await go(p, 'practice'); await go(other, '')
            if await p.locator('.filter').count():
                many = "(() => { const v = [...document.querySelectorAll('.filter .menu li')]; return v.length; })()"; choose = "n => { document.querySelector('.filter .select-btn').click(); document.querySelectorAll('.filter .menu li')[n].click(); }"
                await p.evaluate("(() => { const t = document.querySelector('.stage textarea'); if (t) { t.value = 'begun'; t.dispatchEvent(new Event('input', { bubbles: true })); } else document.querySelector('.stage .fill-btn, .stage .option').click(); })()"); await nap(p); was = await p.inner_text('.stage'); n = await p.evaluate(many)
                await other.evaluate(choose, n - 1); await nap(p, 500); test(await p.inner_text('.stage') == was, 'changing the filter in another tab throws away a set that was begun', name); await p.evaluate(choose, 0); await nap(p, 500); test(await p.inner_text('.stage') == was, 'changing the filter throws away a set that was begun', name)
                if 'drills' in tabs:
                    await go(p, 'practice/drills'); await p.locator('.drill input').first.fill('42.5'); await p.evaluate(choose, 1); await nap(p, 500); test(await p.locator('.drill input').first.input_value() == '42.5', 'changing the filter throws away a typed calculation', name); await p.evaluate(choose, 0)
                await go(p, 'sheet'); await p.locator('.sheet-tools .switch, .sheet-tools [role=switch]').last.click(); await nap(p); await p.evaluate(choose, 1); await nap(p, 500); test(await p.locator('.sheet.cover').count() == 1, 'changing the filter uncovers the cram sheet', name); await p.evaluate(choose, 0)
            await c.close()

        async def slow_start(name, engine):
            c = await context(engine, name); p = await c.new_page()
            async def wait(route): await asyncio.sleep(5); await route.fallback()
            await c.route('**/api/config', wait); await c.route('**/ai/settings.js', wait); await p.goto(BASE, wait_until='commit'); await nap(p, 3000); test(await p.evaluate("document.querySelector('#main')?.childElementCount > 0"), 'the page stays empty while the server is slow', name)
            # the AI is found while a practice set is going on: what was answered stays
            if has_ai and 'questions' in tabs:
                await p.evaluate("location.hash = '#/practice'"); box = p.locator('.stage :is(.option, input.num, input.blank, textarea, .select-btn)').first; await nap(p, 500); kind = await box.evaluate('e => e.tagName'); USED = "(() => { const s = document.querySelector('.stage'); return !!s && !!s.querySelector('.correct, [aria-pressed=true], [aria-checked=true]') || [...(s?.querySelectorAll('input, textarea') || [])].some(i => i.value === '567'); })()"
                await (box.fill('567') if kind in ('INPUT', 'TEXTAREA') else box.click())
                if kind != 'BUTTON' or await p.evaluate(USED): await stand_in.until(p, "document.documentElement.dataset.ai === 'on'", 9000); await p.evaluate("location.hash = '#/sheet'"); await nap(p, 400); await p.go_back(); await nap(p, 400); test(await p.evaluate(USED), 'an answer in practice is gone when the AI is found late', name)
            await c.close()

        async def bad_line(name, engine):
            """A file or an answer that never arrives: the page says so and offers a way on."""
            c = await context(engine, name); p = await c.new_page(); await go(p, '')
            if await p.locator('script[type=module][src]').count():                                     # not on a site that is one file
                lose = lambda r: r.abort()
                await c.route('**/app/practice.js', lose); await p.goto('about:blank'); await p.goto(BASE); await nap(p, 2600); test(await p.locator('#main .btn').count() == 1, 'the page stays empty without a word when a file does not arrive', name)
                await c.unroute('**/app/practice.js')
                if await p.locator('#main .btn').count(): await p.click('#main .btn'); await nap(p, 600); await stand_in.until(p, READY); test(await p.locator('.topics').count() > 0, '"Load again" does not bring the page back', name)
                if await p.evaluate("document.querySelector('meta[name=ai]').content === 'shared'"):
                    await c.route('**/api/config', lose); await p.reload(); await stand_in.until(p, READY); await p.click('.ask-btn'); await nap(p, 400); await c.unroute('**/api/config'); again = p.locator('.ai-empty .btn'); test(await again.count() == 1, 'no way to try again when the AI could not be reached at the start', name)
                    if await again.count(): await again.click(); await nap(p, 400); test(await p.evaluate("document.documentElement.dataset.ai === 'on' && !document.querySelector('.ai textarea').disabled"), 'the AI stays off after a bad connection', name)
            await c.close()

        async def same_place(name, engine):
            """The same answer, and the same text on a real paper, changed in two tabs: what was done last counts, and nothing that was only opened comes back."""
            c = await context(engine, name); p = await c.new_page()
            if papers:
                await go(p, papers[0] + '/timed')
                if await p.locator('.btn.big').count(): await p.click('.btn.big')
                photo = p.locator('.q input[type=file]').first
                if await p.locator('.exam-bar').count() and await photo.count():
                    dot = {'name': 'a.png', 'mimeType': 'image/png', 'buffer': base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')}
                    box = p.locator('.q:has(input[type=file]) textarea').first; await box.fill('beside a photo'); await photo.set_input_files(dot); await p.wait_for_selector('.shot img'); await nap(p, 1500)
                    q = await c.new_page(); await go(q, papers[0] + '/timed'); await q.wait_for_selector('.shot img'); await q.click('.shot .link'); await nap(q, 1700); test(await p.locator('.shot img').count() == 0, 'a photo that was removed in another tab is still there', name)
                    await q.locator('.q input[type=file]').first.set_input_files(dot); await q.wait_for_selector('.shot img'); await nap(q, 1700); test(await p.locator('.shot img').count() == 1, 'a photo that was added in another tab is missing', name); await q.close()
            real = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.originals[0]?.id)")
            if real:
                await go(p, 'papers/originals/' + real); q = await c.new_page(); await go(q, 'papers/originals/' + real); await nap(q, 500)
                for t in (p, q): await t.click('.desk-tools [data-value=text]')
                await p.locator('.leaf').first.click(position={'x': 140, 'y': 150}); await p.locator('.typed-text.open').fill('first'); await p.keyboard.press('Escape')
                try:
                    await q.wait_for_selector('.typed-text')
                    for t in (p, q): await t.bring_to_front(); await t.locator('.typed-text').first.click(); await t.wait_for_selector('.typed-text.open')
                    await q.locator('.typed-text.open').fill('corrected'); await q.keyboard.press('Escape'); await nap(q, 700); await p.bring_to_front(); await p.keyboard.press('Escape'); await nap(p, 700); said = await q.locator('.typed-text').all_text_contents(); test(said == ['corrected'], 'a text on a paper that was only opened undoes the correction of another tab', f'{name}: {said}')
                except Exception as e: test(False, 'a text on a paper does not reach another tab', f'{name}: {str(e)[:80]}')
            await c.close()

        async def full_up(name, engine):
            """The storage of the browser is full: what is typed afterwards must stay on the screen and count."""
            c = await context(engine, name); p = await c.new_page(); await go(p, topics[0]); area = p.locator('.pad textarea')
            # a few letters of room are left, so what is typed next has to be longer
            FULL = "(() => { let n = 0; for (let size = 1e6; size > 0; size = Math.floor(size / 10)) for (;;) try { localStorage.setItem('space' + n, 'x'.repeat(size)); n++; } catch { break; } })()"
            await p.click('.pad-btn'); await nap(p, 350); await area.fill('kept'); await nap(p, 350); await p.evaluate(FULL); await area.press('End'); await area.press_sequentially(' and a first sentence'); await nap(p, 400); await area.press_sequentially(' and a second one'); await nap(p, 400)
            test(await area.input_value() == 'kept and a first sentence and a second one', 'with a full storage words of a note disappear while typing', f'{name}: {await area.input_value()!r}')
            if papers:
                await p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('space')).forEach(k => localStorage.removeItem(k))"); await go(p, papers[0] + '/timed')
                if await p.locator('.btn.big').count(): await p.click('.btn.big')
                box = p.locator('.exam-bar ~ * :is(input.num, input.blank, textarea), .paper-questions :is(input.num, input.blank, textarea), .q :is(input.num, input.blank, textarea)').first
                if await p.locator('.exam-bar').count() and await box.count():
                    await box.fill('1'); await nap(p, 1200); await p.evaluate(FULL); await box.fill('2' * 40); await nap(p, 1200); await p.click('.exam-bar .btn'); await p.click('dialog .btn:not(.ghost)'); await p.wait_for_selector('.result h2')
                    test(await box.input_value() == '2' * 40, 'with a full storage an old answer comes back when the paper is handed in', f'{name}: {await box.input_value()!r}')
            await c.close()

        async def moved(name, engine):
            """Two devices with progress of their own. A file goes over, both are put together, and a second time nothing changes. And a file that means harm does none."""
            say = "import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js')"; state = """end => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), e = k.split('.').slice(1).join('.'); if (/^(learned|answers|mistakes|cards|inked|pad\\..*)$/.test(e)) { o[e] = JSON.parse(localStorage.getItem(k)); if (e.startsWith('pad.')) delete o[e].at; } } return o; }"""
            drawn = "import(document.querySelector('script[type=importmap]') ? 'app/kept.js' : './app/kept.js').then(k => k.notes.drawn()).then(all => Object.fromEntries(all.map(([k, l]) => [k, l.length])))"
            async def device(first, text, other):
                c = await context(engine, name); p = await c.new_page(); await go(p, topics[0]); await p.evaluate(f"{say}.then(d => {{ d.setLearned(d.ordered[{first}].id, true); const q = d.questions.filter(q => q.topic === d.ordered[0].id); if (q[0]) d.record(q[0], {'true' if first else 'false'}); if (q[1]) d.record(q[1], {'false' if first else 'true'}); }})")
                if await p.locator('[data-notes-toggle]').count():
                    await p.evaluate("document.querySelector('[data-notes-toggle]').click()"); await nap(p, 300); await p.fill('.pad textarea', text); await nap(p, 350); await p.evaluate("document.querySelector('.pad-tools [data-value=pen]').click()"); box = await p.locator('.pad-body').bounding_box()
                    for _ in range(4):                                # while a note is still being read, the pen does nothing
                        await p.mouse.move(box['x'] + 20, box['y'] + 20); await p.mouse.down(); await p.mouse.move(box['x'] + 90 + 30 * first, box['y'] + 40, steps=6); await p.mouse.up(); await nap(p, 300)
                        if await p.locator('.pad-ink path').count(): break
                    await p.evaluate("document.querySelector('.pad-tools [data-value=type]').click()"); await p.evaluate("r => { location.hash = '#/' + r; }", topics[-1]); await nap(p, 300); await p.fill('.pad textarea', other); await nap(p, 350); await p.keyboard.press('Escape'); await nap(p, 300)
                await p.evaluate("location.hash = '#/home'"); await nap(p, 400); return c, p
            async def save(p):
                await p.click('.move .link'); await stand_in.until(p, "document.querySelector('.confirm a.save')?.href", 20000)
                async with p.expect_download(timeout=30000) as got: await p.click('.confirm a.save')
                text = Path(await (await got.value).path()).read_text('utf-8'); await p.keyboard.press('Escape'); await nap(p, 400); return text
            async def give(p, text, ready='Put both together'):
                await p.click('.move .link'); await nap(p, 300); await p.set_input_files('.viewer input, dialog input[type=file]', files=[{'name': 'x.txt', 'mimeType': 'text/plain', 'buffer': text.encode()}]); await nap(p, 300); said = await p.inner_text('dialog .confirm')
                if ready in said: await p.click('dialog .btn:not(.ghost)'); await stand_in.until(p, "/^(Done|Not all)/.test(document.querySelector('dialog .confirm h2')?.textContent)"); said = await p.inner_text('dialog .confirm')
                await p.keyboard.press('Escape'); await nap(p, 400); return said
            ca, a = await device(0, 'Only on the computer', 'The same line\nFrom the computer'); cb, b = await device(1, 'Only on the phone', 'The same line\nFrom the phone'); before = await b.evaluate(state)
            # a chat is named by a time. And what the full storage did not take is on the screen, so it belongs in the file
            await a.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/util.js' : './app/util.js').then(u => u.store.set('chats', [{ id: 1798786187967, title: 'A chat', at: 1798786187994, items: [{ n: 'x1', role: 'user', content: 'Why?' }, { n: 'x2', role: 'assistant', content: 'So.' }] }]))")
            if len(topics) > 3: await a.evaluate(f"{say}.then(d => {{ const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) {{ if (/learned$/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }}; d.setLearned(d.ordered[3].id, true); }})")
            file = await save(a); test(len(topics) < 4 or await a.evaluate(f"{say}.then(d => d.ordered[3].id)") in json.loads(file)['saved']['learned'], 'with a full storage the file has less than the screen', name); await a.evaluate("location.reload()"); await nap(a, 900); await stand_in.until(a, READY); said = await give(b, file); test('A chat' in await b.evaluate(SAVED, 'chats') and 'So.' in await b.evaluate(SAVED, 'chats'), 'AI chats do not come along', name); now = await b.evaluate(state); ids = await b.evaluate(f"{say}.then(d => d.ordered.slice(0, 2).map(t => t.id))"); test(said.startswith('Done') and set(now['learned']) >= set(ids), 'the topics of both devices are not there together', f'{name}: {said[:80]}'); test(not await b.evaluate(f"{say}.then(d => d.ordered.slice(0, 2).some(t => !d.isLearned(t.id)))"), 'what came with the file is only seen after a reload', name)
            one, two = f"pad.topic.{topics[0].split('/')[1]}", f"pad.topic.{topics[-1].split('/')[1]}"
            if one in now: test('Only on the computer' in now[one]['text'] and 'Only on the phone' in now[one]['text'] and now[one]['drawn'] == 2 and sorted(now[two]['text'].split('\n')) == ['From the computer', 'From the phone', 'The same line'], 'two notes are not put together as they should be', f'{name}: {now[one]} {now[two]}')
            # the notes that are open show both lines where they will be after a reload, each beside its own words, and a chat comes along
            where = "[...document.querySelectorAll('.pad-ink path')].map(p => Math.round(p.getBoundingClientRect().top - document.querySelector('.pad-paper').getBoundingClientRect().top)).sort((a, b) => a - b)"
            if one in now: await b.evaluate("r => { location.hash = '#/' + r; }", topics[0]); await nap(b, 300); await b.evaluate("document.body.classList.contains('notes-open') || document.querySelector('[data-notes-toggle]').click()"); await nap(b, 400); first = await b.evaluate(where); await b.reload(); await stand_in.until(b, READY); await nap(b, 300); await b.evaluate("document.body.classList.contains('notes-open') || document.querySelector('[data-notes-toggle]').click()"); await nap(b, 500); again = await b.evaluate(where); test(len(first) == 2 and first == again and first[1] - first[0] > 40, 'after two notes were put together a drawing is missing, or beside other words', f'{name}: {first} {again}'); await b.keyboard.press('Escape'); await b.evaluate("location.hash = '#/home'"); await nap(b, 400)
            lines = await b.evaluate(drawn); await give(b, file); test(await b.evaluate(state) == now and await b.evaluate(drawn) == lines, 'the same file a second time changes something', name); await give(a, await save(b)); there = await a.evaluate(state); test(all(there.get(k) == now[k] for k in ('learned', 'answers', 'mistakes')) and there.get(one, {}).get('text') == now.get(one, {}).get('text') and await a.evaluate(drawn) == lines, 'after the way back the two devices are not the same', name)
            bad = json.loads(file); real = await b.evaluate(f'{say}.then(d => d.questions.find(q => q.topic === d.ordered[0].id)?.id)'); kept = json.loads(await b.evaluate(SAVED, 'answers')).get(real); bad['saved'].update({'answers': {real: {'ok': True, 'n': 1e30, 'topic': ids[0]}} if real else {},'ai-key': {'x': 'stolen'}, 'mistakes': {'evil': {'id': 'evil', 'type': 'tf', 'topic': ids[0], 'q': '<img src=x onerror="window.__evil = 1">True?', 'answer': True, 'why': '<b>x</b>'}, 'broken': {'id': 'broken', 'type': 'mcq', 'topic': ids[0], 'q': 'Which?', 'answer': 0, 'why': 'x'}}}); bad['learned'] = 1; bad['pads']['topic.' + ids[0]] = {'text': 7}; bad['drawn'] = {'copy:learned': [{'n': 'x'}], 'note:general': [{'n': 'a', 'c': 'black', 'pts': ['x']}]}
            await give(b, json.dumps(bad)); await go(b, 'practice/mistakes', 500); shown = await b.inner_text('#main'); keys = await b.evaluate("Object.keys(localStorage).filter(k => k.endsWith('ai-key')).length"); test(not await b.evaluate('window.__evil') and keys == 0 and '<img' not in await b.evaluate("document.querySelector('#main').innerHTML.toLowerCase().replace(/<img src=.data:/g, '')") and len(shown) > 20, 'a file can bring code or a key onto the site', f'{name}: {shown[:80]}'); test('broken' not in await b.evaluate(SAVED, 'mistakes') and json.loads(await b.evaluate(SAVED, 'answers')).get(real) == kept, 'a damaged file changes what was there, or breaks a page', name)
            await go(b, ''); bad['course'] = 'another'; test('another course' in await give(b, json.dumps(bad)) and 'not a file with progress' in await give(b, 'hello') and 'not a file with progress' in await give(b, file[:-40]), 'a wrong file is not explained', name); await ca.close(); await cb.close()

        async def brought(name, engine):
            """A note with a drawing that comes from a phone, where the sheet is narrow and the letters are smaller: each circle is still around its word. And what only a storage without room shows."""
            c = await context(engine, name, 390, 800); phone = await c.new_page(); await go(phone, topics[0]); toggle = "document.body.classList.contains('notes-open') || document.querySelector('[data-notes-toggle]')?.click()"
            if not await phone.locator('[data-notes-toggle]').count(): await c.close(); return
            long = 'The scheduler keeps every process that is ready in one queue and lets the first of them run until it waits or ends, so a short one behind a long one has to wait for all of it. ' * 3; text = long.strip() + '\nThe marked words are the ones to learn'; spot = """word => { const t = document.querySelector('.pad textarea'), look = getComputedStyle(t), m = document.createElement('div'); m.dir = 'auto'; for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontVariantLigatures', 'lineHeight', 'whiteSpace', 'overflowWrap', 'padding', 'width', 'boxSizing', 'letterSpacing']) m.style[k] = look[k]; m.style.position = 'absolute'; m.textContent = t.value; t.parentElement.append(m);
                const at = t.value.lastIndexOf(word), r = document.createRange(); r.setStart(m.firstChild, at); r.setEnd(m.firstChild, at + word.length); const b = r.getBoundingClientRect(), tall = m.offsetHeight; m.remove(); const keep = t.style.height; t.style.height = '0'; const need = t.scrollHeight; t.style.height = keep; if (Math.abs(need - tall) > 9) throw new Error(`measured ${tall}, and the text is ${need} high`); return { x: b.x, y: b.y, w: b.width, h: b.height }; }"""
            drawn = "[...document.querySelectorAll('.pad-ink path')].map(p => { const b = p.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })"; fits = lambda p, b: abs(p['x'] + p['w'] / 2 - b['x'] - b['w'] / 2) < 7 and abs(p['y'] + p['h'] / 2 - b['y'] - b['h'] / 2) < 7
            async def circle(p, word):
                b = await p.evaluate(spot, word); await p.evaluate("y => { document.querySelector('.pad-body').scrollTop += y - 400; }", b['y']); await nap(p, 120); b = await p.evaluate(spot, word); await p.evaluate("document.querySelector('.pad-tools [data-value=pen]').click()"); await nap(p, 150); had = await p.locator('.pad-ink path').count()
                for _ in range(4):
                    await p.mouse.move(b['x'], b['y']); await p.mouse.down(); [await p.mouse.move(b['x'] + x * b['w'], b['y'] + y * b['h'], steps=4) for x, y in ((1, 0), (1, 1), (0, 1), (0, 0))]; await p.mouse.up(); await nap(p, 250)
                    if await p.locator('.pad-ink path').count() > had: break
            async def write(p, text): await p.evaluate(toggle); await nap(p, 400); await p.fill('.pad textarea', text); await nap(p, 400)
            say = "import(document.querySelector('script[type=importmap]') ? 'app/%s' : './app/%s')"; await write(phone, text); await circle(phone, 'marked'); await circle(phone, 'learn'); here = [fits(a, b) for a, b in zip(await phone.evaluate(drawn), [await phone.evaluate(spot, w) for w in ('marked', 'learn')])]
            async def file(p):
                await p.evaluate("document.body.classList.contains('notes-open') && document.querySelector('.pad-head [aria-label=\"Close the notes\"]').click(); location.hash = '#/home'"); await nap(p, 500); await p.click('.move .link'); await stand_in.until(p, "document.querySelector('.confirm a.save')?.href", 20000)
                async with p.expect_download(timeout=30000) as got: await p.click('.confirm a.save')
                text = Path(await (await got.value).path()).read_text('utf-8'); await p.keyboard.press('Escape'); await nap(p, 300); return text
            async def give(p, text):
                await p.evaluate("location.hash = '#/home'"); await nap(p, 400); await p.click('.move .link'); await nap(p, 300); await p.set_input_files('dialog input[type=file]', files=[{'name': 'x.txt', 'mimeType': 'text/plain', 'buffer': text.encode()}]); await nap(p, 300); await p.click('dialog .btn:not(.ghost)'); await stand_in.until(p, "/^(Done|Not all)/.test(document.querySelector('dialog .confirm h2')?.textContent)")
                said = await p.inner_text('dialog .confirm'); test(await p.evaluate("document.activeElement?.closest('.confirm') && document.activeElement.textContent === 'Close'"), 'after two devices were put together the keyboard has no button', name); await p.keyboard.press('Escape'); await nap(p, 300); return said
            sent = await file(phone); d = await context(engine, name); p = await d.new_page(); await go(p, topics[0]); await write(p, long.strip()); await circle(p, 'queue'); await p.evaluate("document.body.classList.remove('notes-open')"); await give(p, sent)
            async def right(p, where):
                await p.evaluate("r => { location.hash = '#/' + r; }", topics[0]); await nap(p, 400); await p.evaluate(toggle); await nap(p, 600); marks = await p.evaluate(drawn); words = [await p.evaluate(spot, w) for w in ('marked', 'learn')]; test(all(here) and len(marks) >= 2 and all(any(fits(m, w) for m in marks) for w in words), 'a circle that comes from a phone is not around its word', f'{name}, {where}: {here} {marks} {words}')
            # and the other way round: afterwards the sheet of the phone is not wider than the phone
            await give(phone, await file(p)); await phone.evaluate("r => { location.hash = '#/' + r; }", topics[0]); await nap(phone, 400); await phone.evaluate(toggle); await nap(phone, 600); wide = await phone.evaluate("(b => [b.scrollWidth, b.clientWidth])(document.querySelector('.pad-body'))"); test(wide[0] <= wide[1] + 1, 'after two notes were put together the sheet is wider than the phone', f'{name}: {wide}')
            await right(p, 'beside a note of its own'); e = await context(engine, name); q = await e.new_page(); await go(q, ''); await give(q, sent); await right(q, 'alone'); await e.close()
            # a drawing that is begun while the sheet is zoomed out does not change how large everything is
            z = await context(engine, name); q = await z.new_page(); await go(q, topics[-1]); await write(q, 'Some words of a note'); [await q.click('.pad [aria-label="Zoom out"]') for _ in range(2)]; await nap(q, 200); small = await q.evaluate(spot, 'words'); await circle(q, 'words'); now = await q.evaluate(spot, 'words'); test(abs(small['h'] - now['h']) < .6 and small['h'] < 24, 'the first line on a sheet that is zoomed out makes everything smaller', f'{name}: {small} {now}'); await z.close()
            # the same file once more changes nothing, and an answer that had no room before is not older than the file afterwards
            note = f"pad.topic.{topics[0].split('/')[1]}"; was = json.loads(await p.evaluate(SAVED, note)); await give(p, sent); now = json.loads(await p.evaluate(SAVED, note)); test([was[k] for k in ('text', 'wrap', 'size', 'drawn')] == [now[k] for k in ('text', 'wrap', 'size', 'drawn')], 'the same note a second time changes something', name)
            one = await p.evaluate(f"{say % ('data.js', 'data.js')}.then(d => {{ const q = d.questions.find(q => !q.drill); if (!q) return null; const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) {{ if (/answers$/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }}; d.record(q, false); Storage.prototype.setItem = real; return [q.id, q.topic]; }})")
            if one: more = json.loads(sent); more['saved']['answers'] = {one[0]: {'ok': True, 'n': 3, 'topic': one[1]}}; await give(p, json.dumps(more)); n = await p.evaluate(f"id => {say % ('data.js', 'data.js')}.then(d => {{ const a = d.lastAnswer(id).n; d.record(d.questions.find(q => q.id === id), true); return [a, d.lastAnswer(id).n]; }})", one[0]); test(n == [3, 4], 'an answer that had no room hides the one that came with the file', f'{name}: {n}')
            # a file that is damaged in the places where the page would break
            bad = json.loads(sent); tid = topics[0].split('/')[1]; bad['saved']['mistakes'] = {'x': {'id': 'x', 'type': {'toString': None}, 'topic': tid, 'q': 'Which?'}}; bad['drawn'] = {'evil/page': [{'k': 'evil', 'c': 'black', 's': 3, 'pts': [1, 1, 50]}, {'k': 'text', 'text': 'bad', 'x': 5, 'y': 5, 'c': 'black', 's': {'toString': None}}, {'k': 'text', 'text': 'kept', 'x': 5, 'y': 5, 'c': 'black', 's': 20, 'was': 1, 'i': 'z', 'evil': 'x', 'pts': [1] * 99}]}; bad['pads'] = {'general': {'text': 'kept too', 'wrap': {'toString': None}, 'size': {'valueOf': None}}}
            said = await give(p, json.dumps(bad)); kept = await p.evaluate(f"{say % ('kept.js', 'kept.js')}.then(k => k.notes.get('evil/page'))"); test(said.startswith('Done') and kept == [{'k': 'text', 'c': 'black', 's': 20, 'x': 5, 'y': 5, 'text': 'kept', 'i': 'z'}], 'a damaged file brings something onto a paper that breaks it', f'{name}: {said[:60]} {kept}'); await c.close(); await d.close()

        async def owed(name, engine):
            """A paper that came with a file when the database had no room: it is on the page, and still there after the next line that is drawn."""
            c = await context(engine, name); p = await c.new_page(); await go(p, 'papers')
            if not await p.locator('.segmented [data-value=originals]').count(): await c.close(); return
            say = "import(document.querySelector('script[type=importmap]') ? 'app/kept.js' : './app/kept.js')"; await p.click('.segmented [data-value=originals]'); await nap(p, 300); await p.evaluate("document.querySelector('.paper.real .btn').click()"); await stand_in.until(p, "document.querySelector('.leaf')"); await nap(p, 700)
            async def line(y): b = await p.locator('.leaf').first.bounding_box(); await p.evaluate("document.querySelector('.desk-tools [data-value=pen]').click()"); await nap(p, 200); await p.mouse.move(b['x'] + 60, b['y'] + y); await p.mouse.down(); await p.mouse.move(b['x'] + 160, b['y'] + y + 10, steps=5); await p.mouse.up(); await nap(p, 900)
            await line(60); key = await p.evaluate(f"{say}.then(k => k.notes.drawn()).then(l => l.find(([k]) => !k.startsWith('note:'))?.[0])"); await p.keyboard.press('Escape'); await nap(p, 400); await go(p, '')
            await p.click('.move .link'); await nap(p, 300); made = {'is': 'progress of Crambook', 'course': await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.course.id)"), 'at': 1, 'saved': {}, 'chats': [], 'pads': {}, 'drawn': {key: [{'k': 'text', 'text': 'from the phone', 'x': 300, 'y': 300, 'c': 'blue', 's': 20, 'i': 'far'}]}}
            await p.evaluate("() => { window.__real = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); }; }"); await p.set_input_files('dialog input[type=file]', files=[{'name': 'x.txt', 'mimeType': 'text/plain', 'buffer': json.dumps(made).encode()}]); await nap(p, 300); await p.click('dialog .btn:not(.ghost)'); await stand_in.until(p, "/^(Done|Not all)/.test(document.querySelector('dialog .confirm h2')?.textContent)", 20000)
            said = await p.inner_text('dialog .confirm h2'); await p.keyboard.press('Escape'); await nap(p, 300); await p.evaluate("() => { IDBObjectStore.prototype.put = window.__real; }"); await p.evaluate("location.hash = '#/papers'"); await nap(p, 400); await p.evaluate("document.querySelector('.segmented [data-value=originals]')?.click()"); await nap(p, 300); await p.evaluate("document.querySelector('.paper.real .btn').click()"); await stand_in.until(p, "document.querySelector('.leaf')"); await nap(p, 700)
            seen = await p.locator('.typed-text').all_inner_texts(); await line(120); items = await p.evaluate(f"k => {say}.then(m => m.notes.get(k))", key); test(said.startswith('Not all') and seen == ['from the phone'] and len(items) == 3 and any(x.get('text') == 'from the phone' for x in items), 'what came for a paper without room is gone after the next line', f'{name}: {said} {seen} {len(items)}'); await c.close()

        async def all_notes(name, engine):
            """Every note in one PDF: each line once, in the order of the course, with what was drawn and what was typed a moment ago."""
            c = await context(engine, name); p = await c.new_page(); await go(p, 'learn/' + topics[0].split('/')[1])
            if not await p.locator('[data-notes-toggle]').count(): await c.close(); return
            await p.evaluate("document.querySelector('[data-notes-toggle]').click()"); await nap(p, 300); button = '.pad-head [aria-label="All notes as a PDF"]'; await p.click(button); await nap(p, 300)
            test(not await p.locator('dialog[open]').count() and 'no note' in await p.inner_text('#toast'), 'without a note there is a PDF all the same', name)
            async def write(route, text, wait=400): await p.evaluate("r => { location.hash = '#/' + r; }", route); await nap(p, 350); await p.evaluate("document.querySelector('.pad-tools [data-value=type]').click()"); await p.fill('.pad textarea', text); await nap(p, wait)
            last = topics[min(2, len(topics) - 1)]; many = '\n'.join(f'Point {i} of a long note, which goes on until the sheet has to break it somewhere near its end.' for i in range(1, 91)); await write(last, many); await write(topics[0], 'A circle around this'); await p.evaluate("document.querySelector('.pad-tools [data-value=pen]').click(); document.querySelector('.pad [data-color=red]').click()")
            box = await p.locator('.pad-body').bounding_box(); await p.mouse.move(box['x'] + 20, box['y'] + 15); await p.mouse.down(); await p.mouse.move(box['x'] + 180, box['y'] + 60, steps=8); await p.mouse.up(); await nap(p, 300); await write('', 'Typed a moment ago \U0001F600 (90 minutes)\nسؤال', 0)
            async with p.expect_download(timeout=30000) as got: await p.click(button); await stand_in.until(p, "document.querySelector('.confirm a.save')", 20000); await p.click('.confirm a.save')
            raw = Path(await (await got.value).path()).read_bytes(); said = [bytes.fromhex(x.decode()).decode('utf-16-be') for x in re.findall(rb'<([0-9a-f]+)> Tj', raw)]; whole = '\n'.join(said); pages = raw.count(b'/Type /Page ')
            test(pages > 2 and [l for l in said if l.startswith('Point')] == [l for l in many.split('\n')] and whole.index('Typed a moment ago') < whole.index('A circle around this') < whole.index('Point 1 '), 'a line of a note is missing in the PDF, or in the wrong place', f'{name}: {pages} pages, {len(said)} lines'); test((await got.value).suggested_filename.endswith('my notes.pdf'), 'the PDF of the notes has no name of its own', name)
            first = raw[raw.index(b'\xff\xd8\xff'):raw.index(b'endstream')]; red = await p.evaluate("async data => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + data; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) n += d[k] > 140 && d[k + 1] < 90 && d[k + 2] < 90; return n; }", base64.b64encode(first).decode()); test(red > 300, 'what was drawn on a note is not in the PDF', f'{name}: {red}')
            # a drawing that is taller than a page, beside a long text: no line is lost or cut where one page ends
            cut = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/allnotes.js' : './app/allnotes.js').then(m => m.notePages([{ title: 'Tall', text: Array.from({ length: 95 }, (_, i) => `Row ${i}`).join('\\n'), wrap: 390, lines: [{ c: 'red', pts: [[700, 20, .5], [700, 6500, .5]] }] }], { unit: .39, thick: 7 }, async () => true)).then(pages => [pages.flatMap(p => p.words.map(w => w.text)).filter(t => /^Row/.test(t)).length, Math.max(...pages.flatMap(p => p.words.map(w => w.y + w.size * .6))) * 794])"); test(cut[0] == 95 and cut[1] < 1123 - 62, 'beside a tall drawing a line is lost at the end of a page', f'{name}: {cut}')
            await nap(p, 500); await p.evaluate("s => { const b = document.querySelector(s); b.click(); b.click(); }", button); await p.wait_for_selector('dialog[open]'); await nap(p, 200); test(await p.locator('dialog[open]').count() == 1, 'two quick presses make two PDFs', name); await p.keyboard.press('Escape'); await nap(p, 900); test(not await p.locator('dialog[open]').count() and await p.input_value('.pad textarea') == 'Typed a moment ago \U0001F600 (90 minutes)\nسؤال', 'a PDF that was called off comes all the same', name); await c.close()

        async def slides(name, engine):
            """The real slides of a topic: a tab at the edge brings them, like the notes, and they are only there as long as somebody looks. Also the large view, without a connection and on paper."""
            c = await context(engine, name); p = await c.new_page(); asked = []; p.on('request', lambda r: '/course/slides/' in r.url and asked.append(r.url)); await go(p, ''); data = "import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js')"
            have = await p.evaluate(f"{data}.then(d => d.ordered.filter(t => d.slidesOf?.has(t.id)).map(t => [t.id, d.slidesOf.get(t.id).map(s => [s.name, s.file.replace(/\\.\\w+$/, ''), s.words])]))"); none = await p.evaluate(f"{data}.then(d => d.ordered.find(t => !d.slidesOf?.has(t.id))?.id)")
            if not have: test(not await p.evaluate(f'{data}.then(d => d.decks?.length || 0)'), 'the course has slides, but no topic shows them', name); notes.add('This course shows no slides beside its topics, so they were not checked'); await c.close(); return
            topic, all_ = max(have, key=lambda t: min(len(t[1]), 3)); n = len(all_); onward, back = ('ArrowLeft', 'ArrowRight') if await p.evaluate(f"{data}.then(async d => (await import(document.querySelector('script[type=importmap]') ? 'app/util.js' : './app/util.js')).way(d.topicOf.get('{topic}').title, d.topicOf.get('{topic}').sum))") == 'rtl' else ('ArrowRight', 'ArrowLeft')
            seen = "(() => { const i = document.querySelectorAll('.slide img')[AT]; return !!i && i.complete && i.naturalWidth > 0; })()"; large = "document.querySelector('dialog.viewer[open] .viewer-top b')?.textContent"; tab, line, shut = '.deck-btn', '.slides-btn', '.deck [aria-label="Close the slides"]'; said = "[...document.querySelectorAll('[data-slides-toggle]')].map(b => b.getAttribute('aria-expanded')).join()"
            shown = "(i => { const l = document.querySelector('.deck-list')?.getBoundingClientRect(), s = document.querySelectorAll('.slide')[i]?.getBoundingClientRect(); return !!l && !!s && s.height > 60 && s.top < l.bottom - 40 && s.bottom > l.top + 40; })"; is_open = lambda: p.locator('.deck').is_visible()
            there_now = "document.body.classList.contains('slides-open') && (r => r.width > 100 && r.right <= innerWidth + 1)(document.querySelector('.deck').getBoundingClientRect())"; gone_now = "!document.body.classList.contains('slides-open') && !document.querySelector('.deck').getClientRects().length"
            async def look(): await p.click(tab); await soon(p, there_now); await nap(p, 200)
            async def away(): await p.click(shut); await soon(p, gone_now); await nap(p, 200)
            await go(p, 'learn/' + topic); test(not await is_open() and not asked and await p.locator(tab).is_visible(), 'the slides are open, or loaded, before anybody asked for them, or nothing says that there are some', name)
            # far down on the page: the tab is there, the line that is read stays where it is, and the slides stand beside the text
            reading = "(() => { const t = document.querySelector('#top').getBoundingClientRect().bottom, e = window.__line ||= [...document.querySelectorAll('.topic :is(p, li, h2)')].find(e => e.getBoundingClientRect().top >= t); return Math.round(e.getBoundingClientRect().top); })()"
            await p.evaluate("scrollTo(0, 500)"); await nap(p, 300); was, here = await p.evaluate(reading), await p.evaluate('location.hash'); await look(); now = await p.evaluate(reading); test(await is_open() and await p.evaluate(said) == 'true,true', 'the slides do not open', name); test(abs(now - was) < 3, 'the line that is read moves away when the slides open', f'{name}: {was} {now}')
            r = await p.evaluate("(() => { const s = document.querySelector('.deck').getBoundingClientRect(), b = document.querySelector('.prose').getBoundingClientRect(); return [s.left >= b.right, s.right <= innerWidth, document.querySelectorAll('.slide').length]; })()"); test(r == [True, True, n], 'on a computer the slides are not beside the text, or not all there', f'{name}: {r}'); test(not await p.locator('.ask-btn').count() or await p.evaluate(ASK_BESIDE, '.deck'), 'Ask AI is hidden, covered or not only an icon while the slides are open', name); await stand_in.until(p, seen.replace('AT', '0')); await stand_in.until(p, seen.replace('AT', str(n - 1)))
            await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await nap(p); test(await p.evaluate('location.hash') == here, 'an arrow key in the slides goes to another topic', name)
            # as large as the screen
            await p.evaluate("i => { const b = document.querySelectorAll('.slide')[i]; b.focus(); b.click(); b.click(); }", n - 1); await nap(p, 350); test(await p.locator('dialog.viewer').count() == 1, 'two quick presses open a slide twice', name); test(await p.evaluate(large) == all_[-1][0], 'the large view shows another slide', name); wide = "document.querySelector('.viewer-page:not([aria-hidden]) .slide-pic').getBoundingClientRect().width"; w = await p.evaluate(wide)
            await p.keyboard.press('+'); await p.keyboard.press('+'); await nap(p, 100); test(await p.evaluate(wide) > w * 1.9, 'plus does not make the slide larger', name); await p.keyboard.press('0'); await nap(p, 100); test(abs(await p.evaluate(wide) - w) < 2, 'zero does not bring the slide back to its size', name)
            box = await p.locator('.viewer-page:not([aria-hidden]) .slide-pic').bounding_box(); x, y = box['x'] + box['width'] * .8, box['y'] + box['height'] * .7; part = "([x, y]) => { const r = document.querySelector('.viewer-page:not([aria-hidden]) .slide-pic').getBoundingClientRect(); return [(x - r.left) / r.width, (y - r.top) / r.height]; }"
            await p.mouse.dblclick(x, y); await nap(p, 150); u, v = await p.evaluate(part, [x, y]); test(await p.evaluate(wide) > w * 2 and abs(u - .8) < .02 and abs(v - .7) < .02, 'a double click does not bring the spot closer that was clicked', f'{name}: {u:.2f} {v:.2f}'); await p.keyboard.press('0')
            if n > 1:
                await p.evaluate("{ const b = document.querySelector('.viewer [aria-label=\"Previous slide\"]'); for (let i = 0; i < TIMES; i++) b.click(); }".replace('TIMES', str(n + 3))); await nap(p, 500); test(await p.evaluate(large) == all_[0][0], 'several quick presses on the arrow do not reach the first slide', name); await p.keyboard.press(onward); await nap(p, 400); test(await p.evaluate(large) == all_[1][0], 'an arrow key in the large view does not change the slide', name)
                mid = await p.evaluate("(() => { const r = document.querySelector('.viewer-row').getBoundingClientRect(), pages = [...document.querySelectorAll('.viewer-page')]; return pages.indexOf(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.viewer-page')); })()"); test(mid == 1, 'the name is not the one of the slide that is seen', f'{name}: {mid}')
            await p.keyboard.press('Escape'); await nap(p, 450); await soon(p, "!document.querySelector('dialog.viewer') && document.activeElement?.closest('.slide')"); at = min(1, n - 1); test(not await p.locator('dialog.viewer').count() and await is_open() and await p.evaluate(f"document.activeElement === document.querySelectorAll('.slide')[{at}]") and await p.evaluate(f'{shown}({at})'), 'after the large view the slides are gone, or another one has the focus', name)
            await p.click('.slide >> nth=0'); await nap(p, 450); await p.click('.viewer [aria-label="Close"]'); await nap(p, 450); await soon(p, "!document.querySelector('dialog.viewer')"); test(await is_open() and not await p.evaluate("document.activeElement?.matches('.slide')") and await p.evaluate("!!document.activeElement?.closest('.deck')"), 'a slide that was touched keeps the ring of the keyboard', name)
            # gone again: with Esc, with the button, and when another panel comes. The line that is read is still in its place, and the keyboard goes on from the tab
            await p.keyboard.press('Escape'); await nap(p, 500); await soon(p, gone_now); there = await p.evaluate(reading); test(not await is_open() and await p.evaluate(said) == 'false,false' and await p.evaluate("document.activeElement?.matches('[data-slides-toggle]')"), 'Esc does not put the slides away, or the focus is lost', name); test(abs(there - was) < 3, 'the line that is read moves away when the slides close', f'{name}: {was} {there}')
            await look(); await away(); test(not await is_open() and await p.locator(tab).is_visible(), 'the button does not close the slides, or the tab does not come back', name); await look()
            if await p.locator('[data-notes-toggle]').count(): await p.evaluate("document.querySelector('[data-notes-toggle]').click()"); await nap(p, 400); test(not await is_open() and await p.locator('.pad').is_visible(), 'the notes and the slides lie over each other', name); await p.evaluate("document.querySelector('.pad-head [aria-label=\"Close the notes\"]').click()"); await nap(p, 400); await look()
            if has_ai:
                sent = []; p.on('request', lambda r: r.method == 'POST' and sent.append(r.post_data or '')); await p.evaluate("i => { const l = document.querySelector('.deck-list'); l.scrollTop = document.querySelectorAll('.slide')[i].offsetTop; }", n - 1); await nap(p, 150); mine = await p.evaluate("(() => { const l = document.querySelector('.deck-list').getBoundingClientRect(); return [...document.querySelectorAll('.slide')].find(s => s.getBoundingClientRect().bottom > l.top + l.height / 4).querySelector('.slide-name').textContent; })()"); await p.evaluate("document.querySelector('.ask-btn').click()"); await nap(p, 300); await stand_in.put_in_key(p); await p.fill('.ai textarea', 'What is on this slide?'); await p.keyboard.press('Enter'); await nap(p, 1200); test(any(mine in s for s in sent), 'the AI does not hear which slide was looked at', name); await p.keyboard.press('Escape'); await nap(p, 300); await look()
            # only as long as somebody looks: not at the next topic, and not after a reload
            other = next((t for t, _ in have if t != topic), None)
            if other: await p.evaluate("t => { location.hash = '#/learn/' + t; }", other); await soon(p, gone_now); await nap(p, 300); test(not await is_open() and await p.locator(tab).is_visible(), 'at the next topic the slides are still open', name); await look(); mine = dict(have)[other]; test(await p.locator('.slide').count() == len(mine) and await p.inner_text('.slide-name >> nth=0') == mine[0][0], 'at the next topic the slides are those of the one before', name)
            await p.reload(); await stand_in.until(p, READY); await nap(p, 300); test(not await is_open(), 'after a reload the slides are open', name)
            if none: await p.evaluate("t => { location.hash = '#/learn/' + t; }", none); await nap(p, 500); test(not await p.locator(line).count() and not await p.locator(tab).is_visible(), 'a topic without slides has a tab for them', name)
            await go(p, 'practice'); test(not await p.locator(tab).is_visible(), 'a page without a topic has a tab for the slides', name)
            # an address leads to one slide, and a word that stands only there is found
            word = await p.evaluate(f"""{data}.then(async d => {{ const plain = (await import(document.querySelector('script[type=importmap]') ? 'app/util.js' : './app/util.js')).plain, simple = s => s.toLowerCase(), text = d.topics.map(t => simple(plain([t.title, t.sum, t.body, ...t.keys, ...(t.terms || []).flat()].join(' ')))).join(' ');
                for (const [id, all] of d.slidesOf) for (const s of all) for (const w of simple(s.words).match(/[a-z]{{6,}}/g) || []) if (!text.includes(w)) return [w, id, s.name]; }})"""); names = lambda t: [x[0] for x in dict(have)[t]]
            if word:
                i = names(word[1]).index(word[2]); await go(p, 'learn'); await p.keyboard.press('Control+k'); await p.keyboard.type(word[0]); await nap(p, 150); row = await p.inner_text('#found-0'); await p.keyboard.press('Enter'); await soon(p, there_now); await nap(p, 300); test(word[2] in row and await is_open() and await p.evaluate(f'{shown}({i})'), 'the search does not find a word that only stands on a slide', f'{name}: {word[0]}')
                await p.keyboard.press('Escape'); await nap(p, 400); await p.keyboard.press('Control+k'); await p.keyboard.type(word[0]); await nap(p, 150); await p.keyboard.press('Enter'); await soon(p, there_now); await nap(p, 300); test(await is_open() and await p.evaluate(f'{shown}({i})'), 'the same search a second time does not open the slide', f'{name}: {word[0]}')
            await go(p, f'learn/{topic}/{all_[-1][1]}'); await soon(p, there_now); await nap(p, 300); test(await is_open() and await p.evaluate(f'{shown}({n - 1})'), 'an address does not lead to its slide', name)
            paper = "[[...document.querySelectorAll('.slide img')].filter(i => { const r = i.getBoundingClientRect(), s = getComputedStyle(i); return r.width > 100 && r.height > 50 && i.naturalWidth > 0 && s.visibility === 'visible' && Number(s.opacity) === 1; }).length, !!document.querySelector('.deck-head')?.offsetHeight]"; await stand_in.until(p, seen.replace('AT', '0')); await stand_in.until(p, seen.replace('AT', str(n - 1))); await p.emulate_media(media='print'); await nap(p, 200); r = await p.evaluate(paper); test(r == [n, False], 'on paper the open slides are not all there', f'{name}: {r}'); await p.emulate_media(media='screen'); await away(); await p.emulate_media(media='print'); await nap(p, 200); r = await p.evaluate(paper); test(r[0] == 0, 'on paper there are slides that are closed', f'{name}: {r}'); await p.emulate_media(media='screen')
            await p.evaluate("{ const b = document.querySelector('.slides-btn'); b.click(); setTimeout(() => b.click(), 40); setTimeout(() => b.click(), 90); }"); await nap(p, 400); await soon(p, there_now); await nap(p, 200); test(await is_open() and await p.evaluate(said) == 'true,true' and await p.evaluate("document.querySelector('.deck').getBoundingClientRect().right <= innerWidth + 1"), 'after three quick presses the slides are half open', name)
            # a picture that does not come: its words do, and the picture follows with the connection
            if BASE.startswith('http') and not await p.evaluate("!!document.querySelector('script[type=importmap]')"):
                await go(p, 'practice'); await c.route('**/course/slides/**', lambda r: r.abort()); await p.goto(f'{BASE}#/learn/{topic}/{all_[0][1]}'); await p.reload(); await stand_in.until(p, READY); await nap(p, 800); words = all_[0][2].split('\n')[0][:30] or 'It has no words.'; test(await p.locator('.slide >> nth=0 >> .slide-words').is_visible() and words in await p.inner_text('.slide >> nth=0 >> .slide-words'), 'a slide that can not be loaded shows nothing, not even its words', name); await p.click('.slide >> nth=0'); await nap(p, 400)
                await c.unroute('**/course/slides/**'); await p.evaluate("dispatchEvent(new Event('online'))"); await soon(p, "(() => { const i = document.querySelector('.viewer-page:not([aria-hidden]) img'); return !!i && i.naturalWidth > 0; })()"); test(await p.evaluate("(() => { const i = document.querySelector('.viewer-page:not([aria-hidden]) img'); return !!i && i.naturalWidth > 0; })()"), 'a large slide does not come back with the connection', name); await p.keyboard.press('Escape'); await nap(p, 400); await soon(p, seen.replace('AT', '0')); test(await p.evaluate(seen.replace('AT', '0')) and not await p.locator('.slide >> nth=0 >> .slide-words').is_visible(), 'the picture of a slide does not come back with the connection', name)
            await c.close()
            # phones, also a small one and one on its side: both tabs can be pressed, the slides lie over the page, and behind them it has not moved
            for w, high in ((390, 800), (375, 560), (760, 340)):
                c = await context(engine, name, w, high); p = await c.new_page(); await go(p, 'learn'); await go(p, 'learn/' + topic); await p.evaluate('scrollTo(0, 400)'); await nap(p, 300); y = await p.evaluate('scrollY')
                r = await p.evaluate("(() => { const t = document.querySelector('.tabbar'), low = t.offsetHeight ? t.getBoundingClientRect().top : innerHeight, all = ['.pad-btn', '.deck-btn', '.ask-btn'].map(s => document.querySelector(s)?.getBoundingClientRect()).filter(b => b?.width); return all.every((a, i) => a.bottom <= low + 1 && all.every((b, k) => i === k || a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left)); })()"); test(r, 'the tabs at the edge lie on each other, or on the bar at the bottom', f'{name}, {w} wide')
                await look(); r = await p.evaluate("(() => { const d = document.querySelector('.deck').getBoundingClientRect(), s = document.querySelector('.slide').getBoundingClientRect(); return [d.top <= 1, d.bottom >= innerHeight - 1, d.right <= innerWidth + 1, s.left >= d.left && s.right <= d.right, s.top < innerHeight - 100, document.documentElement.scrollWidth <= innerWidth]; })()"); test(all(r) and await is_open(), 'on a phone the slides are not where they can be seen', f'{name}, {w} wide: {r}')
                here = await p.evaluate('location.hash'); await away(); test(not await is_open() and await p.evaluate('location.hash') == here and abs(await p.evaluate('scrollY') - y) < 3, 'on a phone the page behind the slides has moved', f"{name}, {w} wide: {await p.evaluate('location.hash')} {y} {await p.evaluate('scrollY')}"); await c.close()

        async def offline(name, engine):
            """No internet, a line that hardly works, and a new version. The site keeps itself on the device (app/sw.js)."""
            if not BASE.startswith('http'): return
            door = stand_in.Door(BASE); at = await door.open(); c = await engine.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); c.set_default_timeout(9000); p = await c.new_page(); wrong = []; p.on('pageerror', lambda e: wrong.append(str(e)[:120]))
            full, code = "document.querySelector('#main')?.childElementCount > 0", "document.querySelector('.brand')?.textContent"; text = lambda: p.evaluate("document.querySelector('#main')?.innerText.trim().length || 0")
            await p.goto(at); await stand_in.until(p, full); build = await p.evaluate("document.querySelector('meta[name=build]')?.content")
            if not build or not await p.evaluate("'serviceWorker' in navigator"): notes.add(f'{name}: this site or this browser keeps nothing for the time without internet'); await c.close(); await door.shut(); return
            try: await stand_in.until(p, 'navigator.serviceWorker.controller', 15000)
            except TimeoutError: test(False, 'the site does not keep itself on the device', name); await c.close(); await door.shut(); return
            test('without internet' in await p.inner_text('#main'), 'the home page does not say that the site works without internet', name)
            kept = await p.evaluate("(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat())()"); test(not [k for k in kept if '/api/' in k], 'answers of the server are kept on the device', name)
            await p.evaluate("(async () => { for (const k of await caches.keys()) await caches.delete(k); })()"); await p.reload(); await stand_in.until(p, "document.querySelector('.offline span')", 15000)
            test(await p.evaluate("(async () => !!(await caches.match('./')) && !!(await caches.match('app/main.js')))()"), 'the site says that it works without internet, but the browser had cleared it', name)
            shown = await p.evaluate("import('./app/data.js').then(d => [...(d.slidesOf || [])].map(([id, all]) => [id, all[0].file])[0])")
            if shown:                                                     # the slides come after everything else, some at a time, and only when the student has opened one
                await nap(p, 1500); test(await p.evaluate("(async () => { const { decks } = await import('./app/data.js'); let n = 0; for (const d of decks) for (const s of d.slides) n += !!await caches.match('course/slides/' + s.file); return n; })()") == 0, 'all slides are loaded before the student has opened one', name)
                await p.goto(f'{at}#/learn/{shown[0]}'); await nap(p, 400); await p.click('.slides-btn')
                missing = "(async () => { const { decks } = await import('./app/data.js'); let n = 0; for (const d of decks) for (const s of d.slides) n += !await caches.match('course/slides/' + s.file); return n; })()"
                for _ in range(80):
                    if not await p.evaluate(missing): break
                    await nap(p)
                left = await p.evaluate(missing); test(not left, 'the slides are not kept on the device', f'{name}: {left} are missing')
            await door.shut(); lost = []
            for r in ['', topics[-1], 'practice', 'practice/drills', 'papers', 'sheet'] + papers[:1]:
                await p.goto(at + '#/' + r); await p.reload(); await stand_in.until(p, full); (await text()) < 40 and lost.append(r)
            test(not lost, 'without internet a page stays empty', f'{name}: {lost}')
            real = await p.evaluate("import('./app/data.js').then(d => d.originals[0]?.id)")
            if real: await p.goto(f'{at}#/papers/originals/{real}'); await nap(p, 900); test(await p.evaluate("(() => { const i = document.querySelector('.leaf img'); return !!i && i.complete && i.naturalWidth > 0; })()"), 'without internet the pages of a real paper are missing', name); await p.goto(at + '#/')
            if shown: await p.goto(f"{at}#/learn/{shown[0]}/{shown[1].rsplit('.', 1)[0]}"); await nap(p, 900); test(await p.evaluate("(() => { const i = document.querySelector('.slide img'); return !!i && i.complete && i.naturalWidth > 0; })()"), 'without internet the slides are missing', name)
            if has_ai:                                                    # with a student's own key the question goes to the AI service itself, so the whole browser is offline when it is asked
                await p.goto(at + '#/' + topics[0]); await p.reload(); await stand_in.until(p, full); await nap(p, 600); await c.set_offline(True); await p.evaluate("document.querySelector('[data-ai-toggle]')?.click()"); await nap(p, 600); await stand_in.put_in_key(p); box = p.locator('.ai textarea')
                if await box.count() and await box.is_enabled(): await box.fill('What is this?'); await box.press('Enter')
                for _ in range(16):                                       # Windows takes two seconds to say that nobody is there
                    await nap(p, 500); said = await p.inner_text('#ai') + await p.inner_text('#toast')
                    if 'connection' in said: break
                test('connection' in said, 'without internet Ask AI does not say what is wrong', f'{name}: {said[:80]!r}'); await c.set_offline(False)
            await door.open(); door.slow = 20; await p.goto(at + '#/' + topics[0], wait_until='commit'); await p.reload(wait_until='commit')
            try: await stand_in.until(p, full, 9000); test(True, '', '')
            except TimeoutError: test(False, 'on a very slow line the site does not open from the device', name)
            # a new version must be seen at the first visit, and be the one that is kept
            await door.shut(); await door.open(); door.slow = 0; old = await c.new_page(); await old.goto(at); await stand_in.until(old, full); was = await p.evaluate("import('./app/data.js').then(d => d.course.code)"); new = 'f' * 16
            renamed = [(f"'{was}'", "'NEW-1'"), (f'"{was}"', '"NEW-1"')]; file = (await asyncio.to_thread(door.fetch, 'GET', '/course/course.js', None, None))[3].replace(b'\r', b''); print_of = lambda b: hashlib.sha256(b).hexdigest()[:16]; changed = file
            for x, y in renamed: changed = changed.replace(x.encode(), y.encode())
            door.change = {'/': [(build, new)], '/sw.js': [(build, new), (print_of(file), print_of(changed))], '/course/course.js': renamed}
            await p.goto(at + '#/'); await p.reload(); await stand_in.until(p, full); test('NEW-1' in (await p.evaluate(code) or ''), 'a new version of the site is not shown at the first visit', f'{name}: {await p.evaluate(code)}')
            await nap(p, 2500); test(await p.evaluate('caches.keys().then(k => k.length)') == 2, 'the files of the version before are gone while a tab still shows it', name)
            if name == 'chromium':                                         # a browser stops the worker after some seconds, and it must still know which tab is the new one
                s = await c.new_cdp_session(p); await s.send('ServiceWorker.enable'); await s.send('ServiceWorker.stopAllWorkers'); await nap(p, 500); test(await p.evaluate("import('./course/course.js?again').then(m => m.default.code)") == 'NEW-1', 'a page of the new version gets a file of the old one', name)
            await old.close(); await p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            try: await stand_in.until(p, f"window.__k === 1 || (caches.keys().then(k => {{ window.__k = k.length === 1 && k[0].endsWith('{new}') ? 1 : 0; }}), false)", 15000)
            except TimeoutError: test(False, 'the new version is not the one that is kept', f"{name}: {await p.evaluate('caches.keys()')}")
            await door.shut(); await p.reload(); await stand_in.until(p, full); test('NEW-1' in (await p.evaluate(code) or ''), 'without internet the version before the last one is shown', name)
            test(not wrong, 'an error in the browser without internet', f'{name}: {wrong[:2]}'); await c.close()

        async def closing(name, engine):
            """The last words on a real paper have to reach the copy before the page closes, and another open tab even without messages."""
            if not BASE.startswith('http'): return
            c = await context(engine, name); await c.add_init_script('window.BroadcastChannel = undefined')
            p, other = await c.new_page(), await c.new_page(); await go(p, '')
            real = await p.evaluate("import('./app/data.js').then(d => d.originals[0]?.id)")
            if not real: return await c.close()
            path = 'papers/originals/' + real
            await go(p, path); await go(other, path); await p.bring_to_front()
            await p.evaluate("""import('./app/kept.js').then(({ notes }) => { const copy = notes.copy; notes.copy = (list, last) => {
              if (last) sessionStorage.last = JSON.stringify(list); return copy(list, last); }; })""")
            await p.keyboard.press('t'); await p.locator('.desk .leaf').first.click(position={'x': 120, 'y': 140}); await p.locator('.typed-text.open').fill('last words')
            await p.goto(BASE + 'icon-180.png')
            test(await p.evaluate("sessionStorage.last?.includes('last words')"), 'the page sends its last copy before it saves the open text on the paper', name)
            if name == 'chromium':
                copies = await other.evaluate("import('./app/kept.js').then(m => m.notes.copies())")
                test(any(x['key'] == 'desk-changes' and 'last words' in x['raw'] for x in copies), 'the last words on the paper never reach the database', name)
            await other.bring_to_front(); await nap(other, 4800)
            test('last words' in await other.locator('.typed-text').all_text_contents(), 'a paper in another tab misses what was typed when the first tab closed', name)
            await c.close()

        async def ended(name, engine):
            """Android ends the browser, and what localStorage took a moment ago is not on the disk. It comes back from the copy in the database."""
            if not BASE.startswith('http') or len(topics) < 2: return
            c = await context(engine, name); p = await c.new_page(); one, two = [t.split('/')[-1] for t in topics[:2]]; data = "import('./app/data.js')"
            learned = f"{data}.then(d => [{one!r}, {two!r}].map(d.isLearned).join())"; tick = lambda t: p.evaluate(f"{data}.then(d => d.setLearned({t!r}, true))"); bare = lambda: p.goto(BASE + 'icon-180.png')
            copies = f"{data}.then(d => new Promise(done => {{ const r = indexedDB.open(d.course.id + '.papers'); r.onsuccess = () => {{ const g = r.result.transaction('pages').objectStore('pages').getAll(IDBKeyRange.bound('copy:', 'copy:z')); g.onsuccess = () => {{ r.result.close(); done(g.result); }}; }}; }}))"
            async def copied(n):
                for _ in range(40):
                    if any(x['key'] == 'learned' and (x['raw'] or '').count(':') == n for x in await p.evaluate(copies)): return True
                    await nap(p, 100)
                return False
            async def comes(want):
                await go(p, '')
                for _ in range(30):
                    try:
                        if await p.evaluate(learned) == want: return True
                    except Exception: pass                                 # it loads itself again
                    await nap(p, 100)
                return False
            await go(p, ''); await p.evaluate(f"{data}.then(d => localStorage.setItem(d.course.id + '.ai-key', '\"secret\"'))"); await tick(one); test(await copied(1), 'progress has no second copy in the database', name)
            before = await p.evaluate('({ ...localStorage })'); await tick(two); test(await copied(2), 'the second copy misses a change', name); test('secret' not in json.dumps(await p.evaluate(copies)), 'the AI key is in the copy of the progress', name)
            await bare(); await p.evaluate('old => { localStorage.clear(); for (const [k, v] of Object.entries(old)) localStorage.setItem(k, v); }', before); test(await comes('true,true'), 'what the browser lost when the phone closed it does not come back', f'{name}: {await p.evaluate(learned)}')
            await bare(); await p.evaluate('localStorage.clear()'); test(await comes('true,true'), 'everything the browser lost when the phone closed it stays lost', f'{name}: {await p.evaluate(learned)}')
            times = "Object.keys(localStorage).find(k => k.endsWith('.saved-at'))"
            await bare(); await p.evaluate(f"localStorage.setItem({times}, '{{}}')"); await go(p, ''); await nap(p, 500); test(await p.evaluate(f"JSON.parse(localStorage.getItem({times})).learned > 1"), 'a lost time stays behind its copies, so the next change would look old', name)
            await bare(); await p.evaluate(f"(() => {{ for (const k of Object.keys(localStorage)) if (k.endsWith('.learned')) localStorage.setItem(k, '{{}}'); const t = JSON.parse(localStorage.getItem({times})); t.learned += 1e6; localStorage.setItem({times}, JSON.stringify(t)); }})()"); await go(p, ''); await nap(p, 700)
            test(await p.evaluate(learned) == 'false,false', 'an old copy comes back over newer progress', name); test(await copied(0), 'the second copy stays older than the progress', name)
            # a tab from before the update is still open: it saves without a time, or there never was one
            await tick(one); await copied(1); await bare(); await p.evaluate("for (const k of Object.keys(localStorage)) if (k.endsWith('.learned')) localStorage.setItem(k, '{}')"); await go(p, '')
            test(await p.evaluate(learned) == 'false,false' and await copied(0), 'what an older tab saved without a time is not in the second copy', name)
            await p.evaluate(f"import('./app/kept.js').then(m => m.notes.copy([{{ key: 'learned', raw: JSON.stringify({{ {one!r}: 1 }}), at: 1 }}], true))"); await bare(); await p.evaluate(f"(() => {{ const t = JSON.parse(localStorage.getItem({times})); delete t.learned; localStorage.setItem({times}, JSON.stringify(t)); }})()"); await go(p, '')
            test(await p.evaluate(learned) == 'false,false' and await copied(0), 'the first copy comes back over what an older tab saved after it', name)
            # the last words of a note, written the moment before the page closes
            note = lambda: p.evaluate("document.querySelector('.pad textarea').value"); opened = lambda: p.evaluate("document.querySelector('.pad-btn').click()"); clear = lambda: p.evaluate('localStorage.clear()')
            await go(p, ''); await opened(); await nap(p, 500); await p.fill('.pad textarea', 'first'); await nap(p, 700); await p.fill('.pad textarea', 'first and last'); await bare(); await nap(p, 300); await clear(); await go(p, ''); await opened(); await nap(p, 500)
            kept = await note(); test(kept.startswith('first') and (kept == 'first and last' or name != 'chromium'), 'the last words of a note are not in the second copy', f'{name}: {kept!r}')          # Safari sends nothing to its database while a page closes. There localStorage has them
            # An old version copied entries of another course with a longer name, even its key.
            prefix = await p.evaluate(f"{data}.then(d => d.course.id + '.')")
            await p.evaluate("""import('./app/kept.js').then(m => m.notes.copy([{ key: 'spring.ai-key', raw: '"secret"', at: Date.now() }]))""")
            await bare(); await p.evaluate("k => localStorage.setItem(k + 'spring.learned', '{}')", prefix); await go(p, '')
            test(not await p.evaluate("k => localStorage.getItem(k + 'spring.ai-key')", prefix) and not any(x['key'].startswith('spring.') for x in await p.evaluate(copies)), 'another course has its key brought back or its progress copied', name)
            for damage in ("s.setItem(k, '{')", 's.removeItem(k)'):
                await bare(); await p.evaluate(f"k => {{ const s = localStorage; {damage}; }}", prefix + 'pad.general'); await go(p, ''); await opened(); await nap(p)
                test(await note() == kept and any(x['key'] == 'pad.general' and kept in x['raw'] for x in await p.evaluate(copies)), 'a damaged or missing note with its time still there stays lost', f'{name}: {damage}')
            # A full storage has no room for the original. The student must still see it before adding anything.
            await bare(); await clear(); await p.evaluate("(() => { for (let part = 'x'.repeat(4e5), i = 0; part.length;) try { localStorage.setItem('space' + i++, part); } catch { part = part.slice(0, Math.floor(part.length / 2)); } })()"); await go(p, ''); await opened(); await nap(p)
            test(await note() == kept and any(x['key'] == 'pad.general' and kept in x['raw'] for x in await p.evaluate(copies)), 'a full storage hides a note that the database has', name)
            await p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('space')).forEach(k => localStorage.removeItem(k))"); await p.locator('.pad textarea').press('End'); await p.keyboard.insert_text(' more'); await nap(p, 500)
            await bare(); await clear(); await go(p, ''); await opened(); await nap(p); test(await note() == kept + ' more', 'adding to a note when space comes back loses the original', name)
            # Both opening the database and the first read can fail just once.
            await bare(); await clear(); await p.evaluate("sessionStorage.setItem('fail', 1)")
            await p.add_init_script("""if (sessionStorage.getItem('fail')) {
              sessionStorage.removeItem('fail'); const open = indexedDB.open.bind(indexedDB), get = IDBObjectStore.prototype.getAll;
              indexedDB.open = (...a) => { indexedDB.open = open; throw new DOMException('busy', 'UnknownError'); };
              IDBObjectStore.prototype.getAll = function(...a) { IDBObjectStore.prototype.getAll = get; const r = get.apply(this, a); this.transaction.abort(); return r; };
            }""")
            await go(p, ''); await opened(); await nap(p)
            test(await note() == kept + ' more', 'one failed read keeps the progress away', name)
            await c.close()
            # Some browsers never allow a database. The site opens there too, and soon.
            c = await context(engine, name); p = await c.new_page(); await p.add_init_script("indexedDB.open = () => { throw new DOMException('no', 'SecurityError'); }"); await p.goto(BASE)
            await nap(p, 3000); test(await p.evaluate("!!document.querySelector('#main h1') && !document.querySelector('#main [role=status]')"), 'without a database the site takes long to open', name); await c.close()

            # One tab can't reach the database, and saves. The other one can, and has to go on making copies.
            c = await context(engine, name); p, q = await c.new_page(), await c.new_page(); await q.add_init_script("indexedDB.open = () => { throw new DOMException('no', 'SecurityError'); }"); await go(p, ''); await q.goto(BASE); await nap(q, 2500)
            await q.evaluate(f"{data}.then(d => d.setLearned({one!r}, true))"); await q.close(); await tick(two); test(await copied(2), 'a tab without the database stops the second copy of the others', name)
            await bare(); await p.evaluate('localStorage.clear()'); await go(p, ''); test(await p.evaluate(learned) == 'true,true', 'what was saved beside a tab without the database is lost with localStorage', name)
            # The storage is full, or has only so much room that the topics fit and their time does not. Then a topic is taken back.
            untick = lambda t: p.evaluate(f"{data}.then(d => d.setLearned({t!r}, false))"); filled = "room => { let part = 'x'.repeat(4e5), i = 0; while (part.length) try { localStorage.setItem('space' + i, part); i++; } catch { part = part.slice(0, Math.floor(part.length / 2)); } if (room) for (let n = room; n > 0 && i--;) { const k = 'space' + i, v = localStorage.getItem(k); n -= k.length + v.length; localStorage.removeItem(k); if (n < 0) localStorage.setItem(k, 'x'.repeat(-n - k.length > 0 ? -n - k.length : 0)); } }"
            for room in (0, 1):
                await bare(); await clear(); await go(p, ''); await bare(); await clear(); size = await p.evaluate("async () => (await new Promise(done => { const r = indexedDB.open(" + json.dumps(prefix + 'papers') + "); r.onsuccess = () => { const g = r.result.transaction('pages').objectStore('pages').get('copy:learned'); g.onsuccess = () => { r.result.close(); done(g.result?.raw.length || 90); }; }; }))")
                await p.evaluate(filled, room and size + len(prefix + 'learned') + 12); await go(p, ''); await untick(two); ok = await copied(1); await bare(); await p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('space')).forEach(k => localStorage.removeItem(k))"); await go(p, ''); now = await p.evaluate(learned)
                test(ok and now == 'true,false', 'with a full storage a topic that was taken back is learned again', f'{name}: {"some room" if room else "no room"}, {now}'); await tick(two); await copied(2)
            # A chat was deleted, and only that reached the copy. Later everything here is lost.
            await p.evaluate("""import('./app/kept.js').then(m => m.notes.copy([{ key: 'chats-gone', raw: '[1]', at: Date.now() }, { key: 'chats', raw: JSON.stringify([{ id: 1, title: 'Deleted', at: 1, items: [] }, { id: 2, title: 'Kept', at: 2, items: [] }]), at: Date.now() + 9 }], true))""")
            await bare(); await clear(); await go(p, ''); await nap(p); chats = await p.evaluate("k => [localStorage.getItem(k + 'chats')]", prefix); chats += [x['raw'] for x in await p.evaluate(copies) if x['key'] == 'chats']
            test(len(chats) == 2 and all('Kept' in t and 'Deleted' not in t for t in chats), 'a deleted chat comes back from the second copy', f'{name}: {chats}'); await c.close()

            # Two tabs, and what they save has no room. Neither knows what the other one has, and both are kept. window.tight: the entries without room
            c = await context(engine, name); await c.add_init_script("const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.tight && window.tight.some(t => k.endsWith('.' + t))) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };")
            p, q = await c.new_page(), await c.new_page(); await go(p, ''); await go(q, ''); mark = lambda page, t, on: page.evaluate(f"{data}.then(d => d.setLearned({t!r}, {json.dumps(on)}))"); tight = lambda page, *k: page.evaluate('k => { window.tight = k; }', list(k))
            await tight(p, 'learned'); await tight(q, 'learned'); await mark(p, one, True); await nap(p, 300); await mark(q, two, True); await nap(p, 300); test(await copied(2), 'of two tabs without room one loses what the other one learned', name)
            await mark(p, one, False); await nap(p, 300); test(await copied(1), 'without room a topic that was taken back stays in the copy', name); await mark(p, one, True); await nap(p, 300)
            # The times have no room in one tab. Later it has some, and must not write old times over those of the other
            await tight(q); await tight(p, 'saved-at'); stamp = f"JSON.parse(localStorage.getItem({times})).learned"; await p.evaluate("import('./app/util.js').then(m => m.store.set('sheet', 'x'))"); await mark(q, two, False); await mark(q, two, True); newest = await p.evaluate(stamp)
            await tight(p); await p.evaluate("import('./app/util.js').then(m => m.store.set('sheet', 'y'))"); test(await p.evaluate(stamp) == newest, 'a tab without room writes old times over those of another tab', name); await c.close()
            if has_ai:
                c = await context(engine, name); p = await c.new_page(); await go(p, 'learn'); await p.click('.ask-btn'); await nap(p, 350); await stand_in.put_in_key(p); await p.evaluate("import('./app/util.js').then(m => m.store.set('chats', []))"); await p.evaluate("(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.endsWith('.chats')) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; })()")
                for text in ('First question', 'Second question'): await p.fill('.ai textarea', text); await p.click('.send'); await nap(p, 200); await stand_in.until(p, "document.querySelector('.msg.assistant') && !document.querySelector('.msg.typing')"); await nap(p, 300); await p.click('.ai-head [aria-label="New chat"]'); await nap(p, 300)
                await p.click('.ai-head [aria-label="Your chats"]'); await nap(p, 300); shown = await p.evaluate("[...document.querySelectorAll('.menu [role^=menuitem], .menu button')].map(b => b.innerText).join(' ')"); inside = [x['raw'] for x in await p.evaluate(copies) if x['key'] == 'chats']
                test(all(t in shown and inside and t in inside[0] for t in ('First question', 'Second question')), 'without room a second chat replaces the first one', f'{name}: {shown[:80]!r}'); await c.close()

            # Three tabs start together. The database is busy for longer than the first second.
            c = await context(engine, name); p, q, r, other = [await c.new_page() for _ in range(4)]; await go(p, ''); await opened(); await nap(p); await p.fill('.pad textarea', 'first '); await nap(p, 500)
            await p.evaluate("import('./app/util.js').then(m => m.store.set('cards', { old: 1 }))")
            await tick(one); await tick(two); await p.evaluate(f"{data}.then(d => d.record({{ id: 'test' }}, false))"); await nap(p); await bare(); await clear()
            await other.goto(BASE + 'icon-180.png')
            async def hold():
                await other.evaluate("""id => new Promise(go => { indexedDB.open(id + 'papers').onsuccess = e => { const s = e.target.result.transaction('pages', 'readwrite').objectStore('pages'); window.hold = true;
                  (function next() { s.get('x').onsuccess = () => { go(); if (window.hold) next(); else e.target.result.close(); }; })(); }; })""", prefix)
            await hold(); await asyncio.gather(*(t.goto(BASE) for t in (p, q, r))); await nap(p, 1500)
            test(await p.inner_text('#main') == 'Loading your progress' and not await p.locator('.pad-btn').count(), 'the page starts before the old progress arrives', name)
            await other.evaluate("""k => { localStorage.setItem(k + 'cards', '{"another":1}'); localStorage.setItem(k + 'saved-at', JSON.stringify({ cards: Date.now() + 1e9 })); window.hold = false; }""", prefix)
            for t, word in zip((p, q, r), ('second ', 'third ', 'fourth ')):
                await stand_in.until(t, READY); await t.click('.pad-btn'); await t.locator('.pad textarea').press('End'); await t.keyboard.insert_text(word); await nap(t, 450)
            words = await note(); test(all(words.count(w) == 1 for w in ('first', 'second', 'third', 'fourth')), 'three tabs lose or repeat part of a note', f'{name}: {words!r}')
            test('another' in (await p.evaluate(SAVED, 'cards') or ''), 'a tab that starts slowly brings an old copy over what another tab has done since', name)
            await p.evaluate(f"{data}.then(d => {{ d.setLearned({one!r}, false); d.record({{ id: 'test' }}, true); }})")
            test(await p.evaluate(learned) == 'false,true', 'a topic that was unticked comes back', name)
            test(not json.loads(await p.evaluate(SAVED, 'mistakes')) and json.loads(await p.evaluate(SAVED, 'answers'))['test']['n'] == 2, 'a right answer stays wrong or loses an attempt', name)
            await q.close(); await r.close()
            # Another visit gets no answer in eight seconds. It closes with the clock set back and with an older state on the disk.
            write = "values => import('./app/util.js').then(({ store }) => { for (const [k, v] of Object.entries(values)) store.set(k, v); })"
            chat = lambda i, *words: {'id': i, 'items': [{'n': w, 'content': w} for w in words]}
            paper = lambda a, b: {'test': {'started': 1, 'answers': a, 'pics': b, 'marks': b}}
            await p.evaluate(write, {'learned': {one: 1, two: 2}, 'pad.general': {'text': 'middle'}, 'sitting': paper({}, {}), 'chats': [chat(1, 'first'), chat(2, 'gone')]})
            before = await p.evaluate('({ ...localStorage })')
            await p.evaluate(write, {'learned': {'third': 3, two: 2}, 'pad.general': {'text': 'begin middle'}, 'sitting': paper({'a': 1}, {'a': 1}), 'chats': [chat(1, 'first', 'there'), chat(2, 'gone'), chat(3, 'old')], 'answers': {'test': {'n': 5}}})
            await nap(p, 500); old = await p.evaluate(copies); await bare(); await p.evaluate('v => { localStorage.clear(); Object.assign(localStorage, v); }', before)
            await hold(); await p.add_init_script("const now = Date.now(); Date.now = () => now - 86400000"); await p.goto(BASE); await stand_in.until(p, READY, 13000)
            await p.evaluate(write, {'learned': {one: 1}, 'pad.general': {'text': 'middle end'}, 'sitting': paper({'b': 2}, {'b': 2}), 'chats': [chat(1, 'first', 'here'), chat(4, 'new')], 'chats-gone': [2], 'answers': {'test': {'n': 3}}})
            await p.evaluate(write, {'learned': {one: 1, 'fourth': 4}}); await bare(); await other.evaluate('window.hold = false'); await nap(p, 400)
            test(await p.evaluate(copies) == old, 'a visit without the old progress replaces its only copy', name)
            await go(p, ''); await nap(p, 500)
            read = lambda k: p.evaluate(SAVED, k)
            test(json.loads(await read('learned')) == {'third': 3, 'fourth': 4}, 'a change in one visit undoes an untick in the other', name)
            test(json.loads(await read('pad.general'))['text'] == 'begin middle end', 'a note loses one of two edits or repeats the words both started with', name)
            test(json.loads(await read('answers'))['test']['n'] == 5, 'the smaller count of attempts wins', name)
            test(json.loads(await read('sitting')) == paper({'a': 1, 'b': 2}, {'a': 1, 'b': 2}), 'another answer, photo or mark on the same paper disappears', name)
            chats = {t['id']: [m['n'] for m in t['items']] for t in json.loads(await read('chats'))}
            test(set(chats) == {1, 3, 4} and sorted(chats[1]) == ['first', 'here', 'there'], 'a chat or message disappears or a deleted chat comes back', name)
            newer = {x['key']: x for x in await p.evaluate(copies)}
            test(newer['learned']['at'] > next(x['at'] for x in old if x['key'] == 'learned') and newer['learned']['raw'] == await read('learned'), 'the clock going back leaves the copy older than the progress', name)
            await c.close()

        async def first_look(name, engine):
            """Opening a page is no change: everything is in its place from the first frame."""
            c = await engine.new_context(service_workers='block', viewport={'width': 1280, 'height': 800}); c.set_default_timeout(7000); await stand_in.ai(c); p = await c.new_page(); await go(p, ''); data = "import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js')"
            await p.evaluate(f"{data}.then(d => d.setLearned(d.ordered[1].id, true))"); await nap(p, 500)
            await c.add_init_script("(() => { const wide = window.wide = new Set(); (function look() { for (const b of document.querySelectorAll('#main .btn')) { const w = Math.round(b.getBoundingClientRect().width); if (w) wide.add(b.textContent + ' ' + w); } if (performance.now() < 1500) requestAnimationFrame(look); })(); })()")
            await p.reload(); await p.wait_for_selector('#main .btn'); await nap(p, 900); seen = await p.evaluate("[...window.wide]"); test(len(seen) == await p.locator('#main .btn:visible').count(), 'a button grows or changes while the page opens', f'{name}: {seen[:4]}'); await c.close()

        async def marks(name, engine):
            c = await context(engine, name); p = await c.new_page(); await go(p, ''); wrong = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.questions.filter(q => d.earned(1, q.marks || 1) !== (q.marks || 1) || d.earned(0.5, q.marks || 1) > (q.marks || 1)).map(q => q.id))"); test(not wrong, 'a full answer does not get exactly its marks', f'{name}: {wrong[:5]}')
            if 'questions' in tabs:
                await go(p, 'practice'); box = p.locator('.stage textarea')
                if not await box.count(): t = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.questions.find(q => q.type === 'short')?.topic || '')"); await go(p, 'learn/' + t) if t else None; box = p.locator('main textarea')
                if await box.count(): long = '\n'.join(f'Line {i}' for i in range(40)); await box.first.fill(long); await p.evaluate("dispatchEvent(new Event('beforeprint'))"); test(await p.evaluate("document.querySelector('.written')?.textContent.endsWith('Line 39')"), 'a long answer is cut off on paper', name); await p.evaluate("dispatchEvent(new Event('afterprint'))")
            await c.close()
        jobs = []
        if COURSE: jobs.append(marks('chromium', engines[0][1]))
        for name, e in [] if COURSE else engines:
            jobs.append(marks(name, e)); jobs.append(noting(name, e))
            jobs += [moving(name, e), damaged(name, e), focused(name, e), changing(name, e), filtering(name, e), twice(name, e), two_tabs(name, e), slow_start(name, e), bad_line(name, e), offline(name, e), closing(name, e), ended(name, e), slides(name, e), all_notes(name, e), moved(name, e), brought(name, e), owed(name, e), first_look(name, e), full_up(name, e), same_place(name, e)] + ([practice(name, e), ticking(name, e)] if 'questions' in tabs else []) + [paper(name, e, r) for r in papers[:2]] + [together(name, e, r) for r in papers[:1]] + ([helper(name, e)] if has_ai else [])
        jobs.append(sides('chromium', engines[0][1])); part = -(-len(topics) // 4); jobs += [answers('chromium', engines[0][1], topics[i:i + part]) for i in range(0, len(topics), part)]
        gate = asyncio.Semaphore(6)
        async def run(j):
            async with gate: return await j
        for r in await asyncio.gather(*map(run, jobs), return_exceptions=True):
            if isinstance(r, Exception): test(False, 'the check itself stopped: ' + str(r)[:300].replace('\n', ' '), '')
        for _, e in engines: await e.close()
        for what, places in bad.items(): print(f'  {what}\n      {"; ".join(places[:4])}' + (f' and {len(places) - 4} more' if len(places) > 4 else ''))
        for n in sorted(notes): print('Note:', n)
        print(f'{good} of {good + sum(map(len, bad.values()))} checks of everyday use passed.'); sys.exit(bool(bad))
asyncio.run(main())
