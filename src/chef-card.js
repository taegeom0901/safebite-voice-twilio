/**
 * The chef card.
 *
 * The thing a traveller actually holds up across a counter: one screen, the guest's
 * language, the allergens in the largest type on the page, the three kitchen facts
 * that matter, and the emergency number of the country they are standing in.
 * After the phone call the same card comes back stamped with what the kitchen
 * confirmed, so it is evidence rather than a plea.
 */

import { allergenLabel, ALLERGENS } from './data/allergens.js';
import { chefCardText, languageOf } from './i18n.js';

const FONT = "'Noto Sans CJK KR','Noto Sans CJK JP','Noto Sans Thai','Loma','FreeSans',sans-serif";
const W = 1080;
const H = 1440;

const COLORS = {
  paper: '#0b1220',
  ink: '#f8fafc',
  muted: '#94a3b8',
  line: '#1e293b',
  danger: '#ef4444',
  safe: '#22c55e',
  amber: '#f59e0b',
  brand: '#38bdf8'
};

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

/**
 * Wrap by measured-ish width: CJK glyphs count double, Latin about one unit.
 * CJK has no spaces to break on, so this walks characters rather than words.
 */
export function wrapText(text, maxUnits) {
  const units = (ch) => (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/.test(ch) ? 2 : 1);
  const chars = [...String(text)];
  const lines = [];
  let line = '';
  let width = 0;
  for (const ch of chars) {
    if (ch === '\n') {
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      width = 0;
      continue;
    }
    const unit = units(ch);
    // Never break before a combining mark (Thai vowels/tones, Latin accents): a
    // floating mark on its own line is unreadable to the person holding the card.
    const combining = /[\u0300-\u036f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/u.test(ch);
    if (!combining && width + unit > maxUnits && line.trim()) {
      const space = line.lastIndexOf(' ');
      if (space > maxUnits / 3) {
        lines.push(line.slice(0, space).trimEnd());
        line = line.slice(space + 1);
        width = [...line].reduce((n, c) => n + units(c), 0);
      } else {
        lines.push(line.trimEnd());
        line = '';
        width = 0;
      }
    }
    line += ch;
    width += unit;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

function textBlock(lines, { x, y, size, fill = COLORS.ink, weight = 400, leading = 1.45, anchor = 'start' }) {
  return lines.map((line, i) => (
    `<text x="${x}" y="${y + i * size * leading}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(line)}</text>`
  )).join('\n');
}

function chip(x, y, w, label, tone = COLORS.danger) {
  return [
    `<rect x="${x}" y="${y}" width="${w}" height="${72}" rx="18" fill="${tone}" fill-opacity="0.14" stroke="${tone}" stroke-opacity="0.55" stroke-width="2"/>`,
    `<text x="${x + w / 2}" y="${y + 46}" font-family="${FONT}" font-size="30" font-weight="700" fill="${tone}" text-anchor="middle">${esc(label)}</text>`
  ].join('\n');
}

function checkRow(x, y, label, state) {
  const mark = state === 'yes' ? '✓' : state === 'no' ? '✕' : '?';
  const tone = state === 'yes' ? COLORS.safe : state === 'no' ? COLORS.danger : COLORS.amber;
  return [
    `<circle cx="${x + 20}" cy="${y - 11}" r="20" fill="${tone}" fill-opacity="0.16" stroke="${tone}" stroke-width="2"/>`,
    `<text x="${x + 20}" y="${y - 2}" font-family="${FONT}" font-size="24" font-weight="800" fill="${tone}" text-anchor="middle">${mark}</text>`,
    `<text x="${x + 56}" y="${y}" font-family="${FONT}" font-size="27" font-weight="600" fill="${COLORS.ink}">${esc(label)}</text>`
  ].join('\n');
}

const CONFIRM_LABELS = {
  en: { fryer: 'Separate frying oil', board: 'Separate board and knife', sauce: 'Sauce base is free of it' },
  ja: { fryer: '揚げ油を分けている', board: 'まな板・包丁を分けている', sauce: 'ソースに含まれていない' },
  es: { fryer: 'Aceite de fritura separado', board: 'Tabla y cuchillo separados', sauce: 'La salsa no lo contiene' },
  th: { fryer: 'แยกน้ำมันทอด', board: 'แยกเขียงและมีด', sauce: 'น้ำซอสไม่ใส่' },
  ko: { fryer: '튀김기름 분리', board: '도마·칼 분리', sauce: '소스에 없음' }
};

/**
 * @param {object} card
 * @param {Array<{key:string}>} card.profile
 * @param {string} card.language
 * @param {string[]} card.dishes
 * @param {{fryer?:string,board?:string,sauce?:string}} [card.answers] 'separate'|'free'|'shared'|'contains'|'unknown'
 * @param {string} [card.verdict] SAFE | CAUTION | DANGER
 * @param {object} [card.venue]
 */
export function buildChefCard(card) {
  const lang = languageOf(card.language);
  const short = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' }[lang.code] || 'en';
  const keys = (card.profile || []).map((p) => (typeof p === 'string' ? p : p.key)).filter(Boolean);
  const copy = chefCardText(keys, lang.code, { dishes: card.dishes || [] });
  const labels = CONFIRM_LABELS[short] || CONFIRM_LABELS.en;

  const answered = ['fryer', 'board', 'sauce'].filter((k) => card.answers?.[k] && card.answers[k] !== 'unknown');
  const confirmed = answered.length > 0;
  const stateFor = (kind) => {
    const a = card.answers?.[kind];
    if (a === 'unknown' || a === undefined) return 'unknown';
    if (kind === 'sauce') return a === 'free' ? 'yes' : a === 'contains' ? 'no' : 'unknown';
    return a === 'separate' ? 'yes' : a === 'shared' ? 'no' : 'unknown';
  };

  const allergenChips = keys.slice(0, 3).map((key, i) => {
    // No emoji: librsvg falls back to a box for colour emoji, and a card with a box
    // where "peanut" should be is worse than a card with a word.
    const label = allergenLabel(key, short);
    return chip(72 + i * ((W - 144) / Math.min(3, keys.length)) , 372, (W - 144) / Math.min(3, keys.length) - 16, label);
  }).join('\n');

  const bodyStart = 488;
  // Width in wrap units: a CJK glyph is ~2 units wide and ~1em tall, so the number of
  // units that fit is (available px) / (type size / 2).
  const unitsFor = (px, size) => Math.max(12, Math.floor(px / (size / 2)));
  const bodyUnits = unitsFor(W - 144, 30);
  const bodyLines = copy.lines.flatMap((line) => wrapText(line, bodyUnits));
  const body = textBlock(bodyLines, { x: 72, y: bodyStart, size: 30, leading: 1.45, fill: COLORS.ink, weight: 500 });

  // Lay the footer out relative to the content: a long body plus a confirmation block
  // must not run into the verdict line or into each other.
  const lineHeight = 30 * 1.45;
  const bodyBottom = bodyStart + bodyLines.length * lineHeight;
  const confirmTop = bodyBottom + 40;
  const confirmHeight = confirmed ? 56 + 50 * 3 : 0;
  const ruleY = Math.min(H - 270, confirmTop + confirmHeight + 26);
  const verdictY = ruleY + 56;
  const noteY = verdictY + 52;

  const confirmBlock = confirmed
    ? [
      `<text x="72" y="${confirmTop}" font-family="${FONT}" font-size="24" font-weight="800" fill="${COLORS.brand}" letter-spacing="2">${esc(short === 'ko' ? '전화로 확인함' : short === 'ja' ? '電話で確認済み' : short === 'es' ? 'CONFIRMADO POR TELÉFONO' : short === 'th' ? 'ยืนยันทางโทรศัพท์' : 'CONFIRMED BY PHONE')}</text>`,
      checkRow(72, confirmTop + 54, labels.fryer, stateFor('fryer')),
      checkRow(72, confirmTop + 104, labels.board, stateFor('board')),
      checkRow(72, confirmTop + 154, labels.sauce, stateFor('sauce'))
    ].join('\n')
    : '';

  const dishNote = copy.dishNote
    ? textBlock(wrapText(copy.dishNote, unitsFor(W - 144, 22)), { x: 72, y: noteY, size: 22, fill: COLORS.muted })
    : '';

  const verdictTone = card.verdict === 'SAFE' ? COLORS.safe : card.verdict === 'DANGER' ? COLORS.danger : COLORS.amber;
  const verdictText = card.verdict
    ? { SAFE: { en: 'VERIFIED SAFE', ja: '確認済み・安全', es: 'VERIFICADO', th: 'ยืนยันแล้ว', ko: '확인됨·안전' }, DANGER: { en: 'DO NOT SERVE', ja: '提供不可', es: 'NO SERVIR', th: 'ห้ามเสิร์ฟ', ko: '제공 금지' }, CAUTION: { en: 'UNCONFIRMED', ja: '未確認', es: 'SIN CONFIRMAR', th: 'ยังไม่ยืนยัน', ko: '미확인' } }[card.verdict]?.[short]
    : null;

  return `<!DOCTYPE html>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${COLORS.paper}"/>
  <rect x="0" y="0" width="${W}" height="10" fill="${verdictTone}"/>
  <text x="72" y="96" font-family="${FONT}" font-size="22" font-weight="800" fill="${COLORS.brand}" letter-spacing="3">SAFEBITE VOICE · ${esc((card.venue?.name?.en || 'TRAVEL ALLERGY CARD').toUpperCase())}</text>
  <text x="72" y="196" font-family="${FONT}" font-size="64" font-weight="800" fill="${COLORS.ink}">${esc(copy.title)}</text>
  <text x="72" y="252" font-family="${FONT}" font-size="30" font-weight="600" fill="${COLORS.muted}">${esc(copy.allergens)}</text>
  <line x1="72" y1="300" x2="${W - 72}" y2="300" stroke="${COLORS.line}" stroke-width="2"/>
  ${allergenChips}
  ${body}
  ${confirmBlock}
  <line x1="72" y1="${ruleY}" x2="${W - 72}" y2="${ruleY}" stroke="${COLORS.line}" stroke-width="2"/>
  ${verdictText ? `<text x="72" y="${verdictY}" font-family="${FONT}" font-size="30" font-weight="800" fill="${verdictTone}">${esc(verdictText)}</text>` : ''}
  <text x="${W - 72}" y="${verdictY}" font-family="${FONT}" font-size="30" font-weight="700" fill="${COLORS.muted}" text-anchor="end">${esc(copy.emergency)}</text>
  ${dishNote}
  <text x="72" y="${H - 52}" font-family="${FONT}" font-size="20" fill="${COLORS.muted}">${esc(copy.footer)}</text>
</svg>`;
}

export async function renderPng(svg, { width = 1080 } = {}) {
  const sharp = (await import('sharp')).default;
  return sharp(Buffer.from(svg), { density: 144 })
    .resize({ width })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * A one-page PDF holding the card as a JPEG. No font embedding, no missing glyphs:
 * whatever the browser-quality renderer produced is what the kitchen receives.
 */
export async function renderPdf(svg, { pageWidth = 540, pageHeight = 720 } = {}) {
  const sharp = (await import('sharp')).default;
  const jpeg = await sharp(Buffer.from(svg), { density: 150 })
    .resize({ width: 1080 })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
  const meta = await sharp(jpeg).metadata();
  return wrapJpegInPdf(jpeg, meta.width, meta.height, pageWidth, pageHeight);
}

export function wrapJpegInPdf(jpeg, imgW, imgH, pageW, pageH) {
  const objects = [];
  const content = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  objects[1] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[2] = Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objects[3] = Buffer.from(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  const imgHeader = Buffer.from(
    `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  objects[4] = Buffer.concat([imgHeader, jpeg, Buffer.from('\nendstream')]);
  objects[5] = Buffer.from(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`);

  const chunks = [Buffer.from('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n', 'binary')];
  let offset = chunks[0].length;
  const xref = [];
  for (let i = 1; i < objects.length; i++) {
    xref[i] = offset;
    const head = Buffer.from(`${i} 0 obj\n`);
    const tail = Buffer.from('\nendobj\n');
    chunks.push(head, objects[i], tail);
    offset += head.length + objects[i].length + tail.length;
  }
  const startxref = offset;
  const xrefRows = ['xref', `0 ${objects.length}`, '0000000000 65535 f '];
  for (let i = 1; i < objects.length; i++) xrefRows.push(`${String(xref[i]).padStart(10, '0')} 00000 n `);
  chunks.push(Buffer.from(`${xrefRows.join('\n')}\ntrailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

export const CARD_SIZE = { width: W, height: H };
