# 🍽️ SafeBite Voice

**Photograph the menu. A voice agent calls the kitchen in its own language and asks what the menu will not tell you — same oil? same board?**

**Unlike menu-only scanner apps, SafeBite never treats "probably fine" as safe — its Safety Confidence Gate triggers a live chef-check follow-up before issuing a call-verified Allergy Chef Card.**

**Live demo:** https://safebite-voice-twilio.onrender.com
**Call:** _Twilio number +1 737-250-8034 attached and configured. Live-call testing is waiting on Twilio credit (as of 2026-12-10); until it lands, the browser runs the same ConversationRelay session._

Twilio ConversationRelay · Track 1 (The Voice AI Agent) · MIT

| The menu-scanner category | SafeBite Voice |
| --- | --- |
| Translates the dish name | Scans the menu, then **phones the kitchen in its own language** |
| A static "may contain" warning | **Safety Confidence Gate**: "probably fine" stays amber, never green |
| A screen to point at | A **call-verified Allergy Chef Card** in Thai, Japanese, Spanish, Korean or English |

A traveller with a severe allergy stands in a Bangkok street stall with a menu in Thai, a phone,
and no way to ask whether the pad thai is fried in the same oil as the shrimp cakes. SafeBite reads
the menu photo, marks every dish — including the ingredients nobody prints — and then *telephones
the restaurant in Thai* to ask the three questions that actually change the answer: the oil, the
cutting board, the sauce base. The colour of each dish changes while the call is still going, and
the guest leaves with an allergy card in the kitchen's own language, stamped with what the kitchen
confirmed.

No API key is required to try any of it.

| The dashboard | The call |
| --- | --- |
| ![Dashboard](docs/screens/dashboard-top.png) | ![Call](docs/screens/call-verdict.png) |

| The confidence gate | The card |
| --- | --- |
| ![Hedge](docs/screens/confidence-gate.png) | ![Card](docs/screens/card-th-verified.png) |

---

## What happens in the first minute

1. The page opens on a menu that has already been read — a photographed Barcelona tapas board,
   every dish scored against peanut anaphylaxis and shellfish.
2. Change the allergy profile: the entire dish × allergen matrix re-scores live.
3. Press **Call and ask**. The agent greets the "owner" (you), states the allergy, and asks three
   questions. Answer as a real kitchen would — "probably fine" is the interesting one.
4. The dashboard streams each answer with its translation, in the same second. A hedge triggers a
   follow-up: *"Could I ask the chef directly?"* — and the dish cannot become green.
5. The chef card is re-rendered with ✓ / ✕ / **?** against each fact, in Thai, Japanese, Spanish,
   Korean or English, as PNG, PDF or a printable page.

---

## Architecture

```mermaid
flowchart LR
  subgraph Guest
    P[📷 Menu photo<br/>camera or upload]
    D[🖥 Dashboard<br/>risk matrix · live stream]
    C[🪪 Chef card<br/>PNG · PDF · print]
  end

  subgraph Server["Node 22 · Express + ws"]
    OCR[Local OCR<br/>Tesseract eng+jpn+kor+tha]
    VIS[Vision model<br/>OpenAI / Gemini, if key]
    PARSE[Menu parser<br/>dish matching · price · language]
    ENG[Allergy engine<br/>listed · hidden · shared equipment]
    FSM[Conversation agent<br/>3 questions · confidence gate]
    TR[Translator<br/>glossary + phrasebook / LLM]
    CARD[Card renderer<br/>SVG → PNG → PDF]
  end

  subgraph Twilio
    NUM[(Twilio number)]
    CR[ConversationRelay<br/>STT · TTS · turn taking]
    CONF[Conference room<br/>warm transfer]
  end

  P -->|raw image| OCR
  P -->|raw image| VIS
  OCR --> PARSE
  VIS --> PARSE
  PARSE --> ENG --> D
  NUM -->|POST /twiml/inbound| CR
  CR <-->|WSS /ws/conversation<br/>setup · prompt · interrupt · dtmf| FSM
  FSM -->|POST /api/call| CR
  CR -->|TTS in 日本語/ไทย/Español| NUM
  FSM --> TR --> D
  FSM -->|confirmed facts| ENG
  ENG --> CARD --> C
  FSM -.->|warm transfer| CONF
```

