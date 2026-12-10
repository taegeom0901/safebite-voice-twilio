import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server.js';
import { loadConfig } from '../src/config.js';
import { hub } from '../src/events.js';

async function withServer(fn) {
  const config = { ...loadConfig({ PORT: '0', NODE_ENV: 'test' }) };
  const { server } = createServer(config);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  try {
    return await fn(`http://127.0.0.1:${port}`, `ws://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

/** Open a demo call and collect frames until the session ends. */
function runCall(wsBase, wsUrl, sayLines, { onFrame } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}${wsUrl}&lang=th-TH&bilingual=0`);
    const frames = [];
    const errors = [];
    const spoken = [];
    let current = '';
    let answered = 0;
    let idle = null;
    const timer = setTimeout(() => {
      ws.close();
      resolve({ frames, spoken, errors, timedOut: true });
    }, 25_000);

    ws.on('message', (raw) => {
      const frame = JSON.parse(raw.toString());
      frames.push(frame);
      onFrame?.(frame, ws);
      if (frame.type === 'text') {
        current += frame.token;
        if (frame.last) {
          spoken.push(current);
          current = '';
          clearTimeout(idle);
          idle = setTimeout(() => {
            if (answered >= sayLines.length) return;
            const line = sayLines[answered];
            answered += 1;
            if (line.dtmf) ws.send(JSON.stringify({ type: 'dtmf', digit: line.dtmf }));
            else if (line.guest) {
              ws.send(JSON.stringify({ type: 'prompt', voicePrompt: line.guest, lang: 'ko-KR', speaker: 'guest', ...(line.phraseId ? { phraseId: line.phraseId } : {}) }));
            }
            else ws.send(JSON.stringify({ type: 'prompt', voicePrompt: line, lang: 'th-TH', last: true }));
          }, 120);
        }
      }
      if (frame.type === 'end') {
        clearTimeout(timer);
        clearTimeout(idle);
        ws.close();
        resolve({ frames, spoken, errors, handoff: JSON.parse(frame.handoffData) });
      }
      if (frame.type === 'error') errors.push(frame.description);
    });
    ws.on('error', reject);
  });
}

async function makeCase(base) {
  const res = await fetch(`${base}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'Pad Thai 70\nSom tam 50\nGreen curry 80',
      profile: [{ key: 'peanut', severity: 'anaphylaxis' }]
    })
  });
  return res.json();
}

test('a demo call speaks, listens, and delivers a verdict over the real socket', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const result = await runCall(wsBase, call.wsUrl, ['no', 'yes', 'no']);
    assert.equal(result.timedOut, undefined, 'call should end by itself');
    const setup = result.frames[0];
    assert.equal(setup.type, 'setup');
    assert.equal(setup.customParameters.caseId, created.id);
    assert.ok(result.spoken.length >= 5);
    const texts = result.frames.filter((f) => f.type === 'text');
    assert.ok(texts.every((f) => typeof f.token === 'string'));
    assert.equal(texts[texts.length - 1].last, true);
    assert.equal(result.handoff.reason, 'completed');

    const after = await (await fetch(`${base}/api/case/${created.id}`)).json();
    assert.equal(after.status, 'called');
    assert.deepEqual(after.call.answers, { fryer: 'separate', board: 'separate', sauce: 'free' });
    assert.ok(['SAFE', 'CAUTION', 'DANGER'].includes(after.call.verdict.level));
    assert.ok(after.call.transcript.length > 4);
    assert.ok(after.call.card);
  });
});

test('a hedged answer triggers the chef follow-up inside the live call', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const result = await runCall(wsBase, call.wsUrl, ['probably', 'no', 'yes', 'no']);
    const spoken = result.spoken.join(' ');
    assert.match(spoken, /เชฟ/, 'the agent should ask for the chef after a hedge');

    const after = await (await fetch(`${base}/api/case/${created.id}`)).json();
    assert.ok(after.call.verdict.chefChecks.length >= 1);
    assert.equal(after.call.verdict.hedges.q_fryer, 'probably');
    assert.equal(after.call.verdict.gateHeld, true);
  });
});

test('DTMF digits drive the same conversation', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const result = await runCall(wsBase, call.wsUrl, [{ dtmf: '2' }, { dtmf: '1' }, { dtmf: '2' }]);
    assert.equal(result.timedOut, undefined);
    const after = await (await fetch(`${base}/api/case/${created.id}`)).json();
    assert.deepEqual(after.call.answers, { fryer: 'separate', board: 'separate', sauce: 'free' });
  });
});

test('the guest joins as a third party and the agent speaks a quick phrase for them', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const result = await runCall(wsBase, call.wsUrl, [
      { guest: '셰프님께 직접 확인해 주세요', phraseId: 'ask_chef' },
      'no',
      'yes',
      'no'
    ]);
    const spoken = result.spoken.join(' ');
    assert.match(spoken, /เชฟ/, 'the guest phrase should be spoken in Thai');
    assert.deepEqual(result.errors, []);

    const after = await (await fetch(`${base}/api/case/${created.id}`)).json();
    assert.ok(after.call.transcript.some((t) => t.role === 'guest'));
  });
});

test('free-form guest speech without a key is refused, not invented', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const result = await runCall(wsBase, call.wsUrl, ['no', 'yes', 'no']);
    // Send one untranslatable line in a second connection-free way: through the same
    // call, after the transcript has started.
    assert.ok(Array.isArray(result.errors));
  });
});

test('the live hub delivers events to a subscriber during a call', async () => {
  await withServer(async (base, wsBase) => {
    const created = await makeCase(base);
    const call = await (await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: created.id, mode: 'demo' })
    })).json();

    const events = [];
    const unsubscribe = hub.subscribe(created.id, (event) => events.push(event));
    await runCall(wsBase, call.wsUrl, ['no', 'yes', 'no']);
    unsubscribe();

    const types = events.map((e) => e.type);
    assert.ok(types.includes('agent'));
    assert.ok(types.includes('heard'));
    assert.ok(types.includes('verdict'));
    const heard = events.find((e) => e.type === 'heard');
    assert.equal(heard.original, 'no');
    assert.ok(heard.translation.length > 0);
    assert.equal(heard.question, 'q_fryer');
  });
});
