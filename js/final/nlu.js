// Keyword rules for the final chat (pt-BR and en-US). Pure functions, no DOM: can be imported in Node for checks.
// interpret(text, step) -> { intent, value? }. Intents: pix, agent, cancel, yes, no, paste, qr, contacts, type, contact,
// key, amount, other_amount, reason, unclear.
// extract(text, contacts) -> { pix, qr, key, contact, amount, reason }: everything one sentence says at once
// ("manda 50 reais pra Ana"), so the app can skip the questions already answered. Never yes/no. Decisions (yes/no at read-back) are never acted on by voice: the app answers with a hint.

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$,.\s-]/g, ' ').replace(/\s+/g, ' ').trim();
export const digits = (s) => String(s ?? '').replace(/\D/g, '');

const has = (t, re) => re.test(t);
const W = (words) => new RegExp('\\b(' + words.join('|') + ')\\b');

const RE = {
  cancel: W(['cancelar', 'cancela', 'cancel', 'desistir', 'desisto', 'parar', 'para tudo', 'stop']),
  agent: /\b(falar com (o )?banco|falar com (um |uma )?(atendente|pessoa)|atendente|talk to (the )?bank|speak to (the )?bank|call the bank|agent)\b/,
  help: W(['ajuda', 'algo errado', 'errado', 'help', 'something wrong', 'wrong']),
  pix: W(['pix', 'mandar', 'manda', 'enviar', 'pagar', 'transferir', 'transferencia', 'dinheiro', 'send', 'pay', 'money', 'transfer']),
  yes: W(['sim', 'isso', 'certo', 'confirmo', 'confirmar', 'pode', 'claro', 'ok', 'okay', 'yes', 'yeah', 'yep', 'correct', 'confirm', 'right', 'continuar', 'continue']),
  no: W(['nao', 'no', 'nope', 'errado', 'wrong']),
  paste: W(['colar', 'cola', 'colei', 'copiei', 'copiada', 'paste', 'copied', 'clipboard']),
  contacts: W(['contato', 'contatos', 'contact', 'contacts', 'agenda']),
  qr: /\b(qr|qrcode|qr code|codigo qr|camera|escanear|escaneia|scan|ler o codigo|ler codigo)\b/,
  type: W(['digitar', 'digito', 'escrever', 'type', 'write']),
  other: W(['outro', 'outra', 'outro motivo', 'other', 'another', 'something else']),
  family: W(['familia', 'parente', 'parentes', 'filho', 'filha', 'neto', 'neta', 'sobrinho', 'sobrinha', 'mae', 'pai', 'irmao', 'irma', 'tia', 'tio', 'primo', 'prima', 'amigo', 'amiga', 'amigos', 'family', 'friend', 'friends', 'relative', 'son', 'daughter', 'nephew', 'niece', 'grandson', 'granddaughter', 'brother', 'sister', 'cousin', 'mother', 'father', 'aunt', 'uncle']),
  shop: W(['loja', 'compra', 'comprar', 'comprei', 'compras', 'produto', 'celular', 'iphone', 'venda', 'vendedor', 'sinal', 'shop', 'store', 'buy', 'buying', 'bought', 'purchase', 'phone', 'seller', 'deposit']),
  bank: /\b(banco|central|gerente|conta segura|seguranca|ligaram|ligou|ligacao|itau|bank|security|safe account|manager|called me|phone call)\b/,
  // + the S2 caller's own framing (protect, suspicious, fraud), added 28 Nov
  bankOther: /\b(banco|central|gerente|conta segura|seguranca|bank|security|safe account|proteger|protecao|protect|protection|suspeito|suspeita|suspicious|fraude|fraud|golpe|scam)\b/
};

