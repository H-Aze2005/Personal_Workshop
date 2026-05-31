import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { convert, isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { resolvePeriod, periodWhere, bucketsFor } from "@/lib/period";
import { getQuotes } from "@/lib/market";
import { getFxConverter } from "@/lib/fx";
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

  const [transactions, categories, budgets, monthSpend, goals, allNet] = await Promise.all([
    // One fetch of the window feeds the aggregates, the chart, and the list.
    // 1000 is a safety cap; ample for a personal account.
    prisma.transaction.findMany({
      where: { userId, date: periodWhere(period) },
      include: { category: true },
      orderBy: { date: "desc" },
      take: 1000,
    }),
    prisma.category.findMany({
      where: { OR: [{ userId }, { isDefault: true }] },
      orderBy: { name: "asc" },
    }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.transaction.groupBy({
      by: ["categoryId", "currency"],
      where: { userId, type: "EXPENSE", date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.goal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    // All-time net (income − expenses) → the savings pot, grouped for currency conversion.
    prisma.transaction.groupBy({
      by: ["type", "currency"],
      where: { userId },
      _sum: { amount: true },
    }),
  ]);

  // Decimal -> number happens here on the server before crossing to the client.
  // Every amount is converted into the chosen display currency before summing so
  // mixed-currency rows are never added together raw (see CLAUDE.md).
  const toDisplay = (amount: unknown, currency: string) =>
    convert(Number(amount), isCurrency(currency) ? currency : DEFAULT_CURRENCY, displayCurrency);

  const income = transactions
    .filter((t) => t.type === "INCOME")
    .reduce((sum, t) => sum + toDisplay(t.amount, t.currency), 0);
  const expenses = transactions
    .filter((t) => t.type === "EXPENSE")
    .reduce((sum, t) => sum + toDisplay(t.amount, t.currency), 0);

  // Spending by category (expenses only), already in display currency.
  const chartTotals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "EXPENSE") continue;
    const name = t.category?.name ?? "Uncategorized";
    chartTotals.set(name, (chartTotals.get(name) ?? 0) + toDisplay(t.amount, t.currency));
  }
  const chartData = [...chartTotals.entries()]
    .map(([name, value]) => ({ name, value }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  // Income/expenses/net over time. For "all time" (no lower bound) anchor the first
  // bucket on the earliest transaction (the list is ordered date desc).
  const earliest = transactions.length
    ? transactions[transactions.length - 1].date
    : period.end;
  const trendStart = period.start ?? earliest;
  const buckets = bucketsFor(trendStart, period.end);
  const trendAgg = buckets.map(() => ({ income: 0, expenses: 0 }));
  for (const t of transactions) {
    const i = buckets.findIndex((b) => t.date >= b.start && t.date < b.end);
    if (i === -1) continue;
    const amt = toDisplay(t.amount, t.currency);
    if (t.type === "INCOME") trendAgg[i].income += amt;
    else trendAgg[i].expenses += amt;
  }
  const trendData = buckets.map((b, i) => ({
    label: b.label,
    income: Math.round(trendAgg[i].income * 100) / 100,
    expenses: Math.round(trendAgg[i].expenses * 100) / 100,
    net: Math.round((trendAgg[i].income - trendAgg[i].expenses) * 100) / 100,
  }));

  const listData = transactions.map((t) => ({
    id: t.id,
    amount: Number(t.amount),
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

  // Current-month expense per category, normalised to SEK for the budget bars.
  const spentSek: Record<string, number> = {};
  for (const r of monthSpend) {
    if (!r.categoryId) continue;
    const cur = isCurrency(r.currency) ? r.currency : DEFAULT_CURRENCY;
    spentSek[r.categoryId] =
      (spentSek[r.categoryId] ?? 0) + convert(Number(r._sum.amount ?? 0), cur, "SEK");
  }
  const budgetData = budgets.map((b) => ({
    categoryId: b.categoryId,
    amount: Number(b.amount),
    currency: b.currency,
  }));

  // Investments: live prices (Yahoo) + live FX (Frankfurter), both cached with
  // graceful fallback so the page renders even if a provider is down.
  const holdings = await prisma.holding.findMany({
    where: { userId },
    orderBy: { buyDate: "desc" },
  });
  const [quotes, fx] = await Promise.all([
    getQuotes(holdings.map((h) => h.symbol)),
    getFxConverter(displayCurrency),
  ]);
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
    const v = toDisplay(r._sum.amount ?? 0, r.currency);
    return sum + (r.type === "INCOME" ? v : -v);
  }, 0);
  const goalsData = goals.map((g) => ({
    id: g.id,
    name: g.name,
    target: g.targetAmount !== null ? Number(g.targetAmount) : null,
    allocated: Number(g.allocatedAmount),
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
          />
        </TabsContent>

        <TabsContent value="budgets" className="space-y-4">
          <h2 className="text-lg font-medium">Monthly budgets · this month</h2>
          <BudgetManager
            categories={categoryOptions}
            budgets={budgetData}
            spentSek={spentSek}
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
