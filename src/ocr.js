/**
 * Local OCR.
 *
 * The photograph is the input, so something has to read it — and it has to read it
 * with no API key, because a judge should be able to clone the repo and photograph
 * a menu in the first minute. Tesseract runs here, on the server, against the
 * traineddata vendored in assets/ocr. A vision model, when a key exists, is tried
 * first (see menu-vision.js); this is the floor, not the ceiling.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OCR_LANG_DIR = path.join(ROOT, 'assets', 'ocr');

/** Which traineddata files the app ships with. */
export const SHIPPED_LANGUAGES = ['eng', 'jpn', 'kor', 'tha'];

const workers = new Map(); // at most one tesseract worker is kept (see recognize)
let scanQueue = Promise.resolve(); // OCR calls run one at a time
let tesseractModule = null;

async function loadTesseract() {
  if (!tesseractModule) tesseractModule = await import('tesseract.js');
  return tesseractModule;
}

export function availableOcrLanguages(dir = OCR_LANG_DIR) {
  try {
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith('.traineddata'))
      .map((f) => f.replace('.traineddata', ''));
  } catch {
    return [];
  }
}

/**
 * Pre-process a phone photo so OCR has a chance: scale up small shots, flatten
 * the paper, and lift contrast. Menus are photographed at an angle in bad light.
 */
export async function prepareImage(buffer, { maxWidth = 1600 } = {}) {
  const image = sharp(buffer, { failOn: 'none' }).rotate();
  const meta = await image.metadata();
  const width = Math.min(meta.width || maxWidth, maxWidth);
  return image
    .resize({ width, withoutEnlargement: false, fit: 'inside' })
    .greyscale()
    .normalize()
    .sharpen({ sigma: 0.8 })
    .png()
    .toBuffer();
}

async function recognizeOnce(buffer, langs, { langPath = OCR_LANG_DIR, psm = '6' } = {}) {
  const { createWorker } = await loadTesseract();
  if (!workers.has(langs)) {
    // Every worker carries its own copy of the language data (~200 MB with the
    // four scripts). A Render free instance has 512 MB, so the previous worker
    // is terminated before another one starts: scanning a Thai, then a Japanese,
    // then a Spanish menu must not add a worker each time.
    for (const [key, pending] of [...workers]) {
      workers.delete(key);
      pending.then((worker) => worker.terminate()).catch(() => {});
    }
    const created = createWorker(langs, 1, {
      langPath,
      gzip: false,
      cachePath: langPath,
      logger: () => {}
    }).catch((err) => {
      workers.delete(langs);
      throw err;
    });
    workers.set(langs, created);
  }
  const worker = await workers.get(langs);
  try {
    await worker.setParameters({ tessedit_pageseg_mode: psm });
  } catch {
    /* older cores ignore this */
  }
  const { data } = await worker.recognize(buffer);
  return { text: data.text || '', confidence: data.confidence ?? 0 };
}

async function recognize(buffer, langs, opts) {
  // Serialise scans: the single cached worker is only safe to evict between calls.
  const result = scanQueue.then(() => recognizeOnce(buffer, langs, opts));
  scanQueue = result.then(() => {}, () => {});
  return result;
}

/**
 * Read a menu photo.
 * @param {Buffer} buffer image bytes
 * @param {object} [opts]
 * @param {string} [opts.language] 'auto' | 'ja' | 'ko' | 'th' | 'en'
 * @returns {Promise<{text: string, confidence: number, language: string, passes: string[], ms: number}>}
 */
export async function ocrMenuImage(buffer, { language = 'auto' } = {}) {
  const started = Date.now();
  const prepared = await prepareImage(buffer);
  const available = availableOcrLanguages();
  const passes = [];

  const have = (l) => available.includes(l);
  const run = async (langs, lang) => {
    passes.push(lang);
    const out = await recognize(prepared, langs);
    return { ...out, language: lang };
  };

  let best;
  const explicit = { ja: 'jpn', jp: 'jpn', ko: 'kor', kr: 'kor', th: 'tha', en: 'eng', es: 'eng', 'ja-JP': 'jpn', 'ko-KR': 'kor', 'th-TH': 'tha', 'en-US': 'eng', 'es-ES': 'eng' }[language];
  // Menus are almost always mixed script — Thai names with English names, Japanese
  // dishes with katakana loanwords — so pair the script with Latin.
  const withLatin = (lang) => (lang !== 'eng' && have('eng') ? `${lang}+eng` : lang);
  if (explicit && have(explicit)) {
    best = await run(withLatin(explicit), explicit);
  } else {
    // Auto: Latin first (fast), then Japanese (kanji + kana), then Thai, then Korean.
    const candidates = ['eng', 'jpn', 'tha', 'kor'].filter(have);
    for (const cand of candidates) {
      const out = await run(withLatin(cand), cand);
      if (!best || scoreText(out) > scoreText(best)) best = out;
      if (best.confidence >= 70 && best.text.replace(/\s/g, '').length >= 10) break;
    }
  }

  return {
    text: (best?.text || '').trim(),
    confidence: Number((best?.confidence || 0).toFixed(1)),
    language: best?.language || 'eng',
    passes,
    ms: Date.now() - started
  };
}

function scoreText(out) {
  const dense = out.text.replace(/\s/g, '');
  return out.confidence + Math.min(20, dense.length / 4);
}

export async function terminateOcr() {
  for (const entry of workers.values()) {
    try {
      const worker = await entry;
      await worker.terminate();
    } catch {
      /* ignore */
    }
  }
  workers.clear();
}
