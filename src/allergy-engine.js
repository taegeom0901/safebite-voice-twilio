/**
 * The allergy engine.
 *
 * Pure functions, no I/O: give it a dish, a guest profile and a kitchen, and it
 * returns a verdict with the evidence that produced it. Three ways an allergen can
 * reach a guest:
 *
 *   listed  — the menu or recipe names it                     (certain)
 *   hidden  — it is in the recipe but not written down        (probabilistic)
 *   shared  — the kitchen's oil / board / wok / pot touches it (probabilistic)
 *
 * A verdict is a claim about a person's body, so the engine never rounds a "maybe"
 * down to "safe": anything below the safe threshold stays CAUTION and the UI must
 * say what is unverified.
 */

import { SEVERITIES, allergenLabel, detectAllergens, allergenLabel as label } from './data/allergens.js';

export const LEVELS = {
  SAFE: { key: 'SAFE', color: 'green', label: { en: 'Safe', ko: '안전' }, order: 'ORDER', orderLabel: { en: 'Order it', ko: '주문 가능' } },
  CAUTION: { key: 'CAUTION', color: 'amber', label: { en: 'Caution', ko: '주의' }, order: 'VERIFY', orderLabel: { en: 'Ask before ordering', ko: '확인 후 주문' } },
  DANGER: { key: 'DANGER', color: 'red', label: { en: 'Danger', ko: '위험' }, order: 'DO_NOT_ORDER', orderLabel: { en: 'Do not order', ko: '주문 금지' } }
};

const DANGER_AT = 0.6;
const CAUTION_AT = 0.25;
const SHARED_EQUIPMENT_RISK = 0.5;

/** Which of the three phone questions governs a piece of kitchen equipment. */
export const EQUIPMENT_QUESTION = { fryer: 'fryer', board: 'board', wok: 'sauce', pot: 'sauce', griddle: 'sauce', grill: 'sauce' };

