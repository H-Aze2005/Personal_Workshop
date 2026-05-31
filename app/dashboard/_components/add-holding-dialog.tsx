"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { addHolding, searchSymbolsAction } from "@/app/actions/holdings";
import type { SymbolHit } from "@/lib/market";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const BUY_CURRENCIES = ["EUR", "USD", "SEK", "GBP", "CHF"];

export function AddHoldingDialog() {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState("");
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [hits, setHits] = useState<SymbolHit[]>([]);
  const [showHits, setShowHits] = useState(false);
  const [buyCurrency, setBuyCurrency] = useState("EUR");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [, startSearch] = useTransition();

  // Debounced symbol search.
  useEffect(() => {
    if (!query.trim() || query === symbol) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      startSearch(async () => {
        const results = await searchSymbolsAction(query);
        setHits(results);
        setShowHits(true);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [query, symbol]);

  function pick(hit: SymbolHit) {
    setSymbol(hit.symbol);
    setQuery(hit.symbol);
    setName(hit.name);
    setShowHits(false);
  }

  function action(formData: FormData) {
    formData.set("symbol", symbol || query);
    formData.set("name", name);
    formData.set("buyCurrency", buyCurrency);
    setError(null);
    startTransition(async () => {
      const res = await addHolding(formData);
      if (res?.error) {
        setError(res.error);
        return;
      }
      formRef.current?.reset();
      setQuery("");
      setSymbol("");
      setName("");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="mr-1 h-4 w-4" /> Add holding
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add holding</DialogTitle>
        </DialogHeader>
        <form ref={formRef} action={action} className="space-y-4">
          <div className="relative space-y-2">
            <Label htmlFor="symbol-search">Symbol</Label>
            <Input
              id="symbol-search"
              autoComplete="off"
              placeholder="Search e.g. IWDA, VWCE…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSymbol("");
              }}
              onFocus={() => hits.length && setShowHits(true)}
              required
            />
            {showHits && hits.length > 0 && (
              <ul className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                {hits.map((h) => (
                  <li key={`${h.symbol}-${h.exchange ?? ""}`}>
                    <button
                      type="button"
                      onClick={() => pick(h)}
                      className="flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                    >
                      <span className="font-medium">{h.symbol}</span>
                      <span className="ml-2 truncate text-xs text-muted-foreground">
                        {h.name}
                        {h.exchange ? ` · ${h.exchange}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Use the Yahoo Finance symbol (e.g. IWDA.AS, VWCE.DE).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity</Label>
              <Input id="quantity" name="quantity" type="number" step="any" min="0" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="buyDate">Buy date</Label>
              <Input
                id="buyDate"
                name="buyDate"
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="buyPrice">Buy price (per share)</Label>
              <Input id="buyPrice" name="buyPrice" type="number" step="any" min="0" required />
            </div>
            <div className="space-y-2">
              <Label>Currency</Label>
              <Select value={buyCurrency} onValueChange={setBuyCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BUY_CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Adding…" : "Add holding"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
