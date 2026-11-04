// Provider display metadata shared by server and client views.
export const PROVIDER_CATEGORIES = [
  { id: "database", name: "Databases & backend" },
  { id: "hosting", name: "Hosting & compute" },
  { id: "cloud", name: "Cloud platforms" },
  { id: "messaging", name: "Email & SMS" },
] as const;

export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number]["id"];

export interface CatalogEntry {
  /**
   * Planned integrations are not stored anywhere, so their ids are plain strings. An id
   * joins ProviderId (and the connections.provider check constraint) once its adapter exists.
   */
  id: string;
  name: string;
  category: ProviderCategory;
  available: boolean;
  description: string;
}

/**
 * Catalog shown on the Providers page, including integrations that are not built yet.
 * Within a category, entries are listed in planned build order.
 */
export const PROVIDER_CATALOG: CatalogEntry[] = [
  {
    id: "supabase",
    name: "Supabase",
    category: "database",
    available: true,
    description: "Organizations, projects, database & storage size, MAU estimate, API requests.",
  },
  {
    id: "neon",
    name: "Neon",
    category: "database",
    available: true,
    description: "Compute hours, storage, data written and branches per project.",
  },
  {
    id: "firebase",
    name: "Firebase",
    category: "database",
    available: false,
    description: "Firestore reads, writes and storage, Auth MAU and Cloud Functions invocations.",
  },
  {
    id: "vercel",
    name: "Vercel",
    category: "hosting",
    available: true,
    description: "Function invocations, edge requests, data transfer, build minutes and billing charges.",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    category: "hosting",
    available: true,
    description: "Workers requests and CPU time, R2 storage and operations, D1 rows, KV operations.",
  },
  {
    id: "railway",
    name: "Railway",
    category: "hosting",
    available: false,
    description: "CPU, memory, network and disk usage per project, plus the estimated bill.",
  },
  {
    id: "digitalocean",
    name: "DigitalOcean",
    category: "hosting",
    available: false,
    description: "Account balance, billing history, Droplet and App Platform usage.",
  },
  { id: "aws", name: "AWS", category: "cloud", available: false, description: "Cost Explorer spend, budgets and Limit Gauge metrics." },
  {
    id: "gcp",
    name: "Google Cloud",
    category: "cloud",
    available: false,
    description: "Cloud Billing budgets and Cloud Monitoring metrics.",
  },
  { id: "azure", name: "Azure", category: "cloud", available: false, description: "Cost Management spend and budgets." },
  {
    id: "twilio",
    name: "Twilio",
    category: "messaging",
    available: false,
    description: "SMS and voice usage and spend by category.",
  },
  {
    id: "sendgrid",
    name: "SendGrid",
    category: "messaging",
    available: false,
    description: "Emails sent and delivered against the plan's monthly limit.",
  },
];

/** Development-only provider with generated data; shown when the demo provider is enabled. */
export const DEMO_CATALOG_ENTRY: CatalogEntry = {
  id: "demo",
  name: "Demo Cloud",
  category: "database",
  available: true,
  description: "Generated sample organizations and projects with 35 days of history, so you can explore forecasts and alerts without credentials. Always labelled as demo data.",
};

/** Catalog entry for a provider id, including the demo provider. */
export function catalogEntry(id: string): CatalogEntry | undefined {
  return id === "demo" ? DEMO_CATALOG_ENTRY : PROVIDER_CATALOG.find((p) => p.id === id);
}

export const PROVIDER_NAMES: Record<string, string> = {
  ...Object.fromEntries(PROVIDER_CATALOG.map((p) => [p.id, p.name])),
  demo: "Demo Cloud",
};

