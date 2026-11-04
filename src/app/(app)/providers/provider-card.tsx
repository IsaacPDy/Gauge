import { ChevronRight, PlugZap } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ConnectionStatusBadge } from "@/components/status";
import { TimeAgo } from "@/components/time";
import { Badge, Card, LinkButton } from "@/components/ui";
import type { CatalogEntry } from "@/lib/providers/catalog";
import { connectionTitle, providerConnectionSummary, type LinkConnection, type ProviderLinks } from "@/lib/providers/presentation";

type GalleryConnection = LinkConnection & { syncing?: boolean };

const EMPTY_LINKS: ProviderLinks = { connections: [], applications: [], unassigned: [] };

/** Saved connections of one provider, each titled by the account it discovered. */
export function ConnectionList<C extends GalleryConnection>({ connections }: { connections: ProviderLinks<C>["connections"] }) {
  return (
    <ul className="space-y-1">
      {connections.map(({ connection: c, accounts, resources, monitored }) => (
        <li key={c.id}>
          <Link href={`/providers/${c.id}`} className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text">{connectionTitle(accounts, c.label)}</span>
              <span className="block text-xs text-muted">
                {monitored} of {resources} monitored · synced <TimeAgo iso={c.last_success_at} />
              </span>
            </span>
            <ConnectionStatusBadge status={c.status} syncing={c.syncing} />
            <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One tile in the provider gallery: status and saved connections. The name opens the provider page. */
export function ProviderCard<C extends GalleryConnection>({ provider, connections, links = EMPTY_LINKS as ProviderLinks<C>, connectAction }: {
  provider: CatalogEntry;
  connections: readonly { provider: string; status: string }[];
  links?: ProviderLinks<C>;
  /** Replaces the default connect link (used by the demo provider). */
  connectAction?: ReactNode;
}) {
  const status = providerConnectionSummary(provider.id, provider.available, connections);
  const hasLinks = links.connections.length > 0;
  return (
    <Card className={`flex w-full flex-col self-start p-4 ${provider.available || hasLinks ? "" : "opacity-80"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">
          <Link href={`/providers/${provider.id}`} className="group inline-flex items-center gap-1 hover:text-accent">
            {provider.name}
            <ChevronRight className="size-4 text-faint group-hover:text-accent" aria-hidden />
          </Link>
        </h4>
        {/* Connected providers show status per connection below, not on the provider. */}
        {status.count ? null : <Badge tone={status.tone} className="whitespace-normal!">{status.label}</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">{provider.description}</p>
      {status.needsAttention > 0 ? (
        <p className="mt-2 text-xs text-warn">{status.needsAttention} connection{status.needsAttention === 1 ? " needs" : "s need"} attention.</p>
      ) : null}

      {hasLinks ? (
        <section className="mt-4 border-t border-border pt-3">
          <h5 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
            <PlugZap className="size-3.5" aria-hidden />
            Connections
            <span className="ml-auto font-normal normal-case tracking-normal text-faint">{links.connections.length}</span>
          </h5>
          <ConnectionList connections={links.connections} />
        </section>
      ) : null}

      <div className="mt-4">
        {connectAction !== undefined ? connectAction : (provider.available ? (
          <LinkButton href={`/providers/connect/${provider.id}`} variant={hasLinks ? "secondary" : "primary"} size="sm">
            {status.count ? "Add another account / access key" : `Connect ${provider.name}`}
          </LinkButton>
        ) : <span className="text-xs text-faint">Connection integration coming soon</span>)}
      </div>
    </Card>
  );
}
