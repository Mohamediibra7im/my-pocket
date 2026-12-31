import { feeInside, instapayFee, messageRef, parseMessage, SourceKey, transferLeg } from './parser';

// Message shapes are illustrative. Replace with real (anonymised) samples from each bank/wallet.
const sources: SourceKey[] = [
  { sourceId: 1, identifier: '3906' },
  { sourceId: 2, identifier: '01012345678' },
];

test('ignores a message that mentions none of my sources', () => {
  expect(parseMessage('Your OTP is 4822. Do not share it.', sources)).toBeNull();
});

test('reads an Arabic card purchase', () => {
  expect(
    parseMessage('تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR MAADI يوم 17/12', sources),
  ).toEqual({
    sourceId: 1,
    amountPiasters: 15000,
    direction: 'out',
    feePiasters: 0,
    merchant: 'CARREFOUR MAADI',
    needsReview: false,
    guessed: false,
  });
});

test('reads an English salary credit with a thousands separator', () => {
  const r = parseMessage(
    'Your account **3906 has been credited with EGP 13,000.00 on 20/01. Available balance EGP 13,250.40',
    sources,
  )!;
  expect(r.amountPiasters).toBe(1300000);
  expect(r.direction).toBe('in');
});

test('skips the balance even when it comes first', () => {
  const r = parseMessage('رصيدك المتاح 2,500 جنيه. تم سحب 300 جنيه من البطاقة 3906', sources)!;
  expect(r.amountPiasters).toBe(30000);
  expect(r.direction).toBe('out');
});

test('understands Arabic-Indic digits', () => {
  const r = parseMessage('تم خصم ٢٥٠٫٥٠ ج.م من البطاقة ٣٩٠٦', sources)!;
  expect(r.sourceId).toBe(1);
  expect(r.amountPiasters).toBe(25050);
});

test('matches a wallet number written with the country code', () => {
  const r = parseMessage('Received EGP 500 from AHMED to wallet +201012345678', sources)!;
  expect(r.sourceId).toBe(2);
  expect(r.direction).toBe('in');
  expect(r.merchant).toBe('AHMED');
});

test('does not match the last four digits inside a longer number', () => {
  expect(parseMessage('Ref 139060 debited EGP 20', sources)).toBeNull();
});

test('a credit card purchase is still money out', () => {
  const r = parseMessage('Your credit card ending 3906 was debited with EGP 99.99 at NETFLIX.COM', sources)!;
  expect(r.direction).toBe('out');
  expect(r.amountPiasters).toBe(9999);
  expect(r.merchant).toBe('NETFLIX.COM');
});

test('asks for review when the direction is unclear', () => {
  const r = parseMessage('Card 3906 transaction of EGP 75 at UBER', sources)!;
  expect(r.direction).toBeNull();
  expect(r.needsReview).toBe(true);
});

test('asks for review when there is no amount with a currency', () => {
  const r = parseMessage('Card 3906 was debited', sources)!;
  expect(r.amountPiasters).toBeNull();
  expect(r.needsReview).toBe(true);
});

