import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { termDescription } from "@/lib/term-descriptions";
import { Term, TermInfo } from "./term-info";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-text"><Term>{title}</Term></h1>
        {description ? <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-text"><Term>{title}</Term></h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("p-4", className)}>{children}</div>;
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover border-transparent",
  secondary: "bg-surface text-text border-border-strong hover:bg-surface-2",
  danger: "bg-surface text-crit border-crit/40 hover:bg-crit-soft",
  ghost: "bg-transparent text-muted border-transparent hover:bg-surface-2 hover:text-text",
};
// Phones get thumb-sized targets; md+ returns to the compact desktop density.
const SIZES = { sm: "h-10 px-3 text-xs md:h-7 md:px-2.5", md: "h-11 px-4 text-sm md:h-9 md:px-3.5" };

/** Square icon-only button (header toggles, inbox, sign out). 44px on phones, 32px on desktop. */
export const iconButtonClass =
  "inline-flex size-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text md:size-8";

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button className={clsx(buttonClass(variant, size), className)} {...rest} />;
}

export function LinkButton({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: "sm" | "md" }) {
  return <Link className={clsx(buttonClass(variant, size), className)} {...rest} />;
}

export type Tone = "neutral" | "ok" | "warn" | "crit" | "info" | "demo" | "accent";
const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted border-border",
  ok: "bg-ok-soft text-ok border-ok/25",
  warn: "bg-warn-soft text-warn border-warn/25",
  crit: "bg-crit-soft text-crit border-crit/25",
  info: "bg-info-soft text-info border-info/25",
  demo: "bg-demo-soft text-demo border-demo/25",
  accent: "bg-accent-soft text-accent border-accent/25",
};

export function Badge({ tone = "neutral", children, title, className }: { tone?: Tone; children: ReactNode; title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={clsx(
        "inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] leading-4 font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Label({ htmlFor, children, hint, term }: { htmlFor?: string; children: ReactNode; hint?: ReactNode; term?: string }) {
  const helpTerm = term ?? (typeof children === "string" ? children : undefined);
  const hasHelp = helpTerm && termDescription(helpTerm);
  const label = (
    <label htmlFor={htmlFor} className={clsx("text-xs font-medium text-muted", !hasHelp && "mb-1 block")}>
      {children}
      {hint ? (
        <>
          {" "}
          <span className="font-normal text-faint">{hint}</span>
        </>
      ) : null}
    </label>
  );
  return hasHelp && helpTerm ? (
    <div className="mb-1 flex items-center gap-1">
      {label}
      <TermInfo term={helpTerm} />
    </div>
  ) : label;
}

// Phone fields use 16px text: anything smaller makes iOS Safari zoom the page on focus.
const FIELD_BASE =
  "w-full rounded-md border border-border-strong bg-surface px-2.5 text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";
const FIELD_SIZES = { md: "h-11 text-base md:h-9 md:text-sm", sm: "h-10 text-base md:h-8 md:text-xs" };

/** Field classes for raw <select>/<input> elements. Prefer <Input>/<Select>; use `size="sm"` for inline filters. */
export function fieldClass(size: "sm" | "md" = "md") {
  return clsx(FIELD_BASE, FIELD_SIZES[size]);
}
export const inputClass = fieldClass("md");

type FieldSize = { size?: "sm" | "md" };

export function Input({ size, ...props }: Omit<ComponentProps<"input">, "size"> & FieldSize) {
  return <input {...props} className={clsx(fieldClass(size), props.className)} />;
}

export function Select({ size, ...props }: Omit<ComponentProps<"select">, "size"> & FieldSize) {
  return <select {...props} className={clsx(fieldClass(size), "pr-8", props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={clsx(FIELD_BASE, "py-2 text-base md:text-sm", props.className)} />;
}

export function Checkbox(props: ComponentProps<"input">) {
  return <input type="checkbox" {...props} className={clsx("size-4 rounded border-border-strong accent-[var(--accent)]", props.className)} />;
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon ? <div className="mb-3 text-faint">{icon}</div> : null}
      <p className="text-sm font-medium text-text">{title}</p>
      {children ? <div className="mt-1 max-w-md text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function StatCard({ label, value, hint, href }: { label: string; value: ReactNode; hint?: ReactNode; href?: string }) {
  const labelClass = "text-xs font-medium text-muted";
  const cardClass = "rounded-lg border border-border bg-surface p-4";
  const body = (
    <>
      <p className="num mt-1 text-2xl font-semibold tracking-tight text-text">{value}</p>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </>
  );
  if (href && termDescription(label)) {
    return (
      <div className={clsx(cardClass, "relative transition-colors hover:border-border-strong [&_.term-info-button]:relative [&_.term-info-button]:z-10")}>
        <p className={labelClass}><Term>{label}</Term></p>
        <Link href={href} aria-label={label} className="block after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent">
          {body}
        </Link>
      </div>
    );
  }
  return href ? (
    <Link href={href} className={clsx(cardClass, "block transition-colors hover:border-border-strong")}>
      <p className={labelClass}>{label}</p>
      {body}
    </Link>
  ) : (
    <div className={cardClass}>
      <p className={labelClass}><Term>{label}</Term></p>
      {body}
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={clsx("w-full text-left text-sm", className)}>{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={clsx("border-b border-border px-4 py-2 text-xs font-medium whitespace-nowrap text-muted", className)}><Term>{children}</Term></th>;
}

export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={clsx("border-b border-border px-4 py-2.5 align-middle", className)}>
      {children}
    </td>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const toneClass = TONES[tone];
  return (
    <div role={tone === "crit" ? "alert" : "status"} className={clsx("rounded-md border px-3 py-2 text-sm", toneClass)}>
      {title ? <p className="font-medium">{title}</p> : null}
      <div className={clsx(title && "mt-0.5", "text-text/90")}>{children}</div>
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-border/60 py-1.5 sm:block sm:border-0 sm:py-0">
          <dt className="text-xs text-muted"><Term>{k}</Term></dt>
          <dd className="text-right text-text sm:mt-0.5 sm:text-left">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Flash({ ok, error }: { ok?: string | string[]; error?: string | string[] }) {
  const o = Array.isArray(ok) ? ok[0] : ok;
  const e = Array.isArray(error) ? error[0] : error;
  if (!o && !e) return null;
  return (
    <div className="mb-4">
      {e ? <Notice tone="crit">{e}</Notice> : <Notice tone="ok">{o}</Notice>}
    </div>
  );
}
