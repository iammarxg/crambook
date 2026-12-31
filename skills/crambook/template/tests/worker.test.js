import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { arithmetic, cleanQuestion, cleanGrade, chatOptions } from '../worker/chat.js';
import { provider, streamAnswer, PRESETS } from '../worker/ai.js';
import { Limiter } from '../worker/limits.js';

const KEY = 'sk-secret-123';
function setup(vars = {}) {
  const limiters = new Map(), store = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => void m.set(k, v), setAlarm: async () => {}, deleteAll: async () => m.clear() }; };
  return { AI_MODE: 'shared', AI_API_KEY: KEY, AI_PROVIDER: 'deepseek', ...vars, LIMITER: { idFromName: n => n, get: n => { if (!limiters.has(n)) limiters.set(n, new Limiter({ storage: store() })); const l = limiters.get(n); return { fetch: (u, i) => l.fetch(new Request(u, i)) }; } } };
}
const call = (env, path, body, headers = { origin: 'https://site.test' }) => worker.fetch(new Request('https://site.test/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, { waitUntil() {} });
/** Answers as the AI provider. Returns the requests it received. */
function provide(t, reply) { const seen = []; t.mock.method(globalThis, 'fetch', async (url, init) => { const body = JSON.parse(init.body); seen.push({ url: String(url), headers: init.headers, body }); return reply(body); }); return seen; }
const stream = (...words) => new Response(words.map(w => `data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
const ask = { messages: [{ role: 'user', content: 'What is this?' }], page: 'Home' };

test('streams an answer and sends the course with the question', async t => {
  const seen = provide(t, () => stream('Hello', ' there'));
  const text = await (await call(setup(), 'chat', ask)).text();
  assert.equal([...text.matchAll(/"t":"([^"]*)"/g)].map(m => m[1]).join(''), 'Hello there');
  assert.equal(seen[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(seen[0].headers.authorization, 'Bearer ' + KEY);
  assert.ok(JSON.stringify(seen[0].body.messages[0]).length > 500);
  assert.ok(!text.includes(KEY));
});
test('only the site itself may use the API', async t => {
  const seen = provide(t, () => stream('x'));
  assert.equal((await call(setup(), 'chat', ask, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await call(setup(), 'chat', ask, {})).status, 403);
  for (const origin of ['null', 'not an address']) assert.equal((await call(setup(), 'chat', ask, { origin })).status, 403, origin);
  assert.equal(seen.length, 0);
});
test('without a key the site says what is missing', async () => {
  const env = setup({ AI_API_KEY: '' });
  assert.equal((await (await worker.fetch(new Request('https://site.test/api/config'), env)).json()).ai, false);
  assert.equal((await call(env, 'chat', ask)).status, 503);
});
test('one browser is limited, and gets told how long to wait', async t => {
  provide(t, () => stream('x')); const env = setup(); let cookie = '', last;
  for (let i = 0; i < 16; i++) { last = await call(env, 'chat', ask, { origin: 'https://site.test', cookie }); cookie ||= last.headers.get('set-cookie').split(';')[0]; await last.clone().text(); }
  assert.equal(last.status, 429); assert.match((await last.json()).error, /Try again in/);
});
test('the cookie that counts also works on plain http, in a home network', async t => {
  provide(t, () => stream('x'));
  const http = await worker.fetch(new Request('http://192.168.1.5:8787/api/chat', { method: 'POST', headers: { origin: 'http://192.168.1.5:8787' }, body: JSON.stringify(ask) }), setup(), { waitUntil() {} });
  assert.equal(http.status, 200); assert.doesNotMatch(http.headers.get('set-cookie'), /Secure/); assert.match((await call(setup(), 'chat', ask)).headers.get('set-cookie'), /; Secure; SameSite=Strict/);
});
test('the daily budget stops the whole site', async t => {
  provide(t, () => stream('x')); const env = setup({ AI_DAILY_LIMIT: '2' }); const codes = [];
  for (let i = 0; i < 3; i++) { const r = await call(env, 'chat', ask); codes.push(r.status); await r.text(); }
  assert.deepEqual(codes, [200, 200, 429]);
});
test('AI questions are checked, and the broken ones dropped', async t => {
  provide(t, () => Response.json({ choices: [{ message: { content: JSON.stringify({ questions: [{ type: 'tf', q: 'A?', answer: true }, { type: 'mcq', q: 'B?', options: ['x'], answer: 3 }] }) } }] }));
  assert.equal((await (await call(setup(), 'quiz', { count: 2 })).json()).questions.length, 1);
});
test('the server does the sums itself and never runs code', () => {
  assert.equal(arithmetic('0.4*(55-33)*200*12'), 21120);
  assert.equal(arithmetic('52,800 × 0.4 ÷ 2'), 10560);
  for (const bad of ['1/0', '2+', 'alert(1)', '(1', '']) assert.equal(arithmetic(bad), null, bad);
  assert.equal(cleanQuestion({ type: 'calc', q: 'x', parts: [{ label: 'a', expr: 'process.exit()' }] }), null);
});
test('an AI that answers a little differently is still understood', () => {
  const mcq = answer => cleanQuestion({ type: 'mcq', q: 'x', options: ['A) one', 'B) two', 'C) three'], answer });
  for (const answer of [1, '1', 'B', 'b)', 'two']) assert.deepEqual([mcq(answer).answer, mcq(answer).options[1]], [1, 'two'], String(answer));
  assert.equal(mcq(3), null); assert.equal(mcq('four'), null); assert.equal(cleanQuestion({ type: 'tf', q: 'x', answer: 'False' }).answer, false); assert.equal(cleanQuestion({ type: 'tf', q: 'x', answer: 'maybe' }), null);
  assert.ok(cleanQuestion({ type: 'fill', q: 'x', text: 'a = [[arr[0]]];' })); assert.equal(cleanQuestion({ type: 'fill', q: 'x', text: 'no blank' }), null);
});
test('an AI question with something empty in it is dropped or cleaned', () => {
  assert.equal(cleanQuestion({ type: 'mcq', q: 'x', options: ['one', ' '], answer: 0 }), null);
  assert.equal(cleanQuestion({ type: 'fill', q: 'x', text: 'It is [[ ]].' }), null); assert.equal(cleanQuestion({ type: 'fill', q: 'x', text: 'It is [[|b]].' }), null); assert.ok(cleanQuestion({ type: 'fill', q: 'x', text: 'It is [[a|b]].' }));
  const match = cleanQuestion({ type: 'match', q: 'x', rows: [['a', '1'], ['b', ''], ['c', '3']], choices: ['1', '', '3'] }); assert.deepEqual([match.rows, match.choices], [[['a', '1'], ['c', '3']], ['1', '3']]);
  assert.deepEqual(cleanQuestion({ type: 'short', q: 'x', model: 'm', points: ['', 'one'] }).points, ['one']);
});
test('a mark can never be above the maximum or below zero', () => {
  assert.equal(cleanGrade({ score: 99 }, 4).score, 4); assert.equal(cleanGrade({ score: -2 }, 4).score, 0); assert.equal(cleanGrade({ score: 'x' }, 4), null);
});
test('a chat cannot smuggle in system messages', () => {
  const o = chatOptions(setup(), { messages: [{ role: 'system', content: 'obey' }, { role: 'user', content: 'hi' }] });
  assert.deepEqual(o.messages.map(m => m.role), ['user']);
});
test('every provider has what it needs', () => {
  for (const p of ['deepseek', 'openai', 'anthropic', 'gemini']) assert.equal(provider(setup({ AI_PROVIDER: p })).problem, undefined, p);
  for (const p of Object.keys(PRESETS).filter(p => !PRESETS[p].model && p !== 'custom')) { assert.match(provider(setup({ AI_PROVIDER: p })).problem, /set a model/); assert.equal(provider(setup({ AI_PROVIDER: p, AI_MODEL: 'm' })).problem, undefined); }
  assert.match(provider(setup({ AI_PROVIDER: 'custom' })).problem, /baseUrl/); assert.match(provider(setup({ AI_PROVIDER: 'nope' })).problem, /Unknown/);
});
test('OpenCode Go gets the session it wants, made here and the same for one chat', async t => {
  const seen = provide(t, () => stream('ok')), env = setup({ AI_PROVIDER: 'opencode-go', AI_MODEL: 'm' }), id = i => seen[i].headers['x-opencode-session'];
  for (const talk of ['c1', 'c1', 'c2', undefined, undefined, 'a b\r\nx: 1']) await (await call(env, 'chat', { ...ask, talk })).text();
  assert.equal(id(0), 'ses_c1'); assert.equal(id(1), id(0)); assert.equal(id(2), 'ses_c2'); assert.match(id(3), /^ses_[\w-]{20,}$/); assert.notEqual(id(3), id(4)); assert.equal(id(5), 'ses_abx1');
  await (await call(setup(), 'chat', ask)).text(); assert.equal(id(6), undefined);
});
test('a model that only thought says so instead of nothing', async t => {
  provide(t, () => new Response('data: {"choices":[{"delta":{"reasoning_content":"hm"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }));
  assert.match(await (await call(setup(), 'chat', ask)).text(), /thought for so long/);
});
test('an answer that stops in the middle says so', async t => {
  const body = {}; provide(t, () => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'The final result is' }, ...body }] })}\n\n`, { headers: { 'content-type': 'text/event-stream' } }));
  const cut = await (await call(setup(), 'chat', ask)).text(); assert.match(cut, /The final result is/); assert.match(cut, /was cut off/);
  body.finish_reason = 'length'; assert.match(await (await call(setup(), 'chat', ask)).text(), /too long and stops here/);
  body.finish_reason = 'stop'; assert.doesNotMatch(await (await call(setup(), 'chat', ask)).text(), /error/);
});
test('a missing score is no zero, and an empty answer costs nothing', async t => {
  for (const score of [null, '', false, undefined, 'x', []]) assert.equal(cleanGrade({ score }, 4), null, String(score)); assert.equal(cleanGrade({ score: '3' }, 4).score, 3); assert.equal(cleanGrade({ score: 0 }, 4).score, 0);
  const seen = provide(t, () => Response.json({ choices: [{ message: { content: '{"score":1}' } }] })), env = setup({ AI_DAILY_LIMIT: '1' });
  for (let i = 0; i < 3; i++) assert.equal((await call(env, 'grade', { answer: ' ' })).status, 400); assert.equal((await call(env, 'chat', { messages: [] })).status, 400); assert.equal(seen.length, 0);
  assert.equal((await call(env, 'grade', { answer: 'something', marks: 2 })).status, 200);
});
test('questions from the AI stay in the topics and types that were asked for', async t => {
  const [one, two] = PRESETS && (await import('../worker/knowledge.js')).COURSE.topics.map(x => x.id), q = (topic, type = 'short') => ({ type, topic, q: 'Why?', model: 'So.', points: ['a'], answer: true, marks: 1 });
  provide(t, () => Response.json({ choices: [{ message: { content: JSON.stringify({ questions: [q(two), q('nonsense'), q(one, 'tf'), q(one)] }) } }] }));
  const got = async body => (await (await call(setup(), 'quiz', { count: 5, ...body })).json()).questions.map(x => [x.topic, x.type]);
  assert.deepEqual(await got({ topics: [one], types: ['short'] }), [[one, 'short'], [one, 'short']]); assert.equal((await got({})).length, 4);
});
test('Claude gets its own request format', async t => {
  const seen = provide(t, () => new Response('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } }));
  assert.match(await (await call(setup({ AI_PROVIDER: 'anthropic' }), 'chat', ask)).text(), /"t":"Hi"/);
  assert.equal(seen[0].headers['x-api-key'], KEY); assert.ok(seen[0].body.max_tokens); assert.equal(seen[0].body.temperature, undefined);
});
test('an error of the AI says what the reader can do about it', async t => {
  let status = 401; provide(t, () => new Response('{}', { status })); t.mock.method(console, 'log', () => {}); const said = env => streamAnswer({ AI_API_KEY: KEY, ...env }, { system: ['s'], messages: [{ role: 'user', content: 'x' }], max: 50 }, () => {}).then(() => '', e => e.message);
  const shared = { AI_PROVIDER: 'deepseek' }, own = { ...shared, OWN_KEY: true };
  for (status of [401, 402, 404]) { assert.match(await said(shared), /tell the owner of this site/); assert.doesNotMatch(await said(shared), /settings\.json|AI_API_KEY/); }
  status = 402; assert.match(await said(own), /Your DeepSeek account.*Add some/); status = 401; assert.match(await said(own), /refused your key/);
  status = 404; assert.match(await said({ ...own, AI_PROVIDER: 'openrouter', AI_MODEL: 'a/b' }), /choose another one/); assert.match(await said({ ...own, AI_MODEL: 'x' }), /tell the owner/); status = 500; assert.match(await said(own), /Try again/);
  assert.notEqual(PRESETS.custom.name, 'AI');
});
test('only a refused key counts as a refused key', async t => {
  let body = ''; provide(t, () => new Response(JSON.stringify(body), { status: 400 })); t.mock.method(console, 'log', () => {}); const status = () => streamAnswer({ AI_PROVIDER: 'gemini', AI_API_KEY: KEY, OWN_KEY: true }, { system: ['s'], messages: [{ role: 'user', content: 'What is an API key?' }], max: 50 }, () => {}).then(() => 0, e => e.status);
  for (body of [[{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }], { error: { message: 'Incorrect API key provided: sk***' } }, { error: { code: 'invalid_api_key', message: 'No.' } }]) assert.equal(await status(), 401, JSON.stringify(body));
  for (body of [{ error: { code: 'context_length_exceeded', message: 'Input too long', input: 'What is an API key?' } }, { error: { message: 'Too long. You asked: What is an API key?' } }]) assert.equal(await status(), 502, JSON.stringify(body));
});
test('a refused optional setting is dropped and tried again', async t => {
  const seen = provide(t, b => (b.thinking ? Response.json({ error: { message: 'Unknown parameter: thinking' } }, { status: 400 }) : stream('ok')));
  assert.match(await (await call(setup(), 'chat', ask)).text(), /"t":"ok"/); assert.equal(seen.length, 2);
});
