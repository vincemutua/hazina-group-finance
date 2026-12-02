import { BentoCard } from "./bento-card";
import { formatKsh } from "@/lib/format";

type Activity = {
  id: number;
  name: string;
  fee: number | null;
  endsOn: string;
  collected: number;
  membersPaid: number;
  fullyPaid: number;
};

/**
 * Meter list for open activities. Until Phase 4 adds sign-ups (who is going), the meter
 * shows how many of the members who have paid have paid in full; the fill and track are
 * steps of one blue ramp and the share is printed, never colour alone.
 */
export function ActivityProgress({ activities }: { activities: Activity[] }) {
  return (
    <BentoCard title="Activity collections" subtitle="Open activities · paid in full vs part-paid" href="/activities">
      {activities.length === 0 && <p className="text-sm text-muted-foreground">No open activities.</p>}
      <ul className="flex flex-col gap-(--space-stack)">
        {activities.map((a) => {
          const pct = a.membersPaid > 0 ? Math.round((a.fullyPaid / a.membersPaid) * 100) : 0;
          return (
            <li key={a.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium">{a.name}</span>
                <span className="text-sm font-semibold tabular">{formatKsh(a.collected, { decimals: false })}</span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full"
                style={{ background: "var(--meter-track)" }}
                role="meter"
                aria-valuenow={a.fullyPaid}
                aria-valuemin={0}
                aria-valuemax={a.membersPaid}
                aria-label={`${a.name}: ${a.fullyPaid} of ${a.membersPaid} members paid in full`}
              >
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--meter-fill)" }} />
              </div>
              <div className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground tabular">
                <span>
                  <span className="text-foreground">{a.fullyPaid}</span> of {a.membersPaid} paid in full
                  {a.fee != null && <> · fee {formatKsh(a.fee, { decimals: false })}</>}
                </span>
                <span className="shrink-0">by {a.endsOn}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
