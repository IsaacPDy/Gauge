import type { Aggregation } from "../types";
import { billingCycle } from "./time";
import type { DailyValue } from "./usage";

export interface PercentPoint {
  day: string; // YYYY-MM-DD (UTC)
  /** Share of the limit used by the end of that day; null when unknown. */
  percent: number | null;
}

/**
 * Daily "% of limit" for one quota, using the same semantics as current usage:
 * incremental usage is a running total that resets with each billing cycle, cumulative
 * readings are already cycle-to-date, and gauges are a level compared with the limit.
 * Missing days stay gaps (never zero). Days before `showFrom` count toward the running
 * total but are not returned, so pass daily values from the start of the first cycle.
 */
export function percentOfLimitSeries({
  aggregation,
  daily,
  limit,
  anchorDay,
  showFrom,
}: {
  aggregation: Aggregation;
  daily: DailyValue[];
  limit: number | null;
  anchorDay: number;
  showFrom?: string;
}): PercentPoint[] {
  const usable = limit !== null && limit > 0;
  let cycleStart = "";
  let running = 0;
  const out: PercentPoint[] = [];
  for (const d of daily) {
    let used: number | null = d.value;
    if (aggregation === "incremental") {
      const start = billingCycle(new Date(`${d.day}T00:00:00Z`), anchorDay).start.toISOString();
      if (start !== cycleStart) {
        cycleStart = start;
        running = 0;
      }
      if (d.value !== null) running += d.value;
      used = d.value === null ? null : running;
    }
    if (showFrom && d.day < showFrom) continue;
    out.push({ day: d.day, percent: usable && used !== null ? (used / limit) * 100 : null });
  }
  return out;
}
