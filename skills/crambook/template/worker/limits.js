// Fair use. Counted per browser (a signed cookie), not per network, so students on one campus Wi-Fi do not share a limit.
// On Cloudflare a Durable Object does the counting, so every location sees the same numbers. server.mjs counts in memory.
import { SETTINGS } from './settings.js';
export const BROWSER_RULES = [{ name: 'minute', max: 15, ms: 60e3 }, { name: 'hour', max: 150, ms: 3600e3 }, { name: 'day', max: 500, ms: 86400e3 }];
const NEW_BROWSERS = [{ name: 'browsers', max: 300, ms: 3600e3 }];       // clearing cookies does not reset the limit for a whole network. A full lecture hall fits in

export class Limiter {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const { rules, how } = await request.json();
    const now = Date.now(), longest = Math.max(...rules.map(r => r.ms));
    const uses = ((await this.ctx.storage.get('t')) || []).filter(t => now - t < longest);
    if (how !== 'add') for (const r of rules) {
      const inside = uses.filter(t => now - t < r.ms);
      if (inside.length >= r.max) return Response.json({ ok: false, rule: r.name, wait: Math.max(1, Math.ceil((inside[0] + r.ms - now) / 1000)) });
    }
    if (how !== 'check') {
      uses.push(now);
      await this.ctx.storage.put('t', uses);
      await this.ctx.storage.setAlarm(now + longest);     // forget idle browsers
    }
    return Response.json({ ok: true });
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}

export async function use(env, key, rules, how) {
  const stub = env.LIMITER.get(env.LIMITER.idFromName(key));
  return (await stub.fetch('https://limiter/', { method: 'POST', body: JSON.stringify({ rules, how }) })).json();
}

const waitText = s => { const [n, unit] = s < 90 ? [s, 'second'] : s < 5400 ? [Math.ceil(s / 60), 'minute'] : [Math.ceil(s / 3600), 'hour']; return `${n} ${unit}${n === 1 ? '' : 's'}`; };
const REASONS = {
  minute: 'You are asking very fast.', hour: 'You have reached the limit for this hour.', day: 'You have reached the limit for today.',
  browsers: 'Too many new visitors from this network right now.', site: 'The site has used its AI budget for today.', codes: 'Too many wrong codes.', shares: 'You have shared a lot of chats this hour.'
};
export const limitText = r => `${REASONS[r.rule]} Try again in ${waitText(r.wait)}.`;

/** Records one AI request. Returns the limit that was hit, or null. */
export async function spend(env, who) {
  const checks = [];
  if (who.fresh) checks.push(['ip:' + who.ip, NEW_BROWSERS]);
  checks.push(['browser:' + who.id, BROWSER_RULES]);
  checks.push(['site', [{ name: 'site', max: Number(env.AI_DAILY_LIMIT || SETTINGS.dailyLimit) || 3000, ms: 86400e3 }]]);
  for (const [key, rules] of checks) { const r = await use(env, key, rules); if (!r.ok) return r; }
  return null;
}

const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let signKey = null;
async function sign(env, id) {
  signKey ||= await crypto.subtle.importKey('raw', enc.encode('browser-id:' + env.AI_API_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', signKey, enc.encode(id))).slice(0, 22);
}
/** Who is asking: a random id in a signed, HttpOnly cookie, plus a public short name for shared chats. */
export async function browser(request, env) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)study_id=([\w-]{22})\.([\w-]{22})/);
  const known = m && await sign(env, m[1]) === m[2];
  const id = known ? m[1] : b64(crypto.getRandomValues(new Uint8Array(16)));
  const secure = /^http:/.test(request.headers.get('origin') || '') ? '' : ' Secure;';        // on plain http, in a home network, a browser drops a Secure cookie
  return { id, fresh: !known, ip: request.headers.get('cf-connecting-ip') || 'local', by: b64(await crypto.subtle.digest('SHA-256', enc.encode('by:' + id))).slice(0, 10),
    cookie: `study_id=${id}.${await sign(env, id)}; Path=/api; Max-Age=2592000; HttpOnly;${secure} SameSite=Strict` };
}
