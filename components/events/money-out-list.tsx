"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { formatKsh, formatWhen } from "@/lib/format";
import { Chip } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { BreakdownEditor } from "./breakdown-editor";

type Entry = {
  id: number;
  recipientName: string;
  amount: number;
  fee: number;
  paidAt: Date;
  throughPerson: boolean;
  mpesaRef: string | null;
  breakdown: { item: string; provider: string; amount: number }[];
  unaccounted: number;
};

/** Money out for an event: providers, and breakdowns for money sent through a person. */
export function MoneyOutList({ entries, providers, editable }: { entries: Entry[]; providers: { name: string; item: string }[]; editable: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | null>(null);
  if (!entries.length) return <p className="text-sm text-muted-foreground">Nothing spent yet. Record money out with + Record.</p>;

  return (
    <ul className="flex flex-col divide-y divide-border">
      {entries.map((o) => (
        <li key={o.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {o.throughPerson ? `Through ${o.recipientName}` : `${o.recipientName} · ${o.breakdown[0]?.item ?? ""}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatWhen(o.paidAt)}
                {o.mpesaRef && ` · ${o.mpesaRef}`}
                {o.fee > 0 && ` · charge ${formatKsh(o.fee)}`}
              </p>
            </div>
            <Money cents={o.amount} flow="out" decimals={false} className="text-base" />
          </div>
          {o.throughPerson &&
            (editing === o.id ? (
              <BreakdownEditor
                paymentOutId={o.id}
                amount={o.amount}
                initial={o.breakdown}
                providers={providers}
                onDone={() => {
                  setEditing(null);
                  router.refresh();
                }}
              />
            ) : (
              <div className="ml-3 flex flex-col gap-1 border-l-2 border-border pl-3">
                {o.breakdown.map((r, i) => (
                  <p key={i} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-muted-foreground">
                      {r.item}
                      {r.provider && ` · ${r.provider}`}
                    </span>
                    <span className="tabular">{formatKsh(r.amount, { decimals: false })}</span>
                  </p>
                ))}
                <div className="flex items-center justify-between gap-3">
                  {o.unaccounted > 0 ? <Chip tone="warning">{formatKsh(o.unaccounted, { decimals: false })} not yet accounted for</Chip> : <Chip tone="in">Accounted for ✓</Chip>}
                  {editable && (
                    <button type="button" onClick={() => setEditing(o.id)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      <Pencil className="size-3" /> {o.breakdown.length ? "Edit breakdown" : "Add breakdown"}
                    </button>
                  )}
                </div>
              </div>
            ))}
        </li>
      ))}
    </ul>
  );
}
