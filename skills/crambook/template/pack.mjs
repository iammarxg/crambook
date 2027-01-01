// Puts the whole site in one HTML file: styles, fonts, code and course. It works when opened from a folder, without a server.
// Every module becomes a data: address in an import map, so the code runs unchanged.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FROM = /(^[ \t]*(?:import|export)\b[^'"`;]*?\bfrom\s*|^[ \t]*import\s*|\bimport\()(['"])(\.{1,2}\/[^'"\n]+)\2/gm;

/** Returns [html, the texts of its inline scripts]. */
export async function pack(root, page) {
  const base = path.join(root, 'public'), modules = new Map();
  const id = file => path.relative(base, file).split(path.sep).join('/'), data = (type, bytes) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  async function add(file) {
    if (modules.has(id(file))) return;
    modules.set(id(file), ''); const wanted = [];
    const code = (await readFile(file, 'utf8')).replace(FROM, (all, before, quote, to) => {
      const target = path.resolve(path.dirname(file), to); if (!existsSync(target)) return all;
      wanted.push(target); return `${before}${quote}${id(target)}${quote}`;
    });
    modules.set(id(file), code); for (const w of wanted) await add(w);
    // the real papers: their pages go into the list itself, because there is no folder beside a single file
    if (id(file) === 'course/originals.js') { const list = (await import(pathToFileURL(file))).default; for (const o of list) for (const p of o.pages) p.src = data('image/' + path.extname(p.file).slice(1).replace('jpg', 'jpeg'), await readFile(path.join(base, 'course/papers', p.file))); modules.set(id(file), `export default ${JSON.stringify(list)};`); }
  }
  await add(path.join(base, 'app/start.js'));
  let css = await readFile(path.join(base, 'app/style.css'), 'utf8');
  for (const [all, , file] of [...css.matchAll(/url\((['"]?)((?!data:)[^'")]+)\1\)/g)]) css = css.replace(all, `url('${data('font/woff2', await readFile(path.join(base, 'app', file)))}')`);
  const map = `{"imports":{${[...modules].map(([name, code]) => `${JSON.stringify(name)}:"${data('text/javascript;charset=utf-8', code)}"`).join(',')}}}`, start = "import 'app/start.js';";
  const html = page.replace(/<link rel="(?:module)?preload"[^>]*>\n?/g, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
    .replace(/<script type="module" src="app\/start\.js"><\/script>/, () => `<script type="importmap">${map}</script>\n<script type="module">${start}</script>`);
  // the slides stand at the end, each once, and only become a picture when a topic shows them: in the code they would be a third larger again
  const { default: decks } = await import(pathToFileURL(path.join(base, 'course/slides.js'))), slides = []; for (const d of decks) for (const s of d.slides) slides.push(`<script type="text/plain" id="slide:${s.file}">${(await readFile(path.join(base, 'course/slides', s.file))).toString('base64')}</script>\n`);
  const left = html.replace(/base64,[A-Za-z0-9+/=]+/g, '').match(/(?:src|href)="(?!data:|https?:|#)[^"]+"/);
  if (left) throw new Error(`The single file still needs another file: ${left[0]}`);
  return slides.length ? html.replace('</body>', () => slides.join('') + '</body>') : html;
}
