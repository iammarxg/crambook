// The choices in settings.json, and above all: an API key never gets into anything a visitor can open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), KEY = 'plain-looking-key-4711';
async function site(t, settings, files = {}) {
  const to = await mkdtemp(path.join(tmpdir(), 'study-'));
  t.after(() => rm(to, { recursive: true, force: true }));
  await cp(here, to, { recursive: true, filter: f => !/(^|[\\/])(node_modules|\.wrangler|\.git|dist|\.env|\.dev\.vars)$/.test(path.relative(here, f)) });
  await writeFile(path.join(to, 'settings.json'), JSON.stringify(settings));
  for (const [f, text] of Object.entries(files)) await writeFile(path.join(to, f), text);
  const env = { ...process.env }; delete env.AI_API_KEY;
  const r = spawnSync(process.execPath, ['build.mjs'], { cwd: to, env, encoding: 'utf8' });
  return { to, env, ok: r.status === 0, said: r.stdout + r.stderr, read: f => readFile(path.join(to, f), 'utf8') };
}

test('a shared key is refused where visitors can read everything', async t => {
  for (const host of ['static', 'file']) { const s = await site(t, { host, ai: 'shared', providers: ['deepseek'] }); assert.equal(s.ok, false); assert.match(s.said, /cannot be protected/); }
});
test('a key written in a file stops the build, and is not repeated', async t => {
  const known = await site(t, { host: 'server', ai: 'shared', providers: ['deepseek'] }, { '.env': `AI_API_KEY=${KEY}\n`, 'public/course/note.js': `// ${KEY}` });
  assert.equal(known.ok, false); assert.match(known.said, /note\.js: has an API key in it/); assert.ok(!known.said.includes(KEY));
  const typical = await site(t, { host: 'static', ai: 'off' }, { 'knowledge/note.md': 'sk-' + 'a1b2c3d4'.repeat(4) }); assert.equal(typical.ok, false);
});
test('without AI there is no trace of it, and the course texts stay private', async t => {
  const s = await site(t, { host: 'static', ai: 'off' }); assert.ok(s.ok, s.said);
  assert.match(await s.read('public/index.html'), /<meta name="ai" content="off">/); assert.ok(!existsSync(path.join(s.to, 'public/ai')));
});
test('with their own keys, students’ pages may only talk to the chosen AI', async t => {
  const s = await site(t, { host: 'static', ai: 'own', providers: ['gemini', 'deepseek'] }); assert.ok(s.ok, s.said);
  const policy = (await s.read('public/index.html')).match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/); assert.equal(policy.match(/connect-src ([^;]+)/)[1], 'https://generativelanguage.googleapis.com https://api.deepseek.com');
  assert.ok((await readdir(path.join(s.to, 'public/ai'))).includes('tasks.js'));
});
test('an AI that refuses web pages is not offered to students with their own keys, and every AI needs a model', async t => {
  const closed = await site(t, { host: 'static', ai: 'own', providers: ['opencode-go'], models: { 'opencode-go': 'm' } }); assert.equal(closed.ok, false); assert.match(closed.said, /refuses calls from a web page/);
  for (const models of [{}, { openrouter: '' }, { openrouter: [] }]) { const none = await site(t, { host: 'static', ai: 'own', providers: ['openrouter'], models }); assert.equal(none.ok, false); assert.match(none.said, /needs a model/); }
  const several = await site(t, { host: 'static', ai: 'own', providers: ['openrouter'], models: { openrouter: ['a/b', 'c/d'] } }); assert.ok(several.ok, several.said);
});
test('one file holds everything', async t => {
  const s = await site(t, { host: 'file', ai: 'off' }); assert.ok(s.ok, s.said);
  const [name] = await readdir(path.join(s.to, 'dist')), html = await s.read('dist/' + name);
  assert.match(html, /<script type="importmap">/); assert.doesNotMatch(html.replace(/base64,[\w+/=]+/g, ''), /(src|href)="(?!data:|https?:|#)/);
});
test('the server gives away neither the key nor private files', async t => {
  const s = await site(t, { host: 'server', ai: 'shared', providers: ['deepseek'] }, { '.env': `AI_API_KEY=${KEY}\n` }); assert.ok(s.ok, s.said);
  const port = 20000 + Math.floor(Math.random() * 20000), p = spawn(process.execPath, ['server.mjs'], { cwd: s.to, env: { ...s.env, PORT: String(port), HOST: '127.0.0.1' } });
  const ended = new Promise(done => p.once('exit', done)), base = `http://127.0.0.1:${port}`;
  try {
    await new Promise((done, fail) => { p.stdout.once('data', done); p.once('exit', () => fail(new Error('the server stopped'))); });
    assert.deepEqual(await (await fetch(base + '/api/config')).json(), { ai: true, vision: true, rooms: false, problem: '' });
    for (const f of ['/.env', '/settings.json', '/worker/knowledge.js', '/..%2f.env', '/..%5c.env', '/ai/knowledge.js']) { const r = await fetch(base + f); assert.ok(r.status >= 400, f); assert.ok(!(await r.text()).includes(KEY)); }
    const page = await fetch(base + '/'), code = await fetch(base + '/app/main.js'); assert.equal(page.status, 200); assert.equal(code.status, 200);
    assert.match(page.headers.get('cache-control'), /no-transform/);                                    // so a proxy puts no scripts of its own into the page
    assert.doesNotMatch(code.headers.get('cache-control'), /no-transform/);                             // and may still compress the rest
    assert.equal((await fetch(base + '/api/chat', { method: 'POST', headers: { origin: 'https://evil.test' }, body: '{}' })).status, 403);
  } finally { p.kill(); await ended; }
});
