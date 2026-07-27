export const PERIOD_PRESETS = [
  { key: "this-month", label: "This month" },
  { key: "3m", label: "Last 3 months" },
  { key: "6m", label: "Last 6 months" },
  { key: "12m", label: "Last 12 months" },
  { key: "ytd", label: "Year to date" },
  { key: "all", label: "All time" },
] as const;

export type PeriodKey = (typeof PERIOD_PRESETS)[number]["key"] | "custom";

export type ResolvedPeriod = {
  key: PeriodKey;
  start: Date | null; // null == no lower bound ("all time")
  end: Date; // exclusive
  label: string;
  from?: string; // YYYY-MM-DD, only for custom
  to?: string; // YYYY-MM-DD, only for custom
};

const isValidKey = (k: string | undefined): k is (typeof PERIOD_PRESETS)[number]["key"] =>
  PERIOD_PRESETS.some((p) => p.key === k);

function startOfTomorrow(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

// Resolve URL params into a concrete date window. `end` is exclusive.
export function resolvePeriod(params: {
  period?: string;
  from?: string;
  to?: string;
}): ResolvedPeriod {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (params.period === "custom" && params.from && params.to) {
    const start = new Date(`${params.from}T00:00:00`);
    const toDate = new Date(`${params.to}T00:00:00`);
    if (!isNaN(start.getTime()) && !isNaN(toDate.getTime())) {
      // `to` is inclusive, so push the exclusive end to the next day.
      const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate() + 1);
      return {
        key: "custom",
        start,
        end,
        label: `${params.from} – ${params.to}`,
        from: params.from,
        to: params.to,
      };
    }
  }

  const key = isValidKey(params.period) ? params.period : "this-month";
  const labelFor = (k: string) => PERIOD_PRESETS.find((p) => p.key === k)!.label;

  switch (key) {
    case "3m":
    case "6m":
    case "12m": {
      const n = key === "3m" ? 3 : key === "6m" ? 6 : 12;
      return {
        key,
        start: new Date(y, m - (n - 1), 1),
        end: new Date(y, m + 1, 1),
        label: labelFor(key),
      };
    }
    case "ytd":
      return { key, start: new Date(y, 0, 1), end: startOfTomorrow(now), label: labelFor(key) };
    case "all":
      return { key, start: null, end: startOfTomorrow(now), label: labelFor(key) };
    case "this-month":
    default:
      return {
        key: "this-month",
        start: new Date(y, m, 1),
        end: new Date(y, m + 1, 1),
        label: labelFor("this-month"),
      };
  }
}

// Prisma `date` filter for the resolved window.
export function periodWhere(p: ResolvedPeriod) {
  return p.start ? { gte: p.start, lt: p.end } : { lt: p.end };
}

export type Bucket = { label: string; start: Date; end: Date };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const DAY_MS = 86_400_000;

export type Granularity = "day" | "week" | "month";

// Granularity adapts to the span so short ranges still show a trend:
//   <= ~2 months -> daily, <= ~4.5 months -> weekly, else monthly.
export function granularityFor(start: Date, end: Date): Granularity {
  const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY_MS));
  if (spanDays <= 62) return "day";
  if (spanDays <= 140) return "week";
  return "month";
}

// Split [start, end) into ordered, contiguous buckets for a timeline chart.
// Labels are locale-independent (no hydration mismatch).
export function bucketsFor(start: Date, end: Date): Bucket[] {
  const granularity = granularityFor(start, end);
  const buckets: Bucket[] = [];

  if (granularity === "day") {
    // daily
    let d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (d < end) {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      buckets.push({ label: `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`, start: d, end: next });
      d = next;
    }
  } else if (granularity === "week") {
    let d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (d < end) {
      const next = new Date(d.getTime() + 7 * DAY_MS);
      buckets.push({ label: `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`, start: d, end: next });
      d = next;
    }
  } else {
    // monthly
    const multiYear = start.getFullYear() !== end.getFullYear();
    let d = new Date(start.getFullYear(), start.getMonth(), 1);
    while (d < end) {
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const label = multiYear
        ? `${MONTHS[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`
        : MONTHS[d.getMonth()];
      buckets.push({ label, start: d, end: next });
      d = next;
    }
  }

  return buckets;
}
