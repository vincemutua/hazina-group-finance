import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote } from "lucide-react";
import type { Entry } from "@/lib/repositories/ledger";
import { formatKsh, formatTime, formatWhen } from "@/lib/format";
import { Chip } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { cn } from "@/lib/utils";

function Icon({ e }: { e: Entry }) {
  const I = e.kind === "deposit" ? ArrowLeftRight : e.kind === "in" ? ArrowDownLeft : ArrowUpRight;
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full",
        e.kind === "in" ? "bg-money-in/12 text-money-in" : e.kind === "out" ? "bg-money-out/12 text-money-out" : "bg-secondary text-muted-foreground ring-1 ring-border",
      )}
      aria-hidden
    >
      <I className="size-4" />
    </span>
  );
}

/** One entry: name, label and amount with + / −. Tap for the details (§9.2). */
export function EntryRow({ e, showDay = false }: { e: Entry; showDay?: boolean }) {
  const flow = e.kind === "in" ? "in" : e.kind === "out" ? "out" : undefined;
  return (
    <details className="group">
      <summary className="-mx-2 flex cursor-pointer list-none items-center gap-3 rounded-(--radius-inner) px-2 py-2.5 hover:bg-accent [&::-webkit-details-marker]:hidden">
        <Icon e={e} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{e.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {e.label}
            {e.method === "cash" && e.kind !== "deposit" && " · cash"}
            {showDay ? ` · ${formatWhen(e.at)}` : ` · ${formatTime(e.at)}`}
          </p>
        </div>
        {e.kind === "deposit" ? (
          <span className="text-sm font-semibold text-muted-foreground tabular">{formatKsh(e.amount, { decimals: false })}</span>
        ) : (
          <Money cents={e.amount} flow={flow} decimals={false} className="text-base" />
        )}
      </summary>
      <dl className="mt-1 mb-2 ml-12 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-(--radius-inner) bg-secondary px-3.5 py-3 text-xs">
        <dt className="text-muted-foreground">When</dt>
        <dd>{formatWhen(e.at)}</dd>
        <dt className="text-muted-foreground">Reference</dt>
        <dd className="tabular">{e.ref ?? (e.method === "cash" ? "Cash" : "—")}</dd>
        <dt className="text-muted-foreground">Amount</dt>
        <dd className="tabular">{formatKsh(e.amount)}</dd>
        {e.fee > 0 && (
          <>
            <dt className="text-muted-foreground">M-PESA charge</dt>
            <dd className="tabular">{formatKsh(e.fee)}</dd>
          </>
        )}
        {e.kind === "in" && e.thirdParty && (
          <>
            <dt className="text-muted-foreground">Paid by</dt>
            <dd>{e.name} (third party)</dd>
          </>
        )}
        {e.covers.length > 0 && (
          <>
            <dt className="text-muted-foreground">For</dt>
            <dd>{e.covers.map((c) => (e.covers.length > 1 ? `${c.name} (${formatKsh(c.amount, { decimals: false })})` : c.name)).join(", ")}</dd>
          </>
        )}
        {e.kind === "in" && e.method === "cash" && (
          <>
            <dt className="text-muted-foreground">Cash</dt>
            <dd className="inline-flex items-center gap-1">
              <Banknote className="size-3.5" /> {e.deposited ? "Deposited to M-PESA" : "On hand, not yet deposited"}
            </dd>
          </>
        )}
        {e.breakdown.length > 0 && (
          <>
            <dt className="text-muted-foreground">{e.throughPerson ? "Breakdown" : "For"}</dt>
            <dd className="flex flex-col gap-0.5">
              {e.breakdown.map((b, i) => (
                <span key={i} className="flex justify-between gap-3">
                  <span>
                    {b.item}
                    {b.provider && e.throughPerson && ` · ${b.provider}`}
                  </span>
                  <span className="tabular">{formatKsh(b.amount, { decimals: false })}</span>
                </span>
              ))}
            </dd>
          </>
        )}
        {e.throughPerson && e.amount - e.breakdown.reduce((s, b) => s + b.amount, 0) > 0 && (
          <>
            <dt />
            <dd>
              <Chip tone="warning">{formatKsh(e.amount - e.breakdown.reduce((s, b) => s + b.amount, 0), { decimals: false })} not yet accounted for</Chip>
            </dd>
          </>
        )}
        {e.note && (
          <>
            <dt className="text-muted-foreground">Note</dt>
            <dd>{e.note}</dd>
          </>
        )}
      </dl>
    </details>
  );
}
