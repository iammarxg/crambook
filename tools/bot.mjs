#!/usr/bin/env node
// Answers a pull request: what is still to fix, how, and when all is well. Run by .github/workflows/answer.yml after each check, until nothing is left.
//   node tools/bot.mjs <folder with what the checks wrote>        needs GITHUB_TOKEN, GITHUB_REPOSITORY, RUN_ID, HEAD_SHA, HEAD_OWNER, HEAD_BRANCH
// It has the right to write comments, so it never runs anything from the pull request: what the checks wrote is only text, and is shown as text.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { hide } from './keys.mjs';
import { complete, put } from './shown.mjs';
import { missing } from './form.mjs';
import { pathToFileURL } from 'node:url';

const MARK = '<!-- crambook checks -->', NAMES = { rules: 'Looks like the rest (AGENTS.md)', test: 'Tests', use: 'Used like a hurried student', phone: 'Phones', desk: 'Writing on a real paper', scroll: 'Scroll bars', motion: 'Movement' };
/** Text from a pull request: no mentions, no links, no HTML, nothing that ends a code block. */
export const plain = (s, most = 300) => hide(String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')).replace(/`/g, 'ˋ').replace(/@/g, '@\u200b').slice(0, most);
/** The same outside of a code block: signs that Markdown or HTML would read are shown as they are, and an address is no link. */
const word = (s, most) => plain(s, most).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[[\]()*_|#!~\\]/g, c => '\\' + c).replace(/:(?=\/\/)|\bwww(?=\.)|\bgh(?=-\d)/gi, '$&\u200b').replace(/\n/g, ' ');
/** The part of a long output that says what is wrong. The test runner of Node prints its failures at the end or, in older versions, between everything that passed. */
export function gist(said, most = 45, letters = 3500) {
  const all = hide(String(said ?? '').replace(/\u001b\[[\d;]*m/g, '')).trim().split('\n'), end = all.findIndex(l => /failing tests:/.test(l)); let some = [];
  if (end >= 0) some = all.slice(end + 1).filter(l => l.trim() && !/^\s+at .*node:internal/.test(l));
  else { let left = 0; for (const l of all) { if (/^\s*not ok /.test(l)) left = 14; else if (/^\s*ok /.test(l) || /^# /.test(l)) left = 0; if (left > 0 && !/node:internal|duration_ms|^\s*(---|\.\.\.)$/.test(l)) { some.push(l); left--; } } }
  const text = (some.length ? some.slice(0, most) : all.slice(-most)).join('\n'); return text.length <= letters ? text : some.length ? text.slice(0, letters) : text.slice(-letters);
}
const code = s => '`' + plain(s, 160).replace(/\n/g, ' ') + '`', count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** What a browser check calls wrong: one short line for each, without numbers and places, so that two runs can be compared. */
export const faults = said => [...new Set(hide(said).split('\n').filter(l => /^ {0,2}\S/.test(l) && !/^\s*(Note|Not on this site|Looked at|No ugly|Pictures|\d+ (of|to fix))|\d+ of \d+ /.test(l)).map(l => l.trim().replace(/^(FAIL|JUMPS)\s+/, '').replace(/\s{2,}[[{(\d].*$|: (jumped|popped|vanished|did not|was|is still)\b.*$/, '').replace(/\d+(\.\d+)?/g, '#').slice(0, 120)))];

/** jobs: { rules: 'success', phone: 'failure', … }. found: from standards.mjs. said: { phone: 'what the check printed' }. changes: from compare.py. shown: their pictures, from shown.mjs. title, body: the description of the pull request. rabbit: can CodeRabbit still be asked? before: the points that were open last time, or null. */
export function answer({ jobs, found = [], said = {}, changes = [], shown = [], title = '', body = '', draft = false, rabbit = false, before = null, run }) {
  const failed = Object.keys(NAMES).filter(n => ['failure', 'timed_out'].includes(jobs[n])), broken = !failed.length && ['plan', 'done'].some(n => jobs[n] && jobs[n] !== 'success'), stopped = !failed.length && Object.values(jobs).includes('cancelled');
  const sound = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x === 'object'), list = sound(found).slice(0, 200), fix = list.filter(f => f.level === 'fix'), look = list.filter(f => f.level === 'look').slice(0, 12), ask = [];
  changes = sound(changes); ask.push(...missing({ title, body, looks: changes.length > 0, shown: complete(changes, shown) }));
  const open = [...failed, ...(broken ? ['run'] : []), ...(ask.length ? ['description'] : [])], out = [MARK, `<!-- open: ${open.join(',')} -->`];
  out.push(!open.length && draft ? '**The quick checks pass.** The browsers look at it as soon as you mark it as ready.' : !open.length ? '**Everything passes.** Thank you! Somebody looks at it next. If they ask for something, it is about the idea or the wording, the checks are done.' : `Thank you for this. **${count(open.length, 'point')} to fix** before somebody looks at it${before === null ? '' : ', then push again and I check again'}.`);
  if (!open.length && !draft && rabbit) out.push('', 'Until then an AI can read it too, and it often finds something: write `@coderabbitai review` as a comment. It listens only to people.');
  out.push('', '| | |', '|---|---|', ...Object.entries(NAMES).filter(([n]) => jobs[n] && jobs[n] !== 'skipped').map(([n, name]) => `| ${name} | ${failed.includes(n) ? '**to fix**' : jobs[n] === 'success' ? 'passed' : 'not finished'} |`));
  if (broken) out.push('', '### The checks did not get to the end', `So nobody knows yet if this works. It can be the fault of the change or of GitHub: the reason is in [the log](${run}). Push again, or say here that you are stuck.`);
  if (ask.length) out.push('', '### The description', ...ask.map(a => '- ' + a));
  if (fix.length) out.push('', '### Looks like the rest', ...fix.slice(0, 15).map(f => `- ${code(`${f.file}:${Number(f.line) || 1}`)} **${word(f.rule, 40)}**: ${word(f.how)}${f.text ? `\n  ${code(f.text)}` : ''}`), ...(fix.length > 15 ? [`- and ${fix.length - 15} more: ${code('node tools/standards.mjs')} shows them all`] : []));
  for (const n of failed.filter(n => n !== 'rules')) out.push('', `### ${NAMES[n]}`, '````text', plain(gist(said[n]) || 'It stopped before it could say why. The log of the run has more.', 3500), '````', `The same on your computer: ${code(`npm run check -- --only ${n}`)}`);
  if (changes.length) {
    const rows = changes.slice(0, 40).map(c => `- ${word(c.page, 40)}, ${word(c.layout, 40)}: ${Number(c.percent) || 0} %`), pages = [...new Set(shown.map(p => p.page))];
    out.push('', `### What looks different: ${count(changes.length, 'picture')}`, 'Did you mean to change all of these?' + (shown.length ? ' Before is on the left, after on the right, and what changed has a red frame.' : ''));
    for (const page of pages) out.push('', `**${page}**`, '', ...shown.filter(p => p.page === page).map(p => `<img src="${p.url}" width="${p.device === 'phone' ? 420 : 860}" alt="${page}, ${p.layout}, before and after">`));
    out.push('', `<details><summary>The whole list</summary>`, '', ...rows, '', `All pictures are under “Artifacts” of [this run](${run}).`, '', '</details>');
  }
  if (look.length) out.push('', '<details><summary>Worth a second look, but no must</summary>', '', ...look.map(f => `- ${code(`${f.file}:${Number(f.line) || 1}`)} ${word(f.rule, 40)}: ${word(f.how)}`), '', '</details>');
  if (open.length) out.push('', `How everything here is made is in [AGENTS.md](https://github.com/iammarxg/crambook/blob/main/AGENTS.md). Working with an AI agent? Tell it: “Read AGENTS.md, then fix what the bot says in this pull request, and run ${code('npm run check')} until it passes.” Is one of these points wrong, or are you stuck? Say so here, a person answers.`);
  // the first answer is one comment that is kept up to date. Each time something changes, a short new one, because only a new comment sends a message
  let news = ''; if (before !== null && !stopped) { const done = before.filter(n => !open.includes(n)), fresh = open.filter(n => !before.includes(n)), names = l => l.map(n => NAMES[n] || (n === 'run' ? 'the checks have to finish' : 'the description')).join(', ');
    if (!open.length && before.length) news = draft ? 'All of it is fixed. Mark it as ready, then the browsers look at it too.' : 'All of it is fixed, and everything passes. Thank you! Somebody looks at it next.';
    else if (done.length || fresh.length) news = [done.length ? `Fixed: ${names(done)}.` : '', fresh.length ? `New: ${names(fresh)}.` : '', open.length ? `Still open: ${names(open)}. The details are in the first comment.` : ''].filter(Boolean).join(' '); }
  return { text: out.join('\n').slice(0, 60000), news, open, stopped };
}

/** How each part went. One name can stand for several jobs, such as the tests on Linux and Windows: the worst of them counts. "done" is the one that has to be green before a merge. In a draft it is called "draft", because the browsers have not looked yet. */
export function results(list) {
  const jobs = {}, worse = ['success', 'skipped', 'neutral', null, 'cancelled', 'action_required', 'startup_failure', 'timed_out', 'failure'], rank = c => (worse.includes(c) ? worse.indexOf(c) : 3);
  for (const j of list.map(j => (j.name === 'draft' ? { ...j, name: 'done' } : j))) { const n = [...Object.keys(NAMES), 'plan', 'done'].find(n => j.name === n || j.name.startsWith(n + ' ')); if (n && (!(n in jobs) || rank(j.conclusion) > rank(jobs[n]))) jobs[n] = j.conclusion; }
  return { ...jobs, done: jobs.done ?? 'missing' };
}

/** CodeRabbit, an AI that reads changes, leaves those of a small project out until a person asks. It does not listen to other bots, so the answer tells the author how. */
export const unread = comments => comments.some(c => c.user?.login === 'coderabbitai[bot]' && /skip review by coderabbit/.test(c.body)) && !comments.some(c => /^@coderabbitai (full )?review\b/m.test(c.body));

// Two pull requests can point from the same branch to different bases.
export function which(pulls, sha, number) {
  const matches = pulls.filter(p => p.head.sha === sha);
  if (matches.length === 1 && (!number || matches[0].number === number)) return matches[0];
}

/** The newest finished run of a pull request. Somebody else can push the same commit, so only runs of its own branch count (head: from the pull request). For one from a fork GitHub leaves the number out: then it counts only when no other pull request, open or closed, ever had this commit (alone). */
export function latest(runs, number, alone, head) {
  const done = runs.filter(r => r.status === 'completed' && r.conclusion !== 'cancelled' && r.head_branch === head.ref && r.head_repository?.full_name === head.repo?.full_name);
  for (const r of done.sort((a, b) => b.id - a.id)) {
    const pulls = r.pull_requests;
    if (!pulls?.length) return alone ? r.id : undefined;
    if (pulls.some(p => p.number === number)) return pulls.length === 1 ? r.id : undefined;
  }
}

/** The run of the checks that the answer is about: the one that has just ended or, when only the text of a pull request was changed, its last one. */
export async function runOf({ workflow_run: run }, api) {
  if (run.name !== 'Edited') return run.id;
  const head = { ref: run.head_branch, repo: run.head_repository }, runs = [], pulls = state => api('GET', `pulls?state=${state}&head=${encodeURIComponent(`${run.head_repository.owner.login}:${run.head_branch}`)}&per_page=100`);
  for (let page = 1; page <= 10; page++) {
    const { workflow_runs } = await api('GET', `actions/workflows/check.yml/runs?event=pull_request&status=completed&head_sha=${run.head_sha}&per_page=100&page=${page}`);
    runs.push(...workflow_runs);
    if (workflow_runs.length < 100) break;
  }
  const open = which(await pulls('open'), run.head_sha), all = open && await pulls('all');
  return open && latest(runs, open.number, all.length < 100 && which(all, run.head_sha, open.number), head);
}

async function main(folder) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, RUN_ID, HEAD_SHA, HEAD_OWNER, HEAD_BRANCH } = process.env, event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), linked = event.workflow_run.pull_requests;
  const api = async (method, where, data) => { const r = await fetch(`https://api.github.com/repos/${repo}/${where}`, { method, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'crambook-checks' }, body: data && JSON.stringify(data) }); if (!r.ok && r.status !== 404 && r.status !== 422) throw new Error(`${method} ${where}: ${r.status}`); return r.status === 204 ? null : r.json(); };
  if (folder === '--run') { const id = await runOf(event, api); if (id) console.log(id); return; }
  // Only GitHub can say which pull request this is. Never take its number from the files of the run.
  const pulls = await api('GET', `pulls?state=open&head=${encodeURIComponent(`${HEAD_OWNER}:${HEAD_BRANCH}`)}&per_page=100`);
  const pull = which(pulls, HEAD_SHA, linked?.[0]?.number);
  if (!pull || linked?.length > 1 || pulls.length === 100) return console.log('No single open pull request for this run.');
  const jobs = results((await api('GET', `actions/runs/${RUN_ID}/jobs?per_page=100`)).jobs || []);
  const read = f => { const p = path.join(folder, f); return existsSync(p) ? hide(readFileSync(p, 'utf8')).slice(0, 400_000) : ''; }, json = f => { try { return JSON.parse(read(f)); } catch { return null; } };
  const said = Object.fromEntries(Object.keys(NAMES).map(n => [n, n === 'test' ? read('said-test-ubuntu-latest/said.txt') || read('said-test-windows-latest/said.txt').replace(/^(?=.)/, 'Only on Windows:\n') : read(`said-${n}/said.txt`)])), changes = json('pictures/changes.json');
  const comments = await api('GET', `issues/${pull.number}/comments?per_page=100`), old = comments.find(c => c.body?.startsWith(MARK) && c.user?.type === 'Bot'), last = old?.body.match(/<!-- open: ([\w,]*) -->/);
  const shown = await put({ api, repo, number: pull.number, folder: path.join(folder, 'pictures'), changes }).catch(e => { console.log('No pictures in the answer: ' + e.message); return []; });
  const a = answer({ jobs, shown, found: json('said-rules/rules.json')?.found, said, changes, title: pull.title, body: pull.body || '', draft: pull.draft, rabbit: unread(comments), before: last ? last[1].split(',').filter(Boolean) : null, run: `https://github.com/${repo}/actions/runs/${RUN_ID}` });
  if (a.stopped) return console.log('The run was stopped, because of a newer one. That one answers.');
  old ? await api('PATCH', `issues/comments/${old.id}`, { body: a.text }) : await api('POST', `issues/${pull.number}/comments`, { body: a.text }); if (a.news) await api('POST', `issues/${pull.number}/comments`, { body: a.news });
  const [on, off] = a.open.length ? ['to fix', 'ready to look at'] : ['ready to look at', 'to fix']; if (a.open.length || !pull.draft) { await api('POST', 'labels', { name: on, color: a.open.length ? 'b0342a' : '0f7450' }); await api('POST', `issues/${pull.number}/labels`, { labels: [on] }); } if (pull.labels.some(l => l.name === off)) await api('DELETE', `issues/${pull.number}/labels/${encodeURIComponent(off)}`);
  console.log(`Answered #${pull.number}: ${a.open.length ? `open: ${a.open.join(', ')}` : 'everything passes'}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
