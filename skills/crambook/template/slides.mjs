// Which slides a topic names in its `src`: "Ch 2, slides 4–5, 19; Final A Q3" names slides 4, 5 and 19 of "Ch 2".
//   node slides.mjs [site folder]     prints the slides of every topic as JSON, for scripts/slides.py
// build.mjs reads `src` here too, so both always find the same.
import { existsSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORD = '(slides?|pages?|(?:ال)?شرائح|(?:ال)?شريحة|(?:ال)?صفحات|(?:ال)?صفحة)', NUMBERS = '\\d+(?:\\s*[-–—]\\s*\\d+)?';
const PART = new RegExp(`^(.+?)[,،:]?\\s+${WORD}\\s+(${NUMBERS}(?:\\s*(?:[,،&]|and\\b|و)\\s*${NUMBERS})*)(.*)$`, 'i');
/** [{ deck: 'Ch 2', page: false, n: [4, 5, 19] }]. page: it names pages, as in "Handout 1, page 3". wrong: what can't be a range, such as 5–4 or 1–500. A part without numbers, such as "Final A Q3", is no slide. */
export function slidesIn(src) {
  const out = [];
  for (const part of String(src || '').split(/[;؛]/)) {
    const m = part.trim().match(PART); if (!m) continue;
    const deck = m[1].trim(), page = /page|صفح/i.test(m[2]), had = out.find(x => x.deck === deck) || (out.push({ deck, page, n: [] }), out.at(-1));
    for (const [all, a, b] of m[3].matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)) {
      const from = Number(a), to = Number(b || a); if (to < from || to - from > 200) { (had.wrong ||= []).push(all); continue; }
      for (let n = from; n <= to; n++) if (!had.n.includes(n)) had.n.push(n);
    }
  }
  return out;
}

// the folder can be a link: Node knows this file by its real path, while argv has the path that was typed
if (existsSync(process.argv[1] || '') && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.argv[2] || path.dirname(process.argv[1])), load = async f => (await import(pathToFileURL(path.join(root, 'public/course', f + '.js')).href)).default;
  const [topics, had] = [await load('topics'), await load('slides').catch(() => [])], plain = s => String(s ?? '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ');
  const { host } = JSON.parse(await readFile(path.join(root, 'settings.json'), 'utf8').catch(() => '{}'));
  console.log(JSON.stringify({ host, had, topics: topics.map(t => ({ id: t.id, title: t.title, src: t.src || '', slides: slidesIn(t.src), about: plain([t.title, t.sum, t.body, ...(t.keys || []), ...(t.terms || []).flat()].join(' ')) })) }));
}
