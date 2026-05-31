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
