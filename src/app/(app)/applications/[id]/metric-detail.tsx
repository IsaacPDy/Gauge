import { UsageTrendChart } from "@/components/charts";
import { SubmitButton } from "@/components/form-controls";
import { MonitoringDialog } from "@/components/monitoring-dialog";
import { formatDate } from "@/components/time";
import { EmptyState, LinkButton, Notice } from "@/components/ui";
import type { ApplicationMetric } from "@/lib/data/application-views";
import type { SuggestedLimit } from "@/lib/data/suggestions";
import type { TrendPoint } from "@/components/charts";
import { formatValue } from "@/lib/units";
import { applyPlanAllowance, deleteQuota } from "../../usage/actions";
import { QuotaForm } from "../../usage/quota-form";
import { MetricSummary } from "../metric-summary";

export function MetricDetail({ row, points, suggestion, back, closeTo }: {
  row: ApplicationMetric;
  points: TrendPoint[];
  suggestion?: SuggestedLimit;
  back: string;
  closeTo: string;
}) {
  const { resource, metric, quota, limit } = row;
  const userQuota = quota?.source === "user" ? quota : null;
  const forecast = row.stale ? null : quota?.evaluation?.forecast;
  const explorer = `/usage?${new URLSearchParams({ metric: metric.key, scope: `r:${resource.id}` })}`;
  return (
    <MonitoringDialog title={`${resource.name} · ${metric.name}`} closeTo={closeTo}>
      <MetricSummary row={row} detailed />
      {points.some((point) => point.value !== null)
        ? <UsageTrendChart points={points} unit={metric.unit} limit={metric.aggregation === "incremental" ? null : limit}
            seriesLabel={metric.aggregation === "incremental" ? `Daily ${metric.name}` : metric.name} />
        : <EmptyState title={metric.supported ? "No usage history" : "Metric unsupported"}>{metric.unsupportedReason}</EmptyState>}
      {forecast?.status === "ok" && forecast.projected !== null ? (
        <p className="text-sm">Estimated cycle-end usage <strong className="num">{formatValue(forecast.projected, metric.unit)}</strong>
          {forecast.confidence ? <span className="text-muted"> · {forecast.confidence} confidence</span> : null}
          {row.breach ? <span className="text-warn"> · Projected breach {formatDate(row.breach)}</span> : null}
        </p>
      ) : <p className="text-sm text-muted">{row.stale || forecast?.status === "stale" ? "Forecast unavailable while data is stale." : "No cycle-end forecast available."}</p>}
      {suggestion ? (
        <Notice title={`Suggested plan allowance · ${formatValue(suggestion.limit, metric.unit)}`}>
          <p className="mb-2">{suggestion.note}</p>
          <form action={applyPlanAllowance}>
            <input type="hidden" name="provider" value={suggestion.provider} />
            <input type="hidden" name="plan" value={suggestion.plan} />
            <input type="hidden" name="metricKey" value={metric.key} />
            <input type="hidden" name="scopeType" value="resource" />
            <input type="hidden" name="scopeId" value={resource.id} />
            <input type="hidden" name="back" value={back} />
            <SubmitButton size="sm">Confirm limit</SubmitButton>
          </form>
        </Notice>
      ) : null}
      {metric.supported ? <details className="rounded-md border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">{userQuota ? "Edit limit" : "Set custom limit"}</summary>
        <div className="mt-3 space-y-2">
          <QuotaForm metricKey={metric.key} unit={metric.unit} scopeType="resource" scopeId={resource.id} back={back}
            quotaId={userQuota?.id} defaults={userQuota ? {
              limit: limit === null ? "" : metric.unit === "bytes" ? `${limit} B` : String(limit),
              overageEffect: userQuota.overageEffect,
              notes: userQuota.notes,
              thresholds: Array.isArray(userQuota.thresholds)
                ? (userQuota.thresholds as { percent: number; severity: string }[]).map((t) => `${t.percent}:${t.severity}`).join(", ") : "",
            } : undefined} />
          {userQuota ? <form action={deleteQuota}>
            <input type="hidden" name="quotaId" value={userQuota.id} /><input type="hidden" name="back" value={back} />
            <SubmitButton variant="ghost" size="sm" confirm="Remove your limit for this resource?">Remove custom limit</SubmitButton>
          </form> : null}
        </div>
      </details> : null}
      {metric.supported && resource.is_monitored && resource.status === "active" ? <LinkButton href={explorer} size="sm">Open usage explorer</LinkButton> : null}
    </MonitoringDialog>
  );
}
