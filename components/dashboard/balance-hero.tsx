"use client";

import { Area, AreaChart, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Money } from "./money";
import { RoundLink } from "./bento-card";
import { formatKsh } from "@/lib/format";

const config = {
  balance: { label: "Balance", color: "var(--primary-foreground)" },
} satisfies ChartConfig;

export function BalanceHero({
  total,
  tillBalance,
  generalBalance,
  cashBalance,
  series,
}: {
  total: number;
  tillBalance: number;
  generalBalance: number;
  cashBalance: number;
  series: { day: number; balance: number }[];
}) {
  const first = series[0]?.balance ?? total;
  const change = total - first;

  return (
    <section className="relative flex min-w-0 flex-col overflow-hidden rounded-3xl bg-primary p-5 text-primary-foreground md:p-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium opacity-70">Group funds</h2>
          <p className="text-xs opacity-60">Sales Till + General line</p>
        </div>
        <RoundLink
          href="/reports"
          label="Group funds"
          className="bg-primary-foreground/10 ring-primary-foreground/15 hover:bg-primary-foreground hover:text-primary"
        />
      </header>

      <Money cents={total} className="mt-5 text-4xl md:text-5xl" />
      <p className="mt-2 text-sm font-medium opacity-75">
        {change >= 0 ? "+" : "−"}
        {formatKsh(Math.abs(change), { decimals: false })} in the last 30 days
      </p>

      <ChartContainer config={config} className="-mx-5 mt-4 aspect-auto h-24 md:-mx-6 md:h-28">
        <AreaChart data={series} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin - 100000", "dataMax + 50000"]} />
          <Area
            dataKey="balance"
            type="monotone"
            stroke="var(--color-balance)"
            strokeWidth={2}
            fill="url(#heroFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>

      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-primary-foreground/15 pt-4 text-xs">
        <div>
          <dt className="opacity-60">Till</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular">{formatKsh(tillBalance, { decimals: false })}</dd>
        </div>
        <div>
          <dt className="opacity-60">General</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular">{formatKsh(generalBalance, { decimals: false })}</dd>
        </div>
        <div>
          <dt className="opacity-60">Cash (separate)</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular">{formatKsh(cashBalance, { decimals: false })}</dd>
        </div>
      </dl>
    </section>
  );
}
