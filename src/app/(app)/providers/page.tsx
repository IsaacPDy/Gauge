import { Term } from "@/components/term-info";
import { Cloud } from "lucide-react";
import Link from "next/link";
import { Card, EmptyState, Flash, LinkButton, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/form-controls";
import { isSyncing, loadInventory } from "@/lib/data/views";
import { demoEnabled, PROVIDER_CATALOG, PROVIDER_CATEGORIES, DEMO_CATALOG_ENTRY } from "@/lib/providers/registry";
import { providerLinks } from "@/lib/providers/presentation";
import { getSession } from "@/lib/session";
import { connectDemo } from "./actions";
import { ProviderCard } from "./provider-card";
import { ProviderComparison } from "./comparison";

export const metadata = { title: "Providers" };


export default async function ProvidersPage({ searchParams }: PageProps<"/providers">) {
  const sp = await searchParams;
  const tab = sp.tab === "compare" ? "compare" : "providers";
  const { scope } = await getSession();
  const inv = await loadInventory(scope);
  const linkInv = { ...inv, connections: inv.connections.map((c) => ({ ...c, syncing: isSyncing(c) })) };
  const linksFor = (id: string) => providerLinks(id, linkInv);
  const linkedApps = new Set(inv.resources.flatMap((r) => inv.appByResource.get(r.id)?.id ?? [])).size;
  const showDemo = demoEnabled() || inv.connections.some((c) => c.provider === "demo");

  return (
    <>
      <PageHeader
        title="Providers"
        description="Connect cloud accounts with read-only access. Limit Gauge discovers what you can see and collects usage on a schedule."
        actions={<LinkButton href="/providers/resources">All resources</LinkButton>}
      />
      <Flash ok={sp.ok} error={sp.error} />

      <nav aria-label="Provider views" className="mb-4 flex gap-1 border-b border-border">
        {[{ id: "providers", label: "Gallery" }, { id: "compare", label: "Comparison" }].map((view) => (
          <Link key={view.id} href={`/providers?tab=${view.id}`} aria-current={tab === view.id ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === view.id ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"}`}>
            {view.label}
          </Link>
        ))}
      </nav>
      {tab === "compare" ? <ProviderComparison connections={inv.connections.map(({ provider, status }) => ({ provider, status }))} /> : (
        <>
          <p className="mb-5 text-xs text-muted">
            {inv.connections.length} connection{inv.connections.length === 1 ? "" : "s"} · {linkedApps} linked application{linkedApps === 1 ? "" : "s"}.
            {" "}Each saved account / access key counts as one connection; applications are listed under every provider they use.
          </p>
          {inv.connections.length === 0 ? (
            <Card className="mb-6">
              <EmptyState icon={<Cloud className="size-8" />} title="No providers connected yet">
                Pick a provider below to discover your organizations and projects.
              </EmptyState>
            </Card>
          ) : null}

          {PROVIDER_CATEGORIES.map((category) => (
            <section key={category.id} className="mb-8" aria-labelledby={`category-${category.id}`}>
              <h3 id={`category-${category.id}`} className="mb-3 text-xs font-medium uppercase tracking-wide text-muted">
                <Term>{category.name}</Term>
              </h3>
              <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {PROVIDER_CATALOG.filter((p) => p.category === category.id).map((p) => (
                  <ProviderCard key={p.id} provider={p} connections={inv.connections} links={linksFor(p.id)} />
                ))}
              </div>
            </section>
          ))}
          {showDemo ? (
            <section className="mb-8" aria-labelledby="category-development">
              <h3 id="category-development" className="mb-3 text-xs font-medium uppercase tracking-wide text-muted">
                Development
              </h3>
              <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <ProviderCard
                  provider={DEMO_CATALOG_ENTRY}
                  connections={inv.connections}
                  links={linksFor("demo")}
                  connectAction={demoEnabled() ? (
                    <form action={connectDemo}>
                      <SubmitButton size="sm" variant="secondary" pendingText="Connecting…">Add demo connection</SubmitButton>
                    </form>
                  ) : null}
                />
              </div>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
