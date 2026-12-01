import { Term } from "@/components/term-info";
import Link from "next/link";
import { UsageBar } from "@/components/status";
import { TimeAgo } from "@/components/time";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import type { ApplicationView } from "@/lib/data/application-views";
import { formatValue } from "@/lib/units";
import { MetricSummary } from "../metric-summary";

export function ApplicationSharedQuotas({ view, tabHref }: {
  view: ApplicationView;
  tabHref: (tab: string, params?: Record<string, string>) => string;
}) {
  if (!view.shared.length) return <Card><EmptyState title="No shared allowances configured for these organizations" /></Card>;
  return (
    <div className="grid gap-3">
      {view.shared.map((quota) => {
        const evaluation = quota.evaluation;
        const contributions = view.metrics.filter((row) => row.resource.account_id === quota.accountId && row.metric.key === quota.metricKey);
        const href = `/usage?${new URLSearchParams({ metric: quota.metricKey, scope: `a:${quota.accountId}` })}`;
        return <Card key={quota.id}>
          <CardHeader title={<Term description={quota.metric?.description}>{quota.metricName}</Term>}
            description={<>{quota.scopeName} · <Term term="Shared organization quota">Shared organization allowance</Term></>}
            actions={<Link href={href} className="text-sm text-accent hover:underline">View organization</Link>} />
          <div className="space-y-2 px-4 py-3 text-sm">
            <p className="num"><strong>{formatValue(evaluation?.current, quota.unit)}</strong> of {formatValue(quota.limit, quota.unit)} organization usage</p>
            {evaluation?.percent != null ? <UsageBar percent={evaluation.percent} label={`${quota.scopeName} ${quota.metricName} used`} /> : null}
            <p className="text-xs text-muted">
              {quota.source === "user" ? "Custom limit" : "Provider limit"}
              {evaluation?.coverage.partial ? " · Partial organization coverage" : ""}
              {evaluation?.dataState === "stale" ? " · Stale data" : ""}
              {evaluation?.dataUpdatedAt ? <> · <TimeAgo iso={evaluation.dataUpdatedAt} prefix="Observed " /></> : null}
            </p>
          </div>
          <div className="border-t border-border px-4 py-3">
            <h3 className="mb-1 text-sm font-medium">Mapped resource contributions</h3>
            {contributions.length ? <ul className="divide-y divide-border">{contributions.map((row) => (
              <li key={row.key} className="py-2">
                <Link href={tabHref("shared-quotas", { metric: row.metric.key, resource: row.resource.id })} className="text-sm font-medium hover:underline">{row.resource.name}</Link>
                <MetricSummary row={row} detailed contribution />
              </li>
            ))}</ul> : <p className="text-sm text-muted">No resource-level contribution available for this metric.</p>}
          </div>
        </Card>;
      })}
    </div>
  );
}
