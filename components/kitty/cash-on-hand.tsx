"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { depositCashAction, setOpeningBalanceAction } from "@/lib/actions/money";
import { centsToInput, formatKsh, formatWhen } from "@/lib/format";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

type Cash = { id: number; name: string; amount: number; paidAt: Date };

/** Cash the treasurer holds, until it's deposited to the line (a transfer, not new money). */
export function CashOnHand({ cash, now }: { cash: Cash[]; now: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>(cash.map((c) => c.id));
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(now);
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = cash.filter((c) => picked.includes(c.id)).reduce((s, c) => s + c.amount, 0);

  if (!cash.length) return <p className="text-sm text-muted-foreground">No cash on hand: everything is on the M-PESA line.</p>;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-border">
        {cash.map((c) => (
          <li key={c.id}>
            <label className="flex items-center gap-3 py-2 text-sm">
              {open && (
                <input
                  type="checkbox"
                  checked={picked.includes(c.id)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
                  className="size-4 accent-(--primary)"
                />
              )}
              <span className="min-w-0 flex-1 truncate">
                {c.name} <span className="text-xs text-muted-foreground">· {formatWhen(c.paidAt)}</span>
              </span>
              <span className="tabular">{formatKsh(c.amount, { decimals: false })}</span>
            </label>
          </li>
        ))}
      </ul>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={cn(buttonQuiet, "self-start")}>
          Record a deposit
        </button>
      ) : (
        <form
          className="flex flex-col gap-3 rounded-(--radius-inner) bg-secondary p-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await depositCashAction({ paymentIds: picked, depositedAt: at, mpesaRef: ref });
              if (!r.ok) return setError(r.error);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium">
              Deposited on
              <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              M-PESA reference (optional)
              <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="From the deposit SMS" className={cn(inputClass, "uppercase")} />
            </label>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending || !picked.length} className={buttonPrimary}>
              {pending && <LoaderCircle className="size-4 animate-spin" />} Deposit {formatKsh(total, { decimals: false })}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={buttonQuiet}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** What was on the line when the books started, so the kitty matches M-PESA from day one. */
export function StartingBalance({ cents }: { cents: number }) {
  const router = useRouter();
  const [value, setValue] = useState(centsToInput(cents));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setSaved(false);
        start(async () => {
          const r = await setOpeningBalanceAction({ amount: value });
          if (!r.ok) return setError(r.error);
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Starting balance (Ksh)
        <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className={cn(inputClass, "w-40 tabular")} />
      </label>
      <button type="submit" disabled={pending} className={buttonQuiet}>
        {pending && <LoaderCircle className="size-4 animate-spin" />} Save
      </button>
      {saved && <span className="text-sm text-money-in">Saved</span>}
      {error && <p className="w-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
