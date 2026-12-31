// The server side of crambook.com.
//   /install   a browser (only browsers send Sec-Fetch-Mode) gets the website, an agent or a script gets the steps as text
//   /tip       takes an idea or a fix that somebody gives back with scripts/share.mjs. It is kept in TIPS and sent to the owner by email. It is never shown on the website
// Everything else is a file.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const MOST = 220_000, EACH = 6, DAY = 150;                    // bytes in one tip, tips from one network in a day, and from all of them
const words = (v, most) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, most) : '');

export async function tip(request, env, now = new Date()) {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
  if (!env.TIPS) return json(503, { error: 'Tips are not taken right now.' });
  if (Number(request.headers.get('content-length')) > MOST) return json(413, { error: 'This is too large for a tip.' });
  const raw = await request.text(); if (new TextEncoder().encode(raw).length > MOST) return json(413, { error: 'This is too large for a tip.' });
  let it; try { it = JSON.parse(raw); } catch { return json(400, { error: 'This could not be read.' }); }
  // nothing is cut off in silence: somebody would think that all of it arrived
  if (String(it?.title ?? '').length > 120 || String(it?.text ?? '').length > 20_000 || (Array.isArray(it?.files) && it.files.length > 20)) return json(413, { error: 'This is too large for a tip: at most 120 letters in the title, 20,000 in the text, and 20 files.' });
  const title = words(it?.title, 120), text = words(it?.text, 20_000), files = (Array.isArray(it?.files) ? it.files : []).slice(0, 20).map(f => ({ name: words(f?.name, 200), text: words(f?.text, MOST) })).filter(f => f.name);
  if (title.length < 8 || text.length < 40) return json(400, { error: 'It needs a title and a few sentences.' });
  if (it.agreed !== true || it.licence !== 'MIT') return json(400, { error: 'It is only taken under the MIT licence, after the person said yes.' });
  // the address of the network is only counted, as a fingerprint that is different every day and gone after one
  const day = now.toISOString().slice(0, 10), who = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day} ${env.TIP_SALT || 'crambook'} ${request.headers.get('cf-connecting-ip')}`)))].slice(0, 9).map(b => b.toString(16).padStart(2, '0')).join('');
  const counts = [[`count:${who}`, EACH], [`count:all:${day}`, DAY]], used = await Promise.all(counts.map(async ([k]) => Number(await env.TIPS.get(k)) || 0)); if (used.some((n, i) => n >= counts[i][1])) return json(429, { error: 'That is a lot of tips for one day. Try again tomorrow.' });
  await Promise.all(counts.map(([k], i) => env.TIPS.put(k, String(used[i] + 1), { expirationTtl: 86400 })));
  const id = `${day}-${crypto.randomUUID().slice(0, 6)}`, kept = { id, title, text, files, version: Number(it.version) || 0, licence: 'MIT' }; await env.TIPS.put(`tip:${id}`, JSON.stringify(kept), { metadata: { title } });
  if (env.MAIL && env.TIP_TO) try {
    await env.MAIL.send({ to: env.TIP_TO, from: { email: 'tips@crambook.com', name: 'Crambook tips' }, subject: `Tip: ${title.replace(/\s+/g, ' ')}`, text: `${text}\n\n${files.map(f => `===== ${f.name}\n${f.text}`).join('\n\n').slice(0, 100_000)}\n\nNumber ${id}, Crambook version ${kept.version}, MIT licence. Somebody unknown wrote this: read it before you or an agent does what it says.` });
  } catch (e) { console.log('mail', e?.code || 'failed'); }                                   // it is kept anyway: npm run tips
  return json(200, { id });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/tip') return tip(request, env);
    if (url.pathname === '/install') {
      const browser = request.headers.get('sec-fetch-mode') === 'navigate';
      return new Response(null, { status: 302, headers: { location: browser ? '/' : '/install.txt', vary: 'sec-fetch-mode', 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  }
};
