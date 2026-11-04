/** Each saved credential is a connection; discovered organizations are not extra logins. */
export function providerConnectionSummary(
  provider: string,
  available: boolean,
  connections: readonly { provider: string; status: string }[],
) {
  const saved = connections.filter((c) => c.provider === provider && c.status !== "disconnected");
  const count = saved.length;
  const needsAttention = saved.filter((c) => c.status !== "connected" && c.status !== "syncing").length;
  return {
    count,
    needsAttention,
    label: count > 1 ? `Connected to ${count} accounts` : count === 1 ? "Connected" : available ? "Available" : "Coming soon",
    tone: needsAttention ? "warn" as const : count ? "ok" as const : available ? "info" as const : "neutral" as const,
  };
}

export interface LinkConnection { id: string; provider: string; label: string; status: string; last_success_at: string | null }
export interface LinkResource { id: string; provider: string; connection_id: string; name: string; resource_type: string; status: string; is_monitored: boolean }
export interface LinkApplication { id: string; name: string }

export interface ProviderLinks<C extends LinkConnection = LinkConnection> {
  /** `accounts` holds the names of the provider accounts/organizations the connection discovered. */
  connections: { connection: C; accounts: string[]; resources: number; monitored: number }[];
  /** Applications using this provider, each with its resources here (application sections). */
  applications: { application: LinkApplication; resources: LinkResource[] }[];
  /** Resources on this provider that are not in any application yet. */
  unassigned: LinkResource[];
}

/** Everything linked to one provider: its saved connections and the applications that use it. */
export function providerLinks<C extends LinkConnection>(
  provider: string,
  inv: {
    connections: readonly C[];
    resources: readonly LinkResource[];
    appByResource: ReadonlyMap<string, LinkApplication>;
    accounts?: readonly { connection_id: string; name: string }[];
  },
): ProviderLinks<C> {
  const resources = inv.resources.filter((r) => r.provider === provider);
  const connections = inv.connections
    .filter((c) => c.provider === provider)
    .map((connection) => {
      const own = resources.filter((r) => r.connection_id === connection.id);
      const accounts = (inv.accounts ?? []).filter((a) => a.connection_id === connection.id).map((a) => a.name);
      return { connection, accounts, resources: own.length, monitored: own.filter((r) => r.is_monitored && r.status === "active").length };
    });
  const byApp = new Map<string, { application: LinkApplication; resources: LinkResource[] }>();
  const unassigned: LinkResource[] = [];
  for (const r of resources) {
    const app = inv.appByResource.get(r.id);
    if (!app) { unassigned.push(r); continue; }
    const entry = byApp.get(app.id) ?? { application: app, resources: [] };
    entry.resources.push(r);
    byApp.set(app.id, entry);
  }
  const applications = [...byApp.values()].sort((a, b) => a.application.name.localeCompare(b.application.name));
  return { connections, applications, unassigned };
}

/** What to call a connection: its discovered account names, falling back to the saved label. */
export function connectionTitle(accounts: readonly string[], label: string): string {
  return accounts.length ? accounts.join(", ") : label;
}
