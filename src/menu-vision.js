/**
 * Menu photo → text → dishes.
 *
 * Two readers, tried in order:
 *   1. a vision model, when the deployment has a key (best on angled, hand-written
 *      and non-Latin menus, and it returns structured rows);
 *   2. local OCR with the traineddata in assets/ocr (no key, no network, no data
 *      leaving the machine).
 * Either way the text goes through the same parser, so the risk matrix below is
 * computed by one code path and can be traced back to the line it came from.
 */

import { ocrMenuImage } from './ocr.js';
import { parseMenu, detectLanguage } from './menu-parser.js';

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const EXTRACTION_PROMPT = `You are reading a photograph of a restaurant menu.
Return ONLY JSON of this shape:
{"language":"BCP-47 tag or 'unknown'","currency":"symbol or code or ''","dishes":[{"name":"dish name exactly as printed","english":"English meaning or same","price":number or null}]}
Rules:
- Copy names exactly as printed, including original script. Never invent a dish.
- One entry per dish or drink. Skip section headers, opening hours, addresses, phone numbers, tax lines and slogans.
- If a price is printed, put the number only. If none, null.
- If the image is not a menu, return {"language":"unknown","currency":"","dishes":[]}.`;

export function visionStatus(env = process.env) {
  return {
    openai: Boolean(env.OPENAI_API_KEY),
    gemini: Boolean(env.GEMINI_API_KEY || env.GOOGLE_API_KEY),
    model: env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
    geminiModel: env.GEMINI_VISION_MODEL || 'gemini-2.0-flash'
  };
}

function dataUrl(buffer, mime = 'image/jpeg') {
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

async function toJpeg(buffer) {
  // Keep the upload small enough for a vision API without losing menu text.
  const sharp = (await import('sharp')).default;
  return sharp(buffer, { failOn: 'none' }).rotate().resize({ width: 1568, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
}

async function readWithOpenAI(buffer, { apiKey, model }) {
  const jpeg = await toJpeg(buffer);
  const res = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: dataUrl(jpeg, 'image/jpeg'), detail: 'high' } }
        ]
      }]
    }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!res.ok) throw new Error(`OpenAI vision HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content || '{}';
  return JSON.parse(content);
}

async function readWithGemini(buffer, { apiKey, model }) {
  const jpeg = await toJpeg(buffer);
  const res = await fetch(`${GEMINI_URL}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: EXTRACTION_PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: jpeg.toString('base64') } }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' }
    }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!res.ok) throw new Error(`Gemini vision HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}';
  return JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim());
}

/** Vision output → the same "one dish per line" text local OCR produces. */
export function visionRowsToText(rows = []) {
  return rows
    .filter((r) => r && r.name)
    .map((r) => `${String(r.name).trim()}${r.price != null && r.price !== '' ? ` ${r.price}` : ''}`)
    .join('\n');
}

export async function extractMenuFromImage(buffer, opts = {}) {
  const env = opts.env || process.env;
  const status = visionStatus(env);
  const started = Date.now();
  const prefer = opts.provider || 'auto'; // 'auto' | 'openai' | 'gemini' | 'ocr'
  const attempts = [];

  const tryVision = async (name, fn, apiKey) => {
    if (!apiKey) throw new Error(`${name}: no api key`);
    const rows = await fn(buffer, { apiKey, model: name === 'openai' ? status.model : status.geminiModel });
    const text = visionRowsToText(rows.dishes || []);
    if (!text.trim()) throw new Error(`${name}: model found no dishes`);
    const parsed = parseMenu(text, { language: rows.language && rows.language !== 'unknown' ? rows.language : opts.language });
    return {
      ...parsed,
      text,
      source: `${name}-vision`,
      provider: name,
      currency: rows.currency || parsed.currency,
      ms: Date.now() - started,
      attempts
    };
  };

  const order = prefer === 'auto'
    ? [...(status.openai ? ['openai'] : []), ...(status.gemini ? ['gemini'] : []), 'ocr']
    : [prefer];

  for (const name of order) {
    try {
      if (name === 'openai') return await tryVision('openai', readWithOpenAI, env.OPENAI_API_KEY);
      if (name === 'gemini') return await tryVision('gemini', readWithGemini, env.GEMINI_API_KEY || env.GOOGLE_API_KEY);
      const ocr = await ocrMenuImage(buffer, { language: opts.language || 'auto' });
      const parsed = parseMenu(ocr.text, { language: opts.language && opts.language !== 'auto' ? opts.language : undefined });
      attempts.push({ provider: 'ocr', ok: true, confidence: ocr.confidence });
      return {
        ...parsed,
        text: ocr.text,
        source: 'local-ocr',
        provider: 'tesseract',
        confidence: ocr.confidence,
        ocrPasses: ocr.passes,
        ms: Date.now() - started,
        attempts
      };
    } catch (err) {
      attempts.push({ provider: name, ok: false, error: String(err.message || err) });
    }
  }

  return {
    dishes: [],
    lines: [],
    text: '',
    source: 'failed',
    provider: null,
    language: opts.language || 'unknown',
    stats: { lines: 0, dishes: 0, matched: 0, unverified: 0 },
    ms: Date.now() - started,
    attempts
  };
}

/** Pasted text uses the same path minus the picture. */
export function extractMenuFromText(text, opts = {}) {
  const parsed = parseMenu(text, { language: opts.language });
  return {
    ...parsed,
    text,
    source: 'pasted-text',
    provider: 'text',
    confidence: null,
    ms: 0,
    attempts: []
  };
}

export { detectLanguage };
