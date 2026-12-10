/**
 * Live event hub.
 *
 * The dashboard subscribes to a case over Server-Sent Events while a call is in
 * flight, so each line the kitchen says — original, translation, and the verdict
 * it moved — lands on screen inside the same second it is spoken. SSE rather than
 * a second WebSocket: one direction is all this needs, and it survives proxies.
 */

export class EventHub {
  constructor() {
    this.listeners = new Map(); // caseId → Set(fn)
    this.log = new Map();       // caseId → last N events, so a late subscriber catches up
  }

  subscribe(caseId, fn) {
    if (!this.listeners.has(caseId)) this.listeners.set(caseId, new Set());
    this.listeners.get(caseId).add(fn);
    const backlog = this.log.get(caseId) || [];
    for (const event of backlog.slice(-25)) {
      try { fn(event); } catch { /* a dead subscriber must not stop the call */ }
    }
    return () => {
      this.listeners.get(caseId)?.delete(fn);
      if (this.listeners.get(caseId)?.size === 0) this.listeners.delete(caseId);
    };
  }

  publish(caseId, event) {
    if (!caseId) return;
    const record = { ...event, at: event.at || new Date().toISOString(), caseId };
    if (!this.log.has(caseId)) this.log.set(caseId, []);
    const list = this.log.get(caseId);
    list.push(record);
    if (list.length > 200) list.splice(0, list.length - 200);
    for (const fn of this.listeners.get(caseId) || []) {
      try { fn(record); } catch { /* ignore */ }
    }
  }

  clear(caseId) {
    this.log.delete(caseId);
  }
}

export const hub = new EventHub();
