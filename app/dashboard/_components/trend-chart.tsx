"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { FLOW_HEX } from "@/lib/brand";
import { formatCurrency } from "@/lib/utils";

export type TrendPoint = {
  label: string;
  income: number;
  expenses: number;
  net: number;
};

function ChartTooltip({
  active,
  payload,
  label,
  displayCurrency,
  colors,
}: {
  active?: boolean;
  payload?: { name?: string; dataKey?: string | number; value?: number; color?: string }[];
  label?: string;
  displayCurrency: string;
  colors: Record<string, string>;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-overlay">
      <div className="eyebrow mb-2">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey)}
            className="flex items-center justify-between gap-5 text-sm"
          >
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: colors[String(entry.dataKey)] }}
              />
              {entry.name}
            </span>
            <span className="num font-medium">
              {formatCurrency(entry.value ?? 0, displayCurrency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Series colours come from the value axis: money in is blue, money out is red,
 * and net is the brand violet — the point on the mark's gradient where the two
 * meet. `theme` is passed in because Recharts needs literal colours; see
 * FLOW_HEX in lib/brand.ts.
 */
export function TrendChart({
  data,
  displayCurrency,
  theme,
}: {
  data: TrendPoint[];
  displayCurrency: string;
  theme: "light" | "dark";
}) {
  const c = FLOW_HEX[theme];
  const series = [
    { key: "income", name: "In", color: c.in },
    { key: "expenses", name: "Out", color: c.out },
    { key: "net", name: "Net", color: c.mid },
  ];

  if (data.length < 2) {
    return (
      <Card>
        <CardContent className="flex h-64 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Not enough data in this period to show a trend. Pick a longer period, or
          log a few more days.
        </CardContent>
      </Card>
    );
  }

  // Compact axis ticks (e.g. 12k) so long currency strings don't crowd the chart.
  const compact = (v: number) =>
    Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v));

  const tick = { fontSize: 11, fontFamily: "var(--font-mono)", fill: c.axis };
  const colorByKey = Object.fromEntries(series.map((s) => [s.key, s.color]));

  return (
    <Card>
      <CardContent className="h-72 p-5">
        {/* Hand-rolled legend: Recharts' default one can't be set in the mono or
            aligned with the rest of the panel's type. */}
        <div className="mb-3 flex items-center gap-4">
          {series.map((s) => (
            <span
              key={s.key}
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.name}
            </span>
          ))}
        </div>
        <ResponsiveContainer width="100%" height="87%">
          <LineChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            {/* Horizontal rules only — vertical ones add a grid the data doesn't need. */}
            <CartesianGrid vertical={false} strokeDasharray="2 4" stroke={c.grid} />
            <XAxis
              dataKey="label"
              tick={tick}
              tickLine={false}
              axisLine={false}
              minTickGap={16}
            />
            <YAxis
              tickFormatter={compact}
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={40}
            />
            <Tooltip
              cursor={{ stroke: c.grid, strokeWidth: 1 }}
              content={
                <ChartTooltip displayCurrency={displayCurrency} colors={colorByKey} />
              }
            />
            {series.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
