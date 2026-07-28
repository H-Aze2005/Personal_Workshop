import { formatCurrency } from "@/lib/utils";

/**
 * The signature instrument: the mark's ring, unrolled and cut at break-even.
 *
 * Money in occupies the left (blue) end, money out the right (red) end, and the
 * seam between them sits at income / (income + expenses). A tick at 50% marks
 * break-even, so the distance from the seam to the tick IS the net — the figure
 * is read as a position, not merely printed underneath.
 *
 * A server component. The seam animates out from centre on load via a CSS
 * keyframe driven by the inline `--split` custom property, so there is no client
 * bundle and no hydration flash. Suppressed under prefers-reduced-motion.
 *
 * Receives values already converted to the display currency by the dashboard
 * page — client components never call a converter (convention 9).
 */
export function FlowBar({
  income,
  expenses,
  displayCurrency,
  periodLabel,
}: {
  income: number;
  expenses: number;
  displayCurrency: string;
  periodLabel: string;
}) {
  const net = income - expenses;
  const total = income + expenses;
  const empty = total <= 0;

  // A sliver still has to be visible, but the printed figures always state the
  // real numbers — the floor may lie about the geometry, never about the money.
  const rawSplit = empty ? 50 : (income / total) * 100;
  const split = empty ? 50 : Math.min(98, Math.max(2, rawSplit));

  return (
    <section
      aria-label={`Cash flow for ${periodLabel}`}
      className="rounded-panel border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="eyebrow">{periodLabel}</span>
        {!empty && (
          <span className="text-[13px] text-muted-foreground">
            {net >= 0 ? "kept" : "overspent"}{" "}
            <span
              className={`num font-semibold ${net >= 0 ? "text-flow-in" : "text-flow-out"}`}
            >
              {formatCurrency(Math.abs(net), displayCurrency)}
            </span>
          </span>
        )}
      </div>

      {empty ? (
        <div className="mt-4">
          <div className="h-14 rounded-lg border border-dashed border-border bg-muted/40" />
          <p className="mt-3 text-sm text-muted-foreground">
            Nothing logged for this period. Add an income or expense and the bar
            fills from both ends.
          </p>
        </div>
      ) : (
        <>
          <div className="relative mt-4">
            <div className="flex h-14 overflow-hidden rounded-lg">
              {/* Left to right the bar reproduces the mark: blue at the far edge,
                  through the brand violet at the seam, to red at the far end. */}
              <div
                className="flow-split shrink-0 bg-gradient-to-r from-flow-in to-flow-mid"
                style={{ "--split": `${split}%` } as React.CSSProperties}
              />
              <div className="flex-1 bg-gradient-to-r from-flow-mid to-flow-out" />
            </div>

            {/* Break-even. The gap between this and the seam is the net. */}
            <div
              className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-card/70"
              aria-hidden="true"
            />
          </div>

          <div className="mt-3 flex items-start justify-between gap-4">
            <div>
              <div className="num text-[22px] font-semibold leading-tight text-flow-in">
                {formatCurrency(income, displayCurrency)}
              </div>
              <div className="text-[13px] text-muted-foreground">in</div>
            </div>

            <div className="hidden self-center text-center sm:block">
              <div className="eyebrow">break-even</div>
            </div>

            <div className="text-right">
              <div className="num text-[22px] font-semibold leading-tight text-flow-out">
                {formatCurrency(expenses, displayCurrency)}
              </div>
              <div className="text-[13px] text-muted-foreground">out</div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
