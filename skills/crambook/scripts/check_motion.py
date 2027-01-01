"""Finds controls that jump instead of moving. Uses each one in a real browser and records every frame.

    pip install playwright && playwright install chromium
    npm run dev                                         # in the site folder, in another terminal
    python check_motion.py [http://127.0.0.1:8787/]

Kinds of check:
  glide   something that stays on screen moves or resizes: there must be steps between the start and the end
  enter   something new fades or grows in
  leave   something that goes away can be seen going
  light   the one light of a list glides to another row
  stay    it does not move at all, although something beside it changes
  same    the element is still the same one afterwards (a rebuilt element can never animate from its old state)
A movement needs three steps between its start and its end. A slow computer, such as those of GitHub, draws only two or three pictures in that time: then it needs one in each of them. A jump has none, on any computer.
Controls that this course does not have are listed as not checked, and so is the AI when it is off. Exits with 1 when something jumps.
"""
import asyncio, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/').rstrip('/') + '/'
REC = r"""
window.__rec = (selectors, ms) => {
  const first = {}, frames = [], t0 = performance.now();
  const find = s => { const all = [...document.querySelectorAll(s)]; return all.find(e => e.getClientRects().length) || all[0]; };
  const look = s => { const e = find(s); if (!e || !e.isConnected) return null; if (!first[s]) first[s] = e;
    const r = e.getBoundingClientRect(); let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); o *= c.visibility === 'hidden' && n === e ? 0 : Number(c.opacity); }
    const c = getComputedStyle(e), m = new DOMMatrix(c.transform); return { x: r.x, y: r.y, w: r.width, h: r.height, o: r.width && r.height ? o : 0, turn: Math.round(Math.atan2(m.b, m.a) * 57.3), color: c.color + c.backgroundColor, same: e === first[s], light: new DOMMatrix(getComputedStyle(e, '::after').transform).f }; };
  const sample = () => { const t = performance.now(); frames.push(Object.fromEntries(selectors.map(s => { const it = look(s); if (it) it.t = t; return [s, it]; }).concat([['t', t]]))); };
  if (ms) window.__sample = sample;
  return new Promise(done => { const step = () => { sample(); window.__vt ||= document.getAnimations().some(a => a.effect?.pseudoElement?.startsWith('::view-transition')); performance.now() - t0 < ms ? requestAnimationFrame(step) : done(frames); }; step(); });
};"""

def between(values, least):
    """How many frames were clearly between the first and the last value, or a little beyond the end: a switch goes too far and comes back. None when nothing changed."""
    a, b = values[0], values[-1]; way = abs(b - a)
    if way < least: return None
    # A switch can go too far and come back, but we must see it on its way there.
    if not any(min(a, b) + way * .04 < v < max(a, b) - way * .04 for v in values): return 0
    return len({round(v, 1) for v in values if min(a, b) - way * .3 < v < max(a, b) + way * .3 and abs(v - a) > way * .04 and abs(v - b) > way * .04})

def needed(most, times, values):
    """How many steps there must be: all that could be seen in the 100 ms after it began (the shortest movement takes 130), and at least one."""
    start = next((times[i - 1] for i in range(1, len(values)) if values[i] != values[0]), times[0])
    if times[-1] < start + 100: return most
    drawn = [t for t in times if start < t <= start + 100]
    return max(1, min(most, len(drawn) - 1))

