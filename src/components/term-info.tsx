import { Info } from "lucide-react";
import { useId, type ReactNode } from "react";
import { termDescription } from "@/lib/term-descriptions";

export function TermInfo({ term, description }: { term: string; description?: string }) {
  const id = useId();
  const explanation = termDescription(term) ?? description;
  if (!explanation) return null;

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`What does ${term} mean?`}
        className="term-info-button inline-flex size-6 shrink-0 items-center justify-center rounded-full align-middle text-muted hover:bg-accent-soft hover:text-accent"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      <span
        id={id}
        popover="auto"
        className="term-info-popover rounded-lg border border-border-strong bg-surface p-3 text-left text-xs leading-relaxed font-normal normal-case whitespace-normal text-muted shadow-lg"
      >
        <strong className="mb-0.5 block font-semibold text-text">{term}</strong>
        {explanation}
      </span>
    </>
  );
}

export function Term({ children, term, description }: { children: ReactNode; term?: string; description?: string }) {
  const label = term ?? (typeof children === "string" ? children : undefined);
  return label && (termDescription(label) || description) ? (
    <>
      {children}{" "}<TermInfo term={label} description={description} />
    </>
  ) : children;
}
