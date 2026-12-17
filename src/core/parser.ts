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
 * Reads an SMS or app notification. Bank-agnostic: a message counts only if it
 * mentions one of the user's source identifiers. Anything unclear is left null
 * so the transaction lands in "Review" instead of being guessed.
 */
export function parseMessage(rawText: string, sources: SourceKey[]): ParsedMessage | null {
  const text = normalizeDigits(rawText);
  const source = sources.find((s) => identifierRegex(s.identifier).test(text));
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

function identifierRegex(identifier: string): RegExp {
  const digits = identifier.replace(/\D/g, '');
  // Wallet numbers may be written as 010…, 10… or +2010…
  const core = digits.length >= 10 ? `(?:\\+?20|0)?${digits.slice(-10)}` : digits;
  return new RegExp(`(?<!\\d)${core}(?!\\d)`);
}

const NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)';
const CUR = `(?<![${L}])(?:EGP|L\\.?E\\.?|جنيه(?:ا)?|ج\\.?\\s?م\\.?)(?![${L}])`;
const amountRegex = new RegExp(`${CUR}\\s*${NUM}|${NUM}\\s*${CUR}`, 'gi');
const balanceWords = ['رصيد', 'المتاح', 'balance', 'available'];

function findAmount(text: string): number | null {
  for (const m of text.matchAll(amountRegex)) {
    if (!isBalance(text, m.index!)) return toPiasters(m[1] ?? m[2]);
  }
  return null;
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

const strongOut = ['debited', 'خصم', 'سحب', 'withdraw', 'تحويل صادر'];
const strongIn = ['credited', 'إيداع', 'ايداع', 'استلام', 'received', 'deposit', 'تحويل وارد'];
const weakOut = ['purchase', 'spent', 'paid', 'sent', 'شراء', 'دفع', 'مدين'];
const weakIn = ['credit', 'إضافة', 'اضافة', 'دائن'];

function hasWord(text: string, words: string[]): boolean {
  return words.some((w) =>
    new RegExp(`(?<![${L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![${L}])`).test(text),
  );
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
  `(?:(?<![${L}])(?:at|from|to)(?![${L}])|لدى|عند|إلى)\\s+(.+?)` +
    `(?=\\s+(?:on|at|to|from|في|بتاريخ|يوم|من)(?:\\s|$)|[,،\\n]|\\.(?:\\s|$)|\\s+\\d|$)`,
  'i',
);

function findMerchant(text: string): string | null {
  const name = text.match(merchantRegex)?.[1]?.trim().slice(0, 40);
  return name || null;
}
