/**
 * SafeBite Voice — HTTP + WebSocket server.
 *
 * One process serves the dashboard, the analysis API, the two TwiML webhooks and
 * the ConversationRelay socket. The same socket handler is used by Twilio and by
 * the in-browser simulator, so what a judge hears on a phone call is produced by
 * the exact code path the demo shows on screen.
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';

import { loadConfig, capabilities } from './src/config.js';
import { VENUES, getVenue, DEFAULT_VENUE } from './src/data/menus.js';
import { analyzeMenu, normalizeProfile, applyCallAnswers, LEVELS } from './src/allergy-engine.js';
import { extractMenuFromImage, extractMenuFromText, visionStatus } from './src/menu-vision.js';
import { availableOcrLanguages } from './src/ocr.js';
import { guessVenue } from './src/menu-parser.js';
import { RestaurantCall } from './src/conversation.js';
import { RelaySession, parseIncoming } from './src/relay.js';
import { conversationRelayTwiml, fallbackTwiml, conferenceTwiml, parseActionCallback } from './src/twiml.js';
import { twilioConfig, createCall, redirectCall, validateSignature, paramsFromBody, normalizePhone, TwilioError } from './src/twilio.js';
import { hub } from './src/events.js';
import { translateGuestLine, listPhrases, phraseFor } from './src/translate.js';
import { buildChefCard, renderPng, renderPdf } from './src/chef-card.js';
import { languageOf, LANGUAGES } from './src/i18n.js';
import { store, newId } from './src/store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

export const DEFAULT_PROFILE = [
  { key: 'peanut', severity: 'anaphylaxis' },
  { key: 'shellfish', severity: 'severe' }
];

/** A kitchen we have never spoken to: assume the dangerous case and say so. */
export function assumedKitchen() {
  return {
    fryer: {
      shared: true,
      assumed: true,
      carries: ['wheat', 'peanut', 'shellfish', 'egg'],
      note: { en: 'No kitchen profile yet — assume one fryer for everything until the restaurant says otherwise.', ko: '주방 정보가 없어, 식당이 확인해 줄 때까지 모든 것을 한 기름으로 튀긴다고 가정합니다.' }
    },
    board: {
      shared: true,
      assumed: true,
      carries: ['fish', 'shellfish', 'peanut'],
      note: { en: 'Assume one board for fish, shrimp and herbs.', ko: '생선·새우·허브에 같은 도마를 쓴다고 가정합니다.' }
    },
    wok: {
      shared: true,
      assumed: true,
      carries: ['peanut', 'fish', 'shellfish', 'egg'],
      note: { en: 'Assume one wok, wiped between orders.', ko: '웍 하나를 닦아 가며 쓴다고 가정합니다.' }
    }
  };
}

export function analyzeScan({ scan, profile, venueId, language }) {
  const profileNorm = normalizeProfile(profile && profile.length ? profile : DEFAULT_PROFILE);
  const venue = venueId ? getVenue(venueId) : guessVenue(scan.dishes);
  const kitchen = venue?.kitchen || assumedKitchen();
  const analysis = analyzeMenu(scan.dishes, profileNorm, kitchen);
  return { venue, kitchen, analysis, profile: profileNorm };
}

function casePayload(record) {
  return {
    id: record.id,
    createdAt: record.createdAt,
    status: record.status,
    venue: record.venue ? {
      id: record.venue.id,
      name: record.venue.name,
      city: record.venue.city,
      country: record.venue.country,
      language: record.venue.language,
      currency: record.venue.currency,
      sample: record.venue.sample
    } : null,
    language: record.language,
    profile: record.profile,
    scan: record.scan,
    kitchen: record.kitchen,
    analysis: record.analysis,
    call: record.call || null
  };
}

