"use client";

import { useRef, useState, useTransition } from "react";
import { addTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currency";

type Category = { id: string; name: string };

// Radix Select reserves "" for "no selection", so an explicit "clear this" choice
// needs its own sentinel value. Mirrors edit-transaction-dialog.tsx.
const NO_CATEGORY = "__none__";

export function TransactionForm({ categories }: { categories: Category[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState("EXPENSE");
  const [currency, setCurrency] = useState<string>(DEFAULT_CURRENCY);
  const [categoryId, setCategoryId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function action(formData: FormData) {
    formData.set("type", type);
    formData.set("currency", currency);
    if (categoryId && categoryId !== NO_CATEGORY) formData.set("categoryId", categoryId);
    setError(null);
    startTransition(async () => {
      const result = await addTransaction(formData);
      if (result?.error) {
        setError(typeof result.error === "string" ? result.error : "Invalid input.");
        return;
      }
      formRef.current?.reset();
      setCategoryId("");
      setCurrency(DEFAULT_CURRENCY);
    });
  }

  return (
    <Card>
      <CardContent className="p-5">
        <form ref={formRef} action={action} className="space-y-4">
          {/* Type and currency are narrow; amount needs the room. Stacks on
              mobile rather than squeezing three controls into 375px. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1.4fr_1fr]">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXPENSE">Expense</SelectItem>
                  <SelectItem value="INCOME">Income</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input id="amount" name="amount" type="number" step="0.01" min="0" required />
            </div>
            <div className="space-y-2">
              <Label>Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CATEGORY}>No category</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input id="description" name="description" placeholder="Optional" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              name="date"
              type="date"
              defaultValue={new Date().toISOString().slice(0, 10)}
              required
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Saving..." : "Add transaction"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
