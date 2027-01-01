// Runs the site with only Node.js, no packages:   node server.mjs
// For a server of your own (Docker, Render, Railway, Fly, a VPS), and to look at any site on this computer first.
// Settings, as environment variables or lines in a file called .env beside this one:
//   AI_API_KEY    the key, when settings.json says "ai": "shared"
//   PORT          default 8787
//   HOST          default 127.0.0.1, or every address when PORT is set
//   TRUST_PROXY   how many proxies stand in front of this server (1 for nginx, Caddy, Render, Railway or Fly). They tell it who is
//                 asking. Leave it out when there are none, or visitors could pretend to be someone else
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import worker from './worker/index.js';
import { Limiter } from './worker/limits.js';

const root = path.dirname(fileURLToPath(import.meta.url)), files = path.join(root, 'public');
for (const f of ['.env', '.dev.vars']) try { process.loadEnvFile(path.join(root, f)); } catch { /* not there */ }
const settings = JSON.parse(await readFile(path.join(root, 'settings.json'), 'utf8').catch(() => '{}'));
if (process.env.TRUST_PROXY && !/^\d+$/.test(process.env.TRUST_PROXY.trim())) { console.error(`TRUST_PROXY must be a number: how many proxies stand in front of this server, such as 1. It is "${process.env.TRUST_PROXY}".`); process.exit(1); }
const proxies = Number(process.env.TRUST_PROXY) || 0, port = Number(process.env.PORT) || 8787, host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

/* ---------- counting requests, in memory ---------- */
const counters = new Map();
const counter = key => {
  if (!counters.has(key)) {
    const kept = new Map(); let timer;
    counters.set(key, new Limiter({ storage: { get: async k => kept.get(k), put: async (k, v) => void kept.set(k, v), deleteAll: async () => { counters.delete(key); },
      setAlarm: async at => { clearTimeout(timer); timer = setTimeout(() => counters.delete(key), Math.max(0, at - Date.now())); timer.unref(); } } }));
  }
  const c = counters.get(key);
  return { fetch: (url, init) => c.fetch(new Request(url, init)) };
};
const names = ['AI_API_KEY', 'AI_PROVIDER', 'AI_MODEL', 'AI_BASE_URL', 'AI_VISION', 'AI_DAILY_LIMIT'];
const env = { ...Object.fromEntries(names.filter(n => process.env[n]).map(n => [n, process.env[n]])), LIMITER: { idFromName: n => n, get: counter } };

/* ---------- files: only what is in public/ ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.jpeg': 'image/jpeg' };
const cache = new Map();
async function file(req, res, pathname) {
  let name; try { name = decodeURIComponent(pathname); } catch { name = '/'; }
  // a site that is one file is shown as that file, so it is tested the way students get it
  const single = settings.host === 'file' && (name === '/' || name === '/index.html');
  const full = single ? path.join(root, 'dist', (await readdir(path.join(root, 'dist')).catch(() => [])).find(f => f.endsWith('.html')) || 'index.html') : path.join(files, path.normalize('/' + (name.endsWith('/') ? name + 'index.html' : name)));
  const info = (single || full.startsWith(files + path.sep)) && await stat(full).catch(() => null);
  if (!info || !info.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  let hit = cache.get(full);
  if (hit?.at !== info.mtimeMs) { const raw = await readFile(full), type = TYPES[path.extname(full)] || 'application/octet-stream'; hit = { at: info.mtimeMs, raw, type, tag: `"${createHash('sha256').update(raw).digest('hex').slice(0, 20)}"`, zip: /text|json|svg/.test(type) ? gzipSync(raw) : null }; cache.set(full, hit); }
  // no-transform: a proxy such as Cloudflare must not put scripts of its own into the page
  const head = { 'content-type': hit.type, 'cache-control': hit.type.startsWith('text/html') ? 'no-cache, no-transform' : 'no-cache', etag: hit.tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', ...(['papers', 'slides'].some(d => full.includes(path.sep + path.join('course', d) + path.sep)) ? { 'x-robots-tag': 'noindex' } : {}) };
  if (req.headers['if-none-match'] === hit.tag) { res.writeHead(304, head).end(); return; }
  const zip = hit.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = zip ? hit.zip : hit.raw;
  res.writeHead(200, { ...head, 'content-length': body.length, ...(zip ? { 'content-encoding': 'gzip' } : {}) }).end(req.method === 'HEAD' ? undefined : body);
}

/* ---------- the API: the same code as on Cloudflare ---------- */
const MOST = 20e6;
async function api(req, res, url) {
  const parts = []; let size = 0;
  for await (const part of req) { size += part.length; if (size > MOST) { res.writeHead(413, { 'content-type': 'application/json', connection: 'close' }).end('{"error":"That is too large. Send fewer photos."}'); return; } parts.push(part); }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (!k.startsWith('cf-') && !k.startsWith(':')) headers.set(k, [].concat(v).join(', '));
  const chain = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  headers.set('cf-connecting-ip', (proxies && chain.at(-proxies)) || req.socket.remoteAddress || 'unknown');      // the last entries are written by our own proxies
  const answer = await worker.fetch(new Request(url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(parts) }), env, { waitUntil: p => p?.catch?.(() => {}) });
  res.writeHead(answer.status, Object.fromEntries([...answer.headers].filter(([k]) => k !== 'set-cookie').concat(answer.headers.getSetCookie().length ? [['set-cookie', answer.headers.getSetCookie()]] : [])));
  if (!answer.body) { res.end(); return; }
  const out = Readable.fromWeb(answer.body); out.on('error', () => res.destroy()); res.on('close', () => out.destroy()); out.pipe(res);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') await file(req, res, url.pathname);
    else res.writeHead(405).end();
  } catch (e) { console.error('error', e?.message); if (!res.headersSent) res.writeHead(400, { 'content-type': 'text/plain' }); res.end(); }
}).listen(port, host, () => console.log(`The site is on http://${host === '0.0.0.0' ? 'localhost' : host.includes(':') ? `[${host}]` : host}:${port}/`));
