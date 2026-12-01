import { billingCycle } from "../../engine/time";
import { emptyResult, toNumber } from "../collect";
import { accessToken, authorize, connector, credentialField, invalidResponse, jsonBody, partial, request, scopedDiscovery, token } from "../connector";
import type { AdapterContext, ReportedCost } from "../types";

const origin = "https://management.azure.com";
const dashboard = "https://portal.azure.com/#view/Microsoft_Azure_CostManagement/Menu/~/costanalysis";
const permission = "Cost Management Reader";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const subscription = (ctx: AdapterContext) => credentialField(ctx, "subscriptionId", uuid);

function authorizeAzure(ctx: AdapterContext) {
  const tenantId = credentialField(ctx, "tenantId", uuid);
  const clientId = credentialField(ctx, "clientId", uuid);
  return accessToken(ctx, `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, new URLSearchParams({
    client_id: clientId, client_secret: token(ctx), grant_type: "client_credentials", scope: `${origin}/.default`,
  }));
}

type CostRows = { columns: { name: string }[]; rows: unknown[][]; nextLink?: string | null };
type CostPage = { properties?: CostRows };

async function cost(ctx: AdapterContext, start: Date): Promise<Pick<ReportedCost, "amount" | "currency"> | null> {
  const path = `/subscriptions/${subscription(ctx)}/providers/Microsoft.CostManagement/query`;
  const options = jsonBody({
    type: "ActualCost", timeframe: "Custom", timePeriod: { from: start.toISOString(), to: ctx.now.toISOString() },
    dataset: { granularity: "None", aggregation: { totalCost: { name: "PreTaxCost", function: "Sum" } } },
  }, authorize(await authorizeAzure(ctx)));
  let url: URL | null = new URL(`${path}?api-version=2025-03-01`, origin);
  let amount = 0;
  let currency: string | undefined;
  const seen = new Set<string>();
  while (url) {
    if (url.origin !== origin || url.pathname.toLowerCase() !== path.toLowerCase() || seen.has(url.href)) {
      invalidResponse("Azure returned an invalid cost page");
    }
    seen.add(url.href);
    const page: CostPage | undefined = await request(ctx, url, options);
    if (!page) break; // Azure returns 204 when the query period has no data.
    const values: CostRows | undefined = page.properties;
    if (!Array.isArray(values?.columns) || !Array.isArray(values?.rows)) invalidResponse("Azure did not return cost data");
    const amountIndex = values.columns.findIndex(({ name }) => ["pretaxcost", "cost"].includes(name.toLowerCase()));
    const currencyIndex = values.columns.findIndex(({ name }) => name.toLowerCase() === "currency");
    for (const row of values.rows) {
      const value = toNumber(row[amountIndex]);
      const unit = row[currencyIndex];
      if (value === null || typeof unit !== "string" || !/^[A-Z]{3}$/.test(unit) || (currency && currency !== unit)) {
        invalidResponse("Azure returned an invalid amount or currency");
      }
      amount += value;
      currency = unit;
    }
    url = values.nextLink ? new URL(values.nextLink, origin) : null;
  }
  return currency ? { amount, currency } : null;
}

export const azureAdapter = connector({
  id: "azure",
  name: "Azure",
  tokenConnect: {
    tokenLabel: "Client secret value",
    fields: [{ name: "tenantId", label: "Tenant ID" }, { name: "clientId", label: "Application (client) ID" }, { name: "subscriptionId", label: "Subscription ID" }],
    createUrl: "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
    steps: ["Create a dedicated Microsoft Entra app registration and a client secret.", "Grant its service principal Cost Management Reader on the subscription."],
    permissions: [permission],
  },
  capabilities: {
    resourceDiscovery: partial("One public-cloud subscription per connection."),
    actualCost: partial("Subscription-level pre-tax spend. Access depends on the billing agreement and scope. Costs can arrive hours late. Azure budgets and resource quotas are outside this connector’s coverage."),
  },
  metrics: [],
  async validate(ctx) {
    await cost(ctx, billingCycle(ctx.now).start);
    return { identity: subscription(ctx), grantedScopes: [permission] };
  },
  async discover(ctx) {
    const id = subscription(ctx);
    return scopedDiscovery(id, `Azure subscription ${id.slice(-8)}`, "subscription", dashboard, "billing_account");
  },
  async collect(ctx, target) {
    const result = emptyResult();
    for (const item of target.accounts) {
      const value = await cost(ctx, item.cycle.start);
      if (value) result.costs.push({ accountExternalId: item.externalId, periodStart: item.cycle.start, periodEnd: item.cycle.end, ...value });
    }
    return result;
  },
});
