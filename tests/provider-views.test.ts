import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProviderPlanDetails } from "@/app/(app)/providers/plan-details";
import { ProviderCard } from "@/app/(app)/providers/provider-card";
import { ProviderComparison } from "@/app/(app)/providers/comparison";
import { PROVIDER_CATALOG } from "@/lib/providers/registry";

describe("provider plan views", () => {
  it("keeps the add-another action available after two accounts connect", () => {
    const html = renderToStaticMarkup(createElement(ProviderCard, {
      provider: PROVIDER_CATALOG.find((p) => p.id === "neon")!,
      connections: [{ provider: "neon", status: "connected" }, { provider: "neon", status: "connected" }],
    }));
    expect(html).not.toContain("Connected to 2 accounts");
    expect(html).toContain("Add another account / access key");
    expect(html).toContain('href="/providers/connect/neon"');
  });
  it("titles connections by account name, links the provider page and keeps the tile compact", () => {
    const connection = { id: "c1", provider: "neon", label: "Neon", status: "connected", last_success_at: null };
    const resource = { id: "r1", provider: "neon", connection_id: "c1", name: "shop-db", resource_type: "project", status: "active", is_monitored: true };
    const html = renderToStaticMarkup(createElement(ProviderCard, {
      provider: PROVIDER_CATALOG.find((p) => p.id === "neon")!,
      connections: [connection],
      links: { connections: [{ connection, accounts: ["Isaac Paul"], resources: 1, monitored: 1 }], applications: [{ application: { id: "a1", name: "Shop" }, resources: [resource] }], unassigned: [] },
    }));
    expect(html).toContain('href="/providers/neon"');
    expect(html).toContain('href="/providers/c1"');
    expect(html).toContain("Isaac Paul");
    expect(html).not.toContain("Linked applications");
    expect(html).not.toContain("Plans, tiers");
  });
  it("renders every provider's tiers with sourced limits even before connecting", () => {
    for (const provider of PROVIDER_CATALOG) {
      const html = renderToStaticMarkup(createElement(ProviderPlanDetails, { provider: provider.id }));
      expect(html, provider.name).toContain("Plans, tiers &amp; limits");
      expect(html, provider.name).toContain("Official pricing");
      expect(html, provider.name).toMatch(/<time dateTime="\d{4}-\d{2}-\d{2}"/);
      expect(html, provider.name).toContain("Included usage &amp; limits");
    }
  });
  it("lists transactional and marketing pricing for Resend before connecting", () => {
    const html = renderToStaticMarkup(createElement(ProviderPlanDetails, { provider: "resend", expanded: true }));
    expect(html).toContain("3,000/month, up to 100/day");
    expect(html).toContain("$0.90 per additional 1,000 emails");
    expect(html).toContain("5,000 contacts at the starting price");
    expect(html).toContain('href="https://resend.com/pricing"');
  });
  it("shows plans side by side without a dropdown when expanded", () => {
    const html = renderToStaticMarkup(createElement(ProviderPlanDetails, { provider: "vercel", expanded: true }));
    expect(html).not.toContain("<details");
    expect(html).toContain("Enterprise");
    expect(html).toContain("Included usage &amp; limits");
  });
  it("compares all providers with independent tier controls and correct connection state", () => {
    const html = renderToStaticMarkup(createElement(ProviderComparison, { connections: [
      { provider: "neon", status: "connected" }, { provider: "neon", status: "connected" },
    ] }));
    for (const provider of PROVIDER_CATALOG) expect(html).toContain(`Plan for ${provider.name}`);
    expect(html).toContain("Connected to 2 accounts");
    expect(html).toContain("Available");
    expect(html).toContain("Coming soon");
    expect(html).toContain("100,000/day");
    expect(html).toContain("100 emails/day");
    expect(html).not.toContain("undefined");
  });
});
