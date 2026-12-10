/**
 * Menu text → dishes.
 *
 * Everything that reaches the engine starts as text: an OCR pass over a photographed
 * menu, a pasted menu, or a vision model's transcription. OCR text is noisy — spaces
 * inserted inside Japanese words, prices welded onto dish names, section headers,
 * opening hours — so this parser is deliberately forgiving and records what it
 * matched, how sure it is, and what it could not recognise.
 */

import { VENUES, buildNameIndex, normalize } from './data/menus.js';
import { detectAllergens } from './data/allergens.js';

const NAME_INDEX = buildNameIndex();

const CURRENCY_BY_VENUE = { JPY: '¥', EUR: '€', THB: '฿', KRW: '₩' };

/** Lines that are never dishes. */
const NOISE = [
  /^(menu|お品書き|お品書|メニュー|carta|menú|menu du jour|เมนู|메뉴)$/i,
  /^(open|hours|opening|営業時間|영업시간|เปิด|abierto)\b/i,
  /^(tel|phone|instagram|@|www\.|https?:)/i,
  /^(tax|service|consumo|vat|부가세|서비스료|servicio)\b/i,
  /^(allergen|allergy|アレルギー|alérgeno|alergia|สารก่อภูมิแพ้|แจ้งพนักงาน|알레르기)\s*(info|情報|정보|note|notice)?\b/i,
  /(แจ้งพนักงาน|アレルギーをお持ち|알레르기가 있으|alergia|allergy|allergen)/i,
  /^(since|established|est\.?|창업|創業)\b/i,
  /^[-=_*·•~\s]+$/,
  /^\d{1,4}$/
];

/** Section headings that survive OCR as short lines: never food. */
const SECTION_WORDS = [
  'おつまみ', 'おつきまみ', 'お食事', 'おしょくじ', 'お品書き', '一品', 'ドリンク', '飲み物', 'デザート',
  'percompartir', 'postres', 'entrantes', 'bebidas', 'vinos', 'tapas', 'para compartir',
  'oneplate', 'sweets', 'drinks', 'snacks', 'meals', 'starters', 'desserts',
  'อาหารจานเดียว', 'ของหวาน', 'เครื่องดื่ม', 'เมนู',
  '분식', '식사', '음료', '디저트', '안주', '메뉴'
];

function letterRatio(text) {
  const chars = [...String(text || '')].filter((c) => !/\s/.test(c));
  if (!chars.length) return 0;
  const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
  return letters / chars.length;
}

function isSectionWord(line) {
  const n = normalize(line);
  if (!n) return false;
  if (SECTION_WORDS.some((w) => n === normalize(w) || n.includes(normalize(w)))) return true;
  return false;
}

export function extractPrice(line) {
  const patterns = [
    /[¥€$₩฿]\s?(\d[\d.,]*)/,
    /(\d[\d.,]*)\s?(円|元|원|บาท|THB|EUR|USD|KRW|yen|won)/i,
    /\s(\d{1,6}(?:[.,]\d{1,2})?)\s*$/
  ];
  for (const re of patterns) {
    const m = line.match(re);
    if (!m) continue;
    const numeric = Number(String(m[1]).replace(/,/g, ''));
    if (!Number.isFinite(numeric)) continue;
    const rest = line.replace(m[0], ' ').trim();
    return { price: numeric, priceText: m[0].trim(), rest };
  }
  return { price: null, priceText: null, rest: line.trim() };
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.includes(short) && short.length / long.length >= 0.55) return 0.92;
  // Dice coefficient over character bigrams — good enough for short dish names.
  const grams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      out.set(g, (out.get(g) || 0) + 1);
    }
    return out;
  };
  const ga = grams(a);
  const gb = grams(b);
  let overlap = 0;
  let total = 0;
  for (const [g, n] of ga) {
    total += n;
    if (gb.has(g)) overlap += Math.min(n, gb.get(g));
  }
  for (const n of gb.values()) total += n;
  return total === 0 ? 0 : (2 * overlap) / total;
}

export function detectLanguage(text) {
  const t = String(text || '');
  const counts = {
    ja: (t.match(/[\u3040-\u30ff]/g) || []).length,
    ko: (t.match(/[\uac00-\ud7af]/g) || []).length,
    th: (t.match(/[\u0e00-\u0e7f]/g) || []).length,
    zh: (t.match(/[\u4e00-\u9fff]/g) || []).length,
    latin: (t.match(/[a-zA-Z]/g) || []).length
  };
  if (counts.ja >= 2) return 'ja';
  if (counts.ko >= 2) return 'ko';
  if (counts.th >= 2) return 'th';
  if (counts.latin >= 3) return 'latin';
  if (counts.zh >= 2) return 'ja';
  return 'unknown';
}

/**
 * Match one line to a known dish. Returns { dish, venue, confidence } or null.
 */
