export const CURRENCIES = ["SEK", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = "SEK";

// Value of 1 unit in the SEK base.
//
// OFFLINE FALLBACK ONLY. Live ECB rates come from lib/fx.ts and are what the app
// actually converts with; this table is used only when that provider is
// unreachable. Do not add conversion logic that reads it directly — go through
// lib/fx.ts so cash and investments can never disagree about what a EUR is worth.
const RATES: Record<Currency, number> = { SEK: 1, EUR: 11.3 };

export function convert(amount: number, from: Currency, to: Currency) {
  return (amount * RATES[from]) / RATES[to]; // base = SEK
}

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

// How many SEK one unit of the given currency is worth — used for display notes.
export function rateInSek(currency: Currency) {
  return RATES[currency];
}
