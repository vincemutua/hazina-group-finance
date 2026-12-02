"use client";

import { Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { BentoCard } from "./bento-card";
import { Money } from "./money";
import { formatKsh } from "@/lib/format";

// Pink and cyan appear only in this gauge (design spec §8).
const COLORS = ["var(--gauge-pink)", "var(--gauge-cyan)", "var(--chart-1)", "var(--chart-4)"];

export function SpendingGauge({
  categories,
}: {
  categories: readonly { key: string; label: string; amount: number }[];
}) {
  const total = categories.reduce((s, c) => s + c.amount, 0);
  const data = categories.map((c, i) => ({ ...c, fill: COLORS[i % COLORS.length] }));
  const config = Object.fromEntries(
    data.map((c) => [c.key, { label: c.label, color: c.fill }]),
  ) satisfies ChartConfig;

  return (
    <BentoCard title="Spending by category" href="/reports">
      <div className="relative">
        <ChartContainer config={config} className="mx-auto aspect-[2/1] w-full max-w-[300px]">
          <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  nameKey="key"
                  formatter={(value, _name, item) => (
                    <div className="flex w-full items-center justify-between gap-4">
                      <span className="text-muted-foreground">{item.payload.label}</span>
                      <span className="font-medium tabular">{formatKsh(Number(value), { decimals: false })}</span>
                    </div>
                  )}
                />
              }
            />
            <Pie
              data={data}
              dataKey="amount"
              nameKey="key"
              cx="50%"
              cy="100%"
              startAngle={180}
              endAngle={0}
              innerRadius="125%"
              outerRadius="190%"
              paddingAngle={3}
              cornerRadius={8}
              stroke="none"
              isAnimationActive={false}
            />
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 text-center">
          <p className="text-xs text-muted-foreground">Spent this month</p>
          <Money cents={total} className="text-xl" />
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
        {data.map((c) => (
          <li key={c.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.fill }} />
            <span className="truncate text-muted-foreground">{c.label}</span>
            <span className="ml-auto font-medium tabular">{Math.round((c.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </BentoCard>
  );
}
