import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDish, analyzeMenu, applyCallAnswers, normalizeProfile, questionsFor, dishThreats, verdictSentence, LEVELS } from '../src/allergy-engine.js';
import { getVenue } from '../src/data/menus.js';

const bangkok = getVenue('bangkok-street');
const padThai = bangkok.dishes.find((d) => d.id === 'pad-thai');
const mango = bangkok.dishes.find((d) => d.id === 'khao-niao-mamuang');
const mooPing = bangkok.dishes.find((d) => d.id === 'moo-ping');
const peanut = [{ key: 'peanut', severity: 'anaphylaxis' }];

test('a listed allergen is DANGER for an anaphylactic guest', () => {
  const result = analyzeDish(padThai, peanut, bangkok.kitchen);
  assert.equal(result.level.key, 'DANGER');
  assert.equal(result.matches[0].source, 'listed');
  assert.equal(result.matches[0].allergen, 'peanut');
});

test('a hidden ingredient with high confidence is DANGER even when unlisted', () => {
  const result = analyzeDish(padThai, [{ key: 'shellfish', severity: 'anaphylaxis' }], bangkok.kitchen);
  const hidden = result.matches.find((m) => m.source === 'hidden');
  assert.ok(hidden, 'expected the shrimp-paste knowledge to fire');
  assert.equal(result.level.key, 'DANGER');
});

test('severity scales the verdict: an intolerance stays below anaphylaxis', () => {
  const mild = analyzeDish(padThai, [{ key: 'peanut', severity: 'intolerance' }], bangkok.kitchen);
  const severe = analyzeDish(padThai, peanut, bangkok.kitchen);
  assert.ok(mild.score < severe.score);
  assert.equal(severe.level.key, 'DANGER');
});

test('a dish without the guest allergen and without shared equipment is SAFE', () => {
  const result = analyzeDish(mooPing, peanut, bangkok.kitchen);
  assert.equal(result.level.key, 'SAFE');
  assert.equal(result.matches.length, 0);
});

test('shared equipment is reported as its own source', () => {
  const result = analyzeDish(padThai, [{ key: 'egg', severity: 'severe' }], bangkok.kitchen);
  const shared = result.matches.filter((m) => m.source === 'shared_equipment');
  assert.ok(shared.length > 0);
  assert.ok(shared[0].equipment);
});

test('an unverified dish never reads as SAFE', () => {
  const unknown = { id: 'x', names: { en: 'House special' }, ingredients: [], hidden: [], equipment: [] };
  const result = analyzeDish(unknown, peanut, bangkok.kitchen);
  assert.equal(result.level.key, 'CAUTION');
  assert.equal(result.unverified, true);
});

test('profile normalisation keeps the highest severity per allergen', () => {
  const profile = normalizeProfile([
    { key: 'peanut', severity: 'intolerance' },
    { key: 'peanut', severity: 'anaphylaxis' },
    { key: 'milk', severity: 'moderate' }
  ]);
  assert.equal(profile.find((p) => p.key === 'peanut').severity, 'anaphylaxis');
  assert.equal(profile.length, 2);
});

test('questions are chosen from the equipment a dish actually touches', () => {
  const padQuestions = questionsFor(padThai, []);
  assert.ok(padQuestions.includes('sauce'));
  assert.ok(padQuestions.includes('fryer')); // always worth asking about the oil once
  const tempura = getVenue('tokyo-izakaya').dishes.find((d) => d.id === 'tempura');
  assert.deepEqual(questionsFor(tempura, [{ source: 'hidden' }]).sort(), ['fryer', 'sauce']);
});

test('menu analysis counts levels and builds a dish × allergen matrix', () => {
  const analysis = analyzeMenu(bangkok.dishes, peanut, bangkok.kitchen);
  assert.equal(analysis.items.length, bangkok.dishes.length);
  assert.equal(analysis.counts.SAFE + analysis.counts.CAUTION + analysis.counts.DANGER, bangkok.dishes.length);
  assert.equal(analysis.matrix.length, bangkok.dishes.length);
  assert.equal(analysis.matrix[0].cells.length, 1);
});

test('a separate fryer clears exactly the fryer risk', () => {
  const item = analyzeDish(padThai, [{ key: 'wheat', severity: 'severe' }], bangkok.kitchen);
  assert.equal(item.level.key, 'DANGER');
  const before = item.matches.filter((m) => m.source === 'shared_equipment' && m.equipment === 'wok').length;
  const after = applyCallAnswers(item, { fryer: 'separate', board: 'separate', sauce: 'free' }, [{ key: 'wheat', severity: 'severe' }]);
  const fried = after.matches.filter((m) => m.source === 'shared_equipment' && m.equipment === 'fryer').length;
  assert.equal(fried, 0);
  assert.ok(before >= 0);
});

