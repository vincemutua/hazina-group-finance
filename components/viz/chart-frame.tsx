"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { BentoCard } from "@/components/dashboard/bento-card";
import { cn } from "@/lib/utils";

export type LegendItem = { key: string; label: string; color: string; shape?: "rect" | "line" };

/**
 * A chart tile with its accessibility twin: every chart can flip to a table
 * of the same numbers, so no value is reachable only by hovering.
 */
export function ChartFrame({
  title,
  subtitle,
  href,
  legend,
  table,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  /** Required for two or more series; omit for one (the title names it). */
  legend?: LegendItem[];
  table: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <BentoCard
      title={title}
      subtitle={subtitle}
      href={href}
      className={className}
      action={
        <div role="group" aria-label={`${title} view`} className="flex rounded-full bg-secondary p-0.5 ring-1 ring-border">
          <ViewButton active={view === "chart"} onClick={() => setView("chart")} label="Chart">
            <BarChart3 className="size-3.5" />
          </ViewButton>
          <ViewButton active={view === "table"} onClick={() => setView("table")} label="Table">
            <Table2 className="size-3.5" />
          </ViewButton>
        </div>
      }
    >
      {legend && legend.length > 1 && view === "chart" && <Legend items={legend} />}
      {view === "chart" ? children : <div className="-mx-1 overflow-x-auto px-1">{table}</div>}
    </BentoCard>
  );
}

function ViewButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`Show as ${label.toLowerCase()}`}
      title={label}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-full transition-colors",
        active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function Legend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)}>
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          {item.shape === "line" ? (
            <span className="h-0.5 w-3 rounded-full" style={{ background: item.color }} aria-hidden />
          ) : (
            <span className="size-2.5 rounded-[3px]" style={{ background: item.color }} aria-hidden />
          )}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Plain, aligned data table used as every chart's table view. */
export function VizTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: { key: string; label: string; align?: "left" | "right" }[];
  rows: { key: string; cells: React.ReactNode[]; emphasis?: boolean }[];
}) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-border text-xs text-muted-foreground">
          {columns.map((c) => (
            <th
              key={c.key}
              scope="col"
              className={cn("px-2 py-2 font-medium whitespace-nowrap", c.align === "right" ? "text-right" : "text-left")}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className={cn("border-b border-border/60 last:border-0", r.emphasis && "font-semibold")}>
            {r.cells.map((cell, i) => (
              <td
                key={columns[i]!.key}
                className={cn(
                  "px-2 py-2 whitespace-nowrap",
                  columns[i]!.align === "right" ? "text-right tabular" : "text-left",
                )}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
