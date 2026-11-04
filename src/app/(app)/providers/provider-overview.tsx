import { PlugZap } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { isSyncing, type Inventory } from "@/lib/data/views";
import type { CatalogEntry } from "@/lib/providers/catalog";
import { providerConnectionSummary, providerLinks } from "@/lib/providers/presentation";
import { ProviderPlanDetails } from "./plan-details";
import { ConnectionList } from "./provider-card";

/** A provider's own page: every saved connection, then its plans, tiers and limits. */
export function ProviderOverview({ provider, inv }: { provider: CatalogEntry; inv: Pick<Inventory, "connections" | "resources" | "appByResource" | "accounts"> }) {
  const links = providerLinks(provider.id, { ...inv, connections: inv.connections.map((c) => ({ ...c, syncing: isSyncing(c) })) });
  const status = providerConnectionSummary(provider.id, provider.available, inv.connections);
  const connectLabel = status.count ? "Add another account / access key" : `Connect ${provider.name}`;
  return (
    <>
      <PageHeader
        title={provider.name}
        description={provider.description}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {status.count ? null : <Badge tone={status.tone}>{status.label}</Badge>}
            <LinkButton href="/providers" variant="secondary" size="sm">All providers</LinkButton>
          </div>
        }
      />
      <Card className="mb-6">
        <CardHeader
          title="Connections"
          description={`${links.connections.length} saved account${links.connections.length === 1 ? "" : "s"} / access key${links.connections.length === 1 ? "" : "s"}`}
          actions={provider.available && provider.id !== "demo" ? <LinkButton href={`/providers/connect/${provider.id}`} variant="primary" size="sm">{connectLabel}</LinkButton> : null}
        />
        {links.connections.length === 0 ? (
          <EmptyState icon={<PlugZap className="size-8" />} title={`No ${provider.name} connections`}>
            {provider.available ? `Connect ${provider.name} to discover your accounts and projects.` : "This integration is coming soon."}
          </EmptyState>
        ) : (
          <CardBody>
            <ConnectionList connections={links.connections} />
          </CardBody>
        )}
      </Card>
      {provider.id !== "demo" ? (
        <Card>
          <CardHeader
            title={`${provider.name} plans`}
            description="Plans, tiers & limits"
            actions={<LinkButton href="/providers?tab=compare" variant="secondary" size="sm">Compare providers</LinkButton>}
          />
          <CardBody>
            <ProviderPlanDetails provider={provider.id} expanded />
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}
