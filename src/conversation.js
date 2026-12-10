/**
 * The agent on the phone.
 *
 * A restaurant call is not a chatbot: it has a job, a clock and a person on the
 * other end who is working. So the agent runs a short, fixed script — greet,
 * state the allergy, ask three questions that each map to a specific risk vector,
 * listen, and then say the verdict out loud — and it degrades gracefully when the
 * answer is "maybe", a digit, or an interruption.
 *
 * Every answer is classified per language into one of six intents, and then mapped
 * through the *polarity of the question asked* (a "yes" to "same oil?" is danger;
 * a "yes" to "separate board?" is safety).
 */

import { t, languageOf, allergenList, chefCardText } from './i18n.js';
import { applyCallAnswers, LEVELS, verdictSentence } from './allergy-engine.js';
import { runTool } from './tools.js';

export const STEPS = ['greeting', 'intro', 'q_fryer', 'q_board', 'q_sauce', 'verdict', 'closing'];

/** Keywords that mean "cannot guarantee" — a hard refusal to confirm, not a hedge. */
const UNCERTAIN = {
  ja: ['保証できません', '保証できない', 'できません', 'できない', '無理', '確約', '難しい', 'ちょっと'],
  es: ['no puedo', 'no podemos', 'no garantizo', 'no garantizamos', 'imposible', 'depende', 'no es posible'],
  th: ['ไม่สามารถ', 'ไม่ได้รับประกัน', 'ไม่กล้า', 'แล้วแต่', 'ทำไม่ได้'],
  ko: ['자신 없', '장담', '못 하', '어려', '보장'],
  en: ["can't guarantee", 'cannot guarantee', 'impossible', 'depends', 'we can not promise']
};

/**
 * Hedges. “Probably”, “I think so”, “大丈夫だと思います”, “น่าจะ”, “아마도” — the
 * answers that sound reassuring and are the most dangerous thing a kitchen can say.
 * A hedge can never lift a dish to SAFE: the agent asks for the chef instead.
 */
export const HEDGE = {
  ja: ['たぶん', '多分', 'おそらく', '恐らく', 'と思います', '思います', 'かもしれ', 'かも', 'はず', '気がする', 'わからない', '分からない', '自信', '覚えてない', 'ちょっと分からない'],
  es: ['probablemente', 'quizás', 'quizas', 'tal vez', 'creo que', 'supongo', 'no sé', 'no lo sé', 'no estoy seguro', 'no estoy segura', 'puede que', 'casi seguro'],
  th: ['น่าจะ', 'อาจจะ', 'คิดว่า', 'ไม่แน่ใจ', 'ไม่ทราบ', 'ไม่รู้', 'บางที', 'คงจะ'],
  ko: ['아마', '것 같', '거 같', '듯', '모르겠', '글쎄', '확실', '아닐까'],
  en: ['probably', 'maybe', 'i think', 'i believe', 'not sure', 'unsure', "don't know", 'do not know', 'might', 'likely', 'i guess', 'should be', 'pretty sure', 'possibly']
};

/** Explicit "we share it" markers. */
const SHARED = {
  ja: ['同じ', '一緒', '共有', '共通', '使ってます', '使っています', '入ってます', '入っています'],
  es: ['mismo', 'misma', 'compartid', 'lleva', 'contiene', 'tiene'],
  th: ['ด้วยกัน', 'เดียวกัน', 'ใส่', 'มี', 'ร่วม'],
  ko: ['같이', '같은', '함께', '들어가', '들어있'],
  en: ['same', 'shared', 'together', 'contains', 'it has']
};

/** Explicit "we keep it apart" markers. */
const SEPARATE = {
  ja: ['別', '分け', '違う', '使ってない', '使っていない', '入ってない', '入っていない', 'してない', 'していません', '無添加'],
  es: ['separado', 'separada', 'distinto', 'distinta', 'aparte', 'diferente', 'no lleva', 'no tiene', 'no usamos', 'ninguno'],
  th: ['แยก', 'คนละ', 'ไม่มี', 'ไม่ใส่'],
  ko: ['따로', '별도', '다르', '안 들어', '없어', '안 써', '구분'],
  en: ['separate', 'different', 'apart', 'none', 'we don\'t', 'do not']
};

