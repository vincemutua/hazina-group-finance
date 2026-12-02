import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { BentoCard, ChangePill } from "./bento-card";
import { Money } from "./money";
import { percentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Money in / Money out this month, with % change vs last month. */
export function FlowCard({
  kind,
  current,
  previous,
}: {
  kind: "in" | "out";
  current: number;
  previous: number;
}) {
  const isIn = kind === "in";
  const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
  return (
    <BentoCard className="gap-3 p-4 sm:p-5 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "grid size-10 place-items-center rounded-full",
            isIn ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
          )}
        >
          <Icon className="size-5" />
        </span>
        <ChangePill value={percentChange(current, previous)} goodWhenUp={isIn} />
      </div>
      <div>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {isIn ? "Money in" : "Money out"} · this month
        </p>
        <Money cents={current} className="mt-1 block text-xl sm:text-2xl md:text-[1.7rem]" />
      </div>
    </BentoCard>
  );
}
