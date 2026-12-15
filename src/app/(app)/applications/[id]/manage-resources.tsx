import { ExternalLink } from "lucide-react";
import { SubmitButton } from "@/components/form-controls";
import { MonitoringDialog } from "@/components/monitoring-dialog";
import { TimeAgo } from "@/components/time";
import { Badge, Card, CardBody, CardHeader, EmptyState, Input, Label, Table, Td, Th } from "@/components/ui";
import type { ApplicationView } from "@/lib/data/application-views";
import { suggestForApplication } from "@/lib/data/detect";
import type { Inventory } from "@/lib/data/views";
import { PROVIDER_NAMES } from "@/lib/providers/registry";
import { addResources, deleteApplication, removeResource, updateApplication } from "../actions";
import { ProjectPicker } from "./project-picker";

export function ManageResources({ view, inv }: { view: ApplicationView; inv: Inventory }) {
  const { app, resources, resourceIds } = view;
  const candidates = inv.resources.filter((r) => !resourceIds.has(r.id) && r.status === "active");
  const suggested = suggestForApplication(app.name, candidates.filter((r) => !inv.appByResource.has(r.id)));
  return (
    <MonitoringDialog title="Manage application" trigger="Manage resources">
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
      <form action={deleteApplication}>
        <input type="hidden" name="id" value={app.id} />
        <SubmitButton variant="danger" size="sm" confirm="Delete this application? Its resources stay connected and monitored.">
          Delete application
        </SubmitButton>
      </form>
    </MonitoringDialog>
  );
}
