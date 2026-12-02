import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { BentoCard, ChangePill } from "./bento-card";
import { Money } from "./money";
import { Sparkline } from "@/components/viz/sparkline";
import { percentChange } from "@/lib/format";

/**
 * Stat tile: label · value · delta vs a named period · 6-month trend.
 * Money in / out wear the same series colours as the cash-flow chart.
 * Internal transfers are excluded, so moving Sales -> General never counts as income.
 */
export function FlowCard({
  kind,
  current,
  previous,
  trend,
}: {
  kind: "in" | "out";
  current: number;
  previous: number;
  trend: number[];
}) {
  const isIn = kind === "in";
  const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
  const color = isIn ? "var(--series-1)" : "var(--series-2)";

  return (
    <BentoCard>
      <div className="flex items-center justify-between gap-2">
        <span
          className="grid size-9 place-items-center rounded-full"
          style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
        >
          <Icon className="size-4.5" />
        </span>
        <ChangePill value={percentChange(current, previous)} goodWhenUp={isIn} />
      </div>
      <div className="mt-auto">
        <p className="text-xs text-muted-foreground sm:text-sm">{isIn ? "Money in" : "Money out"}</p>
        <Money cents={current} className="mt-0.5 block text-xl sm:text-2xl xl:text-[1.75rem]" />
        <p className="mt-0.5 text-[11px] text-muted-foreground">Last 30 days vs the 30 before</p>
      </div>
      <Sparkline
        values={trend}
        accent={color}
        label={`${isIn ? "Money in" : "Money out"}, last ${trend.length} months`}
        width={160}
        height={32}
      />
    </BentoCard>
  );
}
