/**
 * TwiML for the two doors into the agent:
 *   /twiml/inbound  — someone dials the SafeBite number (a judge, or a traveller)
 *   /twiml/outbound — the server dials the restaurant after the guest taps "call"
 * Both answer with `<Connect><ConversationRelay>` and hand the WebSocket the case
 * through `<Parameter>` values, so the socket knows which menu and which guest it
 * is speaking for before the first word.
 */

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

export function assertWsUrl(url, { allowInsecure = false } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`ConversationRelay url is not a URL: ${url}`);
  }
  if (parsed.protocol === 'wss:') return url;
  if (parsed.protocol === 'ws:' && allowInsecure) return url;
  throw new Error('ConversationRelay url must start with wss:// (ws:// only with ALLOW_INSECURE_WS=1 for local demos)');
}

/**
 * @param {object} opts
 * @param {string} opts.wsUrl              wss://host/ws/conversation
 * @param {string} [opts.language]         BCP-47 for STT+TTS
 * @param {string} [opts.welcomeGreeting]  first words, played before the socket speaks
 * @param {Record<string,string>} [opts.params] customParameters (caseId, lang, mode…)
 * @param {string} [opts.actionUrl]        where Twilio reports the session end
 */
export function conversationRelayTwiml({
  wsUrl,
  language = 'en-US',
  welcomeGreeting = '',
  params = {},
  actionUrl = null,
  ttsProvider = 'ElevenLabs',
  voice = 'UgBBYS2sOqTuMpoF3BR0',
  transcriptionProvider = 'Deepgram',
  dtmfDetection = true,
  interruptByDtmf = true,
  hints = null,
  allowInsecure = false
} = {}) {
  assertWsUrl(wsUrl, { allowInsecure });
  const attrs = [
    `url="${escapeXml(wsUrl)}"`,
    `language="${escapeXml(language)}"`,
    welcomeGreeting ? `welcomeGreeting="${escapeXml(welcomeGreeting)}"` : null,
    `welcomeGreetingInterruptible="speech"`,
    `ttsProvider="${escapeXml(ttsProvider)}"`,
    voice ? `voice="${escapeXml(voice)}"` : null,
    `transcriptionProvider="${escapeXml(transcriptionProvider)}"`,
    hints ? `hints="${escapeXml(hints)}"` : null,
    dtmfDetection ? 'dtmfDetection="true"' : null,
    interruptByDtmf ? 'interruptByDtmf="true"' : null
  ].filter(Boolean);

  const parameters = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([name, value]) => `    <Parameter name="${escapeXml(name)}" value="${escapeXml(value)}" />`)
    .join('\n');

  const connect = actionUrl ? `<Connect action="${escapeXml(actionUrl)}">` : '<Connect>';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  ${connect}`,
    `    <ConversationRelay ${attrs.join(' ')}>`,
    parameters ? `${parameters}` : null,
    '    </ConversationRelay>',
    '  </Connect>',
    '</Response>'
  ].filter(Boolean).join('\n');
}

/** When the socket cannot be reached, say something useful instead of silence. */
export function fallbackTwiml(message = 'SafeBite Voice is not available right now. Please try again later.') {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Say voice="Polly.Joanna">${escapeXml(message)}</Say>`,
    '  <Hangup />',
    '</Response>'
  ].join('\n');
}

/**
 * Warm transfer / three-party interpreter.
 * The restaurant leg is redirected here and the guest is dialled into the same
 * room, so the two humans can talk while the agent has already interpreted the
 * questions. `beep=false` because a beep is the last thing either wants.
 */
export function conferenceTwiml(name, { muted = false, startOnEnter = true, endOnExit = true, welcome = null } = {}) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    welcome ? `  <Say voice="Polly.Joanna">${escapeXml(welcome)}</Say>` : null,
    '  <Dial>',
    `    <Conference beep="false" startConferenceOnEnter="${startOnEnter}" endConferenceOnExit="${endOnExit}" muted="${muted}">${escapeXml(name)}</Conference>`,
    '  </Dial>',
    '</Response>'
  ].filter(Boolean).join('\n');
}

/** The <Connect action> callback body: Twilio posts the session result here. */
export function parseActionCallback(params = {}) {
  const handoff = params.HandoffData ? safeJson(params.HandoffData) : null;
  return {
    callSid: params.CallSid || null,
    sessionId: params.SessionId || params.sessionId || null,
    sessionStatus: params.SessionStatus || null,
    handoffData: handoff,
    raw: params
  };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}
