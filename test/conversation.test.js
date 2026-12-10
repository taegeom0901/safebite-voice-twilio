import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAnswer, mapAnswer, RestaurantCall, STEPS } from '../src/conversation.js';
import { analyzeDish } from '../src/allergy-engine.js';
import { getVenue } from '../src/data/menus.js';

const bangkok = getVenue('bangkok-street');
const profile = [{ key: 'peanut', severity: 'anaphylaxis' }];
const items = bangkok.dishes.slice(0, 4).map((d) => analyzeDish(d, profile, bangkok.kitchen));

function newCall(overrides = {}) {
  return new RestaurantCall({
    venue: bangkok,
    items,
    profile,
    language: 'en-US',
    ...overrides
  });
}

test('classifies yes and no in English', () => {
  assert.equal(classifyAnswer('Yes, we do', { language: 'en-US' }).answer, 'yes');
  assert.equal(classifyAnswer('No, never', { language: 'en-US' }).answer, 'no');
});

test('classifies a Japanese answer about the oil', () => {
  assert.equal(classifyAnswer('油は別です', { language: 'ja-JP' }).answer, 'separate');
  assert.equal(classifyAnswer('同じ油です', { language: 'ja-JP' }).answer, 'shared');
  assert.equal(classifyAnswer('いいえ', { language: 'ja-JP' }).answer, 'no');
});

test('classifies Spanish and Korean and Thai answers', () => {
  assert.equal(classifyAnswer('Sí, el mismo aceite', { language: 'es-ES' }).answer, 'shared');
  assert.equal(classifyAnswer('Está separado', { language: 'es-ES' }).answer, 'separate');
  assert.equal(classifyAnswer('따로 씁니다', { language: 'ko-KR' }).answer, 'separate');
  assert.equal(classifyAnswer('ใช้เดียวกันค่ะ', { language: 'th-TH' }).answer, 'shared');
  assert.equal(classifyAnswer('ไม่ใช้ค่ะ', { language: 'th-TH' }).answer, 'no');
});

test('the same answer maps by question polarity', () => {
  assert.equal(mapAnswer('q_board', classifyAnswer('Yes, separate board', { language: 'en-US' }).answer), 'separate');
  assert.equal(mapAnswer('q_fryer', classifyAnswer('Same fryer, unfortunately', { language: 'en-US' }).answer), 'shared');
  assert.equal(mapAnswer('q_sauce', classifyAnswer('No', { language: 'en-US' }).answer), 'free');
});

test('a hedge outranks a yes', () => {
  for (const [text, lang] of [
    ['Probably fine', 'en-US'],
    ['大丈夫だと思います', 'ja-JP'],
    ['น่าจะได้', 'th-TH'],
    ['아마 괜찮을 거예요', 'ko-KR'],
    ['Creo que sí', 'es-ES']
  ]) {
    const heard = classifyAnswer(text, { language: lang });
    assert.equal(heard.intent, 'hedge', `${lang}: ${text}`);
  }
});

test('“cannot guarantee” is a hard answer, not a hedge', () => {
  assert.equal(classifyAnswer('保証できません', { language: 'ja-JP' }).answer, 'unsure');
  assert.equal(classifyAnswer('No podemos garantizarlo', { language: 'es-ES' }).answer, 'unsure');
});

test('a refusal is recognised in every language', () => {
  assert.equal(classifyAnswer('お断りします', { language: 'ja-JP' }).intent, 'refusal');
  assert.equal(classifyAnswer('No podemos atender', { language: 'es-ES' }).intent, 'refusal');
  assert.equal(classifyAnswer('정중히 거절합니다', { language: 'ko-KR' }).intent, 'refusal');
});

test('an English answer lands even when the call is in Thai', () => {
  assert.equal(classifyAnswer('no', { language: 'th-TH' }).answer, 'no');
  assert.equal(classifyAnswer('yes', { language: 'ja-JP' }).answer, 'yes');
  assert.equal(classifyAnswer('separate', { language: 'th-TH' }).answer, 'separate');
});

test('digit input maps to yes/no/cannot', () => {
  assert.equal(classifyAnswer('1', { language: 'en-US' }).answer, 'yes');
  assert.equal(classifyAnswer('2', { language: 'en-US' }).answer, 'no');
  assert.equal(classifyAnswer('3', { language: 'en-US' }).answer, 'unsure');
});

test('question polarity decides what a yes means', () => {
  assert.equal(mapAnswer('q_fryer', 'yes'), 'shared');
  assert.equal(mapAnswer('q_fryer', 'no'), 'separate');
  assert.equal(mapAnswer('q_board', 'yes'), 'separate');
  assert.equal(mapAnswer('q_board', 'no'), 'shared');
  assert.equal(mapAnswer('q_sauce', 'yes'), 'contains');
  assert.equal(mapAnswer('q_sauce', 'no'), 'free');
});