def judge(kind, frames, sel, before):
    seen = [f[sel] for f in frames]; got = [s for s in seen if s]
    if not got: return False, 'was never on screen'
    if kind == 'same': return got[-1]['same'], 'was rebuilt'
    times = [s['t'] for s in got]
    if kind == 'light': way = [s['light'] for s in got]; n = between(way, 8); return bool(n) and n >= needed(3, times, way), 'did not follow the pointer' if n is None else f'jumped ({n} steps)'
    if kind == 'stay': far = max(abs(got[-1][k] - (before.get(sel) or got[0])[k]) for k in 'xyw'); return far <= 2, f'was pushed or resized by {far:.0f} px'
    if kind in ('color', 'turn'):
        if kind == 'turn': way = [s['turn'] for s in got]; n = between(way, 1) or 0; return n >= needed(2, times, way), f'{n} steps'
        n = len({s['color'] for s in got}) - 2; return n >= 1, f'{max(n, 0)} steps'
    if kind == 'glide':
        got = [s for s in got if s['w'] or s['h']]; start = before.get(sel)   # while it is display: none it has no place
        if not got: return False, 'was never on screen'
        if not start or not (start['w'] or start['h']): start = got[0]
        ways = [[start[k]] + [s[k] for s in got] for k in 'xywh']; times = [got[0]['t'] - 1] + [s['t'] for s in got]; best = [(between(way, 4), needed(3, times, way)) for way in ways]; best = [b for b in best if b[0] is not None]
        return any(n >= need for n, need in best), 'did not move at all' if not best else f'jumped ({max(best)[0]} steps)'
    if kind == 'enter':
        faint = len({round(s['o'], 2) for s in got if .02 < s['o'] < .98}); need = needed(3, [f['t'] for f in frames], [(s['o'], s['h']) if s else None for s in seen])
        n = faint + (between([s['h'] for s in got], 4) or 0); return n >= need and got[-1]['o'] > .9, 'popped in'
    if kind == 'leave':
        n = len({round(s['o'], 2) for s in got if .02 < s['o'] < .98}); need = needed(2, [f['t'] for f in frames], [s and s['o'] for s in seen]); return n >= need and (not seen[-1] or seen[-1]['o'] < .05), 'vanished at once' if n < need else 'is still there'

