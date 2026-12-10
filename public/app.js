/**
 * SafeBite Voice — dashboard.
 *
 * The page opens on a menu that has already been read: photo, extracted text,
 * every dish scored, and the call panel waiting. From there the two things that
 * matter are one tap each — change the allergy profile, or call the kitchen.
 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  config: null,
  venues: [],
  profile: [
    { key: 'peanut', severity: 'anaphylaxis' },
    { key: 'shellfish', severity: 'severe' }
  ],
  caseData: null,
  previewUrl: null,
  currentVenue: null,
  ws: null,
  call: { active: false, startedAt: 0, timer: null, poll: null, speaking: false, utterance: null, tokens: [] },
  speech: { recognition: null, listening: false },
  cardVersion: 0,
  live: { source: null, phrases: [], caseId: null },
  interpreter: { joined: false }
};

const ALLERGENS = [
  { key: 'peanut', label: 'Peanut', emoji: '🥜' },
  { key: 'tree_nut', label: 'Tree nut', emoji: '🌰' },
  { key: 'shellfish', label: 'Shellfish', emoji: '🦐' },
  { key: 'mollusk', label: 'Mollusk', emoji: '🦑' },
  { key: 'fish', label: 'Fish', emoji: '🐟' },
  { key: 'egg', label: 'Egg', emoji: '🥚' },
  { key: 'milk', label: 'Milk', emoji: '🥛' },
  { key: 'wheat', label: 'Wheat', emoji: '🌾' },
  { key: 'soy', label: 'Soy', emoji: '🫘' },
  { key: 'sesame', label: 'Sesame', emoji: '🫘' },
  { key: 'buckwheat', label: 'Buckwheat', emoji: '🌾' },
  { key: 'sulfite', label: 'Sulfites', emoji: '🍷' }
];

const SEVERITY_LABEL = {
  anaphylaxis: 'anaphylaxis',
  severe: 'severe',
  moderate: 'moderate',
  intolerance: 'intolerance'
};

const LANG_SHORT = { 'en-US': 'en', 'ja-JP': 'ja', 'es-ES': 'es', 'th-TH': 'th', 'ko-KR': 'ko' };

/* ── small helpers ─────────────────────────────────────────── */
function toast(message, ms = 3200) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => node.classList.remove('show'), ms);
}

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const body = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`);
    err.body = body;
    throw err;
  }
  return body;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (item) => item.priceText || (item.price != null ? String(item.price) : '');

/* ── boot ─────────────────────────────────────────────────── */
async function boot() {
  bindUI();
  try {
    const config = await api('/api/config');
    state.config = config;
    state.venues = config.venues || [];
    renderStatuses();
    renderSamples();
    renderProfileChips();
    $('#foot-config').textContent = `${config.mode === 'live' ? 'Twilio live' : 'demo transport'} · photo: ${config.vision.provider} · OCR: ${(config.ocr?.languages || []).join(', ') || 'none'}`;
    if (config.defaults?.profile) {
      state.profile = config.defaults.profile;
      renderProfileChips();
    }
    const first = state.venues.find((v) => v.id === config.defaults?.venueId) || state.venues[0];
    if (first) await loadSample(first, { quiet: true });
  } catch (err) {
    toast(`Could not reach the server: ${err.message}`);
  }
}

function renderStatuses() {
  const c = state.config;
  const items = [
    { label: 'Twilio', value: c.twilioConfigured ? 'live number' : 'demo transport', tone: c.twilioConfigured ? 'live' : 'warn' },
    { label: 'Photo reader', value: c.vision.provider === 'local-ocr' ? 'local OCR' : `${c.vision.provider} vision`, tone: c.vision.provider === 'local-ocr' ? 'warn' : 'live' },
    { label: 'Languages', value: `${(c.languages || []).length}`, tone: 'live' }
  ];
  $('#statuses').innerHTML = items.map((i) => `<span class="chip-status"><span class="dot ${i.tone}"></span>${esc(i.label)} <b>${esc(i.value)}</b></span>`).join('');
  $('#hero-mode').textContent = c.twilioConfigured ? 'live Twilio number' : 'demo mode — no dialling';
}

function renderSamples() {
  const grid = $('#sample-grid');
  grid.innerHTML = state.venues.map((v) => `
    <button class="sample" data-venue="${esc(v.id)}" type="button">
      <img src="/${esc(v.sample.image)}" alt="${esc(v.sample.label)}" loading="lazy" />
      <span>${esc(v.name.en)}<small>${esc(v.city)} · ${esc(v.language)}</small></span>
    </button>`).join('');
  $$('.sample', grid).forEach((btn) => {
    btn.addEventListener('click', () => {
      const venue = state.venues.find((v) => v.id === btn.dataset.venue);
      if (venue) loadSample(venue);
    });
  });
}

function renderProfileChips() {
  const box = $('#allergen-chips');
  box.innerHTML = ALLERGENS.map((a) => {
    const active = state.profile.find((p) => p.key === a.key);
    return `<button class="chip ${active ? 'on' : ''}" data-allergen="${a.key}" type="button" aria-pressed="${Boolean(active)}">
      <span aria-hidden="true">${a.emoji}</span>${esc(a.label)}
      ${active ? `<span class="sev">${esc(SEVERITY_LABEL[active.severity] || active.severity)}</span>` : ''}
    </button>`;
  }).join('');
  $$('.chip', box).forEach((chip) => chip.addEventListener('click', () => toggleAllergen(chip.dataset.allergen)));
}

async function toggleAllergen(key) {
  const existing = state.profile.find((p) => p.key === key);
  if (existing) state.profile = state.profile.filter((p) => p.key !== key);
  else state.profile.push({ key, severity: $('#severity-select').value || 'anaphylaxis' });
  renderProfileChips();
  await rescanProfile();
}

async function rescanProfile() {
  if (!state.caseData) return;
  try {
    const data = await api(`/api/case/${state.caseData.id}/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: state.profile })
    });
    state.caseData = data;
    renderCase(data);
    toast('Re-scored against your profile.');
  } catch (err) {
    toast(`Could not re-score: ${err.message}`);
  }
}

