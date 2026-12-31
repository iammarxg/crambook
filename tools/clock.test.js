// The clock of the skill: it tells an agent what to leave out when it is late. Early is not late, or good topics are thrown away for nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '../skills/crambook/scripts/clock.mjs');
test('it says "behind" only when a step was late, and stops at minute 28', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'clock-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const at = async (minute, done) => { await writeFile(path.join(dir, 'clock.json'), JSON.stringify({ started: Date.now() - minute * 60000, done })); return execFileSync(process.execPath, [script, dir], { encoding: 'utf8' }); };
  assert.doesNotMatch(await at(12, { 2: 1, 3: 3 }), /behind/); assert.doesNotMatch(await at(4, { 2: 4 }), /behind/);
  assert.match(await at(12, { 2: 9 }), /3 minutes behind/); assert.match(await at(23, { 2: 5, 3: 8 }), /2 minutes behind/); assert.match(await at(13, { 2: 5, 3: 12 }), /3 minutes behind/);
  assert.match(await at(29, { 2: 5, 3: 8, 4: 20 }), /STOP writing/); assert.match(await at(31, { 2: 5, 3: 8, 4: 20, 5: 23, 6: 27, 7: 31 }), /over the limit/);
});
