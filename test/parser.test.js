import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMenu, extractPrice, matchDish, detectLanguage, guessVenue } from '../src/menu-parser.js';
import { getVenue } from '../src/data/menus.js';

test('extracts prices in yen, euro, baht and won', () => {
  assert.equal(extractPrice('鶏の唐揚げ 680円').price, 680);
  assert.equal(extractPrice('Gambas al ajillo €9.00').price, 9);
  assert.equal(extractPrice('Pad Thai ฿70').price, 70);
  assert.equal(extractPrice('떡볶이 ₩5,000').price, 5000);
});

test('a line without a price yields null instead of guessing', () => {
  const out = extractPrice('Som tam');
  assert.equal(out.price, null);
  assert.equal(out.rest, 'Som tam');
});

test('detects the script of a menu', () => {
  assert.equal(detectLanguage('居酒屋 たけ お品書き'), 'ja');
  assert.equal(detectLanguage('광장시장 분식'), 'ko');
  assert.equal(detectLanguage('Pad Thai ผัดไทย'), 'th');
  assert.equal(detectLanguage('Patatas bravas'), 'latin');
});

test('matches a dish from a messy OCR line', () => {
  const hit = matchDish('鶏 の 唐 揚 げ   680 円');
  assert.equal(hit?.dish.id, 'tori-karaage');
  assert.ok(hit.confidence >= 0.58);
});

test('matches a Thai dish even when the tone marks are lost', () => {
  const hit = matchDish('Som tam - สัมตํา   850');
  assert.equal(hit?.dish.id, 'som-tam');
});

test('matches Spanish dishes without their accents', () => {
  const hit = matchDish('Jamon iberico 1400');
  assert.equal(hit?.dish.id, 'jamon');
  const tortilla = matchDish('Tortilla espanola €5.50');
  assert.equal(tortilla?.dish.id, 'tortilla');
});

test('parses a pasted menu into dishes with a language and stats', () => {
  const parsed = parseMenu('Pad Thai 70\nSom tam 50\nGreen curry 80');
  assert.equal(parsed.dishes.length, 3);
  assert.equal(parsed.stats.matched, 3);
  assert.equal(parsed.language, 'latin');
  assert.equal(parsed.dishes[0].price, 70);
});

test('drops headers, opening hours and addresses', () => {
  const parsed = parseMenu('MENU\n営業時間 17:00 - 23:00\n新宿区西新宿 3-14-2\n鶏の唐揚げ 680');
  assert.equal(parsed.dishes.length, 1);
  assert.equal(parsed.dishes[0].id, 'tori-karaage');
});

test('section headings and allergen notices are not dishes', () => {
  const parsed = parseMenu('お品書き\nおつまみ\nアレルギーをお持ちのお客様はスタッフまで\n鶏の唐揚げ 680');
  assert.equal(parsed.dishes.length, 1);
});

test('an unfamiliar dish with a price becomes an unverified dish', () => {
  const parsed = parseMenu('Chef’s special 1200');
  assert.equal(parsed.dishes.length, 1);
  assert.equal(parsed.dishes[0].unverified, true);
  assert.equal(parsed.dishes[0].price, 1200);
});

test('an unverified line keeps its words so allergens can still be read', () => {
  const parsed = parseMenu('Peanut butter noodles 900');
  const dish = parsed.dishes[0];
  assert.equal(dish.unverified, true);
  assert.deepEqual(dish.ingredients, ['Peanut butter noodles']);
});

test('OCR confetti without letters is discarded', () => {
  const parsed = parseMenu('||| 4444 ==\n@@ ## 999');
  assert.equal(parsed.dishes.length, 0);
});

test('a menu with no prices still parses when it is short', () => {
  const parsed = parseMenu('Patatas bravas\nGambas al ajillo');
  assert.equal(parsed.dishes.length, 2);
});

test('guessVenue recognises the menu a photo came from', () => {
  const parsed = parseMenu('Pad Thai 70\nSom tam 50\nMoo ping 40');
  assert.equal(guessVenue(parsed.dishes)?.id, 'bangkok-street');
});

test('duplicate lines do not become duplicate dishes', () => {
  const parsed = parseMenu('Pad Thai 70\nPad Thai 70');
  assert.equal(parsed.dishes.length, 1);
  assert.ok(parsed.lines.some((l) => l.type === 'duplicate'));
});

test('venue hints restrict matching to that restaurant', () => {
  const seoul = getVenue('seoul-bunsik');
  const hit = matchDish('김밥 ₩3,500', { venueId: seoul.id });
  assert.equal(hit?.dish.id, 'gimbap');
});
