import { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { resolvePeriod, periodWhere, bucketsFor } from "@/lib/period";
import { getRates, makeConverter } from "@/lib/fx";
import { categoryColor } from "@/lib/brand";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Wordmark } from "@/components/brand/logo";
import { FlowBar } from "./_components/flow-bar";
import { CategoryBreakdown } from "./_components/category-breakdown";
import { TrendChart } from "./_components/trend-chart";
import { BudgetManager } from "./_components/budget-manager";
import { InvestmentsTab } from "./_components/investments-tab";
import { GoalsTab } from "./_components/goals-tab";
import { PanelSkeleton } from "./_components/panel-skeleton";
import { AddTransactionDialog } from "./_components/add-transaction-dialog";
import { TransactionList } from "./_components/transaction-list";
import { CurrencyToggle } from "./_components/currency-toggle";
import { ThemeToggle } from "./_components/theme-toggle";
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

  const cookieStore = await cookies();
  const cookieCurrency = cookieStore.get("displayCurrency")?.value;
  const displayCurrency: Currency = isCurrency(cookieCurrency)
    ? cookieCurrency
    : DEFAULT_CURRENCY;
  const theme = cookieStore.get("theme")?.value === "dark" ? "dark" : "light";

  const period = resolvePeriod(await searchParams);

  // Budgets are always evaluated against the current month, independent of the
  // selected analysis period. UTC to match how dates are stored (see lib/period.ts).
  const nowMonth = new Date();
  const monthStart = new Date(Date.UTC(nowMonth.getUTCFullYear(), nowMonth.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(nowMonth.getUTCFullYear(), nowMonth.getUTCMonth() + 1, 1));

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
    categoryUsage,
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
    // All-time usage per category, so the delete confirmation can say exactly how
    // many transactions will be orphaned rather than warning in the abstract.
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId },
      _count: { _all: true },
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
  //
  // Keyed by category id rather than name so the colour can be derived from the
  // id. The old pie indexed a palette by sort position, which meant a category
  // changed colour whenever its spending rank moved.
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const chartTotals = new Map<string, number>();
  for (const r of categoryTotals) {
    const key = r.categoryId ?? "uncategorized";
    const value = toDisplay(r._sum.amount, r.currency, r.fxRateToSek);
    chartTotals.set(key, (chartTotals.get(key) ?? 0) + value);
  }
  const chartData = [...chartTotals.entries()]
    .map(([key, value]) => {
      const category = categoryById.get(key);
      return {
        key,
        name: category?.name ?? "Uncategorised",
        value,
        color: categoryColor(key, category?.color),
      };
    })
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
  const usageByCategory = new Map(
    categoryUsage.map((r) => [r.categoryId, r._count._all])
  );
  // categoryUsage spans all time, so its total distinguishes "new account" from
  // "nothing in this period" without another query.
  const hasAnyTransactions = categoryUsage.reduce((n, r) => n + r._count._all, 0) > 0;
  const budgetedCategoryIds = new Set(budgets.map((b) => b.categoryId));
  const manageCategories = categories.map((c) => ({
    id: c.id,
    name: c.name,
    isDefault: c.isDefault,
    txCount: usageByCategory.get(c.id) ?? 0,
    hasBudget: budgetedCategoryIds.has(c.id),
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

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1>
          <Wordmark subtitle={session.user.name} />
        </h1>
        {/* The one filled button on screen. It comes first so it isn't adjacent to
            Sign out, and it sits in the header rather than on Overview so a
            transaction can be logged from any tab. */}
        <div className="flex flex-wrap items-center gap-2">
          <AddTransactionDialog categories={categoryOptions} />
          <PeriodSelector value={period.key} from={period.from} to={period.to} />
          <CurrencyToggle value={displayCurrency} />
          <ThemeToggle value={theme} />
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
          {/* A brand-new account otherwise sees only zeroed cards and empty charts,
              with nothing indicating what to do first. */}
          {!hasAnyTransactions && (
            <Card>
              <CardContent className="space-y-1 py-8 text-center">
                <p className="font-medium">Start with one transaction</p>
                <p className="text-sm text-muted-foreground">
                  Use <span className="font-medium text-foreground">Add transaction</span>{" "}
                  at the top. The bar below fills from both ends, and the trend and
                  category breakdown follow.
                </p>
              </CardContent>
            </Card>
          )}

          <FlowBar
            income={income}
            expenses={expenses}
            displayCurrency={displayCurrency}
            periodLabel={period.label}
          />

          <section className="space-y-3">
            <h2 className="eyebrow">Trend · {period.label}</h2>
            <TrendChart
              data={trendData}
              displayCurrency={displayCurrency}
              theme={theme}
            />
          </section>

          {/* Full width now the add form has moved into the header dialog. Longer
              bars against a shared baseline is the whole reason this panel is a
              ranked list rather than a donut, so the extra room is the point. */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow">Where it went · {period.label}</h2>
              <ManageCategoriesDialog categories={manageCategories} />
            </div>
            <CategoryBreakdown data={chartData} displayCurrency={displayCurrency} />
          </section>
        </TabsContent>

        <TabsContent value="transactions" className="space-y-3">
          <h2 className="eyebrow">Transactions · {period.label}</h2>
          <TransactionList
            transactions={listData}
            categories={categoryOptions}
            displayCurrency={displayCurrency}
            total={listTotal}
          />
        </TabsContent>

        <TabsContent value="budgets" className="space-y-4">
          <div className="space-y-1">
            <h2 className="eyebrow">Monthly budgets · this month</h2>
            {/* The page header shows the selected period; budgets deliberately
                ignore it. Saying so avoids two unexplained time concepts on screen. */}
            <p className="text-sm text-muted-foreground">
              Budgets always track the current calendar month, regardless of the period
              selected above.
            </p>
          </div>
          <BudgetManager
            categories={categoryOptions}
            budgets={budgetData}
            spentDisplay={spentDisplay}
            displayCurrency={displayCurrency}
          />
        </TabsContent>

        {/* Investments and Goals each load behind their own boundary so the shell
            and Overview paint without waiting on Yahoo/Frankfurter. */}
        <TabsContent value="investments">
          <Suspense fallback={<PanelSkeleton />}>
            <InvestmentsTab userId={userId} displayCurrency={displayCurrency} />
          </Suspense>
        </TabsContent>

        <TabsContent value="goals" className="space-y-3">
          <h2 className="eyebrow">Savings &amp; goals</h2>
          <Suspense fallback={<PanelSkeleton rows={2} />}>
            <GoalsTab userId={userId} displayCurrency={displayCurrency} />
          </Suspense>
        </TabsContent>
      </Tabs>
    </main>
  );
}
