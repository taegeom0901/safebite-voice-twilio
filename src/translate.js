/**
 * Translation for the live stream and the interpreter.
 *
 * Two jobs, two mechanisms:
 *
 *  - Reading back what the kitchen said. The agent already knows *which question*
 *    the answer belongs to, so the translation can be a precise sentence
 *    ("No — the oil is separate") instead of a paraphrase, and it needs no key.
 *  - Carrying the guest's own words into the kitchen. A phrasebook of the six
 *    things a guest actually says on this call translates without a key; anything
 *    else goes through an LLM when the deployment has one.
 *
 * Nothing here is asked to be poetic. It is asked to be true, and to arrive in
 * under a second.
 */

import { classifyAnswer, mapAnswer } from './conversation.js';

const SHORT = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' };
const short = (code) => SHORT[code] || String(code || 'en').slice(0, 2);

/** Sentence forms per answer intent, spoken back to the guest in their language. */
const ANSWERS = {
  separate: {
    en: 'Kept separate.', ko: '분리해서 사용한다고 합니다.', ja: '別にしているそうです。', es: 'Lo mantienen separado.', th: 'แยกออกจากกันค่ะ'
  },
  shared: {
    en: 'Shared with other dishes.', ko: '다른 요리와 함께 쓴다고 합니다.', ja: '同じものを使っているそうです。', es: 'Lo comparten con otros platos.', th: 'ใช้ร่วมกับเมนูอื่นค่ะ'
  },
  contains: {
    en: 'It contains it.', ko: '들어 있다고 합니다.', ja: '入っているそうです。', es: 'Lo lleva.', th: 'มีส่วนผสมนั้นค่ะ'
  },
  free: {
    en: 'It does not contain it.', ko: '들어 있지 않다고 합니다.', ja: '入っていないそうです。', es: 'No lo lleva.', th: 'ไม่มีส่วนผสมนั้นค่ะ'
  },
  unsure: {
    en: 'They cannot guarantee it.', ko: '보장할 수 없다고 합니다.', ja: '保証できないそうです。', es: 'No pueden garantizarlo.', th: 'รับประกันไม่ได้ค่ะ'
  },
  hedged: {
    en: '“Probably” — not a confirmation.', ko: '“아마도”라고만 합니다. 확인은 아닙니다.', ja: '「たぶん」とのこと。確認ではありません。', es: '“Probablemente” no es una confirmación.', th: 'ได้ยินแค่ “น่าจะ” ยังไม่ใช่การยืนยันค่ะ'
  },
  refusal: {
    en: 'They decline to serve this.', ko: '이 음식은 응대가 어렵다고 합니다.', ja: '提供は難しいとのことです。', es: 'No pueden servirlo.', th: 'ทางร้านรับไม่ได้ค่ะ'
  },
  unknown: {
    en: 'Unclear answer.', ko: '답변이 명확하지 않습니다.', ja: 'はっきりしない答えでした。', es: 'Respuesta poco clara.', th: 'คำตอบยังไม่ชัดเจนค่ะ'
  },
  identity: {
    en: 'They asked who is calling.', ko: '누구냐고 되물었습니다.', ja: '誰かと聞かれました。', es: 'Preguntaron quién llama.', th: 'ถามว่าใครโทรมา'
  }
};

/** Question-aware phrasing — the same answer means opposite things per question. */
const QUESTION_FORMS = {
  q_fryer: {
    shared: { en: 'Yes — the same frying oil.', ko: '네, 같은 튀김기름을 씁니다.', ja: 'はい、同じ揚げ油です。', es: 'Sí, el mismo aceite.', th: 'ใช่ ใช้น้ำมันเดียวกัน' },
    separate: { en: 'No — a separate frying oil.', ko: '아니요, 튀김기름을 따로 씁니다.', ja: 'いいえ、油は別です。', es: 'No, aceite separado.', th: 'ไม่แยกน้ำมันทอด' }
  },
  q_board: {
    separate: { en: 'Yes — a separate board and knife.', ko: '네, 도마와 칼을 따로 씁니다.', ja: 'はい、まな板と包丁は別です。', es: 'Sí, tabla y cuchillo separados.', th: 'ใช่ แยกเขียงและมีด' },
    shared: { en: 'No — the same board and knife.', ko: '아니요, 같은 도마와 칼을 씁니다.', ja: 'いいえ、同じまな板と包丁です。', es: 'No, la misma tabla.', th: 'ไม่ ใช้เขียงเดียวกัน' }
  },
  q_sauce: {
    contains: { en: 'Yes — the sauce base contains it.', ko: '네, 소스 베이스에 들어 있습니다.', ja: 'はい、ソースに含まれています。', es: 'Sí, la salsa lo lleva.', th: 'ใช่ น้ำซอสมีส่วนผสมนั้น' },
    free: { en: 'No — the sauce base is free of it.', ko: '아니요, 소스에는 없습니다.', ja: 'いいえ、ソースには入っていません。', es: 'No, la salsa no lo lleva.', th: 'ไม่ น้ำซอสไม่มี' }
  }
};

/**
 * Translate a restaurant answer for the dashboard.
 * @returns {{text: string, engine: 'glossary', intent: string, ok: boolean}}
 */
export function translateAnswer(text, { fromLang = 'en-US', toLang = 'en-US', question = null } = {}) {
  const heard = classifyAnswer(text, { language: fromLang, question });
  const target = short(toLang);
  const answer = heard.answer;
  // A bare yes/no takes its meaning from the question; a named fact does not.
  const mapped = question ? mapAnswer(question, answer) : answer;
  const form = question && (QUESTION_FORMS[question]?.[mapped] || QUESTION_FORMS[question]?.[answer]);
  const table = form || ANSWERS[mapped] || ANSWERS[answer] || ANSWERS.unknown;
  return {
    text: table[target] || table.en,
    engine: 'glossary',
    intent: heard.intent,
    answer: mapped,
    ok: Boolean(text)
  };
}

