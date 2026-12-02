"use client";

import { useState } from "react";
import { BentoCard, ChangePill } from "@/components/dashboard/bento-card";
import { Money } from "@/components/dashboard/money";
import { formatKsh, percentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

type Category = { key: string; label: string; amount: number; lastMonth: number };

// Colour follows the category (fixed slot), never its rank this month.
// Four validated hues; anything else folds into "Other" grey.
const SLOT: Record<string, string> = {
  "activity-costs": "var(--series-1)",
  "snack-stock": "var(--series-2)",
  transport: "var(--series-3)",
  fees: "var(--series-4)",
};
const colorOf = (key: string) => SLOT[key] ?? "var(--viz-deemph)";

/**
 * Part-to-whole read beside its figures: a thin segmented bar (8px, no text,
 * 2px surface gaps) above a ranked list that carries every name, amount and share.
 * Hovering or focusing a part highlights it in both places.
 */
export function SpendingBreakdown({ categories }: { categories: readonly Category[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = categories.reduce((s, c) => s + c.amount, 0);
  const ranked = [...categories].sort((a, b) => b.amount - a.amount);
  const share = (c: Category) => (total > 0 ? Math.round((c.amount / total) * 100) : 0);

  return (
    <BentoCard title="Spending by category" subtitle="Last 30 days vs the 30 before" href="/reports">
      <div>
        <p className="text-xs text-muted-foreground">Spent in the last 30 days</p>
        <Money cents={total} className="text-3xl" />
      </div>

      <div
        role="img"
        aria-label={`Spending split: ${ranked.map((c) => `${c.label} ${share(c)}%`).join(", ")}`}
        className="flex h-2 w-full gap-0.5"
      >
        {ranked.map((c) => (
          <span
            key={c.key}
            className={cn(
              "h-full rounded-full transition-opacity",
              hovered && hovered !== c.key && "opacity-30",
            )}
            style={{ flexGrow: c.amount, flexBasis: 0, background: colorOf(c.key) }}
          />
        ))}
      </div>

      <ul className="flex flex-col">
        {ranked.map((c) => {
          const delta = percentChange(c.amount, c.lastMonth);
          return (
            <li key={c.key}>
              <div
                tabIndex={0}
                onPointerEnter={() => setHovered(c.key)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => setHovered(c.key)}
                onBlur={() => setHovered(null)}
                className={cn(
                  "-mx-2 grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-3 rounded-(--radius-inner) px-2 py-2.5 outline-none transition-colors",
                  "focus-visible:ring-2 focus-visible:ring-ring",
                  hovered === c.key && "bg-accent/70",
                )}
                aria-label={`${c.label}: ${formatKsh(c.amount, { decimals: false })}, ${share(c)}% of spending`}
              >
                <span className="size-2.5 rounded-[3px]" style={{ background: colorOf(c.key) }} aria-hidden />
                <span className="truncate text-sm">{c.label}</span>
                <span className="text-right text-sm font-semibold tabular">
                  {formatKsh(c.amount, { decimals: false })}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">{share(c)}%</span>
                </span>
                {/* Spending going down is good. */}
                <ChangePill value={delta} goodWhenUp={false} className="w-[4.25rem] justify-center px-1.5" />
              </div>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
