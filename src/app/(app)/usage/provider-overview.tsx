import { Term } from "@/components/term-info";
import Link from "next/link";
import { type TrendPoint, UsageTrendChart } from "@/components/charts";
import { SourceBadge, UsageBar } from "@/components/status";
import { Card, CardBody, CardHeader, EmptyState, LinkButton, Notice } from "@/components/ui";
import { type Inventory, loadOverviewSamples, type QuotaView, type ResourceRow, type SampleRow, seriesFor, toPoints } from "@/lib/data/views";
import { forecast as runForecast } from "@/lib/engine/forecast";
import { isStale } from "@/lib/engine/health";
import { billingCycle, DAY_MS, dayKey, startOfUtcDay } from "@/lib/engine/time";
import { currentUsage } from "@/lib/engine/usage";
import type { MetricDefinition } from "@/lib/types";
import { formatPercent, formatValue } from "@/lib/units";

interface Ctx {
  quotas: QuotaView[];
  staleAfterHours: number;
  range: number;
  now: Date;
}

/** Account-level metrics always use the scope's organization. */
function summarize(
  m: MetricDefinition,
  { quotas, now, range, staleAfterHours }: Ctx,
  { resource, accountId, resourceIds, cycle, from, anchor }: {
    resource: ResourceRow | undefined;
    accountId: string;
    resourceIds: string[];
    cycle: ReturnType<typeof billingCycle>;
    from: Date;
    anchor: number;
  },
  rows: SampleRow[],
) {
  const useResource = !!resource && m.scopeLevel === "resource";
  const scopeType = useResource ? "resource" : "account";
  const scopeId = useResource ? resource.id : accountId;
  const ids = m.scopeLevel === "account" ? (accountId ? [accountId] : []) : resourceIds;
  const daily = seriesFor(m, rows, ids, from, now);
  const usage = currentUsage(m.aggregation, toPoints(rows), cycle, ids);

  const scoped = quotas.filter((q) => q.metricKey === m.key && (scopeType === "resource" ? q.resourceId === scopeId : q.accountId === scopeId));
  const effective = scoped.find((q) => q.evaluation?.isEffective) ?? scoped.find((q) => q.source === "user") ?? scoped[0];
  const limit = effective?.limit ?? null;
  const current = usage.value;
  const percent = limit !== null && current !== null && limit > 0 ? (current / limit) * 100 : null;
  const fc = effective?.evaluation?.forecast ?? (current !== null ? runForecast({ aggregation: m.aggregation, daily, current, cycle, now, limit }) : null);

  // Incremental metrics are compared with the limit as cycle-to-date totals.
  const visibleFrom = dayKey(new Date(startOfUtcDay(now).getTime() - (range - 1) * DAY_MS));
  let running = 0;
  let runningCycle = "";
  const trend: TrendPoint[] = daily.map((d) => {
    let value = d.value;
    if (m.aggregation === "incremental") {
      const c = dayKey(billingCycle(new Date(`${d.day}T12:00:00Z`), anchor).start);
      if (c !== runningCycle) {
        running = 0;
        runningCycle = c;
      }
      running += d.value ?? 0;
      value = d.value === null ? null : running;
    }
    return { day: d.day, value, partial: !d.complete };
  });

  return {
    m,
    scopeType,
    scopeId,
    hasData: daily.some((d) => d.value !== null),
    trend: trend.filter((p) => p.day >= visibleFrom),
    current,
    limit,
    percent,
    fc,
    effective,
    stale: isStale(usage.asOf, now, staleAfterHours),
    usesOrg: !!resource && m.scopeLevel === "account",
  };
}

/** Every metric a provider exposes, side by side, for one resource or organization. */
export async function ProviderOverview({
  metrics,
  providerName,
  provider,
  inv,
  workspaceScope,
  scope,
  isDemo,
  detailHref,
  ...ctx
}: Ctx & {
  inv: Inventory;
  workspaceScope: Parameters<typeof loadOverviewSamples>[0];
  scope: string;
  metrics: MetricDefinition[];
  providerName: string;
  provider: string;
  isDemo: boolean;
  detailHref: (metricKey: string) => string;
}) {
  const supported = metrics.filter((m) => m.supported);
  const unsupported = metrics.filter((m) => !m.supported);
  const { now, range } = ctx;
  const resource = scope.startsWith("r:") ? inv.resourceById.get(scope.slice(2)) : undefined;
  const accountId = scope.startsWith("a:") ? scope.slice(2) : (resource?.account_id ?? "");
  const account = inv.accountById.get(accountId);
  const anchor = account?.billing_cycle_anchor_day ?? 1;
  const cycle = billingCycle(now, anchor);
  const resourceIds = resource
    ? [resource.id]
    : inv.resources
        .filter((r) => r.is_monitored && r.status === "active" && r.account_id === accountId && r.provider === provider)
        .map((r) => r.id);
  const from = new Date(Math.min(startOfUtcDay(now).getTime() - (range - 1) * DAY_MS, cycle.start.getTime()));
  const samples = await loadOverviewSamples(workspaceScope, { from, accountId, resourceIds, metrics: supported });
  const selection = { resource, accountId, resourceIds, cycle, from, anchor };
  const items = supported.map((m) => summarize(m, ctx, selection, samples.get(m.key) ?? []));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        {items.map((s) => (
          <Card key={s.m.key}>
            <CardHeader
              title={<Term description={s.m.description}>{s.m.name}</Term>}
              description={s.usesOrg ? "Reported for the whole organization, not per project." : s.m.description}
              actions={
                <>
                  <SourceBadge kind={isDemo ? "demo" : s.m.derivation} />
                  {s.stale ? <SourceBadge kind="stale" /> : null}
                  <LinkButton size="sm" href={detailHref(s.m.key)}>
                    Details &amp; limit
                  </LinkButton>
                </>
              }
            />
            <CardBody className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="num text-2xl font-semibold">{s.current === null ? "No data" : formatValue(s.current, s.m.unit)}</p>
                <p className="num text-xs text-muted">
                  {s.limit === null ? "No limit known" : `of ${formatValue(s.limit, s.m.unit)} (${formatPercent(s.percent)})`}
                </p>
              </div>
              <UsageBar percent={s.percent} projectedPercent={s.fc?.status === "ok" ? s.fc.projectedPercent : null} label={`${s.m.name} used`} />
              {s.fc?.status === "ok" && s.fc.projected !== null ? (
                <p className="text-xs text-muted">
                  Forecast {formatValue(s.fc.projected, s.m.unit)} at cycle end (estimate)
                  {s.fc.crossingAt ? <span className="font-medium text-warn"> · limit expected to be reached</span> : null}
                </p>
              ) : null}
              {s.hasData ? (
                <UsageTrendChart points={s.trend} unit={s.m.unit} limit={s.limit} seriesLabel={s.m.name} height={150} />
              ) : (
                <EmptyState title="No data in this range">Missing data is shown as a gap, never as zero.</EmptyState>
              )}
            </CardBody>
          </Card>
        ))}
      </div>

      {items.length === 0 ? <Notice tone="neutral">{providerName} has no supported metrics yet.</Notice> : null}

      {unsupported.length ? (
        <Card>
          <CardHeader title="Not available from this provider" description="Shown as unsupported rather than guessed or shown as zero." />
          <ul className="divide-y divide-border">
            {unsupported.map((m) => (
              <li key={m.key} className="px-4 py-2.5 text-sm">
                <Link href={detailHref(m.key)} className="font-medium hover:underline">
                  {m.name}
                </Link>
                <span className="block text-xs text-muted">{m.unsupportedReason}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