// Real formats (Dec 2026), with made-up numbers and names.
describe('Egyptian bank and wallet formats', () => {
  const mine: SourceKey[] = [
    { sourceId: 10, identifier: '5512' }, // QNB debit card
    { sourceId: 11, identifier: '7301' }, // QNB account (InstaPay)
    { sourceId: 12, identifier: '0398' }, // Banque du Caire account
    { sourceId: 13, identifier: '01098765432' }, // Vodafone Cash
  ];

  test('QNB card purchase is money out, at the place after @, balance skipped', () => {
    const m = parseMessage(
      'Your Debit Card **5512 had a Successful transaction of EGP 250.00 @ATM-3-EL-TAYARAN-BR-1520,your available bal.EGP1,204.50 for lost/stolen card call 19700',
      mine,
    );
    expect(m).toMatchObject({ sourceId: 10, amountPiasters: 25000, direction: 'out', merchant: 'ATM-3-EL-TAYARAN-BR-1520' });
  });

  test('QNB InstaPay received and sent', () => {
    expect(
      parseMessage('IPN transfer received with amount of EGP 400.00 on 7301 on 12/18 at 10:12 PM. Ref# 1a2b3c4d. For more details call 19700.', mine),
    ).toMatchObject({ sourceId: 11, amountPiasters: 40000, direction: 'in' });
    const sent = parseMessage(
      'IPN transfer sent with amount of EGP 1500.00 from 7301 on 12/18 at 09:40 AM. Ref# 9f8e7d6c. For more details call 19700.',
      mine,
    );
    expect(sent).toMatchObject({ sourceId: 11, amountPiasters: 150000, direction: 'out', merchant: null });
  });

  test('Banque du Caire instant transfers both ways', () => {
    expect(
      parseMessage('تم تنفيذ تحويل لحظي من حسابكم 0398 بمبلغ 2,350.00 جم في 14:05 يوم 18/12/26 رقم المعاملة ab12cd34 للمزيد أتصل ب 16990', mine),
    ).toMatchObject({ sourceId: 12, amountPiasters: 235000, direction: 'out' });
    expect(
      parseMessage('تم إستقبال تحويل لحظي إلى حسابكم 0398 بمبلغ 600.00 جم من سارة علي في 11:30 يوم 18/12/26 رقم المعاملة 5e6f7a8b للمزيد أتصل ب 16990', mine),
    ).toMatchObject({ sourceId: 12, amountPiasters: 60000, direction: 'in' });
  });

  test('Vodafone Cash send names the other number, so the sender decides the wallet', () => {
    const text =
      'تم تحويل 300 جنيه لرقم 01122334455 مصاريف الخدمة 1 جنيه رصيد حسابك فى فودافون كاش الحالي 850.25.\nتاريخ العملية 10:00 18-12-26 :';
    expect(parseMessage(text, mine)).toBeNull();
    expect(parseMessage(text, mine, 'VF-Cash')).toMatchObject({ sourceId: 13, amountPiasters: 30000, direction: 'out' });
  });

  test('Vodafone Cash receive mentions my wallet number', () => {
    const m = parseMessage(
      'تم استلام مبلغ 75.50 جنيه من رقم 01233445566 المسجل بإسم Ahmed Samir على رقم محفظتك  01098765432.\nرصيدك الحالي: 925.75 جنيه',
      mine,
    );
    expect(m).toMatchObject({ sourceId: 13, amountPiasters: 7550, direction: 'in' });
  });

  test('a wallet sender with two wallets of that network is left alone', () => {
    const two: SourceKey[] = [...mine, { sourceId: 14, identifier: '01011112222' }];
    expect(parseMessage('تم تحويل 50 جنيه لرقم 01122334455', two, 'VF-Cash')).toBeNull();
  });
});

describe('more wallet messages', () => {
  const mine: SourceKey[] = [{ sourceId: 13, identifier: '01098765432' }];

  test('English Vodafone Cash transfer and recharge are money out', () => {
    expect(
      parseMessage(
        '200  L.E were successfully transferred to 01122334455 the transfer fee is 1 LE, your current Vodafone Cash balance is 40.50 L.E.',
        mine,
        'VF-Cash',
      ),
    ).toMatchObject({ amountPiasters: 20000, direction: 'out' });
    expect(
      parseMessage('25.5 L.E was successfully recharged to your mobile balance; your current Vodafone Cash balance is 9.99 LE', mine, 'VF-Cash'),
    ).toMatchObject({ amountPiasters: 2550, direction: 'out' });
  });

  test('cash withdrawal with a short currency, and a top-up with a bare amount', () => {
    expect(parseMessage('تم سحب 1500.5 ج بنجاح. رصيد حسابك في فودافون  كاش الحالي 300.00 جنيه.', mine, 'VF-Cash')).toMatchObject({
      amountPiasters: 150050,
      direction: 'out',
    });
    expect(
      parseMessage('تم شحن رصيد موبايلك ب 20 بنجاح وخصم 22.80 من محفظتك شاملة الضريبة; رصيد حسابك في فودافون كاش الحالي 15.00.', mine, 'VF-Cash'),
    ).toMatchObject({ amountPiasters: 2280, direction: 'out' });
  });

  test('failed, refused or only requested operations are ignored', () => {
    for (const text of [
      'لا يوجد رصيد كاف في حسابك. يمكنك تحويل 1200 جنية فقط بعد خصم 1 ج رسوم تحويل; رقم العملية 123456789012',
      "You don't have enough balance, you can only transfer 50 L.E after deducting the 1 L.E service fee.",
      'الرقم السري غير صحيح برجاء اعادة المحاولة',
      'تم طلب سحب مبلغ 1500.5 جنيه من حساب فودافون كاش. للتأكيد اطلب #9*9*',
    ]) {
      expect(parseMessage(text, mine, 'VF-Cash')).toBeNull();
    }
    expect(parseMessage('تم رفض البطاقة المنتهية بـ 3906 لعدم وجود رصيد كافي.', [{ sourceId: 1, identifier: '3906' }])).toBeNull();
  });
});

