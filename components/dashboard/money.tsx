import { kshParts } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Large figure with smaller, muted decimals: **Ksh 25,230**.00
 * Standalone figures keep proportional digits (tabular-nums makes "121" look loose
 * at display sizes); pass `tabular` only when the number sits in an aligned column.
 */
export function Money({
  cents,
  className,
  decimalsClassName,
  showCurrency = true,
  tabular = false,
}: {
  cents: number;
  className?: string;
  decimalsClassName?: string;
  showCurrency?: boolean;
  tabular?: boolean;
}) {
  const p = kshParts(cents);
  return (
    <span className={cn("font-semibold tracking-tight", tabular && "tabular", className)}>
      {p.sign}
      {showCurrency && "Ksh "}
      {p.whole}
      <span className={cn("text-[0.6em] font-medium opacity-55", decimalsClassName)}>{p.decimals}</span>
    </span>
  );
}
