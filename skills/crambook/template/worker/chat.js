// Turns what the page sends into a safe request for the AI, and checks what the AI sends back.
import { MATERIAL, CHAT, QUIZ, GRADE } from './prompts.js';
import { COURSE } from './knowledge.js';
import { provider } from './ai.js';

export const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const images = v => (Array.isArray(v) ? v : []).filter(u => typeof u === 'string' && u.length < 4_000_000 && IMAGE.test(u)).slice(0, 4);

export function chatOptions(env, body) {
  const vision = provider(env).vision;
  let photos = 4;                                         // only the newest photos are sent again
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-16)
    .map(m => ({ role: m.role, content: m.content.slice(0, 6000), images: m.role === 'user' && vision ? images(m.images) : [] }))
    .reverse().map(m => { m.images = m.images.slice(0, photos); photos -= m.images.length; return m; }).reverse()
    .filter(m => m.content.trim() || m.images.length);
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages.at(-1).role !== 'user') return null;
  const picked = text(body.selection, 3000).trim();
  if (picked) messages.at(-1).content = `[I highlighted: """${picked}"""]\n\n${messages.at(-1).content || 'Explain this.'}`;
  const page = `The student is on: ${text(body.page, 200) || 'the site'}.\nWhat that page shows:\n${text(body.context, 12000) || '(nothing)'}${body.around ? `\n\nAround the highlight:\n${text(body.around, 2000)}` : ''}`;
  return { system: [MATERIAL, CHAT, page], messages, max: 2500, talk: text(body.talk, 40) };
}

/* ---------- practice questions ---------- */
export const TYPES = ['tf', 'mcq', 'multi', 'fill', 'match', 'calc', 'short'];
const TOPICS = new Map(COURSE.topics.map(t => [t.id, t.title]));

/** Works out + - * / and brackets. Never runs code. */
export function arithmetic(source) {
  const tokens = String(source).replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/,/g, '').match(/\d+(?:\.\d+)?|[-+*/()]|\S/g) || [];
  let i = 0;
  const atom = () => {
    const t = tokens[i++];
    if (t === '-') return -atom();
    if (t === '(') { const v = sum(); if (tokens[i++] !== ')') throw 0; return v; }
    if (!/^\d/.test(t || '')) throw 0;
    return Number(t);
  };
  const product = () => { let v = atom(); while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * atom() : v / atom(); return v; };
  const sum = () => { let v = product(); while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product(); return v; };
  try { const v = sum(); return i === tokens.length && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null; } catch { return null; }
}

export function cleanQuestion(q) {
  if (!q || !TYPES.includes(q.type) || !text(q.q, 1).trim()) return null;
  const out = { type: q.type, q: text(q.q, 1500), why: text(q.why, 1200), topic: TOPICS.has(q.topic) ? q.topic : '' };
  const list = (v, n, max) => (Array.isArray(v) ? v : []).slice(0, n).map(x => text(String(x ?? ''), max)), empty = s => !s.trim();
  if (q.type === 'tf') { const answer = { true: true, false: false }[String(q.answer).toLowerCase()]; if (answer === undefined) return null; out.answer = answer; }
  if (q.type === 'mcq' || q.type === 'multi') {
    out.options = list(q.options, 6, 400);
    // some models write "A) …" in front of every option, or give the letter or the words of the right one instead of its number
    if (out.options.every((o, i) => new RegExp(`^\\(?${'ABCDEF'[i]}[).:]\\s+\\S`).test(o))) out.options = out.options.map(o => o.replace(/^\(?[A-F][).:]\s+/, ''));
    if (out.options.length < 2 || out.options.some(empty) || new Set(out.options).size !== out.options.length) return null;
    const place = v => { const s = String(v ?? '').trim(), n = /^\d+$/.test(s) ? Number(s) : out.options.includes(s) ? out.options.indexOf(s) : /^[A-F]\)?$/i.test(s) ? 'ABCDEF'.indexOf(s[0].toUpperCase()) : -1; return n < out.options.length ? n : -1; };
    out.answer = q.type === 'mcq' ? place(q.answer) : [...new Set(Array.isArray(q.answer) ? q.answer.map(place) : [])];
    if (q.type === 'mcq' ? out.answer < 0 : out.answer.length < 2 || out.answer.includes(-1)) return null;
  }
  if (q.type === 'fill') { out.text = text(q.text, 2000); if (!/\[\[(?:[^[\]]|\[[^[\]]*\])+\]\]/.test(out.text) || /\[\[\s*(?:\||\]\])/.test(out.text)) return null; }
  if (q.type === 'match') {
    out.rows = (Array.isArray(q.rows) ? q.rows : []).slice(0, 6).filter(r => Array.isArray(r) && r.length > 1).map(r => list(r, 2, 400)).filter(r => !r.some(empty));
    out.choices = [...new Set([...list(q.choices, 10, 200), ...out.rows.map(r => r[1])])].filter(c => !empty(c));
    if (out.rows.length < 2) return null;
  }
  if (q.type === 'calc') {
    out.parts = (Array.isArray(q.parts) ? q.parts : []).slice(0, 5).map(p => ({ label: text(p?.label, 120), expr: text(p?.expr, 200), pre: text(p?.pre, 6), unit: text(p?.unit, 20), answer: arithmetic(p?.expr) }));
    if (!out.parts.length || out.parts.some(p => p.answer === null || !p.label)) return null;
  }
  if (q.type === 'short') {
    out.model = text(q.model, 3000); out.points = list(q.points, 8, 300).filter(p => !empty(p)); out.marks = Math.min(10, Math.max(1, Number(q.marks) || 2));
    if (!out.model.trim()) return null;
  }
  return out;
}

