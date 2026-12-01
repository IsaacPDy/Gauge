import { Term } from "@/components/term-info";
import { PROVIDER_PLANS, type ProviderPlan } from "@/lib/providers/plans";

export function PlanAllowances({ plan }: { plan: ProviderPlan }) {
  return (
    <dl className="space-y-1.5 text-xs">
      {plan.limits.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted"><Term>{label}</Term></dt>
          <dd className="font-medium text-text">{value}</dd>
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
      <p className="text-xs text-muted">{profile.scope} · Published reference plans</p>
      <p className="text-xs text-muted">{profile.note}</p>
      <div className={expanded ? "grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
        {profile.plans.map((plan) => (
          <section key={plan.id} className="rounded-md border border-border bg-surface-2 p-3">
            <h4 className="text-sm font-semibold">{plan.name}</h4>
            <p className="mt-1 text-sm font-medium text-accent">{plan.price}</p>
            <p className="mt-3 mb-2 text-xs font-semibold"><Term>{"Included usage & limits"}</Term></p>
            <PlanAllowances plan={plan} />
            <p className="mt-3 text-xs text-muted"><span className="font-medium text-text"><Term>Beyond allowances</Term>: </span>{plan.beyond}</p>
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
