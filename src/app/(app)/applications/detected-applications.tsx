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
