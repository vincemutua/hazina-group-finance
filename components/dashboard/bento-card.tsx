import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function BentoCard({
  title,
  href,
  action,
  className,
  children,
}: {
  title?: React.ReactNode;
  /** Shows the round ↗ button linking to the detail page. */
  href?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-3xl bg-card p-5 text-card-foreground ring-1 ring-border md:p-6",
        className,
      )}
    >
      {(title || href || action) && (
        <header className="flex items-center justify-between gap-3">
          {title && <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>}
          <div className="flex items-center gap-2">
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

/** Pill badge showing % change vs a previous period. */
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
