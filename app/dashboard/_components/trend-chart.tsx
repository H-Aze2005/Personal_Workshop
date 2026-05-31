"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

export type TrendPoint = {
  label: string;
  income: number;
  expenses: number;
  net: number;
};

export function TrendChart({
  data,
  displayCurrency,
}: {
  data: TrendPoint[];
  displayCurrency: string;
}) {
  if (data.length < 2) {
    return (
      <Card>
        <CardContent className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          Not enough data in this period to show a trend.
        </CardContent>
      </Card>
    );
  }

  // Compact axis ticks (e.g. 12k) so long currency strings don't crowd the chart.
  const compact = (v: number) =>
    Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v));

  return (
    <Card>
      <CardContent className="h-72 pt-6">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
            <YAxis tickFormatter={compact} tick={{ fontSize: 12 }} width={40} />
            <Tooltip
              formatter={(v: number, name) => [formatCurrency(v, displayCurrency), name]}
            />
            <Legend />
            <Line type="monotone" dataKey="income" name="Income" stroke="#22c55e" dot={false} strokeWidth={2} />
            <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#ef4444" dot={false} strokeWidth={2} />
            <Line type="monotone" dataKey="net" name="Net" stroke="#6366f1" dot={false} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
