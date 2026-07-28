"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteHolding } from "@/app/actions/holdings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AddHoldingDialog } from "./add-holding-dialog";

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

function plClass(n: number | null) {
  if (n === null) return "text-muted-foreground";
  return n >= 0 ? "text-green-600" : "text-red-600";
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
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Investments</h2>
        <AddHoldingDialog />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Portfolio value</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {formatCurrency(totals.value, displayCurrency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Invested</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {formatCurrency(totals.invested, displayCurrency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Profit / Loss</CardTitle>
          </CardHeader>
          <CardContent className={`text-2xl font-semibold ${plClass(totals.pl)}`}>
            {formatCurrency(totals.pl, displayCurrency)}{" "}
            <span className="text-base">({pct(totals.plPct)})</span>
          </CardContent>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No holdings yet. Add one to start tracking.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">
                    {h.symbol}
                    {h.name ? <span className="ml-2 text-xs text-muted-foreground">{h.name}</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {h.quantity} @ {formatCurrency(h.buyPrice, h.buyCurrency)} ·{" "}
                    {formatDate(h.buyDate)}
                    {h.priceNative !== null && h.quoteCurrency
                      ? ` · now ${formatCurrency(h.priceNative, h.quoteCurrency)}`
                      : " · price unavailable"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="block font-semibold">
                      {h.value !== null ? formatCurrency(h.value, displayCurrency) : "—"}
                    </span>
                    <span className={`block text-xs ${plClass(h.pl)}`}>
                      {h.pl !== null ? formatCurrency(h.pl, displayCurrency) : ""} {pct(h.plPct)}
                    </span>
                  </div>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Delete ${h.symbol}`}>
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
