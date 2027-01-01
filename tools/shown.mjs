// The pictures in the answer of the bot: what a change looks like before and after, on a computer and on a phone.
// They were made by the code of a pull request, so they are only data: checked, made new from their pixels, and never run.
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const MOST = { pages: 6, bytes: 2_500_000, side: 3000 }, DEVICES = ['computer', 'phone'], START = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
/** For each page that changed the most: one picture from a computer and one from a phone, light when there is one. changes: from compare.py, the largest change first. */
export function choose(changes) {
  const good = (Array.isArray(changes) ? changes : []).filter(c => c && /^[\w ]{1,40}$/.test(c.page) && /^(computer|phone), (light|dark)$/.test(c.layout) && /^[\w-]{1,90}\.png$/.test(c.file)), pages = [...new Set(good.map(c => c.page))].slice(0, MOST.pages);
  return pages.flatMap(page => DEVICES.flatMap(device => { const of = good.filter(c => c.page === page && c.layout.startsWith(device)), c = of.find(c => c.layout.endsWith('light')) || of[0]; return c ? [{ page, device, layout: c.layout, file: c.file }] : []; }));
}
const part = (name, data) => { const all = Buffer.concat([Buffer.alloc(4), Buffer.from(name, 'latin1'), data, Buffer.alloc(4)]); all.writeUInt32BE(data.length, 0); all.writeUInt32BE(crc32(all.subarray(4, -4)), all.length - 4); return all; };
/** The same picture, made new from its pixels, so that nothing else can hide in it. null when it is not a PNG as compare.py writes it, or too large. */
export function clean(data) {
  if (data.length > MOST.bytes || !data.subarray(0, 8).equals(START)) return null;
  const pixels = []; let head = null, at = 8, name = '';
  while (at + 12 <= data.length && name !== 'IEND') {
    const end = at + 12 + data.readUInt32BE(at); name = data.toString('latin1', at + 4, at + 8); if (end > data.length) return null;
    if (name === 'IHDR') head = data.subarray(at + 8, end - 4); else if (name === 'IDAT') pixels.push(data.subarray(at + 8, end - 4)); at = end;
  }
  if (name !== 'IEND' || head?.length !== 13 || head.subarray(8).toString('hex') !== '0802000000') return null;          // 8 bits, red green blue, not interlaced
  const w = head.readUInt32BE(0), h = head.readUInt32BE(4), line = 1 + w * 3; if (!w || !h || w > MOST.side || h > MOST.side) return null;
  let raw; try { raw = inflateSync(Buffer.concat(pixels), { maxOutputLength: h * line }); } catch { return null; }
  if (raw.length !== h * line) return null; for (let y = 0; y < h; y++) if (raw[y * line] > 4) return null;
  return Buffer.concat([START, part('IHDR', head), part('IDAT', deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
/** Is every picture there that should be? One that was refused has to come from the author. */
export const complete = (changes, shown) => shown.length > 0 && choose(changes).every(c => shown.some(s => s.page === c.page && s.device === c.device));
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
