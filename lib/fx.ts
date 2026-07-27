import { CURRENCIES, DEFAULT_CURRENCY, rateInSek, isCurrency } from "./currency";

// The single source of FX truth for the whole app.
//
// Rates come from Frankfurter (ECB reference rates, free, no key) and are cached
// for a day. Everything that converts money — cash transactions, budgets, goals
// and investments alike — goes through here, so the same EUR amount is never
// worth two different things on two different tabs.
//
// The static table in ./currency.ts is the offline fallback only, used when the
// provider is unreachable. It must never be the primary path.

const BASE = "SEK";

// rates[X] = how many X you get for 1 SEK.
export type Rates = Record<string, number>;

// Fetch SEK-based rates. Returns null if the provider is unreachable, which
// pushes callers onto the static fallback rather than failing the render.
export async function getRates(): Promise<Rates | null> {
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${BASE}`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const rates = json?.rates;
    return rates && typeof rates === "object" ? (rates as Rates) : null;
  } catch {
    return null;
  }
}

// How many SEK one unit of `currency` is worth, live where possible.
// This is the number frozen onto a transaction at write time.
export function sekPerUnit(rates: Rates | null, currency: string): number {
  if (currency === BASE) return 1;
  // rates[currency] = units of `currency` per 1 SEK, so invert for SEK per unit.
  const live = rates?.[currency];
  if (typeof live === "number" && live > 0) return 1 / live;
  if (isCurrency(currency)) return rateInSek(currency);
  return 1; // unknown currency, no rate — treat 1:1 rather than crash
}

// A converter into `display`. Prefers a caller-supplied historical rate
// (`sekPerUnitOverride`) so past transactions keep the value they had when they
// were recorded; falls back to today's rate for rows recorded before rates were
// stored.
export function makeConverter(rates: Rates | null, display: string) {
  const sekPerDisplay = sekPerUnit(rates, display);
  return (amount: number, from: string, sekPerUnitOverride?: number | null): number => {
    const sekPerFrom =
      typeof sekPerUnitOverride === "number" && sekPerUnitOverride > 0
        ? sekPerUnitOverride
        : sekPerUnit(rates, from);
    return (amount * sekPerFrom) / sekPerDisplay;
  };
}

export type Converter = ReturnType<typeof makeConverter>;

// Convenience for callers that just need a converter and don't care about the
// raw rates (e.g. the investments panel, which has no stored historical rates).
export async function getFxConverter(display: string): Promise<Converter> {
  return makeConverter(await getRates(), display);
}

// Live SEK-per-unit for each currency the app lets you record money in. Used to
// stamp a rate onto a transaction when it is written.
export async function getSekRatesForSupported(): Promise<Record<string, number>> {
  const rates = await getRates();
  return Object.fromEntries(CURRENCIES.map((c) => [c, sekPerUnit(rates, c)]));
}

export { DEFAULT_CURRENCY };
