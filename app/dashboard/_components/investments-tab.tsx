import { prisma } from "@/lib/prisma";
import { getQuotes } from "@/lib/market";
import { getRates, makeConverter } from "@/lib/fx";
import { InvestmentsPanel } from "./investments-panel";

// Own async server component so the two external calls it depends on (Yahoo
// quotes + ECB rates) stream in behind a <Suspense> boundary instead of blocking
// the whole dashboard's first paint. getRates() is deduplicated by Next's fetch
// cache within a request, so the other tabs don't refetch it.
export async function InvestmentsTab({
  userId,
  displayCurrency,
}: {
  userId: string;
  displayCurrency: string;
}) {
  const [holdings, rates] = await Promise.all([
    prisma.holding.findMany({ where: { userId }, orderBy: { buyDate: "desc" } }),
    getRates(),
  ]);
  const convert = makeConverter(rates, displayCurrency);
  const quotes = await getQuotes(holdings.map((h) => h.symbol));

  const rows = holdings.map((h) => {
    const qty = Number(h.quantity);
    const buyPrice = Number(h.buyPrice);
    const cost = convert(qty * buyPrice, h.buyCurrency);
    const quote = quotes.get(h.symbol);
    const value = quote ? convert(qty * quote.price, quote.currency) : null;
    const pl = value !== null ? value - cost : null;
    const plPct = pl !== null && cost > 0 ? (pl / cost) * 100 : null;
    return {
      id: h.id,
      symbol: h.symbol,
      name: h.name ?? quote?.name ?? null,
      quantity: qty,
      buyPrice,
      buyCurrency: h.buyCurrency,
      buyDate: h.buyDate.toISOString(),
      priceNative: quote?.price ?? null,
      quoteCurrency: quote?.currency ?? null,
      cost,
      value,
      pl,
      plPct,
    };
  });

  // Totals: value/PL only count holdings with a known price; `invested` includes all.
  const pricedCost = rows.reduce((s, h) => s + (h.value !== null ? h.cost : 0), 0);
  const totalValue = rows.reduce((s, h) => s + (h.value ?? 0), 0);
  const totalPL = totalValue - pricedCost;

  return (
    <InvestmentsPanel
      rows={rows}
      totals={{
        value: totalValue,
        cost: pricedCost,
        pl: totalPL,
        plPct: pricedCost > 0 ? (totalPL / pricedCost) * 100 : null,
        invested: rows.reduce((s, h) => s + h.cost, 0),
      }}
      displayCurrency={displayCurrency}
    />
  );
}
