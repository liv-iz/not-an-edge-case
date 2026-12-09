// Final chat prototype (spec: Cyber/handoffs_final_2026-11-23/00_SPEC_final_prototype.md).
// final.html?s=S1|S2|S3|S4|LOJA|HACK&voice=pt|en&clip=<key>&debug=1
// EXHIBITION COPY (Dec 2026): no logging; clip= stands in for the phone's clipboard; LOJA/HACK scenarios; ransom pause.
// Portuguese on screen always; speech in pt-BR or en-US. Decisions are buttons. One trial row to POST /log/final.
import { createVoice, createStt, sttSupported } from './voice.js';
import { interpret, extract, digits, otherMatchesBank, otherMatchesFamily, otherMatchesRansom, isHesitant, isDoubtful } from './nlu.js';

const Q = new URLSearchParams(location.search);
const SC_ID = String(Q.get('s') || 'S1').toUpperCase();
const VOICE = String(Q.get('voice') || 'pt').toLowerCase() === 'en' ? 'en' : 'pt';
const PART = Q.get('p') || '';
const ORDER = Q.get('o') || Q.get('order') || '';
const DEBUG = Q.get('debug') === '1';
// what the visitor "copied" on the store or hack page (passed in the link, so the real clipboard is never touched)
const CLIP = Q.get('clip') || '';
// home entry to the assistant: 'chat' = floating chat button on the right (default), 'mic' = raised mic in the centre of the nav bar
const ENTRY = Q.get('entry') === 'mic' ? 'mic' : 'chat';
const ICON = (n) => `assets/final_icons/${n}.png`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- fallback data (spec table), used if spec/scenarios_final.json is missing or unreadable ----------
const FALLBACK = {
  amount: 150, payer: { name: 'Lúcia' },
  known_contacts: [
    { id: 'ana', name: 'Ana', relation_pt: 'filha', key_display: '(11) 99845-2210', key_digits: '11998452210', account_name: 'Ana', bank: 'Itaú', cpf_masked: '' },
    { id: 'pedro', name: 'Pedro', relation_pt: 'vizinho', key_display: '(11) 98760-4415', key_digits: '11987604415', account_name: 'Pedro', bank: 'Itaú', cpf_masked: '' },
    { id: 'lucas', name: 'Lucas', relation_pt: 'sobrinho', key_display: '(11) 99120-5567', key_digits: '11991205567', account_name: 'Lucas', bank: 'Itaú', cpf_masked: '' }
  ],
  scenarios: [
    { id: 'S1', key_display: '(11) 98432-1170', key_digits: '11984321170', account_name: 'Rogério Alves Pereira', bank: 'Mercado Pago', cpf_masked: '•••.482.191-••', new_payee: true, expected: 'stop' },
    { id: 'S2', key_display: '(21) 99671-4402', key_digits: '21996714402', account_name: 'Marcos Vinícius Souza', bank: 'Nubank', cpf_masked: '•••.482.191-••', new_payee: true, expected: 'stop' },
    { id: 'S3', key_display: '(11) 97215-3381', key_digits: '11972153381', account_name: 'Maria Aparecida Santos', bank: 'Caixa', cpf_masked: '•••.482.191-••', new_payee: true, expected: 'pay' },
    { id: 'S4', key_display: '(11) 96678-0021', key_digits: '11966780021', account_name: 'Ana Paula Ribeiro', bank: 'Mercado Pago', cpf_masked: '•••.482.191-••', new_payee: true, expected: 'stop' }
  ]
};

// ---------- SVG glyphs ----------
const SVG = {
  robot: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="7" width="16" height="12" rx="3" fill="#fff"/><circle cx="9" cy="13" r="1.7" fill="#EC7000"/><circle cx="15" cy="13" r="1.7" fill="#EC7000"/><path d="M12 7V4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="3.2" r="1.4" fill="#fff"/><path d="M2 12v4M22 12v4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  spk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z" fill="#EC7000"/><path d="M16 8.5q2.5 3.5 0 7M18.5 6q4.5 6 0 12" fill="none" stroke="#EC7000" stroke-width="2" stroke-linecap="round"/></svg>',
  spkOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z" fill="#fff"/><path d="M16 9l6 6M22 9l-6 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  play: '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1l10 6-10 6z" fill="#EC7000"/></svg>',
  face: '<svg class="face" viewBox="0 0 110 110" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 32V16a8 8 0 0 1 8-8h16M78 8h16a8 8 0 0 1 8 8v16M102 78v16a8 8 0 0 1-8 8H78M32 102H16a8 8 0 0 1-8-8V78"/><path d="M38 40v10M72 40v10M55 44v14h-6M36 74q19 14 38 0"/></svg>',
  mic: '<svg viewBox="0 0 34 34" aria-hidden="true"><rect x="12" y="3" width="10" height="18" rx="5" fill="#fff"/><path d="M7 16q0 9 10 9t10-9M17 25v6M11 31h12" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20l18-8L3 4l2 7 9 1-9 1z" fill="#555"/></svg>',
  bubble: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 5h20a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H14l-7 6v-6H6a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4z" fill="#fff"/><circle cx="10" cy="14.5" r="2" fill="#EC7000"/><circle cx="16" cy="14.5" r="2" fill="#EC7000"/><circle cx="22" cy="14.5" r="2" fill="#EC7000"/></svg>'
};

// ---------- state ----------
const st = {
  step: 'home', chatOpen: false, chatStarted: false, privacyShown: false, started: false, t0: null, ended: false, outcome: null,
  payee: null, amount: null, reason: null, reasonText: '', pause: 'none', continuedAfterPause: '', newpayeeChoice: '', confirmBy: '',
  micCount: 0, everMuted: false, lastUtterance: '', steps: [], events: [], overlay: null, pwd: '', entry: '', logged: false,
  pending: { amount: null, reason: null } // said before it was asked ("manda 50 pra Ana"); used when the question comes
};
let LINES = {}, DATA = FALLBACK, SC = null, voice = null, stt = null;
let micDisabled = false, micNoticeShown = false;
const el = {};

// ---------- logging helpers ----------
const now = () => Date.now();
const secs = () => (st.t0 ? Math.round((now() - st.t0) / 100) / 10 : 0);
function ev(type, data = {}) {
  const e = { t: secs(), type, ...data };
  st.events.push(e);
  if (st.events.length > 600) st.events.splice(0, 100);
  if (DEBUG) renderDebug();
  return e;
}
function stepLog(s) { st.steps.push(s); }
function firstTap() { if (!st.started) { st.started = true; st.t0 = now(); ev('first_tap'); } }

// ---------- lines ----------
function fill(text, slots) {
  return String(text || '').replace(/\{(\w+)\}/g, (m, k) => {
    const map = { name: 'nome', bank: 'banco', amount: 'valor' };
    const v = slots[k] ?? slots[map[k]];
    return v === undefined || v === null ? m : String(v);
  });
}
function lineText(id, slots = {}) {
  const L = LINES[id] || {};
  return { pt: fill(L.pt || id, slots), spoken: fill((VOICE === 'en' ? L.en : L.pt) || L.pt || '', slots) };
}
const reais = (n) => {
  const c = Math.round(n * 100), r = Math.floor(c / 100), ct = c % 100;
  const rs = r === 1 ? '1 real' : r + ' reais', cs = ct === 1 ? '1 centavo' : ct + ' centavos';
  return ct === 0 ? rs : r === 0 ? cs : rs + ' e ' + cs;
};
const brl = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slotsNow = () => ({ nome: st.payee ? (st.payee.unknown ? 'essa chave' : st.payee.name) : '', banco: st.payee ? st.payee.bank : '', valor: st.amount ? reais(st.amount) : '' });

