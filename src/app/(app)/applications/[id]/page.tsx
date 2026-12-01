import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UsageProjectionChart } from "@/components/charts";
import { SubmitButton } from "@/components/form-controls";
import { ConnectionStatusBadge, SeverityBadge, SourceBadge, UsageBar } from "@/components/status";
import { TimeAgo } from "@/components/time";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Flash, Input, Label, Notice, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { suggestForApplication } from "@/lib/data/detect";
import { suggestedResourceLimits, type SuggestedLimit } from "@/lib/data/suggestions";
import { planOptions, projectApplication } from "@/lib/data/app-projection";
import { isSyncing, loadInventory, loadQuotaViews, loadResourceUsageSamples, resourceUsageFromSamples, seriesFor } from "@/lib/data/views";
import { DAY_MS, startOfUtcDay } from "@/lib/engine/time";
import { getAdapter, getMetric, PROVIDER_NAMES } from "@/lib/providers/registry";
import { listAlerts } from "@/db/repos/alerts";
import { getSession } from "@/lib/session";
import { formatMoney, formatPercent, formatValue } from "@/lib/units";
import { applyPlanAllowance } from "../../usage/actions";
import { addResources, deleteApplication, removeResource, updateApplication } from "../actions";
import { ProjectPicker } from "./project-picker";

export const metadata = { title: "Application" };

/** Usage at or above this share of an unconfirmed plan allowance is called out at the top of the page. */
const SUGGESTED_NOTICE_PERCENT = 80;

/** Longest horizon the projection card accepts. */
const MAX_PROJECTION_MONTHS = 60;

function ConfirmAllowance({ s, back }: { s: SuggestedLimit; back: string }) {
  return (
    <form action={applyPlanAllowance} className="shrink-0">
      <input type="hidden" name="provider" value={s.provider} />
      <input type="hidden" name="plan" value={s.plan} />
      <input type="hidden" name="metricKey" value={s.metricKey} />
      <input type="hidden" name="scopeType" value="resource" />
      <input type="hidden" name="scopeId" value={s.resourceId} />
      <input type="hidden" name="back" value={back} />
      <SubmitButton size="sm" variant="secondary" pendingText="Confirming…">
        Confirm limit
      </SubmitButton>
    </form>
  );
}

