"use client";

import clsx from "clsx";
import { Bell, Boxes, Calculator, Cloud, Ellipsis, Gauge, Layers, LogOut, PanelLeftClose, PanelLeftOpen, Settings, Siren } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/sheet";
import { Logo } from "@/components/logo";
import { ApplicationShortcuts } from "@/components/application-shortcuts";
import { iconButtonClass } from "@/components/ui";

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

const ITEMS = [
  { href: "/applications", label: "My Applications", icon: Boxes },
  { href: "/alerts", label: "Alerts", icon: Siren },
  { href: "/shared-quotas", label: "Shared Quotas", icon: Gauge },
  { href: "/providers", label: "Providers", icon: Cloud },
  { href: "/simulator", label: "Cost Simulator", icon: Calculator },
  { href: "/simulator/compare", label: "Compare Plans", icon: Layers },
  { href: "/settings", label: "Settings", icon: Settings },
];

const navActive = (path: string, href: string) =>
  href === "/simulator" ? path === href : isActive(path, href);

export function SideNav({ alertCount, workspaceId }: { alertCount: number; workspaceId: string }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className={clsx("sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r border-border bg-surface md:block", collapsed ? "w-14" : "w-56")}>
      <div className={clsx("flex items-center gap-1 px-2 py-3", !collapsed && "justify-between pl-4")}>
        {!collapsed ? <Link href="/applications" aria-label="Limit Gauge My Applications"><Logo /></Link> : null}
        <button type="button" className={iconButtonClass} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}><CollapseIcon className="size-4" aria-hidden /></button>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1 px-2">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = navActive(path, href);
          return (
            <div key={href}>
              {href === "/settings" && !collapsed ? <ApplicationShortcuts workspaceId={workspaceId} /> : null}
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                title={collapsed ? label : undefined}
                className={clsx(
                  "relative flex items-center gap-2.5 rounded-md py-2 text-sm font-medium transition-colors",
                  collapsed ? "justify-center" : "px-2.5",
                  active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {!collapsed ? label : null}
                {href === "/alerts" && alertCount > 0 ? (
                  <span className={clsx("num rounded-full bg-crit px-1 text-[10px] leading-4 font-semibold text-white", collapsed ? "absolute -top-1 right-0" : "ml-auto")}
                    aria-label={`${alertCount} active`}>{alertCount > 99 ? "99+" : alertCount}</span>
                ) : null}
              </Link>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

export function InboxLink({ unread }: { unread: number }) {
  return (
    <Link
      href="/alerts?tab=inbox"
      className={clsx(iconButtonClass, "relative")}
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

// Phones keep applications and alerts in reach, with the other destinations under More.
const TABS = [{ ...ITEMS[0], short: "Apps" }];
const ALERTS = ITEMS.find((i) => i.href === "/alerts")!;
const MORE = ITEMS.slice(2);

const tabClass = (on: boolean) =>
  clsx("relative flex min-h-(--tabbar-h) flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors", on ? "text-accent" : "text-muted active:text-text");
const pillClass = (on: boolean) => clsx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", on && "bg-accent-soft");

function TabLink({ href, label, icon: Icon, active, badge }: { href: string; label: string; icon: typeof Boxes; active: boolean; badge?: number }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
      <span className={pillClass(active)}>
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

export function MobileTabBar({ alertCount, email, workspace, workspaceId }: { alertCount: number; email: string; workspace: string; workspaceId: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const moreActive = MORE.some((i) => navActive(path, i.href));

  // Navigating closes the sheet.
  useEffect(() => setOpen(false), [path]);

  return (
    <>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={workspace} description={email}>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {MORE.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={navActive(path, href) ? "page" : undefined}
                className={clsx("flex min-h-touch items-center gap-3 px-3 text-sm font-medium active:bg-surface-2", navActive(path, href) ? "text-accent" : "text-text")}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
          <li><ApplicationShortcuts workspaceId={workspaceId} /></li>
          <li>
            <form action="/auth/signout" method="post">
              <button type="submit" className="flex min-h-touch w-full items-center gap-3 px-3 text-sm font-medium text-crit active:bg-crit-soft">
                <LogOut className="size-5" aria-hidden />
                Sign out
              </button>
            </form>
          </li>
        </ul>
      </BottomSheet>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-50 flex border-t border-border bg-surface/95 backdrop-blur md:hidden">
        {TABS.map(({ href, short, icon }) => (
          <TabLink key={href} href={href} label={short} icon={icon} active={isActive(path, href)} />
        ))}
        <TabLink href={ALERTS.href} label="Alerts" icon={ALERTS.icon} active={isActive(path, ALERTS.href)} badge={alertCount} />
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" className={tabClass(open || moreActive)}>
          <span className={pillClass(open || moreActive)}>
            <Ellipsis className="size-5" aria-hidden />
          </span>
          More
        </button>
      </nav>
    </>
  );
}
