import { SourceBadge, UsageBar } from "@/components/status";
import { formatDate, TimeAgo } from "@/components/time";
import type { ApplicationMetric } from "@/lib/data/application-views";
import { formatValue } from "@/lib/units";

export function MetricSummary({ row, detailed = false, contribution = false }: { row: ApplicationMetric; detailed?: boolean; contribution?: boolean }) {
  const { metric, resource, current, limit, percent, remaining, breach, stale, data } = row;
  const number = (value: number | null) => formatValue(value, metric.unit);
  const dataLabel = !metric.supported ? "Unsupported"
    : !resource.is_monitored || resource.status !== "active" ? "Not monitored"
    : current === null ? "No data" : number(current);
  const source = data?.source === "provider" ? "reported"
    : data?.source === "derived" || data?.source === "estimated" || data?.source === "demo" ? data.source : "unknown";
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-muted">
        <span><strong className="num text-sm text-text">{dataLabel}</strong>{contribution ? null : limit === null ? " · No configured limit" : ` / ${number(limit)}`}</span>
        {!contribution && remaining !== null ? <span className="num">{number(remaining)} left</span> : null}
      </div>
      {!contribution && percent !== null ? <UsageBar percent={percent} label={`${resource.name} ${metric.name} used`} /> : null}
      {stale || breach || detailed || remaining === 0 ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {stale ? <span className="text-warn">Stale data</span> : null}
          {!contribution && breach && remaining !== 0 ? <span className="text-warn">Projected breach {formatDate(breach)}</span> : null}
          {!contribution && remaining === 0 ? <span className="text-crit">At or above limit</span> : null}
          {detailed && current !== null ? <><SourceBadge kind={source} /><TimeAgo iso={data?.asOf?.toISOString()} prefix="Observed " /></> : null}
          {!contribution && detailed && limit !== null && row.quota ? <span>Limit set by {row.quota.source === "user" ? "you" : "provider"}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
