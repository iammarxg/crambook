// The pictures in the answer of the bot: what a change looks like before and after, on a computer and on a phone.
// They were made by the code of a pull request, so they are only data: checked, made new from the parts that are a picture, and never run or unpacked anywhere.
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';

const MOST = { pages: 6, bytes: 2_500_000, side: 6000 }, DEVICES = ['computer', 'phone'], PARTS = ['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'];
/** For each page that changed the most: one picture from a computer and one from a phone, light when there is one. changes: from compare.py, the largest change first. */
export function choose(changes) {
  const good = (Array.isArray(changes) ? changes : []).filter(c => c && /^[\w ]{1,40}$/.test(c.page) && /^(computer|phone), (light|dark)$/.test(c.layout) && /^[\w-]{1,90}\.png$/.test(c.file)), pages = [...new Set(good.map(c => c.page))].slice(0, MOST.pages);
  return pages.flatMap(page => DEVICES.flatMap(device => { const of = good.filter(c => c.page === page && c.layout.startsWith(device)), c = of.find(c => c.layout.endsWith('light')) || of[0]; return c ? [{ page, device, layout: c.layout, file: c.file }] : []; }));
}
/** The same picture with nothing else in it: no texts, no profiles, nothing after its end. null when it is no PNG or too large. */
export function clean(data) {
  if (data.length > MOST.bytes || data.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return null;
  const keep = [data.subarray(0, 8)]; let at = 8, name = '';
  while (at + 12 <= data.length && name !== 'IEND') {
    const size = data.readUInt32BE(at), end = at + 12 + size; name = data.toString('latin1', at + 4, at + 8); if (end > data.length || (at === 8) !== (name === 'IHDR')) return null;
    if (name === 'IHDR' && (size !== 13 || [8, 12].some(n => !data.readUInt32BE(at + n) || data.readUInt32BE(at + n) > MOST.side))) return null;
    if (PARTS.includes(name)) keep.push(data.subarray(at, end)); at = end;
  }
  return name === 'IEND' && keep.length > 2 ? Buffer.concat(keep) : null;
}
/** Puts them on GitHub, beside the branches and not in one: nobody who copies the project gets them, and a newer answer replaces them. Returns them with their addresses. */
export async function put({ api, repo, number, folder, changes }) {
  const list = []; for (const c of choose(changes)) { const file = path.join(folder, c.file); let data = null; try { if (lstatSync(file).isFile()) data = clean(readFileSync(file)); } catch { /* not there */ } if (data) list.push({ ...c, data, name: `${c.page.replace(/ /g, '-')}-${c.device}.png` }); }
  if (!list.length) return [];
  const made = async (where, data) => { const r = await api('POST', `git/${where}`, data); if (!r?.sha) throw new Error(`${where}: ${r?.message}`); return r.sha; };
  const tree = await Promise.all(list.map(async p => ({ path: p.name, mode: '100644', type: 'blob', sha: await made('blobs', { content: p.data.toString('base64'), encoding: 'base64' }) })));
  const who = { name: 'crambook checks', email: 'noreply@crambook.com', date: '2027-01-01T00:00:00Z' };          // always the same time: the same pictures have the same address
  const sha = await made('commits', { message: `Pictures for #${number}`, tree: await made('trees', { tree }), parents: [], author: who, committer: who }), ref = `pictures/${number}`;
  const old = await api('PATCH', `git/refs/${ref}`, { sha, force: true }); if (!old?.ref) { const r = await api('POST', 'git/refs', { ref: 'refs/' + ref, sha }); if (!r?.ref) throw new Error(`${ref}: ${r?.message}`); }
  return list.map(({ page, device, layout, name }) => ({ page, device, layout, url: `https://raw.githubusercontent.com/${repo}/${sha}/${name}` }));
}