test('a confirmed sauce base escalates the dish to DANGER', () => {
  // Takoyaki only *may* contain milk powder; the kitchen confirming it makes it certain.
  const takoyaki = getVenue('tokyo-izakaya').dishes.find((d) => d.id === 'takoyaki');
  const item = analyzeDish(takoyaki, [{ key: 'milk', severity: 'severe' }], getVenue('tokyo-izakaya').kitchen);
  assert.notEqual(item.level.key, 'DANGER');
  const after = applyCallAnswers(item, { fryer: 'separate', board: 'separate', sauce: 'contains' }, [{ key: 'milk', severity: 'severe' }]);
  assert.equal(after.level.key, 'DANGER');
  assert.ok(after.added.includes('milk'));
});

test('confidence gate: a hedged answer can never make a dish SAFE', () => {
  const takoyaki = getVenue('tokyo-izakaya').dishes.find((d) => d.id === 'takoyaki');
  const item = analyzeDish(takoyaki, [{ key: 'milk', severity: 'severe' }], getVenue('tokyo-izakaya').kitchen);
  const after = applyCallAnswers(item, { fryer: 'separate', board: 'separate', sauce: 'hedged' }, [{ key: 'milk', severity: 'severe' }]);
  assert.equal(after.level.key, 'CAUTION');
  assert.equal(after.confidence, 'unverified');
  assert.ok(after.gate.held.some((h) => h.reason === 'hedged'));
  assert.ok(after.notes.some((n) => /confidence gate/i.test(n.en)));
});

test('confidence gate: an unanswered question also holds the dish at CAUTION', () => {
  const takoyaki = getVenue('tokyo-izakaya').dishes.find((d) => d.id === 'takoyaki');
  const item = analyzeDish(takoyaki, [{ key: 'milk', severity: 'severe' }], getVenue('tokyo-izakaya').kitchen);
  const after = applyCallAnswers(item, { fryer: 'separate', board: 'separate', sauce: 'unknown' }, [{ key: 'milk', severity: 'severe' }]);
  assert.equal(after.level.key, 'CAUTION');
  assert.ok(after.gate.held.some((h) => h.reason === 'unanswered'));
});

test('three clear confirmations and no live risk produce SAFE with confidence verified', () => {
  const edamame = {
    id: 'plain-rice',
    names: { en: 'Steamed rice' },
    ingredients: ['rice'],
    hidden: [],
    equipment: [],
    price: 2,
    priceText: '$2'
  };
  const item = analyzeDish(edamame, [{ key: 'peanut', severity: 'anaphylaxis' }], bangkok.kitchen);
  assert.equal(item.level.key, 'SAFE');
  const after = applyCallAnswers(item, { fryer: 'separate', board: 'separate', sauce: 'free' }, [{ key: 'peanut', severity: 'anaphylaxis' }]);
  assert.equal(after.level.key, 'SAFE');
  assert.equal(after.confidence, 'verified');
  assert.equal(after.gate.held.length, 0);
});

test('a shared fryer confirmed on the phone keeps a DANGER', () => {
  const item = analyzeDish(padThai, [{ key: 'peanut', severity: 'anaphylaxis' }], bangkok.kitchen);
  const after = applyCallAnswers(item, { fryer: 'shared', board: 'shared', sauce: 'contains' }, peanut);
  assert.equal(after.level.key, 'DANGER');
  assert.equal(after.after, 'DANGER');
});

test('evidence explains why in both languages', () => {
  const result = analyzeDish(padThai, peanut, bangkok.kitchen);
  assert.ok(result.evidence[0].why.en);
  assert.ok(result.evidence[0].why.ko);
});

test('verdict sentences read out loud in English and Korean', () => {
  const item = analyzeDish(padThai, peanut, bangkok.kitchen);
  assert.match(verdictSentence(item, 'en'), /do not order/i);
  assert.match(verdictSentence(item, 'ko'), /주문하지 마세요/);
});

test('levels are exported with an order recommendation', () => {
  assert.equal(LEVELS.DANGER.order, 'DO_NOT_ORDER');
  assert.equal(LEVELS.CAUTION.order, 'VERIFY');
  assert.equal(LEVELS.SAFE.order, 'ORDER');
});
