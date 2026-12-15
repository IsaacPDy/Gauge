import { Term, TermInfo } from "@/components/term-info";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UsageTrendChart, type TrendPoint } from "@/components/charts";
import { LimitGaugePanel } from "@/components/limit-gauge-panel";
import { ConnectionStatusBadge, SeverityBadge } from "@/components/status";
import { formatDate, TimeAgo } from "@/components/time";
import { Card, CardBody, CardHeader, EmptyState, Flash, PageHeader } from "@/components/ui";
import { isMonitored, loadApplicationViews, type ApplicationMetric } from "@/lib/data/application-views";
import { loadGaugePanel } from "@/lib/data/gauges";
import { suggestedResourceLimits } from "@/lib/data/suggestions";
import { isSyncing, seriesFor } from "@/lib/data/views";
import { DAY_MS, dayKey, startOfUtcDay } from "@/lib/engine/time";
import { PROVIDER_NAMES } from "@/lib/providers/registry";
import { getSession } from "@/lib/session";
import { MetricSummary } from "../metric-summary";
import { ApplicationForecast } from "./forecast";
import { ManageResources } from "./manage-resources";
import { MetricDetail } from "./metric-detail";
import { ApplicationSharedQuotas } from "./shared-quotas";

export const metadata = { title: "Application" };

const tabs = [
  ["overview", "Overview"], ["usage", "Usage"], ["forecast", "Forecast"],
  ["costs", "Costs"], ["shared-quotas", "Shared Quotas"], ["alerts", "Alerts"],
] as const;

const alertLabels = { resource: "Resource", organization: "Shared organization", connection: "Provider connection", application: "Application" };

