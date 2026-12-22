// Puts the whole site in one HTML file: styles, fonts, code and course. It works when opened from a folder, without a server.
// Every module becomes a data: address in an import map, so the code runs unchanged.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const FROM = /(^[ \t]*(?:import|export)\b[^'"`;]*?\bfrom\s*|^[ \t]*import\s*|\bimport\()(['"])(\.{1,2}\/[^'"\n]+)\2/gm;

/** Returns [html, the texts of its inline scripts]. */
export async function pack(root, page) {
  const base = path.join(root, 'public'), modules = new Map();
  const id = file => path.relative(base, file).split(path.sep).join('/');
  async function add(file) {
    if (modules.has(id(file))) return;
    modules.set(id(file), ''); const wanted = [];
    const code = (await readFile(file, 'utf8')).replace(FROM, (all, before, quote, to) => {
      const target = path.resolve(path.dirname(file), to); if (!existsSync(target)) return all;
      wanted.push(target); return `${before}${quote}${id(target)}${quote}`;
    });
    modules.set(id(file), code); for (const w of wanted) await add(w);
  }
  await add(path.join(base, 'app/main.js'));
  const data = (type, bytes) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  let css = await readFile(path.join(base, 'app/style.css'), 'utf8');
  for (const [all, , file] of [...css.matchAll(/url\((['"]?)((?!data:)[^'")]+)\1\)/g)]) css = css.replace(all, `url('${data('font/woff2', await readFile(path.join(base, 'app', file)))}')`);
  const map = `{"imports":{${[...modules].map(([name, code]) => `${JSON.stringify(name)}:"${data('text/javascript;charset=utf-8', code)}"`).join(',')}}}`, start = "import 'app/main.js';";
  const html = page.replace(/<link rel="preload"[^>]*>\n?/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
    .replace(/<script type="module" src="app\/main\.js"><\/script>/, () => `<script type="importmap">${map}</script>\n<script type="module">${start}</script>`);
  const left = html.replace(/base64,[A-Za-z0-9+/=]+/g, '').match(/(?:src|href)="(?!data:|https?:|#)[^"]+"/);
  if (left) throw new Error(`The single file still needs another file: ${left[0]}`);
  return html;
}
