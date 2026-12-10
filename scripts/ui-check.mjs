/**
 * Headless UI check: loads the dashboard against a running server, records every
 * console message and page error, walks the primary flow, and writes screenshots
 * into docs/screens/.
 *
 *   npm i --no-save playwright-core
 *   PORT=8123 node server.js &
 *   node scripts/ui-check.mjs http://127.0.0.1:8123
 *
 * CHROME_PATH overrides the browser binary (defaults to a Playwright headless shell).
 */

import { chromium } from 'playwright-core';
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:8123';
const outDir = new URL('../docs/screens/', import.meta.url);
fs.mkdirSync(outDir, { recursive: true });

const executablePath = process.env.CHROME_PATH || '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

const problems = [];
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) problems.push(`[console.${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => problems.push(`[requestfailed] ${req.url()} ${req.failure()?.errorText}`));

await page.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForSelector('.dish', { timeout: 60000 });
await page.waitForTimeout(1200);

const dishes = await page.locator('.dish').count();
const source = await page.locator('#scan-source').innerText();
const photoLoaded = await page.locator('#menu-photo').evaluate((img) => img.complete && img.naturalWidth > 0);
console.log('dishes', dishes, '| source', source, '| photo', photoLoaded);

await page.screenshot({ path: new URL('dashboard-top.png', outDir).pathname, fullPage: false });
await page.screenshot({ path: new URL('dashboard-full.png', outDir).pathname, fullPage: true });

// Profile toggle: add sesame, expect a re-score request and a toast.
await page.locator('.chip[data-allergen="sesame"]').click();
await page.waitForTimeout(1500);
const chipOn = await page.locator('.chip[data-allergen="sesame"]').getAttribute('aria-pressed');
console.log('sesame chip pressed:', chipOn);

// Start a demo call and answer with DTMF.
await page.locator('#start-call').click();
await page.waitForSelector('#call-stage:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: new URL('call-stage.png', outDir).pathname });

const bubblesBefore = await page.locator('#transcript .bubble').count();
await page.locator('.dtmf button[data-dtmf="2"]').click();
await page.waitForTimeout(1400);

// Join as the guest mid-call, then use a quick phrase.
await page.locator('#join-interpreter').click();
await page.waitForTimeout(700);
const phraseButtons = await page.locator('#phrase-row button').count();
if (phraseButtons) {
  await page.locator('#phrase-row button').first().click();
  await page.waitForTimeout(1500);
}
const guestBubbles = await page.locator('.bubble.guest').count();

await page.locator('.dtmf button[data-dtmf="1"]').click();
await page.waitForTimeout(1400);
await page.locator('.dtmf button[data-dtmf="2"]').click();
await page.waitForTimeout(2500);
const bubblesAfter = await page.locator('#transcript .bubble').count();
const liveRows = await page.locator('.feed-row').count();
const answers = await page.locator('.answer b').allInnerTexts();
const verdictVisible = await page.locator('#verdict-box').isVisible();
console.log({ bubblesBefore, bubblesAfter, liveRows, answers, verdictVisible });

await page.screenshot({ path: new URL('call-verdict.png', outDir).pathname });

await page.screenshot({ path: new URL('interpreter.png', outDir).pathname });

// A second call, this time with a hedge typed in, to prove the confidence gate shows.
await page.locator('#start-call').click();
await page.waitForSelector('#call-stage:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(2200);
await page.locator('#say-input').fill('probably fine');
await page.locator('#say-form button').click();
await page.waitForTimeout(1800);
const gateBadge = await page.locator('#gate-badge').isVisible();
const hedgeBadge = await page.locator('.answer b').first().innerText();
await page.screenshot({ path: new URL('confidence-gate.png', outDir).pathname });
console.log({ gateBadge, hedgeBadge });

// Chef card image actually rendered?
const cardOk = await page.locator('#chef-card').evaluate((img) => img.complete && img.naturalWidth > 0);
console.log('chef card rendered:', cardOk);

// Mobile layout.
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
await mobile.waitForSelector('.dish', { timeout: 60000 });
await mobile.waitForTimeout(800);
await mobile.screenshot({ path: new URL('mobile.png', outDir).pathname, fullPage: false });
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log('mobile horizontal overflow px:', overflow);

const printPage = await browser.newPage({ viewport: { width: 900, height: 1200 } });
const caseId = await page.evaluate(() => document.querySelector('#card-print')?.getAttribute('href'));
await printPage.goto(`${base}${caseId}`, { waitUntil: 'networkidle', timeout: 30000 });
await printPage.waitForTimeout(600);
await printPage.screenshot({ path: new URL('print-card.png', outDir).pathname, fullPage: true });
const printSvg = await printPage.locator('svg').count();
console.log('print page svg:', printSvg);

await browser.close();
console.log('--- console problems:', problems.length);
for (const p of problems) console.log(p);
