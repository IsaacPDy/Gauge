import { billingCycle, dayKey } from "../../engine/time";
import { emptyResult, recordFailure, toNumber } from "../collect";
import { addReading, connector, credentialField, invalidResponse, markReadings, metric, partial, request, scopedDiscovery, supported, token } from "../connector";
import type { AdapterContext } from "../types";

const origin = "https://api.twilio.com";
const dashboard = "https://console.twilio.com/";
const scope = "/twilio/billing/usage/read";
const sms = metric("twilio", "sms", "SMS messages", "Messages in Twilio’s SMS usage category.", { scopeLevel: "account" });
const voice = metric("twilio", "voice_minutes", "Voice minutes", "Inbound and outbound calls in Twilio’s calls category.", { scopeLevel: "account" });
const keys = [sms.key, voice.key];

type RecordRow = { category: string; start_date?: string; usage?: string; usage_unit?: string; price?: string; price_unit?: string };
type Page = { usage_records: RecordRow[]; next_page_uri?: string | null };

const account = (ctx: AdapterContext) => credentialField(ctx, "accountSid", /^AC[a-f\d]{32}$/i);

async function readUsage(ctx: AdapterContext, category: string | null, start: Date, daily: boolean) {
  const key = credentialField(ctx, "apiKeySid", /^SK[a-f\d]{32}$/i);
  const headers = { authorization: `Basic ${Buffer.from(`${key}:${token(ctx)}`).toString("base64")}` };
  const path = `/2010-04-01/Accounts/${account(ctx)}/Usage/Records${daily ? "/Daily" : ""}.json`;
  let url: URL | null = new URL(path, origin);
  url.search = new URLSearchParams({ StartDate: dayKey(start), EndDate: dayKey(ctx.now), PageSize: "1000" }).toString();
  if (category) url.searchParams.set("Category", category);
  const rows: RecordRow[] = [];
  const seen = new Set<string>();
  while (url) {
    if (seen.has(url.href) || url.origin !== origin || (url.pathname !== path && url.pathname !== path.slice(0, -5))) {
      invalidResponse("Twilio returned an invalid usage page");
    }
    seen.add(url.href);
    const page: Page = await request(ctx, url, { headers });
    if (!Array.isArray(page?.usage_records)) invalidResponse("Twilio did not return usage records");
    rows.push(...page.usage_records);
    url = page.next_page_uri ? new URL(page.next_page_uri, origin) : null;
  }
  return rows;
}

export const twilioAdapter = connector({
  id: "twilio",
  name: "Twilio",
  tokenConnect: {
    tokenLabel: "API key secret",
    fields: [{ name: "accountSid", label: "Account SID" }, { name: "apiKeySid", label: "API key SID" }],
    createUrl: "https://console.twilio.com/us1/account/keys-credentials/api-keys",
    steps: ["Copy the SID of the account or subaccount you want to monitor.", "Create a US1 Restricted API key with the Usage Records read permission."],
    permissions: [scope],
  },
  capabilities: {
    resourceDiscovery: partial("One account or subaccount per connection."),
    usageMetrics: partial("SMS and standard inbound/outbound voice. SIP and client voice are separate usage categories."),
    actualCost: partial("TotalPrice is a usage report and can differ from invoiced amounts."),
    forecastingInputs: supported,
  },
  metrics: [sms, voice],
  async validate(ctx) {
    await readUsage(ctx, "totalprice", billingCycle(ctx.now).start, false);
    return { identity: account(ctx), grantedScopes: [scope] };
  },
  async discover(ctx) {
    return scopedDiscovery(account(ctx), `Twilio ${account(ctx).slice(-6)}`, "twilio_account", dashboard);
  },
  async collect(ctx, target) {
    const result = emptyResult();
    for (const item of target.accounts) {
      const metricScope = { accountExternalId: item.externalId };
      try {
        const [messages, calls, totals] = await Promise.all([
          readUsage(ctx, "sms", target.since, true),
          readUsage(ctx, "calls", target.since, true),
          readUsage(ctx, "totalprice", item.cycle.start, false),
        ]);
        const before = result.observations.length;
        for (const [rows, category, unit, key] of [[messages, "sms", "messages", sms.key], [calls, "calls", "minutes", voice.key]] as const) {
          for (const row of rows) {
            if (row.category === category && row.usage_unit?.toLowerCase() === unit && row.start_date) {
              addReading(result, key, metricScope, new Date(row.start_date), row.usage, ctx.now);
            }
          }
        }
        markReadings(result, keys, metricScope, before);
        const total = totals.find((row) => row.category === "totalprice");
        const amount = toNumber(total?.price);
        const currency = total?.price_unit?.toUpperCase();
        if (amount !== null && currency && /^[A-Z]{3}$/.test(currency)) {
          result.costs.push({ ...metricScope, periodStart: item.cycle.start, periodEnd: item.cycle.end, amount, currency });
        }
      } catch (error) {
        recordFailure(result, keys, [metricScope], error);
      }
    }
    return result;
  },
});
