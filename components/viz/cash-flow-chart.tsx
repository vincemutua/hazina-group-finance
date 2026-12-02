"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { ChartFrame, VizTable, type LegendItem } from "./chart-frame";
import { VizTooltipBox, type InjectedTooltipProps } from "./viz-tooltip";
import { formatAxisKsh, formatKsh, formatKshShort } from "@/lib/format";

/** `month` is the short axis label; `label` the full name used in tooltips and tables. */
export type CashFlowMonth = { month: string; label: string; in: number; out: number };

const config = {
  in: { label: "Money in", color: "var(--series-1)" },
  out: { label: "Money out", color: "var(--series-2)" },
} satisfies ChartConfig;

const legend: LegendItem[] = [
  { key: "in", label: "Money in", color: "var(--series-1)" },
  { key: "out", label: "Money out", color: "var(--series-2)" },
];

const signed = (cents: number) => (cents >= 0 ? "+" : "−") + formatKsh(Math.abs(cents), { decimals: false });

type LabelArgs = { viewBox?: unknown; index?: number; value?: unknown };

export function CashFlowChart({ data }: { data: CashFlowMonth[] }) {
  const last = data.length - 1;

  // Selective labels: only the latest month's two values, on the column caps.
  function CapLabel({ viewBox, index, value }: LabelArgs) {
    if (index !== last) return null;
    const b = viewBox as { x: number; y: number; width: number };
    return (
      <text x={b.x + b.width / 2} y={b.y - 8} textAnchor="middle" className="fill-foreground text-[11px] font-semibold">
        {formatKshShort(Number(value)).replace("Ksh ", "")}
      </text>
    );
  }

  const net = data.reduce((s, m) => s + m.in - m.out, 0);

  return (
    <ChartFrame
      title="Cash flow"
      subtitle={`Money in vs money out, excluding internal transfers · 6 months · net ${signed(net)}`}
      href="/reports"
      legend={legend}
      table={
        <VizTable
          caption="Money in and money out per month"
          columns={[
            { key: "month", label: "Month" },
            { key: "in", label: "Money in", align: "right" },
            { key: "out", label: "Money out", align: "right" },
            { key: "net", label: "Net", align: "right" },
          ]}
          rows={data.map((m) => ({
            key: m.month,
            cells: [
              m.label,
              formatKsh(m.in, { decimals: false }),
              formatKsh(m.out, { decimals: false }),
              signed(m.in - m.out),
            ],
          }))}
        />
      }
    >
      <ChartContainer config={config} className="aspect-auto h-64 w-full md:h-72">
        <BarChart data={data} margin={{ top: 22, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%" barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "var(--viz-baseline)" }} tickMargin={8} />
          <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatAxisKsh(v)} />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6, radius: 8 }}
            content={<CashFlowTooltip />}
          />
          {(["in", "out"] as const).map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={`var(--color-${key})`}
              maxBarSize={20}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            >
              <LabelList content={CapLabel} />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFrame>
  );
}

function CashFlowTooltip({ active, payload }: InjectedTooltipProps) {
  if (!active || !payload?.length) return null;
  const m = payload[0]!.payload as CashFlowMonth;
  return (
    <VizTooltipBox
      title={m.label}
      rows={[
        { key: "in", label: "Money in", color: "var(--series-1)", value: formatKsh(m.in, { decimals: false }) },
        { key: "out", label: "Money out", color: "var(--series-2)", value: formatKsh(m.out, { decimals: false }) },
      ]}
      footer={{ key: "net", label: "Net", value: signed(m.in - m.out) }}
    />
  );
}
