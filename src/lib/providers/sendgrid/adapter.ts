import { dayKey } from "../../engine/time";
import { emptyResult, recordFailure, toNumber } from "../collect";
import { addReading, authorize, connector, invalidResponse, markReadings, metric, partial, request, scopedDiscovery, supported, token } from "../connector";
import type { AdapterContext } from "../types";

const origin = "https://api.sendgrid.com";
const dashboard = "https://app.sendgrid.com/";
const scopes = ["stats.global.read", "user.credits.read", "user.username.read"];
const settings = { scopeLevel: "account" } as const;
const credits = metric("sendgrid", "credits_used", "Email credits used", "Credits used in the current SendGrid allowance period.", { ...settings, aggregation: "cumulative" });
const requests = metric("sendgrid", "requests", "Email requests", "Emails requested for delivery.", settings);
const delivered = metric("sendgrid", "delivered", "Emails delivered", "Emails SendGrid confirmed as delivered.", settings);
type CreditBalance = { used?: number; total?: number; reset_frequency?: string; last_reset?: string };
type Day = { date: string; stats: { metrics: { requests?: number; delivered?: number } }[] };

const get = <T>(ctx: AdapterContext, path: string) => request<T>(ctx, origin + path, { headers: authorize(token(ctx)) });

async function username(ctx: AdapterContext) {
  const response = await get<{ username?: string }>(ctx, "/v3/user/username");
  return response?.username || invalidResponse("SendGrid did not return an account username");
}

function stats(ctx: AdapterContext, since: Date) {
  const params = new URLSearchParams({ start_date: dayKey(since), end_date: dayKey(ctx.now), aggregated_by: "day" });
  return get<Day[]>(ctx, `/v3/stats?${params}`);
}

export const sendgridAdapter = connector({
  id: "sendgrid",
  name: "SendGrid",
  tokenConnect: {
    tokenLabel: "Restricted API key",
    createUrl: "https://app.sendgrid.com/settings/api_keys",
    steps: ["Create a Restricted Access key for the account you want to monitor.", "Grant read access to global statistics, credits and username."],
    permissions: scopes,
  },
  capabilities: {
    resourceDiscovery: partial("One account per key on SendGrid’s global API. EU regional subusers need a separate endpoint."),
    usageMetrics: supported,
    quotaRetrieval: partial("The API reports remaining credits and reset cadence. Monthly balances can be compared to the reported allowance; additional sends can incur charges."),
    billingCycleMetadata: partial("For matching month-to-date forecasts, align the account cycle with your SendGrid credit reset date."),
    forecastingInputs: supported,
  },
  metrics: [credits, requests, delivered],
  async validate(ctx) {
    const [identity] = await Promise.all([username(ctx), stats(ctx, ctx.now), get<CreditBalance>(ctx, "/v3/user/credits")]);
    return { identity, grantedScopes: scopes };
  },
  async discover(ctx) {
    const identity = await username(ctx);
    return scopedDiscovery(identity, identity, "sendgrid_account", dashboard);
  },
  async collect(ctx, target) {
    const result = emptyResult();
    for (const item of target.accounts) {
      const scope = { accountExternalId: item.externalId };
      const [usage, allowance] = await Promise.allSettled([stats(ctx, target.since), get<CreditBalance>(ctx, "/v3/user/credits")]);
      if (usage.status === "rejected") recordFailure(result, [requests.key, delivered.key], [scope], usage.reason);
      else {
        const before = result.observations.length;
        for (const day of usage.value) {
          for (const [field, key] of [["requests", requests.key], ["delivered", delivered.key]] as const) {
            const values = day.stats.map((row) => toNumber(row.metrics[field])).filter((value) => value !== null);
            if (values.length) addReading(result, key, scope, new Date(day.date), values.reduce((a, b) => a + b, 0), ctx.now);
          }
        }
        markReadings(result, [requests.key, delivered.key], scope, before);
      }
      if (allowance.status === "rejected") recordFailure(result, [credits.key], [scope], allowance.reason);
      else {
        const before = result.observations.length;
        const { used, total, reset_frequency, last_reset } = allowance.value;
        const resetMatches = !last_reset || last_reset.slice(0, 10) === dayKey(item.cycle.start);
        if (reset_frequency === "monthly" && resetMatches) {
          addReading(result, credits.key, scope, ctx.now, used, ctx.now);
          const limit = toNumber(total);
          if (limit !== null && limit > 0) {
            result.quotas.push({ metricKey: credits.key, scope, limit, unit: "count", overageEffect: "charges" });
          }
          markReadings(result, [credits.key], scope, before);
        } else {
          result.outcomes.push({ metricKey: credits.key, scope, status: "unavailable", detail: "The provider’s credit reset does not match the configured monthly cycle." });
        }
      }
    }
    return result;
  },
});
