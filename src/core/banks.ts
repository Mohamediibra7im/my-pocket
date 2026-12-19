// Egyptian banks, wallets and payment apps: a short name on the brand's colour (not the logo),
// so a card or wallet is recognised at a glance. Colours are close to each brand's own.

export type BankMark = { key: string; label: string; text: string; hex: string; aliases: string[] };

const bank = (key: string, label: string, text: string, hex: string, ...aliases: string[]): BankMark => ({
  key,
  label,
  text,
  hex,
  aliases: [label, ...aliases],
});

export const banks: BankMark[] = [
  bank('nbe', 'National Bank of Egypt', 'NBE', '#00704A', 'NBE', 'Ahly', 'Al Ahly', 'البنك الأهلي', 'الاهلي', 'الأهلي'),
  bank('banquemisr', 'Banque Misr', 'BM', '#A6192E', 'Misr', 'بنك مصر', 'BM'),
  bank('cib', 'CIB', 'CIB', '#1B4B91', 'Commercial International Bank', 'التجاري الدولي'),
  bank('qnb', 'QNB', 'QNB', '#5F2167', 'QNB Alahli', 'QNB Egypt', 'كيو ان بي'),
  bank('bdc', 'Banque du Caire', 'BDC', '#0055A5', 'BDC', 'Cairo Bank', 'بنك القاهرة'),
  bank('aaib', 'Arab African International Bank', 'AAIB', '#0D4C92', 'AAIB', 'Arab African', 'العربي الأفريقي', 'العربي الافريقي'),
  bank('hsbc', 'HSBC', 'HSBC', '#DB0011', 'إتش إس بي سي'),
  bank('alexbank', 'Alex Bank', 'ALEX', '#E2001A', 'Alexbank', 'Bank of Alexandria', 'بنك الإسكندرية', 'بنك الاسكندرية'),
  bank('adib', 'ADIB', 'ADIB', '#00703C', 'Abu Dhabi Islamic Bank', 'مصرف أبوظبي الإسلامي'),
  bank('faisal', 'Faisal Islamic Bank', 'FIB', '#006837', 'Faisal', 'بنك فيصل', 'فيصل'),
  bank('enbd', 'Emirates NBD', 'ENBD', '#072447', 'ENBD', 'الإمارات دبي'),
  bank('mashreq', 'Mashreq', 'MQ', '#F26522', 'Mashreq Neo', 'e&Mashreq', 'المشرق'),
  bank('creditagricole', 'Crédit Agricole', 'CA', '#007A5E', 'Credit Agricole', 'كريدي أجريكول'),
  bank('hdb', 'Housing & Development Bank', 'HDB', '#00843D', 'HDB', 'التعمير والإسكان', 'التعمير والاسكان'),
  bank('suezcanal', 'Suez Canal Bank', 'SCB', '#003F7D', 'قناة السويس'),
  bank('attijariwafa', 'Attijariwafa Bank', 'AWB', '#F39200', 'Attijariwafa', 'التجاري وفا'),
  bank('nbk', 'National Bank of Kuwait', 'NBK', '#003DA5', 'NBK', 'الكويت الوطني'),
  bank('albaraka', 'Al Baraka Bank', 'ABE', '#9C7A2B', 'Al Baraka', 'البركة'),
  bank('fab', 'FAB Misr', 'FAB', '#1E3C78', 'First Abu Dhabi Bank', 'أبوظبي الأول'),
  bank('aib', 'Arab Investment Bank', 'AIB', '#0B6E4F', 'aiBANK', 'بنك الاستثمار العربي'),
  bank('saib', 'SAIB', 'SAIB', '#003B71', 'Société Arabe Internationale de Banque'),
  bank('midbank', 'Midbank', 'MID', '#1C3F94', 'ميد بنك'),
  bank('egbank', 'EGBank', 'EG', '#E4002B', 'Egyptian Gulf Bank', 'البنك المصري الخليجي'),
  bank('abk', 'ABK Egypt', 'ABK', '#00539F', 'Al Ahli Bank of Kuwait', 'الأهلي الكويتي'),
  bank('agricultural', 'Agricultural Bank of Egypt', 'ABE', '#3A7D22', 'البنك الزراعي'),
  bank('idb', 'Industrial Development Bank', 'IDB', '#0E5A8A', 'بنك التنمية الصناعية'),
  bank('instapay', 'InstaPay', 'IPN', '#4B2A85', 'IPN', 'انستاباي', 'إنستاباي'),
  bank('telda', 'Telda', 'telda', '#121212', 'تيلدا'),
  bank('fawry', 'Fawry', 'fawry', '#FFC20E', 'MyFawry', 'فوري'),
  bank('wepay', 'WE Pay', 'WE', '#5B2D86', 'WE Pay', 'WEPay', 'وي باي'),
  bank('valu', 'valU', 'valU', '#1A1A1A', 'فاليو'),
];

const byKey = new Map(banks.map((b) => [b.key, b]));
export const bankByKey = (key: string | null | undefined) => (key ? byKey.get(key) : undefined);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[^a-z0-9\u0600-\u06FF&]+/g, ' ')
    .trim();

/** The bank, wallet or payment app a card or wallet's name refers to ("QNB debit" → qnb). */
export function matchBank(name: string | null | undefined): string | null {
  if (!name) return null;
  const text = ` ${norm(name)} `;
  let best: { key: string; length: number } | null = null;
  for (const b of banks) {
    for (const alias of b.aliases) {
      const a = norm(alias);
      // Whole words only, longest alias wins ("Al Ahly Bank of Kuwait" is ABK, not NBE).
      if (a && text.includes(` ${a} `) && (!best || a.length > best.length)) best = { key: b.key, length: a.length };
    }
  }
  return best?.key ?? null;
}

// A wallet number's prefix tells its network, which has a brand icon.
const walletBrands: Record<string, string> = { '010': 'vodafone', '011': 'etisalat', '012': 'orange', '015': 'wepay' };

/** The icon for a card or wallet: its bank from the name, or a wallet's network from its number. */
export function sourceIconKey(name: string | null | undefined, identifier: string | null | undefined): string | null {
  const bankKey = matchBank(name);
  if (bankKey) return bankKey;
  const digits = identifier?.replace(/\D/g, '') ?? '';
  return digits.length >= 10 ? (walletBrands[`0${digits.slice(-10, -8)}`] ?? null) : null;
}
