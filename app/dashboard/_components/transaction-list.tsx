"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

type Item = {
  id: string;
  amount: number;
  currency: string;
  type: "INCOME" | "EXPENSE";
  description: string | null;
  date: string;
  categoryName: string | null;
};

export function TransactionList({ transactions }: { transactions: Item[] }) {
  const [pending, startTransition] = useTransition();

  if (transactions.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          No transactions yet. Add your first one above.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="divide-y p-0">
        {transactions.map((t) => (
          <div key={t.id} className="flex items-center justify-between p-4">
            <div>
              <p className="font-medium">
                {t.description || t.categoryName || "Transaction"}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(t.date).toLocaleDateString()}
                {t.categoryName ? ` · ${t.categoryName}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`font-semibold ${
                  t.type === "INCOME" ? "text-green-600" : "text-red-600"
                }`}
              >
                {t.type === "INCOME" ? "+" : "-"}
                {formatCurrency(t.amount, t.currency)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                disabled={pending}
                onClick={() => startTransition(() => deleteTransaction(t.id).then(() => {}))}
                aria-label="Delete transaction"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
