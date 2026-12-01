import { describe, expect, it, vi } from "vitest";
import type { WorkspaceScope } from "@/db/scope";
import { loadOverviewSamples } from "@/lib/data/views";
import { loadSamples } from "@/db/repos/samples";

vi.mock("server-only", () => ({}));
vi.mock("@/db/repos/samples", () => ({ loadSamples: vi.fn() }));

const scope = { workspaceId: "workspace", userId: "user" } as WorkspaceScope;
const from = new Date("2026-11-01");

describe("loadOverviewSamples", () => {
  it("batches each scope separately and partitions the history by metric in query order", async () => {
    const row = (metric_key: string, bucket_start: string) => ({
      metric_key, bucket_start, bucket_end: bucket_start, observed_at: bucket_start, collected_at: bucket_start,
      resource_id: metric_key === "org" ? null : "project", account_id: "account",
      value: 1, quality: "ok", source: "test", dimensions: {},
    });
    const first = row("size", "2026-11-01");
    const second = row("size", "2026-11-02");
    const transfer = row("transfer", "2026-11-01");
    const organization = row("org", "2026-11-01");
    const query = vi.mocked(loadSamples);
    query.mockClear();
    query.mockImplementation((_, opts) => Promise.resolve(opts.accountIds ? [organization] : [first, transfer, second]) as ReturnType<typeof loadSamples>);

    const samples = await loadOverviewSamples(scope, {
      from, accountId: "account", resourceIds: ["project"],
      metrics: [
        { key: "size", scopeLevel: "resource" },
        { key: "transfer", scopeLevel: "resource" },
        { key: "org", scopeLevel: "account" },
      ],
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledWith(scope, { from, resourceIds: ["project"], metricKeys: ["size", "transfer"] });
    expect(query).toHaveBeenCalledWith(scope, { from, accountIds: ["account"], metricKeys: ["org"] });
    expect(samples.get("size")).toEqual([first, second]);
    expect(samples.get("transfer")).toEqual([transfer]);
    expect(samples.get("org")).toEqual([organization]);
  });

  it("skips queries when neither metric scope has matching resources or an account", async () => {
    const query = vi.mocked(loadSamples);
    query.mockClear();
    const samples = await loadOverviewSamples(scope, {
      from, accountId: "", resourceIds: [],
      metrics: [{ key: "size", scopeLevel: "resource" }, { key: "org", scopeLevel: "account" }],
    });
    expect(query).not.toHaveBeenCalled();
    expect(samples.size).toBe(0);
  });
});
