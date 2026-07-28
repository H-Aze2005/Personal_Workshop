"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES } from "@/lib/currency";

export type CategoryOption = { id: string; name: string };

// Radix Select reserves "" for "no selection", so an explicit "clear this" choice
// needs its own sentinel value. Declared once here and imported by both the add
// and the edit dialog, which previously each kept their own copy.
export const NO_CATEGORY = "__none__";

/**
 * The five fields a transaction is made of, shared by the add and edit dialogs.
 *
 * The three Radix Selects are controlled, so their state lives in the calling
 * dialog and arrives as props — that dialog is what has to write the values onto
 * the FormData before invoking its server action. Amount, description and date
 * stay uncontrolled with `defaultValue`, which is what lets the edit dialog
 * prefill without a second layer of state.
 */
export function TransactionFields({
  idPrefix,
  categories,
  type,
  onTypeChange,
  currency,
  onCurrencyChange,
  categoryId,
  onCategoryChange,
  defaults,
}: {
  /** Keeps label/input ids unique when both dialogs exist in the same tree. */
  idPrefix: string;
  categories: CategoryOption[];
  type: string;
  onTypeChange: (value: string) => void;
  currency: string;
  onCurrencyChange: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  defaults?: { amount?: number | string; description?: string; date?: string };
}) {
  return (
    <>
      {/* Type and currency are narrow; amount needs the room. Stacks on mobile
          rather than squeezing three controls into 375px. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1.4fr_1fr]">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-type`}>Type</Label>
          <Select value={type} onValueChange={onTypeChange}>
            <SelectTrigger id={`${idPrefix}-type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EXPENSE">Expense</SelectItem>
              <SelectItem value="INCOME">Income</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-amount`}>Amount</Label>
          <Input
            id={`${idPrefix}-amount`}
            name="amount"
            type="number"
            step="0.01"
            min="0"
            defaultValue={defaults?.amount}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-currency`}>Currency</Label>
          <Select value={currency} onValueChange={onCurrencyChange}>
            <SelectTrigger id={`${idPrefix}-currency`}>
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
        <Label htmlFor={`${idPrefix}-category`}>Category</Label>
        <Select value={categoryId} onValueChange={onCategoryChange}>
          <SelectTrigger id={`${idPrefix}-category`}>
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
        <Label htmlFor={`${idPrefix}-description`}>Description</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          placeholder="Optional"
          defaultValue={defaults?.description}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-date`}>Date</Label>
        <Input
          id={`${idPrefix}-date`}
          name="date"
          type="date"
          defaultValue={defaults?.date}
          required
        />
      </div>
    </>
  );
}
