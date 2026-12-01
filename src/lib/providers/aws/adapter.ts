import { AwsClient } from "aws4fetch";
import { addDays, billingCycle, dayKey } from "../../engine/time";
import { emptyResult, toNumber } from "../collect";
import { connector, credentialField, invalidResponse, partial, request, scopedDiscovery, token } from "../connector";
import { requestText } from "../http";
import { type AdapterContext, type ReportedCost } from "../types";

const dashboard = "https://console.aws.amazon.com/cost-management/home";
const endpoint = "https://ce.us-east-1.amazonaws.com";
const scope = "ce:GetCostAndUsage";
const dateRange = (start: Date, now: Date) => ({ Start: dayKey(start), End: dayKey(addDays(now, 1)) });

function client(ctx: AdapterContext) {
  return new AwsClient({
    accessKeyId: credentialField(ctx, "accessKeyId", /^[A-Z0-9]{10,128}$/),
    secretAccessKey: token(ctx),
    sessionToken: ctx.credentials.kind === "token" ? ctx.credentials.fields?.sessionToken : undefined,
    region: "us-east-1",
  });
}

async function identity(ctx: AdapterContext) {
  const url = "https://sts.us-east-1.amazonaws.com";
  const body = new URLSearchParams({ Action: "GetCallerIdentity", Version: "2011-06-15" }).toString();
  const signed = await client(ctx).sign(url, {
    method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" }, aws: { service: "sts" },
  });
  const xml = await requestText(url, {
    method: "POST", headers: signed.headers, body, fetch: ctx.fetch, redirect: "error", cache: "no-store", sanitizeError: true,
  });
  return xml.match(/<Account>(\d{12})<\/Account>/)?.[1] ?? invalidResponse("AWS STS did not return an account ID");
}

type CostResponse = {
  NextPageToken?: string;
  ResultsByTime?: { Total: { UnblendedCost?: { Amount: string; Unit: string } } }[];
};

async function costPage(ctx: AdapterContext, signer: AwsClient, start: Date, next?: string) {
  const body = JSON.stringify({
    TimePeriod: dateRange(start, ctx.now),
    Granularity: "MONTHLY",
    Metrics: ["UnblendedCost"],
    ...(next ? { NextPageToken: next } : {}),
  });
  const signed = await signer.sign(endpoint, {
    method: "POST", body,
    headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": "AWSInsightsIndexService.GetCostAndUsage" },
    aws: { service: "ce" },
  });
  return request<CostResponse>(ctx, endpoint, { method: "POST", headers: signed.headers, body });
}

async function cost(ctx: AdapterContext, start: Date): Promise<Pick<ReportedCost, "currency" | "amount"> | null> {
  const signer = client(ctx);
  let next: string | undefined;
  let amount = 0;
  let currency: string | undefined;
  const seen = new Set<string>();
  do {
    const page = await costPage(ctx, signer, start, next);
    if (!Array.isArray(page?.ResultsByTime)) invalidResponse("Cost Explorer did not return spend results");
    for (const row of page.ResultsByTime) {
      const item = row.Total?.UnblendedCost;
      const value = toNumber(item?.Amount);
      if (value === null || !item?.Unit || !/^[A-Z]{3}$/.test(item.Unit) || (currency && currency !== item.Unit)) {
        invalidResponse("Cost Explorer returned an invalid amount or currency");
      }
      amount += value;
      currency = item.Unit;
    }
    next = page.NextPageToken;
    if (next && seen.has(next)) invalidResponse("Cost Explorer repeated a pagination token");
    if (next) seen.add(next);
  } while (next);
  return currency ? { amount, currency } : null;
}

export const awsAdapter = connector({
  id: "aws",
  name: "AWS",
  tokenConnect: {
    tokenLabel: "Secret access key",
    fields: [
      { name: "accessKeyId", label: "Access key ID" },
      { name: "sessionToken", label: "Session token", secret: true, optional: true },
    ],
    createUrl: "https://console.aws.amazon.com/iam/home",
    steps: ["Enable Cost Explorer.", "Create a dedicated IAM credential with Cost Explorer read access. Use the session token field for temporary credentials."],
    permissions: [scope],
  },
  capabilities: {
    resourceDiscovery: partial("One AWS billing scope per credential. Management credentials can return consolidated organization spend."),
    actualCost: partial("Cost Explorer UnblendedCost is typically delayed by a day and AWS may charge for API queries. AWS Budgets and service quotas are outside this connector’s coverage."),
  },
  metrics: [],
  async validate(ctx) {
    const account = await identity(ctx);
    await costPage(ctx, client(ctx), billingCycle(ctx.now).start);
    return { identity: account, grantedScopes: [scope] };
  },
  async discover(ctx) {
    const account = await identity(ctx);
    return scopedDiscovery(account, `AWS ${account}`, "billing_account", dashboard, "billing_account");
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
