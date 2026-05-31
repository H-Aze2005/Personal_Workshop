"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES } from "@/lib/currency";

// Display currency lives in a cookie so the server component can read it and
// convert all amounts before rendering. Changing it re-fetches the dashboard.
export function CurrencyToggle({ value }: { value: string }) {
  const router = useRouter();

  function onChange(next: string) {
    document.cookie = `displayCurrency=${next};path=/;max-age=31536000`;
    router.refresh();
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-[110px]" aria-label="Display currency">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CURRENCIES.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