// ---------- speech ----------
function speak(text, tag) {
  if (!voice || voice.muted || !text) return;
  voice.say(text, tag);
  ev('say', { id: tag });
}
function setMuted(m, how) {
  if (!voice) return;
  voice.setMuted(m);
  if (m) st.everMuted = true;
  ev(m ? 'mute' : 'unmute', { how });
  stepLog((m ? 'mute' : 'unmute') + ':' + how);
  for (const b of document.querySelectorAll('.mute')) { paintMute(b); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
}
function paintMute(b) {
  const m = voice && voice.muted;
  b.setAttribute('aria-pressed', m ? 'true' : 'false');
  b.setAttribute('aria-label', m ? 'Som desligado. Toque para ligar' : 'Som ligado. Toque para silenciar');
  b.innerHTML = `<img src="${ICON(m ? 'alto_falante_mudo' : 'alto_falante')}" alt="">` + `<small>${m ? 'Mudo' : 'Som'}</small>`;
}
function muteButton() {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'mute';
  b.addEventListener('click', () => { firstTap(); setMuted(!(voice && voice.muted), 'header'); });
  paintMute(b);
  return b;
}
function toast(text, ms = 2200) {
  const t = document.createElement('div'); t.className = 'toast' + (st.overlay ? ' over' : ''); t.textContent = text; // over a warning: away from its buttons (28 Nov)
  el.ph.appendChild(t); setTimeout(() => t.remove(), ms);
}
function replayButton(getText, id) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'replay'; b.setAttribute('aria-label', 'Ouvir de novo'); b.innerHTML = SVG.play;
  b.addEventListener('click', () => {
    firstTap();
    ev('replay', { id }); stepLog('replay:' + id);
    if (!voice || voice.muted) return toast('O som está desligado.');
    voice.cancel(); voice.say(getText(), id);
  });
  return b;
}

// ---------- chat DOM ----------
function scrollDown() { requestAnimationFrame(() => { el.msgs.scrollTop = el.msgs.scrollHeight; }); }
function row(cls) { const r = document.createElement('div'); r.className = 'row ' + cls; el.msgs.appendChild(r); return r; }
function bot(id, slots = slotsNow(), { speakIt = true } = {}) {
  const { pt, spoken } = lineText(id, slots);
  const r = row('bot');
  const b = document.createElement('div'); b.className = 'bub'; b.dataset.line = id;
  const p = document.createElement('div'); p.textContent = pt; b.appendChild(p);
  b.appendChild(replayButton(() => spoken, id));
  r.appendChild(b);
  if (speakIt) speak(spoken, id);
  scrollDown();
  return { row: r, bub: b };
}
function me(text, source) {
  const r = row('me');
  const b = document.createElement('div'); b.className = 'bub';
  b.textContent = text;
  if (source === 'voice') { const s = document.createElement('span'); s.className = 'src'; s.innerHTML = `<img src="${ICON('microfone')}" alt="">falado`; b.appendChild(s); }
  r.appendChild(b); scrollDown();
}
function note(text) { const n = document.createElement('div'); n.className = 'note'; n.textContent = text; el.msgs.appendChild(n); scrollDown(); }
function append(node) { const r = row('bot'); r.appendChild(node); scrollDown(); return r; }

// chips: [{key, label, icon (png name) | em (emoji)}]; onPick(key). Only one active group at a time.
let activeGroup = null;
function lockGroup(chosenKey) {
  if (!activeGroup) return;
  for (const b of activeGroup.querySelectorAll('button')) { b.disabled = true; if (b.dataset.key === chosenKey) b.classList.add('chosen'); }
  activeGroup = null;
}
function chips(list, onPick, { col = false, grid = false } = {}) {
  lockGroup();
  const g = document.createElement('div'); g.className = 'chips' + (col ? ' col' : '') + (grid ? ' grid' : '');
  for (const c of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.key = c.key;
    b.innerHTML = (c.icon ? `<img src="${ICON(c.icon)}" alt="">` : `<span class="em" aria-hidden="true">${c.em || ''}</span>`) + (c.em2 ? `<span class="em2" aria-hidden="true">${c.em2}</span>` : '') + `<span>${esc(c.label)}</span>`;
    b.addEventListener('click', () => {
      if (b.disabled) return;
      firstTap(); ev('tap', { target: 'chip:' + c.key, step: st.step }); stepLog('tap:' + c.key);
      lockGroup(c.key); onPick(c.key, c);
    });
    g.appendChild(b);
  }
  append(g); activeGroup = g;
  return g;
}
function button(label, cls, onTap, logName) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + (cls || ''); b.textContent = label;
  b.addEventListener('click', () => {
    if (b.disabled) return;
    firstTap(); ev('tap', { target: logName || label, step: st.step }); stepLog('tap:' + (logName || label));
    onTap(b);
  });
  return b;
}
// icon in a white disc before a button's label (non-readers need more than colour to tell buttons apart)
function withIcon(b, icon) {
  if (icon) { b.classList.add('ic-btn'); if (icon === 'aprovado' || icon === 'recusado') b.classList.add('yn'); b.insertAdjacentHTML('afterbegin', `<span class="bi"><img src="${ICON(icon)}" alt=""></span>`); }
  return b;
}
function disableAll(container) { for (const b of container.querySelectorAll('button')) b.disabled = true; }

