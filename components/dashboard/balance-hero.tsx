"use client";

import { Area, AreaChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { VizTooltipBox, type InjectedTooltipProps } from "@/components/viz/viz-tooltip";
import { Money } from "./money";
import { RoundLink } from "./bento-card";
import { formatKsh } from "@/lib/format";

const config = {
  balance: { label: "Balance", color: "var(--hero-foreground)" },
} satisfies ChartConfig;

type Point = { label: string; balance: number };

/**
 * The hero figure (one per view): the group wallet + cash on hand, split into the kitty and
 * what's held for open activities (requirements §4.6), with a 30-day balance trend.
 */
export function BalanceHero({
  total,
  kitty,
  held,
  notSorted,
  series,
}: {
  total: number;
  kitty: number;
  held: number;
  notSorted: number;
  /** Labels are preformatted on the server. */
  series: Point[];
}) {
  const first = series[0]?.balance ?? total;
  const change = total - first;
  const last = series.length - 1;

  return (
    <section className="relative flex h-full min-w-0 flex-col gap-(--space-stack) overflow-hidden rounded-(--radius-card) bg-hero bg-[radial-gradient(120%_90%_at_100%_0%,oklch(1_0_0/12%),transparent_60%)] p-(--space-card) text-hero-foreground">
      <header className="flex min-h-9 items-start justify-between gap-3">
        <div className="pt-1.5">
          <h2 className="text-sm font-medium">Group wallet</h2>
          <p className="mt-0.5 text-xs opacity-65">M-PESA wallet + cash on hand</p>
        </div>
        <RoundLink
          href="/kitty"
          label="the kitty breakdown"
          className="bg-hero-foreground/10 ring-hero-foreground/15 hover:bg-hero-foreground hover:text-hero"
        />
      </header>

      <div>
        <Money cents={total} className="block text-[clamp(2.75rem,11vw,3.75rem)] leading-none" />
        <p className="mt-2 text-sm font-medium opacity-75">
          {change >= 0 ? "+" : "−"}
          {formatKsh(Math.abs(change), { decimals: false })} in the last 30 days
        </p>
      </div>

      <ChartContainer
        config={config}
        className="-mx-(--space-card) aspect-auto min-h-28 flex-1 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-hero-foreground/40"
      >
        <AreaChart data={series} margin={{ top: 8, right: 14, bottom: 4, left: 0 }}>
          <XAxis dataKey="label" hide />
          <YAxis hide domain={["dataMin - 100000", "dataMax + 50000"]} />
          <ChartTooltip cursor={{ strokeWidth: 1 }} content={<HeroTooltip />} />
          <Area
            dataKey="balance"
            type="monotone"
            stroke="var(--color-balance)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            // Area fill is a ~10% wash of the line colour, never a saturated block.
            fill="var(--color-balance)"
            fillOpacity={0.1}
            isAnimationActive={false}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === last && p.cx != null && p.cy != null ? (
                <circle
                  key="end"
                  cx={p.cx}
                  cy={p.cy}
                  r={4}
                  fill="var(--color-balance)"
                  stroke="var(--hero)"
                  strokeWidth={2}
                />
              ) : (
                <g key={p.index} />
              )
            }
            activeDot={{ r: 4, fill: "var(--color-balance)", stroke: "var(--hero)", strokeWidth: 2 }}
          />
        </AreaChart>
      </ChartContainer>

      <dl className="grid grid-cols-3 gap-3 border-t border-hero-foreground/15 pt-(--space-stack) text-xs">
        <Stat label="Kitty" cents={kitty} />
        <Stat label="Held for activities" cents={held} />
        <Stat label="Not yet sorted" cents={notSorted} />
      </dl>
    </section>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="min-w-0">
      <dt className="truncate opacity-65">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular">{formatKsh(cents, { decimals: false })}</dd>
    </div>
  );
}

function HeroTooltip({ active, payload }: InjectedTooltipProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload as Point;
  return (
    <VizTooltipBox
      title={p.label}
      rows={[{ key: "balance", label: "Closing balance", value: formatKsh(p.balance, { decimals: false }) }]}
    />
  );
}
