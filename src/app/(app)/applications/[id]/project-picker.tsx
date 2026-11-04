"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui";

export interface PickerProject { id: string; name: string; account: string | null; otherApp: string | null }
export interface PickerProvider { id: string; name: string; projects: PickerProject[] }

/**
 * Provider tabs over the projects that can be added to an application. Every panel stays
 * in the form (inactive ones are only hidden), so ticks on several tabs submit together.
 */
export function ProjectPicker({ providers }: { providers: PickerProvider[] }) {
  const [active, setActive] = useState(providers[0]?.id);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });

  return (
    <div>
      <div role="tablist" aria-label="Providers" className="flex gap-1 overflow-x-auto border-b border-border px-2">
        {providers.map((p) => {
          const picked = p.projects.filter((x) => selected.has(x.id)).length;
          const current = p.id === active;
          return (
            <button key={p.id} type="button" role="tab" id={`tab-${p.id}`} aria-selected={current} aria-controls={`panel-${p.id}`}
              onClick={() => setActive(p.id)}
              className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${current ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"}`}>
              {p.name}
              <span className="rounded-full bg-surface-2 px-1.5 text-xs font-normal text-muted">
                {picked ? `${picked}/${p.projects.length}` : p.projects.length}
              </span>
            </button>
          );
        })}
      </div>
      {providers.map((p) => (
        <ul key={p.id} role="tabpanel" id={`panel-${p.id}`} aria-labelledby={`tab-${p.id}`} hidden={p.id !== active}
          className="max-h-72 divide-y divide-border overflow-y-auto">
          {p.projects.map((project) => (
            <li key={project.id} className="flex items-center gap-3 px-4 py-2">
              <Checkbox id={`add-${project.id}`} name="resourceId" value={project.id}
                checked={selected.has(project.id)} onChange={(e) => toggle(project.id, e.currentTarget.checked)} />
              <label htmlFor={`add-${project.id}`} className="min-w-0 flex-1 text-sm">
                {project.name}
                {project.account || project.otherApp ? (
                  <span className="text-xs text-muted">
                    {project.account ? ` · ${project.account}` : ""}
                    {project.otherApp ? ` · currently in ${project.otherApp}` : ""}
                  </span>
                ) : null}
              </label>
            </li>
          ))}
        </ul>
      ))}
      {selected.size ? <p className="px-4 pt-2 text-xs text-muted">{selected.size} project{selected.size === 1 ? "" : "s"} selected</p> : null}
    </div>
  );
}
