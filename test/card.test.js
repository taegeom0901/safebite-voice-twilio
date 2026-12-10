import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChefCard, wrapText, renderPng, renderPdf, wrapJpegInPdf, CARD_SIZE } from '../src/chef-card.js';

const profile = [{ key: 'peanut', severity: 'anaphylaxis' }, { key: 'shellfish', severity: 'severe' }];

test('the card is rendered in the restaurant language', () => {
  const ja = buildChefCard({ profile, language: 'ja-JP', dishes: ['パッタイ'] });
  assert.match(ja, /アレルギーカード/);
  assert.match(ja, /ピーナッツ/);
  assert.match(ja, /119/);
});

test('Thai and Korean cards exist in their own scripts', () => {
  const th = buildChefCard({ profile, language: 'th-TH', dishes: [] });
  assert.match(th, /การ์ดแพ้อาหาร/);
  assert.match(th, /ถั่วลิสง/);
  assert.match(th, /1669/);
  const ko = buildChefCard({ profile, language: 'ko-KR', dishes: [] });
  assert.match(ko, /알레르기 카드/);
  assert.match(ko, /땅콩/);
});

test('confirmed kitchen facts are stamped onto the card', () => {
  const svg = buildChefCard({
    profile,
    language: 'es-ES',
    dishes: ['Pad Thai'],
    answers: { fryer: 'separate', board: 'shared', sauce: 'free' },
    verdict: 'CAUTION'
  });
  assert.match(svg, /CONFIRMADO POR TELÉFONO/);
  assert.match(svg, /✓/);
  assert.match(svg, /✕/);
  assert.match(svg, /SIN CONFIRMAR/);
});

test('a hedged answer shows as unconfirmed on the card', () => {
  const svg = buildChefCard({ profile, language: 'en-US', answers: { fryer: 'hedged', board: 'separate', sauce: 'free' }, verdict: 'CAUTION' });
  assert.match(svg, />\?</);
});

test('the card is a valid standalone SVG of the expected size', () => {
  const svg = buildChefCard({ profile, language: 'en-US', dishes: ['Pad Thai'] });
  assert.match(svg, /^<!DOCTYPE html>\s*<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, new RegExp(`width="${CARD_SIZE.width}"`));
  assert.equal((svg.match(/<svg/g) || []).length, 1);
});

test('text wrapping keeps CJK lines within the box', () => {
  const lines = wrapText('私はピーナッツに重度のアレルギーがあります（アナフィラキシー）。微量でも命に関わります。', 40);
  assert.ok(lines.length > 1);
  for (const line of lines) {
    assert.ok([...line].length <= 44, `line too long: ${line}`);
    assert.ok(line.length > 0);
  }
});

test('renders a PNG', async () => {
  const svg = buildChefCard({ profile, language: 'th-TH', dishes: ['ผัดไทย'] });
  const png = await renderPng(svg, { width: 540 });
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('renders a one-page PDF with the image embedded', async () => {
  const svg = buildChefCard({ profile, language: 'ko-KR', dishes: ['팟타이'] });
  const pdf = await renderPdf(svg);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.match(pdf.toString('latin1'), /\/DCTDecode/);
  assert.match(pdf.toString('latin1'), /%%EOF/);
});

test('the PDF writer produces a cross-reference table with real offsets', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = wrapJpegInPdf(jpeg, 100, 100, 540, 720);
  const text = pdf.toString('latin1');
  assert.match(text, /xref/);
  assert.match(text, /startxref/);
  const startxref = Number(text.split('startxref\n')[1].split('\n')[0]);
  assert.ok(startxref > 0 && startxref < pdf.length);
});