export function severityWeight(severity) {
  return (SEVERITIES[severity] || SEVERITIES.moderate).weight;
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function levelFor(threat) {
  if (threat >= DANGER_AT) return LEVELS.DANGER;
  if (threat >= CAUTION_AT) return LEVELS.CAUTION;
  return LEVELS.SAFE;
}

/** Normalise whatever the caller sends into [{key, severity}] without trusting it. */
export function normalizeProfile(input) {
  const raw = Array.isArray(input) ? input : input?.allergens || [];
  const seen = new Map();
  for (const item of raw) {
    const key = typeof item === 'string' ? item : item?.key || item?.allergen;
    if (!key) continue;
    if (!SEVERITIES[typeof item === 'object' ? item.severity : ''] && typeof item === 'object' && item.severity) {
      // unknown severity string: fall back to severe, never to mild
      seen.set(key, { key, severity: 'severe' });
      continue;
    }
    const severity = (typeof item === 'object' && item.severity) || 'anaphylaxis';
    if (!seen.has(key) || severityWeight(severity) > severityWeight(seen.get(key).severity)) {
      seen.set(key, { key, severity });
    }
  }
  return [...seen.values()];
}

/**
 * Weighted threats for one dish against one guest.
 * Each threat remembers *why* so the UI can show the receipt, not just a colour.
 */
export function dishThreats(dish, kitchen = {}) {
  const threats = [];

  for (const ingredient of dish.ingredients || []) {
    for (const allergen of detectAllergens(ingredient)) {
      threats.push({
        allergen,
        source: 'listed',
        text: ingredient,
        confidence: 1,
        why: { en: `“${ingredient}” is on the menu.`, ko: `메뉴에 “${ingredient}”이(가) 적혀 있습니다.` }
      });
    }
  }

  for (const hidden of dish.hidden || []) {
    for (const allergen of detectAllergens(hidden.text)) {
      threats.push({
        allergen,
        source: 'hidden',
        text: hidden.text,
        confidence: clamp01(hidden.confidence ?? 0.5),
        why: hidden.why || { en: `Not written down, but ${hidden.text} is standard for this dish.`, ko: `표기되지 않았지만 ${hidden.text}이(가) 일반적입니다.` }
      });
    }
  }

  for (const equipment of dish.equipment || []) {
    const shared = kitchen[equipment];
    if (!shared || !shared.shared) continue;
    for (const allergen of shared.carries || []) {
      threats.push({
        allergen,
        source: 'shared_equipment',
        text: equipment,
        equipment,
        confidence: SHARED_EQUIPMENT_RISK,
        why: shared.note || { en: `The ${equipment} is shared with other dishes.`, ko: `${equipment}을(를) 다른 요리와 함께 씁니다.` }
      });
    }
  }

  if (!dish.ingredients?.length) {
    threats.push({
      allergen: null,
      source: 'unknown',
      text: dish.names?.en || dish.id,
      confidence: 0.4,
      why: { en: 'This dish is not in the knowledge base — its recipe is unverified.', ko: '이 요리는 지식 베이스에 없어 레시피가 확인되지 않았습니다.' }
    });
  }

  return threats;
}

export function threatWeight(threat, severity) {
  const weight = severityWeight(severity);
  const base = threat.source === 'listed' ? 1 : threat.confidence;
  return clamp01(base * weight);
}

/**
 * Analyze one dish for one guest.
 * @returns verdict object (level, score, matches, evidence, question set)
 */
export function analyzeDish(dish, profileInput, kitchen = {}) {
  const profile = normalizeProfile(profileInput);
  const allThreats = dishThreats(dish, kitchen);
  const matches = [];
  const notMine = [];

  for (const threat of allThreats) {
    const who = profile.find((p) => p.key === threat.allergen);
    if (!who) {
      if (threat.allergen) notMine.push(threat.allergen);
      continue;
    }
    const weight = threatWeight(threat, who.severity);
    matches.push({
      ...threat,
      allergenLabel: label(threat.allergen),
      severity: who.severity,
      threat: weight,
      severityWeight: severityWeight(who.severity)
    });
  }

  matches.sort((a, b) => b.threat - a.threat);
  const maxThreat = matches.reduce((m, x) => Math.max(m, x.threat), 0);
  const rest = matches.slice(1).reduce((s, x) => s + x.threat, 0);
  const unknown = matches.some((m) => m.source === 'unknown');
  const score = Math.min(100, Math.round(maxThreat * 100 + Math.min(30, rest * 12)));

  // A dish with no recipe at all is unverified even though no allergen matched:
  // we know nothing about it, and nothing is not the same as safe.
  const unverifiedDish = !(dish.ingredients && dish.ingredients.length);
  let level = levelFor(maxThreat);
  if ((unknown || unverifiedDish) && level.key === 'SAFE') level = LEVELS.CAUTION;

  const evidence = matches.map((m) => ({
    allergen: allergenLabel(m.allergen),
    source: m.source,
    text: m.text,
    confidence: m.confidence,
    why: m.why
  }));

  return {
    dishId: dish.id,
    names: dish.names,
    price: dish.price ?? null,
    priceText: dish.priceText ?? null,
    ingredients: dish.ingredients || [],
    equipment: dish.equipment || [],
    level,
    score,
    maxThreat: Number(maxThreat.toFixed(3)),
    matches,
    evidence,
    alsoContains: [...new Set(notMine)],
    unverified: unknown || unverifiedDish,
    ask: questionsFor(dish, matches),
    shareUrlDish: dish.id
  };
}

/**
 * Which of the three phone questions actually change this dish's verdict.
 * Asking a restaurant "do you use peanuts?" gets a shrug; asking about the *fryer*
 * gets an answer you can act on.
 */
export function questionsFor(dish, matches = []) {
  const ask = new Set();
  const equipment = dish.equipment || [];
  if (equipment.includes('fryer')) ask.add('fryer');
  if (equipment.includes('board')) ask.add('board');
  if (equipment.includes('wok') || equipment.includes('pot') || equipment.includes('griddle') || equipment.includes('grill')) ask.add('sauce');
  if (matches.some((m) => m.source === 'hidden')) ask.add('sauce');
  if (matches.length === 0) ask.add('fryer'); // still worth one question about shared oil
  return ['fryer', 'board', 'sauce'].filter((q) => ask.has(q));
}

export function analyzeMenu(dishes, profileInput, kitchen = {}) {
  const items = dishes.map((dish) => analyzeDish(dish, profileInput, kitchen));
  const counts = { SAFE: 0, CAUTION: 0, DANGER: 0 };
  for (const item of items) counts[item.level.key] += 1;
  const profile = normalizeProfile(profileInput);

  // Matrix: every dish × every allergen the guest declared, so the heat-map is
  // honest about the allergens that came back clean too.
  const matrix = items.map((item) => ({
    dishId: item.dishId,
    cells: profile.map((p) => {
      const match = item.matches.find((m) => m.allergen === p.key);
      return {
        allergen: p.key,
        level: match ? levelFor(match.threat).key : 'SAFE',
        threat: match ? Number(match.threat.toFixed(3)) : 0,
        source: match?.source || null
      };
    })
  }));

  return {
    items,
    counts,
    profile,
    matrix,
    worst: items.filter((i) => i.level.key === 'DANGER').map((i) => i.dishId),
    orderable: items.filter((i) => i.level.key === 'SAFE').map((i) => i.dishId),
    askSet: [...new Set(items.flatMap((i) => i.ask))]
  };
}

/**
 * Apply what the restaurant actually said on the call.
 *
 * This is the part that makes the phone call worth making: an answer about the
 * fryer removes (or confirms) exactly the threats that came from the fryer, and
 * leaves the rest of the arithmetic untouched.
 *
 * answers = { fryer:'separate'|'shared'|'unknown', board:..., sauce:'free'|'contains'|'unknown' }
 */
export function applyCallAnswers(item, answers = {}, profileInput = []) {
  const profile = normalizeProfile(profileInput.length ? profileInput : item.matches.map((m) => ({ key: m.allergen, severity: m.severity })));
  const before = item.level.key;
  const kept = [];
  const removed = [];
  const added = [];
  const notes = [];

  for (const match of item.matches) {
    if (match.source !== 'shared_equipment') {
      kept.push(match);
      continue;
    }
    const verdict = answers[EQUIPMENT_QUESTION[match.equipment] || 'sauce'];
    if (verdict === 'separate' || verdict === 'free') {
      removed.push({ ...match, clearedBy: verdict });
      notes.push({
        en: `The kitchen uses a separate ${match.equipment}, so the ${allergenLabel(match.allergen)} contact from shared equipment is cleared.`,
        ko: `주방에서 ${match.equipment}을(를) 따로 쓴다고 확인해, 공유 기구로 인한 ${allergenLabel(match.allergen)} 접촉 위험은 해소됐습니다.`
      });
    } else if (verdict === 'shared') {
      kept.push({ ...match, confidence: 1, threat: threatWeight({ ...match, confidence: 1 }, match.severity) });
      notes.push({
        en: `The ${match.equipment} is shared — the ${allergenLabel(match.allergen)} contact is confirmed.`,
        ko: `${match.equipment}을(를) 함께 쓴다고 확인해 ${allergenLabel(match.allergen)} 접촉이 확정됐습니다.`
      });
    } else {
      kept.push(match);
      notes.push({
        en: `No clear answer about the ${match.equipment}; the risk stays open.`,
        ko: `${match.equipment}에 대한 명확한 답을 듣지 못해 위험이 남아 있습니다.`
      });
    }
  }

  // A confirmed sauce base is a listed ingredient, whatever the menu said.
  if (answers.sauce === 'contains') {
    for (const p of profile) {
      if (kept.some((m) => m.allergen === p.key && m.source === 'listed')) continue;
      const w = threatWeight({ confidence: 1 }, p.severity);
      if (w < CAUTION_AT) continue;
      kept.push({
        allergen: p.key,
        source: 'confirmed_by_call',
        text: 'sauce base confirmed on the phone',
        confidence: 1,
        severity: p.severity,
        threat: w,
        why: { en: 'The restaurant confirmed the sauce base contains it.', ko: '식당이 소스 베이스에 들어 있다고 확인했습니다.' }
      });
      added.push(p.key);
      notes.push({
        en: `The restaurant confirmed the sauce base contains ${allergenLabel(p.key)}.`,
        ko: `식당이 소스 베이스에 ${allergenLabel(p.key)}이(가) 들어 있다고 확인했습니다.`
      });
    }
  } else if (answers.sauce === 'free') {
    const stillHidden = kept.filter((m) => m.source === 'hidden' && ['peanut', 'shellfish', 'fish', 'milk', 'egg'].includes(m.allergen));
    for (const m of stillHidden) {
      const idx = kept.indexOf(m);
      if (idx >= 0 && m.confidence <= 0.6) {
        kept.splice(idx, 1);
        removed.push({ ...m, clearedBy: 'sauce-free' });
      }
    }
    if (stillHidden.length) {
      notes.push({
        en: 'The sauce base is free of the hidden allergens we asked about.',
        ko: '문의한 숨은 알레르겐은 소스 베이스에 없다고 확인됐습니다.'
      });
    }
  }

  const maxThreat = kept.reduce((m, x) => Math.max(m, x.threat || 0), 0);
  const rest = kept.slice(1).reduce((s, x) => s + (x.threat || 0), 0);
  let level = levelFor(maxThreat);
  let score = Math.min(100, Math.round(maxThreat * 100 + Math.min(30, rest * 12)));

  /*
   * Safety Confidence Gate.
   * A dish only becomes SAFE when every vector that could carry the guest's allergen
   * was answered *and* the answer was a confirmation. A hedge (“probably”, “I think
   * so”), a shrug, or a question we never got to keeps the dish at CAUTION — the
   * agent does not upgrade a maybe into a green light, ever.
   */
  const relevant = new Set();
  for (const m of item.matches || []) {
    if (m.source === 'shared_equipment' && m.equipment) relevant.add(EQUIPMENT_QUESTION[m.equipment] || 'sauce');
  }
  for (const eq of item.equipment || []) relevant.add(EQUIPMENT_QUESTION[eq] || 'sauce');

  const confident = ['separate', 'free'];
  const held = [];
  for (const question of relevant) {
    const value = answers[question] ?? 'unknown';
    if (value === 'hedged') held.push({ question, value, reason: 'hedged' });
    else if (value === 'unknown') held.push({ question, value, reason: 'unanswered' });
    else if (value === 'shared' || value === 'contains') held.push({ question, value, reason: 'confirmed-risk' });
  }
  if (kept.length && level.key === 'SAFE') held.push({ question: 'menu', value: 'risk', reason: 'live-risk' });

  if (held.length && level.key !== 'DANGER') {
    if (level.key === 'SAFE') level = LEVELS.CAUTION;
    score = Math.max(score, 28);
    notes.push({
      en: 'Confidence gate: the dish cannot be called safe — ' + held.map((h) => `${h.question} ${h.reason === 'hedged' ? 'was only a guess' : h.reason === 'unanswered' ? 'was never answered' : 'confirmed a risk'}`).join(', ') + '.',
      ko: `안전 확신 게이트: ${held.map((h) => `${h.question} 항목이 ${h.reason === 'hedged' ? '추측에 불과' : h.reason === 'unanswered' ? '답변되지 않음' : '위험으로 확인됨'}`).join(', ')} — 안전으로 올리지 않습니다.`
    });
  }

  const verifiedCount = [...relevant].filter((q) => confident.includes(answers[q])).length;
  const confidence = hedgedOrUnknown(answers, relevant) ? (verifiedCount ? 'partial' : 'unverified') : 'verified';

  return {
    ...item,
    matches: kept,
    evidence: kept.map((m) => ({ allergen: m.allergenLabel || allergenLabel(m.allergen), source: m.source, text: m.text, confidence: m.confidence, why: m.why })),
    level,
    score,
    maxThreat: Number(maxThreat.toFixed(3)),
    before,
    after: level.key,
    changed: before !== level.key,
    cleared: removed,
    added,
    notes,
    confidence,
    gate: {
      held,
      hedged: held.some((h) => h.reason === 'hedged'),
      verified: verifiedCount,
      relevant: [...relevant],
      key: level.key,
      raised: held.length > 0 && level.key !== 'DANGER'
    }
  };
}

function hedgedOrUnknown(answers, relevant) {
  for (const q of relevant) {
    const v = answers[q];
    if (v === 'hedged' || v === 'unknown' || v === 'shared' || v === 'contains' || v === undefined) return true;
  }
  return false;
}

/** One sentence a human can read out loud. */
export function verdictSentence(item, lang = 'en') {
  const name = item.names?.[lang === 'ko' ? 'ko' : 'en'] || item.dishId;
  const list = item.matches.map((m) => allergenLabel(m.allergen, lang === 'ko' ? 'ko' : 'en'));
  const unique = [...new Set(list)];
  if (item.level.key === 'SAFE') {
    return lang === 'ko' ? `${name}: 확인된 위험 없음.` : `${name}: no listed or shared-kitchen risk.`;
  }
  if (item.level.key === 'CAUTION') {
    return lang === 'ko'
      ? `${name}: ${unique.join(', ')} 위험을 배제할 수 없어 확인이 필요합니다.`
      : `${name}: ${unique.join(', ')} cannot be ruled out — verify before ordering.`;
  }
  return lang === 'ko'
    ? `${name}: ${unique.join(', ')} — 주문하지 마세요.`
    : `${name}: ${unique.join(', ')} — do not order.`;
}
