"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { ChartFrame, VizTable, type LegendItem } from "./chart-frame";
import { VizTooltipBox, type InjectedTooltipProps } from "./viz-tooltip";
import { formatAxisKsh, formatKsh, formatKshShort } from "@/lib/format";

// Stack order, bottom -> top. Colour follows the source (fixed slot), never its rank.
const SERIES = [
  { key: "registrations", label: "Registration", color: "var(--series-2)" },
  { key: "activities", label: "Activities", color: "var(--series-3)" },
  { key: "church", label: "Church support", color: "var(--series-1)" },
  { key: "donations", label: "Donations & other", color: "var(--series-4)" },
  // Money not yet sorted has no source yet: de-emphasis grey, never a categorical hue.
  { key: "unsorted", label: "Not yet sorted", color: "var(--viz-deemph)" },
] as const;

type SeriesKey = (typeof SERIES)[number]["key"];

export type IncomeMonth = { month: string; label: string } & Record<SeriesKey, number>;

const config = Object.fromEntries(
  SERIES.map((s) => [s.key, { label: s.label, color: s.color }]),
) satisfies ChartConfig;

const legend: LegendItem[] = SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color }));

const total = (m: IncomeMonth) => SERIES.reduce((sum, s) => sum + m[s.key], 0);

type LabelArgs = { viewBox?: unknown; index?: number };
type Box = { x: number; y: number; width: number; height: number };

export function IncomeChart({ data }: { data: IncomeMonth[] }) {
  const last = data.length - 1;

  /** Direct name label to the right of the latest column's segment, only where it fits. */
  const nameLabel = (key: SeriesKey) =>
    function NameLabel({ viewBox, index }: LabelArgs) {
      if (index !== last) return null;
      const b = viewBox as Box;
      if (!b || b.height < 13) return null; // too thin: legend + tooltip + table carry it
      return (
        <text
          x={b.x + b.width + 8}
          y={b.y + b.height / 2}
          dominantBaseline="central"
          className="fill-muted-foreground text-[11px]"
        >
          {config[key].label}
        </text>
      );
    };

  /** Latest month's total on the column cap. */
  function TotalLabel({ viewBox, index }: LabelArgs) {
    if (index !== last) return null;
    const b = viewBox as Box;
    return (
      <text
        x={b.x + b.width / 2}
        y={b.y - 8}
        textAnchor="middle"
        className="fill-foreground text-[11px] font-semibold"
      >
        {formatKshShort(total(data[last]!))}
      </text>
    );
  }

  const tableRows = data.map((m) => ({
    key: m.month,
    cells: [
      m.label,
      ...SERIES.map((s) => formatKsh(m[s.key], { decimals: false })),
      formatKsh(total(m), { decimals: false }),
    ],
  }));

  return (
    <ChartFrame
      title="Income by source"
      subtitle="Last 6 months · Ksh · * month to date"
      href="/reports"
      legend={legend}
      table={
        <VizTable
          caption="Income by source, last 6 months"
          columns={[
            { key: "month", label: "Month" },
            ...SERIES.map((s) => ({ key: s.key, label: s.label, align: "right" as const })),
            { key: "total", label: "Total", align: "right" },
          ]}
          rows={tableRows}
        />
      }
    >
      <ChartContainer config={config} className="aspect-auto h-64 w-full md:h-72">
        <BarChart data={data} margin={{ top: 22, right: 92, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={{ stroke: "var(--viz-baseline)" }}
            tickMargin={8}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v: number) => formatAxisKsh(v)}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6, radius: 8 }}
            content={<IncomeTooltip />}
          />
          {SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="income"
              fill={s.color}
              maxBarSize={24}
              // 2px surface gap between stacked segments (1px of card colour on each side).
              stroke="var(--card)"
              strokeWidth={2}
              radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0}
              isAnimationActive={false}
            >
              <LabelList content={nameLabel(s.key)} />
              {i === SERIES.length - 1 && <LabelList content={TotalLabel} />}
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFrame>
  );
}

function IncomeTooltip({ active, payload }: InjectedTooltipProps) {
  if (!active || !payload?.length) return null;
  const m = payload[0]!.payload as IncomeMonth;
  return (
    <VizTooltipBox
      title={m.label}
      // Top of the stack first, matching what the eye sees.
      rows={[...SERIES].reverse().filter((s) => m[s.key] > 0).map((s) => ({
        key: s.key,
        label: s.label,
        color: s.color,
        value: formatKsh(m[s.key], { decimals: false }),
      }))}
      footer={{ key: "total", label: "Total", value: formatKsh(total(m), { decimals: false }) }}
    />
  );
}
