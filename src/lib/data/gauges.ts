import "server-only";
import type { WorkspaceScope } from "../../db/scope";
import { percentOfLimitSeries } from "../engine/percent";
import { billingCycle, DAY_MS, startOfUtcDay } from "../engine/time";
import { type Inventory, loadSamples, type QuotaView, riskScore, seriesFor } from "./views";

/** How many limits get a gauge. */
export const GAUGE_COUNT = 4;
/** Days shown in the "% of limit" trend. */
export const TREND_DAYS = 30;

export interface GaugeItem {
  /** Data key for this limit's line in the trend rows. */
  key: string;
  metricName: string;
  scopeName: string;
  unit: string;
  limit: number;
  current: number | null;
  percent: number;
  projectedPercent: number | null;
  /** Expected limit crossing within the forecast horizon (ISO), if any. */
  crossingAt: string | null;
  href: string;
  isDemo: boolean;
  stale: boolean;
}

export interface GaugePanelData {
  gauges: GaugeItem[];
  /** One row per day: `day` plus each gauge's `key` → percent of limit (null = no data). */
  trend: Record<string, string | number | null>[];
}

/** The limits closest to running out, ranked like the "Needs attention" list. */
export function pickGauges(quotas: QuotaView[], count = GAUGE_COUNT): QuotaView[] {
  return quotas
    .filter((q) => q.evaluation?.isEffective && q.evaluation.percent !== null && q.limit !== null && q.limit > 0 && q.metric)
    .sort((a, b) => riskScore(b) - riskScore(a))
    .slice(0, count);
}

/** Scopes whose samples make up a quota's usage; mirrors the evaluator in jobs/recalc. */
function scopesFor(q: QuotaView, inv: Inventory): { scopeIds: string[]; anchorDay: number } {
  const resource = q.resourceId ? inv.resourceById.get(q.resourceId) : undefined;
  const account = inv.accountById.get(q.accountId ?? resource?.account_id ?? "");
  const anchorDay = account?.billing_cycle_anchor_day ?? 1;
  if (q.metric!.scopeLevel === "account") return { scopeIds: q.accountId ? [q.accountId] : [], anchorDay };
  if (q.scopeType === "resource") {
    return { scopeIds: resource?.is_monitored && resource.status === "active" ? [resource.id] : [], anchorDay };
  }
  const inAccount = account ? inv.resources.filter((r) => r.account_id === account.id && r.status === "active" && r.is_monitored) : [];
  return { scopeIds: inAccount.map((r) => r.id), anchorDay };
}

/** Where a gauge leads: the metric inside its application, else Shared Quotas or the usage explorer. */
function gaugeHref(q: QuotaView, inv: Inventory): string {
  if (q.scopeType === "account") return "/shared-quotas";
  const app = q.resourceId ? inv.appByResource.get(q.resourceId) : undefined;
  if (app && q.resourceId) return `/applications/${app.id}?${new URLSearchParams({ tab: "overview", resource: q.resourceId, metric: q.metricKey })}`;
  return `/usage?${new URLSearchParams({ metric: q.metricKey, scope: `r:${q.resourceId}` })}`;
}

export async function loadGaugePanel(scope: WorkspaceScope, inv: Inventory, quotas: QuotaView[], now = new Date()): Promise<GaugePanelData> {
  const picked = pickGauges(quotas);
  if (!picked.length) return { gauges: [], trend: [] };

  const today = startOfUtcDay(now);
  const windowStart = new Date(today.getTime() - (TREND_DAYS - 1) * DAY_MS);
  const showFrom = windowStart.toISOString().slice(0, 10);
  const plans = picked.map((q) => {
    const { scopeIds, anchorDay } = scopesFor(q, inv);
    // Incremental usage is a running total, so read from the start of the cycle the window opens in.
    return { q, scopeIds, anchorDay, from: billingCycle(windowStart, anchorDay).start };
  });
  const from = new Date(Math.min(...plans.map((p) => p.from.getTime())));
  const accountScoped = plans.filter((p) => p.q.metric!.scopeLevel === "account");
  const resourceScoped = plans.filter((p) => p.q.metric!.scopeLevel !== "account");

  // One query for every gauged limit.
  const rows = await loadSamples(scope, {
    metricKeys: [...new Set(plans.map((p) => p.q.metricKey))],
    resourceIds: [...new Set(resourceScoped.flatMap((p) => p.scopeIds))],
    accountIds: [...new Set(accountScoped.flatMap((p) => p.scopeIds))],
    from,
  });

  const byDay = new Map<string, Record<string, string | number | null>>();
  const gauges = plans.map(({ q, scopeIds, anchorDay }, i): GaugeItem => {
    const key = `g${i}`;
    const metric = q.metric!;
    const ids = new Set(scopeIds);
    const own = rows.filter(
      (r) => r.metric_key === q.metricKey && (metric.scopeLevel === "account" ? r.resource_id === null && ids.has(r.account_id ?? "") : ids.has(r.resource_id ?? "")),
    );
    const daily = seriesFor(metric, own, scopeIds, from, now);
    for (const p of percentOfLimitSeries({ aggregation: metric.aggregation, daily, limit: q.limit, anchorDay, showFrom })) {
      const row = byDay.get(p.day) ?? { day: p.day };
      row[key] = p.percent === null ? null : Math.round(p.percent * 10) / 10;
      byDay.set(p.day, row);
    }
    const e = q.evaluation!;
    const f = e.forecast?.status === "ok" ? e.forecast : null;
    return {
      key,
      metricName: q.metricName,
      scopeName: q.scopeType === "account" ? `${q.scopeName} (organization-wide)` : q.scopeName,
      unit: q.unit,
      limit: q.limit!,
      current: e.current,
      percent: e.percent!,
      projectedPercent: f?.projectedPercent ?? null,
      crossingAt: f?.crossingAt ?? null,
      href: gaugeHref(q, inv),
      isDemo: q.isDemo,
      stale: e.dataState === "stale",
    };
  });

  const trend = [...byDay.values()].sort((a, b) => String(a.day).localeCompare(String(b.day)));
  return { gauges, trend };
}
