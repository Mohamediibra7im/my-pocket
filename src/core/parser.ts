export type Direction = 'in' | 'out';

/** A card's last 4 digits or a wallet phone number, tied to one source. */
export type SourceKey = { sourceId: number; identifier: string };

export type ParsedMessage = {
  sourceId: number;
  /** Money is kept in piasters (whole numbers) so sums never drift. */
  amountPiasters: number | null;
  direction: Direction | null;
  /** What sending it cost on top of the amount, when the bank's message leaves that out (see instapayFee); else 0. */
  feePiasters: number;
  merchant: string | null;
  needsReview: boolean;
  /** From a bank's app, and either the card or the payment itself is a guess: only you can confirm it. */
  guessed: boolean;
};

// Letters we treat as word characters (Latin + Arabic), instead of \p{L}.
const L = 'A-Za-z\\u0600-\\u06FF';

/**
 * Reads an SMS or app notification. Bank-agnostic: a message counts if it mentions one of the
 * user's source identifiers, or (wallets) comes from that wallet's sender: a wallet's "sent"
 * message names the other person's number, never yours; ads from that sender are skipped. Anything
 * unclear is left null so the transaction lands in "Review" instead of being guessed.
 * `appCards`: for a notification from a bank's own app, your cards at that bank. It rarely names the card.
 */
export function parseMessage(
  rawText: string,
  sources: SourceKey[],
  from: string | null = null,
  appCards: SourceKey[] = [],
): ParsedMessage | null {
  const text = normalizeDigits(rawText);
  if (notDone.test(text)) return null;
  const named = sources.find((s) => identifierRegex(s.identifier).test(text));
  const source = named ?? appCards[0] ?? walletBySender(from, sources);
  if (!source) return null;
  // Wallets also text ads from the same sender: without your number, it has to read like a payment.
  // Your bank's own app may use words we don't know: unless it's an offer, that waits for review.
  const unknown = !mentionsPayment(text) && (appCards.length === 0 || maybeOffer.test(text));
  if (!named && (isAd(text) || unknown)) return null;
  const { amountPiasters, direction, feePiasters } = readMoney(text);
  // Bank apps and wallets also announce offers and news. With no amount, only an operation's number or
  // your new balance shows it was a payment; an app's always has its amount.
  if (!named && amountPiasters === null && (appCards.length > 0 || !receipt.test(text))) return null;
  return {
    sourceId: source.sourceId,
    amountPiasters,
    direction,
    feePiasters,
    merchant: findMerchant(text),
    needsReview: amountPiasters === null || direction === null,
    guessed: !named && appCards.length > 0 && (appCards.length > 1 || maybeOffer.test(text)),
  };
}

/** The amount, which way it went, and the fee the message leaves out. Unclear parts stay null. */
function readMoney(text: string) {
  const amountPiasters = findAmount(text);
  const direction = mentionsCode.test(text) || maybeNotPaid.test(text) || isAd(text) ? null : findDirection(text);
  const charged = direction === 'out' && amountPiasters !== null && instapay.test(text) && !saysFee.test(text);
  return { amountPiasters, direction, feePiasters: charged ? instapayFee(amountPiasters) : 0 };
}

// InstaPay, by any of its names: "IPN transfer sent", "تحويل لحظي".
const instapay = /\bIPN\b|instapay|تحويل لحظي|[إا]نستاباي/i;
export const isInstapay = (rawText: string | null) => instapay.test(rawText ?? '');
/** Money sent from one person to another, not a purchase: a bank or wallet transfer. */
export const isTransfer = (rawText: string | null) =>
  isInstapay(rawText) || /transfer|\bsent\b|\breceived\b|تحويل|حوالة|[إا]رسال|[إا]ستلام|استقبال/i.test(rawText ?? '');
// The message already says what it cost.
const saysFee = /رسوم|مصاريف|عمولة|\bfees?\b|\bcharges?\b|commission/i;

/**
 * What InstaPay charges whoever sends a transfer: 0.1% of it, rounded up to a piaster (812.34 costs 0.82),
 * never under 0.50 EGP or over 20 EGP
 * (announced 25 March 2025, in force since 1 April 2025). Banks' messages give the amount without it.
 */
export const instapayFee = (amountPiasters: number) => Math.min(2000, Math.max(50, Math.ceil(amountPiasters / 1000)));