test('a purchase waiting for a code is never counted by itself', () => {
  for (const text of [
    'Your verification code is 482913 for a purchase of EGP 500 with card 3906',
    'Use one-time password 482913 to confirm your purchase of EGP 500, card 3906',
    'كود التفعيل 482913 لإتمام شراء بمبلغ 500 جنيه بالبطاقة 3906',
  ]) {
    expect(parseMessage(text, sources)!.direction).toBeNull();
  }
});

test('a refund is not spending', () => {
  expect(parseMessage('EGP 100 refunded to card 3906 for your purchase at NOON', sources)!.direction).toBe('in');
  expect(parseMessage('تم استرداد مبلغ 100 جنيه من عملية شراء بالبطاقة 3906', sources)!.direction).toBe('in');
});

describe('wallet ads and payment words', () => {
  const mine: SourceKey[] = [{ sourceId: 13, identifier: '01098765432' }];
  const read = (text: string) => parseMessage(text, mine, 'VF-Cash');

  test('gifts and offers from the wallet are never payments', () => {
    for (const text of [
      'مبروك كسبت 60 جنيه دقائق لفودافون او ميجابيتس. فودافون كاش...هدايا متعدهاش.\nزور https://vf.eg/vfcash?id=Gifts او كلم #300*9* خلال 3 أيام للاستمتاع بالهدية.',
      'مبروك كسبت 60 جنيه دقائق لفودافون او ميجابيتس بمناسبة عرض التحويل في بلاك فرايداي من فودافون كاش!',
      'خصم 20% لحد 50 جنيه لما تدفع بفودافون كاش',
      'ادخل السحب على 10000 جنيه مع فودافون كاش',
      'محفظتك جاهزة: رصيد يبدأ من 5 جنيه', // no payment word at all
    ]) {
      expect(read(text)).toBeNull();
    }
  });

  test('an offer about using your wallet is not a payment, with or without an amount', () => {
    for (const text of [
      'هنرجعلك الرسوم!\nدلوقتي تقدر تسحب لحد 20,000 من محفظتك من أي ماكينة وهيرجعلك %100 من الرسوم. للاستمتاع بعرض السحب كلم #111#',
      'انت الأن تستمتع ب25 جنيه دقائق، الهدية صالحة لمدة 4 ايام. كل ما تدفع أونلاين هيجيلك كاش باك',
      'اسحب من محفظتك من أي ماكينة ATM قريبة منك',
      'Your current Vodafone Cash balance is 130.79 LE Trx ID 0123456. You will also get cashback up to 100 EGP.',
    ]) {
      const m = read(text);
      expect(m && (m.amountPiasters ?? m.direction)).toBeNull();
    }
  });

  test("an offer's \"up to\" amount at the end isn't what you paid", () => {
    expect(read('تم شحن رصيد موبايلك ب 50 بنجاح وخصم 71.40 من محفظتك; رصيد حسابك الحالي 41.79. وكمان هيجيلك لحد 100ج كاش باك.')).toMatchObject({
      amountPiasters: 7140,
      direction: 'out',
    });
  });

  test('a real operation still counts when an ad is added to it', () => {
    expect(read('تم تحويل 300 جنيه لرقم 01122334455 رقم العملية 0270 : استمتع بعروض فودافون كاش')).toMatchObject({
      amountPiasters: 30000,
      direction: 'out',
    });
  });

  test.each([
    ['تم الدفع بنجاح 80 جنيه', 'out'],
    ['تم سداد فاتورة الكهرباء 240 جنيه', 'out'],
    ['تم إرسال 90 جنيه', 'out'],
    ['EGP 45 was deducted from your wallet', 'out'],
    ['Cash withdrawal of EGP 500', 'out'],
    ['تم إضافة 100 جنيه إلى محفظتك', 'in'],
    ['حوالة واردة بمبلغ 700 جنيه', 'in'],
    ['Reversal of EGP 60', 'in'],
    ['سداد 150 جنيه', null],
    ['Payment of EGP 35', null],
  ])('%s → %s', (text, direction) => {
    expect(read(text)).toMatchObject({ direction });
  });

  test('checking the balance is not a payment', () => {
    const m = read('رصيد حسابك في فودافون كاش الحالي 1649.79 جنيه.\nرقم العملية: 0264.\nتقدر تتابع المتبقي من الحد اليومي والشهري لمحفظتك بسهولة');
    expect(m?.direction ?? null).toBeNull();
    expect(m?.amountPiasters ?? null).toBeNull();
  });

  test('a bill that is only due, or a request, is never counted by itself', () => {
    for (const text of [
      'Card 3906: payment of EGP 500 is due on 28/12',
      'المبلغ المستحق على البطاقة 3906 هو 500 جنيه',
      'طلب دفع بمبلغ 100 جنيه من البطاقة 3906',
    ]) {
      expect(parseMessage(text, sources)).toMatchObject({ direction: null, needsReview: true });
    }
  });

  test('money out and money in named together wait for review', () => {
    expect(parseMessage('Card 3906 debited EGP 50, deposit received', sources)!.direction).toBeNull();
  });
});

