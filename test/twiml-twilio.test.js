import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationRelayTwiml, fallbackTwiml, conferenceTwiml, escapeXml, assertWsUrl, parseActionCallback } from '../src/twiml.js';
import { computeSignature, validateSignature, normalizePhone, paramsFromBody, createCall, TwilioError } from '../src/twilio.js';

test('escapes XML in attributes and text', () => {
  assert.equal(escapeXml('a & b <c> "d"'), 'a &amp; b &lt;c&gt; &quot;d&quot;');
});

test('ConversationRelay TwiML carries url, language, greeting and parameters', () => {
  const xml = conversationRelayTwiml({
    wsUrl: 'wss://example.com/ws/conversation',
    language: 'th-TH',
    welcomeGreeting: 'สวัสดี',
    params: { caseId: 'case_1', role: 'restaurant' },
    actionUrl: 'https://example.com/twiml/action'
  });
  assert.match(xml, /<Connect action="https:\/\/example.com\/twiml\/action">/);
  assert.match(xml, /<ConversationRelay url="wss:\/\/example.com\/ws\/conversation"/);
  assert.match(xml, /language="th-TH"/);
  assert.match(xml, /welcomeGreeting="สวัสดี"/);
  assert.match(xml, /<Parameter name="caseId" value="case_1" \/>/);
  assert.match(xml, /<Parameter name="role" value="restaurant" \/>/);
  assert.match(xml, /dtmfDetection="true"/);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
});

test('a ws:// url is refused in production and allowed for local demos', () => {
  assert.throws(() => assertWsUrl('ws://localhost:8080/ws'), /wss/);
  assert.equal(assertWsUrl('ws://localhost:8080/ws', { allowInsecure: true }), 'ws://localhost:8080/ws');
  assert.throws(() => assertWsUrl('not-a-url'));
});

test('the fallback TwiML says something instead of silence', () => {
  const xml = fallbackTwiml('Unavailable & sorry');
  assert.match(xml, /<Say/);
  assert.match(xml, /Unavailable &amp; sorry/);
  assert.match(xml, /<Hangup/);
});

test('conference TwiML joins both legs to the same room', () => {
  const xml = conferenceTwiml('safebite-case_1');
  assert.match(xml, /<Dial>/);
  assert.match(xml, /<Conference beep="false"[^>]*>safebite-case_1<\/Conference>/);
});

test('the action callback parses the handoff payload', () => {
  const parsed = parseActionCallback({
    CallSid: 'CA1',
    SessionStatus: 'completed',
    HandoffData: JSON.stringify({ reason: 'completed' })
  });
  assert.equal(parsed.callSid, 'CA1');
  assert.equal(parsed.handoffData.reason, 'completed');
});

test('Twilio request signatures are computed and checked', () => {
  const token = '12345';
  const url = 'https://example.com/twiml/inbound';
  const params = { CallSid: 'CA1', From: '+8210', To: '+1555' };
  const signature = computeSignature(token, url, params);
  assert.equal(typeof signature, 'string');
  assert.equal(validateSignature({ authToken: token, signature, url, params }).valid, true);
  assert.equal(validateSignature({ authToken: token, signature, url, params: { ...params, To: '+1666' } }).valid, false);
  assert.equal(validateSignature({ authToken: token, signature: '', url, params }).valid, false);
  assert.equal(validateSignature({ authToken: '', signature, url, params }).reason, 'no-auth-token');
});

test('signature ignores parameter order', () => {
  const token = 'abc';
  const url = 'https://example.com/x';
  const a = computeSignature(token, url, { a: '1', b: '2' });
  const b = computeSignature(token, url, { b: '2', a: '1' });
  assert.equal(a, b);
});

test('phone numbers are normalised to E.164 or rejected', () => {
  assert.equal(normalizePhone('+66 2 123 4567'), '+6621234567');
  assert.equal(normalizePhone('010-1234-5678', '+82'), '+821012345678');
  assert.equal(normalizePhone('', '+82'), null);
  assert.equal(normalizePhone('123', '+82'), null);
});

test('form bodies flatten for signing', () => {
  assert.deepEqual(paramsFromBody({ a: '1', b: ['x', 'y'] }), { a: '1', b: 'x,y' });
});

test('a call without credentials fails loudly instead of pretending', async () => {
  await assert.rejects(
    () => createCall({ configured: false }, { to: '+15551234567', url: 'https://example.com/twiml' }),
    (err) => err instanceof TwilioError && err.code === 'not-configured'
  );
});

test('a call without a destination is refused', async () => {
  await assert.rejects(
    () => createCall({ configured: true, accountSid: 'AC', authToken: 't', phoneNumber: '+1' }, { to: '', url: 'https://example.com/twiml' }),
    TwilioError
  );
});
