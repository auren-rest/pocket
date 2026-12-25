import type { Cents } from "./types";

export const MAX_CENTS = 1_000_000_000_000; // 10 billion in major units

export function formatMoney(cents: Cents, currency: string): string {
  return new Intl.NumberFormat("en", {
    style: "currency", currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Parses what a person types ("1,250.50"). Returns null when it is not a clean amount. */
export function parseMoney(input: string): Cents | null {
  const s = input.trim().replace(/,(?=\d{3}(\D|$))/g, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents <= MAX_CENTS ? cents : null;
}

export const centsToInput = (cents: Cents) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));
