import { describe, expect, it, vi } from "vitest";
import { projectApplication, type ProjectionInput } from "@/lib/data/app-projection";
import type { Inventory, SampleRow } from "@/lib/data/views";
import { getMetric } from "@/lib/providers/registry";
import { MB } from "@/lib/units";

vi.mock("@/lib/data/views", async () => {
  const { billingCycle, addDays } = await import("@/lib/engine/time");
  const { dailySeries } = await import("@/lib/engine/usage");
  return {
    cycleForResource: (inv: Inventory, id: string, _account: null, now: Date) =>
      billingCycle(now, inv.accountById.get(inv.resourceById.get(id)?.account_id ?? "")?.billing_cycle_anchor_day ?? 1),
    seriesFor: (metric: ProjectionInput["metrics"][number], samples: SampleRow[], ids: string[], from: Date, now: Date) =>
      dailySeries(metric.aggregation, samples.map((row) => ({
        scopeId: row.resource_id ?? row.account_id!,
        bucketStart: new Date(row.bucket_start), bucketEnd: new Date(row.bucket_end),
        value: row.value, observedAt: new Date(row.observed_at), quality: "ok",
      })), ids, from, addDays(now, 1)),
  };
});

const now = new Date("2026-11-10T00:00:00Z");
const from = new Date("2026-11-01T00:00:00Z");
const disk = getMetric("supabase.database_size")!;
const storage = getMetric("supabase.storage_size")!;
const resources = ["first", "second"].map((id) => ({ id, account_id: id, provider: "supabase", plan: "free" }));

function buildProjection({ metric = disk, differentCycles = false, stale = false, plan = "free" } = {}) {
  const rows = [resources[0].id, resources[1].id, "other-app"].flatMap((id) =>
    Array.from({ length: 8 }, (_, i) => ({
      metric_key: metric.key, resource_id: id, account_id: id,
      bucket_start: `2026-11-0${i + 2}T00:00:00Z`, bucket_end: `2026-11-0${i + 2}T23:59:59Z`,
      value: MB * (id === "other-app" ? 9000 : id === "first" ? 200 + i * 30 : 20),
      observed_at: `2026-11-0${i + 2}T00:00:00Z`, collected_at: now.toISOString(),
      quality: "ok", source: "provider", dimensions: null,
    })),
  );
  const usage = new Map(resources.map(({ id }) => [
    `${metric.key}|${id}`, { value: id === "first" ? 410 * MB : 20 * MB },
  ]));
  const accounts = resources.map(({ id }) => ({ id, plan, billing_cycle_anchor_day: differentCycles && id === "second" ? 3 : 1 }));
  const inv = {
    accounts, resourceById: new Map(resources.map((r) => [r.id, r])),
    accountById: new Map(accounts.map((a) => [a.id, a])),
  } as Inventory;
  return projectApplication({
    inv, resources: resources.map((r) => ({ ...r, plan })), metrics: [metric], rows, usage,
    from, now, horizon: 2, staleKeys: stale ? new Set([`${metric.key}|second`]) : undefined,
  })[0];
}

describe("application projection", () => {
  it("retains the resource driving a breach and excludes another application's samples", () => {
    const projection = buildProjection();
    expect(projection.resources.map((resource) => resource.resourceId)).toEqual(["first", "second"]);
    expect(projection.resources[0].stopsIn).toBe("Nov 2026");
    expect(projection.resources[1].stopsIn).toBeNull();
    expect(projection.points[0].usage).toBe(projection.resources[0].points[0].usage + projection.resources[1].points[0].usage);
    expect(projection.points[0].usage).toBeLessThan(9000 * MB);
  });

  it("leaves projections at resource scope when billing periods differ", () => {
    const projection = buildProjection({ differentCycles: true });
    expect(projection.samePeriods).toBe(false);
    expect(projection.points).toEqual([]);
    expect(projection.resources.every((resource) => resource.points.length === 2)).toBe(true);
  });

  it("keeps stale resources visible as missing coverage", () => {
    const projection = buildProjection({ stale: true });
    expect(projection.skipped).toBe(1);
    expect(projection.resources.find((resource) => resource.resourceId === "second")?.points).toEqual([]);
    expect(projection.points[0].usage).toBe(projection.resources[0].points[0].usage);
  });

  it("does not price a shared organization allowance as a resource overage", () => {
    const projection = buildProjection({ metric: storage, plan: "pro" });
    expect(projection.resources.every((resource) => resource.points.length === 2
      && resource.points.every((point) => point.cost === null) && resource.limit === null)).toBe(true);
    expect(projection.total).toBeNull();
  });
});
