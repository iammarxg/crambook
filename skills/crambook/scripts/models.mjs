#!/usr/bin/env node
// node models.mjs                       every AI service that Crambook knows, and with which kind of key it works
// node models.mjs <provider> [words]    its models today with prices, newest first. words: only names with them in it, such as "flash" or "claude"
// The names and prices come from models.dev, a public list, so they are never written from memory. It sends nothing about the user and needs no key.
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRESETS } from '../template/worker/ai.js';

const TOKENS = 30_000, ANSWER = 500;                    // a normal course and a normal answer, for the example of what questions cost
const money = n => (n === undefined ? '?' : n === 0 ? 'free' : '$' + (n < 0.1 ? n.toFixed(3) : n.toFixed(2)));

/** The models of a provider that can answer students: they read and write text. [{ id, name, in, out, photos, context, date }], newest first. null: the list could not be read. */
export async function models(id, ms = 12_000) {
  const name = PRESETS[id]?.list; if (!name) return [];
  const all = await fetch('https://models.dev/api.json', { signal: AbortSignal.timeout(ms) }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (!all) return null;
  return Object.values(all[name]?.models || {})
    .filter(m => m.modalities?.input?.includes('text') && m.modalities?.output?.includes('text') && m.status !== 'deprecated' && !m.id.startsWith('~') && !/embed|image|audio|speech|tts|whisper|moderation|guard|decision|realtime|live|translate|ocr|lyria|music|banana|veo|sora|imagine|deep-research|healthcare|legal|codex/i.test(m.id))
    .map(m => ({ id: m.id, name: m.name || m.id, in: m.cost?.input, out: m.cost?.output, photos: !!m.modalities.input.some(x => x.startsWith('image')), context: m.limit?.context || 0, date: m.release_date || '' }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

// an installed skill is often a link to its folder: Node knows this file by its real path, while argv has the path that was typed
if (existsSync(process.argv[1] || '') && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [id, ...words] = process.argv.slice(2);
  if (!id || !PRESETS[id]) {
    if (id) console.log(`Unknown provider "${id}".\n`);
    console.log('Provider        Name                 Who pays: one shared key, or each student\u2019s own');
    for (const [k, p] of Object.entries(PRESETS)) console.log(`${k.padEnd(15)} ${p.name.padEnd(20)} ${k === 'custom' ? 'any other service in the OpenAI format, with its address in settings.json' : p.web === false ? 'shared key only: it refuses calls from a web page' : 'both'}${p.many ? '. Many models: ask which' : ''}${p.model ? `. Usual model: ${p.model}` : ''}${p.note ? '. For your own use only' : ''}`);
    console.log('\nModels and prices of one: node models.mjs <provider> [words]'); process.exit(id ? 1 : 0);
  }
  const p = PRESETS[id], list = await models(id);
  if (p.note) console.log(`Tell the user before they choose ${p.name}: ${p.note}\n`);
  if (id === 'custom') { console.log('"custom" is any other service in the OpenAI format. Look up two things in its documentation, never from memory: the address of its API, for "baseUrl" in settings.json, and the name of the model.'); process.exit(0); }
  if (!list?.length) { console.log(`${list ? `${p.name} is not in the public list.` : 'The public list of models could not be reached.'} Look at the model page of ${p.name} for the names of today. Don't write one from memory.`); process.exit(list ? 0 : 1); }
  const hits = list.filter(m => words.every(w => `${m.id} ${m.name}`.toLowerCase().includes(w.toLowerCase()))), shown = hits.slice(0, 40);
  const wide = Math.min(56, Math.max(5, ...shown.map(m => m.id.length)));
  console.log(`${p.name}: ${hits.length} model${hits.length === 1 ? '' : 's'}${words.length ? ` with "${words.join(' ')}"` : ''}, newest first. Prices for a million tokens.\n`);
  console.log(`${'Model'.padEnd(wide)}  ${'In'.padEnd(7)} ${'Out'.padEnd(7)} ${'100 questions*'.padEnd(15)} Photos  Reads up to  Since`);
  for (const m of shown) console.log(`${m.id.padEnd(wide)}  ${money(m.in).padEnd(7)} ${money(m.out).padEnd(7)} ${(m.in === undefined || m.out === undefined ? '?' : money((m.in * TOKENS + m.out * ANSWER) / 1e4)).padEnd(15)} ${(m.photos ? 'yes' : 'no').padEnd(7)} ${(m.context >= 1e6 ? `${Math.round(m.context / 1e5) / 10}M` : `${Math.round(m.context / 1000)}k`).padEnd(12)} ${m.date}`);
  if (hits.length > shown.length) console.log(`… and ${hits.length - shown.length} older ones. Add a word to see fewer.`);
  console.log(`\n* 100 questions about a course of ${TOKENS / 1000}k tokens, with answers of ${ANSWER} tokens. Thinking costs extra. Many services charge much less for the course after the first question, because it stays the same.`);
  if (p.model) console.log(`Usual choice for ${p.name}: ${p.model}`);
  console.log('Show the user three or four of these: a cheap one, a stronger one, and one that reads photos if they want that. Don\'t choose for them.');
}
