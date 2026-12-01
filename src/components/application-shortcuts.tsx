"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonClass } from "./ui";

interface Shortcut { id: string; name: string }
const eventName = "limit-gauge-shortcuts";
const empty = "[]";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(eventName, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(eventName, notify);
  };
}

function useShortcuts(workspaceId: string) {
  const key = `limit-gauge:applications:${workspaceId}`;
  const snapshot = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) ?? empty; } catch { return empty; }
  }, () => empty);
  let entries: Shortcut[] = [];
  try {
    const stored: unknown = JSON.parse(snapshot);
    if (Array.isArray(stored)) {
      entries = stored.filter((item) => typeof item?.id === "string" && typeof item?.name === "string");
    }
  } catch {}
  return {
    entries,
    toggle(app: Shortcut) {
      const next = entries.some((entry) => entry.id === app.id) ? entries.filter((entry) => entry.id !== app.id) : [...entries, app];
      try {
        localStorage.setItem(key, JSON.stringify(next));
        window.dispatchEvent(new Event(eventName));
      } catch {}
    },
  };
}

export function PinApplication({ app, workspaceId }: { app: Shortcut; workspaceId: string }) {
  const { entries, toggle } = useShortcuts(workspaceId);
  const pinned = entries.some((entry) => entry.id === app.id);
  return (
    <button type="button" aria-pressed={pinned} onClick={() => toggle(app)} className={buttonClass("secondary", "sm")}>
      <Bookmark aria-hidden className={pinned ? "size-4 fill-current" : "size-4"} />
      {pinned ? "Unpin" : "Pin"}
    </button>
  );
}

export function ApplicationShortcuts({ workspaceId }: { workspaceId: string }) {
  const { entries, toggle } = useShortcuts(workspaceId);
  return (
    <details className="px-2.5 py-1.5 text-sm text-muted">
      <summary className="cursor-pointer font-medium">Application Shortcuts</summary>
      {entries.length ? (
        <ul className="mt-1">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2">
              <Link className="min-w-0 flex-1 truncate py-2 hover:text-text" href={`/applications/${encodeURIComponent(entry.id)}`}>{entry.name}</Link>
              <button type="button" className="px-2 py-2 hover:text-text" aria-label={`Unpin ${entry.name}`} onClick={() => toggle(entry)}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className="py-2 text-xs">Pin an application to add it here.</p>}
    </details>
  );
}
