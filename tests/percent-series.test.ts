import { describe, expect, it } from "vitest";
import { percentOfLimitSeries } from "@/lib/engine/percent";
import type { DailyValue } from "@/lib/engine/usage";

const days = (start: string, values: (number | null)[]): DailyValue[] =>
  values.map((value, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: d.toISOString().slice(0, 10), value, complete: value !== null };
  });

describe("percentOfLimitSeries", () => {
  it("divides gauge readings by the limit", () => {
    const out = percentOfLimitSeries({ aggregation: "gauge", daily: days("2026-12-01", [50, 75, 100]), limit: 200, anchorDay: 1 });
    expect(out).toEqual([
      { day: "2026-12-01", percent: 25 },
      { day: "2026-12-02", percent: 37.5 },
      { day: "2026-12-03", percent: 50 },
    ]);
  });

  it("uses cumulative readings as they are, since they are already cycle-to-date", () => {
    const out = percentOfLimitSeries({ aggregation: "cumulative", daily: days("2026-12-01", [10, 30]), limit: 100, anchorDay: 1 });
    expect(out.map((p) => p.percent)).toEqual([10, 30]);
  });

  it("adds up incremental daily usage and resets at the start of each billing cycle", () => {
    // Anchor day 3: the cycle resets on Dec 3.
    const out = percentOfLimitSeries({ aggregation: "incremental", daily: days("2026-12-01", [10, 20, 5, 5]), limit: 100, anchorDay: 3 });
    expect(out.map((p) => p.percent)).toEqual([10, 30, 5, 10]);
  });

  it("keeps missing days as gaps without dropping the running total", () => {
    const out = percentOfLimitSeries({ aggregation: "incremental", daily: days("2026-12-01", [10, null, 10]), limit: 100, anchorDay: 1 });
    expect(out.map((p) => p.percent)).toEqual([10, null, 20]);
  });

  it("returns only gaps when there is no usable limit", () => {
    for (const limit of [null, 0, -5]) {
      const out = percentOfLimitSeries({ aggregation: "gauge", daily: days("2026-12-01", [1, 2]), limit, anchorDay: 1 });
      expect(out.map((p) => p.percent)).toEqual([null, null]);
    }
  });

  it("drops days before showFrom after counting them toward the running total", () => {
    const out = percentOfLimitSeries({
      aggregation: "incremental",
      daily: days("2026-12-01", [10, 10, 10]),
      limit: 100,
      anchorDay: 1,
      showFrom: "2026-12-03",
    });
    expect(out).toEqual([{ day: "2026-12-03", percent: 30 }]);
  });
});
