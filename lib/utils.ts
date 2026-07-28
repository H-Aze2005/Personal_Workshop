import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency = "SEK") {
  return new Intl.NumberFormat("sv-SE", {
    style: "currency",
    currency,
  }).format(amount);
}

// Dates are stored at UTC midnight, so they must be *displayed* in UTC too —
// toLocaleDateString() would render the previous day for any viewer west of UTC.
export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC" }).format(new Date(iso));
}
