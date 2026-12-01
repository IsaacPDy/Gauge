"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, iconButtonClass } from "./ui";

export function MonitoringDialog({ title, trigger, closeTo, children, primary = false }: {
  title: string;
  trigger?: string;
  primary?: boolean;
  closeTo?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const panel = closeTo !== undefined;

  useEffect(() => {
    const node = dialog.current;
    if (panel && node && !node.open) node.showModal();
  }, [panel]);

  return (
    <>
      {trigger ? <Button type="button" variant={primary ? "primary" : "secondary"} onClick={() => dialog.current?.showModal()}>{trigger}</Button> : null}
      <dialog
        ref={dialog}
        aria-label={title}
        onClose={() => { if (closeTo) router.replace(closeTo, { scroll: false }); }}
        onClick={(event) => { if (event.currentTarget === event.target) dialog.current?.close(); }}
        className={panel
          ? "fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-surface text-text backdrop:bg-black/50 md:inset-y-0 md:right-0 md:left-auto md:w-[min(100vw,42rem)] md:border-l md:border-border"
          : "m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl border border-border bg-surface text-text backdrop:bg-black/50"}
      >
        <div>
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3">
            <h2 className="font-semibold">{title}</h2>
            <button type="button" className={iconButtonClass} aria-label="Close" onClick={() => dialog.current?.close()}>
              <X className="size-5" aria-hidden />
            </button>
          </header>
          <div className="space-y-4 p-4">{children}</div>
        </div>
      </dialog>
    </>
  );
}