export function createApp(config = loadConfig()) {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  app.use((req, _res, next) => {
    req.startedAt = Date.now();
    next();
  });

  const health = (_req, res) => {
    res.json({ ok: true, uptime: process.uptime(), ...store.stats() });
  };
  app.get('/healthz', health);
  app.get('/api/health', health);

  app.get('/api/config', (_req, res) => {
    res.json({
      ...capabilities(config),
      languages: Object.values(LANGUAGES).map((l) => ({ code: l.code, name: l.name, native: l.native, emergency: l.emergency })),
      ocr: { languages: availableOcrLanguages(), local: true },
      visionProviders: visionStatus(),
      venues: VENUES.map((v) => ({ id: v.id, name: v.name, city: v.city, country: v.country, language: v.language, currency: v.currency, sample: v.sample, dishes: v.dishes.length })),
      defaults: { profile: DEFAULT_PROFILE, venueId: DEFAULT_VENUE }
    });
  });

  app.get('/api/venues', (_req, res) => {
    res.json(VENUES.map((v) => ({
      id: v.id,
      name: v.name,
      city: v.city,
      country: v.country,
      language: v.language,
      currency: v.currency,
      sample: v.sample,
      dishCount: v.dishes.length,
      dishes: v.dishes.map((d) => ({ id: d.id, names: d.names, price: d.price, priceText: d.priceText }))
    })));
  });

  // ── Photo in, risk matrix out ───────────────────────────────────────────────
  app.post('/api/scan', express.raw({ type: ['image/*', 'application/octet-stream'], limit: config.maxUploadBytes }), async (req, res) => {
    try {
      if (!req.body || !req.body.length) {
        return res.status(400).json({ error: 'No image in the request body. Send the photo as the raw body with an image content type.' });
      }
      const provider = req.query.provider || 'auto';
      const language = req.query.language || 'auto';
      const scan = await extractMenuFromImage(req.body, { language, provider, env: process.env });
      if (!scan.dishes.length) {
        return res.status(422).json({
          error: 'No dish names could be read from that photo.',
          scan: { source: scan.source, text: scan.text, confidence: scan.confidence, attempts: scan.attempts }
        });
      }
      const built = analyzeScan({ scan, profile: parseProfile(req.query.profile), venueId: req.query.venueId, language });
      const record = store.createCase({
        venue: built.venue,
        kitchen: built.kitchen,
        language: normalizeLanguage(req.query.lang || language || built.venue?.language || 'en-US'),
        profile: built.profile,
        scan: {
          source: scan.source,
          provider: scan.provider,
          language: scan.language,
          confidence: scan.confidence,
          stats: scan.stats,
          text: scan.text,
          lines: scan.lines,
          dishes: scan.dishes,
          attempts: scan.attempts,
          ms: scan.ms,
          ocrPasses: scan.ocrPasses
        },
        analysis: built.analysis
      });
      res.json(casePayload(record));
    } catch (err) {
      res.status(500).json({ error: String(err.message || err) });
    }
  });

  app.post('/api/analyze', (req, res) => {
    const { text, language, venueId, profile } = req.body || {};
    if (!text || !String(text).trim()) return res.status(400).json({ error: 'text is required' });
    const scan = extractMenuFromText(String(text), { language });
    const built = analyzeScan({ scan, profile: parseProfile(profile), venueId });
    const record = store.createCase({
      venue: built.venue,
      kitchen: built.kitchen,
      language: normalizeLanguage(built.venue?.language || 'en-US'),
      profile: built.profile,
      scan: { source: scan.source, provider: scan.provider, language: scan.language, stats: scan.stats, text: scan.text, lines: scan.lines, dishes: scan.dishes, confidence: null, ms: 0 },
      analysis: built.analysis
    });
    res.json(casePayload(record));
  });

  app.post('/api/case/:id/profile', (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).json({ error: 'case not found' });
    const profile = normalizeProfile(parseProfile(req.body?.profile) || record.profile);
    const analysis = analyzeMenu(record.scan.dishes, profile, record.kitchen);
    store.updateCase(record.id, { profile, analysis, status: 'analyzed' });
    res.json(casePayload(store.getCase(record.id)));
  });

  app.get('/api/case/:id', (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).json({ error: 'case not found' });
    res.json(casePayload(record));
  });

  /**
   * Live stream for the dashboard: every line the kitchen says, translated, and the
   * verdict it moved — pushed within the turn rather than polled after the call.
   */
  app.get('/api/case/:id/stream', (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).json({ error: 'case not found' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(`retry: 2000\n: connected ${record.id}\n\n`);
    const unsubscribe = hub.subscribe(record.id, (event) => {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const keepalive = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  });

  /** Quick phrases the guest can say through the interpreter, pre-translated. */
  app.get('/api/phrases', (req, res) => {
    const target = req.query.lang || 'th-TH';
    const phrases = listPhrases().map((p) => ({ ...p, translation: phraseText(p.id, target) }));
    res.json({ language: target, phrases });
  });

  /**
   * Warm transfer for a live Twilio call: move the restaurant leg into a conference
   * room and dial the guest into the same room. The interpreter's questions have
   * already been asked; from here the two humans can talk to each other.
   */
  app.post('/api/call/:callSid/interpreter', async (req, res) => {
    const call = store.getCall(req.params.callSid);
    if (!call) return res.status(404).json({ error: 'call not found' });
    const record = store.getCase(call.caseId);
    if (!record) return res.status(404).json({ error: 'case not found' });
    if (!config.twilio.configured) {
      return res.status(409).json({
        error: 'A live three-party conference needs Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER, PUBLIC_URL).',
        mode: 'demo',
        hint: 'In demo mode the interpreter runs in this browser: press “Join as the guest” during the call.'
      });
    }
    const guestNumber = normalizePhone(req.body?.guestNumber, defaultCountryFor(record));
    if (!guestNumber) return res.status(400).json({ error: 'A guest number in E.164 form is required to dial the guest into the conference.' });
    const name = `safebite-${record.id}`.slice(0, 60);
    try {
      await redirectCall(twilioConfig(process.env), req.params.callSid, {
        url: `${config.publicUrl}/twiml/conference?name=${encodeURIComponent(name)}`
      });
      const guestLeg = await createCall(twilioConfig(process.env), {
        to: guestNumber,
        url: `${config.publicUrl}/twiml/conference?name=${encodeURIComponent(name)}&guest=1`,
        machineDetection: null
      });
      hub.publish(record.id, { type: 'interpreter', mode: 'conference', conference: name, guestCallSid: guestLeg.sid });
      res.json({ mode: 'conference', conference: name, guestCallSid: guestLeg.sid, guestNumber });
    } catch (err) {
      res.status(502).json({ error: `Twilio could not open the conference: ${err.message}`, code: err.code || null });
    }
  });

  // ── Calling the restaurant ─────────────────────────────────────────────────
  app.post('/api/call', async (req, res) => {
    const { caseId, to, mode } = req.body || {};
    const record = store.getCase(caseId);
    if (!record) return res.status(404).json({ error: 'case not found' });

    const wantLive = (mode === 'live' || !mode) && config.twilio.configured;
    if (wantLive) {
      const destination = normalizePhone(to, defaultCountryFor(record));
      if (!destination) return res.status(400).json({ error: 'A destination phone number in E.164 form is required for a live call.' });
      try {
        const twimlUrl = `${config.publicUrl}/twiml/outbound?caseId=${encodeURIComponent(record.id)}&lang=${encodeURIComponent(record.language)}&bilingual=0`;
        const call = await createCall(twilioConfig(process.env), {
          to: destination,
          url: twimlUrl,
          statusCallback: `${config.publicUrl}/twiml/status`
        });
        store.updateCase(record.id, { status: 'calling', call: { callSid: call.sid, to: destination, mode: 'live', startedAt: new Date().toISOString() } });
        return res.json({ mode: 'live', callSid: call.sid, to: destination, twimlUrl });
      } catch (err) {
        const message = err instanceof TwilioError ? err.message : String(err.message || err);
        return res.status(502).json({ error: `Twilio rejected the call: ${message}`, code: err.code || null });
      }
    }

    const simId = newId('sim');
    simSessions.set(simId, { caseId: record.id, createdAt: Date.now() });
    res.json({
      mode: 'demo',
      simId,
      wsUrl: `/ws/sim?simId=${encodeURIComponent(simId)}`,
      note: config.twilio.configured
        ? 'Requested demo mode: the conversation runs in this browser over the ConversationRelay protocol; nothing is dialled.'
        : 'No Twilio credentials on this deployment: the conversation runs in this browser over the ConversationRelay protocol; nothing is dialled.'
    });
  });

  app.get('/api/calls/:callSid', (req, res) => {
    const call = store.getCall(req.params.callSid);
    if (!call) return res.status(404).json({ error: 'call not found' });
    res.json(call);
  });

  app.get('/api/calls/:callSid/frames', (req, res) => {
    const call = store.getCall(req.params.callSid);
    if (!call) return res.status(404).json({ error: 'call not found' });
    res.json({ callSid: req.params.callSid, frames: call.frames });
  });

  // ── The chef card ──────────────────────────────────────────────────────────
  const cardFor = (record) => {
    const answers = record.call?.answers || {};
    const items = record.analysis.items.filter((i) => i.level.key !== 'SAFE');
    const short = { 'en-US': 'en', 'ja-JP': 'local', 'es-ES': 'local', 'th-TH': 'local', 'ko-KR': 'ko' }[record.language] || 'en';
    // Name the dishes the way the kitchen knows them, not in English.
    const dishes = items.slice(0, 4).map((i) => i.names?.[short] || i.names?.local || i.names?.en || i.dishId);
    return buildChefCard({
      profile: record.profile,
      language: record.language,
      dishes,
      answers,
      verdict: record.call?.verdict?.level || null,
      venue: record.venue
    });
  };

  app.get('/api/case/:id/card.svg', (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).send('case not found');
    res.type('image/svg+xml').send(cardFor(record));
  });

  app.get('/api/case/:id/card.png', async (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).send('case not found');
    try {
      const png = await renderPng(cardFor(record));
      res.type('image/png').send(png);
    } catch (err) {
      res.status(500).send(String(err.message || err));
    }
  });

  app.get('/api/case/:id/card.pdf', async (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).send('case not found');
    try {
      const pdf = await renderPdf(cardFor(record));
      res.type('application/pdf').setHeader('Content-Disposition', `inline; filename="safebite-card-${record.id}.pdf"`);
      res.send(pdf);
    } catch (err) {
      res.status(500).send(String(err.message || err));
    }
  });

  // ── TwiML webhooks ─────────────────────────────────────────────────────────
  /**
   * Where Twilio (or the browser) should reach the socket. A deployment sets
   * PUBLIC_URL; a laptop does not, so the request's own host wins there.
   */
  const wsBase = (req) => {
    if (config.publicUrl) {
      const url = new URL(config.publicUrl);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${url.protocol}//${url.host}`;
    }
    const forwarded = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwarded || req?.protocol || 'http';
    const host = req?.headers?.host;
    if (host && host !== 'localhost:0') return `${proto === 'https' ? 'wss' : 'ws'}://${host}`;
    const url = new URL(config.demoBaseUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${url.protocol}//${url.host}`;
  };

  const guard = (req, res) => {
    if (!config.enforceSignature || !config.twilio.authToken) return true;
    const signature = req.headers['x-twilio-signature'];
    const url = `${config.publicUrl}${req.originalUrl}`;
    const check = validateSignature({
      authToken: config.twilio.authToken,
      signature,
      url,
      params: paramsFromBody(req.method === 'POST' ? req.body : req.query)
    });
    if (!check.valid) {
      res.status(403).type('text/plain').send('invalid signature');
      return false;
    }
    return true;
  };

  app.post('/twiml/inbound', (req, res) => {
    if (!guard(req, res)) return;
    const caseId = req.body?.caseId || req.query.caseId || null;
    const record = caseId ? store.getCase(caseId) : latestCase();
    const lang = normalizeLanguage(req.query.lang || record?.language || 'en-US');
    const twiml = conversationRelayTwiml({
      wsUrl: `${wsBase(req)}/ws/conversation?caseId=${encodeURIComponent(record?.id || '')}&lang=${encodeURIComponent(lang)}&role=judge`,
      language: lang,
      welcomeGreeting: 'SafeBite Voice. You are playing the restaurant owner — answer as you would at your counter.',
      params: { caseId: record?.id || '', lang, role: 'judge', bilingual: '1' },
      actionUrl: config.publicUrl ? `${config.publicUrl}/twiml/action` : null,
      allowInsecure: config.allowInsecureWs
    });
    res.type('application/xml').send(twiml);
  });

  app.post('/twiml/outbound', (req, res) => {
    if (!guard(req, res)) return;
    const caseId = req.query.caseId || req.body?.caseId;
    const record = caseId ? store.getCase(caseId) : null;
    if (!record) {
      res.type('application/xml').send(fallbackTwiml('This allergy call has no menu attached. Goodbye.'));
      return;
    }
    const lang = normalizeLanguage(req.query.lang || record.language);
    const venue = record.venue;
    const greeting = languageOf(lang).phrases.greeting;
    const twiml = conversationRelayTwiml({
      wsUrl: `${wsBase(req)}/ws/conversation?caseId=${encodeURIComponent(record.id)}&lang=${encodeURIComponent(lang)}&role=restaurant`,
      language: lang,
      welcomeGreeting: greeting,
      params: { caseId: record.id, lang, role: 'restaurant', bilingual: '0' },
      actionUrl: config.publicUrl ? `${config.publicUrl}/twiml/action` : null,
      hints: venue?.dishes?.slice(0, 8).map((d) => d.names.local).join(', '),
      allowInsecure: config.allowInsecureWs
    });
    res.type('application/xml').send(twiml);
  });

  app.post('/twiml/action', (req, res) => {
    if (!guard(req, res)) return;
    const parsed = parseActionCallback(req.body || {});
    const call = parsed.callSid ? store.getCall(parsed.callSid) : null;
    if (call) {
      store.finishCall(parsed.callSid, { status: parsed.sessionStatus || 'completed', handoff: parsed.handoffData });
    }
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  });

  app.post('/twiml/conference', (req, res) => {
    const name = String(req.query.name || req.body?.name || 'safebite').slice(0, 60);
    const guest = req.query.guest === '1' || req.body?.guest === '1';
    res.type('application/xml').send(conferenceTwiml(name, {
      startOnEnter: true,
      endOnExit: true,
      welcome: guest ? null : null
    }));
  });

  /** Print/share view of the chef card — the page a traveller opens at the counter. */
  app.get('/c/:id/card', (req, res) => {
    const record = store.getCase(req.params.id);
    if (!record) return res.status(404).send('case not found');
    const svg = cardFor(record);
    res.type('text/html').send(cardPage(record, svg));
  });

  app.post('/twiml/status', (req, res) => {
    const callSid = req.body?.CallSid;
    if (callSid && store.getCall(callSid)) {
      store.updateCall(callSid, { twilioStatus: req.body.CallStatus, duration: req.body.CallDuration });
    }
    res.sendStatus(204);
  });

  // ── Static ─────────────────────────────────────────────────────────────────
  app.use('/assets', express.static(path.join(ROOT, 'assets'), { maxAge: '1h' }));
  app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not found' });
    res.status(404).send('Not found');
  });

  return app;
}

