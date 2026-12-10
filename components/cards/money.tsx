import { splitKsh } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A money figure: big number, small silver decimals (requirements §10.2).
 * `flow` adds "+" (money in, turquoise) or "−" (money out, coral): meaning never relies on colour alone.
 */
export function Money({
  cents,
  flow,
  decimals = true,
  className,
  decimalsClassName,
}: {
  cents: number;
  flow?: "in" | "out";
  decimals?: boolean;
  className?: string;
  decimalsClassName?: string;
}) {
  const { whole, decimals: d } = splitKsh(cents);
  const sign = flow === "in" ? "+" : flow === "out" ? "−" : cents < 0 ? "−" : "";
  return (
    <span className={cn("font-semibold tracking-tight tabular", flow === "in" && "text-money-in", flow === "out" && "text-money-out", className)}>
      {sign}
      <span className="mr-[0.2em] text-[0.55em] font-medium text-silver">Ksh</span>
      {whole}
      {decimals && <span className={cn("text-[0.6em] font-medium text-silver", decimalsClassName)}>{d}</span>}
    </span>
  );
}