/**
 * One side of a transfer between banks, whoever's account it names: its reference, the amount moved,
 * which way, and the sender's fee. Null unless all of it is clear.
 */
export function transferLeg(rawText: string) {
  const text = normalizeDigits(rawText);
  const ref = messageRef(rawText);
  if (!ref || notDone.test(text)) return null;
  const { amountPiasters, direction, feePiasters } = readMoney(text);
  return amountPiasters !== null && direction ? { ref, amount: amountPiasters, direction, fee: feePiasters } : null;
}

/**
 * The fee inside a saved amount: 0 when the message has none, or the amount was saved without it.
 * Up to 31 December 2026 the fee was rounded to the nearest piaster, so it can be one less.
 */
export function feeInside(rawText: string | null, amountPiasters: number | null): number {
  const { amountPiasters: sent, feePiasters } = readMoney(normalizeDigits(rawText ?? ''));
  if (sent === null || amountPiasters === null || feePiasters === 0) return 0;
  const inside = amountPiasters - sent;
  return inside === feePiasters || (inside > 0 && inside === feePiasters - 1) ? inside : 0;
}

/**
 * Whether a message saved as `saved` can be a payment of `paid`: the same amount, or that and InstaPay's
 * fee. A bank's app gives the two as one number ("You sent an IPN transfer for EGP 300.5").
 */
export const canBePayment = (rawText: string | null, saved: number, paid: number) =>
  saved === paid || (isInstapay(rawText) && saved === paid + instapayFee(paid));

/**
 * About the same amount: 300 typed for a debt, 301.84 taken by the bank. Within 2%, and never less than
 * 2 EGP either way. Only ever a reason to ask, never to decide.
 */
export const nearPayment = (saved: number, paid: number) => Math.abs(saved - paid) <= Math.max(200, paid / 50);

function normalizeDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.') // Arabic decimal separator
    .replace(/٬/g, ','); // Arabic thousands separator
}

// Failed or pending operations: no money moved, so they never count.
const notDone =
  /لا يوجد رصيد|رصيد غير كاف|enough balance|غير صحيح|تم رفض|مرفوضة|لم تتم العملية|لم تكتمل|فشلت|تعذر|طلب سحب|للتأكيد|declined|insufficient|unsuccessful|\bfailed\b|\bOTP\b|رمز التحقق/i;

// A code to approve a payment (not made yet), or a real payment that ends with "never share your
// code". Can't tell which, so its direction stays unknown and it waits for review.
const mentionsCode =
  /verification code|one.?time (?:password|code|pin)|passcode|كود التفعيل|كود التحقق|رمز التفعيل|رمز التأكيد/i;

// A request, or a bill that's only due: maybe nothing moved, maybe it's the footer of a real payment. Review decides.
const maybeNotPaid =
  /طلب (?:تحويل|دفع)|payment request|مستحق|الحد الأدنى للسداد|كشف حساب|\bdue (?:on|by|date)\b|minimum payment|e-?statement/i;

