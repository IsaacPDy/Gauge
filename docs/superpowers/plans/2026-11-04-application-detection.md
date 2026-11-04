# Application Detection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Detect unassigned connected projects that look like one product, recommend them as an application on `/applications`, and suggest matching projects on each application page.

**Architecture:** A pure, unit-tested module (`src/lib/data/detect.ts`) normalizes project names and groups them across providers. Two server-rendered UI additions consume it. One new server action creates the application and attaches the projects, reusing the existing repo functions. No schema change.

**Tech Stack:** Next.js 16 (App Router, server actions), React 19, Drizzle, Zod 4, Vitest, Tailwind.

**Spec:** `docs/superpowers/specs/2026-11-04-application-detection-design.md`

> **Read first.** `AGENTS.md` says this Next.js version has breaking changes. Before Task 3 or 4, skim the relevant guide in `node_modules/next/dist/docs/` (server actions and forms). The code below follows the patterns already in `src/app/(app)/applications/`, so copy those rather than your memory of older Next.js.

---

## File structure

| File | Responsibility |
|---|---|
| `src/lib/data/detect.ts` (create) | Pure name normalization, grouping, per-application matching |
| `tests/detect.test.ts` (create) | Unit tests for the module above |
| `src/app/(app)/applications/actions.ts` (modify) | New `createDetectedApplication` action |
| `src/app/(app)/applications/detected-applications.tsx` (create) | Server component: the "Detected" cards |
| `src/app/(app)/applications/page.tsx` (modify) | Compute unassigned resources, render the cards |
| `src/app/(app)/applications/[id]/page.tsx` (modify) | "Suggested for this app" strip |
| `README.md` (modify) | One short paragraph |

---

### Task 1: Detection module (TDD)

**Files:**
- Create: `src/lib/data/detect.ts`
- Test: `tests/detect.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `tests/detect.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { baseOf, detectGroups, suggestForApplication, type DetectInput } from "@/lib/data/detect";

const p = (id: string, name: string, provider: string): DetectInput => ({ id, name, provider });

describe("baseOf", () => {
  it("drops generic words in any position", () => {
    expect(baseOf("recipe-app-db")).toBe("recipe");
    expect(baseOf("prod-recipe")).toBe("recipe");
    expect(baseOf("Recipe Web Staging")).toBe("recipe");
  });
  it("ignores case, separators and camelCase", () => {
    expect(baseOf("RecipeApp")).toBe("recipe");
    expect(baseOf("recipe_app")).toBe("recipe");
    expect(baseOf("recipe.app")).toBe("recipe");
  });
  it("keeps the meaningful words of a multi-word name", () => {
    expect(baseOf("camper-hub-api")).toBe("camper hub");
  });
  it("is empty when every word is generic", () => {
    expect(baseOf("api-prod")).toBe("");
  });
});

