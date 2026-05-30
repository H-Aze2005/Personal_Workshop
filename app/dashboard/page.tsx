import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SummaryCards } from "./_components/summary-cards";
import { SpendingChart } from "./_components/spending-chart";
import { TransactionForm } from "./_components/transaction-form";
import { TransactionList } from "./_components/transaction-list";
import { SignOutButton } from "./_components/sign-out-button";

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const userId = session.user.id;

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
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
  ]);

  // Decimal -> number happens here on the server before crossing to the client.
  const monthlyTotals = transactions.filter(
    (t) => t.date >= monthStart && t.date < monthEnd
  );
  const income = monthlyTotals
    .filter((t) => t.type === "INCOME")
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const expenses = monthlyTotals
    .filter((t) => t.type === "EXPENSE")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const chartData = byCategory
    .map((row) => ({
      name: row.categoryId ? categoryName.get(row.categoryId) ?? "Uncategorized" : "Uncategorized",
      value: Number(row._sum.amount ?? 0),
    }))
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

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Finance Tracker</h1>
          <p className="text-sm text-muted-foreground">Welcome, {session.user.name}</p>
        </div>
        <SignOutButton />
      </header>

      <SummaryCards income={income} expenses={expenses} />

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-lg font-medium">Add transaction</h2>
          <TransactionForm categories={categoryOptions} />
        </div>
        <div className="space-y-4">
          <h2 className="text-lg font-medium">This month by category</h2>
          <SpendingChart data={chartData} />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-medium">Recent transactions</h2>
        <TransactionList transactions={listData} />
      </div>
    </main>
  );
}
