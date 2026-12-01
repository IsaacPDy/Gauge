import type { MetricDefinition, ProviderId } from "../types";
import { dayObservation, emptyResult, recordOk, toNumber } from "./collect";
import { requestJson, type RequestOptions } from "./http";
import {
  type AdapterContext, type Capabilities, type CollectResult, type DiscoveredAccount, type Discovery,
  type ProviderAdapter, ProviderError, type ScopeRef,
} from "./types";

export function token(ctx: AdapterContext): string {
  if (ctx.credentials.kind !== "token") throw new ProviderError("auth_invalid", "API credentials are required");
  return ctx.credentials.token;
}

export function credentialField(ctx: AdapterContext, name: string, format?: RegExp): string {
  const value = ctx.credentials.kind === "token" ? ctx.credentials.fields?.[name] : undefined;
  if (!value || (format && !format.test(value))) throw new ProviderError("auth_invalid", "Check the connection credential fields");
  return value;
}

export function request<T>(ctx: AdapterContext, url: string | URL, options: RequestOptions = {}): Promise<T> {
  return requestJson<T>(String(url), { ...options, fetch: ctx.fetch, redirect: "error", cache: "no-store", sanitizeError: true });
}

export function authorize(value: string): HeadersInit {
  return { authorization: `Bearer ${value}` };
}

export function jsonBody(value: unknown, headers?: HeadersInit): RequestInit {
  const result = new Headers(headers);
  result.set("content-type", "application/json");
  return { method: "POST", headers: result, body: JSON.stringify(value) };
}

export async function accessToken(ctx: AdapterContext, url: string, body: URLSearchParams): Promise<string> {
  try {
    const response = await request<{ access_token?: string }>(ctx, url, { method: "POST", body });
    if (response?.access_token) return response.access_token;
  } catch (error) {
    if (error instanceof ProviderError && error.options.status === 400) {
      throw new ProviderError("auth_invalid", "Provider rejected the application credentials");
    }
    throw error;
  }
  throw new ProviderError("invalid_response", "Provider did not return an access token");
}

export function scopedDiscovery(
  externalId: string, name: string, resourceType: string, dashboardUrl: string,
  accountType: DiscoveredAccount["accountType"] = "account", billingCurrency: string | null = null,
): Discovery {
  return {
    accounts: [{ externalId, name, accountType, plan: null, billingCurrency, dashboardUrl }],
    resources: [{
      externalId, accountExternalId: externalId, name, resourceType, region: null, plan: null,
      providerStatus: null, status: "active", dashboardUrl,
    }],
  };
}

export function metric(
  provider: ProviderId, key: string, name: string, description: string,
  settings: Partial<Pick<MetricDefinition, "unit" | "aggregation" | "scopeLevel" | "derivation">> = {},
): MetricDefinition {
  return {
    provider, key: `${provider}.${key}`, name, description, unit: "count", aggregation: "incremental",
    scopeLevel: "resource", derivation: "reported", supported: true, ...settings,
  };
}

export function addReading(
  result: CollectResult, metricKey: string, scope: ScopeRef, day: Date, rawValue: unknown, now: Date,
) {
  const value = toNumber(rawValue);
  if (value === null || value < 0 || !Number.isFinite(day.getTime())) return;
  result.observations.push(dayObservation(metricKey, scope, day, value, now));
}

export function markReadings(result: CollectResult, keys: string[], scope: ScopeRef, previousCount: number) {
  const seen = new Set(result.observations.slice(previousCount).map((entry) => entry.metricKey));
  for (const key of keys) {
    if (seen.has(key)) recordOk(result, [key], [scope]);
    else result.outcomes.push({ metricKey: key, scope, status: "unavailable", detail: "The provider returned no readings for this scope and period." });
  }
}

const unsupported = { level: "unsupported" } as const;
export const supported = { level: "supported" } as const;
export const partial = (note: string) => ({ level: "partial", note }) as const;

export function connector(adapter: Omit<ProviderAdapter, "authMethods" | "capabilities" | "pricingRules" | "planAllowances" | "recommendations"> & {
  capabilities: Partial<Capabilities>;
}): ProviderAdapter {
  return {
    authMethods: ["token"],
    pricingRules: [],
    planAllowances: [],
    recommendations: {},
    ...adapter,
    tokenConnect: adapter.tokenConnect && { ...adapter.tokenConnect, singleAccount: true },
    async collect(ctx, target) {
      const identity = ctx.credentials.kind === "token" ? ctx.credentials.identity : undefined;
      if (!identity) return adapter.collect(ctx, target);
      const accounts = target.accounts.filter((account) => account.externalId === identity);
      const resources = target.resources.filter((resource) => resource.accountExternalId === identity);
      return accounts.length && resources.length ? adapter.collect(ctx, { ...target, accounts, resources }) : emptyResult();
    },
    capabilities: {
      accountDiscovery: supported, resourceDiscovery: unsupported, usageMetrics: unsupported,
      quotaRetrieval: unsupported, actualCost: unsupported, forecastingInputs: unsupported,
      billingCycleMetadata: unsupported, accountControls: unsupported,
      ...adapter.capabilities,
    },
  };
}

export function invalidResponse(message: string): never {
  throw new ProviderError("invalid_response", message);
}
