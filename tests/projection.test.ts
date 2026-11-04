import { describe, expect, it } from "vitest";
import { billingCycle } from "../src/lib/engine/time";
import { priceProjection, projectMonths } from "../src/lib/engine/projection";

const now = new Date("2026-11-10T12:00:00Z");
const cycle = billingCycle(now, 1);
const daily = Array.from({ length: 9 }, (_, i) => ({
  day: `2026-11-${String(i + 1).padStart(2, "0")}`,
  value: (i + 1) * 4, // cumulative CU-hours, 4 per day
  complete: true,
}));

describe("projectMonths", () => {
  it("carries the recent daily rate forward month by month", () => {
    const { months, basis } = projectMonths({ aggregation: "cumulative", daily, current: 36, cycle, now, months: 3 })!;
    expect(basis).toBe("recent");
    expect(months).toHaveLength(3);
    expect(months[0].usage).toBeCloseTo(36 + 4 * (20.5), 0);
    expect(months[1].usage).toBeCloseTo(4 * 30.44, 5);
    expect(months[1].day).toBe("2026-12-01");
  });

  it("falls back to the cycle average when history is thin", () => {
    const p = projectMonths({ aggregation: "cumulative", daily: [], current: 6.1, cycle, now, months: 2 })!;
    expect(p.basis).toBe("cycle");
    expect(p.months[1].usage).toBeCloseTo((6.1 / 9.5) * 30.44, 5);
  });

  it("returns null with no current value", () => {
    expect(projectMonths({ aggregation: "cumulative", daily, current: null, cycle, now, months: 3 })).toBeNull();
  });
});

describe("priceProjection", () => {
  it("prices each resource on its own allowance", () => {
    const rule = { id: "r", provider: "neon", metricKey: "m", plan: "launch", version: "1", currency: "USD", includedQuantity: 100, unitPrice: 0.1, unitSize: 1, billingMode: "per_unit", verifiedAt: "2026-10-29" } as const;
    const a = [{ day: "2026-11-01", usage: 150 }];
    const b = [{ day: "2026-11-01", usage: 50 }];
    expect(priceProjection([a, b], rule)).toEqual([5]);
  });
});
