/**
 * ConversationRelay wire protocol.
 *
 * Twilio sends `setup`, `prompt`, `interrupt`, `dtmf` and `error`; the agent answers
 * with `text` tokens, `language`, `play`, `sendDigits` and `end`. The messages are
 * validated on both sides here, because ConversationRelay rejects a message with an
 * unknown field (error 64107) and after ten of those it closes the socket.
 */

export const INCOMING = new Set(['setup', 'prompt', 'interrupt', 'dtmf', 'error', 'info']);

const ALLOWED_OUTGOING = {
  text: new Set(['type', 'token', 'last', 'lang', 'interruptible', 'preemptible']),
  play: new Set(['type', 'source', 'loop', 'interruptible', 'preemptible']),
  sendDigits: new Set(['type', 'digits']),
  language: new Set(['type', 'ttsLanguage', 'transcriptionLanguage', 'hints', 'ttsProvider', 'voice', 'transcriptionProvider', 'speechModel']),
  config: new Set(['type', 'language', 'session']),
  hints: new Set(['type', 'hints']),
  end: new Set(['type', 'handoffData']),
  switchToVoicemail: new Set(['type']),
  dtmf: new Set(['type', 'digit'])
};

import { translateAnswer } from './translate.js';

export class ProtocolError extends Error {
  constructor(message, code = 'E_PROTOCOL') {
    super(message);
    this.code = code;
  }
}

