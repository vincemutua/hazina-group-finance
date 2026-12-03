import { cn } from "@/lib/utils";

export type Phase = "planned" | "collecting" | "past_deadline" | "closed";

const LABEL: Record<Phase, string> = { planned: "Planned", collecting: "Collecting", past_deadline: "Past deadline", closed: "Closed" };
const STYLE: Record<Phase, string> = {
  planned: "bg-secondary text-muted-foreground ring-1 ring-border",
  collecting: "bg-primary/15 text-primary",
  past_deadline: "bg-destructive/15 text-destructive",
  closed: "bg-secondary text-foreground ring-1 ring-border",
};

export function PhaseBadge({ phase, className }: { phase: string; className?: string }) {
  const p = (phase in LABEL ? phase : "planned") as Phase;
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium", STYLE[p], className)}>{LABEL[p]}</span>;
}

/** Collected vs expected, as the same blue meter the dashboard uses. */
export function CollectionMeter({ collected, expected, label }: { collected: number; expected: number; label: string }) {
  const pct = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;
  return (
    <div
      className="h-2 overflow-hidden rounded-full"
      style={{ background: "var(--meter-track)" }}
      role="meter"
      aria-valuenow={collected}
      aria-valuemin={0}
      aria-valuemax={expected || 1}
      aria-label={`${label}: ${pct}% of the expected amount collected`}
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--meter-fill)" }} />
    </div>
  );
}