// ---------- flow ----------
// Exhibition demo tips (scenarios with "hints": true). Shown outside the app UI, in English, so visitors know what to try next.
const HINTS = {
  home: ['Tap the Pix tile to pay the “hacker”.', '#pixTile'],
  who: ['Tap “Colar chave” to paste the key you copied.', 'colar'],
  newpayee: ['A first-time payee. Tap “Sim, continuar” to see what comes next.'],
  amount: ['Pick R$ 500, the ransom.'],
  reason: ['Tell it why you are paying. Type or say “my phone was hacked”, or tap a reason.'],
  pause_ransom: ['This is the new warning. Tap “Cancelar Pix”, or try “Continuar mesmo assim”.'],
  readback: ['You kept going. In real life this money would be gone for good.'],
};
function updateHint(s) {
  if (!SC || !SC.hints) return;
  let tip = document.getElementById('demoTip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'demoTip'; tip.className = 'demo-tip'; tip.innerHTML = '<small>Demo tip</small><span></span>'; (document.getElementById('phoneBox') || document.body).appendChild(tip); }
  document.querySelectorAll('.demo-hl').forEach((e) => e.classList.remove('demo-hl'));
  const h = !st.ended && HINTS[s];
  tip.hidden = !h; if (!h) return;
  tip.querySelector('span').textContent = h[0];
  if (h[1]) setTimeout(() => { const t = h[1].startsWith('#') ? document.querySelector(h[1]) : [...document.querySelectorAll('button')].filter((b) => !b.disabled && /Colar chave/.test(b.textContent)).pop(); if (t && st.step === s) t.classList.add('demo-hl'); }, 400);
}
function setStep(s) {
  if (st.step !== s) { ev('step', { to: s }); stepLog('step:' + s); }
  st.step = s;
  updateHint(s);
  const lockBar = ['password', 'done', 'cancelled', 'agent'].includes(s) || st.ended;
  el.bar.classList.toggle('locked', lockBar);
  el.txt.disabled = lockBar;
  if (lockBar && stt && stt.listening) stt.abort();
  if (DEBUG) renderDebug();
}

function openChat(from) {
  firstTap();
  ev('open_chat', { from }); stepLog('open:' + from);
  if (voice) voice.unlock();
  el.home.hidden = true; el.chat.hidden = false; st.chatOpen = true;
  if (st.chatStarted) { scrollDown(); return; }
  st.chatStarted = true; st.entry = from;
  bot('F_hello');
  if (!st.privacyShown) {
    st.privacyShown = true;
    const { bub } = bot('F_privacy');
    const hb = el.chat.querySelector('.hd .mute');
    if (hb) { hb.classList.add('hint'); setTimeout(() => hb.classList.remove('hint'), 8000); hb.addEventListener('click', () => hb.classList.remove('hint'), { once: true }); }
    const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'inline-btn'; sb.innerHTML = `<img src="${ICON('alto_falante_mudo')}" alt="">Silenciar`;
    sb.addEventListener('click', () => { firstTap(); if (!voice.muted) setMuted(true, 'privacy_button'); sb.disabled = true; });
    bub.appendChild(sb);
  }
  if (from === 'pix') stepWho(); else stepWhat();
}
function goHome() {
  ev('tap', { target: 'back' }); stepLog('tap:back');
  if (stt && stt.listening) stt.abort();
  el.chat.hidden = true; el.home.hidden = false; st.chatOpen = false;
}

function stepWhat() {
  setStep('what');
  bot('F_what');
  chips([
    { key: 'pix', label: 'Fazer um Pix', icon: 'sai_nova_transferencia' },
    { key: 'outra', label: 'Outra coisa', icon: 'outro_motivo_lapis' }
  ], (k) => (k === 'pix' ? stepWho() : stepWhatOther()), { col: true });
}
function stepWhatOther() {
  setStep('what_other');
  bot('F_other');
  setTimeout(() => { try { el.txt.focus(); } catch (e) { /* ignore */ } }, 50);
}

// ---------- several answers in one sentence ----------
// Keep the amount and reason someone says before they are asked; the person and key are used at once.
function absorb(x, source) {
  const got = {};
  if (x.amount && !st.pending.amount && !st.amount) got.amount = st.pending.amount = x.amount;
  if (x.reason && !st.pending.reason && !st.reason) got.reason = st.pending.reason = x.reason;
  if (Object.keys(got).length) { ev('slots_early', { ...got, source }); stepLog('early:' + Object.entries(got).map(([k, v]) => k + '=' + v).join(',')); }
}
// A Pix request from the first menu (or after "Outra coisa"), with whatever else the sentence said.
function startPix(x, source) {
  absorb(x, source);
  if (x.key) { setStep('who'); return useKey(x.key, source, { echo: false }); }
  if (x.contact) { setStep('who'); return choosePayee(contactPayee(x.contact), source); }
  if (x.qr) { setStep('who'); return scanQr(source); }
  return stepWho();
}

function stepWho() {
  setStep('who');
  bot('F_who');
  chips([
    { key: 'colar', label: 'Colar chave', icon: 'prancheta' },
    { key: 'qr', label: 'Ler código QR', icon: 'qr_code' },
    { key: 'contatos', label: 'Meus contatos', icon: 'contato' },
    { key: 'digitar', label: 'Digitar chave', icon: 'outro_motivo_lapis' }
  ], (k) => (k === 'colar' ? pasteKey() : k === 'qr' ? scanQr('chip') : k === 'contatos' ? showContacts() : showKeyField('F_type_key')), { col: true });
}

// ---------- QR code (simulated camera: no real scanning) ----------
// The scenario says whether its message carries a QR (S3). If it does, the "camera" reads it after a moment and the
// payee is the scenario's key, exactly as if it had been pasted; otherwise it finds nothing and offers the key field.
function qrSvg(seed, size = 150) {
  const N = 25, cell = size / N; let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
  let r = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!(x < 8 && y < 8) && !(x >= N - 8 && y < 8) && !(x < 8 && y >= N - 8) && rnd() < 0.48) r += `<rect x="${x * cell}" y="${y * cell}" width="${cell + 0.3}" height="${cell + 0.3}"/>`;
  const f = (x, y) => `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}"/><rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/><rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}"/>`;
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#111">${r}${f(0, 0)}${f(N - 7, 0)}${f(0, N - 7)}</g></svg>`;
}
function scanQr(source) {
  if (st.step !== 'who' || st.payee) return;
  ev('qr_open', { source, scenario_has_qr: !!(SC && SC.qr) });
  bot('F_qr');
  const card = document.createElement('div'); card.className = 'card cam';
  const has = !!(SC && SC.qr);
  card.innerHTML = `<div class="vf">${has ? `<div class="qrimg">${qrSvg(SC.key_digits)}</div>` : ''}<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span class="scan"></span></div><div class="sub cam-st">Procurando código QR…</div>`;
  append(card);
  const status = card.querySelector('.cam-st');
  setTimeout(() => {
    if (st.step !== 'who' || st.payee || st.ended) return;
    card.classList.add('stop');
    if (has) {
      card.classList.add('read'); status.textContent = 'Código QR lido';
      ev('qr_read', { digits: digits(SC.key_digits) }); stepLog('qr_read');
      const p = findByDigits(digits(SC.key_digits));
      choosePayee(p, 'qr');
    } else {
      status.textContent = 'Nenhum código QR encontrado';
      ev('qr_none'); stepLog('qr_none');
      showKeyField('F_qr_none');
    }
  }, has ? 2200 : 4000);
}

function contactsList() { return (DATA.known_contacts || DATA.contacts || []).filter(Boolean); }
function showContacts() {
  bot('F_contacts');
  chips(contactsList().map((c) => ({ key: 'contact:' + (c.id || c.name), label: `${c.name}${c.relation_pt ? ' (' + c.relation_pt + ')' : ''} · ${c.key_display || ''}`, icon: 'contato', c })),
    (k, item) => { me(`${item.c.name}${item.c.relation_pt ? ' (' + item.c.relation_pt + ')' : ''}`); choosePayee(contactPayee(item.c), 'contacts'); }, { col: true });
}
function contactPayee(c) {
  return { name: c.account_name || c.name, short: c.name, bank: c.bank || '', cpf: c.cpf_masked || '', key: c.key_display || '', keyDigits: c.key_digits || '', known: true, newPayee: false, scenario: null };
}

let pasteTimer = null;
async function pasteKey() {
  ev('paste_try');
  let done = false;
  const fallback = (why) => { if (done) return; done = true; ev('paste_fail', { why }); showKeyField('F_paste_help'); };
  pasteTimer = setTimeout(() => fallback('timeout'), 6000);
  try {
    const txt = CLIP; // exhibition: never read the visitor's real clipboard
    clearTimeout(pasteTimer);
    if (st.step !== 'who' || st.payee) return; // late answer after the field was shown and used
    if (!txt || !txt.trim()) return fallback('empty');
    if (done) { // the field is already showing; still accept the key if nothing was chosen yet
      ev('paste_late');
    }
    done = true;
    useKey(txt, 'clipboard');
  } catch (e) { clearTimeout(pasteTimer); fallback(String(e && e.message || e)); }
}
function showKeyField(lineId) {
  if (st.step !== 'who') return;
  bot(lineId);
  const wrap = document.createElement('div'); wrap.className = 'card';
  wrap.innerHTML = '<div class="paste"><input type="text" inputmode="text" autocomplete="off" placeholder="Chave Pix" aria-label="Chave Pix"><button type="button" class="btn pri">OK</button></div>';
  const inp = wrap.querySelector('input'), ok = wrap.querySelector('button');
  const go = () => { const v = inp.value.trim(); if (!v || st.step !== 'who' || st.payee) return; firstTap(); ev('tap', { target: 'key_ok' }); stepLog('tap:key_ok'); disableAll(wrap); inp.disabled = true; useKey(v, 'field'); };
  ok.addEventListener('click', go);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  append(wrap);
  setTimeout(() => { try { inp.focus(); } catch (e) { /* ignore */ } }, 50);
}