// Gifts, offers and prize draws. "خصم" is also a discount and "سحب" a draw, so these outrank the payment words.
const adWords =
  /مبروك|كسبت|[إا]كسب|هديتك|هدايا|ستمتع|ستمتاع|[بل]عرض|ه[ينت]رجعلك|مستنياك|عروض|بمناسبة|سحب على|خصم\s*(?:\d+\s*[%٪]|يصل|حتى|لحد)|[%٪]\s*خصم|congratulations|you(?:'ve| have)? won|win up to|\d\s*% (?:off|discount)/i;
// An app's offer can use a payment's words ("when you've spent", "your next purchase"), but so can a real
// payment ("you earned 5 points"). Review decides.
const maybeOffer =
  /\b(?:get|earn(?:ed)?|win|invite|offers?|up to|less than|when you|if you|every time|don'?t miss|(?:first|next) (?:deposit|purchase|payment|order|transfer))\b|(?<![\u0600-\u06FF])(?:احصل|وفر|لحد|[إا]دعو|عرض)(?![\u0600-\u06FF])/i;
// What only a real operation has: its number, or your balance after it.
const receipt = /رقم (?:العملية|المعاملة)|رصيد(?:ك| حسابك)|\bref(?:erence)?\b|transaction (?:id|no|number)|current .{0,30}balance/i;
const isAd = (text: string) => adWords.test(text) && !receipt.test(text);

/** An ad from the wallet's sender. Earlier versions put these in Review. */
export const isWalletAd = (rawText: string, identifier: string) => {
  const text = normalizeDigits(rawText);
  return isAd(text) && !identifierRegex(identifier).test(text);
};

// The number a bank gives one operation. A move between two of your cards has the same one in both banks' messages.
const refRegex =
  /(?:\bref(?:erence)?\b\.?(?:\s?(?:no|number|id)\b\.?)?|transaction (?:id|no|number)|رقم (?:العملية|المعاملة|المرجع))\s*[#:]?\s*([a-z0-9]{6,})/i;

/** An operation's reference, in lower case; null when the message has none. */
export function messageRef(rawText: string): string | null {
  const ref = normalizeDigits(rawText).match(refRegex)?.[1];
  // Letters alone are a word ("Ref: your request"), not a number.
  return ref && /\d/.test(ref) ? ref.toLowerCase() : null;
}

// Wallet SMS senders and the mobile prefix of the wallets they belong to.
const walletSenders: { sender: RegExp; prefix: string }[] = [
  { sender: /vf.?cash|vodafone.?cash/i, prefix: '010' },
  { sender: /(e&|et|etisalat).?(money|cash)/i, prefix: '011' },
  { sender: /orange.?(cash|money)/i, prefix: '012' },
  { sender: /we.?pay/i, prefix: '015' },
];

/** The one wallet (by its number's prefix) that a wallet sender's message belongs to. */
function walletBySender(from: string | null, sources: SourceKey[]): SourceKey | undefined {
  const prefix = from ? walletSenders.find((w) => w.sender.test(from))?.prefix : undefined;
  if (!prefix) return undefined;
  const wallets = sources.filter((s) => {
    const digits = s.identifier.replace(/\D/g, '');
    return digits.length >= 10 && `0${digits.slice(-10)}`.startsWith(prefix);
  });
  return wallets.length === 1 ? wallets[0] : undefined;
}

function identifierRegex(identifier: string): RegExp {
  const digits = identifier.replace(/\D/g, '');
  // Wallet numbers may be written as 010…, 10… or +2010…
  const core = digits.length >= 10 ? `(?:\\+?20|0)?${digits.slice(-10)}` : digits;
  return new RegExp(`(?<!\\d)${core}(?!\\d)`);
}

const NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)';
const CUR = `(?<![${L}])(?:EGP|L\\.?E\\.?|جنيه(?:ا)?|جنية|ج\\.?(?:\\s?م\\.?)?)(?![${L}])`;
const amountRegex = new RegExp(`${CUR}\\s*${NUM}|${NUM}\\s*${CUR}`, 'gi');
const balanceWords = ['رصيد', 'المتاح', 'balance', 'available'];

// No currency next to it: "… وخصم 25.50 من محفظتك", "بمبلغ 300".
const bareAmount = new RegExp(`(?:خصم|مبلغ|بمبلغ)\\s*${NUM}`);

// The most an offer gives ("cashback up to 100 EGP"), often at the end of a real payment's message.
const upTo = /(?:لحد|حتى|يصل [إا]لى|\bup to)\s*$/i;

function findAmount(text: string): number | null {
  for (const m of text.matchAll(amountRegex)) {
    if (!isBalance(text, m.index!) && !upTo.test(text.slice(0, m.index!))) return toPiasters(m[1] ?? m[2]);
  }
  const bare = text.match(bareAmount);
  return bare ? toPiasters(bare[1]) : null;
}

/** A balance keyword between the start of this sentence and the amount. */
function isBalance(text: string, start: number): boolean {
  const before = text.slice(0, start);
  // A sentence ends at a newline, an Arabic comma, or a "." followed by whitespace (not a decimal point).
  const breaks = [...before.matchAll(/\n|،|\.(?=\s)/g)];
  const from = breaks.length ? breaks[breaks.length - 1].index! + 1 : 0;
  const lead = before.slice(from).toLowerCase();
  return balanceWords.some((w) => lead.includes(w));
}

function toPiasters(num: string): number {
  const [pounds, fraction = ''] = num.replace(/,/g, '').split('.');
  return Number(pounds) * 100 + Number(fraction.padEnd(2, '0'));
}

// Words that say which way the money went. The strong ones win: "refunded for your purchase" is money in.
const strongOut = [
  'debited',
  'deducted',
  'withdraw',
  'withdrawal',
  'withdrawn',
  'withdrew',
  'cash out',
  'transfer sent', // QNB InstaPay
  'outgoing transfer',
  'transferred to', // Vodafone Cash in English
  'transferred from your',
  'successful transaction', // QNB card: "had a Successful transaction of EGP …"
  'recharged',
  'خصم',
  'الخصم',
  'سحب',
  'السحب',
  'سحبت',
  'تحويل صادر',
  'حوالة صادرة',
  'تم تحويل', // Vodafone Cash: "تم تحويل … لرقم …"
  'تنفيذ تحويل', // Banque du Caire: "تم تنفيذ تحويل لحظي من حسابكم …"
  'تم إرسال',
  'تم ارسال',
  'من حسابك',
  'من حسابكم',
  'من محفظتك',
  'من بطاقتك',
  'تم شحن', // mobile top-up paid from the wallet
];
const strongIn = [
  'credited',
  'received',
  'deposit',
  'deposited',
  'incoming transfer',
  'refund',
  'refunded',
  'reversed',
  'reversal',
  'إيداع',
  'ايداع',
  'الإيداع',
  'الايداع',
  'استلام',
  'إستلام',
  'استلمت',
  'استقبال',
  'إستقبال', // Banque du Caire: "تم إستقبال تحويل لحظي إلى حسابكم …"
  'إلى حسابك',
  'الى حسابك',
  'إلى حسابكم',
  'الى حسابكم',
  'لحسابك',
  'لحسابكم',
  'إلى محفظتك',
  'الى محفظتك',
  'تحويل وارد',
  'حوالة واردة',
  'استرداد',
  'استرجاع',
];
const weakOut = [
  'purchase',
  'purchased',
  'spent',
  'paid',
  'sent',
  'charged',
  'used at',
  'successful payment',
  'payment successful',
  'شراء',
  'الشراء',
  'اشتريت',
  'مشتريات',
  'دفع',
  'تم الدفع',
  'دفعت',
  'سداد فاتورة',
  'مدين',
];
const weakIn = ['credit', 'salary', 'payroll', 'إضافة', 'اضافة', 'أضيف', 'اضيف', 'راتب', 'الراتب', 'مرتب', 'دائن'];
// A payment, but not which way: it waits for review.
const unclear = [
  'transaction',
  'transfer',
  'transferred',
  'payment',
  'instapay',
  'ipn',
  'pos',
  'atm',
  'installment',
  'top up',
  'top-up',
  'cashback',
  'تحويل',
  'التحويل',
  'حوالة',
  'الدفع',
  'سداد',
  'السداد',
  'تسديد',
  'قسط',
  'فاتورة',
  'انستاباي',
  'إنستاباي',
  'كاش باك',
];

/** Whole words only, though Arabic may join "and" to the front: "وخصم". */
function hasWord(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(?<![${L}])و?${w}(?![${L}])`).test(text));
}

const mentionsPayment = (text: string) =>
  hasWord(text.toLowerCase(), [...strongOut, ...strongIn, ...weakOut, ...weakIn, ...unclear]);

function findDirection(text: string): Direction | null {
  // The card's type isn't a direction: "credit card purchase".
  const lower = text.toLowerCase().replace(/\b(?:credit|debit) card/g, 'card');
  const out = hasWord(lower, strongOut);
  const inbound = hasWord(lower, strongIn);
  // Strong words on both sides: unclear, and the weak ones don't get to settle it.
  if (out || inbound) return decide(out, inbound);
  return decide(hasWord(lower, weakOut), hasWord(lower, weakIn));
}

function decide(out: boolean, inbound: boolean): Direction | null {
  if (out && !inbound) return 'out';
  if (inbound && !out) return 'in';
  return null;
}

const merchantRegex = new RegExp(
  `(?:(?<![${L}])(?:at|from|to)(?![${L}])|@|لدى|عند|إلى|بإسم|باسم)\\s*(.+?)` +
    `(?=\\s+(?:on|at|to|from|في|بتاريخ|يوم|من)(?:\\s|$)|[,،\\n]|\\.(?:\\s|$)|\\s+\\d|$)`,
  'i',
);

function findMerchant(text: string): string | null {
  const name = text.match(merchantRegex)?.[1]?.trim().slice(0, 40);
  // "from 1234" (an account number) or "إلى حسابكم" is not a place.
  if (!name || !new RegExp(`[${L}]`).test(name) || /^حساب/.test(name)) return null;
  return name;
}
