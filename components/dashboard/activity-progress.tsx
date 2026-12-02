import { BentoCard } from "./bento-card";
import { formatKsh } from "@/lib/format";

type Activity = {
  id: string;
  name: string;
  collected: number;
  target: number;
  paid: number;
  members: number;
  endsOn: string;
};

/** "My Goal" equivalent: collection progress per open activity. */
export function ActivityProgress({ activities }: { activities: Activity[] }) {
  return (
    <BentoCard title="Activity collections" href="/activities">
      <ul className="flex flex-col gap-5">
        {activities.map((a) => {
          const pct = Math.min(100, Math.round((a.collected / a.target) * 100));
          return (
            <li key={a.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{a.name}</span>
                <span className="text-xs text-muted-foreground">by {a.endsOn}</span>
              </div>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${a.name} collected`}
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular">
                <span>
                  <span className="font-medium text-foreground">{formatKsh(a.collected, { decimals: false })}</span>
                  {" / "}
                  {formatKsh(a.target, { decimals: false })}
                </span>
                <span>
                  {a.paid} of {a.members} paid
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
