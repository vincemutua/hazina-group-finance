import { Store } from "lucide-react";
import { BentoCard, ChangePill } from "./bento-card";
import { Money } from "./money";
import { formatKsh, percentChange } from "@/lib/format";

/** "Savings" equivalent: today's Till sales. */
export function TodaySales({
  amount,
  count,
  sameDayLastWeek,
}: {
  amount: number;
  count: number;
  sameDayLastWeek: number;
}) {
  const average = count > 0 ? Math.round(amount / count) : 0;
  return (
    <BentoCard
      title="Today's Till sales"
      href="/sales"
      action={<ChangePill value={percentChange(amount, sameDayLastWeek)} />}
    >
      <div className="flex items-end justify-between gap-4">
        <Money cents={amount} className="text-3xl" />
        <span className="grid size-11 place-items-center rounded-2xl bg-secondary">
          <Store className="size-5 text-primary" />
        </span>
      </div>
      <p className="text-sm text-muted-foreground tabular">
        {count} sales · average {formatKsh(average, { decimals: false })} · vs same day last week
      </p>
    </BentoCard>
  );
}
