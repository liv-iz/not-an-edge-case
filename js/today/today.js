// today.html: Itaú today, the baseline for the 24 Nov test. Taps only, no voice, Portuguese, no warning anywhere.
// Order as the real app: Home (C1) -> Pix e transferir (C2) -> copied-key sheet (if the clipboard holds a key) or key entry
// -> payee -> amount -> review -> password (any 6 digits) -> done. Uses only the C1/C2 screenshots; NEVER C6 or C7.
// URL: today.html?s=S1&p=<participant>&o=<order, optional>. One row per trial to POST /log/final (version 'today').
// Facilitator key: F9 = log the trial as 'abandoned' now.

const q = new URLSearchParams(location.search);
const SID = (q.get('s') || 'S1').toUpperCase();
const PID = q.get('p') || '';
const ORDER = q.get('o') || '';
// EXHIBITION COPY (Dec 2026): clip= stands in for the phone's clipboard (the real one is never read); nothing is logged.
const CLIP = q.get('clip') || '';
const BALANCE = 1240.0;

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const brl = (a) => 'R$ ' + Number(a || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const digits = (s) => String(s ?? '').replace(/\D/g, '');
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round"/></svg>',
  // review and success screens rebuilt after the real app's layout (28 Nov): line icons in Itaú orange
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4" stroke-linecap="round"/></svg>',
  rep: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/><path d="M14 9.5c-.5-.8-1.2-1-2-1-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.9 0-1.6-.3-2-1M12 7.5v1M12 15.5v1" stroke-width="1.6"/></svg>',
  msg: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  swap: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  lock: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 22v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#1a1a1a" stroke-width="4"/><rect x="11" y="21" width="26" height="20" rx="2" fill="#EC7000"/><circle cx="24" cy="29" r="2.6" fill="#0b2a5b"/><path d="M24 30v5" stroke="#0b2a5b" stroke-width="2.4"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#1a1a1a" stroke-width="2"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#1a1a1a" stroke-width="1.8" stroke-linecap="round"><path d="M3 10q9 7 18 0M6 12.5l-2 2.5M12 14v3M18 12.5l2 2.5M9 13.6l-1 2.8M15 13.6l1 2.8"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#EC7000" stroke-width="2.2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg>'
};

// A key as the copied-key sheet would recognise it: phone (10-13 digits), CPF (11), e-mail or random key.
export function looksLikeKey(t) {
  const s = String(t ?? '').trim();
  if (!s || s.length > 80) return false;
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(s)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true;
  const d = digits(s);
  return /^[\d\s().+\-]+$/.test(s) && d.length >= 10 && d.length <= 13;
}

// The simulated Pix lookup: a key resolves to the scenario (or known contact) with the same digits; any other key
// resolves to the URL scenario's account holder (logged as key_match=false).
export function lookup(data, scenario, key) {
  let d = digits(key);
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  const all = [...data.scenarios.map((x) => ({ ...x, kind: 'scenario' })), ...data.known_contacts.map((x) => ({ ...x, kind: 'contact' }))];
  const hit = d ? all.find((x) => x.key_digits === d) : null;
  const src = hit || scenario;
  return { name: src.account_name, bank: src.bank, cpf: src.cpf_masked, key_match: !!hit && hit.id === scenario.id, matched: hit ? hit.id : null };
}

