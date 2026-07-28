"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteHolding } from "@/app/actions/holdings";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AddHoldingDialog } from "./add-holding-dialog";
import { StatRow } from "./stat-row";

export type HoldingRow = {
  id: string;
  symbol: string;
  name: string | null;
  quantity: number;
  buyPrice: number;
  buyCurrency: string;
  buyDate: string; // ISO
  priceNative: number | null;
  quoteCurrency: string | null;
  cost: number; // display currency
  value: number | null; // display currency
  pl: number | null;
  plPct: number | null;
};

export type PortfolioTotals = {
  value: number;
  cost: number; // cost of priced holdings (matches value basis)
  pl: number;
  plPct: number | null;
  invested: number; // all-in cost incl. unpriced holdings
};

// Gains sit on the "in" pole of the value axis, losses on the "out" pole — the
// same encoding the flow bar and the transaction list use.
function plClass(n: number | null) {
  if (n === null) return "text-muted-foreground";
  return n >= 0 ? "text-flow-in" : "text-flow-out";
}
function pct(n: number | null) {
  if (n === null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function InvestmentsPanel({
  rows,
  totals,
  displayCurrency,
}: {
  rows: HoldingRow[];
  totals: PortfolioTotals;
  displayCurrency: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">Investments</h2>
        <AddHoldingDialog />
      </div>

      <StatRow
        items={[
          {
            label: "Portfolio value",
            value: formatCurrency(totals.value, displayCurrency),
          },
          {
            label: "Invested",
            value: formatCurrency(totals.invested, displayCurrency),
          },
          {
            label: "Profit / loss",
            value: formatCurrency(totals.pl, displayCurrency),
            tone: totals.pl >= 0 ? "in" : "out",
            note: pct(totals.plPct),
          },
        ]}
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            No holdings yet. Add one and its live price, value and profit appear
            here.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">
                    <span className="num">{h.symbol}</span>
                    {h.name ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {h.name}
                      </span>
                    ) : null}
                  </p>
                  <p className="num text-xs text-muted-foreground">
                    {h.quantity} @ {formatCurrency(h.buyPrice, h.buyCurrency)} ·{" "}
                    {formatDate(h.buyDate)}
                    {h.priceNative !== null && h.quoteCurrency
                      ? ` · now ${formatCurrency(h.priceNative, h.quoteCurrency)}`
                      : " · price unavailable"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                  <div className="text-right">
                    <span className="num block font-semibold">
                      {h.value !== null ? formatCurrency(h.value, displayCurrency) : "—"}
                    </span>
                    <span className={`num block text-xs ${plClass(h.pl)}`}>
                      {h.pl !== null ? formatCurrency(h.pl, displayCurrency) : ""} {pct(h.plPct)}
                    </span>
                  </div>
                  <ConfirmDialog
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${h.symbol}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    }
                    title={`Delete ${h.symbol}?`}
                    description={`${h.quantity} @ ${formatCurrency(
                      h.buyPrice,
                      h.buyCurrency
                    )}, bought ${formatDate(h.buyDate)}. This can't be undone.`}
                    pending={pending}
                    onConfirm={() => startTransition(() => deleteHolding(h.id).then(() => {}))}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
