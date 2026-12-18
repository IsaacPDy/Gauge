import { Check } from "lucide-react";
import { PROVIDER_PLANS, type ProviderPlan } from "@/lib/providers/plans";

export function PlanAllowances({ plan }: { plan: ProviderPlan }) {
  return (
    <dl className="space-y-3 text-sm">
      {plan.limits.map(([label, value, extra]) => (
        <div key={label} className="relative pl-6">
          <Check aria-hidden className="absolute left-0 top-1 size-3.5 text-accent" />
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-medium leading-snug">{value}{extra && <span className="mt-0.5 block text-xs font-normal text-muted">{extra}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A provider's published plans. Collapsed by default (gallery tiles); `expanded` shows the
 * plans straight away as boxes side by side (connection page).
 */
export function ProviderPlanDetails({ provider, expanded = false }: { provider: string; expanded?: boolean }) {
  const profile = PROVIDER_PLANS[provider];
  if (!profile) return null;
  const body = (
    <div className={expanded ? "space-y-3" : "mt-3 space-y-3"}>
      <p className="text-sm leading-relaxed text-muted"><strong className="text-text">{profile.scope}.</strong> {profile.note}</p>
      <div className={expanded ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]" : "space-y-3"}>
        {profile.plans.map((plan) => (
          <section key={plan.id} className="flex min-w-0 flex-col rounded-xl border border-border bg-surface-2">
            <header className="border-b border-border p-5">
              <h4 className="font-semibold">{plan.name}</h4>
              <p className="mt-3 text-2xl font-semibold leading-tight tracking-tight">{plan.price}</p>
            </header>
            <div className="flex-1 p-5">
              <h5 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">{plan.id === "usage" && provider === "twilio" ? "Usage rates" : "Included usage & limits"}</h5>
              <PlanAllowances plan={plan} />
            </div>
            <div className="rounded-b-xl border-t border-border bg-surface p-5">
              <h5 className="mb-1 text-sm font-semibold">Extra costs &amp; limits</h5>
              <p className="text-sm leading-relaxed text-muted">{plan.beyond}</p>
            </div>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted">USD before tax. Checked <time dateTime={profile.checkedAt}>{profile.checkedAt}</time>. Pricing may change.</p>
      <a href={profile.source} target="_blank" rel="noreferrer" className="text-xs font-medium text-accent hover:underline">Official pricing ↗</a>
    </div>
  );
  if (expanded) return body;
  return (
    <details className="mt-4 border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium text-accent focus-visible:outline-2 focus-visible:outline-accent">
        Plans, tiers &amp; limits
      </summary>
      {body}
    </details>
  );
}
