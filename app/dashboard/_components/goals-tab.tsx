import { prisma } from "@/lib/prisma";
import { isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { getRates, makeConverter } from "@/lib/fx";
import { GoalsPanel } from "./goals-panel";

// Async server component behind its own <Suspense> boundary. Owns the all-time
// net query that feeds the savings pot.
export async function GoalsTab({
  userId,
  displayCurrency,
}: {
  userId: string;
  displayCurrency: Currency;
}) {
  const [goals, allNet, rates] = await Promise.all([
    prisma.goal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    // All-time net (income − expenses) → the savings pot. Grouped on fxRateToSek so
    // each row keeps the rate it was recorded at.
    prisma.transaction.groupBy({
      by: ["type", "currency", "fxRateToSek"],
      where: { userId },
      _sum: { amount: true },
    }),
    getRates(),
  ]);

  const convert = makeConverter(rates, displayCurrency);
  const toDisplay = (amount: unknown, currency: string, rate?: unknown) =>
    convert(
      Number(amount ?? 0),
      isCurrency(currency) ? currency : DEFAULT_CURRENCY,
      rate === null || rate === undefined ? null : Number(rate)
    );

  const pot = allNet.reduce((sum, r) => {
    const v = toDisplay(r._sum.amount, r.currency, r.fxRateToSek);
    return sum + (r.type === "INCOME" ? v : -v);
  }, 0);

  // Goals are forward-looking, so they convert at today's rate.
  const goalsData = goals.map((g) => ({
    id: g.id,
    name: g.name,
    target: g.targetAmount !== null ? Number(g.targetAmount) : null,
    targetDisplay: g.targetAmount !== null ? toDisplay(g.targetAmount, g.currency) : null,
    allocated: Number(g.allocatedAmount),
    allocatedDisplay: toDisplay(g.allocatedAmount, g.currency),
    currency: g.currency,
  }));

  return <GoalsPanel goals={goalsData} potDisplay={pot} displayCurrency={displayCurrency} />;
}
