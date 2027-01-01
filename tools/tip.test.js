// Giving something back: off until the user says yes, nothing private leaves the computer, and the server takes only what was agreed to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tip } from '../site/worker/index.js';

const skill = path.join(path.dirname(fileURLToPath(import.meta.url)), '../skills/crambook'), script = path.join(skill, 'scripts/share.mjs');
const store = () => { const m = new Map(); return { m, get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) }; };
const good = { title: 'A faster check for tables', text: 'It finds tables that are too wide much earlier. '.repeat(3), files: [{ name: 'scripts/x.py', text: 'print(1)' }], version: 10, licence: 'MIT', agreed: true };
const post = (env, body, ip = '1.1.1.1') => tip(new Request('https://crambook.com/tip', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': ip } }), env);

test('the server keeps a tip and sends it on, and never the address of the network', async () => {
  const sent = [], env = { TIPS: store(), MAIL: { send: async m => void sent.push(m) }, TIP_TO: 'owner@example.com' }, r = await post(env, good); assert.equal(r.status, 200); const { id } = await r.json();
  assert.equal(JSON.parse(env.TIPS.m.get('tip:' + id)).title, good.title); assert.equal(sent[0].to, 'owner@example.com'); assert.match(sent[0].text, /print\(1\)/); assert.doesNotMatch(JSON.stringify([...env.TIPS.m]), /1\.1\.1\.1/);
  env.MAIL.send = async () => { throw new Error('down'); }; assert.equal((await post(env, good)).status, 200);
});
test('only with a yes, under the licence, not empty, not too large, not too often', async () => {
  const env = { TIPS: store() }; for (const [change, status] of [[{ agreed: false }, 400], [{ licence: 'none' }, 400], [{ title: 'x' }, 400], [{ text: 'short' }, 400], [{ text: 'x'.repeat(230_000) }, 413]]) assert.equal((await post(env, { ...good, ...change })).status, status, JSON.stringify(change).slice(0, 40));
  assert.equal((await post(env, '{')).status, 400); assert.equal((await post({}, good)).status, 503); for (let i = 0; i < 6; i++) assert.equal((await post(env, good)).status, 200); assert.equal((await post(env, good)).status, 429); assert.equal((await post(env, good, '2.2.2.2')).status, 200);
});
test('off until the user says yes, and nothing private is sent', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'share-')); t.after(() => rm(dir, { recursive: true, force: true })); const got = [], server = http.createServer(async (q, r) => { let s = ''; for await (const c of q) s += c; got.push(JSON.parse(s)); r.writeHead(200, { 'content-type': 'application/json' }).end('{"id":"n1"}'); }); await new Promise(d => server.listen(0, '127.0.0.1', d)); t.after(() => server.close());
  const run = (...a) => new Promise(done => { const p = spawn(process.execPath, [script, ...a], { env: { ...process.env, CRAMBOOK_HOME: dir, CRAMBOOK_FROM: `http://127.0.0.1:${server.address().port}` } }); let said = ''; p.stdout.on('data', d => { said += d; }); p.stderr.on('data', d => { said += d; }); p.on('close', code => done({ code, said })); });
  const file = path.join(dir, 'tip.md'), write = s => writeFile(file, s), long = 'It says sooner which table is too wide, and was tested on three courses. '.repeat(2);
  await write(`# Faster tables\n\n${long}`); let r = await run('send', file); assert.equal(r.code, 1); assert.match(r.said, /off until the user says yes/); assert.equal(got.length, 0);
  assert.match((await run()).said, /not asked yet/); r = await run('look', file); assert.equal(r.code, 0); assert.match(r.said, /MIT licence/); assert.equal(got.length, 0);
  assert.match((await run('yes')).said, /is on/); r = await run('send', file, path.join(skill, 'scripts/models.mjs')); assert.equal(r.code, 0, r.said); assert.equal(got[0].files[0].name, 'scripts/models.mjs'); assert.equal(got[0].agreed, true); assert.ok(!JSON.stringify(got).includes(os.homedir()));
  for (const secret of ['key sk-' + 'abcdefghijklmnop1234', 'write to someone@university.edu', 'https://me.workers.dev']) { await write(`# Faster tables\n\n${long}${secret}`); r = await run('send', file); assert.equal(r.code, 1, secret); assert.match(r.said, /Not sent/); }
  await write(`# Faster tables\n\n${long}`); r = await run('send', file, path.join(dir, 'tip.md')); assert.match(r.said, /not a file of the skill/); assert.equal(got.length, 1);
  await run('no'); assert.match((await run()).said, /don't ask/); assert.equal((await run('send', file)).code, 1);
});
test('what is shown before sending is all of it, and nothing is cut off in silence', async t => {
  // in a copy of its own: other tests read the real folder at the same time
  const dir = await mkdtemp(path.join(os.tmpdir(), 'share-')), extra = path.join(dir, 'skill/scripts/for-a-test.mjs'), mine = path.join(dir, 'skill/scripts/share.mjs'); t.after(() => rm(dir, { recursive: true, force: true })); await cp(script, mine); await cp(path.join(skill, 'version.json'), path.join(dir, 'skill/version.json'));
  const run = (...a) => new Promise(done => { const p = spawn(process.execPath, [mine, ...a], { env: { ...process.env, CRAMBOOK_HOME: dir, CRAMBOOK_FROM: 'http://127.0.0.1:9' } }); let said = ''; p.stdout.on('data', d => { said += d; }); p.stderr.on('data', d => { said += d; }); p.on('close', code => done({ code, said })); });
  const file = path.join(dir, 'tip.md'), long = 'It says sooner which table is too wide, and was tested on three courses. '; await writeFile(file, `# Faster tables\n\n${long.repeat(2)}`);
  await writeFile(extra, 'const shown = "every line of the file";\n'); assert.match((await run('look', file, extra)).said, /every line of the file/);
  for (const secret of ['// Student ID: 123456789', '// 123456789 is my student id', '// رقم الطالب: 123456789']) { await writeFile(extra, secret); const r = await run('look', file, extra); assert.equal(r.code, 1, secret); assert.match(r.said, /student number/); }
  await writeFile(file, `# Faster tables\n\n${long.repeat(300)}`); assert.match((await run('look', file)).said, /more than 20,000 letters/); await writeFile(file, `# Faster tables\n\n${'فكرة '.repeat(3900)}`); await writeFile(extra, '// ' + 'ف'.repeat(90_000)); assert.match((await run('look', file, extra)).said, /too large/);
  for (const more of [{ text: 'x'.repeat(20_001) }, { title: 'x'.repeat(121) }, { files: Array.from({ length: 21 }, (_, i) => ({ name: `f${i}`, text: 'x' })) }, { files: [{ name: 'f', text: 'ف'.repeat(115_000) }] }]) assert.equal((await post({ TIPS: store() }, { ...good, ...more })).status, 413);
});

test('reading the tips asks for the same recent wrangler as a deploy', async () => {
  const tips = await readFile(new URL('./tips.mjs', import.meta.url), 'utf8');
  assert.ok(tips.includes("['-y', 'wrangler@^4.177.0', 'kv', 'key'"));
});
