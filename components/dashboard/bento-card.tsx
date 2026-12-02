import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The bento tile. Padding, inner rhythm and radius all come from the spacing
 * tokens in globals.css (--space-card, --space-stack, --radius-card).
 */
export function BentoCard({
  title,
  subtitle,
  href,
  action,
  className,
  children,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shows the round ↗ button linking to the detail page. */
  href?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex h-full min-w-0 flex-col gap-(--space-stack) rounded-(--radius-card) bg-card p-(--space-card) text-card-foreground ring-1 ring-border",
        className,
      )}
    >
      {(title || href || action) && (
        <header className="flex min-h-9 items-start justify-between gap-3">
          <div className="min-w-0 pt-1.5">
            {title && <h2 className="text-sm font-medium text-foreground">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {action}
            {href && <RoundLink href={href} label={typeof title === "string" ? title : "Open"} />}
          </div>
        </header>
      )}
      {children}
    </section>
  );
}

export function RoundLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={`Open ${label}`}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-secondary ring-1 ring-border transition-colors hover:bg-primary hover:text-primary-foreground",
        className,
      )}
    >
      <ArrowUpRight className="size-4" />
    </Link>
  );
}

/** Pill badge showing % change vs a previous period. Green/red = good/bad, with an arrow so it is never colour alone. */
export function ChangePill({
  value,
  goodWhenUp = true,
  className,
}: {
  value: number | null;
  goodWhenUp?: boolean;
  className?: string;
}) {
  if (value === null) return null;
  const up = value >= 0;
  const good = up === goodWhenUp;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium tabular",
        good ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
        className,
      )}
    >
      {up ? "↑" : "↓"} {Math.abs(value).toFixed(1)}%
    </span>
  );
}
