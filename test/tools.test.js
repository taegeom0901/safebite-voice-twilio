import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, functionSchemas, runTool, ToolError } from '../src/tools.js';
import { RestaurantCall } from '../src/conversation.js';
import { analyzeDish } from '../src/allergy-engine.js';
import { getVenue } from '../src/data/menus.js';

const bangkok = getVenue('bangkok-street');
const profile = [{ key: 'peanut', severity: 'anaphylaxis' }];

function freshCall() {
  const items = bangkok.dishes.slice(0, 3).map((d) => analyzeDish(d, profile, bangkok.kitchen));
  return new RestaurantCall({ venue: bangkok, items, profile, language: 'en-US' });
}

test('every tool has a schema an LLM can be given', () => {
  const schemas = functionSchemas();
  assert.equal(schemas.length, TOOLS.length);
  for (const schema of schemas) {
    assert.equal(schema.type, 'function');
    assert.ok(schema.function.name);
    assert.ok(schema.function.description);
    assert.equal(schema.function.parameters.type, 'object');
    for (const required of schema.function.parameters.required || []) {
      assert.ok(schema.function.parameters.properties[required], `${schema.function.name} requires an undocumented property ${required}`);
    }
  }
});

test('lookup_dish_risk answers with the engine verdict', async () => {
  const out = await runTool('lookup_dish_risk', { dishId: 'pad-thai', venueId: 'bangkok-street', profile });
  assert.equal(out.level, 'DANGER');
  assert.equal(out.order, 'DO_NOT_ORDER');
  assert.ok(out.matches.some((m) => m.allergen === 'peanut'));
});

test('unknown tools, venues and dishes fail loudly', async () => {
  await assert.rejects(() => runTool('delete_everything', {}), ToolError);
  await assert.rejects(() => runTool('lookup_dish_risk', { dishId: 'nope', venueId: 'bangkok-street', profile }), ToolError);
  await assert.rejects(() => runTool('lookup_dish_risk', { dishId: 'pad-thai', venueId: 'atlantis', profile }), ToolError);
  await assert.rejects(() => runTool('record_answer', {}), ToolError);
});

test('record_answer writes the answer onto the live call', async () => {
  const call = freshCall();
  const out = await runTool('record_answer', { question: 'q_fryer', value: 'separate', utterance: 'no, separate oil' }, { call });
  assert.equal(out.value, 'separate');
  assert.equal(call.answers.fryer, 'separate');
  assert.ok(call.transcript.some((t) => t.role === 'tool' && /record_answer/.test(t.text)));
});

test('record_answer rejects a value the engine cannot use', async () => {
  const call = freshCall();
  await assert.rejects(() => runTool('record_answer', { question: 'q_fryer', value: 'maybe-ish' }, { call }), ToolError);
  await assert.rejects(() => runTool('record_answer', { question: 'q_oven', value: 'separate' }, { call }), ToolError);
});

test('request_chef_check is idempotent per question', async () => {
  const call = freshCall();
  await runTool('request_chef_check', { question: 'q_fryer', reason: 'hedged' }, { call });
  await runTool('request_chef_check', { question: 'q_fryer', reason: 'hedged again' }, { call });
  assert.deepEqual(call.chefChecks, ['q_fryer']);
  assert.equal(call.chefAsked.q_fryer, true);
});

test('the agent records its own actions as tool calls', () => {
  const call = freshCall();
  call.opening();
  call.handleSpeech('Probably fine');
  assert.equal(call.answers.fryer, 'hedged');
  assert.deepEqual(call.chefChecks, ['q_fryer']);
  const toolLines = call.transcript.filter((t) => t.role === 'tool').map((t) => t.text);
  assert.ok(toolLines.some((l) => l.startsWith('record_answer')));
  assert.ok(toolLines.some((l) => l.startsWith('request_chef_check')));
});

test('translate_line translates through the question', async () => {
  const out = await runTool('translate_line', { text: '別です', fromLang: 'ja-JP', toLang: 'en-US', question: 'q_fryer' });
  assert.match(out.text, /separate/i);
});

test('build_chef_card returns the card copy in the requested language', async () => {
  const out = await runTool('build_chef_card', { language: 'ja-JP' }, { profile });
  assert.match(out.title, /アレルギーカード/);
});
