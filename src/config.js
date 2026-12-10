/**
 * Configuration, read once and reported honestly to the UI.
 *
 * The app has three levels of capability and says which one it is in:
 *   demo   — no Twilio credentials: the call runs in the browser over the same
 *            ConversationRelay protocol, and nothing is dialled;
 *   live   — Twilio credentials present: `POST /api/call` places a real call;
 *   vision — an OpenAI/Gemini key changes photo reading from local OCR to a
 *            vision model, which is better on handwritten and angled menus.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(env = process.env) {
  const publicUrl = (env.PUBLIC_URL || '').replace(/\/$/, '');
  const twilio = {
    accountSid: env.TWILIO_ACCOUNT_SID || '',
    authToken: env.TWILIO_AUTH_TOKEN || '',
    phoneNumber: env.TWILIO_PHONE_NUMBER || '',
    publicUrl
  };
  const twilioConfigured = Boolean(twilio.accountSid && twilio.authToken && twilio.phoneNumber && publicUrl);
  return {
    root: ROOT,
    port: Number(env.PORT || 8080),
    publicUrl,
    demoBaseUrl: (env.DEMO_BASE_URL || `http://localhost:${env.PORT || 8080}`).replace(/\/$/, ''),
    twilio: { ...twilio, configured: twilioConfigured },
    openai: { apiKey: env.OPENAI_API_KEY || '', model: env.OPENAI_VISION_MODEL || 'gpt-4o-mini' },
    gemini: { apiKey: env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '', model: env.GEMINI_VISION_MODEL || 'gemini-2.0-flash' },
    enforceSignature: env.ENFORCE_TWILIO_SIGNATURE === '1',
    allowInsecureWs: env.ALLOW_INSECURE_WS === '1' || env.NODE_ENV !== 'production',
    maxUploadBytes: Number(env.MAX_UPLOAD_MB || 12) * 1024 * 1024,
    defaultLanguage: env.DEFAULT_LANGUAGE || 'en-US'
  };
}

export function capabilities(config) {
  return {
    twilioConfigured: config.twilio.configured,
    phoneNumber: config.twilio.phoneNumber || null,
    publicUrl: config.publicUrl || null,
    vision: {
      openai: Boolean(config.openai.apiKey),
      gemini: Boolean(config.gemini.apiKey),
      provider: config.openai.apiKey ? 'openai' : config.gemini.apiKey ? 'gemini' : 'local-ocr'
    },
    signatureEnforced: config.enforceSignature,
    mode: config.twilio.configured ? 'live' : 'demo'
  };
}
