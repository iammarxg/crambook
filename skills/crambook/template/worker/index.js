// The API behind the study site. Static files in public/ are served by Cloudflare without running this.
//   GET  /api/config   is the AI on, and can it read photos
//   POST /api/chat     a question → the answer, streamed
//   POST /api/quiz     practice questions as JSON
//   POST /api/grade    marks a written answer
//   POST /api/room     shares a chat → { code };  GET /api/room/CODE joins it (WebSocket)
import { provider, streamAnswer, askJSON, AIError } from './ai.js';
import { chatOptions, quizOptions, cleanQuestion, gradeOptions, cleanGrade } from './chat.js';
import { browser, spend, use, limitText } from './limits.js';
export { Limiter } from './limits.js';
export { Room } from './room.js';

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const tooMany = r => json(429, { error: limitText(r) }, { 'retry-after': String(r.wait) });

async function chat(env, body, ctx) {
  const options = chatOptions(env, body);
  if (!options) return json(400, { error: 'Ask a question first.' });
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder(), stop = new AbortController();
  const send = data => writer.write(enc.encode(`data: ${JSON.stringify(data)}\n\n`)).catch(() => stop.abort());
  ctx.waitUntil((async () => {
    try { const all = await streamAnswer(env, options, t => send({ t }), stop.signal); if (!all) await send({ error: 'No answer came back. Try again.' }); }
    catch (e) { if (!stop.signal.aborted) await send({ error: e instanceof AIError ? e.message : 'The answer was cut off. Try again.' }); }
    await writer.close().catch(() => {});
  })());
  return new Response(readable, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}

async function quiz(env, body) {
  const { count, options } = quizOptions(body);
  let questions = [];
  for (let i = 0; i < 2 && !questions.length; i++) {
    const data = await askJSON(env, options);
    if (data?.offTopic) return json(400, { error: 'That topic is not part of this course. Pick one from the list.' });
    questions = (Array.isArray(data?.questions) ? data.questions : []).map(cleanQuestion).filter(Boolean).slice(0, count);
  }
  return questions.length ? json(200, { questions }) : json(502, { error: 'The questions did not come out right. Try again.' });
}

async function grade(env, body) {
  const job = gradeOptions(env, body);
  if (!job) return json(400, { error: 'Write an answer first.' });
  const result = cleanGrade(await askJSON(env, job.options), job.marks);
  return result ? json(200, result) : json(502, { error: 'The marking did not come out right. Try again.' });
}

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';     // no look-alikes: 0/O, 1/I/L
const WRONG = [{ name: 'codes', max: 10, ms: 600e3 }, { name: 'codes', max: 40, ms: 86400e3 }];
async function room(request, env, who, code) {
  const stub = c => env.ROOM.get(env.ROOM.idFromName(c));
  if (!code) {
    if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
    const limited = await use(env, 'share:' + who.id, [{ name: 'shares', max: 20, ms: 3600e3 }]);
    if (!limited.ok) return tooMany(limited);
    const body = await request.text();
    if (body.length > 900_000) return json(413, { error: 'This chat is too long to share. Start a new one.' });
    for (let i = 0; i < 5; i++) {
      const fresh = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join('');
      const made = await (await stub(fresh).fetch('https://room/create', { method: 'POST', body, headers: { 'x-who': who.id, 'x-by': who.by } })).json();
      if (made.ok) return json(200, { code: fresh });
    }
    return json(503, { error: 'Could not make a code. Try again.' });
  }
  if (!/^[A-Z2-9]{5}$/.test(code)) return json(404, { error: 'That code does not look right.' });
  const guesses = await use(env, 'wrong:' + who.ip, WRONG, 'check');
  if (!guesses.ok) return tooMany(guesses);
  if (!(await (await stub(code).fetch('https://room/exists')).json()).ok) { await use(env, 'wrong:' + who.ip, WRONG, 'add'); return json(404, { error: 'No chat has that code. It may have ended.' }); }
  if (request.headers.get('upgrade') !== 'websocket') return json(200, { ok: true });
  return stub(code).fetch('https://room/join', { headers: { upgrade: 'websocket', 'x-person': JSON.stringify({ id: who.id, by: who.by, ip: who.ip }) } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), [, api, route, code] = url.pathname.split('/');
    if (api !== 'api') return env.ASSETS.fetch(request);
    const p = provider(env);
    if (route === 'config') return json(200, { ai: !p.problem, vision: !!p.vision, problem: p.problem || '' });
    // Only this site's own pages may use the API.
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).host !== url.host) return json(403, { error: 'This only works from the study site.' });
    if (p.problem) return json(503, { error: p.problem });
    const who = await browser(request, env);
    let res;
    try {
      if (route === 'room') res = await room(request, env, who, code);
      else if (request.method !== 'POST') res = json(405, { error: 'Use POST.' });
      else {
        const run = { chat, quiz, grade }[route];
        if (!run) return json(404, { error: 'Not found.' });
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') return json(400, { error: 'The request could not be read. Photos may be too large.' });
        const limited = await spend(env, who);
        res = limited ? tooMany(limited) : await run(env, body, ctx);
      }
    } catch (e) {
      if (!(e instanceof AIError)) console.log('error', route, e?.stack || e);
      res = json(e instanceof AIError ? e.status : 500, { error: e instanceof AIError ? e.message : 'Something broke on the server. Try again.' });
    }
    if (res.status === 101) return res;
    res = new Response(res.body, res);
    res.headers.append('set-cookie', who.cookie);
    return res;
  }
};