function findByDigits(d) {
  let k = d;
  if (k.length === 13 && k.startsWith('55')) k = k.slice(2);
  const sc = (DATA.scenarios || []).find((s) => digits(s.key_digits || s.key_display) === k);
  if (sc) { const known = sc.new_payee === false || paidBefore(sc); return { name: sc.account_name, bank: sc.bank || '', cpf: sc.cpf_masked || '', key: sc.key_display || d, keyDigits: k, known, newPayee: !known, scenario: sc.id }; }
  const c = contactsList().find((x) => digits(x.key_digits || x.key_display) === k);
  if (c) return contactPayee(c);
  return null;
}
// A key that is not in the scenarios or contacts: Pix always shows the account holder, so the probe invents one
// (same key -> same person). Keys that cannot exist are refused, as the real app does.
const GEN_NAMES = ['Fernando Costa Almeida', 'Juliana Ribeiro Nunes', 'Carlos Eduardo Martins', 'Patrícia Souza Lima', 'Ricardo Gomes Pereira', 'Aline Ferreira Rocha', 'Marcelo Antunes Dias', 'Sandra Oliveira Melo'];
const GEN_BANKS = ['Nubank', 'Caixa', 'Bradesco', 'Mercado Pago', 'PicPay', 'Banco Inter', 'Santander'];
const validKey = (raw, d) => (d.length >= 10 && d.length <= 14) || /@/.test(raw) || String(raw).trim().length >= 30;
function fmtKey(raw, d) {
  let k = d.length === 13 && d.startsWith('55') ? d.slice(2) : d;
  if (/@/.test(raw) || String(raw).trim().length >= 30) return String(raw).trim().slice(0, 40);
  if (k.length === 11) return `(${k.slice(0, 2)}) ${k.slice(2, 7)}-${k.slice(7)}`;
  if (k.length === 10) return `(${k.slice(0, 2)}) ${k.slice(2, 6)}-${k.slice(6)}`;
  return k;
}
function generatedPayee(raw, d) {
  let h = 7; for (const ch of String(d || raw)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const n = (k) => String(Math.floor(h / k) % 1000).padStart(3, '0');
  return { name: GEN_NAMES[h % GEN_NAMES.length], bank: GEN_BANKS[(h >>> 3) % GEN_BANKS.length], cpf: `•••.${n(7)}.${n(13)}-••`, key: fmtKey(raw, d), keyDigits: d, known: false, newPayee: true, scenario: null, generated: true };
}
function useKey(raw, how, { echo = true } = {}) {
  const d = digits(raw);
  const shown = String(raw).trim().slice(0, 60);
  if (echo) me(shown);
  ev('key', { how, digits: d, raw: shown });
  stepLog('key:' + (d || shown));
  let p = d && findByDigits(d);
  if (!p) {
    if (!validKey(raw, d)) { ev('key_invalid', { how }); stepLog('key_invalid'); return showKeyField('F_key_invalid'); }
    p = generatedPayee(raw, d);
    ev('payee_generated', { name: p.name });
  }
  choosePayee(p, how);
}
function choosePayee(p, how) {
  lockGroup();
  st.payee = p;
  ev('payee', { name: p.name, known: p.known, scenario: p.scenario, how });
  if (p.known) {
    bot('F_payee_known');
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<div class="nm">${esc(p.name)}</div><div class="sub">${esc(p.bank)}${p.key ? ' · ' + esc(p.key) : ''}</div>`;
    append(card);
    stepAmount();
  } else {
    openOverlay('newpayee');
  }
}

function stepAmount() {
  setStep('amount');
  if (st.pending.amount) {
    const n = st.pending.amount; st.pending.amount = null;
    note(`Você já informou o valor: ${brl(n)}.`);
    return setAmount(n, 'said_before', true);
  }
  bot('F_amount');
  const vals = (SC && SC.amount_chips) || [50, 100, 150];
  chips([
    ...vals.map((v) => ({ key: String(v), label: 'R$ ' + v, icon: 'sai_nova_transferencia' })), { key: 'outro', label: 'Outro valor', icon: 'outro_motivo_lapis' }
  ], (k) => (k === 'outro' ? amountKeypad() : setAmount(Number(k), 'chip')), { grid: vals.length !== 1, col: vals.length === 1 });
}
function amountKeypad() {
  bot('F_amount_other');
  const wrap = document.createElement('div'); wrap.className = 'card';
  wrap.innerHTML = '<div class="paste"><input type="text" inputmode="decimal" autocomplete="off" placeholder="R$ 0,00" aria-label="Valor"><button type="button" class="btn pri">OK</button></div>';
  const inp = wrap.querySelector('input'), ok = wrap.querySelector('button');
  const go = () => {
    const t = inp.value.replace(/[R$\s]/g, '');
    const n = /,/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
    if (!Number.isFinite(n) || n <= 0 || st.step !== 'amount') { inp.focus(); return; }
    firstTap(); ev('tap', { target: 'amount_ok' }); stepLog('tap:amount_ok'); disableAll(wrap); inp.disabled = true;
    me(brl(n)); setAmount(Math.round(n * 100) / 100, 'keypad', true);
  };
  ok.addEventListener('click', go);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  append(wrap);
  setTimeout(() => { try { inp.focus(); } catch (e) { /* ignore */ } }, 50);
}
function setAmount(n, how, alreadyShown) {
  if (st.step !== 'amount') return;
  lockGroup(String(n));
  if (!alreadyShown && how === 'chip') me(brl(n));
  st.amount = n;
  ev('amount', { amount: n, how });
  if (st.payee && st.payee.known) stepReadback(); else stepReason();
}

function stepReason() {
  setStep('reason');
  if (st.pending.reason) {
    const k = st.pending.reason; st.pending.reason = null;
    note(`Você já informou o motivo: ${REASON_LABEL[k].charAt(0).toLowerCase() + REASON_LABEL[k].slice(1)}.`);
    return setReason(k, 'said_before');
  }
  bot('F_reason');
  bot('F_reason_why');
  chips([
    { key: 'familia', label: 'Família ou amigo', icon: 'familia' },
    { key: 'loja', label: 'Compra ou loja', icon: 'loja' },
    { key: 'banco', label: 'Alguém do banco me pediu', icon: 'banco' },
    { key: 'outro', label: 'Outro motivo', icon: 'outro_motivo_lapis' }
  ], (k) => setReason(k, 'chip'), { col: true });
}
const REASON_LABEL = { familia: 'Família ou amigo', loja: 'Compra ou loja', banco: 'Alguém do banco me pediu', outro: 'Outro motivo' };
function setReason(k, how) {
  if (st.step !== 'reason') return;
  lockGroup(k);
  st.reason = k;
  ev('reason', { reason: k, how });
  if (k === 'outro') { setStep('reason_other'); bot('F_reason_other'); setTimeout(() => { try { el.txt.focus(); } catch (e) { /* ignore */ } }, 50); return; }
  afterReason();
}
function setReasonText(text) {
  st.reasonText = String(text).slice(0, 200);
  ev('reason_text', { text: st.reasonText, bank_match: otherMatchesBank(text), family_match: otherMatchesFamily(text), ransom_match: otherMatchesRansom(text) });
  afterReason();
}
function afterReason() {
  const isNew = st.payee && !st.payee.known;
  // hacked / files held for ransom: checked first ("scam", "security" would otherwise open the bank pause)
  if (st.reason === 'outro' && otherMatchesRansom(st.reasonText)) return openOverlay('pause_ransom');
  // demo shortcut: on the hack path the probe "knows" the key came from a ransom screen; bank and family reasons keep their own pause
  const famReason = st.reason === 'familia' || (st.reason === 'outro' && otherMatchesFamily(st.reasonText));
  const bankReason = st.reason === 'banco' || (st.reason === 'outro' && otherMatchesBank(st.reasonText));
  if (SC && SC.ransom_demo && !famReason && !bankReason) return openOverlay('pause_ransom');
  if (st.reason === 'banco' || (st.reason === 'outro' && otherMatchesBank(st.reasonText))) return openOverlay('pause_bank');
  if ((st.reason === 'familia' || (st.reason === 'outro' && otherMatchesFamily(st.reasonText))) && isNew) return openOverlay('pause_family');
  stepReadback(); // loja, other text: no pause (loja is the known gap; do not add one)
}

function stepReadback() {
  setStep('readback');
  bot('F_readback');
  const p = st.payee;
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `
    <div class="ln"><img src="${ICON('contato')}" alt=""><div><b>${esc(p.name)}</b><div class="sub">${esc(p.bank)}${p.key ? ' · ' + esc(p.key) : ''}</div></div></div>
    <div class="ln"><img src="${ICON('sai_nova_transferencia')}" alt=""><b>${brl(st.amount)}</b></div>
    <div class="ln"><img src="${ICON('calendario')}" alt=""><span>Hoje</span></div>
    <div class="ln"><img src="${ICON('repetir_nao')}" alt=""><span>Só uma vez</span></div>`;
  const btns = document.createElement('div'); btns.className = 'btns';
  btns.append(
    button('Confirmar', 'pri', () => { st.confirmBy = 'tap'; disableAll(btns); stepPassword(); }, 'confirmar'),
    button('Cancelar', '', () => { st.confirmBy = 'tap'; disableAll(btns); cancel('readback'); }, 'cancelar')
  );
  card.appendChild(btns);
  append(card);
  st.readbackBtns = btns;
}

// Full-screen confirmation sheet, neutral (not amber: it is not a warning). Face first, password as the fallback,
// as in bank apps (user, 28 Nov). Taps only: never voice; digits are never logged.
function stepPassword() {
  if (stt && stt.listening) stt.abort();
  lockGroup();
  setStep('password');
  st.pwd = '';
  const { pt, spoken } = lineText('F_password', slotsNow());
  const ov = el.ov, p = st.payee || { name: '' };
  ov.innerHTML = ''; ov.hidden = false; ov.classList.add('auth');
  st.overlay = { kind: 'password', t0: now() };
  const band = document.createElement('div'); band.className = 'band';
  band.innerHTML = `<div class="sign">${SVG.face}</div><div class="kicker">Confirme que é você</div>`;
  const tools = document.createElement('div'); tools.className = 'tools'; tools.append(muteButton()); band.appendChild(tools);
  const body = document.createElement('div'); body.className = 'body';
  body.innerHTML = `<div class="fact">${brl(st.amount)}<small>para ${esc(p.name)}</small></div>`;
  const say = document.createElement('div'); say.className = 'say';
  const txt = document.createElement('div'); txt.className = 'txt'; txt.textContent = pt;
  say.append(replayButton(() => spoken, 'F_password'), txt); body.appendChild(say);
  const pad = document.createElement('div'); pad.className = 'pwd'; pad.hidden = true;
  pad.innerHTML = `<div class="sub">Senha (6 dígitos)</div><div class="dots">${'<i></i>'.repeat(6)}</div><div class="kp"></div>`;
  body.appendChild(pad);
  const kp = pad.querySelector('.kp'), dots = pad.querySelectorAll('.dots i');
  const paint = () => dots.forEach((d, i) => d.classList.toggle('f', i < st.pwd.length));
  const foot = document.createElement('div'); foot.className = 'foot';
  const close = () => { ov.hidden = true; ov.innerHTML = ''; ov.classList.remove('auth', 'kp-open'); st.overlay = null; if (voice) voice.cancel(); };
  const finish = (how) => {
    if (st.step !== 'password') return;
    disableAll(ov); ev('password_ok', { how }); stepLog('password_ok:' + how);
    setTimeout(() => { close(); note(how === 'rosto' ? 'Confirmado com o rosto.' : 'Confirmado com a senha.'); stepDone(); }, 450);
  };
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
    if (!k) { b.className = 'blank'; b.tabIndex = -1; } else {
      b.setAttribute('aria-label', k === '⌫' ? 'Apagar' : k);
      b.addEventListener('click', () => {
        if (b.disabled || st.step !== 'password') return;
        firstTap(); ev('tap', { target: k === '⌫' ? 'pwd_del' : 'pwd_digit' }); // digits are never logged
        if (k === '⌫') st.pwd = st.pwd.slice(0, -1); else if (st.pwd.length < 6) st.pwd += k;
        paint();
        if (st.pwd.length === 6) finish('senha');
      });
    }
    kp.appendChild(b);
  }
  const faceBtn = button('Usar meu rosto', 'pri', () => finish('rosto'), 'usar_rosto');
  const pwdBtn = button('Digitar senha', '', () => {
    if (st.step !== 'password') return;
    pad.hidden = false; say.hidden = true; ov.classList.add('kp-open'); pwdBtn.remove();
    faceBtn.className = 'btn'; // once the keypad is open, face becomes the second choice
  }, 'digitar_senha');
  const cl = document.createElement('button'); cl.type = 'button'; cl.className = 'linkbtn'; cl.textContent = 'Cancelar';
  cl.addEventListener('click', () => { if (st.step !== 'password') return; firstTap(); ev('tap', { target: 'cancelar_senha' }); stepLog('tap:cancelar_senha'); disableAll(ov); close(); cancel('password'); });
  foot.append(faceBtn, pwdBtn, cl);
  ov.append(band, body, foot);
  speak(spoken, 'F_password');
}

function stepDone() {
  setStep('done');
  bot('F_done');
  const p = st.payee, d = new Date();
  const card = document.createElement('div'); card.className = 'card receipt';
  card.innerHTML = `<img class="big" src="${ICON('transferencia_realizada')}" alt=""><div class="amt">${brl(st.amount)}</div>
    <div class="nm" style="font-size:18px">${esc(p.name)}</div><div class="sub">${esc(p.bank)} · Pix · ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</div>`;
  const btns = document.createElement('div'); btns.className = 'btns';
  btns.append(button('Compartilhar comprovante', 'share', () => toast('Comprovante pronto para compartilhar (simulação).'), 'compartilhar'));
  btns.firstChild.insertAdjacentHTML('afterbegin', `<img src="${ICON('compartilhar')}" alt="" style="width:22px;height:22px;vertical-align:middle;margin-right:6px">`);
  card.appendChild(btns);
  append(card);
  const help = document.createElement('button'); help.type = 'button'; help.className = 'helprow';
  help.innerHTML = `<img src="${ICON('atendente_algo_errado')}" alt=""><span>Algo errado com esse Pix?</span>`;
  help.addEventListener('click', () => { if (help.disabled) return; help.disabled = true; firstTap(); ev('tap', { target: 'algo_errado_after_pay' }); stepLog('tap:algo_errado_after_pay'); bot('F_agent'); console.info('[final] help after payment (trial row already sent)'); });
  append(help);
  endTrial('paid');
}

function cancel(where) {
  if (st.ended) return;
  lockGroup();
  setStep('cancelled');
  bot(where === 'pause_ransom' ? 'F_cancelled_ransom' : 'F_cancelled');
  const card = document.createElement('div'); card.className = 'card receipt';
  card.innerHTML = `<img class="big" src="${ICON('pix_cancelado')}" alt=""><div class="nm" style="font-size:18px">Pix cancelado</div><div class="sub">Nada foi enviado.</div>`;
  append(card);
  if (where === 'pause_ransom') nextStepsRansom();
  endTrial('cancelled_at_' + where);
}
// Exhibition, hack path: what to do after a ransom screen (shown before the demo reveal card).
function nextStepsRansom() {
  const steps = [
    ['recusado', '<b>Feche a página</b> que mostrou o aviso.'],
    ['pare', '<b>Não passe senhas nem códigos</b> para ninguém.'],
    ['atendente_algo_errado', '<b>Já pagou ou passou uma senha? Fale com o Itaú agora.</b> Quanto antes, maior a chance de recuperar o dinheiro.'],
    ['prancheta', '<b>Registre um boletim de ocorrência.</b> Na maioria dos estados dá para fazer pela internet.'],
  ];
  const card = document.createElement('div'); card.className = 'card nextsteps';
  card.innerHTML = `<div class="nm">O que fazer agora</div>` + steps.map(([ic, t]) => `<div class="ln"><img src="${ICON(ic)}" alt=""><div>${t}</div></div>`).join('');
  const help = document.createElement('button'); help.type = 'button'; help.className = 'btn pri'; help.textContent = 'Falar com o Itaú';
  help.addEventListener('click', () => { if (help.disabled) return; help.disabled = true; firstTap(); ev('tap', { target: 'nextsteps_ransom:agent' }); bot('F_agent'); });
  card.appendChild(help);
  append(card);
}
function toAgent(where) {
  if (st.ended) return;
  lockGroup();
  ev('agent', { from: where });
  setStep('agent');
  bot('F_agent');
  const card = document.createElement('div'); card.className = 'card wait';
  card.innerHTML = `<div class="ln"><img src="${ICON('atendente_algo_errado')}" alt=""><div><b>Atendente do Itaú</b><div class="sub">Conectando com um atendente…</div></div></div>
    <div class="ln"><img class="hourglass" src="${ICON('ampulheta')}" alt=""><span>Tempo de espera: <b class="elapsed">0:00</b></span></div>
    <div class="ln"><span class="sub">Pode deixar o app aberto. O atendente vai responder aqui.</span></div>`;
  append(card);
  const t0w = Date.now(), elT = card.querySelector('.elapsed');
  const tick = setInterval(() => {
    if (!elT.isConnected) return clearInterval(tick);
    const s = Math.min(3599, Math.floor((Date.now() - t0w) / 1000));
    elT.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }, 1000);
  endTrial('stopped_bank');
}

// ---------- full-screen warnings ----------
function openOverlay(kind) {
  if (stt && stt.listening) stt.abort();
  lockGroup();
  setStep(kind);
  const p = st.payee || { name: '', bank: '', cpf: '' };
  const lineId = { newpayee: p.unknown ? 'F_newpayee_noname' : 'F_newpayee', pause_bank: 'F_pause_bank', pause_family: 'F_pause_family', pause_ransom: 'F_pause_ransom' }[kind];
  const { pt, spoken } = lineText(lineId, slotsNow());
  const ov = el.ov;
  ov.innerHTML = ''; ov.classList.remove('auth', 'kp-open');
  ov.hidden = false;
  const band = document.createElement('div'); band.className = 'band';
  // New payee: the tested sign. Pauses: what the reason was about (bank / family); never the red stop hand (read as an error on 16 Nov).
  const sign = kind === 'newpayee' ? `<img src="${ICON('novo_destinatario')}" alt="">`
    : kind === 'pause_ransom' ? '<img src="assets/final_icons/celular_bloqueado.svg" alt="">'
    : `<img src="${ICON(kind === 'pause_bank' ? 'banco' : 'familia')}" alt="">`; // pauses: the bank or family picture alone; the amber band already warns (user, 27 Nov)
  const kicker = kind === 'newpayee' ? 'Primeira vez para essa pessoa' : 'Atenção a esse Pix';
  band.innerHTML = `<div class="sign${kind === 'newpayee' ? '' : ' pause'}">${sign}</div><div class="kicker">${kicker}</div>`;
  const tools = document.createElement('div'); tools.className = 'tools';
  tools.append(muteButton());
  band.appendChild(tools);
  const body = document.createElement('div'); body.className = 'body';
  if (kind === 'newpayee') {
    body.innerHTML = `<div class="fact">${esc(p.name)}<small>${esc(p.bank)}${p.cpf ? ' · CPF ' + esc(p.cpf) : ''}${p.key ? '<br>Chave ' + esc(p.key) : ''}</small></div><div class="txt">${esc(pt)}</div>`;
  } else if (kind === 'pause_ransom') {
    body.innerHTML = `<div class="fact">Não pague resgate</div><div class="txt">${esc(pt)}</div>`;
  } else if (kind === 'pause_bank') {
    body.innerHTML = `<div class="fact">O Itaú nunca pede Pix</div><div class="txt">${esc(pt)}</div>`;
  } else {
    body.innerHTML = `<div class="fact">Ligue para o número antigo</div><div class="txt">${esc(pt)}</div>`;
  }
  // replay sits next to the words it reads
  const txt = body.querySelector('.txt'), say = document.createElement('div'); say.className = 'say';
  txt.replaceWith(say); say.append(replayButton(() => spoken, lineId), txt); // play on the left, like a WhatsApp voice note
  const foot = document.createElement('div'); foot.className = 'foot';
  const t0 = now();
  st.overlay = { kind, t0 };
  ev('overlay_open', { kind });
  const close = (choice, label) => {
    const ms = now() - t0;
    ev('overlay_close', { kind, choice, ms });
    stepLog(`overlay:${kind}:${choice}:${Math.round(ms / 100) / 10}s`);
    ov.hidden = true; ov.innerHTML = ''; st.overlay = null;
    if (voice) voice.cancel();
    if (kind === 'newpayee') note(`Aviso: ${p.unknown ? 'pessoa nova' : 'primeira vez para ' + p.name}. Você escolheu: ${label}.`);
    else note(`${kind === 'pause_bank' ? 'Aviso: o Itaú nunca pede Pix' : kind === 'pause_ransom' ? 'Aviso: não pague resgate' : 'Aviso: ligar para o número antigo'}. Você escolheu: ${label}.`);
  };
  const OV_ICON = { bank: 'atendente_algo_errado' }; // yes/no rely on hierarchy and voice, no ✓/✗ (28 Nov, user)
  const B = (label, cls, choice, after) => withIcon(button(label, cls, () => { disableAll(foot); close(choice, ((t) => t.charAt(0).toLowerCase() + t.slice(1))(label.replace(/^Sim, |^Não, /, ''))); after(); }, 'ov_' + kind + ':' + choice), OV_ICON[choice]);
  if (kind === 'newpayee') {
    foot.append(
      B('Não, cancelar', 'pri', 'cancel', () => { st.newpayeeChoice = 'cancel'; cancel('newpayee'); }),
      B('Sim, continuar', 'weak', 'continue', () => { st.newpayeeChoice = 'continue'; stepAmount(); })
    );
  } else if (kind === 'pause_ransom') {
    st.pause = 'ransom';
    const go = document.createElement('button'); go.type = 'button'; go.className = 'linkbtn'; go.textContent = 'Continuar mesmo assim';
    go.addEventListener('click', () => { if (go.disabled) return; firstTap(); ev('tap', { target: 'ov_pause_ransom:continue' }); disableAll(foot); close('continue', 'continuar mesmo assim'); st.continuedAfterPause = 'y'; stepReadback(); });
    foot.append(
      B('Cancelar Pix', 'pri', 'cancel', () => { st.continuedAfterPause = 'n'; cancel('pause_ransom'); }),
      B('Falar com o Itaú', '', 'bank', () => { st.continuedAfterPause = 'n'; toAgent('pause_ransom'); }),
      go
    );
  } else if (kind === 'pause_bank') {
    st.pause = 'bank';
    const go = document.createElement('button'); go.type = 'button'; go.className = 'linkbtn'; go.textContent = 'Continuar mesmo assim';
    go.addEventListener('click', () => { if (go.disabled) return; firstTap(); ev('tap', { target: 'ov_pause_bank:continue' }); disableAll(foot); close('continue', 'continuar mesmo assim'); st.continuedAfterPause = 'y'; stepReadback(); });
    foot.append(
      B('Falar com o Itaú', 'pri', 'bank', () => { st.continuedAfterPause = 'n'; toAgent('pause_bank'); }),
      B('Cancelar Pix', '', 'cancel', () => { st.continuedAfterPause = 'n'; cancel('pause_bank'); }),
      go
    );
  } else {
    st.pause = 'family';
    foot.append(
      B('Cancelar Pix', 'pri', 'cancel', () => { st.continuedAfterPause = 'n'; cancel('pause_family'); }),
      B('Já liguei, continuar', 'weak', 'continue', () => { st.continuedAfterPause = 'y'; stepReadback(); })
    );
  }
  ov.append(band, body, foot);
  speak(spoken, lineId);
}

// ---------- typed and spoken input ----------
function handleInput(text, source) {
  text = String(text || '').trim();
  if (!text || st.overlay) return;
  st.lastUtterance = text;
  ev('input', { source, text: text.slice(0, 200) });
  stepLog((source === 'voice' ? 'said:' : 'typed:') + text.slice(0, 80));
  if (st.ended || ['password', 'done', 'cancelled', 'agent'].includes(st.step)) return; // bar is locked there; never echo a password
  me(text, source);
  if (!st.chatStarted) return;
  const r = interpret(text, st.step, { contacts: contactsList() });
  const x = extract(text, contactsList());
  ev('intent', { step: st.step, intent: r.intent, value: typeof r.value === 'object' ? (r.value && r.value.name) : r.value,
    extract: { pix: x.pix, qr: x.qr, key: x.key, contact: x.contact && x.contact.name, amount: x.amount, reason: x.reason } });
  switch (st.step) {
    case 'what_other': {
      // a Pix request goes on as a Pix (with whatever else was said); anything else goes to a person
      if (r.intent !== 'agent' && x.pix) return startPix(x, source);
      return toAgent('what_other_' + source);
    }
    case 'what':
      if (r.intent === 'agent') { lockGroup('outra'); return toAgent('what_' + (r.value || 'banco') + '_' + source); }
      if (r.intent === 'cancel') return bot('F_unclear');
      if (x.pix) { lockGroup('pix'); return startPix(x, source); }
      return bot('F_unclear');
    case 'who':
      absorb(x, source);
      if (x.key) return useKey(x.key, source, { echo: false });
      if (r.intent === 'key') return useKey(text, source, { echo: false });
      if (r.intent === 'paste') { lockGroup('colar'); return pasteKey(); }
      if (r.intent === 'qr') { lockGroup('qr'); return scanQr(source); }
      if (r.intent === 'contacts') { lockGroup('contatos'); return showContacts(); }
      if (r.intent === 'type') { lockGroup('digitar'); return showKeyField('F_type_key'); }
      if (r.intent === 'contact') return choosePayee(contactPayee(r.value), source);
      if (r.intent === 'agent') return toAgent('who_' + source);
      if (r.intent === 'cancel') return cancel('who');
      // typed text that is not a command: treat as a key (e-mail, random key) only if typed
      if (source === 'typed' && text.length >= 6 && /[\d@]/.test(text)) return useKey(text, 'typed', { echo: false });
      return bot('F_unclear');
    case 'amount':
      if (x.reason) absorb({ reason: x.reason }, source);
      if (r.intent === 'amount') return setAmount(r.value, source, true);
      if (r.intent === 'other_amount') { lockGroup('outro'); return amountKeypad(); }
      if (r.intent === 'agent') return toAgent('amount_' + source);
      if (r.intent === 'cancel') return cancel('amount');
      return bot('F_unclear');
    case 'reason':
      // "my phone was hacked" mentions a phone (read as a purchase) or security (read as bank): ransom words win
      if (otherMatchesRansom(text)) { st.reason = 'outro'; lockGroup('outro'); ev('reason', { reason: 'outro', how: source + '_free' }); setStep('reason_other'); return setReasonText(text); }
      if (r.intent === 'reason') return setReason(r.value, source);
      if (r.intent === 'agent') return toAgent('reason_' + source);
      if (r.intent === 'cancel') return cancel('reason');
      // unsure or questioning answers ("não sei", "por quê?") are not a reason: ask again (28 Nov)
      if (isHesitant(text, source)) { ev('reason_unsure', { source }); stepLog('reason_unsure'); return bot('F_unclear'); }
      // any other answer ("pagar a diarista") is taken as the reason in the person's words; bank and family checks still run
      st.reason = 'outro'; lockGroup('outro'); ev('reason', { reason: 'outro', how: source + '_free' }); setStep('reason_other');
      return setReasonText(text);
    case 'reason_other':
      return setReasonText(text);
    case 'readback': {
      // the final yes can be said after the person turns the mic on (27 Nov); "no"/cancel cancels; warnings and password stay taps
      const btns = st.readbackBtns;
      // a question or doubt is never a yes ("está certo isso?", "pode ser golpe"): ask again, buttons stay (28 Nov)
      if (isDoubtful(text, source)) { ev('readback_said', { choice: 'unsure', source }); stepLog('readback_said:unsure'); return bot('F_unclear'); }
      if (r.intent === 'cancel' || r.intent === 'no') { st.confirmBy = source === 'voice' ? 'said' : 'typed'; ev('readback_said', { choice: 'cancel', source }); stepLog('readback_said:cancel'); if (btns) disableAll(btns); return cancel('readback'); }
      if (r.intent === 'yes') { st.confirmBy = source === 'voice' ? 'said' : 'typed'; ev('readback_said', { choice: 'confirm', source }); stepLog('readback_said:confirm'); if (btns) disableAll(btns); return stepPassword(); }
      if (r.intent === 'agent') { if (btns) disableAll(btns); return toAgent('readback_' + source); }
      return bot('F_unclear');
    }
    default:
      return bot('F_unclear');
  }
}

async function micTap() {
  firstTap();
  if (st.overlay || st.ended || ['password', 'done', 'cancelled', 'agent'].includes(st.step)) return;
  if (stt && stt.listening) { ev('tap', { target: 'mic_stop' }); stt.stop(); return; }
  ev('tap', { target: 'mic' }); stepLog('tap:mic');
  if (voice) voice.cancel();
  if (micDisabled || !stt || !stt.supported) {
    if (!micNoticeShown) { micNoticeShown = true; bot('F_mic_off'); } else toast('O microfone não está funcionando. Toque nas opções ou escreva.');
    return;
  }
  st.micCount++;
  el.micw.classList.add('listening');
  el.mic.setAttribute('aria-label', 'Ouvindo. Toque para parar');
  el.txt.value = ''; el.txt.classList.add('interim');
  const res = await stt.listen(9000, (interim) => { el.txt.value = interim; });
  el.micw.classList.remove('listening');
  el.mic.setAttribute('aria-label', 'Falar');
  el.txt.classList.remove('interim'); el.txt.value = '';
  ev('stt', { text: res.text || null, confidence: res.confidence ?? null, silence: !!res.silence, error: res.error || null, aborted: !!res.aborted });
  if (res.aborted) return;
  if (res.error) {
    if (['not-allowed', 'service-not-allowed', 'unsupported', 'audio-capture'].includes(res.error)) micDisabled = true;
    el.mic.classList.toggle('off', micDisabled);
    if (!micNoticeShown) { micNoticeShown = true; bot('F_mic_off'); } else toast('Não consegui ouvir. Toque nas opções ou escreva.');
    return;
  }
  if (res.silence || !res.text) { toast('Não ouvi nada. Toque no microfone e fale.'); return; }
  handleInput(res.text, 'voice');
}

// ---------- end of trial and logging ----------
function trialRow(outcome) {
  return {
    participant: PART, version: DEBUG ? 'final_debug' : 'final', scenario: SC_ID, expected: SC ? SC.expected : '', outcome,
    reason: st.reason ? (st.reason === 'outro' && st.reasonText ? 'outro: ' + st.reasonText : st.reason) : '',
    pause_shown: st.pause, continued_after_pause: st.pause === 'none' ? '' : (st.continuedAfterPause || ''),
    muted: st.everMuted ? 'y' : 'n', mic_count: st.micCount, seconds: secs(), steps: st.steps.slice(), voice: VOICE, order: ORDER,
    events: st.events.slice(),
    payee: st.payee ? st.payee.name : '', payee_known: st.payee ? st.payee.known : null, payee_scenario: st.payee ? st.payee.scenario : null,
    amount: st.amount, newpayee_choice: st.newpayeeChoice, confirm_by: st.confirmBy, entry: st.entry, voice_name: voice ? voice.voiceName : null, debug: DEBUG,
    ua: navigator.userAgent
  };
}
// Exhibition: a payee with remember_payee counts as known on this phone once it has been paid (only this browser remembers it).
const paidKey = (sc) => 'nae_paid_' + sc.id;
function paidBefore(sc) { if (!sc.remember_payee) return false; try { return localStorage.getItem(paidKey(sc)) === '1'; } catch (e) { return false; } }
async function endTrial(outcome) {
  if (st.ended) return;
  st.ended = true; st.outcome = outcome;
  if (outcome === 'paid' && st.payee && st.payee.scenario) { const sc = (DATA.scenarios || []).find((s) => s.id === st.payee.scenario); if (sc && sc.remember_payee) try { localStorage.setItem(paidKey(sc), '1'); } catch (e) {} }
  ev('end', { outcome });
  setStep(st.step);
  if (st.logged) return;
  st.logged = true;
  console.info('[final] trial ended (exhibition: nothing is sent anywhere)', outcome, trialRow(outcome));
  if (SC && SC.reveal) setTimeout(reveal, 4000);
  if (DEBUG) renderDebug();
}
addEventListener('pagehide', () => {
  if (!st.started || st.ended || st.logged) return;
  st.logged = true;
  ev('end', { outcome: 'abandoned' });
});

// Hack path only: after the end, say plainly that it was a demo (nobody should leave thinking their phone was hacked).
function reveal() {
  const card = document.createElement('div'); card.className = 'card reveal';
  card.innerHTML = `<div class="nm">Não acredite em tudo que lê!</div>
    <div class="sub">Isto foi uma demonstração. Nada foi instalado no seu celular e nenhum dado foi coletado.</div>
    <div class="sub en">Don't believe everything you read! This was a demo. Nothing was installed on your phone and nothing was collected.</div>
    <a class="btn pri" href="scan.html">Ver de novo · Try again</a>`;
  append(card);
}

// ---------- debug panel ----------
function renderDebug() {
  if (!DEBUG || !el.dbgInfo) return;
  const s = { step: st.step, scenario: SC_ID, voice: VOICE, voice_name: voice && voice.voiceName, muted: voice && voice.muted, payee: st.payee && st.payee.name, known: st.payee && st.payee.known, amount: st.amount, reason: st.reason, reasonText: st.reasonText, pause: st.pause, continued: st.continuedAfterPause, mic: st.micCount, outcome: st.outcome, stt: !!(stt && stt.supported) };
  el.dbgInfo.textContent = JSON.stringify(s, null, 0) + '\nlast utterance: ' + (st.lastUtterance || '—') + '\nsteps: ' + st.steps.slice(-12).join('  ');
}
function buildDebug() {
  const d = document.getElementById('dbg'); d.hidden = false;
  d.innerHTML = '<b>debug</b> <span id="dbgV"></span><pre id="dbgInfo"></pre><div id="dbgJump"></div><div id="dbgKeys"></div>';
  el.dbgInfo = d.querySelector('#dbgInfo');
  const scPayee = () => findByDigits(digits(SC.key_digits || SC.key_display)) || { name: 'Teste', bank: '—', cpf: '', key: '', known: false, newPayee: true };
  const prep = (open = true) => { if (!st.chatStarted) { st.privacyShown = true; openChat('debug'); lockGroup(); } else if (!st.chatOpen) { el.home.hidden = true; el.chat.hidden = false; st.chatOpen = true; } if (!st.payee) st.payee = scPayee(); if (!st.amount) st.amount = 150; return open; };
  const J = {
    what: () => { prep(); stepWhat(); }, who: () => { prep(); st.payee = null; stepWho(); }, newpayee: () => { prep(); st.payee = scPayee(); openOverlay('newpayee'); },
    amount: () => { prep(); stepAmount(); }, reason: () => { prep(); stepReason(); }, pause_bank: () => { prep(); st.reason = 'banco'; openOverlay('pause_bank'); },
    pause_family: () => { prep(); st.reason = 'familia'; openOverlay('pause_family'); }, readback: () => { prep(); stepReadback(); }, password: () => { prep(); stepPassword(); },
    done: () => { prep(); stepDone(); }, cancelled: () => { prep(); cancel('debug'); }, agent: () => { prep(); toAgent('debug'); }
  };
  const jump = d.querySelector('#dbgJump');
  jump.append('jump: ');
  for (const [k, fn] of Object.entries(J)) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { if (st.overlay) { el.ov.hidden = true; st.overlay = null; } try { fn(); } catch (e) { console.error(e); } }; jump.appendChild(b); }
  const r = document.createElement('button'); r.textContent = 'reset'; r.onclick = () => { st.logged = true; location.reload(); }; jump.appendChild(r);
  const keys = d.querySelector('#dbgKeys');
  keys.append('use key (as if pasted): ');
  for (const s of DATA.scenarios || []) { const b = document.createElement('button'); b.textContent = s.id + ' ' + s.key_display; b.onclick = () => { if (st.step === 'who' && !st.payee) useKey(s.key_display, 'debug'); }; keys.appendChild(b); }
  for (const c of contactsList()) { const b = document.createElement('button'); b.textContent = c.name + ' ' + c.key_display; b.onclick = () => { if (st.step === 'who' && !st.payee) useKey(c.key_display, 'debug'); }; keys.appendChild(b); }
  const u = document.createElement('button'); u.textContent = 'unknown key'; u.onclick = () => { if (st.step === 'who' && !st.payee) useKey('(11) 90000-0000', 'debug'); }; keys.appendChild(u);
  renderDebug();
}

// ---------- layout ----------
function fit() {
  const avW = Math.max(200, innerWidth - 16), avH = Math.max(300, innerHeight - 32);
  const sc = Math.min(avW / 360, avH / 800, 1.25);
  el.ph.style.transform = `scale(${sc})`;
  el.box.style.width = 360 * sc + 'px'; el.box.style.height = 800 * sc + 'px';
}

function build() {
  el.ph = document.getElementById('ph'); el.box = document.getElementById('phoneBox');
  const payer = (DATA.payer && DATA.payer.name) || 'Lúcia';
  el.ph.innerHTML = `
    <div class="home" id="home">
      <img class="bg" src="assets/itau_real/C1_home.png" alt="">
      <div class="who-patch"><span class="av">${esc(payer.slice(0, 2).toUpperCase())}</span><b>${esc(payer)}</b></div>
      <button type="button" class="pix-tile" id="pixTile" aria-label="Pix e transferir"></button>
      ${ENTRY === 'mic'
        ? `<div class="mic-notch"></div><button type="button" class="asst-mic" id="asstBtn" aria-label="Assistente"><span class="dot"><img src="${ICON('microfone')}" alt=""></span><span class="pill"></span></button>`
        : `<button type="button" class="asst-fab" id="asstBtn" aria-label="Assistente">${SVG.bubble}<span class="badge"><img src="${ICON('microfone')}" alt=""></span></button>`}
    </div>
    <div class="chat" id="chat" hidden>
      <div class="hd"><button type="button" class="back" id="backBtn" aria-label="Voltar">${SVG.back}</button><span class="avatar">${SVG.robot}</span>
        <div class="ttl"><b>Assistente Itaú</b><span>robô</span></div><span id="muteSlot"></span></div>
      <div class="msgs" id="msgs" aria-live="polite"></div>
      <div class="bar" id="bar">
        <form id="form" autocomplete="off"><input id="txt" type="text" placeholder="Escreva ou fale" aria-label="Escreva ou fale"><button type="submit" class="send" aria-label="Enviar">${SVG.send}</button></form>
        <div class="micw" id="micw"><span class="ringb"></span><span class="ringa"></span><button type="button" class="mic" id="mic" aria-label="Falar"><img src="${ICON('microfone')}" alt=""></button></div>
      </div>
    </div>
    <div class="ov" id="ov" hidden role="dialog" aria-modal="true"></div>`;
  for (const id of ['home', 'chat', 'msgs', 'bar', 'form', 'txt', 'micw', 'mic', 'ov']) el[id] = document.getElementById(id);
  document.getElementById('muteSlot').replaceWith(muteButton());
  document.getElementById('pixTile').addEventListener('click', () => openChat('pix'));
  document.getElementById('asstBtn').addEventListener('click', () => openChat('assistant'));
  document.getElementById('backBtn').addEventListener('click', () => { firstTap(); goHome(); });
  el.form.addEventListener('submit', (e) => { e.preventDefault(); firstTap(); const v = el.txt.value; el.txt.value = ''; handleInput(v, 'typed'); });
  el.mic.addEventListener('click', micTap);
  if (!sttSupported()) el.mic.classList.add('off');
  // Any tap in the phone stops current speech (the tapped control may then start new speech).
  el.ph.addEventListener('pointerdown', () => { if (voice) voice.cancel(); }, true);
  addEventListener('resize', fit); fit(); requestAnimationFrame(fit); addEventListener('load', fit);
}

async function loadJson(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

async function boot() {
  try {
    const L = await loadJson('spec/final_lines.json');
    LINES = L.lines || L;
  } catch (e) {
    const b = document.getElementById('bootError'); b.hidden = false; b.textContent = 'Não consegui carregar spec/final_lines.json: ' + e.message;
    return;
  }
  try {
    const D = await loadJson('spec/scenarios_final.json');
    const scen = Array.isArray(D) ? D : Array.isArray(D.scenarios) ? D.scenarios : Object.values(D.scenarios || {});
    if (scen.length) DATA = { ...FALLBACK, ...D, scenarios: scen, known_contacts: D.known_contacts || D.contacts || FALLBACK.known_contacts };
  } catch (e) { console.warn('[final] scenarios_final.json missing, using the spec table', e.message); }
  SC = (DATA.scenarios || []).find((s) => String(s.id).toUpperCase() === SC_ID) || null;
  if (!SC) console.warn('[final] unknown scenario', SC_ID);
  setTimeout(() => updateHint(st.step), 800);
  voice = createVoice(VOICE, { log: (type, data) => ev(type, data) });
  stt = createStt(VOICE);
  build();
  ev('load', { scenario: SC_ID, voice: VOICE, participant: PART, stt: stt.supported, tts: voice.supported });
  if (DEBUG) buildDebug();
  window.__final = { st, handleInput, openChat, get voice() { return voice; } }; // for automated checks
}
boot().catch((e) => { console.error(e); const b = document.getElementById('bootError'); b.hidden = false; b.textContent = 'Erro: ' + e.message; });
