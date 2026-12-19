import { cn } from "@/lib/utils";

export const ACCOUNTS = ["family", "daily", "personal", "growth", "savings", "buffer"] as const;
export type AccountKey = (typeof ACCOUNTS)[number];

/** The sample split used across the site: 20,000 EGP, as fixed amounts and shares. */
export const SAMPLE = {
  salary: 20000,
  parts: [
    { key: "family", amount: 3000, kind: "fixed" },
    { key: "daily", amount: 6000, kind: "share" },
    { key: "personal", amount: 4000, kind: "share" },
    { key: "growth", amount: 2000, kind: "share" },
    { key: "savings", amount: 3000, kind: "share" },
    { key: "buffer", amount: 2000, kind: "share" },
  ] as { key: AccountKey; amount: number; kind: "fixed" | "share" }[],
};

export const accountBg: Record<AccountKey, string> = {
  family: "bg-family",
  daily: "bg-daily",
  personal: "bg-personal",
  growth: "bg-growth",
  savings: "bg-savings",
  buffer: "bg-buffer",
};
export const accountText: Record<AccountKey, string> = {
  family: "text-family",
  daily: "text-daily",
  personal: "text-personal",
  growth: "text-growth",
  savings: "text-savings",
  buffer: "text-buffer",
};

/** The brand mark in its plainest form: the salary as six coloured parts. */
export function SplitBar({ className }: { className?: string }) {
  return (
    <div className={cn("flex gap-1", className)} aria-hidden>
      {SAMPLE.parts.map((p) => (
        <span key={p.key} className={cn("rounded-[3px]", accountBg[p.key])} style={{ flexGrow: p.amount }} />
      ))}
    </div>
  );
}
