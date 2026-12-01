import { describe, expect, it } from "vitest";
import { applicationScopes, metricCapacity, scopeAlert } from "@/lib/data/application-monitoring";

const a = { id: "a" };
const b = { id: "b" };
const resources = [
  { id: "one", account_id: "org", connection_id: "conn" },
  { id: "two", account_id: "org", connection_id: "conn" },
  { id: "unmapped", account_id: "org", connection_id: "conn" },
];
const mappings = new Map([["one", a], ["two", b]]);

describe("application monitoring", () => {
  it("keeps a shared organization but scopes resource data to current mappings", () => {
    const scope = applicationScopes(a.id, resources, mappings);
    expect([...scope.resourceIds]).toEqual(["one"]);
    expect([...scope.accountIds]).toEqual(["org"]);
  });

  it("does not attribute a reassigned resource warning through an old application id", () => {
    const scope = applicationScopes(a.id, resources, mappings);
    expect(scopeAlert({ resource_id: "two", application_id: "a", account_id: "org", connection_id: "conn", category: "quota" }, a.id, scope)).toBeNull();
    expect(scopeAlert({ resource_id: "one", application_id: "b", account_id: "org", connection_id: "conn", category: "quota" }, a.id, scope)).toBe("resource");
    expect(scopeAlert({ resource_id: null, application_id: null, account_id: "org", connection_id: "conn", category: "quota" }, a.id, scope)).toBe("organization");
  });

  it("preserves a measured zero and leaves unknown capacity unknown", () => {
    expect(metricCapacity(0, 100)).toEqual({ remaining: 100, percent: 0 });
    expect(metricCapacity(null, 100)).toEqual({ remaining: null, percent: null });
    expect(metricCapacity(12, null)).toEqual({ remaining: null, percent: null });
    expect(metricCapacity(110, 100)).toEqual({ remaining: 0, percent: 110 });
  });
});
