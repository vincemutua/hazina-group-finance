"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatKsh, formatMonth } from "@/lib/format";
import { Card } from "@/components/cards/card";
import { Segmented } from "@/components/forms/controls";

export type MonthPoint = { month: string; moneyIn: number; moneyOut: number; kitty: number };
type Range = "3" | "6" | "12";

const axis = { fill: "var(--viz-axis)", fontSize: 11 };
const shortKsh = (c: number) => {
  const s = Math.abs(c) / 100;
  const t = s >= 1_000_000 ? `${(s / 1_000_000).toFixed(1)}M` : s >= 1000 ? `${Math.round(s / 1000)}k` : String(Math.round(s));
  return c < 0 ? `−${t}` : t;
};
const monthTick = (m: string) => formatMonth(m, { short: true }).split(" ")[0]!;

function Tip({ children }: { children: React.ReactNode }) {
  return <div className="rounded-(--radius-inner) bg-card px-3 py-2 text-xs shadow-md ring-1 ring-border tabular">{children}</div>;
}

/** A tiny line, no axes: the hero card's recent kitty, an event's payments coming in. */
export function Sparkline({ values, color = "var(--hero-accent)", label, className = "h-12 w-full" }: { values: number[]; color?: string; label: string; className?: string }) {
  if (values.length < 2) return null;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className={className} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Kitty over time: the balance at each month's end. */
export function KittyArea({ data, className = "h-60" }: { data: MonthPoint[]; className?: string }) {
  return (
    <div className={`w-full ${className}`} role="img" aria-label={`Kitty from ${formatMonth(data[0]!.month)} to ${formatMonth(data.at(-1)!.month)}: ${formatKsh(data[0]!.kitty, { decimals: false })} to ${formatKsh(data.at(-1)!.kitty, { decimals: false })}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="kitty-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--money-in)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--money-in)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis dataKey="month" tickFormatter={monthTick} tick={axis} axisLine={false} tickLine={false} />
          <YAxis width={40} tickFormatter={shortKsh} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ stroke: "var(--viz-axis)", strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const p = active && payload?.[0] ? (payload[0].payload as MonthPoint) : null;
              return p ? (
                <Tip>
                  <p className="text-muted-foreground">End of {formatMonth(p.month)}</p>
                  <p className="mt-0.5 font-semibold">{formatKsh(p.kitty, { decimals: false })}</p>
                </Tip>
              ) : null;
            }}
          />
          <Area type="monotone" dataKey="kitty" stroke="var(--money-in)" strokeWidth={2} fill="url(#kitty-fill)" activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Money in vs money out per month, side by side. */
export function InOutBars({ data }: { data: MonthPoint[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4 text-xs text-muted-foreground" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-money-in" /> Money in
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-money-out" /> Money out
        </span>
      </div>
      <div className="h-52 w-full" role="img" aria-label={data.map((d) => `${formatMonth(d.month)}: in ${formatKsh(d.moneyIn, { decimals: false })}, out ${formatKsh(d.moneyOut, { decimals: false })}`).join("; ")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="month" tickFormatter={monthTick} tick={axis} axisLine={false} tickLine={false} />
            <YAxis width={40} tickFormatter={shortKsh} tick={axis} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }}
              content={({ active, payload }) => {
                const p = active && payload?.[0] ? (payload[0].payload as MonthPoint) : null;
                return p ? (
                  <Tip>
                    <p className="text-muted-foreground">{formatMonth(p.month)}</p>
                    <p className="mt-0.5 text-money-in">+{formatKsh(p.moneyIn, { decimals: false })} in</p>
                    <p className="text-money-out">−{formatKsh(p.moneyOut, { decimals: false })} out</p>
                  </Tip>
                ) : null;
              }}
            />
            <Bar dataKey="moneyIn" name="Money in" fill="var(--money-in)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="moneyOut" name="Money out" fill="var(--money-out)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function RangeSwitch({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <Segmented
      label="Months shown"
      value={value}
      onChange={onChange}
      options={[
        { value: "3", label: "3M" },
        { value: "6", label: "6M" },
        { value: "12", label: "12M" },
      ]}
      className="[&_button]:h-7 [&_button]:px-2.5 [&_button]:text-xs"
    />
  );
}

/** Home: kitty over time and in vs out, sharing one 3 / 6 / 12-month switch. */
export function TrendCards({ months }: { months: MonthPoint[] }) {
  const [range, setRange] = useState<Range>("6");
  const data = months.slice(-Number(range));
  return (
    <>
      <Card title="Kitty over time" subtitle="Balance at each month's end" action={<RangeSwitch value={range} onChange={setRange} />}>
        <KittyArea data={data} />
      </Card>
      <Card title="In vs out" subtitle="Per month">
        <InOutBars data={data} />
      </Card>
    </>
  );
}

/** Kitty page: the balance chart with its own switch. */
export function KittyTrend({ months }: { months: MonthPoint[] }) {
  const [range, setRange] = useState<Range>("12");
  return (
    <Card title="Balance over time" subtitle="The kitty at each month's end" action={<RangeSwitch value={range} onChange={setRange} />}>
      <KittyArea data={months.slice(-Number(range))} className="h-52" />
    </Card>
  );
}
