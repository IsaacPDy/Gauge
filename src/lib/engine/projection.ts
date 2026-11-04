import type { Aggregation, PricingRule } from "../types";
import { overageCost } from "./cost";
import { forecast } from "./forecast";
import type { DailyValue } from "./usage";
import { type Cycle, DAY_MS, daysUntil } from "./time";

/** Average month length, used for every month after the current cycle. */
export const AVG_MONTH_DAYS = 30.44;

export interface ProjectedMonth {
  /** First day of the month, YYYY-MM-DD. */
  day: string;
  /** Usage for the month (cumulative and incremental metrics) or the level at its end (gauges). */
  usage: number;
}

export interface Projection {
  months: ProjectedMonth[];
  /** "recent" extrapolates the last days; "cycle" averages the whole billing cycle so far (little history yet). */
  basis: "recent" | "cycle";
}

/**
 * Month-by-month usage if the daily rate simply carries on.
 * Month 1 is the current billing cycle: usage so far plus the daily rate for the days left.
 * With too little recent history, cycle-to-date counters fall back to their average since the cycle started.
 * Returns null when there is nothing sound to extrapolate (never guesses from nothing).
 */
export function projectMonths(input: {
  aggregation: Aggregation;
  daily: DailyValue[];
  current: number | null;
  cycle: Cycle;
  now: Date;
  months: number;
}): Projection | null {
  const { aggregation, daily, current, cycle, now, months } = input;
  if (current === null) return null;
  const fc = forecast({ aggregation, daily, current, cycle, now, limit: null });

  let avgDaily: number;
  let basis: Projection["basis"] = "recent";
  if (fc.status === "ok" && fc.avgDaily !== null) {
    avgDaily = fc.avgDaily;
  } else if (fc.status === "insufficient_data" && aggregation === "cumulative") {
    const elapsed = (now.getTime() - cycle.start.getTime()) / DAY_MS;
    if (elapsed < 1) return null;
    avgDaily = current / elapsed;
    basis = "cycle";
  } else {
    return null;
  }

  const remaining = daysUntil(now, cycle.end);
  const out: ProjectedMonth[] = [];
  for (let k = 0; k < months; k++) {
    const start = new Date(Date.UTC(cycle.start.getUTCFullYear(), cycle.start.getUTCMonth() + k, cycle.start.getUTCDate()));
    const usage =
      aggregation === "gauge"
        ? Math.max(0, current + avgDaily * (remaining + AVG_MONTH_DAYS * k))
        : k === 0
          ? Math.max(0, current + avgDaily * remaining)
          : Math.max(0, avgDaily * AVG_MONTH_DAYS);
    out.push({ day: start.toISOString().slice(0, 10), usage });
  }
  return { months: out, basis };
}

/** Overage cost for each projected month. Each resource is priced on its own allowance, then summed. */
export function priceProjection(perResource: ProjectedMonth[][], rule: PricingRule): number[] {
  const months = Math.min(...perResource.map((p) => p.length));
  return Array.from({ length: months }, (_, i) => perResource.reduce((sum, p) => sum + overageCost(p[i].usage, rule), 0));
}
