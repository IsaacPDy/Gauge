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

export interface MetricProjection {
  metric: MetricDefinition;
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
  const { inv, resources, metrics, rows, usage, now, from, horizon, planOverride } = input;
  const planByAccount = new Map(inv.accounts.map((a) => [a.id, a.plan]));
  return metrics.map((metric) => {
    const metricRows = rows.filter((row) => row.metric_key === metric.key);
    const per: { months: ProjectedMonth[]; limit: number | null; restricts: boolean; note: string | null; rule: ReturnType<typeof findPricingRule>; current: number | null }[] = [];
    let skipped = 0;
    let cycleBased = 0;
    for (const r of resources.filter((r) => r.provider === metric.provider)) {
      const current = usage.get(`${metric.key}|${r.id}`)?.value ?? null;
      const result = projectMonths({
        aggregation: metric.aggregation,
        daily: seriesFor(metric, metricRows, [r.id], from, now),
        current,
        cycle: cycleForResource(inv, r.id, null, now),
        now,
        months: horizon,
      });
      if (!result) {
        skipped++;
        continue;
      }
      if (result.basis === "cycle") cycleBased++;
      const own = r.plan ?? (r.account_id ? planByAccount.get(r.account_id) : null) ?? null;
      const plan = planOverride && plansForProvider(r.provider).includes(planOverride) ? planOverride : own;
      const rule = findPricingRule(metric.key, plan);
      const allowance = getAdapter(r.provider)?.planAllowances.find((a) => a.plan === plan && a.metricKey === metric.key && a.scope === "resource");
      per.push({
        months: result.months,
        limit: allowance?.limit ?? (rule && rule.includedQuantity > 0 ? rule.includedQuantity : null),
        restricts: !!allowance && (allowance.overageEffect === "restriction" || allowance.overageEffect === "both"),
        note: allowance && allowance.overageEffect !== "charges" ? allowance.note : null,
        rule,
        current,
      });
    }
    const empty: MetricProjection = { metric, points: [], limit: null, currency: null, total: null, skipped, cycleBased, stopsIn: null, stoppedNow: false, restrictionNote: null };
    if (!per.length) return empty;

    const priced = per.filter((p) => p.rule);
    const points: ProjectionPoint[] = Array.from({ length: horizon }, (_, i) => ({
      month: monthLabel(per[0].months[i].day),
      usage: per.reduce((sum, p) => sum + p.months[i].usage, 0),
      cost: priced.length ? priced.reduce((sum, p) => sum + overageCost(p.months[i].usage, p.rule!), 0) : null,
      stopped: per.some((p) => p.restricts && p.limit !== null && p.months[i].usage > p.limit),
      charged: per.some((p) => !p.restricts && p.limit !== null && p.months[i].usage > p.limit),
    }));
    return {
      ...empty,
      points,
      limit: per.every((p) => p.limit !== null) ? per.reduce((sum, p) => sum + p.limit!, 0) : null,
      currency: priced[0]?.rule?.currency ?? null,
      total: priced.length ? points.reduce((sum, p) => sum + (p.cost ?? 0), 0) : null,
      stopsIn: points.find((p) => p.stopped)?.month ?? null,
      stoppedNow: per.some((p) => p.restricts && p.limit !== null && p.current !== null && p.current >= p.limit),
      restrictionNote: per.find((p) => p.restricts)?.note ?? null,
    };
  });
}