const PHRASEBOOK = {
  ask_chef: {
    label: { en: 'Could I ask the chef directly?', ko: '셰프님께 직접 여쭤봐도 될까요?' },
    ja: 'シェフに直接確認していただけますか。命に関わるアレルギーなのです。',
    es: '¿Podría confirmarlo directamente con el chef? Es una alergia grave.',
    th: 'ขอให้เชฟที่ครัวช่วยยืนยันโดยตรงได้ไหมคะ เป็นการแพ้ที่รุนแรงค่ะ',
    ko: '셰프님께 직접 확인해 주실 수 있을까요? 심한 알레르기입니다.',
    en: 'Could you confirm that directly with the chef? It is a severe allergy.'
  },
  separate_pan: {
    label: { en: 'Please use a separate pan and clean oil', ko: '팬과 기름을 새것으로 따로 써 주세요' },
    ja: '別のフライパンと新しい油でお願いできますか。',
    es: '¿Podría usar una sartén aparte y aceite limpio?',
    th: 'ขอให้ใช้กระทะแยกและน้ำมันใหม่ได้ไหมคะ',
    ko: '팬과 기름을 따로, 새것으로 사용해 주세요.',
    en: 'Please use a separate pan and fresh oil.'
  },
  wash_tools: {
    label: { en: 'Please wash the board and knife first', ko: '도마와 칼을 먼저 씻어 주세요' },
    ja: 'まな板と包丁を先に洗っていただけますか。',
    es: '¿Podría lavar la tabla y el cuchillo antes?',
    th: 'ขอให้ล้างเขียงและมีดก่อนได้ไหมคะ',
    ko: '도마와 칼을 먼저 씻어 주세요.',
    en: 'Please wash the board and knife first.'
  },
  skip_dish: {
    label: { en: 'Then we will skip that dish — thank you', ko: '그럼 그 음식은 주문하지 않겠습니다' },
    ja: 'では、その料理は遠慮します。ありがとうございました。',
    es: 'Entonces no pediremos ese plato. Gracias.',
    th: 'ถ้าอย่างนั้นเราจะไม่สั่งเมนูนั้น ขอบคุณค่ะ',
    ko: '그럼 그 음식은 주문하지 않겠습니다. 감사합니다.',
    en: 'Then we will skip that dish. Thank you.'
  },
  thank_you: {
    label: { en: 'Thank you for checking so carefully', ko: '꼼꼼히 확인해 주셔서 감사합니다' },
    ja: '丁寧に確認していただき、ありがとうございます。',
    es: 'Muchas gracias por comprobarlo con tanto cuidado.',
    th: 'ขอบคุณที่ช่วยตรวจสอบอย่างละเอียดค่ะ',
    ko: '꼼꼼히 확인해 주셔서 감사합니다.',
    en: 'Thank you for checking so carefully.'
  },
  emergency: {
    label: { en: 'If I react, please call an ambulance', ko: '증상이 나오면 구급차를 불러 주세요' },
    ja: 'もし症状が出たら、救急車を呼んでください。',
    es: 'Si tengo una reacción, llame a una ambulancia.',
    th: 'ถ้าฉันมีอาการ กรุณาเรียกรถพยาบาลด้วย',
    ko: '증상이 나타나면 구급차를 불러 주세요.',
    en: 'If I react, please call an ambulance.'
  }
};

export function phraseFor(id, toLang = 'th-TH') {
  const entry = PHRASEBOOK[id];
  if (!entry) return null;
  return entry[short(toLang)] || entry.en;
}

export function listPhrases() {
  return Object.entries(PHRASEBOOK).map(([id, entry]) => ({ id, label: entry.label }));
}

/** Optional LLM pass for a guest's own sentence. Returns null when unavailable. */
export async function llmTranslate(text, { fromLang = 'ko-KR', toLang = 'th-TH', env = process.env } = {}) {
  const openai = env.OPENAI_API_KEY;
  const gemini = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
  const prompt = `Translate the following sentence from ${fromLang} into ${toLang}. It is spoken by a traveller with a severe food allergy to a restaurant kitchen on the phone. Reply with the translation only, no quotes, no commentary. Keep it short and polite.\n\n${text}`;
  try {
    if (openai) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openai}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OPENAI_TEXT_MODEL || 'gpt-4o-mini',
          temperature: 0,
          messages: [{ role: 'user', content: prompt }]
        }),
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return null;
      const json = await res.json();
      const out = json.choices?.[0]?.message?.content?.trim();
      return out || null;
    }
    if (gemini) {
      const model = env.GEMINI_TEXT_MODEL || 'gemini-2.0-flash';
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(gemini)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0 } }),
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return null;
      const json = await res.json();
      const out = json.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
      return out || null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Guest line → kitchen language. Phrase id first, LLM second, honest failure last.
 * @returns {Promise<{text: string|null, engine: string}>}
 */
export async function translateGuestLine(text, { toLang = 'th-TH', fromLang = 'ko-KR', env = process.env, phraseId = null } = {}) {
  if (phraseId) {
    const phrase = phraseFor(phraseId, toLang);
    if (phrase) return { text: phrase, engine: 'phrasebook' };
  }
  const llm = await llmTranslate(text, { fromLang, toLang, env });
  if (llm) return { text: llm, engine: 'llm' };
  return { text: null, engine: 'none' };
}

export { PHRASEBOOK };
