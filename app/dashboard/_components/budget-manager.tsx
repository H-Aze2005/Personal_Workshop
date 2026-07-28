"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { upsertBudget, deleteBudget } from "@/app/actions/budgets";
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
import { formatCurrency } from "@/lib/utils";
import { CURRENCIES, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";

type Category = { id: string; name: string };
type Budget = {
  categoryId: string;
  amount: number; // native currency, as set
  currency: string;
  limitDisplay: number; // converted server-side; see lib/fx.ts
};

export function BudgetManager({
  categories,
  budgets,
  spentDisplay,
  displayCurrency,
}: {
  categories: Category[];
  budgets: Budget[];
  // Current-month EXPENSE per category, already in the display currency.
  spentDisplay: Record<string, number>;
  displayCurrency: Currency;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Draft amount/currency inputs keyed by categoryId.
  const [draft, setDraft] = useState<Record<string, { amount: string; currency: string }>>({});

  const budgetByCat = new Map(budgets.map((b) => [b.categoryId, b]));

  function getDraft(id: string) {
    return draft[id] ?? { amount: "", currency: DEFAULT_CURRENCY as string };
  }
  function setDraftFor(id: string, patch: Partial<{ amount: string; currency: string }>) {
    setDraft((d) => ({ ...d, [id]: { ...getDraft(id), ...patch } }));
  }

  function save(categoryId: string) {
    const d = getDraft(categoryId);
    if (!d.amount) return;
    setError(null);
    const formData = new FormData();
    formData.set("categoryId", categoryId);
    formData.set("amount", d.amount);
    formData.set("currency", d.currency);
    startTransition(async () => {
      const res = await upsertBudget(formData);
      if (res?.error) setError(res.error);
      else setDraftFor(categoryId, { amount: "" });
    });
  }

  function remove(categoryId: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteBudget(categoryId);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Card>
        <CardContent className="divide-y p-0">
          {categories.map((c) => {
            const budget = budgetByCat.get(c.id);

            if (budget) {
              // Both already in the display currency, so the toggle applies.
              const spent = spentDisplay[c.id] ?? 0;
              const limit = budget.limitDisplay;
              const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
              const over = spent > limit;
              return (
                <div key={c.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{c.name}</span>
                    <div className="flex items-center gap-3">
                      <span
                        className={`num text-sm ${over ? "text-flow-out" : "text-muted-foreground"}`}
                      >
                        {formatCurrency(spent, displayCurrency)} /{" "}
                        {formatCurrency(limit, displayCurrency)}
                      </span>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove budget for ${c.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        }
                        title={`Remove the ${c.name} budget?`}
                        description={`The ${formatCurrency(
                          limit,
                          displayCurrency
                        )} limit will be removed. Your transactions are not affected.`}
                        confirmLabel="Remove"
                        pending={pending}
                        onConfirm={() => remove(c.id)}
                      />
                    </div>
                  </div>
                  {/* Spending is money going out, so the bar rides the out half of
                      the mark's spectrum: violet at zero, reddening as it nears the
                      limit. The gradient is scaled to the TRACK, not the fill, so
                      the colour at the fill's edge reports how close you are. */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="bar-fill h-full rounded-full"
                      style={{
                        width: `${over ? 100 : pct}%`,
                        backgroundImage: over
                          ? undefined
                          : "linear-gradient(to right, hsl(var(--flow-mid)), hsl(var(--flow-out)))",
                        backgroundSize: pct > 0 ? `${10000 / pct}% 100%` : "100% 100%",
                        backgroundColor: over ? "hsl(var(--flow-out))" : undefined,
                      }}
                    />
                  </div>
                  {over && (
                    <p className="text-xs text-flow-out">
                      Over by{" "}
                      <span className="num">
                        {formatCurrency(spent - limit, displayCurrency)}
                      </span>
                    </p>
                  )}
                </div>
              );
            }

            // No budget yet — inline set form.
            const d = getDraft(c.id);
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 p-4"
              >
                <span className="font-medium text-muted-foreground">{c.name}</span>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Set budget"
                    value={d.amount}
                    onChange={(e) => setDraftFor(c.id, { amount: e.target.value })}
                    className="w-32"
                  />
                  <Select value={d.currency} onValueChange={(v) => setDraftFor(c.id, { currency: v })}>
                    <SelectTrigger className="w-[90px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((cu) => (
                        <SelectItem key={cu} value={cu}>
                          {cu}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button disabled={pending || !d.amount} onClick={() => save(c.id)}>
                    Set
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
