"""Finds ugly and unneeded scroll bars. Opens every page and pop-up in a real browser with scroll bars switched on
(test browsers hide them, so pictures from those never show the problem).

    npm run dev                                         # in the site folder, in another terminal
    python check_scroll.py [http://127.0.0.1:8787/] [folder for pictures]

Reports:
  system bar  the browser's own bar, thick and with arrow buttons on Windows, instead of the site's thin one
  unneeded    something scrolls by only a few pixels, so it should just be made to fit
  side list   the topic list shows a bar (it fades at the edges instead)
  sideways    the whole page scrolls sideways
Exits with 1 when something is found.
"""
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright
import stand_in
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8787/').rstrip('/') + '/'
SHOTS = Path(sys.argv[2]) if len(sys.argv) > 2 else None
FIND = r"""() => {
  const out = [], root = document.documentElement, name = e => e.tagName.toLowerCase() + [...e.classList].map(c => '.' + c).join('');
  if (root.scrollWidth > root.clientWidth + 1) out.push(['sideways', 'the page', root.scrollWidth - root.clientWidth + 'px too wide']);
  for (const e of [root, ...document.querySelectorAll('body *')]) {
    if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    const c = getComputedStyle(e), page = e === root, can = v => page || v === 'auto' || v === 'scroll';
    const down = can(c.overflowY) ? e.scrollHeight - e.clientHeight : 0, across = !page && can(c.overflowX) ? e.scrollWidth - e.clientWidth : 0;
    if (down <= 0 && across <= 0 && c.overflowY !== 'scroll' && c.overflowX !== 'scroll') continue;
    out.push(['scrolls', name(e), '']);
    const list = c.scrollbarWidth === 'none' && e.matches('.side, .toc') || e.matches('.ai-log');            // as long as its topics or its talk, in a window of any height: a few pixels are fine
    if (!page && !list && Math.max(down, across) > 0 && Math.max(down, across) < 14) out.push(['unneeded', name(e), `scrolls by only ${Math.max(down, across)}px` + (e.matches('.code pre') ? `. The longest line of code is too long by ${Math.ceil(across / parseFloat(c.fontSize) / .6)} or so characters: break it, or put its comment on the line above. Don't leave code out for this` : '')]);
    if (c.scrollbarWidth === 'none') continue;
    const bar = getComputedStyle(e, '::-webkit-scrollbar'), own = c.scrollbarWidth === 'auto' && c.scrollbarColor === 'auto' && parseFloat(bar.width) <= 12 && parseFloat(bar.height) <= 12;
    if (!own) out.push(['system bar', name(e), `scrollbar-width: ${c.scrollbarWidth}`]);
    if (e.matches('.side, .toc')) out.push(['side list', name(e), 'shows a bar']);
  }
  return out; }"""

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(ignore_default_args=['--hide-scrollbars']); bad, areas, count = {}, set(), 0
        async def visit(width, height, routes, dark):
            nonlocal count
            c = await browser.new_context(service_workers='block', viewport={'width': width, 'height': height}, color_scheme='dark' if dark else 'light', reduced_motion='reduce'); c.set_default_timeout(5000); await stand_in.ai(c); p = await c.new_page()
            async def look(where):
                nonlocal count; count += 1; await p.wait_for_timeout(120)
                for kind, el, why in await p.evaluate(FIND):
                    if kind == 'scrolls': areas.add(el)
                    else: bad.setdefault((kind, el), (why, f'{where} at {width}x{height}'))
                if SHOTS and not where.startswith('learn/'): SHOTS.mkdir(parents=True, exist_ok=True); await p.screenshot(path=SHOTS / f"{width}-{where.replace('/', '-').replace(' ', '-') or 'home'}.png")
            for r in routes:
                await p.goto(BASE + '#/' + r); await stand_in.until(p, "document.querySelector('#main')?.childElementCount > 0 && document.documentElement.dataset.ai"); await look(r)
                if r.startswith('learn/'):
                    # answers, "more questions" and other parts that start closed
                    if await p.evaluate("[...document.querySelectorAll('.topic .dis-btn[aria-expanded=false], .topic > section > .btn.ghost')].filter(b => b.getClientRects().length && !b.closest('.toc-mobile')).map(b => b.click()).length"): await look(r + ' opened')
                    continue
                # every dropdown on the page, then the search box, the AI panel and the topic list on a phone
                boxes = p.locator('[aria-haspopup]:visible')
                for i in range(await boxes.count()):
                    try: await boxes.nth(i).click(timeout=1200)
                    except Exception: continue
                    await look(f'{r} dropdown {i + 1}'); await p.keyboard.press('Escape')
                if r == '':
                    await p.keyboard.press('Control+k')
                    if await p.locator('.finder').count(): await p.keyboard.type('e'); await look('search'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
                if r == 'learn' and await p.locator('.ask-btn:visible').count():
                    await p.locator('.ask-btn').click(); await p.wait_for_timeout(300)
                    if await p.locator('.key-form').count(): await look('AI key form'); await stand_in.put_in_key(p)
                    if await p.locator('.ai textarea:visible:enabled').count(): await p.locator('.ai textarea').fill('one line'); await look('AI panel'); await p.locator('.ai textarea').fill('many\n' * 12); await look('AI panel, long question')
                    await p.keyboard.press('Escape')
                if r == 'learn' and await p.locator('.toc-mobile > .dis-btn:visible').count(): await p.locator('.toc-mobile > .dis-btn').click(); await look('phone topic list')
            await c.close()
        c = await browser.new_page(service_workers='block'); await c.goto(BASE); await stand_in.until(c, "document.querySelector('#main')?.childElementCount > 0")
        real = await c.evaluate("(async () => { const { originals = [] } = await import(new URL('app/data.js', document.baseURI).href); return originals.length ? ['papers/originals', 'papers/originals/' + originals[0].id] : []; })()") if await c.evaluate("!!document.querySelector('script[src*=\"app/\"]')") else []           # the desk
        found = await c.evaluate("[...new Set([...document.querySelectorAll('a[href^=\"#/\"]')].map(a => a.getAttribute('href').slice(2)))]"); await c.close()
        topics = [r for r in found if r.startswith('learn/')]; pages = [r for r in dict.fromkeys(['', 'learn', *found, 'sheet/lists', 'sheet/comparisons', *real]) if not r.startswith('learn/')]
        half = len(topics) // 2 + 1
        await asyncio.gather(visit(1280, 700, pages, True), visit(390, 700, pages, False), visit(1280, 700, topics[:half], False), visit(1280, 700, topics[half:], True), visit(390, 700, topics[:half], True), visit(390, 700, topics[half:], False))
        await browser.close()
        print(f'Looked at {count} screens. Places that scroll: {", ".join(sorted(areas)) or "none"}')
        for (kind, el), (why, where) in sorted(bad.items()): print(f'  {kind:11} {el}: {why} ({where})')
        print('No ugly or unneeded scroll bars.' if not bad else f'{len(bad)} to fix.'); sys.exit(bool(bad))
asyncio.run(main())