const simSessions = new Map();

const phraseText = (id, lang) => phraseFor(id, lang);

/**
 * A third participant: the guest joins the call and the agent turns interpreter.
 * Their line is translated into the kitchen's language and spoken on the line; the
 * original and the translation both go to the dashboard.
 */
async function guestTurn({ ws, session, rcall, record, frame }) {
  const text = String(frame.voicePrompt || '').trim();
  if (frame.join) {
    if (!rcall.interpreter) {
      await session.speak(rcall.joinInterpreter().segments);
      hub.publish(record.id, { type: 'interpreter', mode: 'browser', lang: rcall.language });
    }
    return;
  }
  if (!text && !frame.phraseId) return;
  if (!rcall.interpreter) {
    await session.speak(rcall.joinInterpreter().segments);
    hub.publish(record.id, { type: 'interpreter', mode: 'browser', lang: rcall.language });
  }
  const translated = await translateGuestLine(text, {
    toLang: rcall.language,
    fromLang: frame.lang || 'ko-KR',
    phraseId: frame.phraseId || null
  });
  if (!translated.text) {
    hub.publish(record.id, { type: 'guest-untranslated', original: text, lang: frame.lang || 'ko-KR' });
    ws.send(JSON.stringify({
      type: 'error',
      description: 'Free-form interpretation needs an OpenAI or Gemini key. Use a quick phrase, or set OPENAI_API_KEY.'
    }));
    return;
  }
  hub.publish(record.id, {
    type: 'guest',
    original: text,
    translation: translated.text,
    engine: translated.engine,
    lang: frame.lang || 'ko-KR'
  });
  await session.speak(rcall.speakGuestLine(text || translated.text, translated.text));
  session.persist();
  hub.publish(record.id, { type: 'answers', answers: { ...rcall.answers } });
}

