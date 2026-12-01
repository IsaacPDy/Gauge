import type { MetricDefinition, PricingRule, ProviderId } from "../types";
import { awsAdapter } from "./aws/adapter";
import { azureAdapter } from "./azure/adapter";
import { digitaloceanAdapter } from "./digitalocean/adapter";
import { firebaseAdapter, gcpAdapter } from "./google/adapter";
import { railwayAdapter } from "./railway/adapter";
import { sendgridAdapter } from "./sendgrid/adapter";
import { twilioAdapter } from "./twilio/adapter";
import { demoAdapter } from "./demo/adapter";
import { cloudflareAdapter } from "./cloudflare/adapter";
import { neonAdapter } from "./neon/adapter";
import { supabaseAdapter } from "./supabase/adapter";
import { vercelAdapter } from "./vercel/adapter";
import type { ProviderAdapter } from "./types";

export function demoEnabled(): boolean {
  return process.env.ENABLE_DEMO_PROVIDER === "true";
}

const ADAPTERS: Partial<Record<ProviderId, ProviderAdapter>> = {
  supabase: supabaseAdapter,
  neon: neonAdapter,
  cloudflare: cloudflareAdapter,
  vercel: vercelAdapter,
  aws: awsAdapter,
  azure: azureAdapter,
  digitalocean: digitaloceanAdapter,
  firebase: firebaseAdapter,
  gcp: gcpAdapter,
  railway: railwayAdapter,
  sendgrid: sendgridAdapter,
  twilio: twilioAdapter,
  demo: demoAdapter,
};

export function getAdapter(id: string): ProviderAdapter | null {
  return ADAPTERS[id as ProviderId] ?? null;
}

export { catalogEntry, DEMO_CATALOG_ENTRY, PROVIDER_CATALOG, PROVIDER_CATEGORIES, PROVIDER_NAMES } from "./catalog";
export type { CatalogEntry, ProviderCategory } from "./catalog";
import { PROVIDER_CATALOG } from "./catalog";

/**
 * The adapter for a provider the user may connect with a pasted token: it must be
 * available in the catalog and accept token auth. Null otherwise (including demo).
 */
export function tokenProvider(id: string): ProviderAdapter | null {
  const adapter = getAdapter(id);
  const listed = PROVIDER_CATALOG.find((p) => p.id === id);
  if (!adapter || !listed?.available || !adapter.authMethods.includes("token")) return null;
  return adapter;
}

const allAdapters = () => Object.values(ADAPTERS) as ProviderAdapter[];

export function allMetricDefinitions(): MetricDefinition[] {
  return allAdapters().flatMap((a) => a.metrics);
}

export function allPricingRules(): PricingRule[] {
  return allAdapters().flatMap((a) => a.pricingRules);
}

const metricIndex = new Map(allMetricDefinitions().map((m) => [m.key, m]));
export function getMetric(key: string): MetricDefinition | undefined {
  return metricIndex.get(key);
}

const pricingIndex = new Map(allPricingRules().map((r) => [r.id, r]));
export function getPricingRule(id: string | null | undefined): PricingRule | null {
  return id ? (pricingIndex.get(id) ?? null) : null;
}

/** Latest pricing rule for a metric and plan, if one is known. */
export function findPricingRule(metricKey: string, plan: string | null | undefined): PricingRule | null {
  if (!plan) return null;
  const matches = allPricingRules().filter((r) => r.metricKey === metricKey && r.plan === plan);
  return matches.sort((a, b) => b.version.localeCompare(a.version))[0] ?? null;
}

export function recommendationFor(metricKey: string): string {
  const provider = metricKey.split(".")[0];
  return (
    getAdapter(provider)?.recommendations[metricKey] ??
    "Open the provider dashboard to inspect what is driving usage, then adjust the application or the plan."
  );
}