// The spec rule for "Outro motivo" text: banco|central|gerente|conta segura|segurança|bank|security|safe account -> bank pause.
export const otherMatchesBank = (text) => RE.bankOther.test(norm(text));
// Family words in the person's own reason (Outro motivo or a free answer) -> family pause, new payees only (28 Nov, user).
export const otherMatchesFamily = (text) => RE.family.test(norm(text));
// Exhibition (Dec 2026): a reason about being hacked or paying to get files back -> ransom pause, before the bank check.
const RANSOM = /\b(hack\w*|rack\w*|invadi\w*|invas\w*|virus|malware|ransom\w*|resgate|sequestr\w*|arquivos?|files?|fotos|photos|recuper\w*|recover\w*|desbloque\w*|unlock\w*|bloquead\w*|locked|criptograf\w*|encrypt\w*|extors\w*|extort\w*|chantag\w*|blackmail\w*)\b/;
export const otherMatchesRansom = (text) => RANSOM.test(norm(text));
// Unsure or questioning answers at the reason step are not a reason: the question is asked again (28 Nov, user).
const UNSURE = /\b(nao sei|sei la|nao tenho certeza|tanto faz|i don ?t know|dont know|not sure|no idea|why)\b|^(por que|pra que|para que|o que|como|e seguro|is it|is this|what|how|should)\b/;
// a "?" counts only when typed: Edge's recogniser adds "?" to plain spoken statements (P1, 28 Nov)
export const isHesitant = (text, source) => (source !== 'voice' && /\?/.test(String(text ?? ''))) || UNSURE.test(norm(text));
// At the read-back (the spoken final yes) also doubts that speech recognition writes without a '?' (28 Nov).
const DOUBT = /\b(sera|pode ser|golpe|quem e|espera|calma|scam|who is|wait|hold on)\b/;
export const isDoubtful = (text, source) => isHesitant(text, source) || DOUBT.test(norm(text));

// ---------- numbers (pt and en words, digits, "R$ 150,00") ----------
const PT = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const EN = { zero: 0, one: 1, a: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

export function parseAmount(text) {
  const t = norm(text);
  if (!t) return null;
  // digits: "150", "r$ 150,00", "150.00", "1.500", "1.500,00"
  const m = t.match(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\.(\d{2})\b)?/);
  if (m) {
    const whole = Number(m[1].replace(/\./g, ''));
    const cents = m[2] ? Number(m[2].padEnd(2, '0')) : m[3] ? Number(m[3]) : 0;
    let n = whole + cents / 100;
    if (/\bmil\b|\bthousand\b/.test(t.slice(t.indexOf(m[0]) + m[0].length, t.indexOf(m[0]) + m[0].length + 10))) n *= 1000;
    return n > 0 ? n : null;
  }
  // words
  const toks = t.split(/[\s-]+/);
  let total = 0, cur = 0, any = false;
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    if (w === 'e' || w === 'and' || w === 'reais' || w === 'real' || w === 'r$') continue;
    if (w === 'mil' || w === 'thousand') { total += (cur || 1) * 1000; cur = 0; any = true; continue; }
    if (w === 'hundred') { cur = (cur || 1) * 100; any = true; continue; }
    if (w === 'a' && !(toks[i + 1] === 'hundred' || toks[i + 1] === 'thousand')) continue;
    if (w in PT && w !== 'a') { cur += PT[w]; any = true; continue; }
    if (w in EN) { cur += EN[w]; any = true; continue; }
  }
  const n = total + cur;
  return any && n > 0 ? n : null;
}

// Known contacts by first name (spoken "Lucas", "Ana", "Pedro").
export function matchContactName(text, contacts) {
  const t = norm(text);
  for (const c of contacts || []) {
    const first = norm(c.name).split(' ')[0];
    if (first && new RegExp('\\b' + first + '\\b').test(t)) return c;
  }
  return null;
}