/** The printable card page, with the phone-sized share flow. */
function cardPage(record, svg) {
  const venue = record.venue?.name?.en || 'SafeBite Voice';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Allergy card — ${venue}</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; background:#060a12; color:#eef2f8; font-family: -apple-system, "Noto Sans KR", "Noto Sans Thai", sans-serif; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 18px; }
  .bar { display:flex; gap:8px; align-items:center; margin-bottom:14px; flex-wrap:wrap; }
  .bar h1 { font-size: 15px; margin:0; font-weight:600; flex:1; min-width: 180px; }
  a, button { font: inherit; color: inherit; text-decoration:none; border:1px solid rgba(148,163,184,.3); background: rgba(148,163,184,.08); padding:9px 13px; border-radius:10px; cursor:pointer; font-size:13px; }
  a.primary { background: linear-gradient(135deg,#38bdf8,#818cf8); color:#001018; font-weight:700; border:0; }
  .card { border-radius:16px; overflow:hidden; border:1px solid rgba(148,163,184,.2); }
  .card svg { display:block; width:100%; height:auto; }
  .note { color:#93a3b8; font-size:12px; margin-top:12px; }
  @media print { body { background:#fff; } .bar, .note { display:none; } .wrap { padding:0; max-width:none; } .card { border:0; } }
</style></head>
<body><div class="wrap">
  <div class="bar">
    <h1>Allergy card · ${venue}</h1>
    <a class="primary" href="/api/case/${record.id}/card.png" download>Download PNG</a>
    <a href="/api/case/${record.id}/card.pdf" download>PDF</a>
    <button onclick="window.print()">Print</button>
    <button onclick="navigator.clipboard?.writeText(location.href).then(()=>this.textContent='Link copied')">Copy link</button>
  </div>
  <div class="card">${svg.replace(/^<!DOCTYPE html>/, '')}</div>
  <p class="note">Show this screen, or the printed card, to the kitchen. Green ticks are facts the restaurant confirmed on the phone; “?” means it was never confirmed.</p>
</div></body></html>`;
}

function latestCase() {
  const all = [...store.cases.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return all[0] || null;
}

function parseProfile(input) {
  if (!input) return null;
  if (Array.isArray(input)) return input;
  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return input.split(',').map((s) => s.trim()).filter(Boolean).map((key) => {
        const [k, severity] = key.split(':');
        return { key: k, severity: severity || 'anaphylaxis' };
      });
    }
  }
  return null;
}

function normalizeLanguage(code) {
  const map = { en: 'en-US', ja: 'ja-JP', es: 'es-ES', th: 'th-TH', ko: 'ko-KR' };
  if (!code) return 'en-US';
  if (map[code]) return map[code];
  const base = String(code).slice(0, 2);
  return map[base] || 'en-US';
}

function defaultCountryFor(record) {
  const country = record?.venue?.country;
  return ({ Japan: '+81', Spain: '+34', Thailand: '+66', Korea: '+82' })[country] || '+82';
}

/** The conversation for a case, ready for either transport. */
export function callForCase(record, { bilingual = false, mode = 'demo', role = 'restaurant' } = {}) {
  const risky = record.analysis.items
    .slice()
    .sort((a, b) => ({ DANGER: 3, CAUTION: 2, SAFE: 1 }[b.level.key] - { DANGER: 3, CAUTION: 2, SAFE: 1 }[a.level.key]))
    .slice(0, 4);
  return new RestaurantCall({
    venue: record.venue,
    items: risky,
    profile: record.profile,
    language: record.language,
    bilingual,
    mode
  });
}

export function createServer(config = loadConfig()) {
  const app = createApp(config);
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (!['/ws/conversation', '/ws/sim'].includes(url.pathname)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (url.pathname === '/ws/sim') handleSimSocket(ws, req, url);
      else handleTwilioSocket(ws, req, url, config);
    });
  });

  function handleTwilioSocket(ws, req, url, cfg) {
    if (cfg.enforceSignature && cfg.twilio.authToken) {
      const signature = req.headers['x-twilio-signature'];
      const full = `${cfg.publicUrl?.replace(/^http/, 'ws') || ''}${req.url}`;
      const check = validateSignature({ authToken: cfg.twilio.authToken, signature, url: full, params: {} });
      if (!check.valid) {
        ws.close(1008, 'invalid signature');
        return;
      }
    }
    const caseId = url.searchParams.get('caseId');
    const record = caseId ? store.getCase(caseId) : latestCase();
    if (!record) {
      ws.send(JSON.stringify({ type: 'end', handoffData: JSON.stringify({ reason: 'no-case' }) }));
      ws.close();
      return;
    }
    const lang = normalizeLanguage(url.searchParams.get('lang') || record.language);
    const bilingual = url.searchParams.get('bilingual') === '1';
    const rcall = callForCase({ ...record, language: lang }, { bilingual, mode: 'live' });
    const session = new RelaySession({
      socket: ws,
      call: rcall,
      store,
      venue: record.venue,
      paceMs: 10,
      caseId: record.id,
      onEvent: (event) => hub.publish(record.id, event)
    });
    session.caseId = record.id;

    let opened = false;
    ws.on('message', async (data) => {
      try {
        const frame = parseIncoming(data.toString());
        await session.handleMessage(data.toString());
        if (frame.type === 'setup' && !opened) {
          opened = true;
          const opening = rcall.opening();
          await session.speak(opening.segments);
        }
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', description: String(err.message || err) }));
      }
    });
    ws.on('close', () => {
      if (!session.finished) session.finish('socket-closed');
    });
  }

  function handleSimSocket(ws, req, url) {
    const simId = url.searchParams.get('simId');
    const sim = simId ? simSessions.get(simId) : null;
    const record = sim ? store.getCase(sim.caseId) : latestCase();
    if (!record) {
      ws.send(JSON.stringify({ type: 'end', handoffData: JSON.stringify({ reason: 'no-case' }) }));
      ws.close();
      return;
    }
    const lang = normalizeLanguage(url.searchParams.get('lang') || record.language);
    const bilingual = url.searchParams.get('bilingual') === '1';
    const rcall = callForCase({ ...record, language: lang }, { bilingual, mode: 'demo' });
    const session = new RelaySession({
      socket: ws,
      call: rcall,
      store,
      venue: record.venue,
      paceMs: 6,
      caseId: record.id,
      onEvent: (event) => hub.publish(record.id, event)
    });
    session.caseId = record.id;
    store.updateCase(record.id, { status: 'calling', call: { mode: 'demo', simId, startedAt: new Date().toISOString(), answers: {}, verdict: null, transcript: [] } });

    const setup = {
      type: 'setup',
      sessionId: `VX${Date.now()}`,
      callSid: `CA${Math.random().toString(16).slice(2, 18).padEnd(32, '0')}`,
      from: '+82 10-0000-0000',
      to: '+66 2 000 0000',
      direction: 'outbound-dial',
      customParameters: { caseId: record.id, lang, role: 'restaurant', bilingual: bilingual ? '1' : '0' }
    };
    ws.send(JSON.stringify(setup));
    session.callSid = setup.callSid;
    store.registerCall(setup.callSid, {
      callSid: setup.callSid,
      caseId: record.id,
      sessionId: setup.sessionId,
      venueId: record.venue?.id,
      language: lang,
      mode: 'demo',
      startedAt: new Date().toISOString(),
      status: 'in-progress'
    });

    session.speak(rcall.opening().segments).catch(() => {});

    ws.on('message', async (data) => {
      try {
        const raw = data.toString();
        const frame = parseIncoming(raw);
        if (frame.type === 'setup') return;
        if (frame.type === 'prompt' && (frame.speaker === 'guest' || frame.guest === true)) {
          await guestTurn({ ws, session, rcall, record, frame });
          return;
        }
        await session.handleMessage(raw);
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', description: String(err.message || err) }));
      }
    });
    ws.on('close', () => {
      if (!session.finished) session.finish('socket-closed');
    });
  }

  return { app, server, wss };
}

export async function start(port = loadConfig().port) {
  const config = loadConfig();
  const { server } = createServer(config);
  await new Promise((resolve) => server.listen(port, resolve));
  const address = server.address();
  return { server, port: address.port, config };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const config = loadConfig();
  start(config.port).then(({ port }) => {
    const caps = capabilities(config);
    // eslint-disable-next-line no-console
    console.log(`SafeBite Voice on http://localhost:${port}  (${caps.mode} mode · vision: ${caps.vision.provider} · ocr: ${availableOcrLanguages().join('+') || 'none'})`);
    if (!caps.twilioConfigured) {
      console.log('No Twilio credentials: the call runs in the browser over the ConversationRelay protocol. Set TWILIO_* and PUBLIC_URL to dial for real.');
    }
  }).catch((err) => {
    // eslint-disable-next-line no-console
    console.error('failed to start', err);
    process.exit(1);
  });
}

export { LEVELS, applyCallAnswers, RestaurantCall, RelaySession, buildChefCard, renderPng, renderPdf, store };
