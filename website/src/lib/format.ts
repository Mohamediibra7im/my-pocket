/** Amounts the way the app shows them: Western digits, commas, decimals only when there are piasters. */
export const egp = (n: number, decimals?: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: decimals ?? (Number.isInteger(n) ? 0 : 2),
    maximumFractionDigits: decimals ?? 2,
  });

export const currency = (locale: string) => (locale === "ar" ? "ج.م" : "EGP");
