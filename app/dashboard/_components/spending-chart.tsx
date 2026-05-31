"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

const COLORS = ["#6366f1", "#22c55e", "#f97316", "#ec4899", "#eab308", "#06b6d4", "#a855f7"];

export function SpendingChart({
  data,
  displayCurrency,
}: {
  data: { name: string; value: number }[];
  displayCurrency: string;
}) {
  if (data.length === 0) {
    return (
      <Card>
        <CardContent className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          No expenses recorded this month yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="h-64 pt-6">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v: number) => formatCurrency(v, displayCurrency)} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
