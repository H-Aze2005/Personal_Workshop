"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { CURRENCIES } from "@/lib/currency";

// Display currency lives in a cookie so the server component can read it and
// convert all amounts before rendering. Changing it re-fetches the dashboard.
export function CurrencyToggle({ value }: { value: string }) {
  const router = useRouter();

  function select(next: string) {
    if (next === value) return;
    document.cookie = `displayCurrency=${next};path=/;max-age=31536000`;
    router.refresh();
  }

  return (
    <div
      role="group"
      aria-label="Display currency"
      className="inline-flex h-10 items-center rounded-md border border-input bg-background p-1"
    >
      {CURRENCIES.map((c) => {
        const active = c === value;
        return (
          <button
            key={c}
            type="button"
            onClick={() => select(c)}
            aria-pressed={active}
            className={cn(
              "h-full rounded-sm px-3 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}
