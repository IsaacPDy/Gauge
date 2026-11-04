import { describe, expect, it } from "vitest";
import { connectionTitle, providerConnectionSummary, providerLinks } from "@/lib/providers/presentation";

describe("provider connection summary", () => {
  it("shows availability before connecting", () => {
    expect(providerConnectionSummary("neon", true, [])).toMatchObject({ label: "Available", count: 0 });
    expect(providerConnectionSummary("aws", false, []).label).toBe("Coming soon");
  });
  it("counts saved credentials for this provider and excludes disconnected entries", () => {
    const connections = [
      { provider: "neon", status: "connected" },
      { provider: "neon", status: "syncing" },
      { provider: "neon", status: "disconnected" },
      { provider: "vercel", status: "connected" },
    ];
    expect(providerConnectionSummary("neon", true, connections)).toMatchObject({ label: "Connected to 2 accounts", count: 2 });
    expect(providerConnectionSummary("vercel", true, connections).label).toBe("Connected");
  });
  it("keeps saved accounts visible when their credentials need attention", () => {
    expect(providerConnectionSummary("neon", true, [{ provider: "neon", status: "reauth_required" }])).toMatchObject({
      label: "Connected", count: 1, needsAttention: 1,
    });
  });
});

describe("provider links", () => {
  const conn = (id: string, provider: string) => ({ id, provider, label: id, status: "connected", last_success_at: null });
  const res = (id: string, provider: string, connection_id: string) =>
    ({ id, provider, connection_id, name: id, resource_type: "project", status: "active", is_monitored: id !== "r3" });
  const shop = { id: "a1", name: "Shop" };
  const blog = { id: "a2", name: "Blog" };
  const inv = {
    connections: [conn("c1", "neon"), conn("c2", "neon"), conn("c3", "vercel")],
    resources: [res("r1", "neon", "c1"), res("r2", "neon", "c2"), res("r3", "neon", "c1"), res("r4", "vercel", "c3")],
    appByResource: new Map([["r1", shop], ["r2", blog], ["r4", shop]]),
  };
  it("groups a provider's resources into application sections and keeps the rest unassigned", () => {
    const links = providerLinks("neon", inv);
    expect(links.connections.map((c) => [c.connection.id, c.resources, c.monitored])).toEqual([["c1", 2, 1], ["c2", 1, 1]]);
    expect(links.applications.map((a) => [a.application.name, a.resources.map((r) => r.id)])).toEqual([["Blog", ["r2"]], ["Shop", ["r1"]]]);
    expect(links.unassigned.map((r) => r.id)).toEqual(["r3"]);
  });
  it("lists an application under every provider it uses", () => {
    expect(providerLinks("vercel", inv).applications.map((a) => a.application.name)).toEqual(["Shop"]);
    expect(providerLinks("aws", inv)).toEqual({ connections: [], applications: [], unassigned: [] });
  });
});

describe("connection title", () => {
  it("prefers discovered account names over the saved label", () => {
    expect(connectionTitle(["IsaacPDy's Org"], "Supabase")).toBe("IsaacPDy's Org");
    expect(connectionTitle(["A", "B"], "Supabase")).toBe("A, B");
    expect(connectionTitle([], "Supabase")).toBe("Supabase");
  });
});
