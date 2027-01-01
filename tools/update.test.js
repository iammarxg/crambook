// scripts/update.mjs against the website that was just built in site/public. Every test updates its own copy of the skill in a temporary folder
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), site = path.join(root, 'site/public'), source = path.join(root, 'skills/crambook');
const live = JSON.parse(await readFile(path.join(site, 'version.json'), 'utf8'));
let box, server, address, broken = {}, asked = [];
before(async () => {
  box = await mkdtemp(path.join(tmpdir(), 'crambook-'));
  server = createServer(async (req, res) => { asked.push(req); const f = req.url.slice(1); if (broken[f] === 404) { res.statusCode = 404; return res.end(); } res.end(broken[f] ?? await readFile(path.join(site, f))); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); address = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.closeAllConnections(); server.close(); await rm(box, { recursive: true, force: true }); });

let n = 0;
// A copy as somebody has it who installed the version before this one: one file is older, one is gone since, one did not exist yet
const old = async () => {
  const dir = path.join(box, `home ${++n}`, 'skills/crambook'), at = f => path.join(dir, f); await cp(source, dir, { recursive: true });
  const own = JSON.parse(await readFile(at('version.json'), 'utf8')), { createHash } = await import('node:crypto'), mark = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
  await writeFile(at('SKILL.md'), 'old steps\n'); await writeFile(at('scripts/gone.py'), 'gone\n'); await rm(at('references/motion.md'));
  own.version = live.version - 1; own.files['SKILL.md'] = mark('old steps\n'); own.files['scripts/gone.py'] = mark('gone\n'); delete own.files['references/motion.md'];
  await writeFile(at('version.json'), JSON.stringify(own)); return at;
};
const run = (script, ...args) => new Promise(done => execFile(process.execPath, [script, ...args], { env: { ...process.env, CRAMBOOK_FROM: address } }, (e, out, err) => done({ code: e ? e.code : 0, text: out + err })));
const same = async at => { for (const f of Object.keys(live.files)) assert.deepEqual(await readFile(at(f)), await readFile(f.startsWith('LICENSE') ? path.join(root, f) : path.join(source, f)), f); };

test('the newest version is quiet, and the request says nothing about the user', async () => {
  const dir = path.join(box, 'newest/crambook'); await cp(source, dir, { recursive: true }); asked = [];
  const r = await run(path.join(dir, 'scripts/update.mjs'));
  assert.equal(r.code, 0); assert.match(r.text, /is the newest version\. Go on/); assert.equal(asked.length, 1); assert.equal(asked[0].url, '/version.json');
});
test('an older copy says what is new, changes nothing, and updates when told to', async () => {
  const at = await old(), script = at('scripts/update.mjs'); let r = await run(script);
  assert.equal(r.code, 0); assert.match(r.text, new RegExp(`version ${live.version}, from ${live.date}`)); const { news } = live.changes[0]; assert.doesNotMatch(news.join(), /\]\(|\*\*/); for (const line of news.slice(0, 10)) assert.ok(r.text.includes(line), line); if (news.length > 10) assert.ok(r.text.includes(`and ${news.length - 10} more`)); assert.doesNotMatch(r.text, /were changed in this copy/);
  assert.equal(await readFile(at('SKILL.md'), 'utf8'), 'old steps\n');
  r = await run(script, 'install'); assert.equal(r.code, 0, r.text); assert.match(r.text, /Read .*SKILL\.md again/); await same(at); assert.ok(!existsSync(at('scripts/gone.py')));
  assert.match((await run(script)).text, /is the newest version/);
});
test('files the user changed are named, and replaced only with --overwrite', async () => {
  const at = await old(), script = at('scripts/update.mjs'); await writeFile(at('references/design.md'), 'my own look\n'); await writeFile(at('my-notes.md'), 'mine\n');
  assert.match((await run(script)).text, /changed in this copy[\s\S]*references\/design\.md/);
  let r = await run(script, 'install'); assert.equal(r.code, 1); assert.match(r.text, /Nothing was updated[\s\S]*references\/design\.md/); assert.equal(await readFile(at('references/design.md'), 'utf8'), 'my own look\n'); assert.equal(await readFile(at('SKILL.md'), 'utf8'), 'old steps\n');
  r = await run(script, 'install', '--overwrite'); assert.equal(r.code, 0, r.text); await same(at); assert.equal(await readFile(at('my-notes.md'), 'utf8'), 'mine\n');
});
test('Windows line ends are not a change', async () => {
  const at = await old(), f = at('references/writing.md'); await writeFile(f, (await readFile(f, 'utf8')).replace(/\n/g, '\r\n')); assert.doesNotMatch((await run(at('scripts/update.mjs'))).text, /were changed in this copy/);
});
test('it works through a link to the folder, as "npx skills" makes them', async () => {
  const at = await old(), link = path.join(box, 'linked'); await symlink(path.resolve(at('.')), link, 'junction'); const r = await run(path.join(link, 'scripts/update.mjs'), 'install'); assert.equal(r.code, 0, r.text); await same(at);
});
test('a bad download or no connection changes nothing', async () => {
  const at = await old(), script = at('scripts/update.mjs'), still = async () => assert.equal(await readFile(at('SKILL.md'), 'utf8'), 'old steps\n');
  try {
    const zip = await readFile(path.join(site, 'crambook.zip'));
    for (const bad of [404, 'not a zip', zip.subarray(0, zip.length / 2), (b => { b[b.length >> 1] ^= 255; return b; })(Buffer.from(zip))]) { broken = { 'crambook.zip': bad }; const r = await run(script, 'install'); assert.equal(r.code, 1, r.text); assert.match(r.text, /Nothing was changed/); await still(); }
    broken = { 'version.json': JSON.stringify({ ...live, files: { ...live.files, '../../outside.txt': '0' } }) }; assert.match((await run(script, 'install')).text, /not complete \(\.\.\/\.\.\/outside\.txt\)/); await still();
    for (const bad of [404, '<html>Sign in to the Wi-Fi</html>', '{}']) { broken = { 'version.json': bad }; const r = await run(script); assert.equal(r.code, 0); assert.match(r.text, /Could not see[\s\S]*go on with this version/i); assert.equal((await run(script, 'install')).code, 1); await still(); }
  } finally { broken = {}; }
});
test('a copy inside this repository is left to git', async () => {
  const dir = path.join(box, 'clone'), skill = path.join(dir, 'skills/crambook'); await cp(source, skill, { recursive: true }); await mkdir(path.join(dir, '.git')); await mkdir(path.join(dir, 'tools')); await writeFile(path.join(dir, 'tools/build.mjs'), '');
  const own = JSON.parse(await readFile(path.join(skill, 'version.json'), 'utf8')); await writeFile(path.join(skill, 'version.json'), JSON.stringify({ ...own, version: live.version - 1 }));
  assert.match((await run(path.join(skill, 'scripts/update.mjs'), 'install')).text, /git pull/);
});

test('important changes from every missed version come before the ten lines are taken', async () => {
  const ten = live.changes.find(c => c.version === 10);
  if (ten) { assert.match(ten.news.join(), /licence/); assert.match(ten.news[0], /^Important:/); }
  const at = await old(), version = live.version + 1, news = Array.from({ length: 10 }, (_, i) => 'Addition ' + i);
  broken = { 'version.json': JSON.stringify({ ...live, version, changes: [
    { version, news }, { version: version - 1, news: ['Important: A new licence.'] }, { version: version - 2, news: ['Important: Old news.'] }
  ] }) };
  try {
    const r = await run(at('scripts/update.mjs'));
    assert.match(r.text, /What is new:\s+- Important: A new licence.\s+- Addition 0/);
    assert.match(r.text, /and 1 more/); assert.doesNotMatch(r.text, /Old news|Addition 9/);
  } finally { broken = {}; }
});
test('a site from before the slides gets what they need, and keeps its own headers', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'site-')); t.after(() => rm(dir, { recursive: true, force: true })); const mine = path.join(dir, 'a'), tool = (...a) => spawnSync(process.execPath, [path.join(source, 'scripts/site.mjs'), ...a], { encoding: 'utf8' });
  assert.equal(tool('new', mine, '--name', 'a', '--host', 'static', '--ai', 'off').status, 0); const headers = path.join(mine, 'public/_headers'); await writeFile(headers, '/\n  X-Mine: yes\n'); await rm(path.join(mine, 'public/course/slides.js'));
  for (let i = 0; i < 2; i++) assert.equal(tool('update', mine).status, 0); const now = await readFile(headers, 'utf8'); assert.equal(now, '/\n  X-Mine: yes\n/course/slides/*\n  X-Robots-Tag: noindex\n'); assert.match(await readFile(path.join(mine, 'public/course/slides.js'), 'utf8'), /export default \[\];/);
});