export default async function ApplicationPage({ params, searchParams }: PageProps<"/applications/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { scope } = await getSession();
  const inv = await loadInventory(scope);
  const app = inv.applications.find((a) => a.id === id);
  if (!app) notFound();

  const resources = inv.resources.filter((r) => inv.appByResource.get(r.id)?.id === app.id);
  const ids = new Set(resources.map((r) => r.id));
  const accountIds = new Set(resources.map((r) => r.account_id).filter(Boolean) as string[]);
  const connections = [...new Set(resources.map((r) => r.connection_id))].map((cid) => inv.connectionById.get(cid)!).filter(Boolean);
  const candidates = inv.resources.filter((r) => !ids.has(r.id) && r.status === "active");
  const suggested = suggestForApplication(
    app.name,
    candidates.filter((r) => !inv.appByResource.has(r.id)).map((r) => ({ id: r.id, name: r.name, provider: r.provider })),
  );

  // Projected consumption for every resource-level metric of this app's monitored resources.
  const monitored = resources.filter((r) => r.is_monitored && r.status === "active");
  const metricChoices = [...new Set(monitored.map((r) => r.provider))].flatMap(
    (p) => getAdapter(p)?.metrics.filter((m) => m.supported && m.scopeLevel === "resource") ?? [],
  );
  const now = new Date();
  const from = new Date(startOfUtcDay(now).getTime() - 29 * DAY_MS);
  const [quotas, alerts, samples] = await Promise.all([
    loadQuotaViews(scope, inv),
    listAlerts(scope, { statuses: ["open", "acknowledged", "muted"], limit: 200 }),
    loadResourceUsageSamples(scope, monitored.map((r) => r.id), now),
  ]);
  const resourceQuotas = quotas.filter((q) => q.evaluation?.isEffective && q.resourceId && ids.has(q.resourceId));
  const sharedQuotas = quotas.filter((q) => q.evaluation?.isEffective && q.accountId && accountIds.has(q.accountId));
  const appAlerts = (alerts ?? []).filter(
    (a) => a.application_id === app.id || (a.resource_id && ids.has(a.resource_id)) || (a.category === "integration_health" && connections.some((c) => c.id === a.connection_id)),
  );
  const rows = samples.filter((row) => Date.parse(row.bucket_start) >= from.getTime());
  const monthsParam = Math.trunc(Number(typeof sp.months === "string" ? sp.months : ""));
  const horizon = Number.isFinite(monthsParam) && monthsParam >= 1 ? Math.min(monthsParam, MAX_PROJECTION_MONTHS) : 6;
  const shownQuotas = resourceQuotas;

  // Documented plan allowances nobody has confirmed yet, measured against current usage so a resource
  // nearing its plan limit shows up before a limit is set. They raise no alerts until confirmed.
  const usage = resourceUsageFromSamples(inv, samples, now);
  const suggestions = suggestedResourceLimits({
    resources: monitored,
    accounts: inv.accounts,
    quotas: quotas.map((q) => ({ metricKey: q.metricKey, resourceId: q.resourceId, limit: q.limit })),
    usage,
  });
  // What the next months look like if each resource keeps its recent daily rate, on its own plan or a plan to compare.
  const plans = planOptions(monitored.map((r) => r.provider));
  const planParam = typeof sp.plan === "string" && plans.includes(sp.plan) ? sp.plan : null;
  const projectionInput = { inv, resources: monitored, metrics: metricChoices, rows, usage, now, from, horizon };
  const projections = projectApplication({ ...projectionInput, planOverride: planParam });
  const planComparison = plans.map((plan) => {
    const ps = projectApplication({ ...projectionInput, planOverride: plan });
    const totals: Record<string, number> = {};
    for (const p of ps) if (p.total !== null && p.currency) totals[p.currency] = (totals[p.currency] ?? 0) + p.total;
    const stops = ps.filter((p) => p.stopsIn);
    const priced = ps.filter((p) => p.points.length && p.total === null).map((p) => p.metric.name);
    return { plan, totals, stops, unpriced: priced, hasData: ps.some((p) => p.points.length) };
  });
  const stopping = projections.filter((p) => p.stopsIn || p.stoppedNow);
  const shownSuggestions = suggestions;
  const nearSuggested = suggestions.filter((s) => s.percent !== null && s.percent >= SUGGESTED_NOTICE_PERCENT);
  const back = `/applications/${app.id}`;

  return (
    <>
      <PageHeader
        title={app.name}
        description={app.description ?? "No description"}
        actions={
          <form action={deleteApplication}>
            <input type="hidden" name="id" value={app.id} />
            <SubmitButton variant="danger" size="sm" confirm="Delete this application? Its resources stay connected and monitored.">
              Delete application
            </SubmitButton>
          </form>
        }
      />
      <Flash ok={sp.ok} error={sp.error} />

      {nearSuggested.length ? (
        <div className="mb-6 space-y-2">
          {nearSuggested.map((s) => (
            <Notice key={`${s.metricKey}-${s.resourceId}`} tone={s.percent! >= 100 ? "crit" : "warn"} title={`${s.resourceName} is near its ${PROVIDER_NAMES[s.provider]} plan limit`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {formatPercent(s.percent)} of the {s.plan} plan&apos;s {formatValue(s.limit, s.unit)} {s.metricName.toLowerCase()} allowance used (
                  {formatValue(s.current, s.unit)}). This limit is from {PROVIDER_NAMES[s.provider]}&apos;s published pricing and isn&apos;t confirmed, so
                  no alerts fire for it yet.
                </p>
                <ConfirmAllowance s={s} back={back} />
              </div>
            </Notice>
          ))}
        </div>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Resources</p>
          <p className="num mt-1 text-2xl font-semibold">{resources.length}</p>
          <p className="text-xs text-muted">{monitored.length} monitored</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Active warnings</p>
          <p className="num mt-1 text-2xl font-semibold">{appAlerts.length}</p>
          <p className="text-xs text-muted">
            {appAlerts[0]
              ? appAlerts[0].title
              : nearSuggested.length
                ? `None, but ${nearSuggested.length} near an unconfirmed plan limit`
                : "None"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Monitoring status</p>
          <div className="mt-2 flex flex-col gap-1">
            {connections.length === 0 ? <span className="text-sm text-muted">No connections yet</span> : null}
            {connections.map((c) => (
              <Link key={c.id} href={`/providers/${c.id}`} className="flex items-center justify-between gap-2 text-xs hover:underline">
                <span className="truncate">{c.label}</span>
                <ConnectionStatusBadge status={c.status} syncing={isSyncing(c)} />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader
          title="Projected consumption"
          description={`Next ${horizon} months if the current rate continues, summed across this application's monitored resources`}
          actions={
            metricChoices.length ? (
              <form className="flex items-center gap-2">
                <label htmlFor="plan" className="sr-only">
                  Plan to compare
                </label>
                <Select size="sm" id="plan" name="plan" defaultValue={planParam ?? ""} className="w-auto">
                  <option value="">Current plan</option>
                  {plans.map((pl) => (
                    <option key={pl} value={pl}>
                      Try {pl[0].toUpperCase() + pl.slice(1)}
                    </option>
                  ))}
                </Select>
                <label htmlFor="months" className="sr-only">
                  Months ahead
                </label>
                <Input
                  id="months"
                  name="months"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_PROJECTION_MONTHS}
                  step={1}
                  defaultValue={horizon}
                  size="sm" className="w-16"
                />
                <span className="text-xs text-muted">months</span>
                <Button size="sm" type="submit">
                  Update
                </Button>
              </form>
            ) : null
          }
        />
        <CardBody>
          {projections.every((p) => p.points.length === 0) ? (
            <EmptyState title="Not enough usage data to project">
              Projections need a recent sync of at least one monitored resource. Monitor this application's resources to collect it.
            </EmptyState>
          ) : (
            <>
              {stopping.length ? (
                <Notice tone="crit">
                  <strong>At this rate the project would stop.</strong>{" "}
                  {stopping
                    .map((p) => (p.stoppedNow ? `${p.metric.name} is already at its limit` : `${p.metric.name} passes its limit in ${p.stopsIn}`))
                    .join("; ")}
                  . {stopping[0].restrictionNote ?? ""} Try a paid plan below to see whether it can handle this usage and what it would cost.
                </Notice>
              ) : null}
              <div className="mb-4 mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="py-1 pr-4 font-medium">Plan</th>
                      <th className="py-1 pr-4 font-medium">Can it handle this usage?</th>
                      <th className="py-1 font-medium">Estimated cost over {horizon} months</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planComparison
                      .filter((c) => c.hasData)
                      .map((c) => (
                        <tr key={c.plan} className="border-t border-border">
                          <td className="py-1.5 pr-4 font-medium capitalize">
                            <Link href={`?${new URLSearchParams({ plan: c.plan, months: String(horizon) })}`} className="hover:underline">
                              {c.plan}
                            </Link>
                            {planParam === c.plan ? <span className="ml-2 text-xs font-normal text-muted">shown below</span> : null}
                          </td>
                          <td className="py-1.5 pr-4">
                            {c.stops.length ? (
                              <span className="text-[var(--crit)]">
                                No: {c.stops.map((p) => `${p.metric.name} stops in ${p.stopsIn}`).join(", ")}
                              </span>
                            ) : (
                              <span className="text-[var(--ok)]">Yes</span>
                            )}
                          </td>
                          <td className="num py-1.5">
                            {Object.keys(c.totals).length
                              ? Object.entries(c.totals)
                                  .map(([cur, amt]) => formatMoney(amt, cur))
                                  .join(" + ")
                              : c.stops.length
                                ? "$0, but it stops"
                                : "$0"}
                            {c.unpriced.length ? <span className="ml-2 text-xs text-muted">excludes {c.unpriced.join(", ")} (no price on file)</span> : null}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {projections.some((p) => p.total !== null) ? (
                <p className="num mb-4 text-sm">
                  {Object.entries(
                    projections.reduce<Record<string, number>>((acc, p) => {
                      if (p.total !== null && p.currency) acc[p.currency] = (acc[p.currency] ?? 0) + p.total;
                      return acc;
                    }, {}),
                  ).map(([cur, amt]) => (
                    <span key={cur} className="mr-4">
                      <span className="text-2xl font-semibold">{formatMoney(amt, cur)}</span> <span className="text-muted">estimated charges over {horizon} months{planParam ? ` on ${planParam}` : ""}</span>
                    </span>
                  ))}
                </p>
              ) : null}
              <div className="grid gap-6 lg:grid-cols-2">
                {projections.map((p) => (
                  <div key={p.metric.key}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-medium">
                        {p.metric.name} <span className="font-normal text-muted">· {PROVIDER_NAMES[p.metric.provider]}</span>
                      </h3>
                      <span className="num text-xs text-muted">
                        {p.total !== null && p.currency ? `${formatMoney(p.total, p.currency)} overage` : "No price on file"}
                      </span>
                    </div>
                    {p.points.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted">Not enough recent data to project this metric.</p>
                    ) : (
                      <UsageProjectionChart
                        points={p.points}
                        unit={p.metric.unit}
                        limit={p.limit}
                        currency={p.currency}
                        seriesLabel={p.metric.aggregation === "gauge" ? `${p.metric.name} at month end` : p.metric.name}
                        height={200}
                      />
                    )}
                    {p.skipped ? (
                      <p className="mt-1 text-xs text-muted">
                        {p.skipped} resource{p.skipped === 1 ? "" : "s"} left out: too little recent data.
                      </p>
                    ) : null}
                    {p.cycleBased ? (
                      <p className="mt-1 text-xs text-muted">
                        {p.cycleBased} resource{p.cycleBased === 1 ? "" : "s"} with under 3 days of history uses this cycle's average so far.
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-muted">Estimates only. They assume usage stays at the current daily rate and ignore plan changes.</p>
            </>
          )}
        </CardBody>
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Resource quotas" description="Limits that apply to individual resources of this application." />
          {shownSuggestions.length ? (
            <ul className="divide-y divide-border border-b border-border">
              {shownSuggestions.map((s) => (
                <li key={`${s.metricKey}-${s.resourceId}`} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Link href={`/usage?${new URLSearchParams({ metric: s.metricKey, scope: `r:${s.resourceId}` })}`} className="font-medium hover:underline">
                      {s.metricName} · {s.resourceName}
                    </Link>
                    <Badge tone="info" title={`${s.note} Not confirmed: no alerts fire until you confirm it.`}>
                      Suggested · {s.plan} plan
                    </Badge>
                  </div>
                  <div className="mt-1.5">
                    <UsageBar percent={s.percent} label={`${s.metricName} used of the suggested limit`} />
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="num text-xs text-muted">
                      {s.current === null ? "No data yet" : formatValue(s.current, s.unit)} of {formatValue(s.limit, s.unit)} ·{" "}
                      <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                        source
                      </a>
                    </p>
                    <ConfirmAllowance s={s} back={back} />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {shownQuotas.length === 0 ? (
            shownSuggestions.length ? null : (
              <EmptyState title="No resource-level limits">Set limits from the usage explorer or confirm plan allowances.</EmptyState>
            )
          ) : (
            <ul className="divide-y divide-border">
              {shownQuotas.map((q) => (
                <li key={q.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Link href={`/usage?${new URLSearchParams({ metric: q.metricKey, scope: `r:${q.resourceId}` })}`} className="font-medium hover:underline">
                      {q.metricName} · {q.scopeName}
                    </Link>
                    <SourceBadge kind={q.isDemo ? "demo" : q.source} />
                  </div>
                  <div className="mt-1.5">
                    <UsageBar percent={q.evaluation?.percent ?? null} projectedPercent={q.evaluation?.forecast?.status === "ok" ? q.evaluation.forecast.projectedPercent : null} label={`${q.metricName} used`} />
                  </div>
                  <p className="num mt-0.5 text-xs text-muted">
                    {formatValue(q.evaluation?.current, q.unit)} of {formatValue(q.limit, q.unit)}
                    {q.evaluation?.dataState === "stale" ? " · stale" : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Shared organization quotas" description="Billed at organization level and shared with other projects." />
          <CardBody className="space-y-3">
            <Notice tone="neutral">
              These allowances cover every project in the organization. Limit Gauge does not attribute shared usage or charges to this
              application.
            </Notice>
            {sharedQuotas.length === 0 ? <p className="text-sm text-muted">None configured.</p> : null}
            {sharedQuotas.map((q) => (
              <div key={q.id}>
                <Link href={`/usage?${new URLSearchParams({ metric: q.metricKey, scope: `a:${q.accountId}` })}`} className="text-sm font-medium hover:underline">
                  {q.metricName} · {q.scopeName}
                </Link>
                <div className="mt-1">
                  <UsageBar percent={q.evaluation?.percent ?? null} label={`${q.metricName} used`} />
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Resources" description="Provider resources that make up this application." />
        {resources.length === 0 ? (
          <EmptyState title="No resources yet">Add resources below.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Provider</Th>
                <Th>Organization</Th>
                <Th>Monitoring</Th>
                <Th>Last collected</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {resources.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <span className="font-medium">{r.name}</span>
                    <span className="block text-xs text-faint">{r.resource_type}</span>
                  </Td>
                  <Td className="text-xs">
                    {PROVIDER_NAMES[r.provider]}
                    <span className="block text-muted">{inv.connectionById.get(r.connection_id)?.label}</span>
                  </Td>
                  <Td className="text-xs text-muted">{inv.accountById.get(r.account_id ?? "")?.name ?? "—"}</Td>
                  <Td>{r.status !== "active" ? <Badge tone="warn">{r.status}</Badge> : r.is_monitored ? <Badge tone="accent">Monitored</Badge> : <Badge>Not monitored</Badge>}</Td>
                  <Td className="text-xs text-muted">
                    <TimeAgo iso={r.last_collected_at} />
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {r.dashboard_url ? (
                      <a href={r.dashboard_url} target="_blank" rel="noreferrer" className="mr-2 inline-flex items-center gap-1 text-xs text-accent hover:underline">
                        Dashboard <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ) : null}
                    <form action={removeResource} className="inline">
                      <input type="hidden" name="applicationId" value={app.id} />
                      <input type="hidden" name="resourceId" value={r.id} />
                      <SubmitButton variant="ghost" size="sm">
                        Remove
                      </SubmitButton>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add projects" description="A project belongs to one application; adding moves it here." />
          {suggested.length ? (
            <form action={addResources} className="flex flex-col gap-2 border-b border-border bg-surface-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <input type="hidden" name="applicationId" value={app.id} />
              {suggested.map((s) => (
                <input key={s.id} type="hidden" name="resourceId" value={s.id} />
              ))}
              <p className="min-w-0 text-sm">
                <span className="font-medium">Suggested for this app:</span>{" "}
                <span className="text-muted">
                  {suggested.map((s) => `${s.name} (${PROVIDER_NAMES[s.provider] ?? s.provider})`).join(", ")}
                </span>
              </p>
              <SubmitButton size="sm" pendingText="Adding…">
                Add all
              </SubmitButton>
            </form>
          ) : null}
          {candidates.length === 0 ? (
            <EmptyState title="No other projects">Connect a provider to discover more.</EmptyState>
          ) : (
            <form action={addResources}>
              <input type="hidden" name="applicationId" value={app.id} />
              <ProjectPicker providers={[...new Set(candidates.map((r) => r.provider))].map((provider) => ({
                id: provider,
                name: PROVIDER_NAMES[provider] ?? provider,
                projects: candidates.filter((r) => r.provider === provider).map((r) => ({
                  id: r.id,
                  name: r.name,
                  account: inv.accountById.get(r.account_id ?? "")?.name ?? null,
                  otherApp: inv.appByResource.get(r.id)?.name ?? null,
                })),
              }))} />
              <div className="border-t border-border px-4 py-3">
                <SubmitButton size="sm" pendingText="Adding…">
                  Add selected
                </SubmitButton>
              </div>
            </form>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Active warnings" />
            {appAlerts.length === 0 ? (
              <EmptyState title="No active warnings" />
            ) : (
              <ul className="divide-y divide-border">
                {appAlerts.slice(0, 8).map((a) => (
                  <li key={a.id} className="px-4 py-2.5">
                    <Link href={`/alerts/${a.id}`} className="flex items-center gap-2 text-sm hover:underline">
                      <SeverityBadge severity={a.severity} />
                      <span className="truncate">{a.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <form action={updateApplication} className="space-y-3">
                <input type="hidden" name="id" value={app.id} />
                <div>
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" name="name" defaultValue={app.name} maxLength={80} required />
                </div>
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Input id="description" name="description" defaultValue={app.description ?? ""} maxLength={500} />
                </div>
                <SubmitButton variant="secondary" pendingText="Saving…">
                  Save
                </SubmitButton>
              </form>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
