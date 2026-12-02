"use client";

import { Fragment, useState } from "react";
import { ChartFrame, VizTable } from "./chart-frame";
import { formatKsh } from "@/lib/format";
import { cn } from "@/lib/utils";

export type HeatmapWeek = {
  weekLabel: string; // "19 Oct"
  days: { dateLabel: string; amount: number | null; count: number }[]; // Mon..Sun
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Sequential bins in shillings (one hue, light -> dark = less -> more).
const BINS = [
  { min: 1, label: "< 500" },
  { min: 50_000, label: "500" },
  { min: 100_000, label: "1K" },
  { min: 200_000, label: "2K" },
  { min: 300_000, label: "3K+" },
];

function bin(amount: number) {
  if (amount <= 0) return 0;
  let b = 0;
  BINS.forEach((x, i) => {
    if (amount >= x.min) b = i + 1;
  });
  return b; // 1..5
}

/**
 * Till sales by weekday × week. A heatmap shows the weekly rhythm (Sunday and
 * Friday peaks) that a line chart would flatten. Hover or focus a day for its
 * readout; the table view lists every value.
 */
export function SalesHeatmap({ weeks, className }: { weeks: HeatmapWeek[]; className?: string }) {
  const [focus, setFocus] = useState<{ dateLabel: string; amount: number; count: number } | null>(null);
  const total = weeks.reduce((s, w) => s + w.days.reduce((t, d) => t + (d.amount ?? 0), 0), 0);

  return (
    <ChartFrame
      title="Till sales by day"
      subtitle={`Last 6 weeks · ${formatKsh(total, { decimals: false })} total`}
      href="/sales"
      className={className}
      table={
        <VizTable
          caption="Till sales per day, last 6 weeks"
          columns={[
            { key: "week", label: "Week of" },
            ...DAYS.map((d) => ({ key: d, label: d, align: "right" as const })),
          ]}
          rows={weeks.map((w) => ({
            key: w.weekLabel,
            cells: [
              w.weekLabel,
              ...w.days.map((d) => (d.amount === null ? "–" : formatKsh(d.amount, { decimals: false }).replace("Ksh ", ""))),
            ],
          }))}
        />
      }
    >
      <div className="grid grid-cols-[auto_repeat(6,minmax(0,1fr))] gap-0.5">
        <span />
        {weeks.map((w) => (
          <span key={w.weekLabel} className="truncate pb-1 text-center text-[10px] text-muted-foreground">
            {w.weekLabel}
          </span>
        ))}
        {DAYS.map((day, d) => (
          <Fragment key={day}>
            <span className="pr-2 text-right text-[11px] leading-none text-muted-foreground self-center">{day}</span>
            {weeks.map((w) => {
              const cell = w.days[d]!;
              if (cell.amount === null) {
                return (
                  <span
                    key={w.weekLabel}
                    className="aspect-[1.6] rounded-[4px] border border-dashed border-border"
                    aria-label={`${cell.dateLabel}: not yet`}
                  />
                );
              }
              const b = bin(cell.amount);
              const amount = cell.amount;
              return (
                <button
                  key={w.weekLabel}
                  type="button"
                  className={cn(
                    "aspect-[1.6] rounded-[4px] outline-none transition-[filter] hover:brightness-110",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-card",
                  )}
                  style={{ background: `var(--seq-${b})` }}
                  aria-label={`${cell.dateLabel}: ${formatKsh(amount, { decimals: false })}, ${cell.count} sales`}
                  onPointerEnter={() => setFocus({ ...cell, amount })}
                  onPointerLeave={() => setFocus(null)}
                  onFocus={() => setFocus({ ...cell, amount })}
                  onBlur={() => setFocus(null)}
                />
              );
            })}
          </Fragment>
        ))}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3">
        <p className="min-h-5 text-xs" aria-live="polite">
          {focus ? (
            <>
              <span className="font-semibold tabular">{formatKsh(focus.amount, { decimals: false })}</span>
              <span className="text-muted-foreground">
                {" "}· {focus.count} sales · {focus.dateLabel}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">Hover or tap a day for its total</span>
          )}
        </p>
        <ScaleLegend />
      </div>
    </ChartFrame>
  );
}

function ScaleLegend() {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground" aria-label="Scale: less to more">
      <span>0</span>
      <span className="size-3 rounded-[3px]" style={{ background: "var(--seq-0)" }} />
      {BINS.map((b, i) => (
        <span key={b.label} className="size-3 rounded-[3px]" style={{ background: `var(--seq-${i + 1})` }} title={b.label} />
      ))}
      <span>3K+</span>
    </div>
  );
}
