export function applicationScopes<R extends { id: string; account_id: string | null; connection_id: string }>(
  applicationId: string,
  resources: readonly R[],
  appByResource: ReadonlyMap<string, { id: string }>,
) {
  const mapped = resources.filter((resource) => appByResource.get(resource.id)?.id === applicationId);
  return {
    resources: mapped,
    resourceIds: new Set(mapped.map((resource) => resource.id)),
    accountIds: new Set(mapped.flatMap((resource) => resource.account_id ? [resource.account_id] : [])),
    connectionIds: new Set(mapped.map((resource) => resource.connection_id)),
  };
}

export function scopeAlert(
  alert: { resource_id: string | null; account_id: string | null; connection_id: string | null; application_id: string | null; category: string },
  applicationId: string,
  scope: Pick<ReturnType<typeof applicationScopes>, "resourceIds" | "accountIds" | "connectionIds">,
): "resource" | "organization" | "connection" | "application" | null {
  if (alert.resource_id) return scope.resourceIds.has(alert.resource_id) ? "resource" : null;
  if (alert.category === "integration_health" && alert.connection_id) {
    return scope.connectionIds.has(alert.connection_id) ? "connection" : null;
  }
  if (alert.account_id) return scope.accountIds.has(alert.account_id) ? "organization" : null;
  return alert.application_id === applicationId ? "application" : null;
}

export function metricCapacity(current: number | null, limit: number | null) {
  return {
    remaining: current === null || limit === null ? null : Math.max(0, limit - current),
    percent: current === null || limit === null || limit <= 0 ? null : current * 100 / limit,
  };
}
