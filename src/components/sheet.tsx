"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { iconButtonClass } from "@/components/ui";

/**
 * Bottom sheet: the phone pattern for secondary menus and short forms.
 * Modal (scrim, Escape and scrim-tap close, body scroll locked). Sits above the tab bar
 * (z-50) so its last row is never hidden under it. Phone only: render it behind `md:hidden`.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <button type="button" aria-label="Close" onClick={onClose} className="animate-scrim-in absolute inset-0 bg-black/45" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-sheet-in pb-tabbar absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-surface px-3 pt-2 shadow-2xl"
      >
        <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-border-strong" aria-hidden />
        <div className="flex items-start justify-between gap-3 px-2 pb-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-text">{title}</p>
            {description ? <p className="truncate text-xs text-muted">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={iconButtonClass}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
