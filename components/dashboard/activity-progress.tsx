import { BentoCard } from "./bento-card";
import { formatKsh } from "@/lib/format";

type Activity = {
  id: number;
  name: string;
  fee: number;
  collected: number;
  expected: number;
  membersPaid: number;
  participants: number;
  planned: boolean;
  deadlineLabel: string;
  daysToDeadline: number;
};

function countdown(days: number) {
  if (days < 0) return `deadline passed ${-days} day${days === -1 ? "" : "s"} ago`;
  if (days === 0) return "deadline today";
  return `${days} day${days === 1 ? "" : "s"} to deadline`;
}

/**
 * "My Goal" equivalent (requirements §9): each open activity's collection against what's
 * expected (fee × participants), with the deadline countdown. Fill and track are steps of one
 * blue ramp and the figures are printed, never colour alone.
 */
export function ActivityProgress({ activities }: { activities: Activity[] }) {
  return (
    <BentoCard title="Activity collections" subtitle="Collected vs expected · deadline" href="/activities">
      {activities.length === 0 && <p className="text-sm text-muted-foreground">No open activities.</p>}
      <ul className="flex flex-col gap-(--space-stack)">
        {activities.map((a) => {
          const pct = a.expected > 0 ? Math.min(100, Math.round((a.collected / a.expected) * 100)) : 0;
          return (
            <li key={a.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium">{a.name}</span>
                <span className="shrink-0 text-sm tabular">
                  <span className="font-semibold">{formatKsh(a.collected, { decimals: false })}</span>
                  {a.expected > 0 && <span className="text-muted-foreground"> / {formatKsh(a.expected, { decimals: false })}</span>}
                </span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full"
                style={{ background: "var(--meter-track)" }}
                role="meter"
                aria-valuenow={a.collected}
                aria-valuemin={0}
                aria-valuemax={a.expected || 1}
                aria-label={`${a.name}: ${pct}% of the expected amount collected`}
              >
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--meter-fill)" }} />
              </div>
              <div className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground tabular">
                <span>
                  {a.planned ? (
                    <>Collection not started · fee {formatKsh(a.fee, { decimals: false })}</>
                  ) : (
                    <>
                      <span className="text-foreground">{a.membersPaid}</span> of {a.participants} paid · fee {formatKsh(a.fee, { decimals: false })}
                    </>
                  )}
                </span>
                <span className={a.daysToDeadline >= 0 && a.daysToDeadline <= 7 && !a.planned ? "shrink-0 font-medium text-amber-700 dark:text-amber-400" : "shrink-0"}>
                  {countdown(a.daysToDeadline)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
