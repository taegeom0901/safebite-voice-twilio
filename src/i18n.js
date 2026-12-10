/**
 * What the agent says, in the language of the person who owns the kitchen.
 *
 * A translated sentence is not a translated request: Japanese asks about 揚げ油
 * (frying oil) and まな板 (cutting board), Thai asks about น้ำมันทอด and เขียง,
 * and Spanish asks about la freidora and la tabla. Getting the noun right is the
 * difference between an answer and a shrug.
 */

import { allergenLabel } from './data/allergens.js';

export const LANGUAGES = {
  'en-US': {
    code: 'en-US',
    name: 'English',
    native: 'English',
    voice: 'UgBBYS2sOqTuMpoF3BR0',
    emergency: '911',
    phrases: {
      greeting: 'Hello! This is SafeBite, a voice assistant calling for a guest with a serious food allergy. Do you have one minute?',
      purpose: 'Thank you. I will ask three short questions, then get off the line.',
      intro: 'The guest is severely allergic to {allergens}. Even a small amount — or a trace left on a shared pan — can cause a life-threatening reaction.',
      q_fryer: 'First: do you fry peanuts, shrimp, or battered food in the same oil you would use for this dish?',
      q_board: 'Second: do you use a cutting board and knife that have not touched peanuts or shellfish?',
      q_sauce: 'Third: does the sauce base contain peanut, shrimp paste, or fish sauce?',
      reprompt: 'Sorry, I did not catch that. Could you say it again?',
      q_chef: 'I understand it is busy. Would it be possible to check with the chef directly? I only need a yes or a no, and it is about a life-threatening allergy.',
      hedge_ack: 'Thank you — I heard “probably”, so I will not treat it as confirmed.',
      interpreter_join: 'The guest has joined the call and can hear you. I will interpret.',
      guest_line: 'The guest says: {line}',
      transfer: 'Let me connect you to the guest.',
      dtmf: 'You can also press 1 for yes, 2 for no, or 3 if you cannot guarantee it.',
      ack_yes: 'Understood, thank you.',
      ack_no: 'Understood, thank you.',
      ack_unsure: 'Thank you for being honest — that is exactly what I needed to know.',
      cannot_guarantee: 'I understand. Thank you for telling me straight. We will not order that dish.',
      verdict_danger: 'Then this dish is not safe for the guest. Please do not prepare it. Thank you for your time.',
      verdict_caution: 'Then we will treat it as unconfirmed. Thank you — I will tell the guest to ask again at the table.',
      verdict_safe: 'That is exactly what we needed. The guest can order with confidence. Thank you very much.',
      card_offer: 'May I read the guest\'s allergy card to you, or send it to the restaurant? It is one line in your language.',
      closing: 'Thank you for your time and for taking the allergy seriously. Goodbye.',
      dishes: 'We are asking about {dishes}.',
      english_note: 'I can continue in English at any time.',
      transfer: 'Let me connect you to the guest.'
    }
  },
  'ja-JP': {
    code: 'ja-JP',
    name: 'Japanese',
    native: '日本語',
    voice: 'UgBBYS2sOqTuMpoF3BR0',
    emergency: '119',
    phrases: {
      greeting: 'こんにちは。食物アレルギーのお客様の代わりにお電話している、AIアシスタントのセーフバイトです。1分ほどよろしいでしょうか。',
      purpose: 'ありがとうございます。短い質問を3つだけして、失礼いたします。',
      intro: 'お客様は{allergens}に重度のアレルギーがあります。少量でも、同じ鍋や油に残ったわずかな量でも、命に関わることがあります。',
      q_fryer: '1つ目です。揚げ油は、ピーナッツやエビ、衣のついた料理と同じ油を使っていますか。',
      q_board: '2つ目です。まな板と包丁は、ピーナッツや甲殻類に触れていないものを使っていますか。',
      q_sauce: '3つ目です。ソースのベースに、ピーナッツやエビのペースト、ナンプラーは入っていますか。',
      reprompt: 'すみません、聞き取れませんでした。もう一度お願いできますか。',
      q_chef: 'お忙しいところすみません。厨房のシェフに直接確認していただくことはできますか。はいかいいえだけで結構です。命に関わるアレルギーなのです。',
      hedge_ack: 'ありがとうございます。「たぶん」というお話でしたので、確認できたとは扱いません。',
      interpreter_join: 'お客様が電話に出られました。通訳しますので、そのままお話しください。',
      guest_line: 'お客様はこう言っています。{line}',
      dtmf: 'はいの場合は1、いいえの場合は2、保証できない場合は3を押していただいても大丈夫です。',
      ack_yes: 'かしこまりました。ありがとうございます。',
      ack_no: 'かしこまりました。ありがとうございます。',
      ack_unsure: '正直にお知らせいただきありがとうございます。それが一番助かります。',
      cannot_guarantee: 'わかりました。はっきり教えていただきありがとうございます。その料理は注文しません。',
      verdict_danger: 'では、こちらの料理はお客様には危険です。どうか提供なさらないでください。お時間ありがとうございました。',
      verdict_caution: 'では、確認できなかったものとして扱います。ありがとうございます。お客様には席でもう一度確認するようお伝えします。',
      verdict_safe: 'それなら安心です。お客様は安心して注文できます。ありがとうございました。',
      card_offer: 'お客様のアレルギーカードを読み上げましょうか。日本語で1行にまとめてあります。',
      closing: 'お時間をいただき、アレルギーに真剣に向き合ってくださりありがとうございました。失礼いたします。',
      dishes: 'お伺いしているのは{dishes}です。',
      english_note: '英語でも続けられます。',
      transfer: 'お客様におつなぎします。'
    }
  },
  'es-ES': {
    code: 'es-ES',
    name: 'Spanish',
    native: 'Español',
    voice: 'UgBBYS2sOqTuMpoF3BR0',
    emergency: '112',
    phrases: {
      greeting: 'Hola, le llamo de SafeBite, un asistente de voz, por una clienta con una alergia alimentaria grave. ¿Tiene un minuto?',
      purpose: 'Muchas gracias. Son solo tres preguntas cortas y no le quito más tiempo.',
      intro: 'La clienta es alérgica grave a {allergens}. Incluso una cantidad muy pequeña, o un resto en una sartén compartida, puede causar una reacción potencialmente mortal.',
      q_fryer: 'Primera pregunta: ¿fríen cacahuetes, gambas o rebozados en el mismo aceite que usarían para este plato?',
      q_board: 'Segunda: ¿usan una tabla y un cuchillo que no hayan tocado cacahuete ni marisco?',
      q_sauce: 'Tercera: ¿la base de la salsa lleva cacahuete, pasta de gamba o salsa de pescado?',
      reprompt: 'Perdone, no le he entendido. ¿Puede repetirlo, por favor?',
      q_chef: 'Entiendo que hay mucho trabajo. ¿Podría confirmarlo directamente con el chef? Solo necesito un sí o un no: es una alergia potencialmente mortal.',
      hedge_ack: 'Gracias: he oído “probablemente”, así que no lo tomaré como confirmado.',
      interpreter_join: 'La clienta se ha unido a la llamada y puede oírle. Yo interpreto.',
      guest_line: 'La clienta dice: {line}',
      dtmf: 'También puede pulsar 1 para sí, 2 para no, o 3 si no puede garantizarlo.',
      ack_yes: 'Entendido, gracias.',
      ack_no: 'Entendido, gracias.',
      ack_unsure: 'Gracias por ser sincero; es justo lo que necesitaba saber.',
      cannot_guarantee: 'Lo entiendo. Gracias por decírmelo con claridad. No pediremos ese plato.',
      verdict_danger: 'Entonces ese plato no es seguro para la clienta. Por favor, no lo prepare. Gracias por su tiempo.',
      verdict_caution: 'Entonces lo trataremos como no confirmado. Gracias; le diré a la clienta que vuelva a preguntar en la mesa.',
      verdict_safe: 'Eso es justo lo que necesitábamos. La clienta puede pedir con tranquilidad. Muchas gracias.',
      card_offer: '¿Quiere que le lea la tarjeta de alergia de la clienta? Es una línea en español.',
      closing: 'Gracias por su tiempo y por tomarse la alergia en serio. Hasta luego.',
      dishes: 'Preguntamos por {dishes}.',
      english_note: 'Podemos seguir en inglés si lo prefiere.',
      transfer: 'Le paso con la clienta.'
    }
  },
  'th-TH': {
    code: 'th-TH',
    name: 'Thai',
    native: 'ไทย',
    voice: 'UgBBYS2sOqTuMpoF3BR0',
    emergency: '1669',
    phrases: {
      greeting: 'สวัสดีค่ะ ดิฉันเป็นผู้ช่วยเสียงจาก SafeBite โทรมาแทนลูกค้าที่มีอาการแพ้อาหารรุนแรงค่ะ ขอเวลาสักหนึ่งนาทีได้ไหมคะ',
      purpose: 'ขอบคุณค่ะ จะถามสั้น ๆ สามข้อแล้วไม่รบกวนมากค่ะ',
      intro: 'ลูกค้าแพ้{allergens}อย่างรุนแรงค่ะ แม้เพียงเล็กน้อย หรือเศษที่ติดอยู่ในกระทะร่วมกัน ก็อาจทำให้ถึงชีวิตได้ค่ะ',
      q_fryer: 'ข้อแรกค่ะ ใช้น้ำมันทอดร่วมกับอาหารที่มีถั่วลิสง กุ้ง หรือของที่ชุบแป้งทอดหรือไม่คะ',
      q_board: 'ข้อสองค่ะ ใช้เขียงและมีดที่ไม่ปนกับถั่วลิสงหรืออาหารทะเลหรือไม่คะ',
      q_sauce: 'ข้อสามค่ะ น้ำซอสพื้นฐานใส่ถั่วลิสง กะปิ หรือน้ำปลาหรือไม่คะ',
      reprompt: 'ขอโทษค่ะ ได้ยินไม่ชัด ขอให้พูดอีกครั้งได้ไหมคะ',
      q_chef: 'เข้าใจว่ายุ่งค่ะ ขอให้ช่วยถามเชฟที่ครัวโดยตรงได้ไหมคะ ต้องการแค่ใช่หรือไม่ใช่ เพราะเป็นอาการแพ้ที่อันตรายถึงชีวิตค่ะ',
      hedge_ack: 'ขอบคุณค่ะ ได้ยินว่า “น่าจะ” ดิฉันจะไม่ถือว่ายืนยันแล้วนะคะ',
      interpreter_join: 'ลูกค้าเข้ามาในสายแล้วค่ะ ได้ยินคุณอยู่ ดิฉันจะแปลให้ค่ะ',
      guest_line: 'ลูกค้าพูดว่า {line}',
      dtmf: 'หรือจะกด 1 ถ้าใช่ กด 2 ถ้าไม่ใช่ หรือกด 3 ถ้ารับประกันไม่ได้ก็ได้ค่ะ',
      ack_yes: 'รับทราบค่ะ ขอบคุณค่ะ',
      ack_no: 'รับทราบค่ะ ขอบคุณค่ะ',
      ack_unsure: 'ขอบคุณที่บอกตามตรงค่ะ นั่นคือสิ่งที่อยากรู้ที่สุด',
      cannot_guarantee: 'เข้าใจค่ะ ขอบคุณที่บอกตรง ๆ เราจะไม่สั่งเมนูนั้นค่ะ',
      verdict_danger: 'ถ้าอย่างนั้นเมนูนี้ไม่ปลอดภัยสำหรับลูกค้าค่ะ กรุณาอย่าทำเมนูนี้ ขอบคุณสำหรับเวลาค่ะ',
      verdict_caution: 'ถ้าอย่างนั้นเราจะถือว่ายังไม่ยืนยันค่ะ ขอบคุณค่ะ จะบอกลูกค้าให้ถามซ้ำที่โต๊ะ',
      verdict_safe: 'อย่างนั้นก็ดีมากค่ะ ลูกค้าสั่งได้อย่างสบายใจ ขอบคุณมากค่ะ',
      card_offer: 'ให้ดิฉันอ่านการ์ดแพ้อาหารของลูกค้าให้ฟังไหมคะ เป็นภาษาไทยบรรทัดเดียวค่ะ',
      closing: 'ขอบคุณสำหรับเวลา และขอบคุณที่จริงจังกับเรื่องการแพ้อาหารค่ะ สวัสดีค่ะ',
      dishes: 'ที่ถามคือ{dishes}ค่ะ',
      english_note: 'ถ้าต้องการ พูดภาษาอังกฤษต่อได้ค่ะ',
      transfer: 'ขอโอนสายให้ลูกค้าค่ะ'
    }
  },
  'ko-KR': {
    code: 'ko-KR',
    name: 'Korean',
    native: '한국어',
    voice: 'UgBBYS2sOqTuMpoF3BR0',
    emergency: '119',
    phrases: {
      greeting: '안녕하세요. 심한 음식 알레르기가 있는 손님을 대신해 전화드린 AI 어시스턴트, 세이프바이트입니다. 1분 정도 괜찮으실까요?',
      purpose: '감사합니다. 짧은 질문 세 가지만 드리고 끊겠습니다.',
      intro: '손님은 {allergens}에 심한 알레르기가 있습니다. 아주 적은 양이나 같은 팬에 남은 흔적만으로도 생명이 위험할 수 있습니다.',
      q_fryer: '첫 번째 질문입니다. 땅콩이나 새우, 튀김옷 입힌 음식과 같은 기름을 함께 사용하시나요?',
      q_board: '두 번째, 도마와 칼은 땅콩이나 갑각류에 닿지 않은 것을 사용하시나요?',
      q_sauce: '세 번째, 소스 베이스에 땅콩이나 새우 페이스트, 액젓이 들어가나요?',
      reprompt: '죄송합니다, 잘 못 들었습니다. 다시 한 번 말씀해 주시겠어요?',
      q_chef: '바쁘신 줄 압니다. 주방 셰프님께 직접 확인해 주실 수 있을까요? 예나 아니오면 충분합니다. 생명이 걸린 알레르기입니다.',
      hedge_ack: '감사합니다. “아마도”라고 하셨으니 확인된 것으로 보지 않겠습니다.',
      interpreter_join: '손님이 통화에 들어왔습니다. 제가 통역하겠습니다.',
      guest_line: '손님이 이렇게 말합니다. {line}',
      dtmf: '네면 1번, 아니면 2번, 보장할 수 없으면 3번을 눌러 주셔도 됩니다.',
      ack_yes: '알겠습니다. 감사합니다.',
      ack_no: '알겠습니다. 감사합니다.',
      ack_unsure: '솔직하게 말씀해 주셔서 감사합니다. 그게 가장 중요합니다.',
      cannot_guarantee: '알겠습니다. 분명히 말씀해 주셔서 감사합니다. 그 음식은 주문하지 않겠습니다.',
      verdict_danger: '그러면 이 음식은 손님께 위험합니다. 조리하지 말아 주세요. 시간 내주셔서 감사합니다.',
      verdict_caution: '그러면 확인되지 않은 것으로 처리하겠습니다. 감사합니다. 손님께 자리에서 다시 확인하라고 전하겠습니다.',
      verdict_safe: '그렇다면 안심입니다. 손님이 마음 놓고 주문할 수 있습니다. 정말 감사합니다.',
      card_offer: '손님의 알레르기 카드를 읽어 드릴까요? 한국어로 한 줄입니다.',
      closing: '시간 내주시고 알레르기를 진지하게 받아 주셔서 감사합니다. 안녕히 계세요.',
      dishes: '문의드리는 메뉴는 {dishes}입니다.',
      english_note: '영어로도 이어서 말씀드릴 수 있습니다.',
      transfer: '손님께 연결하겠습니다.'
    }
  }
};

