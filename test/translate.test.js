import test from 'node:test';
import assert from 'node:assert/strict';
import { translateAnswer, translateGuestLine, phraseFor, listPhrases, llmTranslate, PHRASEBOOK } from '../src/translate.js';

test('translates an answer through the question it belongs to', () => {
  const out = translateAnswer('油は別です', { fromLang: 'ja-JP', toLang: 'en-US', question: 'q_fryer' });
  assert.match(out.text, /separate frying oil/i);
  assert.equal(out.answer, 'separate');
  assert.equal(out.engine, 'glossary');
});

test('the same answer means the opposite thing on the board question', () => {
  const fryer = translateAnswer('Same one', { fromLang: 'en-US', toLang: 'en-US', question: 'q_fryer' });
  const board = translateAnswer('Same one', { fromLang: 'en-US', toLang: 'en-US', question: 'q_board' });
  assert.match(fryer.text, /same frying oil/i);
  assert.match(board.text, /same board/i);
});

test('translates into Korean as well as English', () => {
  const out = translateAnswer('ないです', { fromLang: 'ja-JP', toLang: 'ko-KR', question: 'q_sauce' });
  assert.match(out.text, /소스/);
});

test('a hedge is translated as a hedge, never as a confirmation', () => {
  const out = translateAnswer('たぶん大丈夫です', { fromLang: 'ja-JP', toLang: 'en-US', question: 'q_fryer' });
  assert.match(out.text, /probably/i);
  assert.doesNotMatch(out.text, /^Yes/i);
});

test('a refusal is translated as a refusal', () => {
  const out = translateAnswer('お断りします', { fromLang: 'ja-JP', toLang: 'en-US' });
  assert.match(out.text, /decline/i);
});

test('the phrasebook covers six things a guest actually says', () => {
  const phrases = listPhrases();
  assert.equal(phrases.length, 6);
  for (const p of phrases) assert.ok(p.label.en && p.label.ko);
});

test('a phrase is pre-translated into the kitchen language', () => {
  assert.match(phraseFor('ask_chef', 'th-TH'), /เชฟ/);
  assert.match(phraseFor('skip_dish', 'ja-JP'), /遠慮/);
  assert.match(phraseFor('thank_you', 'es-ES'), /gracias/i);
  assert.equal(phraseFor('nope', 'th-TH'), null);
});

test('every phrase exists in all five languages', () => {
  for (const [id, entry] of Object.entries(PHRASEBOOK)) {
    for (const lang of ['en', 'ja', 'es', 'th', 'ko']) {
      assert.ok(entry[lang], `${id} missing ${lang}`);
    }
  }
});

test('a guest line with a phrase id needs no API key', async () => {
  const out = await translateGuestLine('', { toLang: 'th-TH', phraseId: 'ask_chef', env: {} });
  assert.equal(out.engine, 'phrasebook');
  assert.match(out.text, /เชฟ/);
});

test('free-form speech without a key fails honestly instead of inventing a translation', async () => {
  const out = await translateGuestLine('소스에 땅콩이 들어가나요?', { toLang: 'th-TH', env: {} });
  assert.equal(out.text, null);
  assert.equal(out.engine, 'none');
});

test('the LLM path returns null rather than throwing when it cannot reach a provider', async () => {
  const out = await llmTranslate('hello', { env: { OPENAI_API_KEY: 'sk-invalid' } });
  assert.equal(out, null);
});
