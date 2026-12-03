import { AlertTriangle, CheckCircle2, FileDown, Sheet } from "lucide-react";
import { formatKsh } from "@/lib/format";
import { cn } from "@/lib/utils";
import { headerButtonQuiet } from "@/components/dashboard/page-header";

// Building blocks shared by the three report screens.

export const ksh = (cents: number) => formatKsh(cents, { decimals: false });
export const signedKsh = (cents: number) => (cents > 0 ? "+" : "") + ksh(cents);

/** PDF and Excel downloads of the same report (route handlers under /api/reports). */
export function Downloads({ href }: { href: string }) {
  return (
    <>
      <a href={`${href}?format=pdf`} className={headerButtonQuiet} download>
        <FileDown className="size-4" /> PDF
      </a>
      <a href={`${href}?format=xlsx`} className={headerButtonQuiet} download>
        <Sheet className="size-4" /> Excel
      </a>
    </>
  );
}

export function Card({ title, aside, className, children }: { title: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border", className)}>
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">{title}</h2>
        {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

/** Label on the left, amount on the right; `strong` for totals. */
export function Row({ label, value, strong, muted, indent }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; muted?: boolean; indent?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 text-sm",
        strong && "border-t border-border pt-2 font-semibold",
        muted && "text-muted-foreground",
        indent && "pl-4 text-xs",
      )}
    >
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular">{value}</span>
    </div>
  );
}

export function Totals({ rows, total, empty }: { rows: { label: string; amount: number }[]; total: number; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <Row key={r.label} label={r.label} value={ksh(r.amount)} />
      ))}
      <Row label="Total" value={ksh(total)} strong />
    </div>
  );
}

/** The report's own arithmetic check. */
export function Check({ difference, ok, wrong }: { difference: number; ok: string; wrong: string }) {
  return difference === 0 ? (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CheckCircle2 className="size-3.5 text-success" aria-hidden /> {ok}
    </p>
  ) : (
    <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {wrong} ({ksh(Math.abs(difference))}).
    </p>
  );
}

/** A plain table that scrolls sideways on a phone rather than squeezing. Numeric columns: `{ label, num: true }`. */
export function Table({ head, children, className }: { head: (string | { label: string; num: true })[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-(--space-card) overflow-x-auto px-(--space-card)", className)}>
      <table className="w-full min-w-[34rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            {head.map((h) => {
              const label = typeof h === "string" ? h : h.label;
              return (
                <th key={label} scope="col" className={cn("py-2 pr-3 font-medium last:pr-0", typeof h !== "string" && "text-right")}>
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&_td]:py-2 [&_td]:pr-3 [&_td:last-child]:pr-0 [&_tr]:border-b [&_tr]:border-border/60 [&_tr:last-child]:border-0">{children}</tbody>
      </table>
    </div>
  );
}

export const num = "text-right tabular whitespace-nowrap";