export const DEFAULT_LANGUAGE = 'en-US';

export function languageOf(code) {
  if (LANGUAGES[code]) return LANGUAGES[code];
  const base = String(code || '').slice(0, 2);
  const found = Object.values(LANGUAGES).find((l) => l.code.startsWith(base));
  return found || LANGUAGES[DEFAULT_LANGUAGE];
}

export function t(langCode, key, vars = {}) {
  const lang = languageOf(langCode);
  let text = lang.phrases[key];
  if (!text) text = LANGUAGES.en-US.phrases[key] || '';
  return text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
}

/** "peanuts, shellfish" in the listener's language, with that language's list punctuation. */
export function allergenList(keys, langCode = 'en') {
  const short = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' }[langCode] || 'en';
  const names = keys.map((k) => allergenLabel(k, short));
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(short === 'ja' ? '、' : ', ');
  const joiner = { en: ' and ', ja: '、', es: ' y ', th: ' ', ko: ', ' }[short] || ' and ';
  return head + joiner + last;
}

/** The line-by-line allergy card handed to the kitchen. */
export function chefCardText(keys, langCode = 'en-US', { dishes = [] } = {}) {
  const lang = languageOf(langCode);
  const short = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' }[langCode] || 'en';
  const allergens = keys.map((k) => allergenLabel(k, short)).join(short === 'en' ? ', ' : '・');
  const bodies = {
    en: [
      `I am severely allergic to ${allergens}. Eating even a trace can cause anaphylaxis.`,
      'Please use a separate frying oil, a separate cutting board and knife, and tell me if the sauce base contains it.',
      'If you cannot guarantee this, please say so. I will not order — and I will still thank you.'
    ],
    ja: [
      `私は${allergens}に重度のアレルギーがあります（アナフィラキシー）。微量でも命に関わります。`,
      '揚げ油・まな板・包丁を分けていただき、ソースのベースに入っていないか教えてください。',
      '保証できない場合は、はっきりとお知らせください。注文は控えます。それでも感謝しています。'
    ],
    es: [
      `Tengo alergia grave a ${allergens}. Incluso una traza puede provocar anafilaxia.`,
      'Por favor, usen aceite de fritura, tabla y cuchillo separados, y díganme si la base de la salsa lo contiene.',
      'Si no pueden garantizarlo, díganmelo. No pediré ese plato, y les agradeceré igualmente la honestidad.'
    ],
    th: [
      `ฉันแพ้${allergens}อย่างรุนแรง อาจถึงขั้นช็อกและเป็นอันตรายถึงชีวิตได้`,
      'กรุณาใช้น้ำมันทอด เขียง และมีดแยก และบอกฉันด้วยว่าน้ำซอสพื้นฐานใส่หรือไม่',
      'ถ้ารับประกันไม่ได้ กรุณาบอกฉันตรง ๆ ฉันจะไม่สั่ง และขอบคุณที่บอกความจริง'
    ],
    ko: [
      `저는 ${allergens}에 심한 알레르기가 있습니다(아나필락시스). 극소량도 생명에 위험합니다.`,
      '튀김기름, 도마, 칼을 따로 사용해 주시고, 소스 베이스에 들어 있는지 알려 주세요.',
      '보장할 수 없다면 분명히 말씀해 주세요. 주문하지 않겠습니다. 그래도 감사합니다.'
    ]
  };
  const body = bodies[short] || bodies.en;
  return {
    title: {
      en: 'ALLERGY CARD',
      ja: 'アレルギーカード',
      es: 'TARJETA DE ALERGIA',
      th: 'การ์ดแพ้อาหาร',
      ko: '알레르기 카드'
    }[short],
    allergens,
    lines: dishes.length ? [body[0], ...body.slice(1)] : body,
    dishNote: dishes.length
      ? {
        en: `Dishes I was considering: ${dishes.join(', ')}`,
        ja: `検討していた料理：${dishes.join('、')}`,
        es: `Platos que estaba considerando: ${dishes.join(', ')}`,
        th: `เมนูที่สนใจ: ${dishes.join(', ')}`,
        ko: `고려하던 메뉴: ${dishes.join(', ')}`
      }[short]
      : null,
    emergency: `Emergency: ${lang.emergency}`,
    footer: { en: 'Shown from my phone · SafeBite Voice', ja: 'スマートフォン画面より · SafeBite Voice', es: 'Mostrado desde mi móvil · SafeBite Voice', th: 'แสดงจากโทรศัพท์ · SafeBite Voice', ko: '휴대폰 화면 표시 · SafeBite Voice' }[short]
  };
}
