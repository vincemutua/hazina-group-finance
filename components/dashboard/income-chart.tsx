"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { BentoCard } from "./bento-card";
import { formatKsh, formatKshCompact } from "@/lib/format";
import type { IncomeMonth } from "@/lib/sample-data";

const config = {
  sales: { label: "Sales", color: "var(--chart-1)" },
  registrations: { label: "Registrations", color: "var(--chart-2)" },
  activities: { label: "Activity payments", color: "var(--chart-3)" },
  contributions: { label: "Contributions", color: "var(--chart-4)" },
} satisfies ChartConfig;

const keys = Object.keys(config) as (keyof typeof config)[];

export function IncomeChart({ data }: { data: IncomeMonth[] }) {
  return (
    <BentoCard title="Income by source · last 6 months" href="/reports">
      <ChartContainer config={config} className="aspect-auto h-64 w-full md:h-72">
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(v: number) => formatKshCompact(v)}
          />
          <ChartTooltip
            cursor={{ radius: 12 }}
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ background: `var(--color-${String(name)})` }}
                      />
                      {config[name as keyof typeof config]?.label}
                    </span>
                    <span className="font-medium tabular">{formatKsh(Number(value), { decimals: false })}</span>
                  </div>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          {keys.map((key, i) => (
            <Bar
              key={key}
              dataKey={key}
              stackId="income"
              fill={`var(--color-${key})`}
              radius={i === keys.length - 1 ? [10, 10, 0, 0] : [0, 0, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </BentoCard>
  );
}
