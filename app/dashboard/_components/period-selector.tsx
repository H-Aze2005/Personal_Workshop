"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PERIOD_PRESETS, type PeriodKey } from "@/lib/period";

// Period state lives in the URL so the server component can resolve the window
// and re-fetch. Presets navigate immediately; custom range applies on submit.
export function PeriodSelector({
  value,
  from,
  to,
}: {
  value: PeriodKey;
  from?: string;
  to?: string;
}) {
  const router = useRouter();
  // Local selection so choosing "Custom range" reveals the date inputs even
  // before any dates exist (the server can't resolve a custom window yet).
  const [selected, setSelected] = useState<string>(value);
  const [customFrom, setCustomFrom] = useState(from ?? "");
  const [customTo, setCustomTo] = useState(to ?? "");

  function onPreset(next: string) {
    setSelected(next);
    // For custom, wait for the user to pick dates + Apply; presets navigate now.
    if (next !== "custom") router.push(`/dashboard?period=${next}`);
  }

  function applyCustom() {
    if (!customFrom || !customTo) return;
    router.push(`/dashboard?period=custom&from=${customFrom}&to=${customTo}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select value={selected} onValueChange={onPreset}>
        <SelectTrigger className="w-[160px]" aria-label="Analysis period">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIOD_PRESETS.map((p) => (
            <SelectItem key={p.key} value={p.key}>
              {p.label}
            </SelectItem>
          ))}
          <SelectItem value="custom">Custom range</SelectItem>
        </SelectContent>
      </Select>

      {selected === "custom" && (
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="from" className="text-xs">
              From
            </Label>
            <Input
              id="from"
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="w-[150px]"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="to" className="text-xs">
              To
            </Label>
            <Input
              id="to"
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => setCustomTo(e.target.value)}
              className="w-[150px]"
            />
          </div>
          <Button type="button" variant="outline" onClick={applyCustom} disabled={!customFrom || !customTo}>
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}
