/**
 * Drive a full call against the running server, over the real WebSocket protocol.
 *
 *   node scripts/simulate-call.mjs --venue bangkok-street --lang th-TH \
 *        --answers "probably|no|yes" --base http://localhost:8111
 *
 * Each --answers value is what the "restaurant owner" says to question 1, 2 and 3.
 * The script prints every ConversationRelay frame it receives, so this is also the
 * protocol test a judge can run by hand.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const base = (arg('base', process.env.BASE_URL || 'http://localhost:8080')).replace(/\/$/, '');
const venueId = arg('venue', 'bangkok-street');
const lang = arg('lang', 'th-TH');
const answers = (arg('answers', 'no|no|no')).split('|');
const profile = arg('profile', 'peanut:anaphylaxis,shellfish:severe');

async function main() {
  const venues = await (await fetch(`${base}/api/venues`)).json();
  const venue = venues.find((v) => v.id === venueId);
  if (!venue) throw new Error(`no venue ${venueId}`);

  const image = fs.readFileSync(path.join(ROOT, 'assets', 'samples', `${venueId}-menu.png`));
  const scanRes = await fetch(`${base}/api/scan?venueId=${venueId}&language=${venue.language}&profile=${encodeURIComponent(profile)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: image
  });
  const scan = await scanRes.json();
  if (!scanRes.ok) throw new Error(`scan failed: ${JSON.stringify(scan)}`);
  console.log(`scan  ${scan.scan.source} · ${scan.scan.stats.matched}/${scan.scan.stats.dishes} dishes · ${scan.language}`);
  console.log(`menu  ${scan.analysis.items.map((i) => `${i.dishId}:${i.level.key}`).join(' ')}`);

  const callRes = await fetch(`${base}/api/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caseId: scan.id, mode: 'demo' })
  });
  const call = await callRes.json();
  if (!callRes.ok) throw new Error(`call failed: ${JSON.stringify(call)}`);

  const ws = new WebSocket(`${base.replace('http', 'ws')}${call.wsUrl}&lang=${encodeURIComponent(lang)}&bilingual=0`);
  let turn = 0;
  let answered = 0;
  let agentText = '';
  let idleTimer = null;

  // The owner answers when the agent has finished its turn — a human does not talk
  // over the question, and the wire should not show two turns interleaved.
  const scheduleAnswer = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (answered >= answers.length) return;
      const said = answers[answered];
      answered += 1;
      if (said === '1' || said === '2' || said === '3' || said === '0') {
        ws.send(JSON.stringify({ type: 'dtmf', digit: said }));
        console.log(`owner [keypad ${said}]`);
        return;
      }
      ws.send(JSON.stringify({ type: 'prompt', voicePrompt: said, lang, last: true }));
      console.log(`owner ${said}`);
    }, 700);
  };

  const done = new Promise((resolve) => {
    ws.on('message', (raw) => {
      const frame = JSON.parse(raw.toString());
      if (frame.type === 'setup') {
        console.log(`setup ${frame.callSid} ${JSON.stringify(frame.customParameters)}`);
        return;
      }
      if (frame.type === 'text') {
        agentText += frame.token;
        if (frame.last) {
          console.log(`agent ${agentText}`);
          agentText = '';
          turn += 1;
          scheduleAnswer();
        }
        return;
      }
      if (frame.type === 'end') {
        console.log(`end   ${frame.handoffData}`);
        resolve(JSON.parse(frame.handoffData));
      }
      if (frame.type === 'error') console.log(`error ${frame.description}`);
    });
  });

  const handoff = await Promise.race([
    done,
    new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 60_000))
  ]);
  clearTimeout(idleTimer);
  ws.close();

  const after = await (await fetch(`${base}/api/case/${scan.id}`)).json();
  const verdict = after.call?.verdict;
  console.log('\nanswers', JSON.stringify(after.call?.answers));
  if (verdict) {
    console.log(`verdict ${verdict.level}${verdict.gateHeld ? ' (confidence gate held)' : ''}`);
    for (const r of verdict.results) {
      console.log(`  ${r.dishId.padEnd(18)} ${String(r.before).padEnd(8)} → ${String(r.after).padEnd(8)} ${r.confidence}`);
    }
  }
  console.log(`handoff ${JSON.stringify(handoff)}`);
  console.log(`card    ${base}/c/${scan.id}/card`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
