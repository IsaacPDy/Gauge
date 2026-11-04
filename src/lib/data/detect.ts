/**
 * Detects which unassigned provider projects look like one product, from their names alone.
 * Pure and deterministic: no database or network access.
 */
export interface DetectInput {
  id: string;
  name: string;
  provider: string;
}

export interface DetectedGroup {
  /** Shared base, title-cased: "Camper Hub". The user can edit it before creating. */
  suggestedName: string;
  /** Normalized shared base: "camper hub". */
  key: string;
  members: DetectInput[];
}

/** Words that describe a role or environment rather than the product. */
const GENERIC = new Set([
  "db", "database", "api", "web", "app", "site", "www", "backend", "frontend", "server", "client",
  "prod", "production", "staging", "stage", "dev", "development", "test", "preview", "main",
]);

/** The product words of a project name, lowercase and space-joined; "" when none are left. */
export function baseOf(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token && !GENERIC.has(token))
    .join(" ");
}

// Plain comparison, not localeCompare: the codebase orders in code on purpose (see ./sort).
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byProviderThenName = (a: DetectInput, b: DetectInput) => byText(a.provider, b.provider) || byText(a.name, b.name);
const titleCase = (key: string) => key.split(" ").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

/** Groups of 2+ projects from 2+ providers that share a base name, largest first. */
export function detectGroups(unassigned: DetectInput[]): DetectedGroup[] {
  const byBase = new Map<string, DetectInput[]>();
  for (const project of unassigned) {
    const key = baseOf(project.name);
    if (!key) continue;
    byBase.set(key, [...(byBase.get(key) ?? []), project]);
  }
  const groups: DetectedGroup[] = [];
  for (const [key, members] of byBase) {
    if (members.length < 2 || new Set(members.map((m) => m.provider)).size < 2) continue;
    groups.push({ key, suggestedName: titleCase(key), members: [...members].sort(byProviderThenName) });
  }
  return groups.sort((a, b) => b.members.length - a.members.length || byText(a.key, b.key));
}

/** Unassigned projects whose base equals the application's own base name. */
export function suggestForApplication(appName: string, unassigned: DetectInput[]): DetectInput[] {
  const key = baseOf(appName);
  if (!key) return [];
  return unassigned.filter((project) => baseOf(project.name) === key).sort(byProviderThenName);
}
