export const CURRENCIES = ["SEK", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = "SEK";

// Value of 1 unit in the SEK base. Hardcoded rate — fine for a personal app.
// 1 EUR ≈ 11.3 SEK. Adjust here if the rate drifts.
const RATES: Record<Currency, number> = { SEK: 1, EUR: 10.8 };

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
