import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAllergens, allergenLabel, ALLERGEN_KEYS } from '../src/data/allergens.js';

test('detects a Latin allergen word with a word boundary', () => {
  assert.deepEqual(detectAllergens('Peanut sauce'), ['peanut']);
  assert.deepEqual(detectAllergens('fried in peanut oil'), ['peanut']);
});

test('does not fire on a substring inside a longer word', () => {
  assert.deepEqual(detectAllergens('soybean'), ['soy']);          // soy is an alias of its own
  assert.deepEqual(detectAllergens('aubergine'), []);             // egg is not inside aubergine
  assert.deepEqual(detectAllergens('swordfish'), []);             // fish needs a boundary
});

test('reads Japanese allergens', () => {
  assert.deepEqual(detectAllergens('ピーナッツソース'), ['peanut']);
  assert.deepEqual(new Set(detectAllergens('エビの天ぷら')), new Set(['shellfish']));
  assert.deepEqual(new Set(detectAllergens('そば粉')), new Set(['buckwheat', 'wheat']));
});

test('reads Spanish and Thai and Korean allergens', () => {
  assert.deepEqual(detectAllergens('gambas al ajillo'), ['shellfish']);
  assert.deepEqual(detectAllergens('pan con tomate'), ['wheat']);
  assert.deepEqual(detectAllergens('ผัดไทยใส่ถั่วลิสง'), ['peanut']);
  assert.deepEqual(detectAllergens('새우젓 김치'), ['shellfish']);
});

test('short CJK aliases inside unrelated words are not evidence', () => {
  // "พนักงาน" (staff) contains งา (sesame); "세계" contains 게 (crab).
  assert.deepEqual(detectAllergens('แจ้งพนักงานก่อนสั่ง'), []);
  assert.deepEqual(detectAllergens('세계 최고'), []);
});

test('every allergen has a label in all five languages', () => {
  for (const key of ALLERGEN_KEYS) {
    for (const lang of ['en', 'ja', 'es', 'th', 'ko']) {
      assert.ok(allergenLabel(key, lang), `${key} missing ${lang}`);
    }
  }
});

test('unknown allergen keys fall back to the key itself', () => {
  assert.equal(allergenLabel('unicorn', 'en'), 'unicorn');
});
