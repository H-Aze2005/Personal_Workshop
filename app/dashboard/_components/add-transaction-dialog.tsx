"use client";

import { useRef, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { addTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DEFAULT_CURRENCY } from "@/lib/currency";
import {
  NO_CATEGORY,
  TransactionFields,
  type CategoryOption,
} from "./transaction-fields";

function today() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The app's primary action, in the page header so it reaches every tab.
 *
 * Lives in a dialog rather than permanently on Overview: five empty inputs took a
 * third of the page to serve something used for ten seconds at a time, and the
 * form being on Overview meant logging from Budgets or Goals started with a
 * navigation.
 */
export function AddTransactionDialog({ categories }: { categories: CategoryOption[] }) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState("EXPENSE");
  const [currency, setCurrency] = useState<string>(DEFAULT_CURRENCY);
  const [categoryId, setCategoryId] = useState<string>(NO_CATEGORY);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    formRef.current?.reset();
    setType("EXPENSE");
    setCurrency(DEFAULT_CURRENCY);
    setCategoryId(NO_CATEGORY);
    setError(null);
  }

  function action(formData: FormData) {
    formData.set("type", type);
    formData.set("currency", currency);
    if (categoryId && categoryId !== NO_CATEGORY) formData.set("categoryId", categoryId);
    setError(null);
    startTransition(async () => {
      const result = await addTransaction(formData);
      if (result?.error) {
        // Stay open with the message — closing would discard what was typed.
        setError(typeof result.error === "string" ? result.error : "Invalid input.");
        return;
      }
      reset();
      setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Reopening should be a clean slate rather than the last abandoned draft.
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          {/* The header is already five controls wide; below sm the label goes. */}
          <span className="hidden sm:inline">Add transaction</span>
          <span className="sr-only sm:hidden">Add transaction</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add transaction</DialogTitle>
        </DialogHeader>
        <form ref={formRef} action={action} className="space-y-4">
          <TransactionFields
            idPrefix="add"
            categories={categories}
            type={type}
            onTypeChange={setType}
            currency={currency}
            onCurrencyChange={setCurrency}
            categoryId={categoryId}
            onCategoryChange={setCategoryId}
            defaults={{ date: today() }}
          />

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Adding…" : "Add transaction"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
