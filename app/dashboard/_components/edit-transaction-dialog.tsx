"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { updateTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  NO_CATEGORY,
  TransactionFields,
  type CategoryOption,
} from "./transaction-fields";

type Tx = {
  id: string;
  amount: number;
  currency: string;
  type: "INCOME" | "EXPENSE";
  description: string | null;
  date: string; // ISO
  categoryId: string | null;
};

export function EditTransactionDialog({
  transaction,
  categories,
}: {
  transaction: Tx;
  categories: CategoryOption[];
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState(transaction.type);
  const [currency, setCurrency] = useState(transaction.currency);
  const [categoryId, setCategoryId] = useState(transaction.categoryId ?? NO_CATEGORY);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function action(formData: FormData) {
    formData.set("type", type);
    formData.set("currency", currency);
    // An empty value tells the action to clear the category rather than leave it.
    formData.set("categoryId", categoryId === NO_CATEGORY ? "" : categoryId);
    setError(null);
    startTransition(async () => {
      const result = await updateTransaction(transaction.id, formData);
      if (result?.error) {
        setError(typeof result.error === "string" ? result.error : "Invalid input.");
        return;
      }
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-foreground"
          aria-label="Edit transaction"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit transaction</DialogTitle>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <TransactionFields
            idPrefix="edit"
            categories={categories}
            type={type}
            onTypeChange={(v) => setType(v as Tx["type"])}
            currency={currency}
            onCurrencyChange={setCurrency}
            categoryId={categoryId}
            onCategoryChange={setCategoryId}
            defaults={{
              amount: transaction.amount,
              description: transaction.description ?? "",
              date: transaction.date.slice(0, 10),
            }}
          />

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
