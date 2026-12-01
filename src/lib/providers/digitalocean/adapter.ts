import { billingCycle } from "../../engine/time";
import { emptyResult, toNumber } from "../collect";
import { authorize, connector, invalidResponse, partial, request, scopedDiscovery, supported, token } from "../connector";
import type { AdapterContext } from "../types";

const origin = "https://api.digitalocean.com";
const dashboard = "https://cloud.digitalocean.com/account/billing";
const scopes = ["account:read", "billing:read"];

async function identity(ctx: AdapterContext) {
  const response = await request<{ account: { uuid: string; email: string; team?: { uuid?: string; name?: string } } }>(ctx, `${origin}/v2/account`, {
    headers: authorize(token(ctx)),
  });
  const account = response?.account;
  const id = account?.team?.uuid ?? account?.uuid;
  if (!id) invalidResponse("DigitalOcean did not return a team or account ID");
  return { id, name: account?.team?.name || account?.email || "DigitalOcean billing" };
}

async function balance(ctx: AdapterContext) {
  const response = await request<{ month_to_date_usage?: string }>(ctx, `${origin}/v2/customers/my/balance`, {
    headers: authorize(token(ctx)),
  });
  return toNumber(response?.month_to_date_usage) ?? invalidResponse("DigitalOcean did not return current usage charges");
}

export const digitaloceanAdapter = connector({
  id: "digitalocean",
  name: "DigitalOcean",
  tokenConnect: {
    tokenLabel: "Personal access token",
    createUrl: "https://cloud.digitalocean.com/account/api/tokens",
    steps: ["Create a custom-scoped token for the team whose spending you want to track."],
    permissions: scopes,
  },
  capabilities: {
    resourceDiscovery: partial("One billing scope per connection. Droplets and App Platform apps are outside this connector’s coverage."),
    actualCost: partial("Reports team month-to-date charges as of DigitalOcean’s last calculation. Invoice history and unpaid balances are outside this connector’s coverage."),
    billingCycleMetadata: supported,
  },
  metrics: [],
  async validate(ctx) {
    const account = await identity(ctx);
    await balance(ctx);
    return { identity: account.id, grantedScopes: scopes };
  },
  async discover(ctx) {
    const account = await identity(ctx);
    return scopedDiscovery(account.id, account.name, "billing_account", dashboard, "billing_account", "USD");
  },
  async collect(ctx, target) {
    const result = emptyResult();
    if (!target.accounts.length) return result;
    const { start, end } = billingCycle(ctx.now);
    result.costs.push({ accountExternalId: target.accounts[0].externalId, periodStart: start, periodEnd: end, amount: await balance(ctx), currency: "USD" });
    return result;
  },
});
