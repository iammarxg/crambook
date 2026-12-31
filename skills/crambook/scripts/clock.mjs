#!/usr/bin/env node
// The 30 minutes for a new site. Waiting for the user doesn't count: start it when their answers are there.
//   node clock.mjs <scratch> start        starts the clock
//   node clock.mjs <scratch>              how much time is used, and what to do now
//   node clock.mjs <scratch> done 4       step 4 is finished: is there still enough time, and what to leave out if not
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LIMIT = 30;
// step, by which minute it is finished, what it is, and how to catch up without making anything less true
const STEPS = [
  [2, 6, 'Read everything', 'Give half of the files to a helper agent if you can. Open page pictures only for past papers and for the slides that material.py names.'],
  [3, 9, 'Plan', 'Write the tables short: ids, slides, level. Merge topics that are asked together. First every "must" topic, then "likely".'],
  [4, 21, 'Write', 'Finish the topics you are in. Leave out the "extra" ones, and list them for the user. Lists and comparisons only for "must" topics. Never leave out the source of a topic or the working of a calculation.'],
  [5, 24, 'Papers', 'Solve again only the calculations and the questions whose answer is not written on a slide word for word. The real pages to write on come after the hand-over.'],
  [6, 28, 'Check', 'check_site.py is never left out. Fix what is wrong or can\'t be read first, then what it only points out.'],
  [7, LIMIT, 'Hand over', 'Hand over what is finished and checked. Say which topics are missing, and offer to go on.']
];
const [dir, what, step] = process.argv.slice(2); if (!dir) { console.error('Use: node clock.mjs <scratch> start   or   node clock.mjs <scratch> [done <step>]'); process.exit(1); }
const file = path.join(dir, 'clock.json'), now = Date.now(); let state = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
if (what === 'start') { state = { started: now, done: {} }; await mkdir(dir, { recursive: true }); } else if (!state?.started) { console.error(`The clock was not started: node clock.mjs "${dir}" start`); process.exit(1); }
const used = (now - state.started) / 60000, n = x => Math.max(0, Math.round(x));
if (what === 'done') { if (!STEPS.some(s => s[0] === Number(step))) { console.error('Steps: ' + STEPS.map(s => `${s[0]} ${s[2]}`).join(', ')); process.exit(1); } state.done[step] = n(used); }
await writeFile(file, JSON.stringify(state));
const last = Math.max(1, ...Object.keys(state.done).map(Number)), next = STEPS.find(s => s[0] > last);
if (!next) console.log(`Finished after ${n(used)} minutes.${used > LIMIT ? ` That is ${n(used - LIMIT)} over the limit: tell the user why.` : ''}`);
else {
  const [id, by, name, late] = next, before = STEPS.find(s => s[0] === last)?.[1] ?? 0, behind = Math.max(used - by, (state.done[last] ?? 0) - before);          // the last step was finished late, or this one should be finished by now. Early is not late
  console.log(`${n(used)} of ${LIMIT} minutes used. Now step ${id}, ${name}: finished by minute ${by}, so ${n(by - used)} minutes.`);
  if (used >= LIMIT - 2) console.log('STOP writing. Run check_site.py if it has not passed yet, then hand over what is finished and checked, and say what is missing.');
  else if (behind >= 1) console.log(`${n(behind)} minutes behind. ${late}`);
}