/* ── scanning ─────────────────────────────────────────────── */
async function loadSample(venue, { quiet = false } = {}) {
  try {
    const res = await fetch(`/${venue.sample.image}`);
    if (!res.ok) throw new Error(`sample image ${res.status}`);
    const blob = await res.blob();
    const file = new File([blob], `${venue.id}.png`, { type: blob.type || 'image/png' });
    state.currentVenue = venue;
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = URL.createObjectURL(blob);
    await scanFile(file, { venueId: venue.id, language: venue.language, quiet });
  } catch (err) {
    toast(`Could not load the sample menu: ${err.message}`);
  }
}

async function scanFile(file, { venueId = null, language = 'auto', quiet = false } = {}) {
  if (!file) return;
  if (file.size > 12 * 1024 * 1024) {
    toast('That photo is over 12 MB — try a smaller one.');
    return;
  }
  if (!state.previewUrl || !state.previewUrl.startsWith('blob:')) state.previewUrl = URL.createObjectURL(file);
  showScanStrip(file);
  const stages = [
    ['Reading the photo…', 'preparing image · deskew · contrast', 12],
    ['Running OCR…', `Tesseract pass · ${language}`, 34],
    ['Matching dishes…', 'menu knowledge base', 68],
    ['Scoring allergens…', 'listed · hidden · shared equipment', 88]
  ];
  let i = 0;
  const progress = $('#scan-progress');
  const stageEl = $('#scan-stage');
  const detailEl = $('#scan-detail');
  const tick = () => {
    if (i >= stages.length) return;
    const [stage, detail, pct] = stages[i];
    stageEl.textContent = stage;
    detailEl.textContent = detail;
    progress.style.width = `${pct}%`;
    i += 1;
  };
  tick();
  const timer = setInterval(tick, 900);

  const params = new URLSearchParams({ provider: 'auto', language });
  if (venueId) params.set('venueId', venueId);
  params.set('profile', JSON.stringify(state.profile));

  try {
    const data = await api(`/api/scan?${params.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file
    });
    clearInterval(timer);
    progress.style.width = '100%';
    stageEl.textContent = 'Scored.';
    detailEl.textContent = `${data.scan.stats.dishes} dishes · ${data.scan.stats.matched} recognised · ${data.scan.source}`;
    state.caseData = data;
    renderCase(data);
    setTimeout(() => { $('#scan-strip').hidden = true; }, 900);
    if (!quiet) toast(`Read ${data.scan.stats.dishes} dishes from the photo.`);
  } catch (err) {
    clearInterval(timer);
    $('#scan-strip').hidden = true;
    const detail = err.body?.scan?.text ? ` OCR read: “${String(err.body.scan.text).slice(0, 120)}…”` : '';
    toast(`${err.message}${detail}`, 6000);
  }
}

function showScanStrip(file) {
  const img = $('#scan-preview');
  img.src = state.previewUrl || URL.createObjectURL(file);
  $('#scan-strip').hidden = false;
  $('#scan-progress').style.width = '6%';
}

/* ── render the case ──────────────────────────────────────── */
function renderCase(data) {
  const venue = data.venue;
  const photo = $('#menu-photo');
  photo.src = state.previewUrl || (venue?.sample?.image ? `/${venue.sample.image}` : '');
  photo.alt = venue ? `${venue.name.en} menu` : 'Scanned menu';
  $('#menu-caption').textContent = venue
    ? `${venue.name.en} · ${venue.city}, ${venue.country} · speaks ${venue.language}`
    : 'Menu read from your photo';

  $('#ocr-text').textContent = data.scan?.text || '—';
  $('#ocr-stats').textContent = data.scan ? `${data.scan.stats.matched}/${data.scan.stats.dishes} recognised${data.scan.confidence ? ` · ${Math.round(data.scan.confidence)}% conf.` : ''}${data.scan.ms ? ` · ${(data.scan.ms / 1000).toFixed(1)}s` : ''}` : '';

  const sourceLabels = {
    'local-ocr': 'Local OCR · Tesseract',
    'openai-vision': 'OpenAI vision',
    'gemini-vision': 'Gemini vision',
    'pasted-text': 'Pasted text'
  };
  const sourcePill = $('#scan-source');
  sourcePill.textContent = sourceLabels[data.scan?.source] || data.scan?.source || 'unknown';
  sourcePill.className = `pill ${data.scan?.source === 'local-ocr' ? 'warn' : 'on'}`;

  const langs = new Set([data.scan?.language && `script: ${data.scan.language}`].filter(Boolean));
  if (state.config?.ocr?.languages) langs.add(`ocr: ${state.config.ocr.languages.join('+')}`);
  if (data.scan?.ocrPasses) langs.add(`passes: ${data.scan.ocrPasses.join(' → ')}`);
  $('#detected-langs').innerHTML = [...langs].map((l) => `<span>${esc(l)}</span>`).join('');

  subscribeLive(data.id);
  renderDishes(data.analysis);
  renderMatrix(data.analysis);
  $('#stat-matrix').textContent = data.analysis.items.length * (data.analysis.profile.length || 0);

  const langSelect = $('#call-language');
  if (data.language && [...langSelect.options].some((o) => o.value === data.language)) langSelect.value = data.language;

  $('#caller-name').textContent = venue ? venue.name.en : 'The restaurant';
  $('#caller-sub').textContent = `speaking ${data.language} · role-play the owner`;
  $('#card-print').href = `/c/${data.id}/card`;
  loadPhrases(data.language);
  $('#call-mode').textContent = state.config?.twilioConfigured ? 'live ready' : 'demo';
  refreshCard(data);
  $('#card-state').textContent = data.call?.verdict ? 'verified by call' : 'pre-call';
}

function verdictLabel(level, lang = 'en') {
  const table = {
    SAFE: { en: 'Safe · order it', ja: '安全', es: 'Seguro', th: 'ปลอดภัย', ko: '안전' },
    CAUTION: { en: 'Caution · ask', ja: '注意', es: 'Precaución', th: 'ระวัง', ko: '주의' },
    DANGER: { en: 'Danger · do not order', ja: '危険', es: 'Peligro', th: 'อันตราย', ko: '위험' }
  };
  return table[level]?.[lang] || table[level]?.en || level;
}

function renderDishes(analysis) {
  const html = analysis.items.map((item) => {
    const matches = (item.matches || []).slice(0, 3);
    const why = matches.map((m) => `
      <li><span class="src">${esc(m.source.replace(/_/g, ' '))}</span><span><b>${esc(m.allergenLabel)}</b> — ${esc(m.text || '')}</span></li>`).join('');
    const hidden = (item.hiddenIngredients || []).filter((h) => !matches.some((m) => m.text === h.text));
    const hiddenList = hidden.length
      ? `<details><summary>${hidden.length} unwritten ingredient${hidden.length > 1 ? 's' : ''} in this recipe</summary><ul class="dish-why">${hidden.map((h) => `<li><span class="src">hidden</span><span>${esc(h.text)} <span class="muted">(${Math.round((h.confidence || 0) * 100)}% of kitchens)</span></span></li>`).join('')}</ul></details>`
      : '';
    const others = item.alsoContains?.length ? `<div class="dish-foot">${item.alsoContains.slice(0, 4).map((a) => `<span class="mini">also: ${esc(a)}</span>`).join('')}</div>` : '';
    return `<article class="dish ${item.level.key}">
      <div class="dish-top">
        <span class="dish-name">${esc(item.names?.en || item.dishId)}</span>
        <span class="dish-local">${esc(item.names?.local && item.names.local !== item.names.en ? item.names.local : '')}</span>
        <span class="dish-price">${esc(money(item))}</span>
      </div>
      <div class="dish-verdict">${esc(verdictLabel(item.level.key))} · ${Math.round(item.score)}</div>
      ${why ? `<ul class="dish-why">${why}</ul>` : `<p class="note">Nothing on your list is printed here${item.unverified ? ' — but the recipe is unverified.' : '.'}</p>`}
      ${others}
      ${hiddenList}
    </article>`;
  }).join('');
  $('#dish-list').innerHTML = html || '<p class="muted">No dishes recognised yet.</p>';
}

function renderMatrix(analysis) {
  const keys = analysis.profile.map((p) => p.key);
  const labels = keys.map((k) => ALLERGENS.find((a) => a.key === k)?.label || k);
  const head = `<thead><tr><th>Dish</th>${labels.map((l) => `<th>${esc(l)}</th>`).join('')}</tr></thead>`;
  const rows = analysis.matrix.map((row) => {
    const item = analysis.items.find((i) => i.dishId === row.dishId);
    return `<tr><td>${esc(item?.names?.en || row.dishId)}</td>${row.cells.map((c) => `<td><span class="cell ${c.level}">${c.threat ? Math.round(c.threat * 100) : '—'}</span></td>`).join('')}</tr>`;
  }).join('');
  $('#matrix').innerHTML = `${head}<tbody>${rows}</tbody>`;
}

/* ── the call ─────────────────────────────────────────────── */
function bindUI() {
  $$('.tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.tab').forEach((t) => { t.classList.toggle('active', t === tab); t.setAttribute('aria-selected', String(t === tab)); });
    $$('.capture-body').forEach((panel) => panel.classList.toggle('hidden', panel.dataset.panel !== tab.dataset.tab));
  }));

  const input = $('#file-input');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) {
      state.previewUrl = null;
      scanFile(file, { language: 'auto' });
    }
  });

  const dz = $('#dropzone');
  ['dragenter', 'dragover'].forEach((evt) => dz.addEventListener(evt, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((evt) => dz.addEventListener(evt, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', (e) => {
    const file = [...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) {
      state.previewUrl = null;
      scanFile(file, { language: 'auto' });
    } else toast('Drop an image file (JPG, PNG or HEIC).');
  });

  $('#analyze-text').addEventListener('click', async () => {
    const text = $('#menu-text').value.trim();
    if (!text) return toast('Paste a menu first.');
    try {
      const data = await api('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, profile: state.profile })
      });
      state.caseData = data;
      state.previewUrl = null;
      renderCase(data);
      toast('Menu parsed.');
    } catch (err) {
      toast(err.message);
    }
  });

  $('#severity-select').addEventListener('change', () => {
    // Newly added allergens take this severity (see toggleAllergen).
  });

  $('#start-call').addEventListener('click', startCall);
  $('#say-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('#say-input').value.trim();
    if (!value) return;
    sendPrompt(value);
    $('#say-input').value = '';
  });
  $('#mic').addEventListener('click', toggleMic);
  $$('.dtmf button').forEach((btn) => btn.addEventListener('click', () => sendDtmf(btn.dataset.dtmf)));

  $('#join-interpreter').addEventListener('click', joinInterpreter);
  $('#guest-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('#guest-input').value.trim();
    if (!value) return;
    sendGuest(value);
    $('#guest-input').value = '';
  });
  $('#call-language').addEventListener('change', () => {
    if (state.caseData) loadPhrases($('#call-language').value);
  });
}

async function startCall() {
  if (!state.caseData) return toast('Scan a menu first.');
  if (state.call.active) return endCall('restarted');
  const lang = $('#call-language').value || state.caseData.language;
  if (state.caseData.language !== lang) {
    state.caseData.language = lang;
  }
  const payload = {
    caseId: state.caseData.id,
    to: $('#call-to').value.trim(),
    mode: state.config?.twilioConfigured && $('#call-to').value.trim() ? 'live' : 'demo'
  };
  if (payload.mode === 'live' && !confirm(`Place a real Twilio call to ${payload.to}? This spends Twilio credit.`)) return;

  $('#start-call').disabled = true;
  try {
    const res = await api('/api/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    $('#call-stage').hidden = false;
    resetCallStage();
    state.call.active = true;
    state.call.startedAt = Date.now();
    state.call.timer = setInterval(updateTimer, 1000);
    if (res.mode === 'live') {
      $('#call-mode').textContent = 'live call';
      addBubble('agent', `Dialling ${res.to} through Twilio… ${res.callSid}`);
      toast(`Twilio is calling ${res.to}. The agent speaks when they pick up.`, 6000);
      state.call.poll = setInterval(pollCall(res.callSid, state.caseData.id), 2000);
    } else {
      $('#call-mode').textContent = 'demo transport';
      $('#call-note').textContent = res.note || 'Conversation runs in this browser over the ConversationRelay protocol.';
      openSimSocket(res.wsUrl, lang);
    }
  } catch (err) {
    toast(`Call failed: ${err.message}`, 6000);
    $('#start-call').disabled = false;
  }
}

/** A new call starts with an empty stage — no leftovers from the last one. */
function resetCallStage() {
  $('#transcript').innerHTML = '';
  $('#transcript').dataset.mode = '';
  $('#wire-log').textContent = '';
  const feed = $('#live-feed');
  if (feed) feed.innerHTML = '';
  const state2 = $('#live-state');
  if (state2) state2.textContent = 'waiting for the first answer';
  const gate = $('#gate-badge');
  if (gate) gate.hidden = true;
  const verdict = $('#verdict-box');
  if (verdict) verdict.hidden = true;
  $$('.answer').forEach((node) => {
    node.className = 'answer';
    $('b', node).textContent = '—';
    const em = $('em', node);
    if (em) em.textContent = '';
  });
  const join = $('#join-interpreter');
  join.disabled = false;
  join.textContent = 'Join as the guest · interpreter';
  state.interpreter.joined = false;
  state.call.tokens = [];
  $('#call-timer').textContent = '00:00';
}

function pollCall(callSid, caseId) {
  return async () => {
    try {
      const call = await api(`/api/calls/${callSid}`);
      if (call.transcript?.length) renderTranscriptFromServer(call.transcript);
      renderAnswers(call.answers);
      if (['completed', 'failed', 'busy', 'no-answer', 'canceled'].includes(call.status)) {
        clearInterval(state.call.poll);
        await finishCall(caseId, call);
      }
    } catch { /* call may not be registered yet */ }
  };
}

function openSimSocket(wsUrl, lang) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${location.host}${wsUrl}${wsUrl.includes('?') ? '&' : '?'}lang=${encodeURIComponent(lang)}&bilingual=${$('#bilingual').checked ? 1 : 0}`;
  const ws = new WebSocket(url);
  state.ws = ws;
  state.call.lang = lang;

  ws.addEventListener('open', () => {
    $('#call-note').textContent = 'Connected over the ConversationRelay protocol. Answer as the owner — by voice, by typing, or with the keypad.';
  });
  ws.addEventListener('message', (event) => {
    let frame;
    try { frame = JSON.parse(event.data); } catch { return; }
    logFrame('in', frame);
    handleFrame(frame);
  });
  ws.addEventListener('close', () => {
    if (state.call.active) {
      addBubble('agent', '— connection closed —');
      finishCall(state.caseData.id, null);
    }
  });
  ws.addEventListener('error', () => toast('The call socket reported an error.'));
  state.call.poll = setInterval(async () => {
    if (!state.caseData) return;
    try {
      const data = await api(`/api/case/${state.caseData.id}`);
      renderAnswers(data.call?.answers);
    } catch { /* ignore */ }
  }, 1500);
}

function logFrame(direction, frame) {
  const pre = $('#wire-log');
  const line = document.createElement('div');
  line.className = direction;
  const label = direction === 'out' ? '→ to Twilio' : '← from Twilio';
  line.textContent = `${label}  ${JSON.stringify(frame)}`;
  pre.appendChild(line);
  pre.scrollTop = pre.scrollHeight;
}

function handleFrame(frame) {
  if (frame.type === 'setup') {
    addBubble('agent', `setup · ${frame.direction || 'outbound'} · ${frame.customParameters?.lang || state.call.lang}`);
    return;
  }
  if (frame.type === 'text') {
    // Stream tokens: show partial, speak when `last` arrives.
    state.call.tokens.push(frame.token);
    if (frame.lang && frame.lang !== state.call.lang) state.call.lang = frame.lang;
    if (frame.last) {
      const text = state.call.tokens.join(' ').replace(/\s+/g, ' ').trim();
      state.call.tokens = [];
      if (text) {
        addBubble('agent', text);
        speak(text, state.call.lang);
      }
    }
    return;
  }
  if (frame.type === 'language') {
    state.call.lang = frame.ttsLanguage || state.call.lang;
    return;
  }
  if (frame.type === 'end') {
    finishCall(state.caseData.id, null);
    return;
  }
  if (frame.type === 'error') {
    toast(`ConversationRelay error: ${frame.description}`);
  }
}

function addBubble(role, text) {
  const box = $('#transcript');
  const node = document.createElement('div');
  node.className = `bubble ${role}`;
  const who = role === 'agent' ? 'SafeBite agent' : role === 'guest' ? 'You (guest)' : 'Restaurant owner';
  node.innerHTML = `<span class="who">${who}</span>${esc(text)}`;
  box.appendChild(node);
  box.scrollTop = box.scrollHeight;
}

function renderTranscriptFromServer(transcript) {
  const box = $('#transcript');
  if (box.dataset.mode === 'server' && box.childElementCount === transcript.length) return;
  box.dataset.mode = 'server';
  box.innerHTML = transcript.map((t) => `<div class="bubble ${t.role === 'agent' ? 'agent' : 'owner'}"><span class="who">${t.role === 'agent' ? 'SafeBite agent' : 'Restaurant owner'}</span>${esc(t.text)}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}

function renderAnswers(answers, hedges = {}) {
  if (!answers) return;
  const map = { fryer: answers.fryer, board: answers.board, sauce: answers.sauce };
  $$('.answer').forEach((node) => {
    const kind = node.dataset.answer;
    const value = map[kind] || 'unknown';
    const b = $('b', node);
    const em = $('em', node);
    const hedged = value === 'hedged' || Boolean(hedges?.[`q_${kind}`]);
    const tone = hedged ? 'unk' : value === 'separate' || value === 'free' ? 'yes' : value === 'shared' || value === 'contains' ? 'no' : 'unk';
    node.className = `answer ${tone}`;
    b.textContent = hedged && value !== 'hedged' ? `${value} · hedged` : value;
    if (em) em.textContent = hedged ? 'guess — chef check requested' : '';
  });
}

/* ── live stream & interpreter ────────────────────────────── */
function subscribeLive(caseId) {
  if (!caseId || typeof EventSource === 'undefined') return;
  // Re-rendering the same case must not churn the stream (and log an aborted request).
  if (state.live.source && state.live.caseId === caseId) return;
  if (state.live.source) { try { state.live.source.close(); } catch { /* ignore */ } }
  const source = new EventSource(`/api/case/${caseId}/stream`);
  state.live.source = source;
  state.live.caseId = caseId;
  const handle = (event) => {
    let data;
    try { data = JSON.parse(event.data); } catch { return; }
    renderLiveEvent(data);
  };
  ['heard', 'guest', 'verdict', 'interpreter', 'guest-untranslated'].forEach((type) => source.addEventListener(type, handle));
  source.addEventListener('answers', (event) => {
    try {
      const data = JSON.parse(event.data);
      renderAnswers(data.answers, data.hedges);
    } catch { /* ignore */ }
  });
}

function liveRow(kind, timeLabel, meta, original, translation) {
  const row = document.createElement('div');
  row.className = `feed-row ${kind}`;
  row.innerHTML = `<span class="t">${esc(timeLabel)}</span>
    <span class="body">
      ${meta ? `<span class="meta">${esc(meta)}</span>` : ''}
      ${original ? `<span class="orig">${esc(original)}</span>` : ''}
      ${translation ? `<span class="tr">→ ${esc(translation)}</span>` : ''}
    </span>`;
  const feed = $('#live-feed');
  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
}

function clockLabel(iso) {
  const d = iso ? new Date(iso) : new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function renderLiveEvent(event) {
  const feedState = $('#live-state');
  if (event.type === 'heard') {
    const tag = LANG_SHORT[event.lang] || event.lang || '';
    liveRow(event.hedged ? 'hedged' : 'heard', clockLabel(event.at), `owner · ${tag}${event.answer ? ` · ${event.answer}` : ''}`, event.original, event.translation);
    feedState.textContent = event.hedged ? 'hedged answer — asking for the chef' : 'interpreted within the turn';
    $('#gate-badge').hidden = !event.hedged;
    if (event.hedged) toast('Hedged answer (“probably”) — the agent asks for the chef and the dish cannot become safe.', 5200);
    return;
  }
  if (event.type === 'guest') {
    liveRow('guest', clockLabel(event.at), `guest · ${LANG_SHORT[event.lang] || ''} → ${event.engine || 'translation'}`, event.original, event.translation);
    feedState.textContent = 'interpreter on — guest is in the call';
    return;
  }
  if (event.type === 'guest-untranslated') {
    liveRow('gate', clockLabel(event.at), 'guest · no translation', event.original, 'Free-form interpretation needs an API key — use a quick phrase.');
    return;
  }
  if (event.type === 'interpreter') {
    liveRow('gate', clockLabel(event.at), 'interpreter', event.mode === 'conference' ? `Conference ${event.conference}` : 'Guest joined the call', 'The agent now interprets between both sides.');
    state.interpreter.joined = true;
    $('#join-interpreter').textContent = 'Interpreter on · guest in the call';
    $('#join-interpreter').disabled = true;
    return;
  }
  if (event.type === 'verdict') {
    const level = event.verdict?.level || 'CAUTION';
    const changed = (event.verdict?.results || []).filter((r) => r.changed).map((r) => `${r.names?.en || r.dishId}: ${r.before} → ${r.after}`);
    liveRow('verdict', clockLabel(event.at), `verdict · ${level}`, '', changed.length ? changed.join(' · ') : 'no dish changed colour');
    feedState.textContent = `verdict ${level}`;
  }
}

async function loadPhrases(lang) {
  try {
    const data = await api(`/api/phrases?lang=${encodeURIComponent(lang || 'th-TH')}`);
    state.live.phrases = data.phrases || [];
    $('#phrase-row').innerHTML = state.live.phrases.map((p) => `<button type="button" data-phrase="${esc(p.id)}" title="${esc(p.translation)}">${esc(p.label.ko || p.label.en)}</button>`).join('');
    $$('#phrase-row button').forEach((btn) => btn.addEventListener('click', () => {
      const phrase = state.live.phrases.find((p) => p.id === btn.dataset.phrase);
      if (phrase) sendGuest(phrase.label.ko || phrase.label.en, phrase.id);
    }));
  } catch { /* the phrasebook is a convenience, not a requirement */ }
}

function joinInterpreter() {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    toast('Start the call first — the interpreter joins the same line.');
    return;
  }
  const frame = { type: 'prompt', voicePrompt: '', lang: 'ko-KR', speaker: 'guest', join: true };
  state.ws.send(JSON.stringify(frame));
  logFrame('out', frame);
  addBubble('guest', 'Guest joined the call — interpreter on.');
  $('#join-interpreter').textContent = 'Interpreter on · guest in the call';
  $('#join-interpreter').disabled = true;
}

function sendGuest(text, phraseId = null) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    toast('Join the call first, then the interpreter can speak for you.');
    return;
  }
  const frame = { type: 'prompt', voicePrompt: text, lang: 'ko-KR', speaker: 'guest' };
  if (phraseId) frame.phraseId = phraseId;
  state.ws.send(JSON.stringify(frame));
  logFrame('out', frame);
  addBubble('guest', text);
}

function sendPrompt(text) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    // Live Twilio calls: the phone carries the audio, not the browser.
    toast('This call is on the phone — answer there, not here.');
    return;
  }
  const frame = { type: 'prompt', voicePrompt: text, lang: state.call.lang || state.caseData?.language, last: true };
  state.ws.send(JSON.stringify(frame));
  logFrame('out', frame);
  addBubble('owner', text);
}

function sendDtmf(digit) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return toast('No live socket to send a digit to.');
  const frame = { type: 'dtmf', digit: String(digit) };
  state.ws.send(JSON.stringify(frame));
  logFrame('out', frame);
  addBubble('owner', `[keypad ${digit}]`);
}

/* ── speech ───────────────────────────────────────────────── */
function speak(text, lang) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang || 'en-US';
    utterance.rate = 1.02;
    const voice = pickVoice(lang);
    if (voice) utterance.voice = voice;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    state.call.utterance = utterance;
    window.speechSynthesis.speak(utterance);
  } catch { setSpeaking(false); }
}

function pickVoice(lang) {
  const voices = window.speechSynthesis.getVoices?.() || [];
  if (!voices.length) return null;
  const base = String(lang || 'en').slice(0, 2);
  return voices.find((v) => v.lang === lang) || voices.find((v) => v.lang?.startsWith(base)) || null;
}

function setSpeaking(on) {
  state.call.speaking = on;
  $('#wave').classList.toggle('on', on);
}

function toggleMic() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('#mic');
  if (!Recognition) {
    btn.classList.add('unsupported');
    toast('This browser has no speech recognition — type what the owner says instead.');
    $('#say-input').focus();
    return;
  }
  if (state.speech.listening) {
    state.speech.recognition?.stop();
    return;
  }
  if (state.call.speaking) {
    // Barge-in, exactly as a caller would.
    window.speechSynthesis.cancel();
    setSpeaking(false);
    const frame = { type: 'interrupt', utteranceUntilInterrupt: 'browser barge-in' };
    if (state.ws?.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(frame));
      logFrame('out', frame);
    }
  }
  const recognition = new Recognition();
  recognition.lang = state.call.lang || 'th-TH';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onstart = () => {
    state.speech.listening = true;
    btn.classList.add('listening');
  };
  recognition.onresult = (event) => {
    const text = event.results?.[0]?.[0]?.transcript;
    if (text) sendPrompt(text);
  };
  recognition.onerror = (event) => {
    if (event.error === 'not-allowed') toast('Microphone permission was blocked — type the answer instead.');
    else if (event.error !== 'no-speech') toast(`Speech recognition: ${event.error}`);
  };
  recognition.onend = () => {
    state.speech.listening = false;
    btn.classList.remove('listening');
  };
  state.speech.recognition = recognition;
  try { recognition.start(); } catch { /* already started */ }
}

/* ── end of call ──────────────────────────────────────────── */
function updateTimer() {
  const s = Math.floor((Date.now() - state.call.startedAt) / 1000);
  $('#call-timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function endCall() {
  if (state.ws?.readyState === WebSocket.OPEN) state.ws.close();
  state.ws = null;
  state.call.active = false;
  clearInterval(state.call.timer);
  clearInterval(state.call.poll);
  window.speechSynthesis?.cancel();
  setSpeaking(false);
  $('#start-call').disabled = false;
  $('#call-mode').classList.remove('on');
  $('#call-mode').classList.add('warn');
}

async function finishCall(caseId, call) {
  if (state.ws?.readyState === WebSocket.OPEN) state.ws.close();
  state.ws = null;
  state.call.active = false;
  clearInterval(state.call.timer);
  clearInterval(state.call.poll);
  $('#start-call').disabled = false;
  await new Promise((r) => setTimeout(r, 400));
  try {
    const data = await api(`/api/case/${caseId}`);
    state.caseData = data;
    renderAnswers(data.call?.answers, data.call?.verdict?.hedges);
    renderVerdict(data);
    renderCase(data);
    const verdict = data.call?.verdict;
    if (verdict) {
      toast(`Verdict: ${verdict.level} — the dish colours on the left were updated.`, 5000);
      speak(`Verdict: ${verdict.level}.`, 'en-US');
    }
  } catch (err) {
    if (call?.verdict) renderVerdict({ call });
  }
}

function renderVerdict(data) {
  const verdict = data.call?.verdict;
  const box = $('#verdict-box');
  if (!verdict) { box.hidden = true; return; }
  box.hidden = false;
  box.className = `verdict-box ${verdict.level}`;
  const results = verdict.results || [];
  const changed = results.filter((r) => r.changed);
  box.innerHTML = `
    <h3>Verdict · ${esc(verdict.level)}${verdict.gateHeld ? ' · confidence gate held' : ''}</h3>
    <div class="muted">${esc(verdict.answers ? `fryer: ${verdict.answers.fryer} · board: ${verdict.answers.board} · sauce: ${verdict.answers.sauce}` : '')}</div>
    ${(verdict.chefChecks || []).length ? `<div class="muted">Chef check requested for: ${esc(verdict.chefChecks.join(', '))}</div>` : ''}
    <ul>
      ${changed.length ? changed.map((r) => `<li>${esc(r.names?.en || r.dishId)}: <b>${esc(r.before)} → ${esc(r.after)}</b></li>`).join('') : '<li>No dish changed colour — the answers matched the menu reading.</li>'}
      ${(verdict.gate || []).filter((g) => g.confidence !== 'verified').map((g) => `<li>${esc(g.dishId)}: <b>${esc(g.confidence)}</b> — ${esc((g.held || []).map((h) => `${h.question} ${h.reason}`).join(', ') || 'unverified')}</li>`).join('')}
      ${(verdict.results || []).flatMap((r) => (r.notes || []).map((n) => `<li>${esc(n.en || n)}</li>`)).slice(0, 4).join('')}
    </ul>`;
  $('#gate-badge').hidden = !verdict.gateHeld;
  const langSelect = $('#call-language');
  if (langSelect) state.caseData.language = data.language || state.caseData.language;
}

function refreshCard(data) {
  state.cardVersion += 1;
  const base = `/api/case/${data.id}/card`;
  $('#chef-card').src = `${base}.png?v=${state.cardVersion}`;
  $('#card-png').href = `${base}.png`;
  $('#card-pdf').href = `${base}.pdf`;
  $('#card-print').href = `/c/${data.id}/card`;
  $('#card-png').setAttribute('download', `safebite-${data.id}.png`);
  $('#card-pdf').setAttribute('download', `safebite-${data.id}.pdf`);
}

// Voices load asynchronously in Chrome; nudge the list once.
if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {};
}

boot();