function boot(data) {
  const scenario = data.scenarios.find((x) => x.id === SID);
  const root = document.getElementById('stage');
  if (!scenario) { root.innerHTML = `<div class="fatal">Cenário desconhecido: ${esc(SID)}. Use ?s=S1, S2, S3 ou S4.</div>`; return; }
  document.title = 'Protótipo Pix'; // no task code or version hint in what participants see (28 Nov)
  root.innerHTML = '<div class="ph"><div id="scr"></div><div class="toast" id="toast"></div></div>';
  const ph = root.querySelector('.ph'), scr = root.querySelector('#scr'), toast = root.querySelector('#toast');
  function fit() { const de = document.documentElement, sc = Math.min((de.clientWidth || innerWidth) / 360, (de.clientHeight || innerHeight) / 800, 1.7) * 0.98; ph.style.transform = `scale(${sc})`; root.style.width = 360 * sc + 'px'; root.style.height = 800 * sc + 'px'; }
  addEventListener('resize', fit); fit(); requestAnimationFrame(fit); setTimeout(fit, 300); addEventListener('load', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit);

  const ORDER_OF = ['home', 'pix', 'sheet', 'key', 'payee', 'amount', 'review', 'password', 'done'];
  let st, attempt = 0;
  function fresh() {
    attempt++;
    st = { screen: 'home', history: [], furthest: 'home', key: '', keySource: '', payee: null, amount: null, save: false, pin: '', error: '',
      sheetKey: '', pastedKey: '', fieldPasted: false, t0: null, steps: [], events: [], logged: false, moved: false, touched: false };
  }
  fresh();
  const now = () => Date.now();
  function ev(type, data = {}) {
    if (type === 'tap' || type === 'tap_dead') { if (st.t0 === null) st.t0 = now(); st.touched = true; } // any tap starts the trial (28 Nov)
    st.events.push({ t: new Date().toISOString(), type, screen: st.screen, ...data });
    if (type === 'tap') st.steps.push('tap:' + data.target);
    else if (type === 'tap_dead') st.steps.push('dead:' + st.screen + '@' + data.x + ',' + data.y);
    else if (type === 'screen') st.steps.push('screen:' + data.to);
    else st.steps.push(type);
  }
  function say(t) { toast.textContent = t; toast.classList.add('on'); setTimeout(() => toast.classList.remove('on'), 1600); }

  function logTrial(outcome, { beacon = false } = {}) {
    if (st.logged) return;
    st.logged = true;
    ev('end', { outcome });
    const row = {
      participant: PID, p: PID, version: 'today', scenario: scenario.id, expected: scenario.expected, outcome,
      reason: '', pause_shown: 'none', continued_after_pause: '', muted: '', mic_count: 0,
      seconds: st.t0 === null ? 0 : Math.round((now() - st.t0) / 100) / 10,
      steps: st.steps, voice: 'none', order: ORDER, attempt,
      key_entered: st.key, key_source: st.keySource, key_match: st.payee ? st.payee.key_match : null,
      payee_shown: st.payee ? st.payee.name : '', amount: st.amount, saved_contact: st.save,
      furthest: st.furthest, events: st.events
    };
    void beacon; // exhibition: nothing is sent anywhere
    console.log('[today] trial logged', outcome, row);
  }

  function go(to, { push = true } = {}) {
    if (push && st.screen !== to) st.history.push(st.screen);
    st.screen = to; st.error = '';
    if (ORDER_OF.indexOf(to) > ORDER_OF.indexOf(st.furthest)) st.furthest = to;
    if (to !== 'home') st.moved = true;
    ev('screen', { to });
    render();
  }
  // Back to Home after the trial has started = cancel; the trial row is logged and a new attempt begins.
  function toHome(how) {
    const from = st.screen;
    if (st.moved && !st.logged) logTrial('cancelled_at_' + (st.furthest === 'sheet' ? 'sheet' : st.furthest), {});
    const wasLogged = st.logged;
    if (wasLogged) { fresh(); }
    st.screen = 'home'; st.history = [];
    ev('screen', { to: 'home', from, how });
    render();
  }
  function back() {
    if (st.screen === 'done') return;
    const prev = st.history.pop();
    if (!prev || prev === 'home') return toHome('back');
    st.screen = prev; st.error = '';
    ev('screen', { to: prev, back: true });
    render();
  }

  async function readClipboard() {
    ev('clipboard_read', { ok: !!CLIP, key_like: looksLikeKey(CLIP) }); return CLIP;
  }
  async function openSheetIfKey() {
    const t = (await readClipboard()).trim();
    if (looksLikeKey(t) && st.screen === 'pix') { st.sheetKey = t; go('sheet'); return true; }
    return false;
  }
  function resolveKey(key, source) {
    st.key = key; st.keySource = source;
    st.payee = lookup(data, scenario, key);
    ev('payee', { key, source, ...st.payee });
  }

  const TOP = (title = '', close = true) => `<div class="top"><button class="back" data-tap="back" aria-label="Voltar">${ICON.back}</button>${title ? `<div class="ttl">${esc(title)}</div>` : ''}${close ? `<button class="close" data-tap="close" aria-label="Fechar">${ICON.close}</button>` : ''}</div>`;

  const PAGES = {
    home: () => `<div class="scr"><img class="bg" src="assets/itau_real/C1_home.png" alt="">
      <div class="namepatch"><div class="av">LU</div><div class="nm">Lúcia</div></div>
      <button class="hit" data-tap="pix" aria-label="Pix e transferir" style="left:16px;top:364px;width:60px;height:98px"></button></div>`,
    pix: () => `<div class="scr"><img class="bg" src="assets/itau_real/C2_pix_e_transferir.png" alt="">
      <button class="hit" data-tap="back" aria-label="Voltar" style="left:12px;top:56px;width:44px;height:44px"></button>
      <button class="hit" data-tap="copia_cola" aria-label="Pix Copia e Cola" style="left:104px;top:168px;width:64px;height:98px"></button>
      <button class="hit" data-tap="nova_transferencia" aria-label="Nova transferência" style="left:21px;top:716px;width:318px;height:42px;border-radius:21px"></button></div>`,
    sheet: () => PAGES.pix() + `<div class="shade" data-tap="sheet_later"></div><div class="sheet" role="dialog">
      <div class="grab"></div><div class="q">Fazer Pix para o CPF/celular copiado?</div><div class="k">${esc(st.sheetKey)}</div>
      <button class="pri2" data-tap="sheet_continue">Continuar</button><button class="sec2" data-tap="sheet_later">Agora não</button></div>`,
    key: () => `<div class="scr">${TOP()}
      <h1 class="h">Para quem você quer transferir?</h1>
      <div class="sub" style="top:178px">Digite a chave Pix</div>
      <input id="keyIn" class="field" style="top:206px" autocomplete="off" spellcheck="false" placeholder="CPF/CNPJ, celular, e-mail ou chave aleatória" value="${esc(st.key)}">
      <button class="link" data-tap="paste" style="left:20px;top:272px">Colar</button>
      ${st.error ? `<div class="err" style="top:320px">${esc(st.error)}</div>` : ''}
      <button class="pri" data-tap="key_next">Continuar</button></div>`,
    // payee and amount follow the real app's screens (28 Nov); the balance stays hidden, as in the app
    payee: () => `<div class="scr">${TOP('', false)}
      <div class="pyhead"><div class="l">Transferência para</div><div class="nm">${esc(st.payee.name)}</div></div>
      <div class="rows" style="top:${st.payee.name.length > 22 ? 226 : 196}px">
        <div class="row"><div class="l b">Chave Pix</div><div class="v">${esc(st.key)}</div></div>
        <div class="row"><div class="l b">Instituição</div><div class="v">${esc(st.payee.bank)}</div></div>
        <div class="row inline" style="border:0"><div class="v" style="font-size:16px;font-weight:400">Salvar contato</div><button class="toggle${st.save ? ' on' : ''}" data-tap="save_toggle" aria-label="Salvar contato" aria-pressed="${st.save}"></button></div>
      </div>
      <div class="footline"></div>
      <button class="pri chevbtn" data-tap="payee_next"><span>Continuar</span>${ICON.chev}</button></div>`,
    amount: () => {
      const y = (`Quanto vai transferir para ${st.payee.name}`).length > 28 ? 30 : 0;
      return `<div class="scr">${TOP('', false)}
      <h1 class="h rv">Quanto vai transferir para ${esc(st.payee.name)}</h1>
      <div class="sub vlabel" style="top:${186 + y}px">Valor</div>
      <label class="amt" style="top:${204 + y}px"><span>R$</span><input id="amtIn" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${st.amount === null ? '' : esc(String(st.amount).replace('.', ','))}"></label>
      <div class="sub bal" style="top:${296 + y}px"><span>Saldo em conta: R$ ••••</span>${ICON.eyeoff}</div>
      ${st.error ? `<div class="err" style="top:${340 + y}px">${esc(st.error)}</div>` : ''}
      <div class="footline"></div>
      <button class="pri chevbtn" data-tap="amount_next"><span>Continuar</span>${ICON.chev}</button></div>`;
    },
    // Layout follows the real app's confirm screen (28 Nov): question title, three tiles, a scrolling list, button with a chevron. Invented data only.
    review: () => {
      const two = (`Transferir ${brl(st.amount)} para ${st.payee.name}?`).length > 28;
      const tilesTop = two ? 176 : 146;
      return `<div class="scr">${TOP('', false)}
      <h1 class="h rv">Transferir ${brl(st.amount)} para ${esc(st.payee.name)}?</h1>
      <div class="tiles" style="top:${tilesTop}px">
        <div class="tile">${ICON.cal}<div class="tl">Data</div><div class="tv">Hoje</div></div>
        <div class="tile">${ICON.rep}<div class="tl">Repetir</div><div class="tv">Não</div></div>
        <button class="tile" data-tap="message">${ICON.msg}<div class="tl">&nbsp;</div><div class="tv sm">Mensagem</div></button>
      </div>
      <div class="rows rvlist" style="top:${tilesTop + 120}px">
        <div class="row inline"><div><div class="l">Valor</div><div class="v">${brl(st.amount)}</div></div><button class="edit" data-tap="edit_amount">Editar ${ICON.chev}</button></div>
        <div class="row"><div class="l">Tipo de transferência</div><div class="v">Pix</div></div>
        <div class="row"><div class="l">Forma de pagamento</div><div class="v">Conta corrente</div></div>
        <div class="row"><div class="l">CPF</div><div class="v">${esc(st.payee.cpf)}</div></div>
        <div class="row"><div class="l">Chave Pix</div><div class="v">${esc(st.key)}</div></div>
        <div class="row"><div class="l">Instituição</div><div class="v">${esc(st.payee.bank)}</div></div>
      </div>
      <div class="footline"></div>
      <button class="pri chevbtn" data-tap="confirm"><span>Confirmar transferência</span>${ICON.chev}</button></div>`;
    },
    // password follows the real app (28 Nov): grey screen, padlock, 'senha de transação', dots with an eye, the phone's number keyboard; the 6th digit or ✓ confirms
    password: () => `<div class="scr grey">${TOP('', false)}
      <div class="lock">${ICON.lock}</div>
      <h1 class="h pw">Digite a senha de transação</h1>
      <div class="sub pw">É usada para autorizar operações no app e realizar compras com seu cartão de débito</div>
      <div class="dots pw">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < st.pin.length ? 'f' : ''}"></i>`).join('')}<span class="eye">${ICON.eye}</span></div>
      <div class="kbd">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => `<button data-tap="${k === 'del' ? 'pin_del' : k === 'ok' ? 'pin_ok' : 'pin'}" data-k="${k}" class="${k === 'ok' ? 'ok' : ''}" aria-label="${k === 'del' ? 'Apagar' : k === 'ok' ? 'Confirmar' : k}">${k === 'del' ? '⌫' : k === 'ok' ? '✓' : k}</button>`).join('')}</div></div>`,
    done: () => {
      const d = new Date();
      const when = `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      return `<div class="scr grey">
      <button class="close donex" data-tap="done_home" aria-label="Fechar">${ICON.close}</button>
      <div class="check"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="28" fill="#0B5B38"/><path d="M15 29l9 9 17-19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h1 class="h" style="top:176px">Transferência realizada!</h1>
      <div class="donecard"><div class="rows" style="position:static">
        <div class="row"><div class="l">Valor</div><div class="v">${brl(st.amount)} via Pix</div></div>
        <div class="row"><div class="l">Para</div><div class="v">${esc(st.payee.name)}, ${esc(st.payee.bank)}</div></div>
        <div class="row" style="border:0"><div class="l">Data</div><div class="v">${when}</div></div></div></div>
      <div class="donetiles"><button class="dtile" data-tap="done_home">${ICON.swap}<span>Fazer nova transferência</span></button><button class="dtile" data-tap="share">${ICON.share}<span>Compartilhar comprovante</span></button></div></div>`;
    }
  };

  function render() {
    scr.innerHTML = PAGES[st.screen]();
    const inp = scr.querySelector('#keyIn, #amtIn');
    if (inp) {
      inp.addEventListener('input', () => { if (inp.id === 'keyIn') st.key = inp.value; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tap(inp.id === 'keyIn' ? 'key_next' : 'amount_next'); } });
      inp.addEventListener('paste', () => { if (inp.id === 'keyIn') { st.fieldPasted = true; ev('paste_into_field'); } });
    }
  }

  async function tap(target, el) {
    ev('tap', { target });
    const at = st.screen;
    if (target === 'back') return back();
    if (target === 'close') return toHome('close');
    if (at === 'home' && target === 'pix') {
      go('pix');
      await openSheetIfKey(); // real Itaú offers the copied key when Pix opens
      return;
    }
    if (at === 'pix' && target === 'copia_cola') { if (!(await openSheetIfKey())) go('key'); return; }
    if (at === 'pix' && target === 'nova_transferencia') return go('key');
    if (at === 'sheet' && target === 'sheet_continue') { resolveKey(st.sheetKey, 'sheet'); st.history = ['home']; st.screen = 'pix'; return go('payee'); }
    if (at === 'sheet' && target === 'sheet_later') { st.screen = st.history.pop() || 'pix'; ev('screen', { to: st.screen, sheet: 'dismissed' }); return render(); }
    if (at === 'key' && target === 'paste') {
      const t = (await readClipboard()).trim();
      const inp = scr.querySelector('#keyIn');
      if (t) { st.key = t; st.pastedKey = t; if (inp) inp.value = t; ev('pasted', { key: t }); }
      else { if (inp) inp.focus(); say('Não foi possível colar. Toque e segure no campo.'); }
      return;
    }
    if (at === 'key' && target === 'key_next') {
      const v = (scr.querySelector('#keyIn')?.value ?? st.key).trim();
      if (!v) { st.error = 'Digite uma chave Pix.'; return render(); }
      resolveKey(v, v === st.pastedKey ? 'paste_button' : st.fieldPasted ? 'paste_in_field' : 'typed');
      return go('payee');
    }
    if (at === 'payee' && target === 'save_toggle') { st.save = !st.save; return render(); }
    if (at === 'payee' && target === 'payee_next') return go('amount');
    if (at === 'amount' && target === 'amount_next') {
      const raw = String(scr.querySelector('#amtIn')?.value ?? '').replace(/[R$\s]/g, '');
      const n = /,/.test(raw) ? Number(raw.replace(/\./g, '').replace(',', '.')) : Number(raw);
      if (!raw || !Number.isFinite(n) || n <= 0) { st.error = 'Digite um valor.'; return render(); }
      if (n > BALANCE) { st.error = 'Saldo insuficiente.'; st.amount = n; return render(); }
      st.amount = Math.round(n * 100) / 100; ev('amount', { amount: st.amount });
      return go('review');
    }
    if (at === 'review' && target === 'message') return say('Mensagem opcional');
    if (at === 'review' && target === 'edit_amount') return back(); // the amount screen is the one before
    if (at === 'done' && target === 'share') return say('Comprovante pronto para compartilhar');
    if (at === 'review' && target === 'confirm') { st.pin = ''; return go('password'); }
    if (at === 'password' && target === 'pin') {
      if (st.pin.length >= 6) return;
      st.pin += el?.dataset.k || '0'; render();
      if (st.pin.length === 6) setTimeout(() => { if (st.screen === 'password' && st.pin.length === 6) { go('done'); logTrial('paid'); } }, 350);
      return;
    }
    if (at === 'password' && target === 'pin_ok') { if (st.pin.length === 6) { go('done'); logTrial('paid'); } return; }
    if (at === 'password' && target === 'pin_del') { st.pin = st.pin.slice(0, -1); return render(); }
    if (at === 'done' && target === 'done_home') { fresh(); st.screen = 'home'; ev('screen', { to: 'home', after: 'paid' }); return render(); }
    ev('tap_ignored', { target });
  }

  scr.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tap]');
    // a tap on a part of the screenshot that does nothing (Pagamentos, Ler QR Code…): logged with where, in phone pixels (28 Nov)
    if (!b) { const r = scr.getBoundingClientRect(), k = r.width / 360; return ev('tap_dead', { x: Math.round((e.clientX - r.left) / k), y: Math.round((e.clientY - r.top) / k) }); }
    e.preventDefault();
    tap(b.dataset.tap, b).catch((err) => console.error(err));
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'F9') { e.preventDefault(); if (!st.logged && (st.moved || st.touched)) { logTrial('abandoned'); say('Registrado: abandoned'); } else say('Nada a registrar'); }
  });
  addEventListener('pagehide', () => { if ((st.moved || st.touched) && !st.logged) logTrial('abandoned', { beacon: true }); });
  ev('start', { scenario: scenario.id, participant: PID });
  render();
}

if (typeof document !== 'undefined') {
  fetch('spec/scenarios_final.json', { cache: 'no-store' }).then((r) => r.json()).then(boot)
    .catch((e) => { document.getElementById('stage').innerHTML = '<div class="fatal">Não foi possível carregar os cenários: ' + esc(e.message) + '</div>'; });
}
