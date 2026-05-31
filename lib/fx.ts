import { convert as staticConvert, isCurrency } from "./currency";

// Live FX via Frankfurter (ECB reference rates, free, no key). Used to convert
// investment values — which may be in USD/EUR/etc. — into the display currency.
// Cached daily. Falls back to the hardcoded SEK/EUR rate, then identity, if the
// API is unreachable, so the page always renders.
export async function getFxConverter(display: string) {
  let rates: Record<string, number> | null = null;
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${display}`, {
      next: { revalidate: 86400 },
    });
    if (res.ok) {
      const json = await res.json();
      rates = json?.rates ?? null;
    }
  } catch {
    rates = null;
  }

  // Frankfurter `rates[from]` = units of `from` per 1 unit of `display` (the base),
  // so amount in `from` -> display is amount / rates[from].
  return (amount: number, from: string): number => {
    if (from === display) return amount;
    if (rates && rates[from]) return amount / rates[from];
    if (isCurrency(from) && isCurrency(display)) return staticConvert(amount, from, display);
    return amount; // unknown currency and no rate — show as-is rather than crash
  };
}