export default async function ApplicationPage({ params, searchParams }: PageProps<"/applications/[id]">) {
  const [{ id }, sp, { scope, workspace }] = await Promise.all([params, searchParams, getSession()]);
  const { inv, views, quotas, usage, samples, now } = await loadApplicationViews(scope, workspace.stale_after_hours, id);
  const view = views[0];
  if (!view) notFound();
  const { app, resources, connections, providers, metrics } = view;
  const value = (key: string) => typeof sp[key] === "string" ? sp[key] : "";
  const tab = tabs.find(([tab]) => tab === value("tab"))?.[0] ?? "overview";
  const appPath = `/applications/${id}`;
  const tabHref = (tab: string, params: Record<string, string> = {}) => `${appPath}?${new URLSearchParams({ tab, ...params })}`;
  const scenario = Object.fromEntries(["plan", "months"].flatMap((key) => value(key) ? [[key, value(key)]] : []));
  const detailHref = (row: ApplicationMetric) => tabHref(tab, { ...scenario, metric: row.metric.key, resource: row.resource.id });
  const selected = metrics.find((row) => row.metric.key === value("metric") && row.resource.id === value("resource"));
  const defaultUsage = metrics.find((row) => row.current !== null) ?? metrics.find((row) => row.metric.supported && isMonitored(row.resource));
  const chartRow = selected ?? (tab === "usage" ? defaultUsage : undefined);
  const monitored = resources.filter(isMonitored);
  const from = new Date(startOfUtcDay(now).getTime() - 29 * DAY_MS);
  const history = samples.filter((sample) => Date.parse(sample.bucket_start) >= from.getTime());
  let chart: TrendPoint[] = [];
  if (chartRow?.metric.supported && isMonitored(chartRow.resource)) {
    const resourceIds = [chartRow.resource.id];
    const rows = history.filter((sample) => sample.metric_key === chartRow.metric.key && sample.resource_id === chartRow.resource.id);
    chart = seriesFor(chartRow.metric, rows, resourceIds, from, now)
      .filter((day) => chartRow.metric.aggregation !== "incremental" || day.day !== dayKey(now))
      .map((day) => ({ day: day.day, value: day.value, partial: !day.complete }));
  }
  const suggestions = tab === "overview" || selected ? suggestedResourceLimits({
    resources: monitored, accounts: inv.accounts, quotas, usage,
  }) : [];
  // This app's own limits plus the organization-wide ones it shares.
  const resourceIds = new Set(resources.map((r) => r.id));
  const gaugePanel = tab === "overview"
    ? await loadGaugePanel(scope, inv, [...quotas.filter((q) => q.resourceId && resourceIds.has(q.resourceId)), ...view.shared], now)
    : null;
  const suggested = selected ? suggestions.find((item) => item.resourceId === selected.resource.id && item.metricKey === selected.metric.key) : undefined;

  return (
    <>
      <Link href="/applications" className="mb-2 inline-flex min-h-8 items-center text-sm text-muted hover:text-text">← My Applications</Link>
      <PageHeader title={app.name} description={<>{app.description ? <>{app.description} · </> : null}{view.monitoring}{view.oldest ? <> · <TimeAgo iso={view.oldest.toISOString()} prefix="Oldest usage " /></> : null}</>}
        actions={<ManageResources inv={inv} view={view} />} />
      <Flash ok={sp.ok} error={sp.error} />
      <nav aria-label="Application sections" className="mb-4 flex overflow-x-auto border-b border-border">
        {tabs.map(([next, label]) => (
          <Link key={next} href={tabHref(next, next === "forecast" || next === "costs" ? scenario : {})} aria-current={next === tab ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-3 text-sm font-medium ${next === tab ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"}`}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (view.activeWarnings.length > 0 || suggestions.some((item) => (item.percent ?? 0) >= 80)) ? (
        <div className="mb-4 space-y-2 rounded-md border border-warn/30 bg-warn-soft p-3 text-sm">
          {view.activeWarnings.length ? <Link className="font-medium text-warn hover:underline" href={tabHref("alerts")}>
            {view.activeWarnings.length} active {view.activeWarnings.length === 1 ? "warning" : "warnings"} · {view.activeWarnings[0].alert.title}
          </Link> : null}
          {suggestions.filter((item) => (item.percent ?? 0) >= 80).map((item) => {
            const row = metrics.find((row) => row.resource.id === item.resourceId && row.metric.key === item.metricKey);
            return row ? <p key={row.key}><Link href={detailHref(row)} className="text-warn hover:underline">
              {item.resourceName} · {item.metricName} is approaching an unconfirmed plan allowance
            </Link></p> : null;
          })}
        </div>
      ) : null}

      {gaugePanel ? (
        <LimitGaugePanel
          data={gaugePanel}
          className="mb-4"
          description="This application's limits closest to running out, including organization-wide limits it shares."
          empty={
            <>
              None of this application&apos;s limits have usage yet.{" "}
              <Link href="/usage/quotas" className="text-accent hover:underline">
                Confirm plan allowances
              </Link>{" "}
              to see them here.
            </>
          }
        />
      ) : null}

      {tab === "usage" && chartRow && !selected ? (
        <Card className="mb-4">
          <CardHeader title={<>{chartRow.resource.name} · <Term description={chartRow.metric.description}>{chartRow.metric.name}</Term></>} description="Last 30 days"
            actions={<Link className="text-sm text-accent hover:underline" href={detailHref(chartRow)}>Inspect metric</Link>} />
          <CardBody>
            <MetricSummary row={chartRow} detailed />
            {chart.some((point) => point.value !== null) ? <UsageTrendChart points={chart} unit={chartRow.metric.unit}
              limit={chartRow.metric.aggregation === "incremental" ? null : chartRow.limit}
              seriesLabel={chartRow.metric.aggregation === "incremental" ? `Daily ${chartRow.metric.name}` : chartRow.metric.name} />
              : <EmptyState title="No usage history" />}
          </CardBody>
        </Card>
      ) : null}

      {tab === "overview" || tab === "usage" ? (
        providers.length ? <div className="grid gap-3">
          {providers.map((provider) => (
            <Card key={provider}>
              <CardHeader title={PROVIDER_NAMES[provider] ?? provider} actions={
                connections.filter((connection) => connection.provider === provider).map((connection) =>
                  <Link key={connection.id} href={`/providers/${connection.id}`} className="flex items-center gap-1 text-xs text-muted hover:text-text">
                    {connection.label} <ConnectionStatusBadge status={connection.status} syncing={isSyncing(connection, now)} />
                  </Link>,
                )
              } />
              <div className="divide-y divide-border">
                {resources.filter((resource) => resource.provider === provider).map((resource) => {
                  const rows = metrics.filter((row) => row.resource.id === resource.id);
                  return <div key={resource.id} className="px-4 py-3">
                    <h3 className="text-sm font-semibold">{resource.name}</h3>
                    <p className="text-xs text-muted">{resource.resource_type} · {isMonitored(resource) ? "Monitored" : "Not monitored"}</p>
                    {rows.length ? <ul className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {rows.map((row) => <li key={row.key} className="border-t border-border py-1">
                        <div className="flex items-center gap-1.5">
                          <Link href={detailHref(row)} scroll={false} className="flex min-h-9 min-w-0 flex-1 items-center justify-between text-sm font-medium hover:underline">
                            {row.metric.name}<span aria-hidden className="text-muted">›</span>
                          </Link>
                          <TermInfo term={row.metric.name} description={row.metric.description} />
                        </div>
                        <MetricSummary row={row} detailed />
                      </li>)}
                    </ul> : <p className="mt-2 text-xs text-muted">No resource metrics available.</p>}
                  </div>;
                })}
              </div>
            </Card>
          ))}
        </div> : <Card><EmptyState title="No resources mapped">Use Manage resources to add the infrastructure this application uses.</EmptyState></Card>
      ) : null}
      {tab === "forecast" || tab === "costs" ? <ApplicationForecast {...{ scope, view, inv, usage, now, from, tab, appPath, rows: history }}
        planParam={value("plan")} monthsParam={value("months")} /> : null}
      {tab === "shared-quotas" ? <ApplicationSharedQuotas view={view} tabHref={tabHref} /> : null}
      {tab === "alerts" ? <Card>
        <CardHeader title="Application alerts" />
        {view.scopedAlerts.length ? <ul className="divide-y divide-border">
          {view.scopedAlerts.map(({ alert, scope }) => <li key={alert.id}>
            <Link href={`/alerts/${alert.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4 text-sm hover:bg-surface-2">
              <SeverityBadge severity={alert.severity} /><span className="font-medium">{alert.title}</span>
              <span className="w-full text-xs text-muted sm:w-auto">{alertLabels[scope]} · {alert.status} · {formatDate(alert.updated_at)}</span>
            </Link>
          </li>)}
        </ul> : <EmptyState title="No application alerts" />}
      </Card> : null}
      {selected ? <MetricDetail row={selected} points={chart} suggestion={suggested}
        back={detailHref(selected)} closeTo={tabHref(tab, scenario)} /> : null}
    </>
  );
}
