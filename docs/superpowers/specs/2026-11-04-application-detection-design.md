# Application Detection — Design

Date: 2026-11-04
Status: Proposed
Builds on: the Applications feature (`src/app/(app)/applications`)

## Goal

Recommend applications the way Vercel's import does. When connected providers have
discovered projects that are not in any application, detect the ones that look like one
product and let the user create the application and connect them in one step. On an
existing application, suggest unassigned projects that match it.

## Decisions

| Topic | Decision |
|---|---|
| Signal | Project names only. The providers expose no shared repo or domain |
| Scope | Active resources not in any application |
| Storage | None. Suggestions are computed on each page render; no migration |
| Dismissal | Not stored. An ignored suggestion stays listed |
| Where | A "Detected" section on `/applications`; a "Suggested" strip on `/applications/[id]` |
| Write path | Existing `createApplication`, `assignResources` and `recalculateWorkspace` |

## Non-goals

- Reading a git repository, `package.json` or env vars to find services.
- Persisting or dismissing suggestions.
- Auto-creating applications without a click.
- Grouping projects of a single provider on their own.

## 1. Detection (`src/lib/data/detect.ts`)

Pure, deterministic, unit-tested. No database or network access.

```ts
interface DetectInput { id: string; name: string; provider: string }

interface DetectedGroup {
  /** Shared base, title-cased: "Recipe". The user can edit it before creating. */
  suggestedName: string;
  /** Normalized shared base: "recipe". */
  key: string;
  members: DetectInput[];
}

function detectGroups(unassigned: DetectInput[]): DetectedGroup[];
function suggestForApplication(appName: string, unassigned: DetectInput[]): DetectInput[];
```

### Name normalization

1. Lowercase and split on `-`, `_`, `.`, spaces and camelCase boundaries.
2. Drop generic tokens: `db`, `database`, `api`, `web`, `app`, `site`, `www`, `backend`,
   `frontend`, `server`, `client`, `prod`, `production`, `staging`, `stage`, `dev`,
   `development`, `test`, `preview`, `main`.
3. The remaining tokens, joined with a space, are the project's base. A project whose
   base is empty (for example `api-prod`) is never grouped.

### Grouping

- Projects with an equal base form a group.
- A group is reported only if it has at least 2 members from at least 2 different
  providers, so `recipe` on Vercel and `recipe` on Supabase group, but two Vercel
  projects do not.
- A project joins at most one group. Groups sort by member count, then by name.
- `suggestedName` is the base with each word capitalized.

### Matching one application

`suggestForApplication` normalizes the application name the same way and returns the
unassigned projects whose base equals it, ordered by provider then name. An application
whose name normalizes to empty gets no suggestions.

## 2. Applications page

A "Detected from your connections" card list above the application list, shown only when
`detectGroups` returns something. Each card has:

- an editable name field, prefilled with `suggestedName`;
- one checkbox per member, all ticked, with the provider badge and project name;
- a **Create & connect** button.

Cards use the existing `Card`, `Badge` and `Checkbox` components. Cards and the form
are server-rendered; no client state is needed beyond native form controls.

## 3. Create & connect action (`applications/actions.ts`)

`createDetectedApplication(form)`:

1. Parse `name` (same rules as `appForm`) and a non-empty array of `resourceId` UUIDs.
2. Create the application with `applicationsRepo.createApplication`.
3. Attach the resources with `applicationsRepo.assignResources`.
4. Call `recalculateWorkspace`, `revalidatePath("/", "layout")`, then redirect to
   `/applications/[id]` with an "Application created with N projects." message.

If the name is already used (`isUniqueViolation`), redirect back to `/applications` with
"An application with that name already exists. Open it to add these projects." Nothing
is created. Resources that left the unassigned set between render and submit are moved,
as `assignResources` already does.

## 4. Application page

A "Suggested for this app" strip above the Add projects picker, shown only when
`suggestForApplication` returns projects. It lists them with provider badges and an
**Add all** button that posts to the existing `addResources` action. They stay in the
picker below, so they can also be added one at a time.

## 5. Testing

`tests/detect.test.ts`:

- strips generic suffixes and prefixes (`recipe-app-db`, `prod-recipe`);
- groups across providers and reports a 2-provider minimum;
- does not group two projects of the same provider;
- ignores a base that normalizes to empty;
- is case, separator and camelCase insensitive (`RecipeApp`, `recipe_app`);
- one project joins at most one group; ordering is stable;
- `suggestForApplication` matches by normalized name and returns nothing for an empty base.

The server action (duplicate name, empty selection) is verified by hand in the running app.

## Limits

Detection is only as good as the project names. A project called `prod-2` is not grouped
with anything. Repository-based detection (reading `package.json` or env vars through a
GitHub connection) is a possible later phase and would be specified separately.
