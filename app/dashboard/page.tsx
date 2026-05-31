import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { convert, isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { resolvePeriod, periodWhere } from "@/lib/period";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SummaryCards } from "./_components/summary-cards";
import { SpendingChart } from "./_components/spending-chart";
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

  const [transactions, categories] = await Promise.all([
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

  const listData = transactions.map((t) => ({
    id: t.id,
    amount: Number(t.amount),
    currency: t.currency,
    type: t.type,
    description: t.description,
    date: t.date.toISOString(),
    categoryName: t.category?.name ?? null,
  }));

  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const manageCategories = categories.map((c) => ({
    id: c.id,
    name: c.name,
    isDefault: c.isDefault,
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
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <SummaryCards
            income={income}
            expenses={expenses}
            displayCurrency={displayCurrency}
            periodLabel={period.label}
          />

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
      </Tabs>
    </main>
  );
}
