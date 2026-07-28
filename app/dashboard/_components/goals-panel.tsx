"use client";

import { useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { createGoal, updateGoal, deleteGoal } from "@/app/actions/goals";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/utils";
import { CURRENCIES, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { StatRow } from "./stat-row";

export type Goal = {
  id: string;
  name: string;
  target: number | null; // native currency, as set
  targetDisplay: number | null; // converted server-side; see lib/fx.ts
  allocated: number;
  allocatedDisplay: number;
  currency: string;
};

export function GoalsPanel({
  goals,
  potDisplay,
  displayCurrency,
}: {
  goals: Goal[];
  potDisplay: number;
  displayCurrency: Currency;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [createCurrency, setCreateCurrency] = useState(DEFAULT_CURRENCY as string);
  const createRef = useRef<HTMLFormElement>(null);

  const allocatedTotal = goals.reduce((s, g) => s + g.allocatedDisplay, 0);
  const unallocated = potDisplay - allocatedTotal;

  function saveAllocation(g: Goal) {
    const raw = alloc[g.id];
    if (raw === undefined || raw === "") return;
    setError(null);
    const formData = new FormData();
    formData.set("allocatedAmount", raw);
    startTransition(async () => {
      const res = await updateGoal(g.id, formData);
      if (res?.error) setError(res.error);
      else setAlloc((a) => ({ ...a, [g.id]: "" }));
    });
  }

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteGoal(id);
      if (res?.error) setError(res.error);
    });
  }

  function create(formData: FormData) {
    formData.set("currency", createCurrency);
    setError(null);
    startTransition(async () => {
      const res = await createGoal(formData);
      if (res?.error) setError(res.error);
      else createRef.current?.reset();
    });
  }

  return (
    <div className="space-y-4">
      <StatRow
        items={[
          {
            label: "Savings pot",
            value: formatCurrency(potDisplay, displayCurrency),
            note: "all-time cash net",
          },
          {
            label: "Allocated",
            value: formatCurrency(allocatedTotal, displayCurrency),
            note: "earmarked across goals",
          },
          {
            label: "Unallocated",
            value: formatCurrency(unallocated, displayCurrency),
            tone: unallocated < 0 ? "out" : "in",
            note: "free to assign",
          },
        ]}
      />

      {unallocated < 0 && (
        <p className="text-sm text-flow-out">
          You&apos;ve allocated more than your available cash. Reduce a goal&apos;s amount.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {goals.length > 0 && (
        <Card>
          <CardContent className="divide-y p-0">
            {goals.map((g) => {
              const cur = g.currency;
              // Amounts arrive in the display currency; the ratio is currency-independent.
              const allocatedDisp = g.allocatedDisplay;
              const targetDisp = g.target ? g.targetDisplay : null;
              const pctVal =
                g.target && g.target > 0 ? Math.min(100, (g.allocated / g.target) * 100) : null;
              return (
                <div key={g.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{g.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="num text-sm text-muted-foreground">
                        {formatCurrency(allocatedDisp, displayCurrency)}
                        {targetDisp !== null ? ` / ${formatCurrency(targetDisp, displayCurrency)}` : ""}
                      </span>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Delete ${g.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        }
                        title={`Delete "${g.name}"?`}
                        description="This can't be undone."
                        consequences={[
                          `${formatCurrency(allocatedDisp, displayCurrency)} will return to your unallocated balance.`,
                          "No transactions are affected — goals only earmark money.",
                        ]}
                        pending={pending}
                        onConfirm={() => remove(g.id)}
                      />
                    </div>
                  </div>
                  {/* The mirror of the budget bar: saving is money coming in, so
                      progress runs violet -> blue as the target approaches, where
                      a budget runs violet -> red. Same axis, opposite pole. */}
                  {pctVal !== null && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="bar-fill h-full rounded-full"
                        style={{
                          width: `${pctVal}%`,
                          backgroundImage:
                            "linear-gradient(to right, hsl(var(--flow-mid)), hsl(var(--flow-in)))",
                          backgroundSize:
                            pctVal > 0 ? `${10000 / pctVal}% 100%` : "100% 100%",
                        }}
                      />
                    </div>
                  )}
                  {/* This replaces the allocated total rather than adding to it, so
                      the label has to say so — "New amount" read as an increment. */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label={`Total allocated to ${g.name} in ${cur}`}
                      placeholder={`Total allocated (${cur})`}
                      value={alloc[g.id] ?? ""}
                      onChange={(e) => setAlloc((a) => ({ ...a, [g.id]: e.target.value }))}
                      className="w-44"
                    />
                    <Button
                      variant="outline"
                      disabled={pending || !alloc[g.id]}
                      onClick={() => saveAllocation(g)}
                    >
                      Set total
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      replaces, doesn&apos;t add
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5">
          <form ref={createRef} action={create} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="goal-name">New goal</Label>
              <Input id="goal-name" name="name" placeholder="e.g. Emergency fund" required maxLength={60} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="goal-target">Target (optional)</Label>
              <Input id="goal-target" name="targetAmount" type="number" step="0.01" min="0" />
            </div>
            <div className="space-y-1">
              <Label>Currency</Label>
              <Select value={createCurrency} onValueChange={setCreateCurrency}>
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
            <div className="sm:col-span-4">
              <Button type="submit" disabled={pending}>
                Add goal
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
