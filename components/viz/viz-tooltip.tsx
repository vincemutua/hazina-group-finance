import { cn } from "@/lib/utils";

export type TooltipRow = {
  key: string;
  label: string;
  value: string;
  /** Series colour for the line key. Omit for derived rows (totals, net). */
  color?: string;
  /** Draw the key as a dot (points/lines) instead of a short line. */
  dot?: boolean;
};

/**
 * Tooltip body: values lead (strong, high-contrast), labels follow.
 * Series are keyed with a short stroke of the series colour, never a filled box.
 */
export function VizTooltipBox({
  title,
  rows,
  footer,
  className,
}: {
  title?: string;
  rows: TooltipRow[];
  footer?: TooltipRow;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-40 rounded-xl bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-lg ring-1 ring-border",
        className,
      )}
    >
      {title && <p className="mb-1.5 text-muted-foreground">{title}</p>}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <Key color={r.color} dot={r.dot} />
            <span className="font-semibold tabular">{r.value}</span>
            <span className="ml-auto pl-3 text-muted-foreground">{r.label}</span>
          </li>
        ))}
      </ul>
      {footer && (
        <div className="mt-1.5 flex items-center gap-2 border-t border-border pt-1.5">
          <Key />
          <span className="font-semibold tabular">{footer.value}</span>
          <span className="ml-auto pl-3 text-muted-foreground">{footer.label}</span>
        </div>
      )}
    </div>
  );
}

function Key({ color, dot }: { color?: string; dot?: boolean }) {
  if (!color) return <span className="w-3" aria-hidden />;
  return dot ? (
    <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
  ) : (
    <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
  );
}

/** Minimal shape of what Recharts injects into a custom tooltip element. */
export type InjectedTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{ dataKey?: unknown; value?: unknown; payload?: unknown }>;
};
