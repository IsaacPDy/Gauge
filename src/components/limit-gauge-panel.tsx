import clsx from "clsx";
import { AlertOctagon, AlertTriangle, Gauge as GaugeIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { gaugeBanner } from "@/lib/data/gauge-banner";
import type { GaugeItem, GaugePanelData } from "@/lib/data/gauges";
import { formatPercent, formatValue } from "@/lib/units";
import { LimitTrendChart } from "./charts";
import { Gauge } from "./gauge";
import { SourceBadge } from "./status";
import { formatDate } from "./time";
import { Card, CardBody, CardHeader, EmptyState, LinkButton } from "./ui";

function GaugeCard({ g }: { g: GaugeItem }) {
  return (
    <Link href={g.href} className="flex flex-col rounded-lg border border-border bg-surface p-3 text-center hover:bg-surface-2">
      <p className="truncate text-sm font-medium" title={g.metricName}>
        {g.metricName}
      </p>
      <p className="truncate text-xs text-muted" title={g.scopeName}>
        {g.scopeName}
      </p>
      <div className="my-2">
        <Gauge percent={g.percent} projectedPercent={g.projectedPercent} label={`${g.metricName} on ${g.scopeName} used`} />
      </div>
      <p className="num text-xs text-muted">
        {formatValue(g.current, g.unit)} / {formatValue(g.limit, g.unit)}
      </p>
      <p className="mt-0.5 min-h-4 text-xs">
        {g.crossingAt && g.percent < 100 ? (
          <span className="text-warn">Limit expected ~{formatDate(g.crossingAt)} (estimate)</span>
        ) : g.projectedPercent !== null ? (
          <span className="text-faint">Projected {formatPercent(g.projectedPercent)} at cycle end</span>
        ) : null}
      </p>
      {g.isDemo || g.stale ? (
        <span className="mt-1 flex justify-center gap-1">
          {g.isDemo ? <SourceBadge kind="demo" /> : null}
          {g.stale ? <SourceBadge kind="stale" /> : null}
        </span>
      ) : null}
    </Link>
  );
}

function Banner({ gauges }: { gauges: GaugeItem[] }) {
  const b = gaugeBanner(gauges);
  if (!b) return null;
  const { gauge: g } = b;
  const values = `${formatValue(g.current, g.unit)} of ${formatValue(g.limit, g.unit)}`;
  const crossing = g.crossingAt ? ` Expected to reach the limit around ${formatDate(g.crossingAt)} (estimate).` : "";
  const text =
    b.reason === "reached"
      ? `${g.metricName} on ${g.scopeName} has reached its limit: ${formatPercent(g.percent)} (${values}).`
      : b.reason === "near"
        ? `${g.metricName} on ${g.scopeName} is at ${formatPercent(g.percent)} (${values}).${crossing}`
        : `${g.metricName} on ${g.scopeName} is at ${formatPercent(g.percent)}.${crossing}`;
  const Icon = b.tone === "crit" ? AlertOctagon : AlertTriangle;
  return (
    <div
      role={b.tone === "crit" ? "alert" : "status"}
      className={clsx(
        "flex flex-col gap-2 rounded-md border px-3 py-2 text-sm sm:flex-row sm:items-center",
        b.tone === "crit" ? "border-crit/25 bg-crit-soft" : "border-warn/25 bg-warn-soft",
      )}
    >
      <Icon className={clsx("size-4 shrink-0", b.tone === "crit" ? "text-crit" : "text-warn")} aria-hidden />
      <p className="flex-1 text-text/90">{text}</p>
      <LinkButton href={g.href} size="sm" className="shrink-0">
        Review limit
      </LinkButton>
    </div>
  );
}

/**
 * Gauges for the limits closest to running out, a warning strip for the worst one, and each
 * limit's "% of limit" over the last 30 days.
 */
export function LimitGaugePanel({
  data,
  title = "Limits at a glance",
  description,
  empty,
  className,
}: {
  data: GaugePanelData;
  title?: string;
  description?: ReactNode;
  /** Shown when no limit has usage to gauge; the panel is omitted when this is not given. */
  empty?: ReactNode;
  className?: string;
}) {
  if (!data.gauges.length) {
    if (!empty) return null;
    return (
      <Card className={className}>
        <CardHeader title={title} description={description} />
        <EmptyState icon={<GaugeIcon className="size-7" />} title="No limits to gauge yet">
          {empty}
        </EmptyState>
      </Card>
    );
  }
  const hasTrend = data.trend.some((row) => data.gauges.some((g) => row[g.key] !== null && row[g.key] !== undefined));
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} actions={<LinkButton size="sm" href="/usage/quotas">All limits</LinkButton>} />
      <CardBody className="space-y-4">
        <ul className={clsx("grid grid-cols-2 gap-3", data.gauges.length >= 3 ? "lg:grid-cols-4" : "lg:grid-cols-2")}>
          {data.gauges.map((g) => (
            <li key={g.key} className="min-w-0">
              <GaugeCard g={g} />
            </li>
          ))}
        </ul>
        <Banner gauges={data.gauges} />
        <section aria-label="Percent of limit, last 30 days">
          <h3 className="mb-2 text-xs font-medium text-muted">Percent of limit, last 30 days</h3>
          {hasTrend ? (
            <LimitTrendChart
              data={data.trend}
              series={data.gauges.map((g) => ({ key: g.key, label: g.metricName, sublabel: g.scopeName }))}
              height={220}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted">History appears after the first collection.</p>
          )}
        </section>
      </CardBody>
    </Card>
  );
}
