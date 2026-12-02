import { kshParts } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Large figure with smaller, muted decimals: **Ksh 25,230**.00 */
export function Money({
  cents,
  className,
  decimalsClassName,
  showCurrency = true,
}: {
  cents: number;
  className?: string;
  decimalsClassName?: string;
  showCurrency?: boolean;
}) {
  const p = kshParts(cents);
  return (
    <span className={cn("font-semibold tracking-tight tabular", className)}>
      {p.sign}
      {showCurrency && "Ksh "}
      {p.whole}
      <span className={cn("text-[0.6em] font-medium opacity-55", decimalsClassName)}>
        {p.decimals}
      </span>
    </span>
  );
}