test('the call asks three questions then delivers a verdict', () => {
  const call = newCall();
  const opening = call.opening();
  assert.equal(opening.question, 'q_fryer');
  const second = call.handleSpeech('No, separate oil');
  assert.equal(second.question, 'q_board');
  const third = call.handleSpeech('Yes, separate board');
  assert.equal(third.question, 'q_sauce');
  const last = call.handleSpeech('No, no peanut in the sauce');
  assert.equal(last.done, true);
  assert.deepEqual(call.answers, { fryer: 'separate', board: 'separate', sauce: 'free' });
  assert.ok(['SAFE', 'CAUTION', 'DANGER'].includes(call.verdict().level));
});

test('a hedge triggers the chef follow-up and never confirms', () => {
  const call = newCall();
  call.opening();
  const first = call.handleSpeech('Probably, I think so');
  assert.equal(first.gated, true);
  assert.equal(first.question, 'q_fryer'); // still on the same question
  assert.equal(call.answers.fryer, 'hedged');
  assert.deepEqual(call.chefChecks, ['q_fryer']);
  const joined = first.segments.map((s) => s.text).join(' ');
  assert.match(joined, /chef/i);
});

test('two hedges in a row move on with the answer unconfirmed', () => {
  const call = newCall();
  call.opening();
  call.handleSpeech('Maybe');
  const second = call.handleSpeech('Probably');
  assert.equal(second.question, 'q_board');
  assert.equal(call.answers.fryer, 'hedged');
});

test('unintelligible answers are re-prompted twice, then recorded unknown', () => {
  const call = newCall();
  call.opening();
  const first = call.handleSpeech('mmm');
  assert.equal(first.question, 'q_fryer');
  const second = call.handleSpeech('zzz');
  assert.equal(second.question, 'q_board');
  assert.equal(call.answers.fryer, 'unknown');
});

test('the agent re-asks the question when asked who is calling', () => {
  const call = newCall();
  call.opening();
  const result = call.handleSpeech('Who is this?');
  assert.equal(result.heard.intent, 'identity');
  assert.equal(result.question, 'q_fryer');
  assert.match(result.segments.map((s) => s.text).join(' '), /SafeBite/);
});

test('a refusal ends the call politely', () => {
  const call = newCall();
  call.opening();
  const result = call.handleSpeech('We cannot accommodate this');
  assert.equal(result.done, true);
  assert.equal(call.ended, true);
});

test('DTMF answers work when speech does not', () => {
  const call = newCall();
  call.opening();
  const result = call.handleDtmf('2'); // no → separate oil
  assert.equal(result.question, 'q_board');
  assert.equal(call.answers.fryer, 'separate');
});

test('DTMF 0 repeats the question and 9 hangs up', () => {
  const call = newCall();
  call.opening();
  const repeat = call.handleDtmf('0');
  assert.equal(repeat.done, false);
  assert.equal(repeat.question, 'q_fryer');
  const hangup = call.handleDtmf('9');
  assert.equal(hangup.done, true);
});

test('the verdict gate holds when the kitchen only guessed', () => {
  const call = newCall();
  call.opening();
  call.handleSpeech('Probably');
  call.handleSpeech('No, separate oil');
  call.handleSpeech('Yes, separate board');
  call.handleSpeech('No, no peanut in the sauce');
  const verdict = call.verdict();
  assert.ok(verdict.hedges.q_fryer);
  assert.equal(verdict.gateHeld, true);
  // Peanut is listed in these dishes, so they stay dangerous regardless.
  assert.equal(verdict.level, 'DANGER');
});

test('the transcript keeps both sides in order', () => {
  const call = newCall();
  call.opening();
  call.handleSpeech('No, separate oil');
  const roles = call.transcript.map((t) => t.role);
  assert.deepEqual(roles.slice(0, 2), ['agent', 'agent']);
  assert.ok(roles.includes('restaurant'));
});

test('a guest joining turns the agent into an interpreter', () => {
  const call = newCall();
  const join = call.joinInterpreter();
  assert.equal(call.interpreter, true);
  assert.match(join.segments[0].text, /interpret|guest/i);
  const spoken = call.speakGuestLine('소스에 땅콩이 들어가나요?', 'น้ำซอสใส่ถั่วลิสงไหมคะ');
  assert.match(spoken[0].text, /น้ำซอสใส่ถั่วลิสง/);
  assert.equal(call.guestLines.length, 1);
  assert.ok(call.transcript.some((t) => t.role === 'guest'));
});

test('the bilingual demo repeats the line in English', () => {
  const call = newCall({ language: 'th-TH', bilingual: true });
  const intro = call.say('intro', { allergens: 'peanuts' });
  assert.equal(intro.length, 2);
  assert.equal(intro[1].lang, 'en-US');
});

test('every step is advanced exactly once in order', () => {
  const call = newCall();
  call.opening();
  assert.equal(call.step, 'q_fryer');
  call.handleSpeech('no');
  assert.equal(call.step, 'q_board');
  call.handleSpeech('yes');
  assert.equal(call.step, 'q_sauce');
  call.handleSpeech('no');
  assert.equal(call.step, 'closing');
  assert.deepEqual(STEPS, ['greeting', 'intro', 'q_fryer', 'q_board', 'q_sauce', 'verdict', 'closing']);
});
