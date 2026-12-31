// One interface to every AI provider. settings.json says which one; the key is the secret AI_API_KEY on the server, or the
// student's own key in their browser. Anything that speaks the OpenAI chat-completions format works as "custom" with a baseUrl.
// The variables AI_PROVIDER, AI_MODEL, AI_BASE_URL and AI_VISION on a server win over settings.json.
import { SETTINGS } from './settings.js';
// web: false    the service doesn't let web pages call it, so it only works with one shared key on a server (measured on 2026-12-31 with a request from another address)
// session       it wants a header that stays the same for one conversation. It is made here: nobody is ever asked for more than a key
// think         how to ask for little or no thinking before the answer: students wait for the first word, and thinking is paid like an answer
// room          a model that thinks anyway gets this many times the length, or it would stop before it wrote anything
// list          its name on models.dev, where scripts/models.mjs finds its models and prices
// note          what the owner of the site must know before choosing it. site.mjs prints it
const PERSONAL = 'OpenCode\u2019s terms only allow your own use, \u201cnot \u2026 for the benefit of any third party\u201d. That is fine for a site that only you open. For a site that classmates use too, choose another AI.';
export const PRESETS = {
  deepseek:   { name: 'DeepSeek', keys: 'https://platform.deepseek.com/api_keys', url: 'https://api.deepseek.com', model: 'deepseek-flash', vision: true, think: { thinking: { type: 'disabled' } }, list: 'deepseek' },
  openai:     { name: 'OpenAI', keys: 'https://platform.openai.com/api-keys', url: 'https://api.openai.com/v1', model: 'gpt-6-luna', vision: true, maxKey: 'max_completion_tokens', list: 'openai' },
  anthropic:  { name: 'Claude', keys: 'https://platform.claude.com/settings/keys', url: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', vision: true, kind: 'anthropic', list: 'anthropic' },
  gemini:     { name: 'Gemini', keys: 'https://aistudio.google.com/apikey', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.8-flash', vision: true, list: 'google' },
  xai:        { name: 'xAI', keys: 'https://console.x.ai', url: 'https://api.x.ai/v1', room: 3, list: 'xai' },
  mistral:    { name: 'Mistral', keys: 'https://console.mistral.ai/api-keys', url: 'https://api.mistral.ai/v1', room: 3, list: 'mistral' },
  moonshot:   { name: 'Kimi', keys: 'https://platform.kimi.ai/console/api-keys', url: 'https://api.moonshot.ai/v1', room: 3, list: 'moonshotai' },
  zai:        { name: 'Z.ai', keys: 'https://z.ai/manage-apikey/apikey-list', url: 'https://api.z.ai/api/paas/v4', web: false, room: 3, think: { thinking: { type: 'disabled' } }, list: 'zai' },
  qwen:       { name: 'Qwen', keys: 'https://modelstudio.console.alibabacloud.com/', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', room: 3, think: { enable_thinking: false }, list: 'alibaba' },
  minimax:    { name: 'MiniMax', keys: 'https://platform.minimax.io/console/keys', url: 'https://api.minimax.io/v1', room: 3, list: 'minimax' },
  cohere:     { name: 'Cohere', keys: 'https://dashboard.cohere.com/api-keys', url: 'https://api.cohere.ai/compatibility/v1', room: 3, list: 'cohere' },
  // many models behind one key
  openrouter: { name: 'OpenRouter', keys: 'https://openrouter.ai/settings/keys', url: 'https://openrouter.ai/api/v1', many: true, room: 3, think: { reasoning: { effort: 'low' } }, list: 'openrouter' },
  vercel:     { name: 'Vercel AI Gateway', keys: 'https://vercel.com/ai-gateway', url: 'https://ai-gateway.vercel.sh/v1', many: true, room: 3, list: 'vercel' },
  opencode:   { name: 'OpenCode', keys: 'https://opencode.ai/console', url: 'https://opencode.ai/inference/openai/v1', many: true, web: false, session: true, room: 3, list: 'opencode', note: PERSONAL },
  'opencode-go': { name: 'OpenCode Go', keys: 'https://opencode.ai/console', url: 'https://opencode.ai/inference/go/openai/v1', many: true, web: false, session: true, room: 3, list: 'opencode-go', note: PERSONAL },
  huggingface: { name: 'Hugging Face', keys: 'https://huggingface.co/settings/tokens', url: 'https://router.huggingface.co/v1', many: true, room: 3, list: 'huggingface' },
  together:   { name: 'Together AI', keys: 'https://api.together.ai/settings/api-keys', url: 'https://api.together.xyz/v1', many: true, room: 3, list: 'togetherai' },
  fireworks:  { name: 'Fireworks', keys: 'https://app.fireworks.ai/settings/users/api-keys', url: 'https://api.fireworks.ai/inference/v1', many: true, room: 3, list: 'fireworks-ai' },
  deepinfra:  { name: 'DeepInfra', keys: 'https://deepinfra.com/dash/keys', url: 'https://api.deepinfra.com/v1/openai', many: true, room: 3, list: 'deepinfra' },
  groq:       { name: 'Groq', keys: 'https://console.groq.com/keys', url: 'https://api.groq.com/openai/v1', many: true, room: 3, list: 'groq' },
  cerebras:   { name: 'Cerebras', keys: 'https://cloud.cerebras.ai', url: 'https://api.cerebras.ai/v1', many: true, room: 3, list: 'cerebras' },
  custom:     { get name() { try { return new URL(SETTINGS.baseUrl).hostname.replace(/^(api|www)\./, ''); } catch { return 'your AI service'; } }, room: 3 }
};
/** The models a site offers for a provider: one name in settings.json, or a list. The first one is used unless a student picks another. */
export const modelsOf = id => [SETTINGS.models?.[id] ?? PRESETS[id]?.model ?? []].flat().filter(Boolean);

export function provider(env) {
  const id = String(env.AI_PROVIDER || SETTINGS.providers[0] || 'deepseek').toLowerCase(), p = PRESETS[id];
  if (!p) return { problem: `Unknown AI provider "${id}". Use one of: ${Object.keys(PRESETS).join(', ')}.` };
  const out = { ...p, id, url: (env.AI_BASE_URL || p.url || SETTINGS.baseUrl || '').replace(/\/+$/, ''), model: env.AI_MODEL || modelsOf(id)[0] || '' };
  const photos = env.AI_VISION || (SETTINGS.photos === 'on' ? 'true' : SETTINGS.photos === 'off' ? 'false' : '');
  if (photos) out.vision = photos === 'true';
  if (!env.AI_API_KEY) out.problem = 'The AI is not set up yet: the secret AI_API_KEY is missing.';
  else if (!out.url) out.problem = 'The AI is not set up yet: set baseUrl in settings.json.';
  else if (!out.model) out.problem = `The AI is not set up yet: set a model for "${id}" in settings.json.`;
  return out;
}

export class AIError extends Error { constructor(message, status = 502) { super(message); this.status = status; } }

// messages: [{ role, content, images: [data URLs] }]
function openaiBody(p, { system, messages, max, json, temperature, stream }) {
  return {
    model: p.model, stream, temperature, [p.maxKey || 'max_tokens']: max * (p.room || 1), ...(p.think || {}),
    ...(json ? { response_format: { type: 'json_object' } } : {}),
    messages: [...system.map(content => ({ role: 'system', content })), ...messages.map(m => ({
      role: m.role,
      content: m.images?.length ? [{ type: 'text', text: m.content || 'What does this show?' }, ...m.images.map(url => ({ type: 'image_url', image_url: { url } }))] : m.content
    }))]
  };
}
function anthropicBody(p, { system, messages, max, stream }) {
  return {
    model: p.model, stream, max_tokens: max,
    // the course material is the first block and never changes, so it is cached
    system: system.map((text, i) => ({ type: 'text', text, ...(i === 0 ? { cache_control: { type: 'ephemeral' } } : {}) })),
    messages: messages.map(m => ({
      role: m.role,
      content: m.images?.length ? [...m.images.map(u => { const [, type, data] = u.match(/^data:([^;]+);base64,(.*)$/); return { type: 'image', source: { type: 'base64', media_type: type, data } }; }),
        { type: 'text', text: m.content || 'What does this show?' }] : m.content
    }))
  };
}

async function request(env, options, signal) {
  const p = provider(env);
  if (p.problem) throw new AIError(p.problem, 503);
  const claude = p.kind === 'anthropic';
  const body = claude ? anthropicBody(p, options) : openaiBody(p, options);
  const headers = claude ? { 'x-api-key': env.AI_API_KEY, 'anthropic-version': '2026-10-21', ...(env.OWN_KEY ? { 'anthropic-dangerous-direct-browser-access': 'true' } : {}) } : { authorization: 'Bearer ' + env.AI_API_KEY, ...(p.session ? { 'x-opencode-session': 'ses_' + (options.talk || crypto.randomUUID()).replace(/[^\w-]/g, ''), 'user-agent': 'crambook/10' } : {}) };
  // Providers differ in which optional settings a model takes. If one is refused, drop it and try again.
  for (let tries = 0; ; tries++) {
    let res;
    try {
      res = await fetch(p.url + (claude ? '/messages' : '/chat/completions'), { method: 'POST', signal, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new AIError(`Could not reach ${p.name}. Try again in a moment.`);
    }
    if (res.ok) return { res, claude };
    const detail = (await res.text().catch(() => '')).slice(0, 50_000); let said = {}; try { const e = JSON.parse(detail); said = [e].flat()[0]?.error || e || {}; } catch { /* not JSON */ }
    // some services send the whole question back, and some the key. So only the short names of the error are written down
    const short = v => (typeof v === 'string' || typeof v === 'number') && /^[\w.\-[\]]{1,60}$/.test(v) && !String(v).includes(env.AI_API_KEY) ? String(v) : ''; console.log('ai error', p.name, res.status, [said.code, said.type, said.status, said.param].map(short).filter(Boolean).join(' '));
    if ((res.status === 400 || res.status === 422) && tries < 4) {
      if (/max_completion_tokens/.test(detail) && 'max_tokens' in body && !claude) { body.max_completion_tokens = body.max_tokens; delete body.max_tokens; continue; }
      const refused = ['temperature', 'response_format', 'enable_thinking', 'thinking', 'reasoning'].find(k => k in body && detail.includes(k));
      if (refused) { delete body[refused]; continue; }
    }
    // only what the service itself says about it: some send the question back, and that can be about API keys
    const about = [said.code, said.type, said.status, said.message || (said.error && String(said.error)) || (Object.keys(said).length ? '' : detail)].join(' ').slice(0, 300);
    const refusedKey = res.status === 401 || (res.status === 400 && /api.?key[^.]{0,40}(invalid|incorrect|wrong|expired|not (valid|found|correct))|(invalid|incorrect|wrong|expired|unknown)[^.]{0,20}api.?key/i.test(about));
    const OWNER = 'Please tell the owner of this site.', others = env.OWN_KEY && (p.many || modelsOf(p.id).length > 1);          // a student can change their own key and model, and nothing else
    throw new AIError(
      refusedKey ? (env.OWN_KEY ? `${p.name} refused your key. Check it, or put in a new one.` : `${p.name} refused the key of this site. ${OWNER}`)
      : res.status === 403 ? `${p.name} did not allow this. The key may be limited, or ${p.name} may not be available in this country.`
      : res.status === 402 ? env.OWN_KEY ? `Your ${p.name} account has no credit left. Add some there, or put in another key.` : `The ${p.name} account of this site has no credit left. ${OWNER}`
      : res.status === 404 ? `${p.name} does not know the model "${p.model}". ${others ? 'Press the key at the top and choose another one.' : OWNER}`
      : res.status === 429 ? `${p.name} is busy. Try again in a moment.`
      : res.status === 400 && /image/i.test(detail) ? 'That photo could not be read. Try another one.'
      : `${p.name} could not answer right now (${res.status}). Try again in a moment.`, refusedKey ? 401 : 502);
  }
}

/** Calls onText(piece) as the answer arrives. Returns the whole answer. */
export async function streamAnswer(env, options, onText, signal) {
  const { res, claude } = await request(env, { temperature: 0.3, ...options, stream: true }, signal);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  signal?.addEventListener('abort', () => reader.cancel().catch(() => {}));
  let buffer = '', all = '', full = false, ended = false, barred = false;                 // full: the model used up its length. ended: it said that it is done
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? '\n' : value;
    const lines = buffer.split('\n'); buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') ended = true; if (!data || data === '[DONE]') continue;
      let event; try { event = JSON.parse(data); } catch { continue; }
      if (event.error) throw new AIError('The answer was cut off. Try again.');
      const reason = String(event.choices?.[0]?.finish_reason || event.delta?.stop_reason || ''); if (/filter|safety|error|recitation|refusal|blocked/i.test(reason)) barred = true;
      if (event.choices?.[0]?.finish_reason || event.type === 'message_stop') ended = true;
      if (event.choices?.[0]?.finish_reason === 'length' || event.delta?.stop_reason === 'max_tokens') full = true;
      const piece = claude ? (event.delta?.type === 'text_delta' ? event.delta.text : '') : event.choices?.[0]?.delta?.content;
      if (piece) { all += piece; await onText(piece); }
    }
    if (done) { if (!all && full) throw new AIError('The AI thought for so long that no answer was left. Ask something shorter, or tell the owner of this site to choose a model that thinks less.');
      if (barred && !signal?.aborted) throw new AIError(`${provider(env).name} stopped this answer. Ask in other words.`);
      if (all && (full || !ended) && !signal?.aborted) throw new AIError(full ? 'The answer was too long and stops here. Ask it to go on.' : 'The answer was cut off. Ask it to go on.'); return all; }
  }
}

/** One JSON object back, or null when the model did not write valid JSON. */
export async function askJSON(env, options) {
  const { res, claude } = await request(env, { temperature: 0.7, ...options, stream: false, json: true });
  const data = await res.json().catch(() => null);
  const raw = claude ? data?.content?.find(b => b.type === 'text')?.text : data?.choices?.[0]?.message?.content;
  const text = String(raw || '');
  try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { return null; }
}
