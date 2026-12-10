"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatKsh } from "@/lib/format";
import { Money } from "@/components/cards/money";

type Slice = { item: string; amount: number };
const RAMP = ["var(--out-1)", "var(--out-2)", "var(--out-3)", "var(--out-4)", "var(--out-5)"];

/**
 * Spending by item (§6.5): a donut for the shape, and a labelled list beside it so nothing is
 * read from colour alone. More than five items: the smallest fold into "Other".
 */
export function SpendingDonut({ items, fees, unaccounted }: { items: Slice[]; fees: number; unaccounted: number }) {
  const all = [...items, ...(fees ? [{ item: "M-PESA charges", amount: fees }] : []), ...(unaccounted ? [{ item: "Not yet accounted for", amount: unaccounted }] : [])]
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const slices = all.length > 5 ? [...all.slice(0, 4), { item: "Other", amount: all.slice(4).reduce((s, x) => s + x.amount, 0) }] : all;
  const total = slices.reduce((s, x) => s + x.amount, 0);
  if (!total) return <p className="py-10 text-center text-sm text-muted-foreground">Nothing spent yet.</p>;

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[11rem_1fr]">
      <div className="relative mx-auto size-44" role="img" aria-label={`Spent ${formatKsh(total, { decimals: false })}: ${slices.map((s) => `${s.item} ${formatKsh(s.amount, { decimals: false })}`).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="amount" nameKey="item" innerRadius="68%" outerRadius="100%" paddingAngle={0} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
              {slices.map((s, i) => (
                <Cell key={s.item} fill={RAMP[i]} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                const s = active && payload?.[0] ? (payload[0].payload as Slice) : null;
                if (!s) return null;
                return (
                  <div className="rounded-(--radius-inner) bg-card px-3 py-2 text-xs shadow-md ring-1 ring-border tabular">
                    <p className="font-semibold">{s.item}</p>
                    <p className="text-muted-foreground">
                      {formatKsh(s.amount, { decimals: false })} · {Math.round((s.amount / total) * 100)}%
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[0.65rem] text-muted-foreground">Spent</p>
            <Money cents={total} decimals={false} className="text-lg" />
          </div>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-border text-sm">
        {slices.map((s, i) => (
          <li key={s.item} className="flex items-center gap-3 py-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: RAMP[i] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{s.item}</span>
            <span className="text-xs text-muted-foreground tabular">{Math.round((s.amount / total) * 100)}%</span>
            <span className="w-24 text-right font-medium tabular">{formatKsh(s.amount, { decimals: false })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
