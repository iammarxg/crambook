// Shared chats: a 5-character code opens the same chat, live, on every device. One Durable Object per code.
// Everything stored is rebuilt from plain text here, so nobody can put markup on someone else's screen.
import { streamAnswer } from './ai.js';
import { chatOptions, text } from './chat.js';
import { spend, limitText } from './limits.js';

const IDLE = 14 * 86400e3, MAX_ITEMS = 300;
const newId = () => crypto.randomUUID().slice(0, 13);

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.live = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.table();
  }
  table() { this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS items (seq INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL)'); }
  items() { return this.ctx.storage.sql.exec('SELECT body FROM items ORDER BY seq').toArray().map(r => JSON.parse(r.body)); }
  add(item) { this.ctx.storage.sql.exec('INSERT INTO items (body) VALUES (?)', JSON.stringify(item)); return item; }
  sockets() { return this.ctx.getWebSockets().filter(ws => ws.readyState === 1); }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch { /* gone */ } }
  tell(msg) { for (const ws of this.sockets()) this.send(ws, msg); }
  async touch() { await this.ctx.storage.setAlarm(Date.now() + IDLE); }

  async fetch(request) {
    const url = new URL(request.url), meta = await this.ctx.storage.get('meta');
    if (url.pathname === '/create') {
      if (meta) return Response.json({ ok: false });
      const body = await request.json();
      this.table();                                    // a chat that ended took its table with it
      await this.ctx.storage.put('meta', { owner: request.headers.get('x-who'), created: Date.now() });
      for (const m of (Array.isArray(body.items) ? body.items : []).slice(-60)) {
        if ((m?.role === 'user' || m?.role === 'assistant') && text(m.content, 1)) this.add({ id: newId(), role: m.role, content: text(m.content, 12000), ...(m.role === 'user' ? { by: request.headers.get('x-by') } : {}) });
      }
      await this.touch();
      return Response.json({ ok: true });
    }
    if (url.pathname === '/exists') return Response.json({ ok: !!meta });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!meta) { this.send(server, { t: 'gone' }); server.close(4404, 'gone'); return new Response(null, { status: 101, webSocket: client }); }
    const who = JSON.parse(request.headers.get('x-person'));
    server.serializeAttachment(who);
    this.send(server, { t: 'init', you: who.by, owner: meta.owner === who.id, items: this.items(), live: this.live?.told ? { id: this.live.id, text: this.live.text } : null });          // told: the question was allowed, and the others know of the answer
    this.tell({ t: 'online', n: this.sockets().length });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 60_000) return;
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const who = ws.deserializeAttachment(), meta = await this.ctx.storage.get('meta');
    if (!meta) return this.send(ws, { t: 'gone' });
    if (msg.t === 'stop') this.live?.stop.abort();
    if (msg.t === 'end' && meta.owner === who.id) {
      this.live?.stop.abort();
      this.tell({ t: 'gone' });
      for (const s of this.ctx.getWebSockets()) try { s.close(4404, 'gone'); } catch { /* closed */ }
      await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
    }
    if (msg.t === 'ask') await this.ask(ws, who, msg);
  }

  async ask(ws, who, msg) {
    const no = error => this.send(ws, { t: 'no', error });
    const content = text(msg.content, 6000).trim();
    if (!content) return;
    if (this.live) return no('An answer is being written. Send yours when it finishes.');
    const items = this.items();
    if (items.length >= MAX_ITEMS) return no('This shared chat is full. Start a new one.');
    const live = this.live = { id: newId(), text: '', stop: new AbortController() };
    try {
      const limited = await spend(this.env, who);
      if (limited) return no(limitText(limited));
      const mine = this.add({ id: newId(), role: 'user', content, by: who.by, ...(msg.selection ? { selection: text(msg.selection, 3000) } : {}) });
      this.tell({ t: 'add', item: mine });
      live.told = true; this.tell({ t: 'live', id: live.id });
      let error = '';
      try {
        await streamAnswer(this.env, chatOptions(this.env, { ...msg, talk: 'r' + String(this.ctx.id ?? '').slice(0, 32), messages: [...items, mine] }), piece => { live.text += piece; this.tell({ t: 'piece', id: live.id, d: piece }); }, live.stop.signal);
      } catch (e) { if (!live.stop.signal.aborted) error = e.message || 'The answer was cut off. Try again.'; }
      if (!(await this.ctx.storage.get('meta'))) return;      // the chat was ended meanwhile
      if (live.text) this.add({ id: live.id, role: 'assistant', content: live.text, ...(error ? { cut: true } : {}) });
      this.tell({ t: 'done', id: live.id, error });
      await this.touch();
    } finally { this.live = null; }
  }
  webSocketClose(ws) { try { ws.close(1000); } catch { /* closed */ } this.tell({ t: 'online', n: this.sockets().filter(s => s !== ws).length }); }
  webSocketError(ws) { this.webSocketClose(ws); }
  async alarm() { this.tell({ t: 'gone' }); await this.ctx.storage.deleteAll(); }
}
