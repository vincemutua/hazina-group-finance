"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { setBreakdownAction } from "@/lib/actions/money";
import { centsToInput, formatKsh, toCents } from "@/lib/format";
import { ITEMS } from "@/lib/money/split";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

type Row = { item: string; provider: string; amount: string };

/** Fill in, after the event, who the person paid with money sent through them (§4). */
export function BreakdownEditor({
  paymentOutId,
  amount,
  initial,
  providers,
  onDone,
}: {
  paymentOutId: number;
  amount: number;
  initial: { item: string; provider: string; amount: number }[];
  providers: { name: string; item: string }[];
  onDone: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(initial.length ? initial.map((r) => ({ ...r, amount: centsToInput(r.amount) })) : [{ item: "", provider: "", amount: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const left = amount - rows.reduce((s, r) => s + (toCents(r.amount) ?? 0), 0);
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const listId = `prov-${paymentOutId}`;

  function save() {
    setError(null);
    start(async () => {
      const r = await setBreakdownAction(paymentOutId, { rows: rows.filter((x) => x.item || x.provider || x.amount) });
      if (!r.ok) return setError(r.error);
      onDone();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <datalist id={listId}>
        {providers.map((p) => (
          <option key={p.name} value={p.name}>
            {p.item}
          </option>
        ))}
      </datalist>
      <datalist id="breakdown-items">
        {ITEMS.map((i) => (
          <option key={i} value={i} />
        ))}
      </datalist>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
          <input
            value={r.provider}
            list={listId}
            onChange={(e) => {
              const known = providers.find((p) => p.name.toLowerCase() === e.target.value.trim().toLowerCase());
              set(i, { provider: e.target.value, ...(known && !r.item ? { item: known.item } : {}) });
            }}
            aria-label={`Provider ${i + 1}`}
            placeholder="Provider"
            className={inputClass}
          />
          <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove row ${i + 1}`} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-destructive sm:order-last">
            <Trash2 className="size-4" />
          </button>
          <input value={r.item} list="breakdown-items" onChange={(e) => set(i, { item: e.target.value })} aria-label={`Item ${i + 1}`} placeholder="Item" className={inputClass} />
          <input value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} inputMode="decimal" aria-label={`Amount ${i + 1}`} placeholder="Ksh" className={cn(inputClass, "tabular")} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRows((rs) => [...rs, { item: "", provider: "", amount: "" }])} className={buttonQuiet}>
          <Plus className="size-4" /> Add a row
        </button>
        <span className={cn("text-sm tabular", left < 0 ? "text-destructive" : left > 0 ? "text-warning" : "text-money-in")}>
          {left > 0 ? `${formatKsh(left)} not yet accounted for` : left < 0 ? `${formatKsh(-left)} more than was sent` : "All accounted for ✓"}
        </span>
        <span className="flex-1" />
        <button type="button" onClick={onDone} className={buttonQuiet}>
          Cancel
        </button>
        <button type="button" onClick={save} disabled={pending} className={buttonPrimary}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Save
        </button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