// Stricter reason words for sentences said before the reason question: "banco" alone ("pelo banco") must not
// trigger the bank pause, so only phrases saying someone from the bank asked count.
const EARLY = {
  banco: /\b(conta segura|central|gerente|(o |um |uma )?(banco|itau) (me )?(pediu|mandou|ligou)|(do|da) (banco|itau) (me )?(pediu|pediram|mandou|ligou)|me ligaram|ligaram do|safe account|the bank (asked|told|called)|bank called|someone from the bank)\b/,
  familia: /\b(familia|parente|filho|filha|neto|neta|sobrinho|sobrinha|mae|pai|irmao|irma|tia|tio|primo|prima|amigo|amiga|family|friend|relative|son|daughter|nephew|niece|grandson|granddaughter|brother|sister|cousin|mother|father|aunt|uncle)\b/,
  loja: /\b(loja|compra|comprar|comprei|produto|celular|iphone|venda|vendedor|sinal|shop|store|buy|buying|bought|purchase|seller|deposit)\b/
};
// a Pix key inside a sentence: a phone-like run of at least 8 digits (spaces, dots, dashes, brackets allowed)
const KEY_RUN = /\+?\d[\d\s().-]{6,}\d/g;
// In a free sentence, number words count only right before a money word ("cem reais"), so "um pix" is not R$ 1.
const MONEY = new Set(['reais', 'real', 'conto', 'contos', 'pila', 'dollars', 'dollar', 'bucks']);
const NUMW = new Set(['e', 'and', 'mil', 'thousand', 'hundred', ...Object.keys(PT), ...Object.keys(EN)]);
function sentenceAmount(text) {
  const t = norm(text);
  if (/\d/.test(t)) return parseAmount(t);
  const toks = t.split(/[\s-]+/);
  const i = toks.findIndex((w) => MONEY.has(w));
  if (i < 1) return null;
  let j = i;
  while (j > 0 && NUMW.has(toks[j - 1])) j--;
  return j < i ? parseAmount(toks.slice(j, i).join(' ')) : null;
}
export function extract(text, contacts = []) {
  const raw = String(text ?? '');
  let key = null, rest = raw;
  for (const m of raw.match(KEY_RUN) || []) { const d = digits(m); if (d.length >= 8) { key = d; rest = rest.replace(m, ' '); break; } }
  const t = norm(rest);
  const contact = matchContactName(rest, contacts);
  const n = sentenceAmount(rest); // the key is removed first, so its digits are never read as an amount
  const amount = n && n < 1000000 ? Math.round(n * 100) / 100 : null;
  let reason = null;
  for (const k of ['banco', 'familia', 'loja']) if (EARLY[k].test(t)) { reason = k; break; }
  const qr = has(t, RE.qr);
  const pix = has(t, RE.pix) || qr || !!key || !!contact || !!amount;
  return { pix, qr, key, contact, amount, reason };
}

export function interpret(text, step, { contacts = [] } = {}) {
  const t = norm(text);
  if (!t) return { intent: 'unclear' };
  const d = digits(text);
  switch (step) {
    case 'what':
      if (has(t, RE.agent)) return { intent: 'agent', value: 'banco' };
      if (has(t, RE.help)) return { intent: 'agent', value: 'ajuda' };
      if (has(t, RE.pix)) return { intent: 'pix' };
      if (has(t, RE.cancel)) return { intent: 'cancel' };
      return { intent: 'unclear' };
    case 'who': {
      if (d.length >= 8) return { intent: 'key', value: d };
      if (has(t, RE.agent)) return { intent: 'agent' };
      if (has(t, RE.cancel)) return { intent: 'cancel' };
      if (has(t, RE.paste)) return { intent: 'paste' };
      if (has(t, RE.qr)) return { intent: 'qr' };
      const c = matchContactName(text, contacts);
      if (c) return { intent: 'contact', value: c };
      if (has(t, RE.contacts)) return { intent: 'contacts' };
      if (has(t, RE.type)) return { intent: 'type' };
      return { intent: 'unclear' };
    }
    case 'amount': {
      if (has(t, RE.agent)) return { intent: 'agent' };
      if (has(t, RE.cancel)) return { intent: 'cancel' };
      const n = parseAmount(text);
      if (n) return { intent: 'amount', value: Math.round(n * 100) / 100 };
      if (has(t, RE.other)) return { intent: 'other_amount' };
      return { intent: 'unclear' };
    }
    case 'reason':
      if (has(t, RE.agent)) return { intent: 'agent' };
      if (has(t, RE.cancel)) return { intent: 'cancel' };
      if (has(t, RE.bank)) return { intent: 'reason', value: 'banco' };
      if (has(t, RE.family)) return { intent: 'reason', value: 'familia' };
      if (has(t, RE.shop)) return { intent: 'reason', value: 'loja' };
      if (has(t, RE.other)) return { intent: 'reason', value: 'outro' };
      return { intent: 'unclear' };
    case 'reason_other':
      // any text is the reason; the bank match is checked by the app
      return { intent: 'reason_text', value: String(text).trim() };
    default:
      // read-back, password, done...: decisions are buttons
      if (has(t, RE.agent)) return { intent: 'agent' };
      if (has(t, RE.cancel)) return { intent: 'cancel' };
      if (has(t, RE.no)) return { intent: 'no' };
      if (has(t, RE.yes)) return { intent: 'yes' };
      return { intent: 'unclear' };
  }
}
