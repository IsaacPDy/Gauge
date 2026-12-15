import { overageCost } from "../engine/cost";
import { projectMonths, type ProjectedMonth } from "../engine/projection";
import { cycleForResource, seriesFor, type Inventory, type SampleRow } from "./views";
import { findPricingRule, getAdapter } from "../providers/registry";
import type { MetricDefinition } from "../types";

export interface ProjectionPoint {
  month: string;
  usage: number;
  cost: number | null;
  /** Over an allowance the provider enforces by suspending or blocking, not by charging. */
  stopped: boolean;
  /** Over the included amount and being charged for it. */
  charged: boolean;
}

export interface ResourceProjection {
  resourceId: string;
  points: ProjectionPoint[];
  limit: number | null;
  currency: string | null;
  stopsIn: string | null;
  stoppedNow: boolean;
  restrictionNote: string | null;
  basis: "recent" | "cycle" | null;
}

export interface MetricProjection {
  metric: MetricDefinition;
  resources: ResourceProjection[];
  samePeriods: boolean;
  points: ProjectionPoint[];
  limit: number | null;
  currency: string | null;
  total: number | null;
  skipped: number;
  cycleBased: number;
  /** First month the project would be stopped, or null. */
  stopsIn: string | null;
  /** Already at or past an enforced allowance now. */
  stoppedNow: boolean;
  restrictionNote: string | null;
}

export interface ProjectionInput {
  inv: Inventory;
  resources: { id: string; provider: string; account_id: string | null; plan: string | null }[];
  metrics: MetricDefinition[];
  rows: SampleRow[];
  usage: Map<string, { value: number | null }>;
  now: Date;
  from: Date;
  horizon: number;
  /** Price every resource on this plan instead of its own, where its provider offers that plan. */
  planOverride?: string | null;
  /** Resource and metric pairs whose observations are stale. */
  staleKeys?: ReadonlySet<string>;
}

const PLAN_ORDER = ["free", "hobby", "launch", "pro", "scale", "team", "business", "enterprise"];

/** Plans a provider documents allowances or prices for. */
export function plansForProvider(provider: string): string[] {
  const a = getAdapter(provider);
  if (!a) return [];
  return [...new Set([...a.planAllowances.map((x) => x.plan), ...a.pricingRules.map((x) => x.plan)])];
}

/** Plans worth comparing for these resources, cheapest tier first. */
export function planOptions(providers: string[]): string[] {
  const all = new Set(providers.flatMap(plansForProvider));
  return [...all].sort((a, b) => (PLAN_ORDER.indexOf(a) + 100) % 100 - ((PLAN_ORDER.indexOf(b) + 100) % 100) || a.localeCompare(b));
}

const monthLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export function projectApplication(input: ProjectionInput): MetricProjection[] {
  const { inv, resources, metrics, rows, usage, now, from, horizon, planOverride, staleKeys } = input;
  const planByAccount = new Map(inv.accounts.map((a) => [a.id, a.plan]));
  return metrics.map((metric) => {
    const metricRows = rows.filter((row) => row.metric_key === metric.key);
    const per: { resourceId: string; basis: ResourceProjection["basis"]; months: ProjectedMonth[]; limit: number | null; restricts: boolean; note: string | null; rule: ReturnType<typeof findPricingRule>; current: number | null }[] = [];
    const skippedResources: ResourceProjection[] = [];
    let cycleBased = 0;
    for (const r of resources.filter((r) => r.provider === metric.provider)) {
      const current = usage.get(`${metric.key}|${r.id}`)?.value ?? null;
      const result = staleKeys?.has(`${metric.key}|${r.id}`) ? null : projectMonths({
        aggregation: metric.aggregation,
        daily: seriesFor(metric, metricRows, [r.id], from, now),
        current,
        cycle: cycleForResource(inv, r.id, null, now),
        now,
        months: horizon,
      });
      if (!result) {
        skippedResources.push({ resourceId: r.id, points: [], limit: null, currency: null, stopsIn: null, stoppedNow: false, restrictionNote: null, basis: null });
        continue;
      }
      if (result.basis === "cycle") cycleBased++;
      const own = r.plan ?? (r.account_id ? planByAccount.get(r.account_id) : null) ?? null;
      const plan = planOverride && plansForProvider(r.provider).includes(planOverride) ? planOverride : own;
      const allowances = getAdapter(r.provider)?.planAllowances.filter((a) => a.plan === plan && a.metricKey === metric.key) ?? [];
      const allowance = allowances.find((a) => a.scope === "resource");
      const sharedAllowance = allowances.some((a) => a.scope === "account");
      const rule = sharedAllowance ? null : findPricingRule(metric.key, plan);
      per.push({
        resourceId: r.id,
        basis: result.basis,
        months: result.months,
        limit: allowance?.limit ?? (rule && rule.includedQuantity > 0 ? rule.includedQuantity : null),
        restricts: !!allowance && (allowance.overageEffect === "restriction" || allowance.overageEffect === "both"),
        note: allowance && allowance.overageEffect !== "charges" ? allowance.note : null,
        rule,
        current,
      });
    }
    const empty: MetricProjection = { metric, resources: skippedResources, samePeriods: true, points: [], limit: null, currency: null, total: null, skipped: skippedResources.length, cycleBased, stopsIn: null, stoppedNow: false, restrictionNote: null };
    if (!per.length) return empty;

    const resourceProjections = per.map((p): ResourceProjection => {
      const points = p.months.map((month) => {
        const overLimit = p.limit !== null && month.usage > p.limit;
        return {
          month: monthLabel(month.day), usage: month.usage,
          cost: p.rule ? overageCost(month.usage, p.rule) : null,
          stopped: p.restricts && overLimit,
          charged: p.rule !== null && overLimit,
        };
      });
      return {
        resourceId: p.resourceId, points, limit: p.limit, currency: p.rule?.currency ?? null,
        stopsIn: points.find((point) => point.stopped)?.month ?? null,
        stoppedNow: p.restricts && p.limit !== null && p.current !== null && p.current >= p.limit,
        restrictionNote: p.note, basis: p.basis,
      };
    });
    const samePeriods = per.every((resource) => resource.months.every((month, i) => month.day === per[0].months[i].day));
    const currency = resourceProjections[0]?.currency ?? null;
    const completePricing = samePeriods && !!currency && !skippedResources.length && resourceProjections.every((p) => p.currency === currency);
    const points: ProjectionPoint[] = samePeriods ? Array.from({ length: horizon }, (_, i) => ({
      month: monthLabel(per[0].months[i].day),
      usage: per.reduce((sum, p) => sum + p.months[i].usage, 0),
      cost: completePricing ? resourceProjections.reduce((sum, p) => sum + (p.points[i].cost ?? 0), 0) : null,
      stopped: per.some((p) => p.restricts && p.limit !== null && p.months[i].usage > p.limit),
      charged: resourceProjections.some((p) => p.points[i].charged),
    })) : [];
    return {
      ...empty,
      samePeriods,
      points,
      resources: [...resourceProjections, ...skippedResources],
      limit: samePeriods && !skippedResources.length && per.every((p) => p.limit !== null) ? per.reduce((sum, p) => sum + p.limit!, 0) : null,
      currency: completePricing ? currency : null,
      total: completePricing ? points.reduce((sum, p) => sum + (p.cost ?? 0), 0) : null,
      stopsIn: points.find((p) => p.stopped)?.month ?? null,
      stoppedNow: per.some((p) => p.restricts && p.limit !== null && p.current !== null && p.current >= p.limit),
      restrictionNote: per.find((p) => p.restricts)?.note ?? null,
    };
  });
}
