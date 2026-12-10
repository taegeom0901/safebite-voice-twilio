/**
 * In-memory case store.
 *
 * A hackathon deployment is one container and a handful of calls, so a Map with a
 * TTL is the right amount of database. Cases hold what was scanned, the call that
 * followed, and every ConversationRelay frame, so the UI can replay the wire.
 */

const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_FRAMES = 400;

let seq = 0;
export function newId(prefix = 'case') {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36).padStart(2, '0')}`;
}

export class Store {
  constructor({ ttlMs = TTL_MS } = {}) {
    this.cases = new Map();
    this.calls = new Map();
    this.ttlMs = ttlMs;
    this.caseId = null;
  }

  createCase(data) {
    const id = data.id || newId('case');
    const record = {
      id,
      createdAt: new Date().toISOString(),
      status: 'analyzed',
      ...data
    };
    this.cases.set(id, record);
    this.caseId = id;
    this.sweep();
    return record;
  }

  getCase(id) {
    return this.cases.get(id) || null;
  }

  updateCase(id, patch) {
    const found = this.cases.get(id);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: new Date().toISOString() });
    return found;
  }

  /** Public view: never leak the profile's notes or raw frames to a share link. */
  publicCase(id) {
    const c = this.getCase(id);
    if (!c) return null;
    return {
      id: c.id,
      createdAt: c.createdAt,
      status: c.status,
      venue: c.venue ? { id: c.venue.id, name: c.venue.name, city: c.venue.city, country: c.venue.country, language: c.venue.language, currency: c.venue.currency } : null,
      language: c.language,
      profile: c.profile,
      scan: c.scan ? { source: c.scan.source, provider: c.scan.provider, language: c.scan.language, stats: c.scan.stats, text: c.scan.text } : null,
      analysis: c.analysis,
      call: c.call ? { callSid: c.call.callSid, status: c.call.status, answers: c.call.answers, verdict: c.call.verdict, transcript: c.call.transcript, card: c.call.card } : null
    };
  }

  registerCall(callSid, data) {
    const record = { callSid, frames: [], createdAt: new Date().toISOString(), ...data };
    this.calls.set(callSid, record);
    return record;
  }

  getCall(callSid) {
    return this.calls.get(callSid) || null;
  }

  updateCall(callSid, patch) {
    const found = this.calls.get(callSid);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: new Date().toISOString() });
    return found;
  }

  finishCall(callSid, patch) {
    const call = this.updateCall(callSid, { ...patch, finishedAt: new Date().toISOString() });
    if (call?.caseId) {
      this.updateCase(call.caseId, { status: 'called', call: { ...call, frames: undefined } });
    }
    return call;
  }

  appendFrame(callSid, entry) {
    const call = this.calls.get(callSid);
    if (!call) return;
    call.frames.push({ at: new Date().toISOString(), ...entry });
    if (call.frames.length > MAX_FRAMES) call.frames.splice(0, call.frames.length - MAX_FRAMES);
  }

  sweep(now = Date.now()) {
    for (const [id, c] of this.cases) {
      if (now - new Date(c.createdAt).getTime() > this.ttlMs) this.cases.delete(id);
    }
    for (const [id, c] of this.calls) {
      if (now - new Date(c.createdAt).getTime() > this.ttlMs) this.calls.delete(id);
    }
  }

  stats() {
    return { cases: this.cases.size, calls: this.calls.size };
  }
}

export const store = new Store();