/** Parse a frame from Twilio. Throws on anything ConversationRelay would never send. */
export function parseIncoming(raw) {
  let msg;
  try {
    msg = typeof raw === 'string' ? JSON.parse(raw) : JSON.parse(raw.toString('utf8'));
  } catch {
    throw new ProtocolError('frame is not JSON');
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) throw new ProtocolError('frame is not an object');
  if (!INCOMING.has(msg.type)) throw new ProtocolError(`unknown frame type: ${msg.type}`);
  if (msg.type === 'setup' && !msg.sessionId) throw new ProtocolError('setup without sessionId');
  if (msg.type === 'prompt' && typeof msg.voicePrompt !== 'string') throw new ProtocolError('prompt without voicePrompt');
  if (msg.type === 'dtmf' && !/^[0-9*#]$/.test(String(msg.digit))) throw new ProtocolError('dtmf with invalid digit');
  return msg;
}

/** Build an outgoing frame and refuse to emit anything non-conforming. */
export function build(type, fields = {}) {
  const allowed = ALLOWED_OUTGOING[type];
  if (!allowed) throw new ProtocolError(`cannot send frame type: ${type}`);
  const msg = { type, ...fields };
  for (const key of Object.keys(msg)) {
    if (!allowed.has(key)) throw new ProtocolError(`field "${key}" is not allowed on ${type}`);
  }
  if (type === 'text') {
    if (typeof msg.token !== 'string') throw new ProtocolError('text token must be a string');
    if ('last' in msg && typeof msg.last !== 'boolean') throw new ProtocolError('text last must be boolean');
    if ('interruptible' in msg && typeof msg.interruptible !== 'boolean') throw new ProtocolError('interruptible must be boolean');
    if ('preemptible' in msg && typeof msg.preemptible !== 'boolean') throw new ProtocolError('preemptible must be boolean');
  }
  if (type === 'end' && 'handoffData' in msg && typeof msg.handoffData !== 'string') {
    throw new ProtocolError('handoffData must be a JSON string');
  }
  if (type === 'sendDigits' && !/^[0-9w#*]+$/.test(msg.digits || '')) {
    throw new ProtocolError('sendDigits accepts 0-9, w, # and * only');
  }
  return msg;
}

export const textToken = (token, fields = {}) => build('text', { token, ...fields });
export const language = (ttsLanguage, transcriptionLanguage, hints) =>
  build('language', { ttsLanguage, transcriptionLanguage, ...(hints ? { hints } : {}) });
export const sendDigits = (digits) => build('sendDigits', { digits });
export const play = (source, fields = {}) => build('play', { source, ...fields });
export const endSession = (handoffData) =>
  build('end', handoffData === undefined ? {} : { handoffData: typeof handoffData === 'string' ? handoffData : JSON.stringify(handoffData) });

/**
 * Split a spoken reply into token-sized pieces.
 * ConversationRelay synthesises as it receives, so short pieces start audio sooner.
 */
export function chunkText(text, size = 90) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = [];
  let rest = clean;
  while (rest.length > size) {
    let cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) {
      const sentence = rest.slice(0, size + 20).search(/[.。!?！？、,；;]\s?[^]*$/);
      cut = sentence > 0 ? sentence + 1 : size;
    }
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Frames for one spoken segment: n-1 partial tokens then a final `last:true`. */
export function segmentFrames(segment, { chunk = 90 } = {}) {
  const pieces = chunkText(segment.text, chunk);
  if (!pieces.length) return [];
  return pieces.map((token, i) => textToken(token, {
    last: i === pieces.length - 1,
    interruptible: true,
    preemptible: true,
    ...(segment.lang ? { lang: segment.lang } : {})
  }));
}

/**
 * A live ConversationRelay session: one socket, one call, one conversation.
 * Transport-agnostic — the same class serves Twilio and the in-browser simulator,
 * which is why the simulator can show the exact frames a judge would see on a phone.
 */
export class RelaySession {
  constructor({ socket, call, store, venue, log = () => {}, chunk = 90, paceMs = 12, onEvent = null, caseId = null } = {}) {
    this.socket = socket;
    this.call = call;
    this.store = store;
    this.venue = venue;
    this.log = log;
    this.chunk = chunk;
    this.paceMs = paceMs;
    this.onEvent = onEvent;
    this.caseId = caseId;
    this.streaming = null;
    this.interruptedUtterances = [];
    this.frames = 0;
    this.queue = Promise.resolve();
    this.generation = 0;
    this.aborted = false;
    this.callSid = null;
    this.sessionId = null;
  }

  send(frame) {
    const json = JSON.stringify(frame);
    this.frames += 1;
    this.socket.send(json);
    this.store?.appendFrame?.(this.callSid, { direction: 'out', frame });
    this.log('out', frame);
    return json;
  }

  emit(event) {
    if (!this.onEvent) return;
    try {
      this.onEvent({ ...event, callSid: this.callSid, caseId: this.caseId || this.call?.caseId });
    } catch {
      /* the call must not fail because a dashboard tab died */
    }
  }

  /**
   * Speak segments one after another.
   * Utterances are queued so two turns can never interleave on the wire — which is
   * what a caller hears as two sentences on top of each other — and an interrupt
   * drops everything still queued for the abandoned turn.
   */
  speak(segments) {
    const generation = this.generation;
    this.queue = this.queue.then(() => {
      if (generation !== this.generation) return undefined;
      return this._speak(segments);
    }).catch(() => undefined);
    return this.queue;
  }

  async _speak(segments) {
    for (const segment of segments) {
      if (this.aborted) break;
      this.emit({ type: 'agent', text: segment.text, lang: segment.lang });
      const frames = segmentFrames(segment, { chunk: this.chunk });
      for (const frame of frames) {
        if (this.aborted) return;
        this.send(frame);
        if (this.paceMs) await new Promise((r) => setTimeout(r, this.paceMs));
      }
    }
  }

  async handleSetup(msg) {
    this.sessionId = msg.sessionId;
    this.callSid = msg.callSid || this.sessionId;
    this.store?.registerCall?.(this.callSid, {
      callSid: this.callSid,
      sessionId: this.sessionId,
      from: msg.from,
      to: msg.to,
      direction: msg.direction,
      venueId: this.venue?.id,
      language: this.call.language,
      startedAt: new Date().toISOString(),
      status: 'in-progress'
    });
  }

  async handlePrompt(msg) {
    this.store?.appendFrame?.(this.callSid, { direction: 'in', frame: msg });
    if (msg.lang && msg.lang !== this.call.language && msg.type === 'prompt') {
      // The caller answered in another language: keep speaking ours, but remember it.
      this.call.transcript.push({ role: 'note', text: `caller spoke ${msg.lang}`, at: new Date().toISOString() });
    }
    if (msg.last === false) return; // interim transcript; wait for the final one
    const question = this.call.lastQuestion || null;
    const heard = msg.voicePrompt || '';
    const result = this.call.handleSpeech(heard);
    this.persist();

    // Stream what the kitchen said, translated, and the answer it produced — the
    // dashboard shows this within the same second the owner finishes the sentence.
    const translation = translateAnswer(heard, {
      fromLang: msg.lang || this.call.language,
      toLang: 'en-US',
      question
    });
    const translationKo = translateAnswer(heard, {
      fromLang: msg.lang || this.call.language,
      toLang: 'ko-KR',
      question
    });
    this.emit({
      type: 'heard',
      original: heard,
      lang: msg.lang || this.call.language,
      translation: translation.text,
      translationKo: translationKo.text,
      intent: translation.intent,
      hedged: Boolean(result.gated),
      question,
      answer: this.call.answers[this.call.questionKey(question)] || null
    });
    this.emit({
      type: 'answers',
      answers: { ...this.call.answers },
      hedges: { ...(this.call.hedges || {}) },
      chefChecks: [...(this.call.chefChecks || [])]
    });
    if (result.heard?.intent === 'refusal') {
      await this.speak(result.segments);
      this.finish('refused');
      return;
    }
    await this.speak(result.segments);
    if (result.done) this.finish('completed');
  }

  async handleInterrupt(msg) {
    this.aborted = true;
    this.generation += 1; // anything queued for the abandoned turn is dropped
    this.interruptedUtterances.push(msg.utteranceUntilInterrupt || '');
    this.store?.appendFrame?.(this.callSid, { direction: 'in', frame: msg });
    // Give the rest of the queued tokens back to the caller: they are talking now.
    setTimeout(() => { this.aborted = false; }, 50);
  }

  async handleDtmf(msg) {
    this.store?.appendFrame?.(this.callSid, { direction: 'in', frame: msg });
    const result = this.call.handleDtmf(msg.digit);
    this.persist();
    this.emit({ type: 'dtmf', digit: msg.digit, answers: { ...this.call.answers } });
    await this.speak(result.segments);
    if (result.done) this.finish('completed');
  }

  persist() {
    if (!this.callSid) return;
    const summary = this.call.summary();
    this.store?.updateCall?.(this.callSid, {
      answers: summary.answers,
      verdict: summary.verdict,
      transcript: summary.transcript
    });
    if (this.caseId) {
      const existing = this.store?.getCase?.(this.caseId)?.call || {};
      this.store?.updateCase?.(this.caseId, {
        status: 'calling',
        call: {
          ...existing,
          callSid: this.callSid,
          answers: summary.answers,
          verdict: summary.verdict,
          transcript: summary.transcript,
          mode: existing.mode || 'demo'
        }
      });
    }
  }

  finish(reason = 'completed') {
    if (this.finished) return;
    this.finished = true;
    const summary = this.call.summary();
    this.store?.finishCall?.(this.callSid, {
      status: reason,
      verdict: summary.verdict,
      transcript: summary.transcript,
      answers: summary.answers,
      card: summary.card,
      durationMs: summary.durationMs
    });
    this.emit({ type: 'verdict', verdict: summary.verdict, answers: summary.answers });
    this.send(endSession({
      reasonCode: reason === 'refused' ? 'restaurant-declined' : 'verdict-delivered',
      reason,
      caseId: this.caseId || this.store?.caseId || null
    }));
  }

  async handleMessage(raw) {
    const msg = parseIncoming(raw);
    switch (msg.type) {
      case 'setup': return this.handleSetup(msg);
      case 'prompt': return this.handlePrompt(msg);
      case 'interrupt': return this.handleInterrupt(msg);
      case 'dtmf': return this.handleDtmf(msg);
      case 'error': {
        this.store?.appendFrame?.(this.callSid, { direction: 'in', frame: msg });
        this.log('twilio-error', msg.description);
        return undefined;
      }
      default: return undefined;
    }
  }
}