export function quizOptions(body) {
  const count = Math.min(10, Math.max(1, Number(body.count) || 5));
  const types = (Array.isArray(body.types) ? body.types : []).filter(t => TYPES.includes(t));
  const topics = [...new Set(Array.isArray(body.topics) ? body.topics : [])].filter(t => TOPICS.has(t));               // several chapters can be ticked at once
  const lines = (v, n) => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string').slice(-n).map(x => '- ' + x.slice(0, 200)).join('\n');
  const ask = [`Write ${count} question${count > 1 ? 's' : ''}.`,
    body.custom ? `Topic asked for by the student: ${text(body.custom, 200)}` : topics.length ? `Cover: ${topics.map(t => `${TOPICS.get(t)} (${t})`).join('; ')}` : 'Cover the most important topics of the course.',
    types.length ? `Use only these types: ${types.join(', ')}.` : COURSE.similarity === 'none' ? 'Mix the types.' : 'Mix the types the way the past papers do.',
    body.like ? `Write new versions of this past-paper section: same skills, same style and difficulty, new numbers or details:\n${text(body.like, 6000)}` : '',
    lines(body.missed, 12) && `The student got these wrong. Test the same ideas in a new way:\n${lines(body.missed, 12)}`,
    lines(body.seen, 40) && `Already seen:\n${lines(body.seen, 40)}`, 'Reply with the JSON object only.'].filter(Boolean).join('\n\n');
  /** What was asked for: the AI sometimes adds other topics or types. With one topic there is no doubt where a question without one belongs. */
  const fits = q => { if (!q.topic && topics.length === 1) q.topic = topics[0]; return (!topics.length || topics.includes(q.topic)) && (!types.length || types.includes(q.type)); };
  return { count, fits, options: { system: [MATERIAL, QUIZ], messages: [{ role: 'user', content: ask }], max: 6000, temperature: 0.8 } };
}

/* ---------- marking ---------- */
export function gradeOptions(env, body) {
  const photo = provider(env).vision ? images(body.images).slice(0, 2) : [];
  const answer = text(body.answer, 6000).trim();
  if (!answer && !photo.length) return null;
  const marks = Math.min(20, Math.max(0.25, Number(body.marks) || 2));
  const points = (Array.isArray(body.points) ? body.points : []).slice(0, 10).map(p => '- ' + text(p, 300)).join('\n');
  return { marks, options: { system: [MATERIAL, GRADE], max: 900, temperature: 0.1, messages: [{ role: 'user', images: photo,
    content: `Question:\n${text(body.q, 3000)}\n\nModel answer:\n${text(body.model, 4000)}\n\nWhat earns marks:\n${points || '(use the model answer)'}\n\nMarks available: ${marks}\n\nThe student's answer:\n"""${answer || '(see the photo)'}"""` }] } };
}
export function cleanGrade(g, marks) {
  // a missing score is not zero: null, "" and false would all become 0
  if (!g || !(typeof g.score === 'number' || (typeof g.score === 'string' && g.score.trim())) || !Number.isFinite(Number(g.score))) return null;
  const step = marks >= 1 && Number.isInteger(marks * 2) ? 2 : 4;                    // the same steps as earned() in data.js
  const list = v => (Array.isArray(v) ? v : []).slice(0, 8).map(x => text(String(x), 300)).filter(Boolean);
  return { score: Math.min(marks, Math.round(Math.max(0, Number(g.score)) * step) / step), max: marks, got: list(g.got), missing: list(g.missing), tip: text(g.tip, 400) };
}
