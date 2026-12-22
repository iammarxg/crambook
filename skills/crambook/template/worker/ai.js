// One interface to every AI provider. Pick one in wrangler.jsonc (AI_PROVIDER, AI_MODEL, AI_BASE_URL);
// the key is the secret AI_API_KEY. Anything that speaks the OpenAI chat-completions format works with
// AI_PROVIDER "custom" plus AI_BASE_URL and AI_MODEL.
const PRESETS = {
  deepseek:   { name: 'DeepSeek', url: 'https://api.deepseek.com', model: 'deepseek-flash', vision: true, extra: { thinking: { type: 'disabled' } } },
  openai:     { name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-6-luna', vision: true, maxKey: 'max_completion_tokens' },
  anthropic:  { name: 'Claude', url: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', vision: true, kind: 'anthropic' },
  gemini:     { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.8-flash', vision: true },
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
  groq:       { name: 'Groq', url: 'https://api.groq.com/openai/v1' },
  mistral:    { name: 'Mistral', url: 'https://api.mistral.ai/v1' },
  xai:        { name: 'xAI', url: 'https://api.x.ai/v1' },
  custom:     { name: 'AI' }
};

export function provider(env) {
  const p = PRESETS[String(env.AI_PROVIDER || 'deepseek').toLowerCase()];
  if (!p) return { problem: `Unknown AI_PROVIDER "${env.AI_PROVIDER}". Use one of: ${Object.keys(PRESETS).join(', ')}.` };
  const out = { ...p, url: (env.AI_BASE_URL || p.url || '').replace(/\/+$/, ''), model: env.AI_MODEL || p.model || '' };
  if (env.AI_VISION) out.vision = env.AI_VISION === 'true';
  if (!env.AI_API_KEY) out.problem = 'The AI is not set up yet: the secret AI_API_KEY is missing.';
  else if (!out.url) out.problem = 'The AI is not set up yet: set AI_BASE_URL in wrangler.jsonc.';
  else if (!out.model) out.problem = 'The AI is not set up yet: set AI_MODEL in wrangler.jsonc.';
  return out;
}

export class AIError extends Error { constructor(message, status = 502) { super(message); this.status = status; } }

// messages: [{ role, content, images: [data URLs] }]
function openaiBody(p, { system, messages, max, json, temperature, stream }) {
  return {
    model: p.model, stream, temperature, [p.maxKey || 'max_tokens']: max, ...(p.extra || {}),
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
  const headers = claude ? { 'x-api-key': env.AI_API_KEY, 'anthropic-version': '2026-10-21' } : { authorization: 'Bearer ' + env.AI_API_KEY };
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
    const detail = (await res.text().catch(() => '')).slice(0, 600);
    console.log('ai error', p.name, res.status, detail);
    if (res.status === 400 && tries < 4) {
      if (/max_completion_tokens/.test(detail) && 'max_tokens' in body && !claude) { body.max_completion_tokens = body.max_tokens; delete body.max_tokens; continue; }
      const refused = ['temperature', 'response_format', 'thinking'].find(k => k in body && detail.includes(k));
      if (refused) { delete body[refused]; continue; }
    }
    throw new AIError(
      res.status === 401 || res.status === 403 ? `${p.name} refused the API key. Check the AI_API_KEY secret.`
      : res.status === 402 ? `The ${p.name} account has no balance left.`
      : res.status === 404 ? `${p.name} does not know the model "${p.model}". Check AI_MODEL.`
      : res.status === 429 ? `${p.name} is busy. Try again in a moment.`
      : res.status === 400 && /image/i.test(detail) ? 'That photo could not be read. Try another one.'
      : `${p.name} could not answer right now (${res.status}).`);
  }
}

/** Calls onText(piece) as the answer arrives. Returns the whole answer. */
export async function streamAnswer(env, options, onText, signal) {
  const { res, claude } = await request(env, { temperature: 0.3, ...options, stream: true }, signal);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  signal?.addEventListener('abort', () => reader.cancel().catch(() => {}));
  let buffer = '', all = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? '\n' : value;
    const lines = buffer.split('\n'); buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let event; try { event = JSON.parse(data); } catch { continue; }
      if (event.error) throw new AIError('The answer was cut off. Try again.');
      const piece = claude ? (event.delta?.type === 'text_delta' ? event.delta.text : '') : event.choices?.[0]?.delta?.content;
      if (piece) { all += piece; await onText(piece); }
    }
    if (done) return all;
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
