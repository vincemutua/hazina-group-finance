"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { setBudgetAction } from "@/lib/actions/events";
import { centsToInput, formatKsh, toCents } from "@/lib/format";
import { ITEMS } from "@/lib/money/split";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

type Compare = { rows: { item: string; planned: number; spent: number }[]; total: { planned: number; spent: number } };

/**
 * The planned budget (e.g. what the church shares) against what was actually spent, item by
 * item, plus how much of the plan has come in so far.
 */
export function BudgetCard({
  eventId,
  budget,
  compare,
  collected,
  fromChurch,
  editable,
  closed,
}: {
  eventId: number;
  budget: { item: string; amount: number }[];
  compare: Compare;
  collected: number;
  fromChurch: number;
  editable: boolean;
  closed: boolean;
}) {
  const under = closed ? "under" : "left";
  const [editing, setEditing] = useState(false);
  const planned = compare.total.planned;

  if (editing) return <BudgetEditor eventId={eventId} initial={budget} onDone={() => setEditing(false)} />;
  return (
    <div className="flex flex-col gap-4">
      {budget.length === 0 && compare.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No budget yet. Add the planned items, e.g. the budget the church shares.</p>
      ) : (
        <>
          {planned > 0 && (
            <div className="grid grid-cols-3 gap-2 text-sm tabular">
              <div className="rounded-(--radius-inner) bg-secondary px-3 py-2">
                <p className="text-xs text-muted-foreground">Planned</p>
                <p className="font-semibold">{formatKsh(planned, { decimals: false })}</p>
              </div>
              <div className="rounded-(--radius-inner) bg-secondary px-3 py-2">
                <p className="text-xs text-muted-foreground">Come in</p>
                <p className="font-semibold text-money-in">{formatKsh(collected, { decimals: false })}</p>
                {fromChurch > 0 && <p className="text-xs text-muted-foreground">church {formatKsh(fromChurch, { decimals: false })}</p>}
              </div>
              <div className="rounded-(--radius-inner) bg-secondary px-3 py-2">
                <p className="text-xs text-muted-foreground">{collected >= planned ? "Covered" : "Still to come"}</p>
                <p className="font-semibold">{collected >= planned ? "✓" : formatKsh(planned - collected, { decimals: false })}</p>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1.5 font-medium">Item</th>
                  <th className="py-1.5 text-right font-medium">Planned</th>
                  <th className="py-1.5 text-right font-medium">Spent</th>
                  <th className="py-1.5 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {compare.rows.map((r) => {
                  const diff = r.planned - r.spent;
                  return (
                    <tr key={r.item}>
                      <td className="py-2">
                        {r.item}
                        {r.planned === 0 && r.spent > 0 && <span className="ml-1.5 text-xs text-muted-foreground">(not planned)</span>}
                      </td>
                      <td className="py-2 text-right">{r.planned ? formatKsh(r.planned, { decimals: false }) : "—"}</td>
                      <td className="py-2 text-right">{r.spent ? formatKsh(r.spent, { decimals: false }) : "—"}</td>
                      <td className={cn("py-2 text-right", diff < 0 && "text-money-out")}>
                        {diff === 0 ? "—" : diff > 0 ? `${formatKsh(diff, { decimals: false })} ${under}` : `${formatKsh(-diff, { decimals: false })} over`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right">{formatKsh(planned, { decimals: false })}</td>
                  <td className="py-2 text-right">{formatKsh(compare.total.spent, { decimals: false })}</td>
                  <td className={cn("py-2 text-right", planned - compare.total.spent < 0 && "text-money-out")}>
                    {planned - compare.total.spent === 0
                      ? "—"
                      : planned - compare.total.spent > 0
                        ? `${formatKsh(planned - compare.total.spent, { decimals: false })} ${under}`
                        : `${formatKsh(compare.total.spent - planned, { decimals: false })} over`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
      {editable && (
        <button type="button" onClick={() => setEditing(true)} className={cn(buttonQuiet, "self-start")}>
          <Pencil className="size-4" /> {budget.length ? "Edit budget" : "Add budget"}
        </button>
      )}
    </div>
  );
}

type Row = { item: string; amount: string };

function BudgetEditor({ eventId, initial, onDone }: { eventId: number; initial: { item: string; amount: number }[]; onDone: () => void }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial.length ? initial.map((r) => ({ item: r.item, amount: centsToInput(r.amount) })) : [{ item: "", amount: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((s, r) => s + (toCents(r.amount) ?? 0), 0);

  function save() {
    setError(null);
    start(async () => {
      const r = await setBudgetAction(eventId, { rows: rows.filter((x) => x.item.trim() || x.amount.trim()) });
      if (!r.ok) return setError(r.error);
      onDone();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <datalist id="budget-items">
        {ITEMS.map((i) => (
          <option key={i} value={i} />
        ))}
      </datalist>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_8rem_auto] gap-2">
          <input value={r.item} list="budget-items" onChange={(e) => set(i, { item: e.target.value })} aria-label={`Item ${i + 1}`} placeholder="Item, e.g. Transport" className={inputClass} />
          <input value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} inputMode="decimal" aria-label={`Planned amount ${i + 1}`} placeholder="Ksh" className={cn(inputClass, "tabular")} />
          <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove row ${i + 1}`} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-destructive">
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRows((rs) => [...rs, { item: "", amount: "" }])} className={buttonQuiet}>
          <Plus className="size-4" /> Add a row
        </button>
        <span className="text-sm text-muted-foreground tabular">Planned total {formatKsh(total, { decimals: false })}</span>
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
