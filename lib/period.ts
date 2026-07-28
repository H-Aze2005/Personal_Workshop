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

// ---------------------------------------------------------------------------
// ALL boundaries below are built in UTC, deliberately.
//
// Transaction dates come from a date-only <input>, which Zod's coerce parses as
// UTC midnight ("2026-07-01" -> 2026-07-01T00:00:00.000Z). Building window
// boundaries with local-time constructors instead made every query depend on the
// server's timezone: correct on a UTC host, but west of UTC the boundary day fell
// outside its own month (a July 1 transaction was excluded from "this month").
// Matching the storage convention removes the whole class of bug.
// ---------------------------------------------------------------------------
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

function startOfTomorrowUTC(now: Date) {
  return utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
}

// Resolve URL params into a concrete date window. `end` is exclusive.
export function resolvePeriod(params: {
  period?: string;
  from?: string;
  to?: string;
}): ResolvedPeriod {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  if (params.period === "custom" && params.from && params.to) {
    // "YYYY-MM-DD" with no time parses as UTC midnight — same as stored dates.
    const start = new Date(params.from);
    const toDate = new Date(params.to);
    if (!isNaN(start.getTime()) && !isNaN(toDate.getTime())) {
      // `to` is inclusive, so push the exclusive end to the next day.
      const end = utc(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate() + 1);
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
        start: utc(y, m - (n - 1), 1),
        end: utc(y, m + 1, 1),
        label: labelFor(key),
      };
    }
    case "ytd":
      return { key, start: utc(y, 0, 1), end: startOfTomorrowUTC(now), label: labelFor(key) };
    case "all":
      return { key, start: null, end: startOfTomorrowUTC(now), label: labelFor(key) };
    case "this-month":
    default:
      return {
        key: "this-month",
        start: utc(y, m, 1),
        end: utc(y, m + 1, 1),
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

  // Bucket edges and their labels are both UTC, matching resolvePeriod and the
  // stored dates — otherwise a bucket could be labelled a different day than the
  // range it actually covers.
  if (granularity === "day") {
    let d = utc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    while (d < end) {
      const next = utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
      buckets.push({
        label: `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`,
        start: d,
        end: next,
      });
      d = next;
    }
  } else if (granularity === "week") {
    let d = utc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    while (d < end) {
      const next = new Date(d.getTime() + 7 * DAY_MS);
      buckets.push({
        label: `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`,
        start: d,
        end: next,
      });
      d = next;
    }
  } else {
    const multiYear = start.getUTCFullYear() !== end.getUTCFullYear();
    let d = utc(start.getUTCFullYear(), start.getUTCMonth(), 1);
    while (d < end) {
      const next = utc(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      const label = multiYear
        ? `${MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`
        : MONTHS[d.getUTCMonth()];
      buckets.push({ label, start: d, end: next });
      d = next;
    }
  }

  return buckets;
}