/** Plain yes/no. Weaker evidence than a named fact, so it decides only last. */
const YES = {
  ja: ['はい', 'ええ', 'そう', 'うん'],
  es: ['sí', 'si', 'claro', 'vale', 'correcto'],
  th: ['ใช่', 'ครับ', 'ค่ะ'],
  ko: ['네', '예', '맞아', '맞습니다'],
  en: ['yes', 'yeah', 'yep', 'correct', 'right', 'sure']
};

const NO = {
  ja: ['いいえ', 'いえ', 'いや', 'ないです', 'しない'],
  es: ['no', 'nunca'],
  th: ['ไม่'],
  ko: ['아니', '아니요', '안 돼'],
  en: ['no', 'nope', 'never']
};

const NEGATION = /\b(not|never|isn'?t|aren'?t|don'?t|doesn'?t|didn'?t|no)\b|ない|ません|아니|않|ไม่/gi;

const REFUSAL = {
  ja: ['お断り', '遠慮', 'できかね', '対応できません', 'お受けできません'],
  es: ['no podemos atender', 'no es posible', 'no aceptamos'],
  th: ['ไม่สะดวก', 'รับไม่ได้', 'ขอปฏิเสธ'],
  ko: ['어렵습니다', '정중히 거절', '받을 수 없'],
  en: ['cannot accommodate', "can't accommodate", 'we refuse', 'not possible']
};

const IDENTITY = {
  ja: ['誰', 'どなた', '何の用', '営業'],
  es: ['quién', 'quien llama', 'de parte de quién'],
  th: ['ใคร', 'โทรจากไหน'],
  ko: ['누구', '어디', '무슨 일'],
  en: ['who is this', 'who are you', 'who\'s calling', 'what is this about', 'sales']
};

function baseLang(langCode) {
  return String(langCode || 'en').slice(0, 2);
}

function includesAny(text, list) {
  const hay = String(text || '').toLowerCase();
  return list.some((w) => hay.includes(w.toLowerCase()));
}

/**
 * Match a keyword table in the caller's language *and* in English.
 * A Thai owner answering an English-speaking assistant says “no”, not “ไม่”; the
 * classifier has to survive both directions or it starts asking the same question twice.
 */
function anyIn(text, table, lang) {
  return includesAny(text, table[lang] || []) || includesAny(text, table.en || []);
}

/**
 * Classify one utterance. Language-aware, but a Japanese "はい" inside an English
 * sentence still counts — travellers and staff mix languages all the time.
 */
export function classifyAnswer(text, { language = 'en-US', question = 'q_fryer' } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { intent: 'empty', answer: 'unknown', confidence: 0 };
  const lower = raw.toLowerCase();

  const lang = baseLang(language);

  if (anyIn(lower, REFUSAL, lang)) {
    return { intent: 'refusal', answer: 'refusal', confidence: 0.8 };
  }
  if (anyIn(lower, IDENTITY, lang) && raw.length < 40) {
    return { intent: 'identity', answer: 'identity', confidence: 0.7 };
  }

  // Digits typed or spoken.
  const digit = raw.match(/^\s*([0-9])\s*$/) || lower.match(/\b(press|number|номер)?\s*([123])\b/);
  if (digit) {
    const d = digit[1] || digit[2];
    if (d === '1') return { intent: 'dtmf', answer: 'yes', confidence: 0.95 };
    if (d === '2') return { intent: 'dtmf', answer: 'no', confidence: 0.95 };
    if (d === '3') return { intent: 'dtmf', answer: 'unsure', confidence: 0.95 };
  }

  if (anyIn(lower, UNCERTAIN, lang)) return { intent: 'unsure', answer: 'unsure', confidence: 0.75 };

  // A hedge outranks a yes: "probably fine" is not a confirmation.
  if (anyIn(lower, HEDGE, lang)) return { intent: 'hedge', answer: 'hedged', confidence: 0.6, hedge: true };

  // A shared marker that is negated ("not shared") is not a shared marker.
  const sharedIdx = firstHit(lower, SHARED[lang] || [], SHARED.en);
  const separateIdx = firstHit(lower, SEPARATE[lang] || [], SEPARATE.en);
  const shared = sharedIdx >= 0 && !negationBefore(lower, sharedIdx);
  const separate = separateIdx >= 0 && !negationBefore(lower, separateIdx);

  if (separate && !shared) return { intent: 'separate', answer: 'separate', confidence: 0.85 };
  if (shared && !separate) return { intent: 'shared', answer: 'shared', confidence: 0.85 };
  if (separate && shared) {
    // "We have a separate fryer, but for shrimp we use the same oil" — choose the caution.
    return { intent: 'mixed', answer: 'unsure', confidence: 0.5 };
  }

  // Plain yes / no, only when no named fact decided it.
  const yes = anyIn(lower, YES, lang) && !negationBefore(lower, firstHit(lower, YES[lang] || [], YES.en));
  const no = anyIn(lower, NO, lang);
  if (yes && !no) return { intent: 'yes', answer: 'yes', confidence: 0.7 };
  if (no && !yes) return { intent: 'no', answer: 'no', confidence: 0.7 };

  if (lang === 'ja' && /^はい|^ええ|^うん/.test(raw)) return { intent: 'yes', answer: 'yes', confidence: 0.8 };
  if (lang === 'ja' && /^いいえ|^いえ|^いや/.test(raw)) return { intent: 'no', answer: 'no', confidence: 0.8 };
  return { intent: 'unclear', answer: 'unknown', confidence: 0.2 };
}

function firstHit(text, list, extra = []) {
  let best = -1;
  for (const word of [...list, ...extra]) {
    const idx = text.indexOf(String(word).toLowerCase());
    if (idx >= 0 && (best === -1 || idx < best)) best = idx;
  }
  return best;
}

function negationBefore(text, idx) {
  if (idx < 0) return false;
  const window = text.slice(Math.max(0, idx - 18), idx);
  NEGATION.lastIndex = 0;
  return NEGATION.test(window);
}

/**
 * What an answer means for the kitchen facts.
 *
 * An answer can be a *fact* ("separate", "shared") or a bare yes/no. A fact means the
 * same thing whichever way the question was phrased; a bare yes/no takes its meaning
 * from the question — "yes" to "same oil?" is danger, "yes" to "separate board?" is
 * safety.
 */
export function mapAnswer(question, answer) {
  const table = {
    q_fryer: { yes: 'shared', no: 'separate', shared: 'shared', separate: 'separate', contains: 'shared', free: 'separate' },
    q_board: { yes: 'separate', no: 'shared', separate: 'separate', shared: 'shared', contains: 'shared', free: 'separate' },
    q_sauce: { yes: 'contains', no: 'free', shared: 'contains', contains: 'contains', separate: 'free', free: 'free' }
  };
  const mapped = (table[question] || table.q_fryer)[answer];
  if (mapped) return mapped;
  if (answer === 'unsure' || answer === 'hedged' || answer === 'unknown' || answer === 'refusal') return answer === 'hedged' ? 'hedged' : 'unknown';
  return 'unknown';
}

export class RestaurantCall {
  /**
   * @param {object} opts
   * @param {object} opts.venue preset venue
   * @param {Array} opts.items analyzed dishes (risky ones first)
   * @param {Array} opts.profile [{key, severity}]
   * @param {string} opts.language BCP-47 language to speak
   * @param {boolean} opts.bilingual repeat each line in English (judge demo)
   * @param {string} opts.mode 'live' | 'demo'
   */
  constructor(opts = {}) {
    this.venue = opts.venue || null;
    this.items = opts.items || [];
    this.profile = opts.profile || [];
    this.language = opts.language || this.venue?.language || 'en-US';
    this.bilingual = Boolean(opts.bilingual);
    this.mode = opts.mode || 'live';
    this.step = 'greeting';
    this.answers = { fryer: 'unknown', board: 'unknown', sauce: 'unknown' };
    this.transcript = [];
    this.startedAt = Date.now();
    this.attempts = { q_fryer: 0, q_board: 0, q_sauce: 0 };
    this.ended = false;
    this.dishIds = this.items.map((i) => i.dishId).slice(0, 4);
    // Safety Confidence Gate state.
    this.hedges = {};         // question → what the kitchen actually said
    this.chefAsked = {};      // question → we already asked for the chef once
    this.chefChecks = [];     // questions escalated to the chef
    this.interpreter = false; // a third party (the guest) has joined
    this.guestLines = [];
  }

  get allergens() {
    return this.profile.map((p) => p.key);
  }

  /** Say something: logs it, and in bilingual mode adds the English gloss. */
  say(key, vars = {}, { voiceLang = this.language } = {}) {
    const segments = [];
    const text = t(this.language, key, vars);
    if (text) segments.push({ text, lang: this.language });
    if (this.bilingual && baseLang(this.language) !== 'en') {
      const en = t('en-US', key, vars);
      if (en && en !== text) segments.push({ text: en, lang: 'en-US' });
    }
    for (const s of segments) {
      this.transcript.push({ role: 'agent', text: s.text, lang: s.lang, at: new Date().toISOString(), step: this.step });
    }
    return segments;
  }

  /** The first thing the agent says, after the TwiML welcome greeting. */
  opening() {
    this.step = 'intro';
    const allergens = allergenList(this.allergens, this.language);
    const dishes = this.dishNames(this.language);
    const segments = [
      ...this.say('intro', { allergens }),
      ...(dishes ? this.say('dishes', { dishes }) : []),
      ...this.say('q_fryer')
    ];
    this.step = 'q_fryer';
    this.lastQuestion = 'q_fryer';
    return { segments, question: 'q_fryer' };
  }

  dishNames(lang) {
    const short = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' }[lang] || 'en';
    return this.items
      .filter((i) => i.level.key !== 'SAFE')
      .map((i) => i.names?.[short] || i.names?.en || i.dishId)
      .join(short === 'en' ? ', ' : '、');
  }

  nextStep() {
    const order = ['q_fryer', 'q_board', 'q_sauce'];
    const idx = order.indexOf(this.step);
    if (idx >= 0 && idx < order.length - 1) {
      this.step = order[idx + 1];
      this.lastQuestion = this.step;
      return { segments: this.say(this.step), question: this.step };
    }
    this.step = 'verdict';
    return { segments: this.verdictSegments(), question: null, done: true };
  }

  /**
   * Handle what the restaurant said.
   * Returns { segments, question, done } — segments are streamed as TTS tokens.
   */
  handleSpeech(text) {
    if (this.ended) return { segments: [], question: null, done: true };
    this.transcript.push({ role: 'restaurant', text, at: new Date().toISOString(), step: this.step });

    const question = this.step.startsWith('q_') ? this.step : this.lastQuestion;
    const heard = classifyAnswer(text, { language: this.language, question });

    // Safety Confidence Gate: a hedged answer is recorded as hedged, never as yes,
    // and the agent asks for the chef before it moves on.
    if (heard.intent === 'hedge') {
      this.hedges[question] = text;
      // Tools rather than assignments: the call log then records what the agent did.
      runTool('record_answer', { question, value: 'hedged', utterance: text }, { call: this }).catch(() => {});
      if (!this.chefAsked[question]) {
        runTool('request_chef_check', { question, reason: 'hedged answer' }, { call: this }).catch(() => {});
        return {
          segments: [...this.say('hedge_ack'), ...this.say('q_chef')],
          question,
          done: false,
          heard,
          gated: true
        };
      }
      const segments = [...this.say('cannot_guarantee')];
      const next = this.nextStep();
      return { segments: [...segments, ...next.segments], question: next.question, done: next.done, heard, gated: true };
    }

    if (heard.intent === 'refusal') {
      this.step = 'closing';
      this.ended = true;
      return { segments: this.say('cannot_guarantee'), question: null, done: true, heard };
    }
    if (heard.intent === 'identity') {
      // Repeat who is calling, then re-ask the current question.
      const segments = [...this.say('greeting'), ...this.say(question)];
      return { segments, question, done: false, heard };
    }

    if (heard.answer === 'unknown' || heard.intent === 'empty') {
      this.attempts[question] = (this.attempts[question] || 0) + 1;
      if (this.attempts[question] >= 2) {
        // Two misses is enough — stop nagging, record it as unanswered and move on.
        this.answers[this.questionKey(question)] = 'unknown';
        const segments = [...this.say('cannot_guarantee')];
        const next = this.nextStep();
        return { segments: [...segments, ...next.segments], question: next.question, done: next.done, heard };
      }
      const segments = [...this.say('reprompt'), ...this.say('dtmf')];
      return { segments, question, done: false, heard };
    }

    const mapped = mapAnswer(question, heard.answer === 'unsure' ? 'unsure' : heard.answer);
    runTool('record_answer', { question, value: mapped, utterance: text }, { call: this }).catch(() => {});

    const ack = heard.answer === 'unsure' || mapped === 'unknown'
      ? 'ack_unsure'
      : mapped === 'separate' || mapped === 'free' ? 'ack_yes' : 'ack_no';
    const segments = [...this.say(ack)];
    if (heard.answer === 'unsure' && mapped === 'unknown') {
      segments.push(...this.say('cannot_guarantee'));
    }
    const next = this.nextStep();
    return { segments: [...segments, ...next.segments], question: next.question, done: next.done, heard };
  }

  questionKey(question) {
    return { q_fryer: 'fryer', q_board: 'board', q_sauce: 'sauce' }[question] || 'fryer';
  }

  /**
   * Warm transfer: the guest joins the same call and the agent becomes an
   * interpreter between the two humans. Everything the guest says is translated into
   * the kitchen's language and spoken on the line; everything the kitchen says is
   * translated back to the dashboard within the same turn.
   */
  joinInterpreter() {
    this.interpreter = true;
    return { segments: this.say('interpreter_join'), question: this.lastQuestion || null, done: false };
  }

  /** Speak a translated guest line to the restaurant. */
  speakGuestLine(originalText, translatedText) {
    this.guestLines.push({ original: originalText, translated: translatedText, at: new Date().toISOString() });
    this.transcript.push({ role: 'guest', text: originalText, translation: translatedText, at: new Date().toISOString(), step: this.step });
    const spoken = t(this.language, 'guest_line', { line: translatedText });
    this.transcript.push({ role: 'agent', text: spoken, lang: this.language, at: new Date().toISOString(), step: this.step, interpreter: true });
    return [{ text: spoken, lang: this.language }];
  }

  /**
   * What the restaurant just said, translated for the guest, plus the verdict it
   * produced. Used for the live stream during a call.
   */
  lastHeard(question) {
    const line = [...this.transcript].reverse().find((x) => x.role === 'restaurant' && x.text && !x.dtmf);
    return { question, line: line?.text || '', at: line?.at || null };
  }

  handleDtmf(digit) {
    const map = { 1: 'yes', 2: 'no', 3: 'unsure', 0: 'repeat', 9: 'hangup' };
    const answer = map[String(digit)] || 'unknown';
    this.transcript.push({ role: 'restaurant', text: `[DTMF ${digit}]`, at: new Date().toISOString(), step: this.step, dtmf: true });
    if (answer === 'repeat') {
      const question = this.step.startsWith('q_') ? this.step : this.lastQuestion;
      return { segments: this.say(question), question, done: false };
    }
    if (answer === 'hangup') {
      this.step = 'closing';
      this.ended = true;
      return { segments: this.say('closing'), question: null, done: true };
    }
    const question = this.step.startsWith('q_') ? this.step : this.lastQuestion;
    const mapped = mapAnswer(question, answer);
    runTool('record_answer', { question, value: mapped }, { call: this }).catch(() => {});
    const segments = [...this.say(answer === 'unsure' ? 'ack_unsure' : mapped === 'separate' || mapped === 'free' ? 'ack_yes' : 'ack_no')];
    const next = this.nextStep();
    return { segments: [...segments, ...next.segments], question: next.question, done: next.done };
  }

  verdictSegments() {
    const { level, results } = this.verdict();
    const key = level === 'DANGER' ? 'verdict_danger' : level === 'CAUTION' ? 'verdict_caution' : 'verdict_safe';
    const segments = [...this.say(key)];
    this.step = 'closing';
    this.ended = true;
    segments.push(...this.say('closing'));
    return segments;
  }

  verdict() {
    const results = this.items.map((item) => applyCallAnswers(item, this.answers, this.profile));
    const rank = { DANGER: 3, CAUTION: 2, SAFE: 1 };
    const level = results.reduce((worst, r) => (rank[r.level.key] > rank[worst] ? r.level.key : worst), 'SAFE');
    const gateHeld = results.some((r) => (r.gate?.held || []).length > 0) || this.chefChecks.length > 0;
    return {
      level,
      levelInfo: LEVELS[level],
      results,
      answers: { ...this.answers },
      hedges: { ...this.hedges },
      chefChecks: [...this.chefChecks],
      gate: results.map((r) => ({ dishId: r.dishId, confidence: r.confidence, held: r.gate?.held || [] })),
      gateHeld,
      sentences: results.map((r) => verdictSentence(r, 'en')),
      completed: true
    };
  }

  /** What the caller can be shown when the call ends. */
  summary() {
    const verdict = this.verdict();
    return {
      venueId: this.venue?.id || null,
      language: this.language,
      answers: { ...this.answers },
      verdict,
      transcript: this.transcript,
      durationMs: Date.now() - this.startedAt,
      card: chefCardText(this.allergens, this.language, { dishes: this.dishNames(this.language).split('、').filter(Boolean) })
    };
  }
}
