"use client";

import { Term } from "@/components/term-info";
import { useState } from "react";
import { Badge, Card, CardHeader, inputClass } from "@/components/ui";
import { PROVIDER_PLANS } from "@/lib/providers/plans";
import { providerConnectionSummary } from "@/lib/providers/presentation";
import { PROVIDER_CATALOG, PROVIDER_CATEGORIES } from "@/lib/providers/catalog";
import { PlanAllowances } from "./plan-details";

type Connection = { provider: string; status: string };

export function ProviderComparison({ connections }: { connections: readonly Connection[] }) {
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<Record<string, string>>({});
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Compare published plans by service category. Choose a tier for each provider to see its price and key limits.
          These are reference plans, not your account&apos;s current subscription. All prices are USD before tax.
        </p>
        <label className="text-xs font-medium">
          Provider category
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputClass} mt-1 block`}>
            <option value="all">All categories</option>
            {PROVIDER_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      {PROVIDER_CATEGORIES.filter((c) => category === "all" || category === c.id).map((c) => {
        const providers = PROVIDER_CATALOG.filter((p) => p.category === c.id);
        const columns = providers.map((provider) => {
          const profile = PROVIDER_PLANS[provider.id];
          const plan = profile.plans.find((p) => p.id === selected[provider.id]) ?? profile.plans[0];
          return { provider, profile, plan, status: providerConnectionSummary(provider.id, provider.available, connections) };
        });
        return (
          <Card key={c.id}>
            <CardHeader title={c.name} description="Published allowances have different scopes and reset periods; check the notes before comparing." />
            <div className="overflow-x-auto" role="region" aria-label={`${c.name} comparison`} tabIndex={0}>
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">{c.name}: provider plan comparison</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="min-w-36 p-4 text-xs text-muted">Compare</th>
                    {columns.map(({ provider, status }) => (
                      <th key={provider.id} scope="col" className="min-w-60 p-4 align-top font-medium">
                        <p className="mb-2">{provider.name}</p>
                        <Badge tone={status.tone}>{status.label}</Badge>
                        {status.needsAttention > 0 ? <p className="mt-1 text-xs text-warn">{status.needsAttention} need{status.needsAttention === 1 ? "s" : ""} attention</p> : null}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border">
                    <th scope="row" className="p-4 align-top text-xs font-medium text-muted"><Term>Plan / tier</Term></th>
                    {columns.map(({ provider, profile, plan }) => (
                      <td key={provider.id} className="p-4 align-top">
                        <select aria-label={`Plan for ${provider.name}`} value={plan.id} className={`${inputClass} w-full`}
                          onChange={(e) => setSelected((prev) => ({ ...prev, [provider.id]: e.target.value }))}>
                          {profile.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="p-4 align-top text-xs font-medium text-muted">Price (USD)</th>
                    {columns.map(({ provider, plan }) => <td key={provider.id} className="p-4 align-top font-semibold text-accent">{plan.price}</td>)}
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="p-4 align-top text-xs font-medium text-muted"><Term>{"Included usage & limits"}</Term></th>
                    {columns.map(({ provider, plan }) => <td key={provider.id} className="p-4 align-top"><PlanAllowances plan={plan} /></td>)}
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="p-4 align-top text-xs font-medium text-muted"><Term>Beyond allowances</Term></th>
                    {columns.map(({ provider, plan }) => <td key={provider.id} className="p-4 align-top text-xs text-muted">{plan.beyond}</td>)}
                  </tr>
                  <tr>
                    <th scope="row" className="p-4 align-top text-xs font-medium text-muted"><Term>{"Scope & source"}</Term></th>
                    {columns.map(({ provider, profile }) => (
                      <td key={provider.id} className="p-4 align-top text-xs text-muted">
                        <p className="mb-2 font-medium text-text">{profile.scope}</p>
                        <p>{profile.note}</p>
                        <p className="mt-2">Checked <time dateTime={profile.checkedAt}>{profile.checkedAt}</time></p>
                        <a className="mt-1 inline-block text-accent hover:underline" href={profile.source} target="_blank" rel="noreferrer">Official pricing ↗</a>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
