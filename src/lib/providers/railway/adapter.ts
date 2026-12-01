import { emptyResult, recordFailure, toNumber } from "../collect";
import { addReading, authorize, connector, credentialField, invalidResponse, jsonBody, markReadings, metric, partial, request, supported, token } from "../connector";
import { ProviderError, type AdapterContext, type Discovery } from "../types";

const endpoint = "https://backboard.railway.com/graphql/v2";
const workspaceId = (ctx: AdapterContext) => credentialField(ctx, "workspaceId");
const cumulative = { aggregation: "cumulative" } as const;
const measurements = {
  CPU_USAGE: metric("railway", "cpu_minutes", "CPU (vCPU-minutes)", "Cycle-to-date compute usage.", cumulative),
  MEMORY_USAGE_GB: metric("railway", "memory_gb_minutes", "Memory (GB-minutes)", "Cycle-to-date memory usage.", cumulative),
  NETWORK_TX_GB: metric("railway", "egress", "Network egress", "Cycle-to-date network egress.", { ...cumulative, unit: "bytes" }),
  DISK_USAGE_GB: metric("railway", "disk_gb_minutes", "Volume (GB-minutes)", "Cycle-to-date volume usage.", cumulative),
};
const metrics = Object.values(measurements);
type Measurement = keyof typeof measurements;
type Workspace = { id: string; name: string; customer?: { currentUsage: number | null; billingPeriod: { start: string; end: string } } | null };
type Projects = { edges: { node: { id: string; name: string } }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
type Usage = { measurement: Measurement; value: number; tags: { projectId?: string } };

async function graphql<T>(ctx: AdapterContext, query: string, variables: Record<string, unknown> = {}) {
  const response = await request<{ data?: T; errors?: { extensions?: { code?: string }; message?: string }[] }>(ctx, endpoint,
    jsonBody({ query, variables: { workspaceId: workspaceId(ctx), ...variables } }, authorize(token(ctx))));
  if (response?.errors?.length) {
    const denied = response.errors.some(({ message, extensions }) => /forbidden|unauthorized|not authorized|permission/i.test(`${extensions?.code} ${message}`));
    if (denied) throw new ProviderError("permission_denied", "Railway did not grant access to the requested workspace data");
    invalidResponse("Railway rejected the workspace query");
  }
  return response?.data ?? invalidResponse("Railway did not return workspace data");
}

async function workspace(ctx: AdapterContext) {
  const response = await graphql<{ workspace?: Workspace }>(ctx, `query Workspace($workspaceId: String!) {
    workspace(workspaceId: $workspaceId) { id name customer { currentUsage billingPeriod { start end } } }
  }`);
  if (!response.workspace?.id) throw new ProviderError("permission_denied", "Railway workspace is unavailable to this token");
  return response.workspace;
}

async function usage(ctx: AdapterContext, start: Date, end: Date) {
  const response = await graphql<{ usage: Usage[] }>(ctx, `query ProjectUsage(
    $workspaceId: String!, $measurements: [MetricMeasurement!]!, $startDate: DateTime!, $endDate: DateTime!
  ) { usage(workspaceId: $workspaceId, measurements: $measurements, groupBy: [PROJECT_ID],
    startDate: $startDate, endDate: $endDate, includeDeleted: false) { measurement value tags { projectId } } }`, {
    measurements: Object.keys(measurements), startDate: start.toISOString(), endDate: end.toISOString(),
  });
  if (!Array.isArray(response.usage)) invalidResponse("Railway did not return project usage");
  return response.usage;
}

export const railwayAdapter = connector({
  id: "railway",
  name: "Railway",
  tokenConnect: {
    tokenLabel: "Workspace API token",
    fields: [{ name: "workspaceId", label: "Workspace ID" }],
    createUrl: "https://railway.com/account/tokens",
    steps: ["Copy the workspace ID from your workspace settings.", "Create a token scoped to that workspace."],
    warning: "Workspace tokens can perform actions beyond monitoring. Limit Gauge only uses read queries.",
  },
  capabilities: {
    resourceDiscovery: supported,
    usageMetrics: partial("Billing-period CPU, memory, volume and egress totals per project. Service-level breakdowns are outside this connector’s coverage."),
    actualCost: partial("Railway’s current usage amount when available. Estimated bills and invoice reconciliation are outside this connector’s coverage."),
    billingCycleMetadata: partial("Reads the provider billing period for spend. Project usage follows the cycle configured in Limit Gauge."),
    forecastingInputs: supported,
  },
  metrics,
  async validate(ctx) {
    const team = await workspace(ctx);
    return { identity: team.id, grantedScopes: [] };
  },
  async discover(ctx) {
    const team = await workspace(ctx);
    const result: Discovery = {
      accounts: [{
        externalId: team.id, name: team.name, accountType: "organization", plan: null, billingCurrency: "USD",
        dashboardUrl: "https://railway.com/dashboard",
      }],
      resources: [],
    };
    let after: string | null = null;
    const seen = new Set<string>();
    do {
      const { projects }: { projects: Projects } = await graphql(ctx, `query Projects($workspaceId: String!, $after: String) {
        projects(workspaceId: $workspaceId, first: 100, after: $after, includeDeleted: false) {
          edges { node { id name } } pageInfo { hasNextPage endCursor }
        }
      }`, { after });
      for (const { node } of projects.edges) {
        result.resources.push({
          externalId: node.id, accountExternalId: team.id, name: node.name, resourceType: "project",
          region: null, plan: null, providerStatus: null, status: "active",
          dashboardUrl: `https://railway.com/project/${encodeURIComponent(node.id)}`,
        });
      }
      after = projects.pageInfo.hasNextPage ? projects.pageInfo.endCursor : null;
      if (projects.pageInfo.hasNextPage && (!after || seen.has(after))) invalidResponse("Railway returned an invalid project cursor");
      if (after) seen.add(after);
    } while (after);
    return result;
  },
  async collect(ctx, target) {
    const result = emptyResult();
    const team = await workspace(ctx);
    const billed = team.customer?.billingPeriod;
    const amount = toNumber(team.customer?.currentUsage);
    if (billed && amount !== null) {
      const periodStart = new Date(billed.start);
      const periodEnd = new Date(billed.end);
      if (periodStart < periodEnd) result.costs.push({ accountExternalId: team.id, periodStart, periodEnd, amount, currency: "USD" });
    }
    const account = target.accounts.find((item) => item.externalId === team.id);
    if (!account) return result;
    const scopes = target.resources.filter((item) => item.accountExternalId === team.id)
      .map((item) => ({ resourceExternalId: item.externalId }));
    const keys = metrics.map((item) => item.key);
    if (!scopes.length || account.cycle.start >= ctx.now) return result;
    try {
      const rows = await usage(ctx, account.cycle.start, ctx.now);
      for (const scope of scopes) {
        const before = result.observations.length;
        const totals = new Map<Measurement, number>();
        for (const row of rows) {
          if (row.tags.projectId !== scope.resourceExternalId || !Object.hasOwn(measurements, row.measurement)) continue;
          const value = toNumber(row.value);
          if (value !== null) totals.set(row.measurement, (totals.get(row.measurement) ?? 0) + value);
        }
        for (const [measurement, value] of totals) {
          addReading(result, measurements[measurement].key, scope, ctx.now, measurement === "NETWORK_TX_GB" ? value * 1e9 : value, ctx.now);
        }
        markReadings(result, keys, scope, before);
      }
    } catch (error) {
      recordFailure(result, keys, scopes, error);
    }
    return result;
  },
});
