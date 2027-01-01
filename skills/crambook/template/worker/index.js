// The API behind the study site, on Cloudflare or behind server.mjs. It only does something when settings.json says "ai": "shared":
// one key for everyone, kept on the server. With "own" the students' browsers talk to the AI provider and their keys never come here.
//   GET  /api/config   is the AI on, can it read photos, can chats be shared
//   POST /api/chat     a question → the answer, streamed
//   POST /api/quiz     practice questions as JSON
//   POST /api/grade    marks a written answer
//   POST /api/room     shares a chat → { code };  GET /api/room/CODE joins it (WebSocket). Only on Cloudflare
import { provider, AIError } from './ai.js';
import * as tasks from './tasks.js';
import { SETTINGS } from './settings.js';
import { browser, spend, use, limitText } from './limits.js';
export { Limiter } from './limits.js';
export { Room } from './room.js';

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const tooMany = r => json(429, { error: limitText(r), wait: r.wait }, { 'retry-after': String(r.wait) });

async function chat(env, body, ctx) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder(), stop = new AbortController();
  const send = data => writer.write(enc.encode(`data: ${JSON.stringify(data)}\n\n`)).catch(() => stop.abort());
  ctx.waitUntil((async () => {
    try { await tasks.chat(env, body, t => send({ t }), stop.signal); }
    catch (e) { if (!stop.signal.aborted) await send({ error: e instanceof AIError ? e.message : 'The answer was cut off. Try again.' }); }
    await writer.close().catch(() => {});
  })());
  return new Response(readable, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}
const quiz = async (env, body) => json(200, await tasks.quiz(env, body));
const grade = async (env, body) => json(200, await tasks.grade(env, body));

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
  if (!/^[A-Z2-9]{5}$/.test(code)) return json(404, { error: 'That code does not look right. It has 5 letters and numbers.' });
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
    if ((env.AI_MODE || SETTINGS.ai) !== 'shared') return json(404, { error: 'This site has no AI on its server.' });
    const p = provider(env);
    if (route === 'config') return json(200, { ai: !p.problem, vision: !!p.vision, rooms: !!env.ROOM, problem: p.problem || '' });
    // Only this site's own pages may use the API.
    let from = ''; try { from = new URL(request.headers.get('origin')).host; } catch { /* none, or "null" from a page in a sandbox */ }
    if (from !== url.host) return json(403, { error: 'This only works from the study site.' });
    if (p.problem) return json(503, { error: p.problem });
    const who = await browser(request, env);
    let res;
    try {
      if (route === 'room') res = !env.ROOM ? json(404, { error: 'Shared chats are not available on this site.' }) : await room(request, env, who, code);
      else if (request.method !== 'POST') res = json(405, { error: 'Use POST.' });
      else {
        const run = { chat, quiz, grade }[route];
        if (!run) return json(404, { error: 'Not found.' });
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') return json(400, { error: 'The request could not be read. Photos may be too large.' });
        if (!tasks.ready[route](env, body)) return json(400, { error: route === 'chat' ? 'Ask a question first.' : 'Write an answer first.' });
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
