import type { PlanAllowance } from "@/lib/providers/types";
import { getAdapter } from "@/lib/providers/registry";

/**
 * A documented plan allowance the user has not confirmed, measured against current usage.
 * Shown so a resource nearing its plan limit is visible before anyone sets a limit.
 * It is never stored as a quota and never raises alerts until the user confirms it.
 */
export interface SuggestedLimit {
  provider: string;
  plan: string;
  metricKey: string;
  metricName: string;
  unit: string;
  resourceId: string;
  resourceName: string;
  limit: number;
  /** null means no data was collected; never treated as zero. */
  current: number | null;
  percent: number | null;
  asOf: Date | null;
  overageEffect: PlanAllowance["overageEffect"];
  note: string;
  sourceUrl: string;
  verifiedAt: string;
}

interface Input {
  resources: { id: string; name: string; provider: string; account_id: string | null; plan: string | null; is_monitored: boolean; status: string }[];
  accounts: { id: string; plan: string | null }[];
  /** Existing limits; a resource-scoped one with a value replaces the suggestion. */
  quotas: { metricKey: string; resourceId: string | null; limit: number | null }[];
  /** Keyed `${metricKey}|${resourceId}`, as loadResourceUsage returns it. */
  usage: Map<string, { value: number | null; asOf: Date | null }>;
}

/** Resource-scoped plan allowances that apply to monitored resources but have no limit yet, highest usage first. */
export function suggestedResourceLimits({ resources, accounts, quotas, usage }: Input): SuggestedLimit[] {
  const planByAccount = new Map(accounts.map((a) => [a.id, a.plan]));
  const out: SuggestedLimit[] = [];
  for (const r of resources) {
    if (!r.is_monitored || r.status !== "active") continue;
    const adapter = getAdapter(r.provider);
    const plan = r.plan ?? (r.account_id ? planByAccount.get(r.account_id) : null);
    if (!adapter || !plan) continue;
    for (const al of adapter.planAllowances) {
      if (al.plan !== plan || al.scope !== "resource") continue;
      if (quotas.some((q) => q.metricKey === al.metricKey && q.resourceId === r.id && q.limit !== null)) continue;
      const metric = adapter.metrics.find((m) => m.key === al.metricKey);
      if (!metric) continue;
      const u = usage.get(`${al.metricKey}|${r.id}`);
      const current = u?.value ?? null;
      out.push({
        provider: r.provider,
        plan,
        metricKey: al.metricKey,
        metricName: metric.name,
        unit: metric.unit,
        resourceId: r.id,
        resourceName: r.name,
        limit: al.limit,
        current,
        percent: current === null || al.limit <= 0 ? null : (current / al.limit) * 100,
        asOf: u?.asOf ?? null,
        overageEffect: al.overageEffect,
        note: al.note,
        sourceUrl: al.sourceUrl,
        verifiedAt: al.verifiedAt,
      });
    }
  }
  return out.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
}
