import { Boxes } from "lucide-react";
import Link from "next/link";
import Form from "next/form";
import { LimitGaugePanel } from "@/components/limit-gauge-panel";
import { MonitoringDialog } from "@/components/monitoring-dialog";
import { SubmitButton } from "@/components/form-controls";
import { TimeAgo } from "@/components/time";
import { Button, Card, EmptyState, Flash, Input, Label, LinkButton, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { loadApplicationViews, type ApplicationView } from "@/lib/data/application-views";
import { detectGroups } from "@/lib/data/detect";
import { loadGaugePanel } from "@/lib/data/gauges";
import { PROVIDER_NAMES } from "@/lib/providers/registry";
import { getSession } from "@/lib/session";
import { createApplication } from "./actions";
import { DetectedApplications } from "./detected-applications";
import { MetricSummary } from "./metric-summary";

export const metadata = { title: "My Applications" };

function Summary({ view }: { view: ApplicationView }) {
  return (
    <>
      <p className="text-xs text-muted">{view.providers.map((p) => PROVIDER_NAMES[p] ?? p).join(" · ") || "No providers connected"}</p>
      <p className="text-xs text-muted">
        <span className={view.monitoring === "Stale data" || view.monitoring === "Monitoring impaired" ? "text-warn" : undefined}>{view.monitoring}</span>
        {view.oldest ? <> · <TimeAgo iso={view.oldest.toISOString()} prefix="Oldest usage " /></> : null}
      </p>
      {view.activeWarnings.length > 0 ? (
        <Link className="text-xs font-medium text-warn hover:underline" href={`/applications/${view.app.id}?tab=alerts`}>
          {view.activeWarnings.length} active {view.activeWarnings.length === 1 ? "warning" : "warnings"}
        </Link>
      ) : <p className="text-xs text-muted">No active warnings</p>}
    </>
  );
}

const statuses = ["Monitoring", "Stale data", "Monitoring impaired", "Awaiting data", "Not monitored"];

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const sp = await searchParams;
  const { scope, workspace } = await getSession();
  const { inv, views, quotas, now } = await loadApplicationViews(scope, workspace.stale_after_hours);
  const gaugePanel = await loadGaugePanel(scope, inv, quotas, now);
  const value = (key: string) => typeof sp[key] === "string" ? sp[key] : "";
  const query = value("q").trim();
  const provider = value("provider");
  const status = value("status");
  const sort = value("sort") === "name" ? "name" : "risk";
  const table = value("view") === "table";
  const switchView = (view: string) => `/applications?${new URLSearchParams({ q: query, provider, status, sort, view })}`;
  const providers = [...new Set(views.flatMap((view) => view.providers))].sort();
  const detected = detectGroups(inv.resources.filter((r) => r.status === "active" && !inv.appByResource.has(r.id)));
  const results = views.filter((view) => (!provider || view.providers.some((p) => p === provider))
    && (!status || view.monitoring === status)
    && [view.app.name, view.app.description ?? "", ...view.resources.map((r) => r.name)]
      .some((label) => label.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => (sort === "risk" ? b.risk - a.risk : 0) || a.app.name.localeCompare(b.app.name));

  return (
    <>
      <PageHeader title="My Applications" actions={
        <MonitoringDialog title="New application" trigger="New application" primary>
          <form action={createApplication} className="space-y-4">
            <div><Label htmlFor="name">Name</Label><Input id="name" name="name" required maxLength={80} /></div>
            <div><Label htmlFor="description">Description (optional)</Label><Input id="description" name="description" maxLength={500} /></div>
            <SubmitButton pendingText="Creating…">Create application</SubmitButton>
          </form>
        </MonitoringDialog>
      } />
      <Flash ok={sp.ok} error={sp.error} />
      <LimitGaugePanel
        data={gaugePanel}
        className="mb-6"
        description="The limits closest to running out across every application, with how each has moved over the last 30 days."
      />
      <Form key={JSON.stringify([query, provider, status, sort, table])} className="mb-4 grid grid-cols-2 items-center gap-2 lg:grid-cols-[minmax(9rem,1fr)_minmax(7rem,auto)_minmax(8rem,auto)_minmax(7rem,auto)_auto]" action="/applications">
        <input type="hidden" name="view" value={table ? "table" : "grid"} />
        <Input aria-label="Search applications" placeholder="Search applications" name="q" defaultValue={query} className="col-span-2 lg:col-span-1" />
        <Select aria-label="Filter by provider" name="provider" defaultValue={provider}>
          <option value="">All providers</option>
          {providers.map((p) => <option key={p} value={p}>{PROVIDER_NAMES[p] ?? p}</option>)}
        </Select>
        <Select aria-label="Filter by monitoring status" name="status" defaultValue={status}>
          <option value="">All statuses</option>
          {statuses.map((status) => <option key={status}>{status}</option>)}
        </Select>
        <Select aria-label="Sort applications" name="sort" defaultValue={sort}>
          <option value="risk">Highest risk</option><option value="name">Name</option>
        </Select>
        <Button type="submit">Apply</Button>
      </Form>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted">{results.length} {results.length === 1 ? "application" : "applications"}</p>
        <nav aria-label="Application view" className="flex gap-1">
          <LinkButton size="sm" variant={table ? "ghost" : "secondary"} href={switchView("grid")} aria-current={!table ? "page" : undefined}>Grid</LinkButton>
          <LinkButton size="sm" variant={table ? "secondary" : "ghost"} href={switchView("table")} aria-current={table ? "page" : undefined}>Table</LinkButton>
        </nav>
      </div>
      {!results.length ? (
        <Card><EmptyState icon={<Boxes aria-hidden />} title={views.length ? "No matching applications" : "No applications yet"}
          action={!inv.connections.length ? <LinkButton href="/providers">Connect a provider</LinkButton> : undefined} /></Card>
      ) : table ? (
        <Card className="overflow-hidden">
          <Table>
            <thead><tr><Th>Application</Th><Th>Priority resource metric</Th></tr></thead>
            <tbody>
              {results.map((view) => {
                const row = view.metrics[0];
                return <tr key={view.app.id}>
                  <Td className="min-w-36"><Link href={`/applications/${view.app.id}`} className="font-semibold hover:underline">{view.app.name}</Link><Summary view={view} /></Td>
                  <Td className="min-w-36">
                    {row ? <><p className="mb-1 text-xs font-medium">{row.resource.name} · {row.metric.name}</p><MetricSummary row={row} /></> : "—"}
                  </Td>
                </tr>;
              })}
            </tbody>
          </Table>
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {results.map((view) => (
            <Card key={view.app.id} className="p-4">
              <h2 className="mb-1 font-semibold"><Link href={`/applications/${view.app.id}`} className="hover:underline">{view.app.name}</Link></h2>
              <Summary view={view} />
              {view.metrics.length ? <ul className="mt-2 divide-y divide-border border-t border-border">
                {view.metrics.slice(0, 3).map((row) => (
                  <li key={row.key} className="py-2">
                    <Link href={`/applications/${view.app.id}?${new URLSearchParams({ tab: "overview", resource: row.resource.id, metric: row.metric.key })}`}
                      className="block text-sm font-medium hover:underline">{row.resource.name} · {row.metric.name}</Link>
                    <MetricSummary row={row} />
                  </li>
                ))}
              </ul> : <p className="mt-2 text-sm text-muted">No resource metrics yet.</p>}
              {view.metrics.length > 3 ? <Link href={`/applications/${view.app.id}`} className="text-xs text-accent hover:underline">View all {view.metrics.length} metrics</Link> : null}
            </Card>
          ))}
        </div>
      )}
      <div className="mt-5"><DetectedApplications groups={detected} /></div>
    </>
  );
}
