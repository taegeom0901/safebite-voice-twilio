# SafeBite Voice — 3-minute demo script

Rules for this video: under three minutes, the first 10–15 seconds are a **live conversation**, the
screen shows the product working (not slides), and every claim matches what is on screen.
Record at 1440×900 or larger; keep the wire log visible at least once.

---

### 0:00 – 0:22 · Open on the live call, then the one-sentence difference

**Screen:** the dashboard, call panel already open, agent's first line visible in the transcript.
Play the recording of the live call starting here.

**Agent (Thai, then English in judge mode):**
> "สวัสดีค่ะ … ลูกค้าแพ้ถั่วลิสงอย่างรุนแรง … ข้อแรกค่ะ ใช้น้ำมันทอดร่วมกับอาหารที่มีถั่วลิสงหรือไม่คะ"
> *"Hello … the guest is severely allergic to peanuts … first: do you fry peanuts in the same oil?"*

**Owner (you, into the phone):**
> "น่าจะได้ค่ะ" — *"Probably fine."*

**Agent:**
> "ขอบคุณค่ะ ได้ยินว่า 'น่าจะ' … ขอให้ช่วยถามเชฟที่ครัวโดยตรงได้ไหมคะ"
> *"Thank you — I heard 'probably', so I will not treat it as confirmed. Could you check with the chef directly?"*

**Voice-over (the 10-second cut — start it as the hedge lands, under the call audio):**
> "Photograph the menu. A voice agent calls the kitchen in its own language and asks what the menu
> will not tell you — same oil? same board? Unlike menu-only scanner apps, SafeBite never treats
> 'probably fine' as safe: the Safety Confidence Gate sends it back to the chef before any card is
> printed. A maybe never becomes a yes."

---

### 0:22 – 0:45 · Where the question came from

**Screen:** scroll up to the photo panel; show the Bangkok menu photo, then the extracted text.

**Voice-over:** "It started as a photo of a street-stall menu. No API key here — this is Tesseract,
running locally with the Thai and Japanese data in the repo. Twelve dishes recognised; the line it
could not read is marked *unverified*, not assumed safe."

**Screen:** hover one dish — *Pad Thai · DANGER · peanut listed*, then expand
"3 unwritten ingredients".

**Voice-over:** "Peanut is printed. The shrimp paste in the tamarind base is not, and neither is the
wok that fried the last order. The engine weighs all three: listed, hidden, shared equipment."

---

### 0:45 – 1:10 · Change the guest, watch the matrix move

**Screen:** click off peanut, add **sesame (moderate)** and **shellfish (severe)**. The dish cards
re-colour instantly; the matrix re-scores.

**Voice-over:** "Same menu, different guest. The verdict is recomputed, not re-fetched — and anything
unverified stays amber."

---

### 1:10 – 1:50 · The call, live, in the browser

**Screen:** press **Call and ask**; the stage opens with the waveform.

**Voice-over:** "This build is wired to the real Twilio number, +1 737-250-8034. The call test is
waiting on call credit, so today the button runs the actual ConversationRelay protocol in the
browser — the frame log at the bottom is the real JSON. With credit, this same button dials the
restaurant."

**Screen:** answer the three questions by typing (or mic): `no`, `yes`, `no`.
Point at the **Live interpretation** feed as each answer lands.

**Voice-over:** "Every answer comes back translated within the turn — original Thai, English and
Korean. The answers panel fills in: fryer separate, board separate, sauce free."

**Screen:** the verdict box appears: DANGER for the peanut dishes, with the note that peanut is
listed, so no amount of clean oil changes it.

---

### 1:50 – 2:20 · Join as the guest

**Screen:** press **Join as the guest**, then click the quick phrase *"셰프님께 직접 확인해 주세요"*.

**Voice-over:** "Now the traveller is on the line too. The agent speaks their sentence in Thai — the
kitchen hears a person, not a translation app. Free-form speech goes through an LLM when a key
exists; the six quick phrases work without one."

**Screen:** the feed shows `guest · ko → phrasebook`, then the Thai line spoken by the agent.

---

### 2:20 – 2:45 · The card

**Screen:** the chef card panel; press **Print / share**, show the rendered card in Japanese or Thai.
Point at the ticks: ✓ separate oil, ✕ shared board, **?** unconfirmed sauce.

**Voice-over:** "What the kitchen confirmed is stamped onto the card, in the kitchen's language, with
the local emergency number. Green tick, red cross, and a question mark for anything still unproven.
PNG, PDF, or a printable page."

---

### 2:45 – 2:58 · Close on the engineering

**Screen:** the wire log, then the test run: `npm test` → `136 passing`.

**Voice-over:** "ConversationRelay setup, prompts, interrupts, DTMF, streaming tokens, `end` with
handoff data — all validated on the way in and out, and 136 tests behind it. Photograph the menu,
ask the kitchen, leave with evidence."

**End card:** repository URL, demo URL, phone number.

---

## Shot list / prep

| Need | How |
| --- | --- |
| Live call footage | Call the Twilio number from a phone, put it on speaker next to the mic, screen-record the dashboard. If credentials are unavailable, record the in-browser call and say so in the voice-over. |
| Menu photo | The four bundled photos in `assets/samples/`, or a real photo of any menu. |
| Clear audio | Headphones off, phone on speaker, one metre from the laptop mic. |
| Timing | Keep the hedge moment in the first 15 seconds. Do not cut the agent's reply. |
| No music | Avoid third-party tracks (hackathon rule). Voice and call audio only. |

## Lines worth saying exactly

* "A maybe never becomes a yes."
* "Listed, hidden, and shared equipment — the three ways an allergen reaches a plate."
* "Twelve dishes, one that OCR could not read, and it is amber, not green."
* "The card is the only artefact a traveller can hand across a counter."
