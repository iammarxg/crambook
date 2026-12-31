"""Used by the checks. Pretends that the AI is on and answers for it, so everything the AI adds to the site is checked too,
without a key and without spending anything. A site whose settings say "ai": "off" stays without AI."""
import json, sys, time

if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')          # a Windows terminal in another code page can't print an Arabic name

TEXT = ['The short answer: ', '**it depends** on the numbers.\n\n', '- First, read the question\n- Then, write the formula']
QUESTIONS = {'questions': [{'type': 'tf', 'q': 'This question comes from the stand-in.', 'answer': True, 'why': 'The checks wrote it.'}, {'type': 'mcq', 'q': 'Which one is right?', 'options': ['The first', 'The second', 'The third'], 'answer': 1, 'why': 'It is the second.'},
    # the rest has what a real AI sometimes sends: HTML in a text, `marks` around a word
    {'type': 'fill', 'q': 'Fill in the `tag`.', 'text': 'Text in <b> is [[`bold`|strong]] <img src=x onerror="window.taken=1"> here.', 'why': 'b is for bold.'},
    {'type': 'match', 'q': 'Match them.', 'rows': [['1', '`one`'], ['2', 'two']], 'choices': ['`one`', 'two', 'three'], 'why': 'They are numbers.'},
    {'type': 'calc', 'q': 'Add 2 and 3.', 'parts': [{'label': 'Sum', 'expr': '2+3', 'answer': 5, 'unit': '', 'pre': ''}], 'why': ''},
    {'type': 'short', 'q': 'Say why.', 'model': 'Because it **is** so.', 'points': ['The reason'], 'marks': 2}]}
GRADE = {'score': 1, 'got': ['The main idea'], 'missing': ['An example'], 'tip': 'Add one example.'}
KEY = 'stand-in-key-0000000000'
OPEN = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}

async def until(p, what, timeout=9000):
    """Waits until the expression is true. Unlike wait_for_function, it also works on pages with a strict security policy."""
    end = time.monotonic() + timeout / 1000
    async def now_true():
        try: return await p.evaluate(f'!!({what})')
        except Exception as e:
            if 'context was destroyed' in str(e) or 'navigat' in str(e): return False          # the page is just being loaded again
            raise
    while not await now_true():
        if time.monotonic() > end:
            now = await p.evaluate("`${location.hash || '#'}, ${document.readyState}, ${document.querySelector('#main')?.childElementCount ?? 'no'} things on the page, AI ${document.documentElement.dataset.ai || 'not answered yet'}`")
            raise TimeoutError(f'Waited too long for: {what} (the page is at {now})')
        await p.wait_for_timeout(25)

async def ai(context):
    """Call this before the first page of a browser context is opened."""
    async def site(route):
        name = route.request.url.split('?')[0].rstrip('/').split('/api/')[-1]
        if name == 'config':
            try: real = await (await route.fetch(timeout=4000)).json()
            except Exception: real = {}
            await route.fulfill(json={'ai': True, 'vision': True, 'rooms': bool(real.get('ai') and real.get('rooms')), 'problem': ''})
        elif name == 'chat': await route.fulfill(headers={'content-type': 'text/event-stream'}, body=''.join(f'data: {json.dumps({"t": t})}\n\n' for t in TEXT))
        elif name == 'quiz': await route.fulfill(json=QUESTIONS)
        elif name == 'grade': await route.fulfill(json=GRADE)
        else: await route.continue_()
    async def provider(route):                                                     # "ai": "own" talks to the provider itself
        if route.request.method == 'OPTIONS': return await route.fulfill(status=204, headers=OPEN)
        body = json.loads(route.request.post_data or '{}'); claude = route.request.url.endswith('/messages')
        if body.get('stream'):
            events = [{'delta': {'type': 'text_delta', 'text': t}} if claude else {'choices': [{'delta': {'content': t}}]} for t in TEXT]
            return await route.fulfill(headers={**OPEN, 'content-type': 'text/event-stream'}, body=''.join(f'data: {json.dumps(e)}\n\n' for e in events) + ('data: {"type":"message_stop"}\n\n' if claude else 'data: [DONE]\n\n'))
        answer = json.dumps(GRADE if 'You mark answers' in json.dumps(body) else QUESTIONS)
        await route.fulfill(headers=OPEN, json={'content': [{'type': 'text', 'text': answer}]} if claude else {'choices': [{'message': {'content': answer}}]})
    await context.route('**/api/**', site)
    await context.route('**/chat/completions', provider); await context.route('**/v1/messages', provider)

async def put_in_key(p):
    """With the AI panel open: fills in the form that asks a student for their own key, if it is there."""
    if await p.locator('.key-form').count(): await p.fill('.key-in', KEY); await p.click('.key-form button[type=submit]'); await p.wait_for_timeout(400)
