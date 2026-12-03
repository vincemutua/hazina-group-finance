import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Page title, one-line description, an optional back link and actions on the right. */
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
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const headerButton =
  "flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90";
export const headerButtonQuiet =
  "flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 ring-border transition-colors hover:bg-accent";

export function PageSkeleton({ label, rows = 6 }: { label: string; rows?: number }) {
  return (
    <div className="flex flex-col gap-px overflow-hidden rounded-(--radius-card) bg-card ring-1 ring-border" aria-label={label} aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-4">
          <span className="size-10 animate-pulse rounded-full bg-secondary" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-3.5 w-1/2 animate-pulse rounded bg-secondary" />
            <span className="h-3 w-1/3 animate-pulse rounded bg-secondary" />
          </span>
        </div>
      ))}
    </div>
  );
}
