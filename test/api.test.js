import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.js';
import { loadConfig } from '../src/config.js';
import { terminateOcr } from '../src/ocr.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test.after(async () => {
  // Tesseract workers keep the event loop alive; the suite must exit cleanly.
  await terminateOcr();
});

async function withServer(fn) {
  const config = { ...loadConfig({ PORT: '0', NODE_ENV: 'test' }), maxUploadBytes: 12 * 1024 * 1024 };
  const { server } = createServer(config);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health and config describe the deployment honestly', async () => {
  await withServer(async (base) => {
    const health = await (await fetch(`${base}/healthz`)).json();
    assert.equal(health.ok, true);
    const apiHealth = await fetch(`${base}/api/health`);
    assert.equal(apiHealth.status, 200);
    assert.equal((await apiHealth.json()).ok, true);
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.equal(config.mode, 'demo');
    assert.equal(config.twilioConfigured, false);
    assert.equal(config.vision.provider, 'local-ocr');
    assert.ok(config.ocr.languages.includes('eng'));
    assert.equal(config.venues.length, 4);
    assert.equal(config.languages.length, 5);
  });
});

test('venues list their real menus', async () => {
  await withServer(async (base) => {
    const venues = await (await fetch(`${base}/api/venues`)).json();
    assert.equal(venues.length, 4);
    const bangkok = venues.find((v) => v.id === 'bangkok-street');
    assert.equal(bangkok.language, 'th-TH');
    assert.ok(bangkok.dishes.length >= 10);
    assert.ok(bangkok.sample.image.endsWith('.png'));
  });
});

test('a pasted menu is analysed into a case', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Pad Thai 70\nSom tam 50\nMango sticky rice 70',
        profile: [{ key: 'peanut', severity: 'anaphylaxis' }]
      })
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.scan.source, 'pasted-text');
    assert.equal(body.analysis.items.length, 3);
    assert.ok(body.analysis.counts.DANGER >= 1);
    assert.equal(body.profile.length, 1);
    assert.ok(body.id.startsWith('case_'));
  });
});

test('an empty paste is a 400, not an empty case', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' })
    });
    assert.equal(res.status, 400);
  });
});

test('changing the profile re-scores the same menu in place', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70\nMango sticky rice 70', profile: [{ key: 'peanut', severity: 'anaphylaxis' }] })
    })).json();
    const before = created.analysis.counts.DANGER;
    const updated = await (await fetch(`${base}/api/case/${created.id}/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: [{ key: 'milk', severity: 'moderate' }] })
    })).json();
    assert.equal(updated.profile[0].key, 'milk');
    assert.equal(updated.analysis.items.length, created.analysis.items.length);
    assert.notEqual(JSON.stringify(updated.analysis.counts), JSON.stringify(created.analysis.counts));
    assert.equal(before, created.analysis.counts.DANGER);
  });
});

test('the chef card is served as SVG, PNG and PDF', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70', profile: [{ key: 'peanut', severity: 'anaphylaxis' }] })
    })).json();
    const svg = await (await fetch(`${base}/api/case/${created.id}/card.svg`)).text();
    assert.match(svg, /<svg/);
    assert.match(svg, /ถั่วลิสง/);
    const png = Buffer.from(await (await fetch(`${base}/api/case/${created.id}/card.png`)).arrayBuffer());
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const pdf = Buffer.from(await (await fetch(`${base}/api/case/${created.id}/card.pdf`)).arrayBuffer());
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const page = await (await fetch(`${base}/c/${created.id}/card`)).text();
    assert.match(page, /window.print/);
  });
});

test('an inbound call gets ConversationRelay TwiML with the case attached', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70', profile: [{ key: 'peanut', severity: 'anaphylaxis' }] })
    })).json();
    const res = await fetch(`${base}/twiml/inbound?caseId=${created.id}`, { method: 'POST' });
    const xml = await res.text();
    assert.equal(res.headers.get('content-type').includes('xml'), true);
    assert.match(xml, /<Connect/);
    assert.match(xml, /<ConversationRelay url="ws:\/\/127.0.0.1:\d+\/ws\/conversation\?caseId=/);
    assert.match(xml, /<Parameter name="caseId"/);
    assert.match(xml, /welcomeGreeting="SafeBite Voice/);
  });
});

test('an outbound call with no menu attached says goodbye instead of hanging', async () => {
  await withServer(async (base) => {
    const xml = await (await fetch(`${base}/twiml/outbound`, { method: 'POST' })).text();
    assert.match(xml, /<Say/);
    assert.match(xml, /<Hangup/);
  });
});

test('a demo call hands back a socket to talk on', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70', profile: [{ key: 'peanut', severity: 'anaphylaxis' }] })
    })).json();
    const res = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.mode, 'demo');
    assert.match(body.wsUrl, /^\/ws\/sim\?simId=sim_/);
    assert.match(body.note, /nothing is dialled/);
  });
});

test('a live call without Twilio credentials is refused clearly', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70' })
    })).json();
    const res = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'live', to: '+15551234567' })
    });
    const body = await res.json();
    // No credentials → it falls back to the in-browser transport rather than failing silently.
    assert.equal(body.mode, 'demo');
  });
});

test('quick phrases come back pre-translated', async () => {
  await withServer(async (base) => {
    const body = await (await fetch(`${base}/api/phrases?lang=ja-JP`)).json();
    assert.equal(body.phrases.length, 6);
    assert.match(body.phrases.find((p) => p.id === 'ask_chef').translation, /シェフ/);
  });
});

test('the live stream is a real event stream', async () => {
  await withServer(async (base) => {
    const created = await (await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Pad Thai 70' })
    })).json();
    const res = await fetch(`${base}/api/case/${created.id}/stream`);
    assert.equal(res.headers.get('content-type').includes('text/event-stream'), true);
    const reader = res.body.getReader();
    const { value } = await reader.read();
    assert.match(Buffer.from(value).toString(), /connected/);
    await reader.cancel();
  });
});

test('a photo of a menu goes through OCR and comes back scored', async () => {
  await withServer(async (base) => {
    const image = fs.readFileSync(path.join(ROOT, 'assets', 'samples', 'barcelona-tapas-menu.png'));
    const res = await fetch(`${base}/api/scan?venueId=barcelona-tapas&language=es-ES&profile=${encodeURIComponent(JSON.stringify([{ key: 'shellfish', severity: 'severe' }]))}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: image
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.scan.source, 'local-ocr');
    assert.ok(body.scan.stats.matched >= 8, `matched ${body.scan.stats.matched}`);
    assert.ok(body.scan.text.includes('Gambas') || body.scan.text.includes('gambas'));
    assert.equal(body.analysis.profile[0].key, 'shellfish');
    assert.ok(body.analysis.items.some((i) => i.level.key === 'DANGER'));
  });
});

test('an empty upload is a 400', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: Buffer.alloc(0) });
    assert.equal(res.status, 400);
  });
});

test('unknown cases are 404 with JSON', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/case/case_nope`);
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error, 'case not found');
  });
});
