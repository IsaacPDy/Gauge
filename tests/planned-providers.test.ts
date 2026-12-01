import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { billingCycle } from "@/lib/engine/time";
import { tokenProvider } from "@/lib/providers/registry";
import type { AdapterContext, CollectTarget } from "@/lib/providers/types";

const now = new Date("2026-10-09T12:00:00Z");
const cycle = billingCycle(now);
const since = new Date("2026-10-08T00:00:00Z");

function context(fields: Record<string, string>, reply: (url: URL, init?: RequestInit) => unknown, token = "test-credential"): AdapterContext {
  return {
    now, credentials: { kind: "token", token, fields },
    fetch: (async (url, init) => Response.json(reply(new URL(String(url)), init))) as typeof fetch,
  };
}

function target(account: string, resource = account): CollectTarget {
  return {
    since, accounts: [{ externalId: account, plan: null, cycle }],
    resources: [{ externalId: resource, accountExternalId: account, providerStatus: null, cycle }],
  };
}

function provider(id: string) {
  const adapter = tokenProvider(id);
  expect(adapter, id).not.toBeNull();
  return adapter!;
}

describe("planned providers", () => {
  it("Railway discovers projects and collects project usage and workspace spend", async () => {
    const adapter = provider("railway");
    const ctx = context({ workspaceId: "workspace-1" }, (_url, init) => {
      const { query } = JSON.parse(String(init?.body));
      const data = {
        workspace: { id: "workspace-1", name: "Team", customer: {
          currentUsage: 8.21, billingPeriod: { start: cycle.start.toISOString(), end: cycle.end.toISOString() },
        } },
        projects: { edges: [{ node: { id: "project-1", name: "Project" } }], pageInfo: { hasNextPage: false } },
        usage: [{ measurement: "NETWORK_TX_GB", value: 2, tags: { projectId: "project-1" } }],
      };
      expect(query).toMatch(/workspace|usage|projects/);
      return { data };
    });
    expect((await adapter.discover(ctx)).resources[0]?.externalId).toBe("project-1");
    const result = await adapter.collect(ctx, target("workspace-1", "project-1"));
    expect(result.observations).toContainEqual(expect.objectContaining({ metricKey: "railway.egress", value: 2e9 }));
    expect(result.costs[0]?.amount).toBe(8.21);
  });

  it("DigitalOcean reports month-to-date usage without confusing it with unpaid balance", async () => {
    const adapter = provider("digitalocean");
    const ctx = context({}, (url) => url.pathname.endsWith("/balance")
      ? { month_to_date_usage: "12.34", account_balance: "56.78" }
      : { account: { uuid: "user-1", email: "do@example.test", team: { uuid: "do-1", name: "Team" } } });
    expect((await adapter.discover(ctx)).accounts[0]).toMatchObject({ externalId: "do-1", name: "Team" });
    expect((await adapter.collect(ctx, target("do-1"))).costs[0]).toMatchObject({ amount: 12.34, currency: "USD" });
  });

  it("Twilio keeps message units, voice minutes, and total spend distinct", async () => {
    const account = "AC" + "0".repeat(32);
    const adapter = provider("twilio");
    const ctx = context({ accountSid: account, apiKeySid: "SK" + "0".repeat(32) }, (url, init) => {
      expect(new Headers(init?.headers).get("authorization")).toMatch(/^Basic /);
      return { usage_records: [
        { category: "sms", usage: "17", usage_unit: "messages", start_date: "2026-10-08" },
        { category: "calls", usage: "10", usage_unit: "minutes", start_date: "2026-10-08" },
        { category: "totalprice", price: "3.14", price_unit: "usd" },
      ] };
    });
    const result = await adapter.collect(ctx, target(account));
    expect(result.observations.map((o) => [o.metricKey, o.value])).toEqual([["twilio.sms", 17], ["twilio.voice_minutes", 10]]);
    expect(result.costs[0]).toMatchObject({ amount: 3.14, currency: "USD" });
  });

  it("SendGrid reads used credits from the credit balance and preserves the overage allowance", async () => {
    const adapter = provider("sendgrid");
    const ctx = context({}, (url) => {
      if (url.pathname === "/v3/user/credits") return { total: 100, remain: 75, used: 25, reset_frequency: "monthly" };
      if (url.pathname === "/v3/user/username") return { username: "sender" };
      return [{ date: "2026-10-08", stats: [{ metrics: { delivered: 19, requests: 20 } }] }];
    });
    expect((await adapter.discover(ctx)).accounts[0]?.externalId).toBe("sender");
    const result = await adapter.collect(ctx, target("sender"));
    expect(result.observations.find((o) => o.metricKey === "sendgrid.credits_used")?.value).toBe(25);
    expect(result.quotas[0]).toMatchObject({ limit: 100, overageEffect: "charges" });
    expect(result.observations.find((o) => o.metricKey === "sendgrid.delivered")?.value).toBe(19);
  });

  it("AWS signs and pages Cost Explorer requests, keeping the returned currency", async () => {
    const account = "123456789012";
    const adapter = provider("aws");
    const ctx = context({ accountId: account, accessKeyId: "AKIAEXAMPLEKEY" }, (url, init) => {
      expect(url.hostname).toBe("ce.us-east-1.amazonaws.com");
      expect(new Headers(init?.headers).get("authorization")).toContain("/us-east-1/ce/aws4_request");
      const body = JSON.parse(String(init?.body));
      return body.NextPageToken ? {
        ResultsByTime: [{ Total: { UnblendedCost: { Amount: "0.70", Unit: "USD" } } }],
      } : {
        NextPageToken: "more",
        ResultsByTime: [{ Total: { UnblendedCost: { Amount: "1.30", Unit: "USD" } } }],
      };
    });
    const result = await adapter.collect(ctx, target(account));
    expect(result.costs[0]).toMatchObject({ amount: 2, currency: "USD" });
  });

  it("Azure obtains an Entra token and reads amount and currency by column name", async () => {
    const subscription = "00f00000-0000-4000-8000-000000000000";
    const adapter = provider("azure");
    const ctx = context({ subscriptionId: subscription, tenantId: subscription, clientId: subscription }, (url, init) => {
      if (url.hostname === "login.microsoftonline.com") {
        expect(new URLSearchParams(String(init?.body)).get("grant_type")).toBe("client_credentials");
        return { access_token: "azure-token" };
      }
      expect(url.pathname).toContain(subscription);
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer azure-token");
      return { properties: { columns: [{ name: "Currency" }, { name: "PreTaxCost" }], rows: [["EUR", 4.2]] } };
    });
    const result = await adapter.collect(ctx, target(subscription));
    expect(result.costs[0]).toMatchObject({ amount: 4.2, currency: "EUR" });
  });

  it.each([
    ["firebase", "firestore.googleapis.com/document/read_count", "firebase.firestore_reads"],
    ["gcp", "run.googleapis.com/request_count", "gcp.cloud_run_requests"],
  ])("%s exchanges a signed service account assertion and sums daily monitoring series", async (id, metric, key) => {
    const projectId = "example-project";
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const token = JSON.stringify({
      client_email: "testing@example.iam.gserviceaccount.com",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    });
    const adapter = provider(id);
    const ctx = context({ projectId }, (url, init) => {
      if (url.hostname === "oauth2.googleapis.com") {
        expect(new URLSearchParams(String(init?.body)).get("assertion")?.split(".")).toHaveLength(3);
        return { access_token: "google-token" };
      }
      const filter = url.searchParams.get("filter") ?? "";
      return filter.includes(metric) ? { timeSeries: [5, 7].map((n) => ({
        points: [{ interval: { startTime: "2026-10-08T11:59:00Z", endTime: "2026-10-08T12:00:00Z" }, value: { int64Value: String(n) } }],
      })) } : {};
    }, token);
    const result = await adapter.collect(ctx, target(projectId));
    expect(result.observations).toContainEqual(expect.objectContaining({ metricKey: key, value: 12 }));
  });
});

it("does not attach a new DigitalOcean credential's spend to a previously discovered team", async () => {
  const ctx = context({}, () => { throw new Error("The stale team must not be queried"); });
  if (ctx.credentials.kind !== "token") throw new Error("Expected token credentials");
  ctx.credentials.identity = "new-team";
  const result = await provider("digitalocean").collect(ctx, target("old-team"));
  expect(result.costs).toEqual([]);
});

it("requires configured credential fields, accepts multiline JSON, and ignores undeclared form fields", async () => {
  const { parseCredentialForm } = await import("@/lib/providers/credential-form");
  const form = new FormData();
  const token = JSON.stringify({ private_key: "x".repeat(1_600) }, null, 2);
  form.set("token", token);
  form.set("extra", "ignored");
  const info = provider("firebase").tokenConnect;
  expect(parseCredentialForm(form, info)).toEqual({ error: "Enter a valid project id." });
  form.set("projectId", " example-project ");
  expect(parseCredentialForm(form, info)).toEqual({
    credentials: { kind: "token", token, fields: { projectId: "example-project" } },
  });
  expect(parseCredentialForm(form)).toEqual({ error: "Paste a valid access token." });
});
