import "server-only";
import { listAlerts } from "@/db/repos/alerts";
import type { WorkspaceScope } from "@/db/scope";
import { connectionHealth, isStale } from "@/lib/engine/health";
import { getAdapter } from "@/lib/providers/registry";
import { applicationScopes, metricCapacity, scopeAlert } from "./application-monitoring";
import { isSyncing, loadInventory, loadQuotaViews, loadResourceUsageSamples, resourceUsageFromSamples, type ResourceRow } from "./views";

export const isMonitored = (r: ResourceRow) => r.status === "active" && r.is_monitored;

export async function loadApplicationViews(scope: WorkspaceScope, staleAfterHours: number, applicationId?: string) {
  const now = new Date();
  const [inv, alerts] = await Promise.all([
    loadInventory(scope),
    listAlerts(scope, { statuses: ["open", "acknowledged", "muted"], limit: 1000 }),
  ]);
  const applications = inv.applications.filter((app) => !applicationId || app.id === applicationId);
  const scopes = applications.map((app) => ({ app, ...applicationScopes(app.id, inv.resources, inv.appByResource) }));
  const monitoredIds = scopes.flatMap((app) => app.resources.filter(isMonitored).map((r) => r.id));
  const [quotas, samples] = await Promise.all([
    loadQuotaViews(scope, inv),
    loadResourceUsageSamples(scope, monitoredIds, now),
  ]);

  const usage = resourceUsageFromSamples(inv, samples, now);
  const resourceQuotas = new Map<string, (typeof quotas)[number]>();
  for (const quota of quotas) {
    if (quota.scopeType !== "resource" || !quota.resourceId) continue;
    const key = `${quota.metricKey}|${quota.resourceId}`;
    const existing = resourceQuotas.get(key);
    if (!existing || quota.evaluation?.isEffective || (!existing.evaluation?.isEffective && quota.source === "user")) {
      resourceQuotas.set(key, quota);
    }
  }

  const views = scopes.map(({ app, ...mapped }) => {
    const scopedAlerts = alerts.flatMap((alert) => {
      const scope = scopeAlert(alert, app.id, mapped);
      return scope ? [{ alert, scope }] : [];
    });
    const connections = inv.connections.filter((connection) => mapped.connectionIds.has(connection.id));
    const health = connections.map((connection) => connectionHealth({
      status: isSyncing(connection, now) ? "syncing" : connection.status as Parameters<typeof connectionHealth>[0]["status"],
      lastSuccessAt: connection.last_success_at ? new Date(connection.last_success_at) : null,
      createdAt: new Date(connection.created_at),
      consecutiveFailures: connection.consecutive_failures,
    }, now, staleAfterHours));
    const metrics = mapped.resources.flatMap((resource) =>
      (getAdapter(resource.provider)?.metrics ?? []).filter((metric) => metric.scopeLevel === "resource").map((metric) => {
        const key = `${metric.key}|${resource.id}`;
        const quota = resourceQuotas.get(key);
        const eligible = metric.supported && isMonitored(resource);
        const data = eligible ? usage.get(key) : undefined;
        const current = data?.value ?? null;
        const limit = quota?.limit ?? null;
        const stale = current !== null && isStale(data?.asOf ?? null, now, staleAfterHours);
        const forecast = eligible ? quota?.evaluation?.forecast : null;
        const breach = !stale && current !== null && forecast?.status === "ok" ? forecast.crossingAt : null;
        const { remaining, percent } = metricCapacity(current, limit);
        const risk = current === null ? -1 : remaining === 0 ? 400 + (percent ?? 0) / 1000
          : stale ? -1 : breach ? 300 + (percent ?? 0) / 1000 : percent ?? -1;
        return { key, resource, metric, quota, data, current, limit, remaining, percent, stale, breach, risk };
      }),
    ).sort((a, b) => b.risk - a.risk || Number(b.current !== null) - Number(a.current !== null));
    const activeWarnings = scopedAlerts.filter(({ alert }) => alert.status === "open");
    const hardWarning = activeWarnings.some(({ alert, scope }) => scope === "resource" && ["critical", "limit_reached"].includes(alert.severity));
    const shared = quotas.filter((q) => q.scopeType === "account" && q.accountId && mapped.accountIds.has(q.accountId)
      && (q.evaluation?.isEffective || !q.evaluation && !quotas.some((other) => other.id !== q.id && other.scopeType === "account"
        && other.accountId === q.accountId && other.metricKey === q.metricKey && (other.evaluation?.isEffective || other.source === "user" && q.source === "provider"))));
    const oldest = metrics.reduce<Date | null>((oldest, row) => row.data?.asOf && (!oldest || row.data.asOf < oldest) ? row.data.asOf : oldest, null);
    const monitoring = !mapped.resources.some(isMonitored) ? "Not monitored"
      : health.some((item) => item.state === "failing" || item.state === "disconnected") ? "Monitoring impaired"
      : metrics.some((row) => row.stale) || health.some((item) => item.state === "stale") ? "Stale data"
      : !oldest ? "Awaiting data" : "Monitoring";
    return {
      app, ...mapped, connections, metrics, scopedAlerts, activeWarnings, shared, oldest, monitoring,
      providers: [...new Set(mapped.resources.map((r) => r.provider))],
      risk: Math.max(hardWarning ? 500 : -1, metrics[0]?.risk ?? -1),
    };
  });
  return { inv, views, quotas, usage, samples, now };
}

export type ApplicationView = Awaited<ReturnType<typeof loadApplicationViews>>["views"][number];
export type ApplicationMetric = ApplicationView["metrics"][number];