### The three ways an allergen reaches a guest

| Source | Weight | Example |
| --- | --- | --- |
| **Listed** — printed or in the recipe | 1.0 | `peanut` in *Pad Thai* |
| **Hidden** — in the recipe, not on the menu | 0.35 – 0.95 | shrimp paste (`kapi`) in a tamarind base; egg in a house aioli; soy in a karaage marinade |
| **Shared equipment** — the kitchen's oil, board, wok, pot | 0.5 | one fryer for karaage, tempura and spring rolls |

Each threat is multiplied by the guest's severity (anaphylaxis 1.0 · severe 0.85 · moderate 0.55 ·
intolerance 0.3). ≥ 0.60 is **DANGER**, ≥ 0.25 is **CAUTION**, below that **SAFE** — and a dish whose
recipe we do not know is never SAFE, however the arithmetic lands.

### The Safety Confidence Gate

The most dangerous sentence in a restaurant is *"probably fine"*. So a hedged answer
(`probably`, `maybe`, `not sure`, `大丈夫だと思います`, `น่าจะ`, `아마도`, `creo que`) is classified as
a hedge, not as a yes:

* the answer is recorded as `hedged`, never as a confirmation;
* the agent asks **"Would it be possible to check with the chef directly?"** in the kitchen's language;
* after the call, a dish only reaches **SAFE** when every risk vector relevant to it was answered
  *and* the answer was a confirmation. A hedge, a shrug, or a question we never got to keeps it at
  **CAUTION**, with the reason written onto the card and the verdict.

### Tools, not improvisation

The agent's actions are named tools with JSON schemas (`src/tools.js`): `lookup_dish_risk`,
`record_answer`, `request_chef_check`, `translate_line`, `build_chef_card`. The state machine calls
them, so the transcript records *what the agent did* alongside what it said — and a deployment that
wants an LLM orchestrator can hand it the same schemas through `functionSchemas()` without any of the
safety behaviour changing hands.

### Live interpretation and the third party

While the call runs, the dashboard receives Server-Sent Events from `/api/case/:id/stream`: each
utterance the kitchen says, its translation into English and Korean, the answer it produced, and
every colour change. Translation of an *answer* is question-aware — `油は別です` becomes
*"No — a separate frying oil"* because the agent knows which question it asked.

Anyone can press **Join as the guest**: the guest becomes a third party on the same line, the agent
speaks for them in the kitchen's language, and the dashboard shows both the original and what the
kitchen heard. Six pre-translated quick phrases work with no API key (ask for the chef, separate
pan, wash the tools, skip the dish, thank you, call an ambulance); free-form speech is translated by
an LLM when a key exists and refused honestly when it does not.

On a live Twilio call the same button performs a warm transfer: `/api/call/:callSid/interpreter`
redirects the restaurant leg into a Twilio **Conference** and dials the guest into the same room, so
the two humans can talk with the agent's interpretation already done.

---

## The Twilio implementation

### TwiML

`POST /twiml/inbound` — someone dials the number (a judge, or a guest):

```xml
<Response>
  <Connect action="https://…/twiml/action">
    <ConversationRelay url="wss://…/ws/conversation?caseId=case_x&lang=th-TH&role=judge"
                       language="th-TH" welcomeGreeting="SafeBite Voice…"
                       ttsProvider="ElevenLabs" transcriptionProvider="Deepgram"
                       dtmfDetection="true" interruptByDtmf="true">
      <Parameter name="caseId" value="case_x" />
      <Parameter name="role" value="judge" />
    </ConversationRelay>
  </Connect>
</Response>
```

`POST /twiml/outbound` is the same with the restaurant as the audience and no bilingual repetition.

### WebSocket frames

