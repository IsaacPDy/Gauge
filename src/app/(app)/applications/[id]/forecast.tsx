import { Term } from "@/components/term-info";
import Link from "next/link";
import Form from "next/form";
import { listFutureCosts } from "@/db/repos/alerts";
import type { WorkspaceScope } from "@/db/scope";
import { UsageProjectionChart } from "@/components/charts";
import { formatDate, TimeAgo } from "@/components/time";
import { Button, Card, CardBody, CardHeader, EmptyState, Input, Label, Select } from "@/components/ui";
import { isMonitored, type ApplicationView } from "@/lib/data/application-views";
import { planOptions, projectApplication, type ProjectionInput } from "@/lib/data/app-projection";
import type { Inventory, SampleRow } from "@/lib/data/views";
import { PROVIDER_NAMES } from "@/lib/providers/registry";
import { getDisplay } from "@/lib/currency-server";
import { formatCost } from "@/lib/currency";
import { formatValue } from "@/lib/units";

export async function ApplicationForecast({ scope, view, inv, usage, rows, now, from, tab, appPath, planParam, monthsParam }: {
  scope: WorkspaceScope;
  view: ApplicationView;
  inv: Inventory;
  usage: ProjectionInput["usage"];
  rows: SampleRow[];
  now: Date;
  from: Date;
  tab: "forecast" | "costs";
  appPath: string;
  planParam: string;
  monthsParam: string;
}) {
  const resources = view.resources.filter(isMonitored);
  const plans = planOptions(resources.map((resource) => resource.provider));
  const plan = plans.includes(planParam) ? planParam : "";
  const months = Number(monthsParam);
  const horizon = Number.isInteger(months) && months > 0 ? Math.min(60, months) : 6;
  const metrics = [...new Map(view.metrics.filter((row) => row.metric.supported && isMonitored(row.resource))
    .map((row) => [row.metric.key, row.metric])).values()];
  const [costs, currency] = await Promise.all([
    tab === "costs" ? listFutureCosts(scope, now.toISOString()) : [],
    tab === "costs" ? getDisplay() : null,
  ]);
  const staleKeys = new Set(view.metrics.filter((row) => row.stale).map((row) => row.key));
  const projections = projectApplication({ inv, resources, metrics, rows, usage, now, from, horizon, planOverride: plan, staleKeys });
  const reported = costs.filter((cost) => cost.kind === "reported"
    && (cost.resource_id ? view.resourceIds.has(cost.resource_id) : cost.account_id && view.accountIds.has(cost.account_id)));
  const forecast = tab === "forecast";
  const detailHref = (resource: string, metric: string) =>
    `${appPath}?${new URLSearchParams({ tab, plan, months: String(horizon), resource, metric })}`;

  return (
    <div className="space-y-4">
      <Form key={`${plan}|${horizon}`} action={appPath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="tab" value={tab} />
        <div><Label htmlFor="forecast-plan">Plan scenario</Label>
          <Select id="forecast-plan" name="plan" defaultValue={plan}>
            <option value="">Current provider plans</option>{plans.map((plan) => <option key={plan} value={plan}>Try {plan}</option>)}
          </Select>
        </div>
        <div><Label htmlFor="forecast-months">Months ahead</Label>
          <Input id="forecast-months" type="number" inputMode="numeric" name="months" min={1} max={60} defaultValue={horizon} className="w-24" />
        </div>
        <Button type="submit">Update</Button>
      </Form>
      {!forecast ? (
        <Card>
          <CardHeader title="Provider-reported spend" />
          {reported.length ? <ul className="divide-y divide-border">{reported.map((cost) => (
            <li key={cost.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{cost.resource_id ? inv.resourceById.get(cost.resource_id)?.name : inv.accountById.get(cost.account_id ?? "")?.name}</p>
                <p className="text-xs text-muted">
                  {cost.resource_id ? "Resource" : "Shared organization spend"} · {formatDate(cost.period_start)} – {formatDate(cost.period_end)} · <TimeAgo iso={cost.computed_at} prefix="Collected " />
                </p>
              </div>
              <p className="num font-medium">{formatCost(Number(cost.amount), cost.currency, currency!.display)}</p>
            </li>
          ))}</ul> : <EmptyState title="No provider-reported spend available for this billing period" />}
        </Card>
      ) : null}
      {projections.length ? projections.map((projection) => (
        <Card key={projection.metric.key}>
          <CardHeader title={<Term description={projection.metric.description}>{projection.metric.name}</Term>} description={PROVIDER_NAMES[projection.metric.provider] ?? projection.metric.provider} />
          <div className="divide-y divide-border">
            {projection.resources.map((item) => {
              const row = view.metrics.find((row) => row.metric.key === projection.metric.key && row.resource.id === item.resourceId);
              if (!row) return null;
              const priced = item.currency !== null && item.points.length > 0 && item.points.every((point) => point.cost !== null);
              const estimate = priced ? item.points.reduce((sum, point) => sum + point.cost!, 0) : null;
              return <div key={item.resourceId} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link className="text-sm font-semibold hover:underline" href={detailHref(item.resourceId, row.metric.key)}>{row.resource.name}</Link>
                  {!forecast ? <span className="num text-sm">{estimate !== null && item.currency ? formatCost(estimate, item.currency, currency!.display) : "Estimate unavailable"}</span> : null}
                </div>
                {forecast ? <>
                  {row.breach ? <p className="text-sm text-warn">Configured quota breach estimated {formatDate(row.breach)}</p> : null}
                  {item.stopsIn || item.stoppedNow ? <p className="text-sm text-warn">
                    {item.stoppedNow ? "At provider plan restriction with current usage" : `Provider plan restriction projected in ${item.stopsIn}`}
                  </p> : null}
                  {item.points.length ? <>
                    <p className="text-xs text-muted">{item.basis === "cycle" ? "Estimate based on cycle-to-date rate" : "Estimate based on recent usage"}
                      {item.limit !== null ? ` · Plan allowance ${formatValue(item.limit, row.metric.unit)}` : ""}
                    </p>
                    <UsageProjectionChart points={item.points.map((point) => ({ ...point, cost: null }))}
                      unit={row.metric.unit} limit={item.limit} currency={null} seriesLabel={row.metric.name} height={175} />
                  </> : <p className="text-xs text-muted">{row.stale ? "Stale data · forecast unavailable" : "Insufficient data to forecast"}</p>}
                </> : <p className="text-xs text-muted">{priced ? `Estimated resource overage over ${horizon} months`
                  : row.stale ? "Stale data" : !item.points.length ? "Insufficient usage data" : "No attributable resource price"}</p>}
              </div>;
            })}
          </div>
          {forecast && !projection.samePeriods ? <CardBody className="border-t border-border text-xs text-muted">Resources use different billing periods. Forecasts are shown by resource.</CardBody> : null}
          {forecast && projection.resources.length > 1 && projection.points.length ? <CardBody className="border-t border-border">
            <h3 className="text-sm font-medium">{projection.skipped ? "Partial application forecast" : "Application forecast total"}</h3>
            {projection.skipped ? <p className="text-xs text-muted">{projection.resources.length - projection.skipped} of {projection.resources.length} resources forecasted.</p> : null}
            <UsageProjectionChart points={projection.points.map((point) => ({ ...point, cost: null, stopped: false, charged: false }))}
              unit={projection.metric.unit} limit={null} currency={null} seriesLabel={projection.metric.name} height={180} />
          </CardBody> : null}
        </Card>
      )) : <Card><EmptyState title={forecast ? "No mapped metrics to forecast" : "No resource-level estimates available"} /></Card>}
    </div>
  );
}
