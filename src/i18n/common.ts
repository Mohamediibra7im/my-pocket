import { defineStrings, isArabic } from './lang';

/**
 * Words many screens share. A screen's own text lives at the top of that screen's file,
 * in its own defineStrings({ en, ar }).
 */
export const common = defineStrings({
  en: {
    appName: 'My Pocket',
    currency: 'EGP',
    save: 'Save',
    saveChanges: 'Save changes',
    noChanges: 'No changes',
    cancel: 'Cancel',
    delete: 'Delete',
    done: 'Done',
    edit: 'Edit',
    add: 'Add',
    back: 'Back',
    close: 'Close',
    next: 'Next',
    skip: 'Skip',
    today: 'Today',
    tomorrow: 'Tomorrow',
    yesterday: 'Yesterday',
    optional: 'optional',
  },
  ar: {
    appName: 'محفظتي',
    currency: 'ج.م',
    save: 'حفظ',
    saveChanges: 'حفظ التعديلات',
    noChanges: 'لا تعديلات',
    cancel: 'إلغاء',
    delete: 'حذف',
    done: 'تم',
    edit: 'تعديل',
    add: 'إضافة',
    back: 'رجوع',
    close: 'إغلاق',
    next: 'التالي',
    skip: 'تخطي',
    today: 'اليوم',
    tomorrow: 'غدًا',
    yesterday: 'أمس',
    optional: 'اختياري',
  },
});

/**
 * Arabic count words: 1 → one, 2 → two, 3–10 → few, 11+ → many.
 * English uses one/many only. e.g. plural(n, { one: 'goal', many: 'goals' }, { one: 'هدف', two: 'هدفين', few: 'أهداف', many: 'هدف' })
 */
export function plural(
  n: number,
  en: { one: string; many: string },
  ar: { one: string; two: string; few: string; many: string },
): string {
  if (!isArabic) return `${n} ${n === 1 ? en.one : en.many}`;
  if (n === 1) return ar.one;
  if (n === 2) return ar.two;
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? ar.few : ar.many}`;
}

/** "1,250 EGP" / "1,250 ج.م" */
export const withCurrency = (amount: string) => `${amount} ${common.currency}`;