test("finds an operation's reference, the same one in both banks' messages", () => {
  expect(messageRef('IPN transfer received with amount of EGP 5.00 on 6603 on 22/12 at 07:56 PM. Ref# a1b2c3d4. For more details call 16607.')).toBe('a1b2c3d4');
  expect(messageRef('تم تنفيذ تحويل لحظي من حسابكم 4410 بمبلغ 5.00 جم في 19:56 يوم 12/22/26 رقم المعاملة A1B2C3D4 للمزيد أتصل ب 16990')).toBe('a1b2c3d4');
  expect(messageRef('Reference No: 40012345678')).toBe('40012345678');
  // A refund is not a reference, and neither is a word or a short number after one.
  expect(messageRef('Your refund of EGP 120.00 was credited to card 3906')).toBeNull();
  expect(messageRef('Ref: your request, 3 items')).toBeNull();
});

test("InstaPay's fee for sending: 0.1% of the amount rounded up, from 0.50 to 20 EGP", () => {
  expect(instapayFee(100)).toBe(50);
  expect(instapayFee(50_000)).toBe(50);
  expect(instapayFee(123_456)).toBe(124);
  expect(instapayFee(81_234)).toBe(82);
  expect(instapayFee(65_000)).toBe(65);
  expect(instapayFee(2_000_000)).toBe(2000);
  expect(instapayFee(7_000_000)).toBe(2000);
});

test('a sent InstaPay transfer carries the fee its message leaves out; other messages carry none', () => {
  const mine: SourceKey[] = [{ sourceId: 1, identifier: '4410' }, { sourceId: 2, identifier: '6603' }];
  const sent = 'تم تنفيذ تحويل لحظي من حسابكم 4410 بمبلغ 5.00 جم في 19:56 يوم 12/22/26 رقم المعاملة a1b2c3d4 للمزيد أتصل ب 16990';
  expect(parseMessage(sent, mine)).toMatchObject({ amountPiasters: 500, direction: 'out', feePiasters: 50 });
  expect(parseMessage('IPN transfer sent with amount of EGP 30,000.00 from 6603 on 22/12 at 07:59 PM. Ref# e5f6a7b8.', mine)).toMatchObject({ feePiasters: 2000 });
  // Money in costs nothing, a card payment isn't InstaPay, and a message that states its fee is taken at its word.
  expect(parseMessage('IPN transfer received with amount of EGP 5.00 on 6603 on 22/12 at 07:56 PM. Ref# a1b2c3d4.', mine)).toMatchObject({ feePiasters: 0 });
  expect(parseMessage('Your card ending 6603 was debited with EGP 150.00 at CARREFOUR', mine)).toMatchObject({ feePiasters: 0 });
  expect(parseMessage('IPN transfer sent with amount of EGP 5.00 from 6603. Fees EGP 0.50. Ref# e5f6a7b8.', mine)).toMatchObject({ feePiasters: 0 });
  // Saved with the fee inside, or from before fees were counted.
  expect(feeInside(sent, 550)).toBe(50);
  expect(feeInside(sent, 500)).toBe(0);
  expect(feeInside(null, 550)).toBe(0);
  // Saved when the fee was rounded to the nearest piaster (81), and since it's rounded up (82).
  const uneven = sent.replace('5.00', '812.34');
  expect([81_315, 81_316, 81_317].map((saved) => feeInside(uneven, saved))).toEqual([81, 82, 0]);
});

test('one side of a transfer is read whoever the account belongs to', () => {
  expect(transferLeg('IPN transfer received with amount of EGP 5.00 on 6603 on 22/12 at 07:56 PM. Ref# a1b2c3d4. For more details call 16607.')).toEqual({
    ref: 'a1b2c3d4',
    amount: 500,
    direction: 'in',
    fee: 0,
  });
  expect(transferLeg('IPN transfer sent with amount of EGP 4.50 from 6603 on 22/12 at 07:59 PM. Ref# e5f6a7b8.')).toMatchObject({ direction: 'out', fee: 50 });
  // No reference, or nothing moved.
  expect(transferLeg('Your card ending 3906 was debited with EGP 150.00 at CARREFOUR')).toBeNull();
  expect(transferLeg('IPN transfer declined. Ref# a1b2c3d4')).toBeNull();
});
