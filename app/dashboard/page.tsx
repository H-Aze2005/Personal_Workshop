import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { resolvePeriod, periodWhere, bucketsFor } from "@/lib/period";
import { getQuotes } from "@/lib/market";
import { getRates, makeConverter } from "@/lib/fx";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SummaryCards } from "./_components/summary-cards";
import { SpendingChart } from "./_components/spending-chart";
import { TrendChart } from "./_components/trend-chart";
import { BudgetManager } from "./_components/budget-manager";
import { InvestmentsPanel } from "./_components/investments-panel";
import { GoalsPanel } from "./_components/goals-panel";
import { TransactionForm } from "./_components/transaction-form";
import { TransactionList } from "./_components/transaction-list";
import { CurrencyToggle } from "./_components/currency-toggle";
import { PeriodSelector } from "./_components/period-selector";
import { ManageCategoriesDialog } from "./_components/manage-categories-dialog";
import { SignOutButton } from "./_components/sign-out-button";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const userId = session.user.id;

  const cookieCurrency = (await cookies()).get("displayCurrency")?.value;
  const displayCurrency: Currency = isCurrency(cookieCurrency)
    ? cookieCurrency
    : DEFAULT_CURRENCY;

  const period = resolvePeriod(await searchParams);

  // Budgets are always evaluated against the current month, independent of the
  // selected analysis period.
  const nowMonth = new Date();
  const monthStart = new Date(nowMonth.getFullYear(), nowMonth.getMonth(), 1);
  const monthEnd = new Date(nowMonth.getFullYear(), nowMonth.getMonth() + 1, 1);

  // The list is capped for payload size; every *aggregate* below is computed by a
  // groupBy over the whole window instead of being derived from these rows, so a
  // long history can no longer silently skew the totals. LIST_CAP only affects
  // what the table shows, and the UI says so when it bites.
  const LIST_CAP = 1000;

  // Grouping on fxRateToSek keeps each row's frozen rate intact while still
  // aggregating in the database. Distinct (currency, rate) pairs are bounded by
  // the number of days you've recorded money, so these stay small.
  const periodDate = periodWhere(period);

  const [
    listRows,
    listTotal,
    categories,
    budgets,
    monthSpend,
    goals,
    allNet,
    periodTotals,
    categoryTotals,
    dailyTotals,
    earliestTx,
    rates,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, date: periodDate },
      include: { category: true },
      orderBy: { date: "desc" },
      take: LIST_CAP,
    }),
    prisma.transaction.count({ where: { userId, date: periodDate } }),
    prisma.category.findMany({
      where: { OR: [{ userId }, { isDefault: true }] },
      orderBy: { name: "asc" },
    }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.transaction.groupBy({
      by: ["categoryId", "currency", "fxRateToSek"],
      where: { userId, type: "EXPENSE", date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.goal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    // All-time net (income − expenses) → the savings pot.
    prisma.transaction.groupBy({
      by: ["type", "currency", "fxRateToSek"],
      where: { userId },
      _sum: { amount: true },
    }),
    // Summary cards.
    prisma.transaction.groupBy({
      by: ["type", "currency", "fxRateToSek"],
      where: { userId, date: periodDate },
      _sum: { amount: true },
    }),
    // Spending-by-category pie.
    prisma.transaction.groupBy({
      by: ["categoryId", "currency", "fxRateToSek"],
      where: { userId, type: "EXPENSE", date: periodDate },
      _sum: { amount: true },
    }),
    // Trend. Dates come from a date-only input so they collapse to one row per
    // day per currency/rate — bounded by the length of the window, not the
    // number of transactions.
    prisma.transaction.groupBy({
      by: ["date", "type", "currency", "fxRateToSek"],
      where: { userId, date: periodDate },
      _sum: { amount: true },
    }),
    // Anchors the first trend bucket on "All time", where there's no lower bound.
    prisma.transaction.findFirst({
      where: { userId },
      orderBy: { date: "asc" },
      select: { date: true },
    }),
    getRates(),
  ]);

  // Decimal -> number happens here on the server before crossing to the client.
  // Every amount is converted into the display currency before summing, so mixed
  // currencies are never added together raw (see CLAUDE.md). A row's frozen
  // fxRateToSek wins over today's rate where present.
  const convert = makeConverter(rates, displayCurrency);
  const toDisplay = (amount: unknown, currency: string, rate?: unknown) =>
    convert(
      Number(amount ?? 0),
      isCurrency(currency) ? currency : DEFAULT_CURRENCY,
      rate === null || rate === undefined ? null : Number(rate)
    );

  const income = periodTotals
    .filter((r) => r.type === "INCOME")
    .reduce((sum, r) => sum + toDisplay(r._sum.amount, r.currency, r.fxRateToSek), 0);
  const expenses = periodTotals
    .filter((r) => r.type === "EXPENSE")
    .reduce((sum, r) => sum + toDisplay(r._sum.amount, r.currency, r.fxRateToSek), 0);

  // Spending by category (expenses only), already in display currency.
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const chartTotals = new Map<string, number>();
  for (const r of categoryTotals) {
    const name = (r.categoryId && categoryNameById.get(r.categoryId)) || "Uncategorized";
    const value = toDisplay(r._sum.amount, r.currency, r.fxRateToSek);
    chartTotals.set(name, (chartTotals.get(name) ?? 0) + value);
  }
  const chartData = [...chartTotals.entries()]
    .map(([name, value]) => ({ name, value }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  // Income/expenses/net over time.
  const trendStart = period.start ?? earliestTx?.date ?? period.end;
  const buckets = bucketsFor(trendStart, period.end);
  const trendAgg = buckets.map(() => ({ income: 0, expenses: 0 }));
  for (const r of dailyTotals) {
    const i = buckets.findIndex((b) => r.date >= b.start && r.date < b.end);
    if (i === -1) continue;
    const amt = toDisplay(r._sum.amount, r.currency, r.fxRateToSek);
    if (r.type === "INCOME") trendAgg[i].income += amt;
    else trendAgg[i].expenses += amt;
  }
  const trendData = buckets.map((b, i) => ({
    label: b.label,
    income: Math.round(trendAgg[i].income * 100) / 100,
    expenses: Math.round(trendAgg[i].expenses * 100) / 100,
    net: Math.round((trendAgg[i].income - trendAgg[i].expenses) * 100) / 100,
  }));

  const listData = listRows.map((t) => ({
    id: t.id,
    amount: Number(t.amount),
    amountDisplay: toDisplay(t.amount, t.currency, t.fxRateToSek),
    currency: t.currency,
    type: t.type,
    description: t.description,
    date: t.date.toISOString(),
    categoryId: t.categoryId,
    categoryName: t.category?.name ?? null,
  }));

  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const manageCategories = categories.map((c) => ({
    id: c.id,
    name: c.name,
    isDefault: c.isDefault,
  }));

  // Current-month expense per category, already in the display currency.
  const spentDisplay: Record<string, number> = {};
  for (const r of monthSpend) {
    if (!r.categoryId) continue;
    spentDisplay[r.categoryId] =
      (spentDisplay[r.categoryId] ?? 0) + toDisplay(r._sum.amount, r.currency, r.fxRateToSek);
  }
  // A budget is a forward-looking limit, so it converts at today's rate — unlike a
  // transaction, which keeps the rate it was recorded at.
  const budgetData = budgets.map((b) => ({
    categoryId: b.categoryId,
    amount: Number(b.amount),
    currency: b.currency,
    limitDisplay: toDisplay(b.amount, b.currency),
  }));

  // Investments: live prices (Yahoo) + live FX (Frankfurter), both cached with
  // graceful fallback so the page renders even if a provider is down.
  const holdings = await prisma.holding.findMany({
    where: { userId },
    orderBy: { buyDate: "desc" },
  });
  const quotes = await getQuotes(holdings.map((h) => h.symbol));
  // Same converter as the cash side — this is what keeps a EUR worth the same
  // amount on every tab.
  const fx = (amount: number, from: string) => convert(amount, from);
  const holdingRows = holdings.map((h) => {
    const qty = Number(h.quantity);
    const buyPrice = Number(h.buyPrice);
    const cost = fx(qty * buyPrice, h.buyCurrency);
    const quote = quotes.get(h.symbol);
    const value = quote ? fx(qty * quote.price, quote.currency) : null;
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
  const pricedCost = holdingRows.reduce((s, h) => s + (h.value !== null ? h.cost : 0), 0);
  const totalValue = holdingRows.reduce((s, h) => s + (h.value ?? 0), 0);
  const totalPL = totalValue - pricedCost;
  const portfolioTotals = {
    value: totalValue,
    cost: pricedCost,
    pl: totalPL,
    plPct: pricedCost > 0 ? (totalPL / pricedCost) * 100 : null,
    invested: holdingRows.reduce((s, h) => s + h.cost, 0),
  };

  // Savings pot = all-time net, converted to the display currency.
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

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Finance Tracker</h1>
          <p className="text-sm text-muted-foreground">Welcome, {session.user.name}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelector value={period.key} from={period.from} to={period.to} />
          <CurrencyToggle value={displayCurrency} />
          <SignOutButton />
        </div>
      </header>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="budgets">Budgets</TabsTrigger>
          <TabsTrigger value="investments">Investments</TabsTrigger>
          <TabsTrigger value="goals">Goals</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <SummaryCards
            income={income}
            expenses={expenses}
            displayCurrency={displayCurrency}
            periodLabel={period.label}
          />

          <div className="space-y-4">
            <h2 className="text-lg font-medium">Trend · {period.label}</h2>
            <TrendChart data={trendData} displayCurrency={displayCurrency} />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium">Add transaction</h2>
                <ManageCategoriesDialog categories={manageCategories} />
              </div>
              <TransactionForm categories={categoryOptions} />
            </div>
            <div className="space-y-4">
              <h2 className="text-lg font-medium">By category · {period.label}</h2>
              <SpendingChart data={chartData} displayCurrency={displayCurrency} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="transactions" className="space-y-4">
          <h2 className="text-lg font-medium">Transactions · {period.label}</h2>
          <TransactionList
            transactions={listData}
            categories={categoryOptions}
            displayCurrency={displayCurrency}
            total={listTotal}
          />
        </TabsContent>

        <TabsContent value="budgets" className="space-y-4">
          <h2 className="text-lg font-medium">Monthly budgets · this month</h2>
          <BudgetManager
            categories={categoryOptions}
            budgets={budgetData}
            spentDisplay={spentDisplay}
            displayCurrency={displayCurrency}
          />
        </TabsContent>

        <TabsContent value="investments">
          <InvestmentsPanel
            rows={holdingRows}
            totals={portfolioTotals}
            displayCurrency={displayCurrency}
          />
        </TabsContent>

        <TabsContent value="goals" className="space-y-4">
          <h2 className="text-lg font-medium">Savings &amp; goals</h2>
          <GoalsPanel goals={goalsData} potDisplay={pot} displayCurrency={displayCurrency} />
        </TabsContent>
      </Tabs>
    </main>
  );
}
