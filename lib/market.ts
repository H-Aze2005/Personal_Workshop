// Server-side market data via Yahoo Finance's public endpoints. No API key.
// Unofficial — if it gets flaky, swap the implementation behind getQuote/searchSymbols
// for a keyed provider (Twelve Data / Finnhub) without touching callers.

const YH = "https://query1.finance.yahoo.com";
// Yahoo rejects requests without a browser-like UA.
const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; finance-tracker/1.0)" };

export type Quote = { symbol: string; price: number; currency: string; name?: string };

// Some exchanges quote in a minor unit: London in pence (GBp), Johannesburg in
// cents (ZAc), Tel Aviv in agorot (ILA). FX providers only know the major code,
// so an unnormalised GBp price would sail through the converter untouched and
// read 100x too high. Normalise to the major unit at the source.
// Keyed by the exact code Yahoo sends. "GBp" (pence) and "GBP" (pounds) differ
// only by case, so these must be matched case-sensitively.
const MINOR_UNITS: Record<string, { major: string; per: number }> = {
  GBp: { major: "GBP", per: 100 },
  ZAc: { major: "ZAR", per: 100 },
  ILA: { major: "ILS", per: 100 },
};

function normaliseQuote(price: number, currency: string) {
  const minor = MINOR_UNITS[currency];
  if (!minor) return { price, currency };
  return { price: price / minor.per, currency: minor.major };
}

// Latest price for one symbol (e.g. "IWDA.AS"). Cached ~15 min. Null on any failure
// so callers can fall back to cost basis instead of crashing the page.
export async function getQuote(symbol: string): Promise<Quote | null> {
  try {
    const res = await fetch(
      `${YH}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`,
      { headers: HEADERS, next: { revalidate: 900 } }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    const rawPrice = meta?.regularMarketPrice;
    if (typeof rawPrice !== "number") return null;
    const { price, currency } = normaliseQuote(rawPrice, meta.currency ?? "USD");
    return {
      symbol: meta.symbol ?? symbol,
      price,
      currency,
      name: meta.shortName ?? meta.longName ?? undefined,
    };
  } catch {
    return null;
  }
}

// Fetch quotes for several symbols, de-duplicated, returned as a Map.
export async function getQuotes(symbols: string[]): Promise<Map<string, Quote>> {
  const unique = [...new Set(symbols)];
  const results = await Promise.all(unique.map((s) => getQuote(s)));
  const map = new Map<string, Quote>();
  unique.forEach((s, i) => {
    const q = results[i];
    if (q) map.set(s, q);
  });
  return map;
}

export type SymbolHit = { symbol: string; name: string; exchange?: string; type?: string };

// Symbol autocomplete for the add-holding form.
export async function searchSymbols(q: string): Promise<SymbolHit[]> {
  if (!q.trim()) return [];
  try {
    const res = await fetch(
      `${YH}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`,
      { headers: HEADERS }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const quotes: unknown[] = json?.quotes ?? [];
    return quotes
      .map((x) => x as Record<string, string>)
      .filter((x) => x.symbol)
      .map((x) => ({
        symbol: x.symbol,
        name: x.shortname ?? x.longname ?? x.symbol,
        exchange: x.exchDisp,
        type: x.quoteType,
      }));
  } catch {
    return [];
  }
}