async def main():
    from playwright.async_api import async_playwright
    import stand_in
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(); results, skipped = [], []
        async def group(run, width=1280, b=None):
            c = await (b or browser).new_context(service_workers='block', viewport={'width': width, 'height': 860}, has_touch=width < 700); c.set_default_timeout(6000); await stand_in.ai(c)
            p = await c.new_page(); await p.add_init_script(REC); p.on('pageerror', lambda e: results.append((False, 'page error', str(e)[:150])))
            async def open_(hash_): await p.goto(BASE + '#/' + hash_); await stand_in.until(p, "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai"); await p.wait_for_timeout(450)
            async def check(name, action, *watch, ms=520):
                """watch: (kind, selector). action: a selector to click, or a function."""
                if isinstance(action, str) and not await p.locator(action).filter(visible=True).count(): skipped.append(name); return
                sels = [s for _, s in watch]
                try:
                    before = (await p.evaluate('s => __rec(s, 0)', sels))[0]; rec = asyncio.create_task(p.evaluate('([s, ms]) => __rec(s, ms)', [sels, ms])); await asyncio.sleep(.05)
                    # clicked in the page, so the time Playwright takes is not measured
                    # Some selectors, such as .option.correct, only match after the click. Catch their starting colour too.
                    if isinstance(action, str): await p.evaluate("s => { const all = [...document.querySelectorAll(s)]; (all.find(e => e.getClientRects().length) || all[0]).click(); __sample(); }", action)
                    else: await action()
                    frames = await rec
                    for kind, sel in watch: ok, why = judge(kind, frames, sel, before); results.append((ok, f'{name}: {kind} {sel}', '' if ok else why))
                except Exception as e: results.append((False, name, 'could not run: ' + str(e).split('\n')[0][:140]))
                await p.wait_for_timeout(120)
            try: await run(p, open_, check)
            except Exception as e: results.append((False, run.__name__, 'stopped: ' + str(e).split('\n')[0][:140]))
            await c.close()

        async def over(p, check, name, box, rows):
            """The pointer goes from the first row that can be seen to the last one, and the one light of the list has to glide along."""
            at = await p.evaluate("""([box, rows]) => { const b = [...document.querySelectorAll(box)].find(e => e.getClientRects().length); if (!b) return []; b.scrollIntoView({ block: 'nearest' });
                return [...b.querySelectorAll(rows)].map(e => { const r = e.getBoundingClientRect(); return [e, r.left + r.width / 2, r.top + r.height / 2]; }).filter(([e, x, y]) => e.contains(document.elementFromPoint(x, y))).map(([, x, y]) => [x, y]); }""", [box, rows])
            if len(at) < 2: skipped.append(name); return
            await p.mouse.move(*at[0]); await p.wait_for_timeout(350); await check(name, lambda: p.mouse.move(*at[-1]), ('light', box), ('same', box)); await p.mouse.move(2, 2); await p.wait_for_timeout(250)

        async def tabs(p, go, check):
            await go('practice')
            for v in ('drills', 'cards', 'mistakes', 'questions'):
                if await p.locator(f'.segmented [data-value={v}]').count(): await check(f'practice tab to {v}', f'.segmented [data-value={v}]', ('glide', '.segmented .pill'), ('same', '.segmented'), ('enter', '.practice-body > *'))
            await check('next question', '.stage-foot .btn', ('enter', '.stage .q'), ('same', '.dots button'))
            await check('new set', '.setup-go .btn', ('enter', '.stage .q'))
            await check('dropdown opens', '.setup .select-btn', ('enter', '.select.open .menu'), ('turn', '.setup .select .i-chev'))
            await over(p, check, 'pointer goes down a dropdown', '.setup .select.open .menu', '[role=option]')
            await check('tick a box in a dropdown', '.setup .select.open [role=option]:nth-child(3)', ('color', '.setup .select.open [role=option]:nth-child(3) .tick'), ('same', '.setup .select.open .menu'))
            await check('dropdown closes', '.setup .select-btn', ('leave', '.setup .select .menu'), ('turn', '.setup .select .i-chev'))
            await p.evaluate("document.querySelector('.dots button:last-child').click()"); await p.wait_for_timeout(350); await check('see the result', '.stage-foot .btn', ('enter', '.result'))
            await go('practice/drills'); await check('new numbers', '.drill > .btn', ('enter', '.drill .q')); await check('what to calculate first', '.first-btn', ('glide', '.drill .q'), ('enter', '.first-tip')); await check('equations open', '.drill .q-eqs .dis-btn', ('glide', '.q-eqs .dis-body'), ('turn', '.q-eqs .i-chev')); await check('show the steps', '.q-actions .btn.ghost', ('glide', '.drill .q'))
            if await p.locator('.drill > .btn').count(): await p.evaluate("document.querySelector('.drill > .btn').click()"); await p.wait_for_timeout(400)
            await check('fill in the answers', '.drill .fill-btn', ('glide', '.drill .q'), ('enter', '.drill .working'))
            await go('practice/cards')
            if await p.locator('.flash').count(): await p.evaluate("document.querySelector('.flash').click()"); await p.wait_for_timeout(600); await check('next flashcard', '.rate .btn:last-child', ('enter', '.flash'))
            else: skipped.append('flashcards')
        async def pages(p, go, check):
            await go('home')
            TICK = await p.evaluate("document.querySelector('.topics li:has(.marks) .tickbox') ? '.topics li:has(.marks) .tickbox' : '.topics .tickbox'")   # one that counts: a topic without marks doesn't move the bar
            await check('tick a topic', TICK, ('glide', '.progress a > span > span'), ('same', '.topics li'), ('same', '.home-go .btn'), ('same', '.strip-said b'))
            await over(p, check, 'pointer goes down the topics on the home page', '.topics', 'li')
            if await p.locator('.filter').count():
                both = await p.evaluate("""async () => { const { named } = await import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js'), into = named.at(-1).topics, rows = [...document.querySelectorAll('.topics li')], id = li => li.querySelector('a').getAttribute('href').split('/').pop(), stay = r => Object.hasOwn(into, id(r));
                    const pairs = rows.flatMap((r, i) => (!stay(r) && rows.slice(i + 1).find(stay) ? [[r, rows.slice(i + 1).find(stay)]] : [])), [goes, stays] = pairs[0] || []; if (goes) { goes.dataset.is = 'goes'; stays.dataset.is = 'stays'; } return !!goes; }""")
                async def pick(name, which, *watch):                       # the last choice shows the fewest topics, the first one all
                    await p.evaluate("document.querySelector('.filter .select-btn').click()"); await p.wait_for_timeout(300); await check(name, f'.filter [role=option]:{which}-child', ('same', '.filter'), ('stay', '.filter'), ('stay', '.search-btn'), *watch)
                await check('the filter opens', '.filter .select-btn', ('enter', '.filter .menu'), ('turn', '.filter .i-chev')); await check('the filter closes', '.filter .select-btn', ('leave', '.filter .menu'))
                await pick('filter the topics', 'last', ('color', '.filter .select-btn'), ('leave', '.filter .menu'), *([('leave', '[data-is=goes]'), ('glide', '[data-is=stays]'), ('same', '[data-is=stays]')] if both else [])); await pick('all topics again', 'first', *([('enter', '[data-is=goes]'), ('glide', '[data-is=stays]')] if both else []))
                for v, new, old in (('learn', '.prevnext', '.topic'), ('practice', '.practice-body > *', 'main > .segmented'), ('sheet', '.sheet', 'main > h1'), ('papers', '.papers-body section > .tablewrap', 'main > h1')): await go(v); await pick(f'filter on {v}', 'last', ('enter', new), ('same', old)); await pick(f'no filter on {v}', 'first', ('enter', new), ('same', old))
                await go('home')
            else: skipped.append('the filter (the instructor named nothing)')
            await check('home to learn', '.nav a[data-view=learn]', ('glide', '.nav-mark'), ('glide', '.top'), ('enter', '.topic'))
            await check('next topic', '.prevnext .next', ('same', '.side .toc'), ('enter', '.topic'))
            await over(p, check, 'pointer goes down the topic list', '.side .toc', '.toc-ch > .dis-btn, .toc-ch.open li')
            await check('open a chapter', '.side .toc-ch:last-child .dis-btn', ('glide', '.side .toc-ch:last-child .dis-body'), ('turn', '.side .toc-ch:last-child .i-chev'))
            await check('mark as learned', '.learn-btn', ('color', '.learn-btn'), ('stay', '.learn-btn')); await check('tick in the topic list', '.side .toc li:has([aria-current]) .tickbox', ('color', '.side .toc li:has([aria-current]) .tick'), ('same', '.side .toc li:has([aria-current])'))
            await check('learn to papers', '.nav a[data-view=papers]', ('glide', '.nav-mark'), ('enter', '.paper-list, main .empty'))
            await check('back to home', '.nav a[data-view=home]', ('glide', '.top'), ('enter', '.chapter'))
            await p.evaluate('window.__vt = false'); await check('dark mode', '.theme', ('turn', '.theme .i-sun'), ('turn', '.theme .i-moon'), ('leave', '.theme .i-moon')); results.append((await p.evaluate('window.__vt'), 'dark mode: the whole page fades together', 'colours change at different speeds'))
        async def questions(p, go, check):
            await go('home'); ids = await p.evaluate("[...document.querySelectorAll('.topics a')].map(a => a.getAttribute('href').slice(2))")
            for i in ids:                                          # a topic that has choices and more questions to show
                await go(i)
                if await p.locator('.q .option').count() and await p.locator('.topic > section > .btn.ghost:visible').count(): break
            for kind, given in (('fill', 'input.given'), ('match', '.given .select-btn'), ('multi', '.option.correct')):     # the first topic that has one
                await go('home')                                   # so the topic is drawn afresh, also when it is the same one as for the last kind
                for i in ids:
                    await go(i); await p.evaluate("document.querySelector('.topic > section > .btn.ghost')?.click()"); await p.wait_for_timeout(60)
                    if await p.locator(f'.q[data-type={kind}]').count(): break
                await p.wait_for_timeout(300); await p.evaluate("k => { const q = document.querySelector(`.q[data-type=${k}]`); if (q) q.id = 'fill-' + k; }", kind)
                await check(f'fill in the answers, {kind}', f'#fill-{kind} .fill-btn', ('color' if kind == 'multi' else 'enter', f'#fill-{kind} {given}'), ('glide', f'#fill-{kind}'))
            await go(ids[0])
            for i in ids:
                await go(i)
                if await p.locator('.q .option').count() and await p.locator('.topic > section > .btn.ghost:visible').count(): break
            await check('show more questions', '.topic > section > .btn.ghost', ('glide', '.topic > section:has(> .q-list)'))
            await p.evaluate("{ const o = document.querySelector('.q .option'); if (o) o.closest('.q').id = 'motion'; }"); await check('answer a question', '#motion .option', ('glide', '#motion'), ('enter', '#motion .feedback'))
        async def boxes(p, go, check):
            await go('sheet'); await check('cram sheet choice', '.segmented [data-value=must]' if await p.locator('.segmented [data-value=must]').count() else '.segmented [data-value=all]', ('glide', '.sheet-tools .segmented .pill'), ('enter', '.sheet section'))
            eq, cov = '[data-is=Equations]', '[data-is=Cover]'; await p.evaluate("document.querySelectorAll('.switch').forEach(s => s.dataset.is = s.textContent.split(' ')[0])")
            if await p.locator(eq).count(): await check('equations only', eq, ('glide', '[data-is=Equations] .thumb'), ('enter', '.sheet section')); await check('cover equations', cov, ('color', '.sheet li')); await check('uncover equations', cov, ('color', '.sheet li')); await check('all points again', eq, ('glide', '[data-is=Equations] .thumb'), ('enter', '.sheet section'))
            await check('cover the points', cov, ('glide', '[data-is=Cover] .thumb'), ('color', '.sheet li')); await check('show one point', '.sheet li', ('color', '.sheet li')); await check('uncover', cov, ('color', '.sheet li:nth-child(2)'))
            if await p.locator('.segmented [data-value=lists]').count():
                await check('to the list questions', '.segmented [data-value=lists]', ('glide', 'main > .segmented .pill'), ('same', 'main > .segmented'), ('enter', '.sheet')); await p.evaluate("document.querySelector('.switch').dataset.is = 'Cover'"); await check('cover the answers', cov, ('glide', '[data-is=Cover] .thumb'), ('color', '.sheet li'))
                if await p.locator('.segmented [data-value=comparisons]').count(): await check('to the comparisons', '.segmented [data-value=comparisons]', ('glide', 'main > .segmented .pill'), ('same', 'main > .segmented'), ('enter', '.sheet')); await p.evaluate("document.querySelector('.switch').dataset.is = 'Cover'"); await check('cover the comparisons', cov, ('glide', '[data-is=Cover] .thumb'), ('color', '.sheet .cell')); await check('show one cell', '.sheet .cell', ('color', '.sheet .cell'))
                await check('back to the key points', '.segmented [data-value=points]', ('glide', 'main > .segmented .pill'), ('enter', '.sheet'))
            await check('search opens', '.search-btn', ('enter', 'dialog.finder'))
            if await p.locator('.finder li').count() > 2: await check('arrow keys in the search', lambda: p.keyboard.press('ArrowDown'), ('light', '.finder ul')); await over(p, check, 'pointer goes down the results', '.finder ul', 'li'); await check('fewer results in the search', lambda: p.keyboard.type('zzz'), ('glide', '.finder ul')); await p.fill('.finder input', ''); await p.wait_for_timeout(300)          # with words in it, the first Escape only empties the field
            await check('search closes', lambda: p.keyboard.press('Escape'), ('leave', 'dialog.finder'))
            await go('papers'); paper = await p.locator('.paper .btn[href$=timed]').count()
            if paper:
                await p.evaluate("location.hash = document.querySelector('.paper .btn[href$=timed]').getAttribute('href')"); await p.wait_for_timeout(400)
                await check('start the clock', '.btn.big', ('enter', '.exam-bar')); await check('confirm opens', '.exam-bar .btn', ('enter', 'dialog.box')); await check('confirm closes', 'dialog .btn.ghost', ('leave', 'dialog.box'))
                await p.evaluate("document.querySelector('.exam-bar .btn').click()"); await p.wait_for_timeout(350); await check('hand it in', 'dialog .btn:not(.ghost)', ('enter', '.result'))
        async def desk(p, go, check):
            await go('papers')
            if not await p.locator('.segmented [data-value=originals]').count(): skipped.append('the real papers'); return
            await check('papers to real papers', '.segmented [data-value=originals]', ('glide', '.segmented .pill'), ('same', '.segmented'), ('enter', '.paper.real')); await check('open a real paper', '.paper.real .btn', ('enter', '.desk-in')); await p.wait_for_timeout(400)
            await check('another tool', '.desk-tools [data-value=marker]', ('glide', '.desk-tools .segmented .pill'), ('same', '.leaf'), ('stay', '.desk-tools .segmented')); await check('no tool', '.desk-tools [data-value=move]', ('glide', '.desk-tools .segmented .pill'), ('stay', '.steps-btns')); await check('the pen again', '.desk-tools [data-value=pen]', ('glide', '.desk-tools .segmented .pill'))
            await check('answers open', '.answers-btn', ('glide', '.desk-answers'), ('glide', '.leaf'), ('stay', '.desk-tools')); await check('open one answer', '.answer-card .dis-btn', ('glide', '.answer-card .dis-body'), ('turn', '.answer-card .i-chev')); await check('answers close', '.answers-btn', ('glide', '.leaf'), ('stay', '.desk-tools'))
            await check('zoom in', lambda: p.keyboard.press('+'), ('glide', '.leaf'), ('same', '.leaf')); await check('fit the width', lambda: p.keyboard.press('0'), ('glide', '.leaf')); await check('list of pages opens', '.page-btn', ('enter', '.desk .select.open .menu')); await p.keyboard.press('Escape'); await p.wait_for_timeout(250)
        async def desk_phone(p, go, check):
            await go('papers')
            if not await p.locator('.segmented [data-value=originals]').count(): return
            await p.evaluate("document.querySelector('.segmented [data-value=originals]').click()"); await p.wait_for_timeout(350); await p.evaluate("document.querySelector('.paper.real .btn').click()"); await p.wait_for_timeout(500); await p.evaluate("document.querySelector('.desk-tools [data-value=pen]').click()"); await p.wait_for_timeout(300)
            await check('colours open on a phone', '.dot-btn', ('enter', '.desk-opts')); await check('another colour', '.desk-opts .dot:nth-child(2)', ('same', '.desk-opts .dot')); await check('colours close on a phone', '.dot-btn', ('leave', '.desk-opts')); await check('answers open on a phone', '.answers-btn', ('glide', '.desk-answers'))
        async def notes(p, go, check):
            await go('learn'); opens = '[data-notes-toggle]:not(.ai *)'
            if not await p.locator(f'{opens}:visible').count(): skipped.append('the notes (switched off on this site)'); return
            await p.evaluate("for (const b of document.querySelectorAll('[data-notes-toggle]')) if (b.getClientRects().length && !b.closest('.ai')) b.dataset.is = 'notes'"); opens = '[data-is=notes]'
            await check('the notes open', opens, ('glide', '.pad'), *([('glide', '.topic')] if p.viewport_size['width'] > 760 else [('enter', '#scrim')]), *([('glide', '.ask-btn')] if p.viewport_size['width'] > 760 and await p.evaluate("document.documentElement.dataset.ai") == 'on' else []), ('stay', '.top')); await p.wait_for_timeout(300)
            await check('from typing to the pen', '.pad-tools [data-value=pen]', ('glide', '.pad-tools .segmented .pill'), ('same', '.pad-paper'), ('stay', '.pad-tools .segmented'))
            await check('another colour of the pen', '.pad .dot:nth-child(2)', ('same', '.pad-paper'), ('stay', '.pad-tools')); await check('back to typing', '.pad-tools [data-value=type]', ('glide', '.pad-tools .segmented .pill'), ('same', '.pad-paper'))
            await p.fill('.pad textarea', 'One line'); await p.wait_for_timeout(350); await check('all notes as a PDF', '.pad-head [aria-label="All notes as a PDF"]', ('enter', 'dialog.box'), ms=800); await p.wait_for_selector('.confirm a.btn', timeout=15000); await p.wait_for_timeout(300); await check('the box of the PDF closes', '.confirm .btn.ghost', ('leave', 'dialog.box')); await p.wait_for_timeout(250)
            await check('the notes close', '.pad-head [aria-label="Close the notes"]', ('glide', '.pad'), *([('glide', '.topic')] if p.viewport_size['width'] > 760 else []), ('stay', '.top'))
        async def move(p, go, check):
            """The box for the progress on another device."""
            await go('home')
            if not await p.locator('.move .link').count(): skipped.append('the progress on another device'); return
            await check('the box of the progress opens', '.move .link', ('enter', 'dialog.box'), ('same', '.confirm .btn.ghost')); await p.click('dialog .btn.ghost'); await p.wait_for_timeout(300)
            at = "[...document.querySelectorAll('.confirm .btn')].map(b => b.offsetLeft)"; first = await p.evaluate("() => { document.querySelector('.move .link').click(); return " + at + "; }"); await stand_in.until(p, "document.querySelector('.confirm .btn:not(.ghost):not([aria-disabled])')"); then = await p.evaluate(at); results.append((len(first) == 3 and first == then, 'the file is ready: stay .confirm .btn', f'the buttons were pushed aside: {first} {then}')); text = await p.evaluate("""import('./app/data.js').then(d => JSON.stringify({ is: 'progress of Crambook', course: d.course.id, at: Date.now(), saved: { learned: { [d.ordered[0].id]: Date.now() } }, pads: {}, drawn: {}, chats: [] }))""")
            await check('a file with progress is opened', lambda: p.set_input_files('dialog input[type=file]', files=[{'name': 'x.txt', 'mimeType': 'text/plain', 'buffer': text.encode()}]), ('enter', '.confirm h2'), ('same', 'dialog.box'), ms=900); await check('both are put together', 'dialog .btn:not(.ghost)', ('enter', '.confirm h2'), ('glide', '.confirm'), ('same', 'dialog.box'), ms=1400); await check('the box of the progress closes', 'dialog .btn', ('leave', 'dialog.box'))
        async def slides(p, go, check):
            topic = await p.goto(BASE) and await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.ordered.find(t => d.slidesOf?.get(t.id)?.length > 1)?.id)")
            if not topic: skipped.append('the real slides (this course shows none)'); return
            await go('learn/' + topic); wide = p.viewport_size['width'] > 760
            await check('the slides open', '.deck-btn', ('glide', '.deck'), *([('glide', '.topic')] if wide else [('enter', '#scrim')]), ('stay', '.top')); await p.wait_for_timeout(500)
            await check('a slide gets large', '.slide:nth-child(2)', ('glide', '.viewer-page:nth-child(2) .slide-pic'), ('enter', '.viewer-top')); await p.wait_for_timeout(300)
            await check('closer', '.viewer [aria-label="Zoom in"]', ('glide', '.viewer-page:nth-child(2) .slide-pic'), ('stay', '.viewer-foot')); await check('and back', '.viewer .pad-level', ('glide', '.viewer-page:nth-child(2) .slide-pic'))
            await check('the next slide, large', '.viewer [aria-label="Previous slide"]', ('glide', '.viewer-page:nth-child(1)'), ('same', '.viewer-foot'), ms=900)
            await check('the large slide goes back', '.viewer [aria-label="Close"]', ('leave', 'dialog.viewer'), ('glide', '.viewer-page:nth-child(1) .slide-pic')); await p.wait_for_timeout(300)
            if wide and await p.evaluate("document.documentElement.dataset.ai") == 'on' and not await p.locator('.key-form').count():
                await check('from the slides to Ask AI', lambda: p.evaluate("document.querySelector('.ask-btn').click()"), ('glide', '.ai'), ('glide', '.topic'), ('stay', '.top')); await p.wait_for_timeout(400); await p.keyboard.press('Escape'); await p.wait_for_timeout(500); await p.evaluate("document.querySelector('.deck-btn').click()"); await p.wait_for_timeout(600)
            await check('the slides close', '.deck [aria-label="Close the slides"]', ('glide', '.deck'), *([('glide', '.topic')] if wide else []), *([('glide', '.ask-btn')] if wide and await p.evaluate("document.documentElement.dataset.ai") == 'on' else []), ('stay', '.top')); await p.wait_for_timeout(400)
            none = await p.evaluate("import(document.querySelector('script[type=importmap]') ? 'app/data.js' : './app/data.js').then(d => d.ordered.find(t => !d.slidesOf.has(t.id))?.id)")
            if none: await check('the tab goes at a topic without slides', lambda: p.evaluate("t => { location.hash = '#/learn/' + t; }", none), ('glide', '.deck-btn'))
        async def ai(p, go, check):
            await go('learn')
            if await p.evaluate("document.documentElement.dataset.ai") != 'on': skipped.append('the AI (this site has none)'); return
            await check('AI panel opens', '.ask-btn', ('leave', '.ask-btn'), ('glide', '.ai'), ('glide', '.topic'), ('glide', '.search-btn'), ('stay', '.top'))
            if await p.locator('.key-form').count(): await p.fill('.key-in', stand_in.KEY); await check('save the AI key', '.key-form button[type=submit]', ('enter', '.ai-log')); await p.wait_for_timeout(300)
            await check('ask a question', '.suggest', ('enter', '.msg.user')); await p.wait_for_selector('.msg.assistant:not(.typing)', timeout=20000)
            await check('chat menu', '.ai-head .select button', ('enter', '.ai-head .select.open .menu')); await p.evaluate("document.querySelector('.ai-head .select.open > button').click()"); await p.wait_for_timeout(250)
            await check('select text', lambda: p.evaluate("() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.sum')); getSelection().removeAllRanges(); getSelection().addRange(r); }"), ('enter', '.selbar'), ms=700)
            await check('ask about the selection', '.selbar button:last-child', ('enter', '.ai-quote'), ('leave', '.selbar')); await check('remove the selection', '.ai-quote button', ('leave', '.ai-quote'))
            await p.evaluate("document.querySelector('.ai-head > .icon-btn').click()"); await p.wait_for_timeout(350)
            share = p.locator('.ai-head [aria-label="Study together"]:visible')
            if not await share.count(): skipped.append('sharing a chat (needs Cloudflare and a key)')
            else: await share.click(); await p.wait_for_timeout(300); await check('share a chat', '.ai-head .select.open .item', ('enter', '.room'), ms=1200); await p.evaluate("document.querySelector('.ai-head > .icon-btn').click()"); await p.wait_for_timeout(300)
            await check('AI panel closes', '.ai-head > .icon-btn:last-child', ('glide', '.ai'), ('glide', '.topic'), ('stay', '.top'))
            await go('practice'); await check('write with AI', '.switch', ('glide', '.switch .thumb'), ('same', '.setup .field:nth-child(2)'), ('stay', '.setup-go .switch'), ('stay', '.practice-body > div:last-child'))
            await check('AI writes a set', '.setup-go .btn', ('enter', '.practice-body > div:last-child > *')); await p.wait_for_selector('.stage .q', timeout=30000)
        async def phone(p, go, check):
            await go('home'); await check('phone tab bar', '.tabbar a[data-view=learn]', ('glide', '.tabbar .nav-mark'), ('enter', '.topic'))
            await check('phone topic list', '.toc-mobile > .dis-btn', ('glide', '.toc-mobile > .dis-body'), ('turn', '.toc-mobile > .dis-btn .i-chev'))

        groups = [group(tabs), group(pages), group(questions), group(boxes), group(ai), group(phone, 390), group(desk), group(desk_phone, 390), group(notes), group(notes, 390), group(slides), group(slides, 390), group(move), group(move, 390)]
        for i in range(0, len(groups), 3): await asyncio.gather(*groups[i:i + 3])      # three at a time, so frames are not lost
        for name in ('webkit', 'firefox'):                                  # Safari and Firefox close things in their own way
            try: other = await getattr(pw, name).launch()
            except Exception: skipped.append(f'closing in {name} (playwright install {name})'); continue
            async def closing(p, go, check, name=name):
                await go('sheet'); await p.evaluate("document.querySelector('.search-btn').click()"); await p.wait_for_timeout(400); await check(f'{name}: search closes', lambda: p.keyboard.press('Escape'), ('leave', 'dialog.finder'))
                if await p.locator('.sheet-tools .select-btn').count(): await p.click('.sheet-tools .select-btn'); await p.wait_for_timeout(350); await check(f'{name}: dropdown closes with Escape', lambda: p.keyboard.press('Escape'), ('leave', '.sheet-tools .menu'))
            await group(closing, b=other); await other.close()
        await browser.close()
        bad = [r for r in results if not r[0]]
        for _, name, why in bad: print(f'JUMPS  {name}: {why}')
        if skipped: print('Not on this site, so not checked: ' + ', '.join(skipped))
        print(f'{len(results) - len(bad)} of {len(results)} movements are smooth.'); sys.exit(1 if bad else 0)

if __name__ == '__main__': asyncio.run(main())
