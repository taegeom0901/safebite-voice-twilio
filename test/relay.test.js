import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIncoming, build, textToken, endSession, language, sendDigits, play, chunkText, segmentFrames, ProtocolError, RelaySession } from '../src/relay.js';

test('parses the five frames Twilio sends', () => {
  assert.equal(parseIncoming(JSON.stringify({ type: 'setup', sessionId: 'VX1' })).type, 'setup');
  assert.equal(parseIncoming(JSON.stringify({ type: 'prompt', voicePrompt: 'hi', last: true })).voicePrompt, 'hi');
  assert.equal(parseIncoming(JSON.stringify({ type: 'interrupt', utteranceUntilInterrupt: 'hi' })).type, 'interrupt');
  assert.equal(parseIncoming(JSON.stringify({ type: 'dtmf', digit: '5' })).digit, '5');
  assert.equal(parseIncoming(JSON.stringify({ type: 'error', description: 'boom' })).type, 'error');
});

test('rejects a frame it could never receive', () => {
  assert.throws(() => parseIncoming('not json'), ProtocolError);
  assert.throws(() => parseIncoming(JSON.stringify({ type: 'mystery' })), ProtocolError);
  assert.throws(() => parseIncoming(JSON.stringify({ type: 'setup' })), ProtocolError);
  assert.throws(() => parseIncoming(JSON.stringify({ type: 'prompt' })), ProtocolError);
  assert.throws(() => parseIncoming(JSON.stringify({ type: 'dtmf', digit: 'x' })), ProtocolError);
});

test('build refuses unknown fields, which ConversationRelay would reject with 64107', () => {
  assert.throws(() => build('text', { token: 'hi', extra: true }), ProtocolError);
  assert.throws(() => build('text', { token: null }), ProtocolError);
  assert.throws(() => build('text', { token: 'hi', last: 'yes' }), ProtocolError);
  assert.throws(() => build('nope', {}), ProtocolError);
});

test('text tokens carry a token and a boolean last', () => {
  const frame = textToken('Hello', { last: false, interruptible: true });
  assert.deepEqual(frame, { type: 'text', token: 'Hello', last: false, interruptible: true });
});

test('end session sends handoffData as a JSON string', () => {
  const frame = endSession({ reason: 'done' });
  assert.equal(frame.type, 'end');
  assert.equal(typeof frame.handoffData, 'string');
  assert.deepEqual(JSON.parse(frame.handoffData), { reason: 'done' });
});

test('language and digits and play frames match the schema', () => {
  assert.deepEqual(language('th-TH', 'th-TH', 'ผัดไทย'), { type: 'language', ttsLanguage: 'th-TH', transcriptionLanguage: 'th-TH', hints: 'ผัดไทย' });
  assert.deepEqual(sendDigits('1ww2'), { type: 'sendDigits', digits: '1ww2' });
  assert.throws(() => sendDigits('12a'), ProtocolError);
  assert.equal(play('https://example.com/a.mp3').type, 'play');
});

test('chunking keeps sentences short enough to start speaking early', () => {
  const text = 'The guest is severely allergic to peanuts. Please use a separate frying oil. Thank you.';
  const chunks = chunkText(text, 40);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) assert.ok(chunk.length <= 60);
  assert.equal(chunks.join(' ').replace(/\s+/g, ' '), text);
});

test('only the last frame of a segment is marked last', () => {
  const frames = segmentFrames({ text: 'one two three four five six seven eight nine ten eleven twelve', lang: 'th-TH' }, { chunk: 30 });
  assert.ok(frames.length > 1);
  assert.equal(frames.filter((f) => f.last).length, 1);
  assert.equal(frames[frames.length - 1].last, true);
  assert.equal(frames[0].lang, 'th-TH');
});

test('a session streams the agent as tokens and ends with a handoff', async () => {
  const sent = [];
  const socket = { send: (json) => sent.push(JSON.parse(json)) };
  const store = { registerCall() {}, appendFrame() {}, updateCall() {}, finishCall() {} };
  const call = {
    language: 'en-US',
    transcript: [],
    answers: {},
    lastQuestion: 'q_fryer',
    questionKey: () => 'fryer',
    handleSpeech: () => ({ segments: [{ text: 'Understood.', lang: 'en-US' }], question: 'q_board', done: false }),
    summary: () => ({ answers: {}, verdict: { level: 'CAUTION' }, transcript: [], card: {} })
  };
  const session = new RelaySession({ socket, call, store, paceMs: 0 });
  await session.handleMessage(JSON.stringify({ type: 'setup', sessionId: 'VX', callSid: 'CA1' }));
  await session.handlePrompt({ type: 'prompt', voicePrompt: 'no', lang: 'en-US', last: true });
  assert.ok(sent.some((f) => f.type === 'text' && f.last === true));
  session.finish('completed');
  assert.equal(sent[sent.length - 1].type, 'end');
  assert.equal(JSON.parse(sent[sent.length - 1].handoffData).caseId, null);
});

test('an interrupt drops the rest of the utterance', async () => {
  const sent = [];
  const socket = { send: (json) => sent.push(JSON.parse(json)) };
  const session = new RelaySession({ socket, call: { transcript: [] }, store: null, paceMs: 5, chunk: 12 });
  const speaking = session.speak([{ text: 'This is a very long sentence that should not finish playing', lang: 'en-US' }]);
  await new Promise((r) => setTimeout(r, 12));
  await session.handleInterrupt({ type: 'interrupt', utteranceUntilInterrupt: 'This is' });
  await speaking;
  const tokens = sent.filter((f) => f.type === 'text');
  assert.ok(tokens.length < 7, 'expected the utterance to be cut short');
  assert.equal(session.interruptedUtterances[0], 'This is');
});
