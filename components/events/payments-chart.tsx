"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDay, formatKsh } from "@/lib/format";

type Point = { day: string; amount: number; total: number };

/** Payments over time (§9.3): the running total of money in, one point per day. */
export function PaymentsChart({ data, label = "Payments over time" }: { data: Point[]; label?: string }) {
  if (data.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No payments yet.</p>;
  // One day only: start the line from zero so there's a slope to read.
  const points = data.length === 1 ? [{ day: "", amount: 0, total: 0 }, ...data] : data;
  return (
    <div className="h-56 w-full" role="img" aria-label={`${label}: ${formatKsh(data.at(-1)!.total, { decimals: false })} by ${formatDay(data.at(-1)!.day)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="paid-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--money-in)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--money-in)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey="day"
            tickFormatter={(d: string) => (d ? formatDay(d, { weekday: false, year: false }) : "")}
            tick={{ fill: "var(--viz-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            width={44}
            tickFormatter={(c: number) => (c >= 100_000 ? `${Math.round(c / 100_000)}k` : String(c / 100))}
            tick={{ fill: "var(--viz-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ stroke: "var(--viz-axis)", strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const p = active && payload?.[0] ? (payload[0].payload as Point) : null;
              if (!p || !p.day) return null;
              return (
                <div className="rounded-(--radius-inner) bg-card px-3 py-2 text-xs shadow-md ring-1 ring-border tabular">
                  <p className="text-muted-foreground">{formatDay(p.day)}</p>
                  <p className="mt-0.5">
                    <span className="font-semibold">{formatKsh(p.total, { decimals: false })}</span> so far
                  </p>
                  <p className="text-money-in">+{formatKsh(p.amount, { decimals: false })} that day</p>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="total" stroke="var(--money-in)" strokeWidth={2} fill="url(#paid-fill)" activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
