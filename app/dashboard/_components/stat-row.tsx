import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * A row of related figures in one panel, split by hairlines rather than sitting
 * in three separate cards.
 *
 * Three cards read as three unrelated things; these are three views of one
 * position, so they share a surface. Used by the Investments and Goals tabs —
 * the Overview deliberately has no stat row at all, because the flow bar says
 * the same thing with geometry.
 */
export function StatRow({
  items,
}: {
  items: { label: string; value: string; tone?: "neutral" | "in" | "out"; note?: string }[];
}) {
  return (
    <Card className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {items.map((item) => (
        <div key={item.label} className="p-5">
          <div className="eyebrow">{item.label}</div>
          <div
            className={cn(
              "num mt-1.5 text-[26px] font-semibold leading-none tracking-tightest",
              item.tone === "in" && "text-flow-in",
              item.tone === "out" && "text-flow-out"
            )}
          >
            {item.value}
          </div>
          {item.note && (
            <div className="mt-1 text-[13px] text-muted-foreground">{item.note}</div>
          )}
        </div>
      ))}
    </Card>
  );
}
