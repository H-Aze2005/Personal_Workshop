import { Card, CardContent } from "@/components/ui/card";

// Placeholder shown while a tab's data streams in behind <Suspense>. Mirrors the
// real panel's shape (a row of stat cards over a list) so the layout doesn't jump.
export function PanelSkeleton({ cards = 3, rows = 3 }: { cards?: number; rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      {/* Matches StatRow: one panel divided by hairlines, not separate cards. */}
      <Card className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="space-y-2.5 p-5">
            <div className="h-2.5 w-24 animate-pulse rounded bg-muted" />
            <div className="h-6 w-32 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </Card>
      <Card>
        <CardContent className="divide-y p-0">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center justify-between p-4">
              <div className="space-y-2">
                <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                <div className="h-3 w-48 animate-pulse rounded bg-muted" />
              </div>
              <div className="h-5 w-24 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