In (from Twilio): `setup`, `prompt`, `interrupt`, `dtmf`, `error`.
Out (to Twilio): `text` (streamed tokens, `last` on the final one), `language` (switch TTS/STT
mid-call), `sendDigits`, `play`, `end` (with `handoffData`).

Every outgoing frame is validated before it is sent — unknown fields, wrong types and malformed
`sendDigits` throw instead of earning a 64107 — and every incoming frame is validated before it is
trusted. The same classes serve Twilio and the in-browser simulator, so the demo shows the real
protocol, not a lookalike; the wire log in the UI is the actual JSON.

The call handles: barge-in (`interrupt` cancels the rest of the utterance), DTMF answers
(1 yes / 2 no / 3 cannot guarantee / 0 repeat / 9 hang up), two-strike re-prompts, refusal, a caller
who asks who is calling, and serialised utterances so two turns can never talk over each other.

### Security

`X-Twilio-Signature` is verified with HMAC-SHA1 over the URL and sorted POST parameters when
`ENFORCE_TWILIO_SIGNATURE=1`. Outbound calls use the REST API with basic auth; no secrets are logged,
and the app says loudly when credentials are missing instead of pretending it dialled.

---

## Run it

```bash
npm ci
npm start            # http://localhost:8080
npm test             # 136 tests, no network, no keys
```

The first run of a photo takes a few seconds: Tesseract loads the Japanese, Korean and Thai
traineddata out of `assets/ocr`.

### Make it dial a real phone

1. Buy a voice-capable number in the Twilio console. ConversationRelay needs an account that has
   accepted the Predictive/Generative AI addendum (trial accounts cannot use it; a promo code from
   the hackathon upgrades the account).
2. Point the number's **A call comes in** webhook at `https://YOUR_HOST/twiml/inbound` (POST).
3. Set the environment:

```bash
PUBLIC_URL=https://YOUR_HOST          # https → wss automatically
TWILIO_ACCOUNT_SID=AC…
TWILIO_AUTH_TOKEN=…
TWILIO_PHONE_NUMBER=+1…
ENFORCE_TWILIO_SIGNATURE=1
```

4. For a local demo, `ngrok http 8080` and use the https URL as `PUBLIC_URL`.

Then either **call the number** and play the restaurant owner, or enter a phone number in the call
panel and let the agent dial out.

### Environment

| Variable | What it changes |
| --- | --- |
| `PUBLIC_URL` | The https origin Twilio reaches; switches `http`→`wss` |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` | Enables real calls |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | Photo reading by a vision model; free-form guest translation |
| `ENFORCE_TWILIO_SIGNATURE=1` | Reject unsigned webhooks |
| `MAX_UPLOAD_MB` | Photo size limit (default 12) |

Without Twilio credentials the app runs in **demo mode**: the conversation is carried over the same
ConversationRelay JSON protocol by a local WebSocket, and the UI says so. Nothing is dialled.

---

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` · `/healthz` | liveness + counters (Render health check) |
| `POST` | `/api/scan?venueId=&language=&profile=` | photo body → OCR/vision → dishes → risk matrix |
| `POST` | `/api/analyze` | `{text, profile, venueId}` → same pipeline without a photo |
| `POST` | `/api/case/:id/profile` | change the allergy profile, re-score in place |
| `GET` | `/api/case/:id` | the case: scan, kitchen, analysis, call |
| `GET` | `/api/case/:id/stream` | SSE: heard · translation · answers · verdict |
| `POST` | `/api/call` | `{caseId, to?}` → live Twilio call or demo socket |
| `POST` | `/api/call/:callSid/interpreter` | warm transfer: conference + dial the guest in |
| `GET` | `/api/case/:id/card.{svg,png,pdf}` | the chef card |
| `GET` | `/c/:id/card` | printable / shareable card page |
| `POST` | `/twiml/inbound` · `/twiml/outbound` · `/twiml/conference` · `/twiml/action` | Twilio webhooks |
| `WSS` | `/ws/conversation` | ConversationRelay session |
| `WSS` | `/ws/sim` | the same session, driven by the browser |

---

## Tests

```bash
npm test        # 136 passing
```

