export type Direction = 'in' | 'out';

/** A card's last 4 digits or a wallet phone number, tied to one source. */
export type SourceKey = { sourceId: number; identifier: string };

export type ParsedMessage = {
  sourceId: number;
  /** Money is kept in piasters (whole numbers) so sums never drift. */
  amountPiasters: number | null;
  direction: Direction | null;
  merchant: string | null;
  needsReview: boolean;
};

// Letters we treat as word characters (Latin + Arabic), instead of \p{L}.
const L = 'A-Za-z\\u0600-\\u06FF';

/**
 * Reads an SMS or app notification. Bank-agnostic: a message counts if it mentions one of the
 * user's source identifiers, or (wallets) comes from that wallet's sender: a wallet's "sent"
 * message names the other person's number, never yours. Anything unclear is left null so the
 * transaction lands in "Review" instead of being guessed.
 */
export function parseMessage(rawText: string, sources: SourceKey[], from: string | null = null): ParsedMessage | null {
  const text = normalizeDigits(rawText);
  if (notDone.test(text)) return null;
  const source = sources.find((s) => identifierRegex(s.identifier).test(text)) ?? walletBySender(from, sources);
  if (!source) return null;
  const amountPiasters = findAmount(text);
  const direction = findDirection(text);
  return {
    sourceId: source.sourceId,
    amountPiasters,
    direction,
    merchant: findMerchant(text),
    needsReview: amountPiasters === null || direction === null,
  };
}

function normalizeDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.') // Arabic decimal separator
    .replace(/٬/g, ','); // Arabic thousands separator
}

// Failed or pending operations: no money moved, so they never count.
const notDone =
  /لا يوجد رصيد|enough balance|غير صحيح|تم رفض|طلب سحب|للتأكيد|declined|insufficient|\bOTP\b|رمز التحقق/i;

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

function findAmount(text: string): number | null {
  for (const m of text.matchAll(amountRegex)) {
    if (!isBalance(text, m.index!)) return toPiasters(m[1] ?? m[2]);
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

const strongOut = [
  'debited',
  'خصم',
  'سحب',
  'withdraw',
  'تحويل صادر',
  'تم تحويل', // Vodafone Cash: "تم تحويل … لرقم …"
  'تنفيذ تحويل', // Banque du Caire: "تم تنفيذ تحويل لحظي من حسابكم …"
  'من حسابكم',
  'transfer sent', // QNB InstaPay
  'successful transaction', // QNB card: "had a Successful transaction of EGP …"
  'transferred to', // Vodafone Cash in English
  'recharged',
  'تم شحن', // mobile top-up paid from the wallet
];
const strongIn = [
  'credited',
  'إيداع',
  'ايداع',
  'استلام',
  'إستلام',
  'استقبال',
  'إستقبال', // Banque du Caire: "تم إستقبال تحويل لحظي إلى حسابكم …"
  'إلى حسابكم',
  'الى حسابكم',
  'received',
  'deposit',
  'تحويل وارد',
];
const weakOut = ['purchase', 'spent', 'paid', 'sent', 'شراء', 'دفع', 'مدين'];
const weakIn = ['credit', 'إضافة', 'اضافة', 'دائن'];

function hasWord(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(?<![${L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![${L}])`).test(text));
}

function findDirection(text: string): Direction | null {
  const lower = text.toLowerCase();
  return (
    decide(hasWord(lower, strongOut), hasWord(lower, strongIn)) ??
    decide(hasWord(lower, weakOut), hasWord(lower, weakIn))
  );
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
