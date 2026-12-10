import { formatKsh } from "@/lib/format";

/** Money in by source: horizontal bars, one hue, each labelled with its amount. */
export function SourceBars({ rows }: { rows: { label: string; amount: number }[] }) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No money in.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1">
          <div className="flex justify-between gap-3 text-sm">
            <span>{r.label}</span>
            <span className="font-medium tabular">
              {formatKsh(r.amount, { decimals: false })} <span className="text-xs font-normal text-muted-foreground">{Math.round((r.amount / total) * 100)}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-secondary" aria-hidden>
            <div className="h-full rounded-full bg-money-in" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
