import { createSign } from "node:crypto";
import { HOUR_MS, startOfUtcDay } from "../../engine/time";
import { emptyResult, recordFailure, toNumber } from "../collect";
import { accessToken, addReading, authorize, connector, credentialField, invalidResponse, markReadings, metric, partial, request, scopedDiscovery, supported, token } from "../connector";
import { type AdapterContext, ProviderError } from "../types";

const tokenUrl = "https://oauth2.googleapis.com/token";
const monitoringOrigin = "https://monitoring.googleapis.com";
const permission = "roles/monitoring.viewer";
const projectId = (ctx: AdapterContext) => credentialField(ctx, "projectId", /^[a-z][a-z\d-]{4,28}[a-z\d]$/);
const base64url = (text: string) => Buffer.from(text).toString("base64url");

async function authorizeGoogle(ctx: AdapterContext) {
  let assertion: string;
  try {
    const { client_email, private_key } = JSON.parse(token(ctx));
    if (typeof client_email !== "string" || typeof private_key !== "string" || !client_email.endsWith(".gserviceaccount.com")) {
      throw new Error("Malformed service account");
    }
    const iat = Math.floor(ctx.now.getTime() / 1000);
    const claims = { iss: client_email, scope: "https://www.googleapis.com/auth/monitoring.read", aud: tokenUrl, iat, exp: iat + 3600 };
    const data = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify(claims))}`;
    assertion = `${data}.${createSign("RSA-SHA256").update(data).sign(private_key, "base64url")}`;
  } catch {
    throw new ProviderError("auth_invalid", "Paste the complete JSON key for a Google service account");
  }
  return accessToken(ctx, tokenUrl, new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }));
}

type SeriesPage = {
  timeSeries?: { points?: { interval: { startTime?: string; endTime: string }; value: { int64Value?: string; doubleValue?: number } }[] }[];
  nextPageToken?: string;
  executionErrors?: unknown[];
};

async function readSeries(ctx: AdapterContext, access: string, type: string, since: Date, headersOnly = false) {
  const url = new URL(`/v3/projects/${projectId(ctx)}/timeSeries`, monitoringOrigin);
  const end = new Date(Math.floor(ctx.now.getTime() / HOUR_MS) * HOUR_MS);
  if (end <= since) return new Map<number, number>();
  url.search = new URLSearchParams({
    filter: `metric.type = "${type}" AND project = "${projectId(ctx)}"`,
    "interval.startTime": since.toISOString(),
    "interval.endTime": end.toISOString(),
    "aggregation.alignmentPeriod": "3600s",
    "aggregation.perSeriesAligner": "ALIGN_SUM",
    view: headersOnly ? "HEADERS" : "FULL",
    pageSize: headersOnly ? "1" : "10000",
  }).toString();
  const totals = new Map<number, number>();
  const seen = new Set<string>();
  let next: string | undefined;
  do {
    if (next) url.searchParams.set("pageToken", next);
    const page = await request<SeriesPage>(ctx, url, { headers: authorize(access) });
    if (page?.executionErrors?.length) invalidResponse("Cloud Monitoring returned incomplete data");
    if (headersOnly) return totals;
    for (const series of page?.timeSeries ?? []) {
      for (const { interval, value } of series.points ?? []) {
        const n = toNumber(value.int64Value ?? value.doubleValue);
        // An aligned delta ending at midnight belongs to the day that just ended.
        const pointEnd = Date.parse(interval.endTime);
        if (n === null || n < 0 || pointEnd <= since.getTime() || pointEnd > end.getTime() || !Number.isFinite(pointEnd)) continue;
        const day = startOfUtcDay(new Date(pointEnd - 1)).getTime();
        totals.set(day, (totals.get(day) ?? 0) + n);
      }
    }
    next = page?.nextPageToken;
    if (next && seen.has(next)) invalidResponse("Cloud Monitoring repeated a pagination token");
    if (next) seen.add(next);
  } while (next);
  return totals;
}

function monitoringAdapter(
  id: "firebase" | "gcp", name: string, measurements: Record<string, { key: string; name: string }>, limitations: string,
) {
  const firebase = id === "firebase";
  const entries = Object.entries(measurements).map(([type, definition]) => ({
    type, definition: metric(id, definition.key, definition.name, "Daily UTC total from the selected Google project’s Cloud Monitoring metrics."),
  }));
  return connector({
    id, name,
    tokenConnect: {
      tokenLabel: "Service account JSON key",
      tokenMultiline: true,
      fields: [{ name: "projectId", label: "Project ID" }],
      createUrl: "https://console.cloud.google.com/iam-admin/serviceaccounts",
      steps: [
        "Enable the Cloud Monitoring API in the project you want to read.",
        "Create a dedicated Google service account with Monitoring Viewer on that project. Create a JSON key and paste the file contents.",
      ],
      permissions: [permission],
      warning: "A JSON key stays usable until revoked. Organization policy may prevent creating service account keys.",
    },
    capabilities: {
      resourceDiscovery: partial("One Google project per connection."),
      usageMetrics: partial(limitations),
      forecastingInputs: supported,
    },
    metrics: entries.map((entry) => entry.definition),
    async validate(ctx) {
      const access = await authorizeGoogle(ctx);
      await readSeries(ctx, access, entries[0].type, new Date(ctx.now.getTime() - 2 * HOUR_MS), true);
      return { identity: projectId(ctx), grantedScopes: [permission] };
    },
    async discover(ctx) {
      const project = projectId(ctx);
      const dashboard = firebase
        ? `https://console.firebase.google.com/project/${project}/overview`
        : `https://console.cloud.google.com/monitoring?project=${project}`;
      return scopedDiscovery(project, project, "project", dashboard);
    },
    async collect(ctx, target) {
      const result = emptyResult();
      const project = target.resources.find((item) => item.externalId === projectId(ctx));
      if (!project) return result;
      const scope = { resourceExternalId: project.externalId };
      const access = await authorizeGoogle(ctx);
      const since = startOfUtcDay(target.since);
      const settled = await Promise.allSettled(entries.map(({ type }) => readSeries(ctx, access, type, since)));
      for (const [index, reading] of settled.entries()) {
        const key = entries[index].definition.key;
        if (reading.status === "rejected") {
          recordFailure(result, [key], [scope], reading.reason);
          continue;
        }
        const before = result.observations.length;
        for (const [day, value] of reading.value) addReading(result, key, scope, new Date(day), value, ctx.now);
        markReadings(result, [key], scope, before);
      }
      return result;
    },
  });
}

export const firebaseAdapter = monitoringAdapter("firebase", "Firebase", {
  "firestore.googleapis.com/document/read_count": { key: "firestore_reads", name: "Firestore document reads" },
  "firestore.googleapis.com/document/write_count": { key: "firestore_writes", name: "Firestore document writes" },
  "firestore.googleapis.com/document/delete_count": { key: "firestore_deletes", name: "Firestore document deletes" },
}, "Firestore operation counts may differ from billed usage. The connector aggregates completed hours into UTC days and does not read plan quotas, Authentication, storage or Functions.");

export const gcpAdapter = monitoringAdapter("gcp", "Google Cloud", {
  "run.googleapis.com/request_count": { key: "cloud_run_requests", name: "Cloud Run requests" },
}, "Cloud Run requests for the selected project, aggregated from completed hours. Billing, budgets, service quotas and other GCP metrics are outside this connector’s coverage.");
