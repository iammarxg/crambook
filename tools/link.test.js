// An installed skill is often a link to its folder. Its scripts have to answer there as well, and not end without a word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, symlink, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), skill = path.join(root, 'skills/crambook');
const run = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' });

test('the scripts answer the same through a link', async t => {
  const link = path.join(await mkdtemp(path.join(os.tmpdir(), 'link-')), 'crambook'); await symlink(skill, link, 'junction'); t.after(() => unlink(link));       // a junction needs no rights on Windows
  for (const [file, ...a] of [['scripts/models.mjs'], ['template/slides.mjs', path.join(root, 'demo')]]) {
    const direct = run(path.join(skill, file), ...a), linked = run(path.join(link, file), ...a);
    assert.equal(direct.status, 0, direct.stderr); assert.ok(direct.stdout.length > 100, `${file} says nothing`); assert.equal(linked.stdout, direct.stdout, `${file} answers differently through a link`);
  }
});
test('another file can still use them without starting them', () => {
  for (const file of ['scripts/models.mjs', 'template/slides.mjs']) {
    const r = run('--input-type=module', '-e', `await import(${JSON.stringify(new URL('../skills/crambook/' + file, import.meta.url).href)})`);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '');
  }
});