| File | Covers |
| --- | --- |
| `allergens.test.js` | multilingual aliases, word boundaries, the Thai/Korean short-alias trap |
| `engine.test.js` | listed / hidden / shared threats, severity scaling, confidence gate, matrix |
| `parser.test.js` | prices in four currencies, OCR noise, unverified dishes, Thai tone marks |
| `conversation.test.js` | intent classification in five languages, hedges, polarity, DTMF, refusal, interpreter |
| `relay.test.js` | frame parsing, strict outgoing validation, chunking, interrupt, session lifecycle |
| `twiml-twilio.test.js` | TwiML shape, wss enforcement, signature HMAC, E.164, missing credentials |
| `translate.test.js` | question-aware translation, phrasebook, honest failure without a key |
| `card.test.js` | five-language cards, ✓/✕/? stamps, PNG magic, PDF structure |
| `api.test.js` | every endpoint, a real photo through OCR, SSE |
| `ws-call.test.js` | a whole call over the socket: hedge → chef → verdict, DTMF, guest join, event stream |
| `tools.test.js` | tool schemas, argument validation, the agent's recorded actions |

`scripts/simulate-call.mjs` runs a call from the terminal and prints every frame:

```bash
node scripts/simulate-call.mjs --venue bangkok-street --lang th-TH --answers "probably|no|yes|no"
```

---

## Deploy

```bash
docker build -t safebite-voice .
docker run -p 8080:8080 --env-file .env safebite-voice
```

`render.yaml` deploys the free plan (native Node 22, health check `/api/health`, no fonts to install);
`fly.toml` builds the `Dockerfile`, which installs Noto CJK + Thai fonts and carries the OCR
traineddata, so the rendered chef card keeps its Thai and Japanese glyphs. On the Render free plan
the card falls back to a system font — the verified/hedged facts on it are unchanged — and the
service sleeps after 15 idle minutes, so open the URL once before a judging session.

Measured on a 512 MB-equivalent run: 65 MB resident at start, ~260 MB peak while Tesseract reads a
menu, and the previous language worker is terminated before another script is loaded — scanning
Thai, Japanese, Spanish and Korean menus in a row stays inside the free instance instead of adding a
worker per language.

The live instance above runs exactly this blueprint (free plan, health check `/api/health`). It
sleeps after 15 idle minutes, so the first visit of a session takes ~30 s to wake — open it once
before a judging session.

---

## Design decisions

* **Two readers, one parser.** A vision model when a key exists, local Tesseract otherwise — both
  produce the same "one dish per line" text, so the risk matrix has exactly one code path.
* **A verdict is a claim about a body.** Anything unverified is amber, never green; a hedge can
  never be upgraded by arithmetic.
* **Translation that can be trusted for the wrong reason is not worth having.** Answers are
  translated through the question that produced them; free-form speech without a key is refused
  rather than guessed.
* **The demo must not lie.** Without credentials the UI says "nothing is dialled". The photo path
  says whether the text came from local OCR or a vision model, and how confident it was.
* **The card is the artefact.** A traveller cannot hand a phone call to a chef; they can hand over a
  card that says, in the chef's language, exactly what was confirmed and what was not.

## What is not true yet

* No live Twilio call had been placed as of 2026-12-10. The Twilio number (+1 737-250-8034) is
  attached and the server reports live mode; the call test waits on Twilio credit. The TwiML, frames,
  signatures, REST calls and conference redirect are implemented
  and tested against the documented behaviour, and the in-browser transport runs the same session
  code — but the first real call is still the first real call.
* Local OCR reads 11/12, 13/13, 12/12 and 9/10 dishes on the four bundled menus; a dim, angled or
  handwritten photo will do worse, which is why unknown dishes stay amber and the UI shows the raw
  OCR text next to the score.
* Free-form interpretation and vision reading need a key; the phrasebook and OCR do not.
* The AI cannot hear audio directly — ConversationRelay does the listening and speaking, which is
  exactly the division of labour the hackathon asks for.

## License

MIT — see [LICENSE](LICENSE).
