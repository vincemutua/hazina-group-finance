import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The cards of requirements §10.2. One hero card per page; stat tiles, event cards, list cards
 * and breakdown cards all share this solid, rounded surface.
 */
export function Card({
  title,
  subtitle,
  href,
  hrefLabel,
  action,
  className,
  children,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shows the round ↗ button. */
  href?: string;
  hrefLabel?: string;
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
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {action}
            {href && <RoundLink href={href} label={hrefLabel ?? (typeof title === "string" ? title : "Open")} />}
          </div>
        </header>
      )}
      {children}
    </section>
  );
}

export function RoundLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label={`Open ${label}`}
      title={label}
      className={cn(
        "grid size-9 place-items-center rounded-full bg-secondary ring-1 ring-border transition-colors hover:bg-hero hover:text-hero-foreground",
        className,
      )}
    >
      <ArrowUpRight className="size-4" />
    </Link>
  );
}

/** The hero card: carbon (gunmetal in dark mode) with a silver edge. One per page. */
export function HeroCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <section
      className={cn(
        "relative flex h-full min-w-0 flex-col gap-(--space-stack) overflow-hidden rounded-(--radius-card) bg-hero p-(--space-card) text-hero-foreground ring-1 ring-hero-border",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Stat tile: small label, big number. */
export function StatTile({ label, children, note, className }: { label: string; children: React.ReactNode; note?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-full min-w-0 flex-col gap-1.5 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border", className)}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-auto text-2xl md:text-3xl">{children}</div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  back,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pt-1 md:pt-2">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1 inline-block text-sm text-muted-foreground hover:text-foreground">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const buttonPrimary =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50";
export const buttonQuiet =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-card px-4 text-sm font-medium ring-1 ring-border transition-colors hover:bg-accent disabled:opacity-50";
export const buttonDanger =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-money-out/10 px-4 text-sm font-semibold text-money-out ring-1 ring-money-out/30 transition-colors hover:bg-money-out/20 disabled:opacity-50";

export function EmptyState({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-(--radius-card) bg-card p-(--space-card) text-sm text-muted-foreground ring-1 ring-border">
      <div>{children}</div>
      {action}
    </div>
  );
}

/** Skeleton block for loading states. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border", className)} aria-hidden />;
}

/** A small rounded chip (status, labels). */
export function Chip({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "in" | "out" | "accent" | "warning" | "hero"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone === "neutral" && "bg-secondary text-muted-foreground ring-1 ring-border",
        tone === "in" && "bg-money-in/12 text-money-in",
        tone === "out" && "bg-money-out/12 text-money-out",
        tone === "accent" && "bg-primary/12 text-primary",
        tone === "warning" && "bg-warning/15 text-warning",
        tone === "hero" && "bg-hero-foreground/10 text-hero-foreground ring-1 ring-hero-foreground/15",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Initials avatar. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join("")
    .toUpperCase();
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-foreground ring-1 ring-border", className)} aria-hidden>
      {letters || "?"}
    </span>
  );
}
