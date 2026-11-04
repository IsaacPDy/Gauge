import { describe, expect, it } from "vitest";
import { suggestedResourceLimits } from "@/lib/data/suggestions";
import { GB } from "@/lib/units";

const account = { id: "acc1", plan: "free" };
const resource = { id: "r1", name: "Howdy POS", provider: "neon", account_id: "acc1", plan: null, is_monitored: true, status: "active" };

function usage(entries: Record<string, number | null>) {
  return new Map(Object.entries(entries).map(([metricKey, value]) => [`${metricKey}|r1`, { value, asOf: new Date("2026-11-04T08:35:00Z") }]));
}

describe("suggested resource limits", () => {
  it("measures current usage against the documented plan allowance", () => {
    const out = suggestedResourceLimits({
      resources: [resource],
      accounts: [account],
      quotas: [],
      usage: usage({ "neon.data_transfer": 4.75 * GB, "neon.compute_hours": 5.27 }),
    });
    const transfer = out.find((s) => s.metricKey === "neon.data_transfer")!;
    expect(transfer.limit).toBe(5 * GB);
    expect(transfer.percent).toBeCloseTo(95);
    expect(transfer.plan).toBe("free");
    expect(transfer.resourceId).toBe("r1");
    // Highest usage first, so the near-limit metric leads.
    expect(out[0].metricKey).toBe("neon.data_transfer");
  });

  it("leaves usage unknown rather than zero when no data was collected", () => {
    const out = suggestedResourceLimits({ resources: [resource], accounts: [account], quotas: [], usage: usage({}) });
    expect(out.find((s) => s.metricKey === "neon.storage")!.current).toBeNull();
    expect(out.find((s) => s.metricKey === "neon.storage")!.percent).toBeNull();
  });

  it("skips a metric that already has a limit for that resource", () => {
    const out = suggestedResourceLimits({
      resources: [resource],
      accounts: [account],
      quotas: [{ metricKey: "neon.data_transfer", resourceId: "r1", limit: 5 * GB }],
      usage: usage({ "neon.data_transfer": 1 }),
    });
    expect(out.some((s) => s.metricKey === "neon.data_transfer")).toBe(false);
  });

  it("suggests nothing when the plan is unknown or the resource is not monitored", () => {
    expect(suggestedResourceLimits({ resources: [resource], accounts: [{ id: "acc1", plan: null }], quotas: [], usage: usage({}) })).toEqual([]);
    expect(suggestedResourceLimits({ resources: [{ ...resource, is_monitored: false }], accounts: [account], quotas: [], usage: usage({}) })).toEqual([]);
  });

  it("prefers the resource's own plan over the organization plan", () => {
    const out = suggestedResourceLimits({
      resources: [{ ...resource, plan: "launch" }],
      accounts: [account],
      quotas: [],
      usage: usage({ "neon.data_transfer": 50 * GB }),
    });
    expect(out).toHaveLength(1);
    expect(out[0].limit).toBe(500 * GB);
    expect(out[0].percent).toBeCloseTo(10);
  });
});
