import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { convert, isCurrency, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { SummaryCards } from "./_components/summary-cards";
import { SpendingChart } from "./_components/spending-chart";
import { TransactionForm } from "./_components/transaction-form";
import { TransactionList } from "./_components/transaction-list";
import { CurrencyToggle } from "./_components/currency-toggle";
import { ManageCategoriesDialog } from "./_components/manage-categories-dialog";
import { SignOutButton } from "./_components/sign-out-button";

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const userId = session.user.id;

  const cookieCurrency = (await cookies()).get("displayCurrency")?.value;
  const displayCurrency: Currency = isCurrency(cookieCurrency)
    ? cookieCurrency
    : DEFAULT_CURRENCY;

  // Current month window
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const [transactions, categories, byCategory] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId },
      include: { category: true },
      orderBy: { date: "desc" },
      take: 50,
    }),
    prisma.category.findMany({
      where: { OR: [{ userId }, { isDefault: true }] },
      orderBy: { name: "asc" },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "currency"],
      where: { userId, type: "EXPENSE", date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
  ]);

  // Decimal -> number happens here on the server before crossing to the client.
  // Every amount is converted into the chosen display currency before summing so
  // mixed-currency rows are never added together raw (see CLAUDE.md).
  const toDisplay = (amount: unknown, currency: string) =>
    convert(Number(amount), isCurrency(currency) ? currency : DEFAULT_CURRENCY, displayCurrency);

  const monthlyTotals = transactions.filter(
    (t) => t.date >= monthStart && t.date < monthEnd
  );
  const income = monthlyTotals
    .filter((t) => t.type === "INCOME")
    .reduce((sum, t) => sum + toDisplay(t.amount, t.currency), 0);
  const expenses = monthlyTotals
    .filter((t) => t.type === "EXPENSE")
    .reduce((sum, t) => sum + toDisplay(t.amount, t.currency), 0);

  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  // Rows are grouped by (categoryId, currency); fold each into the category total
  // in display currency.
  const chartTotals = new Map<string, number>();
  for (const row of byCategory) {
    const name = row.categoryId
      ? categoryName.get(row.categoryId) ?? "Uncategorized"
      : "Uncategorized";
    chartTotals.set(name, (chartTotals.get(name) ?? 0) + toDisplay(row._sum.amount ?? 0, row.currency));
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
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Finance Tracker</h1>
          <p className="text-sm text-muted-foreground">Welcome, {session.user.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <CurrencyToggle value={displayCurrency} />
          <SignOutButton />
        </div>
      </header>

      <SummaryCards income={income} expenses={expenses} displayCurrency={displayCurrency} />

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Add transaction</h2>
            <ManageCategoriesDialog categories={manageCategories} />
          </div>
          <TransactionForm categories={categoryOptions} />
        </div>
        <div className="space-y-4">
          <h2 className="text-lg font-medium">This month by category</h2>
          <SpendingChart data={chartData} displayCurrency={displayCurrency} />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-medium">Recent transactions</h2>
        <TransactionList transactions={listData} />
      </div>
    </main>
  );
}