describe("detectGroups", () => {
  it("groups projects of different providers that share a base", () => {
    const groups = detectGroups([
      p("1", "recipe-app", "vercel"),
      p("2", "recipe-app-db", "supabase"),
      p("3", "recipe-prod", "neon"),
      p("4", "unrelated", "vercel"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("recipe");
    expect(groups[0].suggestedName).toBe("Recipe");
    expect(groups[0].members.map((m) => m.id)).toEqual(["3", "2", "1"]); // by provider: neon, supabase, vercel
  });

  it("title-cases every word of the suggested name", () => {
    const [g] = detectGroups([p("1", "camper-hub", "vercel"), p("2", "camper-hub-db", "neon")]);
    expect(g.suggestedName).toBe("Camper Hub");
  });

  it("does not report a group from a single provider", () => {
    expect(detectGroups([p("1", "recipe", "vercel"), p("2", "recipe-web", "vercel")])).toEqual([]);
  });

  it("never groups a project whose base is empty", () => {
    expect(detectGroups([p("1", "api-prod", "vercel"), p("2", "db-dev", "neon")])).toEqual([]);
  });

  it("orders groups by size, then by key, and members by provider then name", () => {
    const groups = detectGroups([
      p("1", "zeta", "vercel"), p("2", "zeta", "neon"),
      p("3", "alpha", "vercel"), p("4", "alpha", "neon"), p("5", "alpha-db", "supabase"),
      p("6", "beta", "vercel"), p("7", "beta", "neon"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["alpha", "beta", "zeta"]);
    expect(groups[0].members.map((m) => m.provider)).toEqual(["neon", "supabase", "vercel"]);
  });

  it("returns nothing for no input", () => {
    expect(detectGroups([])).toEqual([]);
  });
});

describe("suggestForApplication", () => {
  const pool = [p("1", "recipe-app", "vercel"), p("2", "recipe-db", "neon"), p("3", "other", "vercel")];

  it("returns unassigned projects whose base equals the application's", () => {
    expect(suggestForApplication("Recipe app", pool).map((m) => m.id)).toEqual(["2", "1"]);
  });
  it("returns nothing when the application name normalizes to empty", () => {
    expect(suggestForApplication("Prod API", pool)).toEqual([]);
  });
  it("returns nothing when nothing matches", () => {
    expect(suggestForApplication("Camper", pool)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/detect.test.ts`
Expected: FAIL, "Failed to resolve import @/lib/data/detect".

- [ ] **Step 3: Write the implementation**

Create `src/lib/data/detect.ts`:

```ts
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/detect.test.ts`
Expected: PASS, all tests in `detect.test.ts` green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/data/detect.ts tests/detect.test.ts
git commit -m "feat(applications): detect projects that belong together by name"
```

---

### Task 2: `createDetectedApplication` action

**Files:**
- Modify: `src/app/(app)/applications/actions.ts` (add after `createApplication`, around line 34)

- [ ] **Step 1: Add the action**

Insert after the closing brace of `createApplication`:

```ts
const detectedForm = z.object({
  name: appForm.shape.name,
  resourceIds: z.array(uuid).min(1, "Select at least one project"),
});

/** Creates an application from a detected group and attaches the chosen projects in one step. */
export async function createDetectedApplication(form: FormData) {
  const { scope, workspace } = await getSession();
  const parsed = detectedForm.safeParse({ name: form.get("name"), resourceIds: form.getAll("resourceId") });
  if (!parsed.success) redirect(withParams("/applications", { error: parsed.error.issues[0]?.message }));
  const { name, resourceIds } = parsed.data;
  let id: string | null = null;
  let failure: string | null = null;
  try {
    id = await applicationsRepo.createApplication(scope, { name, description: null });
    try {
      await applicationsRepo.assignResources(scope, id, resourceIds);
    } catch (e) {
      // Do not leave an empty application behind when the projects could not be attached.
      await applicationsRepo.deleteApplication(scope, id);
      id = null;
      throw e;
    }
  } catch (e) {
    if (!isUniqueViolation(e)) console.error("[applications] could not create from detection:", dbErrorMessage(e));
    failure = isUniqueViolation(e)
      ? "An application with that name already exists. Open it to add these projects."
      : friendlyDbError(e);
  }
  if (failure || !id) redirect(withParams("/applications", { error: failure ?? "Could not create the application." }));
  await recalculateWorkspace(workspace.id);
  revalidatePath("/", "layout");
  const n = resourceIds.length;
  redirect(withParams(`/applications/${id}`, { ok: `Application created with ${n} project${n === 1 ? "" : "s"}.` }));
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: exits 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/applications/actions.ts"
git commit -m "feat(applications): action to create an application from detected projects"
```

---

### Task 3: "Detected" cards on the Applications page

**Files:**
- Create: `src/app/(app)/applications/detected-applications.tsx`
- Modify: `src/app/(app)/applications/page.tsx`

- [ ] **Step 1: Create the component**

```tsx
import { Sparkles } from "lucide-react";
import { SubmitButton } from "@/components/form-controls";
import { Badge, Card, CardHeader, Checkbox, Input, Label } from "@/components/ui";
import type { DetectedGroup } from "@/lib/data/detect";
import { PROVIDER_NAMES } from "@/lib/providers/registry";
import { createDetectedApplication } from "./actions";

/** One card per detected group: edit the name, untick what does not belong, create in one click. */
export function DetectedApplications({ groups }: { groups: DetectedGroup[] }) {
  if (!groups.length) return null;
  return (
    <section aria-labelledby="detected-heading" className="mb-6">
      <h2 id="detected-heading" className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        <Sparkles className="size-4 text-accent" aria-hidden /> Detected from your connections
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.key}>
            <CardHeader
              title={g.suggestedName}
              description={`${g.members.length} projects across ${new Set(g.members.map((m) => m.provider)).size} providers look like one product.`}
            />
            <form action={createDetectedApplication} className="space-y-3 p-4">
              <div>
                <Label htmlFor={`detected-name-${g.key}`}>Application name</Label>
                <Input id={`detected-name-${g.key}`} name="name" defaultValue={g.suggestedName} required maxLength={80} />
              </div>
              <ul className="space-y-1.5">
                {g.members.map((m) => (
                  <li key={m.id} className="flex items-center gap-2">
                    <Checkbox id={`detected-${g.key}-${m.id}`} name="resourceId" value={m.id} defaultChecked />
                    <label htmlFor={`detected-${g.key}-${m.id}`} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                      <span className="truncate">{m.name}</span>
                      <Badge tone={m.provider === "demo" ? "demo" : "neutral"}>{PROVIDER_NAMES[m.provider] ?? m.provider}</Badge>
                    </label>
                  </li>
                ))}
              </ul>
              <SubmitButton size="sm" pendingText="Creating…">
                Create &amp; connect
              </SubmitButton>
            </form>
          </Card>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Wire it into the page**

In `src/app/(app)/applications/page.tsx`:

Add imports:

```tsx
import { detectGroups } from "@/lib/data/detect";
import { DetectedApplications } from "./detected-applications";
```

After the `openAlerts` line add:

```tsx
  const unassigned = inv.resources.filter((r) => r.status === "active" && !inv.appByResource.has(r.id));
  const detected = detectGroups(unassigned.map((r) => ({ id: r.id, name: r.name, provider: r.provider })));
```

Render directly after `<Flash ok={sp.ok} error={sp.error} />`:

```tsx
      <DetectedApplications groups={detected} />
```

- [ ] **Step 3: Typecheck and run all tests**

Run: `npm run typecheck && npm test`
Expected: typecheck exits 0; tests pass (database integration tests skip without `DATABASE_URL_TEST`).

- [ ] **Step 4: Verify in the running app**

Start the dev server with `preview_start` (config in `.claude/launch.json`) and sign in. Check `src/lib/providers/demo/adapter.ts` for the demo resource names. If two demo resources from different providers share a base name, they appear as a detected card; otherwise connect real providers, or confirm the empty state (no "Detected" heading) and report that the card itself was not exercised.

When a card is visible: untick one project, change the name, click **Create & connect**. Expect the redirect to the new application with "Application created with N projects." and only the ticked projects listed. Repeat with an existing name and expect the error flash on `/applications` and no new application.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/applications/detected-applications.tsx" "src/app/(app)/applications/page.tsx"
git commit -m "feat(applications): recommend detected applications with one-click create"
```

---

### Task 4: "Suggested for this app" strip

**Files:**
- Modify: `src/app/(app)/applications/[id]/page.tsx`

- [ ] **Step 1: Compute the suggestions**

Add the import:

```tsx
import { suggestForApplication } from "@/lib/data/detect";
```

After the `candidates` line add:

```tsx
  const suggested = suggestForApplication(
    app.name,
    candidates.filter((r) => !inv.appByResource.has(r.id)).map((r) => ({ id: r.id, name: r.name, provider: r.provider })),
  );
```

- [ ] **Step 2: Render the strip**

Inside the "Add projects" `Card`, directly under its `CardHeader` and before the `candidates.length === 0` check, add:

```tsx
          {suggested.length ? (
            <form action={addResources} className="flex flex-col gap-2 border-b border-border bg-surface-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <input type="hidden" name="applicationId" value={app.id} />
              {suggested.map((s) => (
                <input key={s.id} type="hidden" name="resourceId" value={s.id} />
              ))}
              <p className="min-w-0 text-sm">
                <span className="font-medium">Suggested for this app:</span>{" "}
                <span className="text-muted">
                  {suggested.map((s) => `${s.name} (${PROVIDER_NAMES[s.provider] ?? s.provider})`).join(", ")}
                </span>
              </p>
              <SubmitButton size="sm" pendingText="Adding…">
                Add all
              </SubmitButton>
            </form>
          ) : null}
```

- [ ] **Step 3: Typecheck and run all tests**

Run: `npm run typecheck && npm test`
Expected: typecheck exits 0; tests pass.

- [ ] **Step 4: Verify in the running app**

With an unassigned project whose normalized name equals the application's (for example an application named "Recipe" and an unassigned project `recipe-db`), open the application page. Expect the strip; click **Add all**; expect "Added N resources." and the strip gone. If no such data exists, create it with a demo connection and rename the application to match, and say so if you could not.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/applications/[id]/page.tsx"
git commit -m "feat(applications): suggest matching projects on an application"
```

---

### Task 5: Docs

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Find where Applications are described**

Run: `grep -n "pplication" README.md`

- [ ] **Step 2: Add a paragraph**

Next to the existing description of applications, add:

```markdown
**Application detection.** Projects that are not in any application are grouped by name across providers (for example Vercel `recipe-app`, Supabase `recipe-app-db`, Neon `recipe-prod`). A group of two or more projects from at least two providers appears on **Applications** as a detected application you can create and connect in one click. An application page also suggests unassigned projects that match its name. Detection looks at names only and stores nothing.
```

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: document application detection"
```

---

## Self-review

- **Spec coverage:** detection and grouping rules → Task 1; matching one application → Task 1 (`suggestForApplication`) and Task 4; Applications page cards with editable name, ticked checkboxes, button → Task 3; action with duplicate-name handling, recalculation and redirect message → Task 2; application page strip with Add all via existing `addResources` → Task 4; tests listed in the spec → Task 1; README → Task 5. Non-goals (repo scanning, dismissal, auto-create) have no tasks.
- **Placeholders:** none; every code step shows the code.
- **Type consistency:** `DetectInput`, `DetectedGroup`, `baseOf`, `detectGroups`, `suggestForApplication` and `createDetectedApplication` are named identically wherever used. The `resourceId` form field matches the one `addResources` already reads.
- **Not unit-tested, on purpose:** the server action and the two UI additions. They import the database client and session, which the unit tests do not load, so they are verified by hand in Tasks 3 and 4.
