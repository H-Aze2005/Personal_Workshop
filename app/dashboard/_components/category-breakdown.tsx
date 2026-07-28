import { Card, CardContent } from "@/components/ui/card";
import { CATEGORY_REST } from "@/lib/brand";
import { formatCurrency } from "@/lib/utils";

export type CategorySlice = {
  /** Category id, or "uncategorized". Used for a stable colour, not for lookup. */
  key: string;
  name: string;
  value: number;
  color: string;
};

const TOP_N = 8;

/**
 * Spending by category as a ranked list of bars rather than a donut.
 *
 * Same instrument as the flow bar at a different scale, and honest about what it
 * is for: comparing categories against each other. Arc angles are the hardest
 * encoding to compare by eye; lengths against a shared baseline are the easiest.
 *
 * A server component — dropping Recharts here also drops the unstyled default
 * tooltip, which rendered a white box in dark mode.
 */
export function CategoryBreakdown({
  data,
  displayCurrency,
}: {
  data: CategorySlice[];
  displayCurrency: string;
}) {
  if (data.length === 0) {
    return (
      <Card>
        <CardContent className="flex h-full min-h-[16rem] items-center justify-center p-6 text-center text-sm text-muted-foreground">
          No spending in this period yet. Categorise an expense and it shows up
          here.
        </CardContent>
      </Card>
    );
  }

  const total = data.reduce((sum, d) => sum + d.value, 0);

  // Everything past the top N collapses into one row, so a long tail of small
  // categories can't push the ones that matter off the panel.
  const head = data.slice(0, TOP_N);
  const tail = data.slice(TOP_N);
  const rows =
    tail.length > 0
      ? [
          ...head,
          {
            key: "rest",
            name: `${tail.length} smaller ${tail.length === 1 ? "category" : "categories"}`,
            value: tail.reduce((sum, d) => sum + d.value, 0),
            color: CATEGORY_REST,
          },
        ]
      : head;

  // Bars are scaled against the largest category, not the total — the point of
  // the panel is which category is biggest, and a share-of-total scale flattens
  // everything when spending is spread evenly.
  const max = Math.max(...rows.map((r) => r.value));

  return (
    <Card>
      <CardContent className="space-y-3.5 p-5">
        {rows.map((row) => {
          const share = total > 0 ? (row.value / total) * 100 : 0;
          return (
            <div key={row.key} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate">{row.name}</span>
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="num text-sm font-medium">
                    {formatCurrency(row.value, displayCurrency)}
                  </span>
                  <span className="num w-10 text-right text-xs text-muted-foreground">
                    {share.toFixed(0)}%
                  </span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="bar-fill h-full rounded-full"
                  style={{
                    width: `${max > 0 ? Math.max(1.5, (row.value / max) * 100) : 0}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
