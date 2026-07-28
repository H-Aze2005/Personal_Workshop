"use client";

import { useMemo, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/utils";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { EditTransactionDialog } from "./edit-transaction-dialog";

type Item = {
  id: string;
  amount: number; // native currency, as recorded
  amountDisplay: number; // converted server-side; see lib/fx.ts
  currency: string;
  type: "INCOME" | "EXPENSE";
  description: string | null;
  date: string;
  categoryId: string | null;
  categoryName: string | null;
};

type Category = { id: string; name: string };

type SortKey = "date-desc" | "date-asc" | "amount-desc" | "amount-asc";

export function TransactionList({
  transactions,
  categories,
  displayCurrency,
  total,
}: {
  transactions: Item[];
  categories: Category[];
  displayCurrency: Currency;
  total: number; // rows in the period; may exceed what was loaded
}) {
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [currency, setCurrency] = useState("ALL");
  const [sort, setSort] = useState<SortKey>("date-desc");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = transactions.filter((t) => {
      if (type !== "ALL" && t.type !== type) return false;
      if (currency !== "ALL" && t.currency !== currency) return false;
      if (category !== "ALL" && (t.categoryName ?? "Uncategorized") !== category) return false;
      if (q) {
        const haystack = `${t.description ?? ""} ${t.categoryName ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (sort) {
        case "date-asc":
          return a.date.localeCompare(b.date);
        // Sort on the converted amount so a mixed-currency list orders by real
        // value rather than by raw number.
        case "amount-desc":
          return b.amountDisplay - a.amountDisplay;
        case "amount-asc":
          return a.amountDisplay - b.amountDisplay;
        case "date-desc":
        default:
          return b.date.localeCompare(a.date);
      }
    });
    return sorted;
  }, [transactions, search, type, category, currency, sort]);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="lg:col-span-1"
        />
        <Select value={type} onValueChange={setType}>
          <SelectTrigger aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            <SelectItem value="INCOME">Income</SelectItem>
            <SelectItem value="EXPENSE">Expense</SelectItem>
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="Filter by category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.name}>
                {c.name}
              </SelectItem>
            ))}
            <SelectItem value="Uncategorized">Uncategorized</SelectItem>
          </SelectContent>
        </Select>
        <Select value={currency} onValueChange={setCurrency}>
          <SelectTrigger aria-label="Filter by currency">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All currencies</SelectItem>
            {CURRENCIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="date-desc">Newest first</SelectItem>
            <SelectItem value="date-asc">Oldest first</SelectItem>
            <SelectItem value="amount-desc">Amount: high to low</SelectItem>
            <SelectItem value="amount-asc">Amount: low to high</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p className="text-xs text-muted-foreground">
        {visible.length} of {transactions.length} transaction
        {transactions.length === 1 ? "" : "s"}
        {transactions.length < total && (
          <>
            {" · "}
            <span className="text-warn">
              showing the {transactions.length} most recent of {total} in this period
            </span>
          </>
        )}
      </p>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {transactions.length === 0
              ? "No transactions in this period."
              : "No transactions match these filters."}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {visible.map((t) => {
              const differs = t.currency !== displayCurrency;
              return (
              <div key={t.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {t.description || t.categoryName || "Transaction"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className="num">{formatDate(t.date)}</span>
                    {t.categoryName ? ` · ${t.categoryName}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                  <span className="text-right">
                    <span
                      className={`num block font-semibold ${
                        t.type === "INCOME" ? "text-flow-in" : "text-flow-out"
                      }`}
                    >
                      {t.type === "INCOME" ? "+" : "−"}
                      {formatCurrency(t.amountDisplay, displayCurrency)}
                    </span>
                    {differs && (
                      <span className="num block text-xs text-muted-foreground">
                        {formatCurrency(t.amount, t.currency)}
                      </span>
                    )}
                  </span>
                  <EditTransactionDialog transaction={t} categories={categories} />
                  <ConfirmDialog
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label="Delete transaction"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    }
                    title="Delete this transaction?"
                    description={`${t.description || t.categoryName || "Transaction"} · ${formatCurrency(
                      t.amountDisplay,
                      displayCurrency
                    )} on ${formatDate(t.date)}. This can't be undone.`}
                    pending={pending}
                    onConfirm={() =>
                      startTransition(() => deleteTransaction(t.id).then(() => {}))
                    }
                  />
                </div>
              </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