export function matchDish(line, { venueId = null } = {}) {
  const { rest } = extractPrice(line);
  const target = normalize(rest);
  if (!target || target.length < 2) return null;
  let best = null;
  for (const row of NAME_INDEX) {
    if (venueId && row.venue.id !== venueId) continue;
    let score = 0;
    if (target === row.normalized) score = 1;
    else if (target.includes(row.normalized) || row.normalized.includes(target)) {
      score = Math.min(target.length, row.normalized.length) / Math.max(target.length, row.normalized.length);
      score = 0.7 + score * 0.25;
    } else {
      score = similarity(target, row.normalized) * 0.9;
    }
    if (!best || score > best.confidence) best = { dish: row.dish, venue: row.venue, confidence: Number(score.toFixed(3)), matchedName: row.name };
  }
  return best && best.confidence >= 0.58 ? best : null;
}

/** A dish we have never seen: keep its words so the engine can still read allergens off them. */
function unknownDish(line, index, language) {
  const { price, priceText, rest } = extractPrice(line);
  const name = rest.trim().replace(/\s{2,}/g, ' ');
  return {
    dish: {
      id: `ocr-${normalize(name).slice(0, 24) || `line-${index}`}`,
      names: { en: name, local: name, ko: name },
      price,
      priceText,
      ingredients: [name], // so "peanut sauce" in the line still triggers
      hidden: [],
      equipment: [],
      unverified: true,
      sourceLine: line,
      language
    },
    venue: null
  };
}

/**
 * parseMenu(text, opts) → { dishes, lines, language, stats }
 */
export function parseMenu(text, opts = {}) {
  const language = opts.language || detectLanguage(text);
  const rawLines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\u00a0/g, ' ').trim())
    .filter((l) => l.length > 0);

  const lines = [];
  const dishes = [];
  const seen = new Set();

  const priced = [];
  const unmatched = [];

  rawLines.forEach((line, i) => {
    if (line.length < 2) return;
    if (NOISE.some((re) => re.test(line)) || isSectionWord(line)) {
      lines.push({ raw: line, type: 'noise' });
      return;
    }
    const match = matchDish(line, { venueId: opts.venueId || null });
    if (match && !seen.has(match.dish.id)) {
      seen.add(match.dish.id);
      const { priceText } = extractPrice(line);
      // A recognised dish keeps the price we know for it: OCR turns ฿60 into ¥860
      // often enough that the printed price is the less reliable of the two.
      const dish = { ...match.dish };
      dishes.push(dish);
      priced.push(dish);
      lines.push({ raw: line, type: 'dish', dishId: dish.id, confidence: match.confidence, matchedName: match.matchedName, printedPrice: priceText });
      return;
    }
    if (match && seen.has(match.dish.id)) {
      lines.push({ raw: line, type: 'duplicate', dishId: match.dish.id });
      return;
    }
    unmatched.push({ line, i });
  });

  // A line nobody recognises becomes a dish only when it carries evidence that it is
  // one: a price, or an allergen word. Footers, addresses and OCR confetti do not.
  for (const { line, i } of unmatched) {
    const { price } = extractPrice(line);
    const words = detectAllergens(line);
    const letters = letterRatio(line);
    const dense = line.length <= 26;
    const plausible = letters >= 0.55 && /[\p{L}]{2,}/u.test(line);
    const keep = plausible && (price != null || words.length > 0 || (dense && dishes.length < 3));
    if (!keep) {
      lines.push({ raw: line, type: 'skipped', reason: price == null ? 'no-price' : 'implausible' });
      continue;
    }
    const { dish } = unknownDish(line, i, language);
    if (seen.has(dish.id)) continue;
    seen.add(dish.id);
    dishes.push(dish);
    lines.push({ raw: line, type: 'unverified', dishId: dish.id });
  }

  const currency = CURRENCY_BY_VENUE[opts.currency] || pickCurrency(text);
  return {
    dishes,
    lines,
    language,
    currency,
    stats: {
      lines: rawLines.length,
      dishes: dishes.length,
      matched: dishes.filter((d) => !d.unverified).length,
      unverified: dishes.filter((d) => d.unverified).length
    }
  };
}

function pickCurrency(text) {
  if (/[¥]|円/.test(text)) return '¥';
  if (/[€]/.test(text)) return '€';
  if (/[฿]|บาท/.test(text)) return '฿';
  if (/[₩]|원/.test(text)) return '₩';
  return '';
}

/** Pick the preset whose dishes the parsed menu resembles most — used to borrow a kitchen profile. */
export function guessVenue(dishes) {
  let best = null;
  for (const venue of VENUES) {
    const ids = new Set(venue.dishes.map((d) => d.id));
    const hits = dishes.filter((d) => ids.has(d.id)).length;
    if (!best || hits > best.hits) best = { venue, hits };
  }
  return best && best.hits > 0 ? best.venue : null;
}
