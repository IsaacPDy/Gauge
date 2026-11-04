"use client";

import clsx from "clsx";
import { Bell, Boxes, Calculator, Cloud, Ellipsis, Gauge, Home, LogOut, Settings, Siren, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

const ITEMS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/applications", label: "Applications", icon: Boxes },
  { href: "/providers", label: "Providers", icon: Cloud },
  { href: "/usage", label: "Usage", icon: Gauge },
  { href: "/simulator", label: "Simulator", icon: Calculator },
  { href: "/alerts", label: "Alerts", icon: Siren },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SideNav({ alertCount }: { alertCount: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
            {href === "/alerts" && alertCount > 0 ? (
              <span className="num ml-auto rounded-full bg-crit px-1.5 text-[11px] leading-4 font-semibold text-white" aria-label={`${alertCount} active`}>
                {alertCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function InboxLink({ unread }: { unread: number }) {
  return (
    <Link
      href="/alerts?tab=inbox"
      className="relative inline-flex size-10 items-center justify-center rounded-md md:size-8 text-muted hover:bg-surface-2 hover:text-text"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell className="size-4" aria-hidden />
      {unread > 0 ? (
        <span className="num absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-crit px-1 text-center text-[10px] leading-4 font-semibold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </Link>
  );
}

// Phones get a thumb-reach tab bar; the two least-used destinations live behind "More" with account actions.
const TABS = ITEMS.slice(0, 4).map((item) => ({ ...item, short: item.label === "Applications" ? "Apps" : item.label }));
const ALERTS = ITEMS.find((i) => i.href === "/alerts")!;
const MORE = ITEMS.filter((i) => i.href === "/simulator" || i.href === "/settings");

function TabLink({ href, label, icon: Icon, active, badge }: { href: string; label: string; icon: typeof Home; active: boolean; badge?: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={clsx("relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors", active ? "text-accent" : "text-muted active:text-text")}
    >
      <span className={clsx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent-soft")}>
        <Icon className="size-5" aria-hidden />
      </span>
      {label}
      {badge ? (
        <span className="num absolute top-1.5 left-1/2 ml-2 min-w-4 rounded-full bg-crit px-1 text-center text-[10px] leading-4 font-semibold text-white" aria-label={`${badge} active`}>
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Link>
  );
}

export function MobileTabBar({ alertCount, email, workspace }: { alertCount: number; email: string; workspace: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const moreActive = MORE.some((i) => isActive(path, i.href));

  // Close the sheet on navigation and on Escape; lock page scroll while it is open.
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="scrim-in absolute inset-0 bg-black/45" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            className="sheet-in absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface px-3 pt-2 pb-[calc(5rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-border-strong" aria-hidden />
            <div className="flex items-start justify-between gap-3 px-2 pb-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">{workspace}</p>
                <p className="truncate text-xs text-muted">{email}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted active:bg-surface-2">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {MORE.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} aria-current={isActive(path, href) ? "page" : undefined} className={clsx("flex min-h-12 items-center gap-3 px-3 text-sm font-medium active:bg-surface-2", isActive(path, href) ? "text-accent" : "text-text")}>
                    <Icon className="size-5" aria-hidden />
                    {label}
                  </Link>
                </li>
              ))}
              <li>
                <form action="/auth/signout" method="post">
                  <button type="submit" className="flex min-h-12 w-full items-center gap-3 px-3 text-sm font-medium text-crit active:bg-crit-soft">
                    <LogOut className="size-5" aria-hidden />
                    Sign out
                  </button>
                </form>
              </li>
            </ul>
          </div>
        </div>
      ) : null}
      <nav aria-label="Main" className="tabbar-inset fixed inset-x-0 bottom-0 z-50 flex border-t border-border bg-surface/95 backdrop-blur md:hidden">
        {TABS.map(({ href, short, icon }) => (
          <TabLink key={href} href={href} label={short} icon={icon} active={isActive(path, href)} />
        ))}
        <TabLink href={ALERTS.href} label="Alerts" icon={ALERTS.icon} active={isActive(path, ALERTS.href)} badge={alertCount} />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={clsx("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors", open || moreActive ? "text-accent" : "text-muted active:text-text")}
        >
          <span className={clsx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", (open || moreActive) && "bg-accent-soft")}>
            <Ellipsis className="size-5" aria-hidden />
          </span>
          More
        </button>
      </nav>
    </>
  );
}
